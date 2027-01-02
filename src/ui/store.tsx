'use client';
import { clearPushAlerts } from './device-push';
import { playAlert, wakeAlerts } from './notification-audio';
import { clearComposerDrafts } from './composer-drafts';
import { warmMedia, forget } from './cache';
import { useEffectEvent, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { produce } from 'immer';
import {
  blankRoom,
  folderFor,
  preview,
  dayMs,
  emptyLive,
  real,
  trigger,
  uid,
  type Boot,
  type Consent,
  type Desk,
  type Draft,
  type Letter,
  type Moment,
  type Person,
  type Signal,
  type Self,
  type StreamEvent,
  type Scope,
} from '@/lib/model';
import { apply, type Action } from '@/lib/room';
import { guest, seedDesk } from '@/lib/seed';
import { request, ApiError, lostAuth } from './api';
import type { Group } from '@/lib/groups';
import { alerts } from '@/lib/alerts';
import type { ArenaTarget, ArenaAction } from '@/lib/match';
import { receiveInk, clearInkState } from './stream';
import { TextOutbox, durableMessage, preserveSendOrder } from './outbox';

export const tabs = ['Moments', 'Phone', 'COM', 'Messages', 'Profile'] as const;
export type Tab = (typeof tabs)[number];
export type Finder = {
  title: string;
  select?: (id: string) => void;
  voice?: (id: string) => void;
  allowGroups?: boolean;
  callContacts?: boolean;
  query?: string;
  profileId?: string;
  section?: 'People' | 'Friends' | 'Requests';
  mode?: 'message' | 'call' | 'both' | 'select';
};
export type CallState = {
  id: string;
  sid: string;
  incoming: boolean;
  mini?: boolean;
  additional?: string;
};
const room0 = blankRoom();
export function useController(instant: number, initial?: Boot) {
  const [openSpace, setOpenSpace] = useState('');
  const [focusMessage, focusOn] = useState(''),
    [banner, setBanner] = useState<{
      id: string;
      name: string;
      label: string;
      key: string;
    } | null>(null);
  const [now, setNow] = useState(instant);
  const [games, showGames] = useState<ArenaTarget | null>(null);
  const [expired, showLock] = useState(false),
    [noCookie, help] = useState(false);
  const offline = useRef(false),
    paused = useRef(false),
    retry = useRef(1000);
  const [state, setState] = useState<Boot>(() => initial || { user: guest(), desk: seedDesk(), live: emptyLive() });
  const latest = useRef(state),
    ready = useRef(!!initial),
    busy = useRef(0),
    blockingWrites = useRef(0),
    sequence = useRef(0),
    revision = useRef(0),
    saved = useRef(0);
  const outbox = useRef(new TextOutbox());
  const sendingIds = useRef(new Set<string>());
  const retryPeers = useRef(new Map<string, { until: number }>());
  const warning = useRef(false);
  const saving = useRef(false),
    queue = useRef(Promise.resolve()),
    lanes = useRef(new Map<string, Promise<void>>()),
    savingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [tab, setTab] = useState<Tab>('Messages'),
    [chatId, setChatId] = useState(''),
    active = useRef('');
  const [split, setSplit] = useState(true);
  const [closing, setClosing] = useState(false),
    backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toastText, setToast] = useState(''),
    toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [finder, find] = useState<Finder | null>(null),
    [extra, setExtra] = useState<Person[]>([]);
  const [photo, showPhoto] = useState<{
    url: string;
    once?: boolean;
    temporary?: boolean;
    preview?: string;
  } | null>(null);
  const [viewPost, showPost] = useState(''),
    [story, showStory] = useState(''),
    [register, setRegister] = useState(false);
  const [call, setCall] = useState<CallState | null>(null),
    inCall = useRef<CallState | null>(null),
    seenSignals = useRef(new Set<string>());
  const [drawingInvite, inviteToDraw] = useState<Person | null>(null);
  const [brushTarget, setBrushTarget] = useState('');
  const [streaming, setStreaming] = useState(false);
  const tag = useRef('');
  const polling = useRef(false);
  const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const connected = useRef(false),
    pendingSync = useRef(false),
    removed = useRef(new Set<string>());
  const inviteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { desk, user, live } = state;

  const [pairWith, setPairWith] = useState('');
  const tabKey = 'bc:view:' + user.id;
  function tabTo(next: Tab) {
    setTab(next);
    try {
      if (user.registered) sessionStorage.setItem(tabKey, next);
    } catch {}
  }
  useEffect(() => {
    if (!user.registered) return;
    try {
      const saved = sessionStorage.getItem(tabKey);
      const view = tabs.find((t) => t === saved);
      if (!view || view === 'Messages' || location.search) return;
      const frame = requestAnimationFrame(() => {
        if (!active.current) setTab(view);
      });
      return () => cancelAnimationFrame(frame);
    } catch {}
  }, [tabKey, user.registered]);
  const resume = useRef(''),
    switching = useRef(false),
    mutedInvite = useRef({ id: '', until: 0 });
  function snoozeDraw() {
    if (drawingInvite) mutedInvite.current = { id: drawingInvite.id, until: Date.now() + 90000 };
    inviteToDraw(null);
  }
  function joinFor(handle: string) {
    resume.current = handle;
    setRegister(true);
  }
  const blockedIds = [...(user.blocked || []), ...(desk.localBlocks || [])];
  const restricted = (scope: Scope) =>
    !!user.restriction?.scopes.includes(scope) && (!user.restriction.until || user.restriction.until > now);
  const allowed = (scope: Scope) => {
    if (!restricted(scope)) return true;
    toast(`${scope} restricted. Check Profile for details.`);
    return false;
  };
  const people = useMemo(
    () => Object.fromEntries([...extra, ...live.people, user].map((p) => [p.id, p])),
    [extra, live.people, user],
  );
  const directory = Object.values(people).filter((p) => p.id !== user.id && !blockedIds.includes(p.id) && real(p.id));
  const rooms = { ...live.rooms };
  for (const [key, ids] of Object.entries(desk.hidden || {}))
    if (rooms[key]) {
      const removed = new Set(ids);
      rooms[key] = {
        ...rooms[key],
        letters: rooms[key].letters.filter((m) => !removed.has(m.id)),
      };
    }
  for (const k of blockedIds) delete rooms[k];
  const room = (id: string) => rooms[id] || room0;
  const folder = (id: string) => folderFor(desk.prefs[id], rooms[id], user.id, people[id]?.friend);
  const prepareMedia = useEffectEvent(() => {
    if (!user.registered || expired || state.lock || document.hidden) return warmMedia(user.id, []);
    const recent = Object.entries(rooms)
      .filter(([peer]) => folder(peer) === 'Messages')
      .flatMap(([, r]) =>
        r.letters.filter(
          (m) =>
            !m.sending &&
            !m.ephemeral &&
            (m.kind === 'photo' || m.kind === 'audio') &&
            m.url?.startsWith('/api/media/') &&
            m.at > Date.now() - dayMs,
        ),
      )
      .sort((a, b) => b.at - a.at);
    warmMedia(
      user.id,
      recent.map((m) => m.url!),
    );
  });
  useEffect(() => {
    const start = () => prepareMedia();
    const timer = setTimeout(start, 100);
    document.addEventListener('visibilitychange', start);
    window.addEventListener('online', start);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', start);
      window.removeEventListener('online', start);
    };
  }, [live.rooms, user.id, user.registered, state.lock, expired, desk.prefs]);
  useEffect(() => () => warmMedia('', []), [user.id]);
  const displayName = (id: string) => desk.prefs[id]?.nickname || people[id]?.nick || people[id]?.name || 'Contact';
  const [visible, showWindow] = useState(true);
  const currentChat = visible && !closing && !expired && !state.lock ? chatId : '';
  const unread = (id: string) =>
    currentChat === id
      ? 0
      : Math.max(
          desk.prefs[id]?.unread ? 1 : 0,
          room(id).letters.filter((m) => m.at > (room(id).reads[user.id] || 0) && m.by !== user.id).length,
        );
  const unreadTotal = Object.keys(rooms).reduce((n, id) => n + (folder(id) === 'Messages' ? unread(id) : 0), 0);
  const posts = [...live.moments]
    .filter((p) => !blockedIds.includes(p.by) && (p.highlighted || p.at > now - dayMs))
    .sort((a, b) => b.at - a.at);
  const notices = alerts(
    desk,
    rooms,
    user.id,
    false,
    new Set(directory.filter((p) => folder(p.id) === 'Messages').map((v) => v.id)),
  );
  const friendships = (live.friendships || []).filter((f) => !blockedIds.includes(f.person.id));
  const friendRequests = friendships.filter((f) => !f.outgoing && !f.accepted).length;
  const showDiscovery =
    !!desk.welcomeUntil &&
    now < desk.welcomeUntil &&
    !desk.history &&
    !Object.keys(live.rooms).length &&
    !friendships.some((f) => f.accepted) &&
    !desk.calls.length;
  const finishWelcome = useEffectEvent(() =>
    update((d) => {
      delete d.welcomeUntil;
    }),
  );
  useEffect(() => {
    if (desk.welcomeUntil && !showDiscovery && !state.lock && user.registered) finishWelcome();
  }, [desk.welcomeUntil, showDiscovery, state.lock, user.registered]);
  const [groupData, setGroups] = useState<{ owner: string; groups: Group[] }>({
    owner: '',
    groups: [],
  });
  const groups = groupData.owner === user.id ? groupData.groups : [];
  const groupAlerts = groups.filter((g) => g.role === 'invited' || (!g.muted && g.unread > 0));
  const groupUnread = groupAlerts.reduce((n, g) => n + (g.role === 'invited' ? 1 : g.unread), 0);
  useEffect(() => {
    if (!user.registered || state.lock || expired) return;
    let seq = 0;
    const load = async () => {
      if (document.hidden) return;
      const run = ++seq;
      try {
        const v = await request<{ groups: Group[] }>('groups');
        if (seq === run) setGroups({ owner: user.id, groups: v.groups });
      } catch {
        /* Preserve visible groups until reconnect. */
      }
    };
    void load();
    const t = setInterval(load, streaming ? 24000 : 3500);
    window.addEventListener('bc:group', load);
    document.addEventListener('visibilitychange', load);
    return () => {
      seq++;
      clearInterval(t);
      window.removeEventListener('bc:group', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [user.id, user.registered, streaming, expired, state.lock]);
  const seenKeys = new Set(desk.seenAlerts || []);
  const newNotice = (n: (typeof notices)[number]) =>
    n.peer !== currentChat &&
    n.at > (desk.alertReadAt || 0) &&
    !seenKeys.has(n.key) &&
    (!n.key.startsWith('n') || n.at > (room(n.peer).reads[user.id] || 0));
  const alertCount = groupAlerts.length + friendRequests + notices.filter(newNotice).length;
  const hasAlerts = alertCount > 0;
  function set(next: Boot) {
    latest.current = next;
    setState(next);
  }
  function toast(text: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(''), 2400);
  }
  const error = (e: unknown) => {
    if (e instanceof ApiError && e.code === 'AUTH_REQUIRED') return;
    toast(
      e instanceof Error && ['TimeoutError', 'AbortError'].includes(e.name)
        ? 'Connection interrupted. Please retry.'
        : e instanceof Error
          ? e.message
          : 'Please try again.',
    );
  };
  function buzz(ms = 10) {
    if (latest.current.desk.haptics && typeof navigator !== 'undefined') navigator.vibrate?.(ms);
  }
  async function flush() {
    if (
      !ready.current ||
      offline.current ||
      paused.current ||
      switching.current ||
      saving.current ||
      revision.current === saved.current ||
      latest.current.lock
    )
      return;
    saving.current = true;
    const v = revision.current,
      id = latest.current.user.id;
    try {
      await request('session', {
        op: 'save',
        owner: latest.current.user.id,
        desk: latest.current.desk,
      });
      if (id === latest.current.user.id) saved.current = v;
      retry.current = 1000;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        void poll();
        return;
      }
      if (retry.current === 1000 && e instanceof ApiError) error(e);
      retry.current = Math.min(60000, retry.current * 2);
    } finally {
      saving.current = false;
      if (saved.current !== revision.current) savingTimer.current = setTimeout(flush, retry.current);
    }
  }
  function update(recipe: (d: Desk) => void) {
    set(
      produce(latest.current, (s) => {
        recipe(s.desk);
      }),
    );
    revision.current++;
    if (savingTimer.current) clearTimeout(savingTimer.current);
    savingTimer.current = setTimeout(flush, 140);
  }
  function pref(id: string, values: Partial<Desk['prefs'][string]>) {
    update((d) => {
      d.prefs[id] = { ...d.prefs[id], ...values };
    });
  }
  function changeCall(c: CallState | null) {
    inCall.current = c;
    setCall(c);
  }
  function startCall(id: string, incoming = false) {
    if (blockedIds.includes(id)) {
      toast('Unblock this person to call.');
      return;
    }
    if (real(id) && !allowed('Calls')) return;
    if (real(id) && !latest.current.user.registered) {
      joinFor(people[id]?.username || '');
      return;
    }
    if (inCall.current) {
      if (inCall.current.id === id) {
        changeCall({ ...inCall.current, mini: false });
        return;
      }
      toast('End your current call first.');
      return;
    }
    buzz();
    find(null);
    changeCall({ id, sid: uid(), incoming });
  }
  function inspectSignals(signals: Signal[]) {
    if (latest.current.user.restriction?.scopes.includes('Calls')) return;
    for (const s of signals) {
      if (s.type !== 'ring' || seenSignals.current.has(s.id)) continue;
      seenSignals.current.add(s.id);
      if (
        Date.now() - s.at > 36000 ||
        signals.some((e) => e.call === s.call && (e.type === 'end' || e.type === 'reject'))
      )
        continue;
      if (inCall.current) {
        if (inCall.current.sid !== s.call)
          void request('sync', {
            op: 'signal',
            signal: { to: s.from, call: s.call, type: 'reject', data: '' },
          }).catch(() => {});
        continue;
      }
      changeCall({ id: s.from, sid: s.call, incoming: true });
    }
  }
  function notify(id: string, name: string, last: Letter, category: 'Messages' | 'Together' | 'Games' = 'Messages') {
    if (latest.current.desk.notices?.[category] === false) return;
    const config = latest.current.desk.prefs[id];
    if (
      document.hidden ||
      active.current === id ||
      config?.muted ||
      (config?.folder && config.folder !== 'Messages') ||
      inCall.current
    )
      return;
    if (latest.current.desk.vibration !== false) buzz(22);
    if (latest.current.desk.banners !== false && !document.querySelector('.peek-sheet,.notice-sheet'))
      setBanner({
        id,
        name: config?.nickname || name,
        key: last.id,
        label:
          category === 'Games'
            ? 'Invited you to play'
            : latest.current.desk.previews === false
              ? 'New message'
              : preview(last).slice(0, 160) || 'New message',
      });
    if (latest.current.desk.sounds !== false) playAlert('drop');
  }
  async function poll() {
    if (
      !latest.current.user.registered ||
      !ready.current ||
      offline.current ||
      paused.current ||
      switching.current ||
      document.hidden
    )
      return;
    if (blockingWrites.current || polling.current) {
      pendingSync.current = true;
      return;
    }
    polling.current = true;
    pendingSync.current = false;
    const run = ++sequence.current;
    try {
      const response = await fetch('/api/sync', {
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
        headers: {
          ...(tag.current ? { 'If-None-Match': tag.current } : {}),
          'X-Room-Versions': Object.values(latest.current.live.versions || {})
            .slice(0, 128)
            .join(','),
        },
      });
      if (response.status === 304 || sequence.current !== run || blockingWrites.current) return;
      const result = (await response.json()) as Pick<Boot, 'live' | 'lock'> & {
        owner: string;
        user: Self;
        error?: string;
      };
      if (response.status === 401) {
        lostAuth();
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Unable to refresh.');
      if (sequence.current !== run || blockingWrites.current) return;
      tag.current = response.headers.get('etag') || '';
      if (result.lock) {
        changeCall(null);
        set({ ...latest.current, lock: result.lock });
        return;
      }
      if (latest.current.lock || result.owner !== latest.current.user.id) {
        expire();
        return;
      }
      for (const [id, version] of Object.entries(result.live.versions || {})) {
        if (result.live.rooms[id]) continue;
        const current = latest.current.live;
        if (!current.rooms[id] || version !== current.versions?.[id]) {
          tag.current = '';
          pendingSync.current = true;
          return;
        }
        result.live.rooms[id] = current.rooms[id];
      }
      for (const [id, old] of Object.entries(latest.current.live.rooms)) {
        const failed = old.letters.filter((m) => m.failed || m.sending);
        if (!failed.length || removed.current.has(id) || result.user.blocked?.includes(id)) continue;
        const fresh = (result.live.rooms[id] ??= blankRoom());
        if (fresh === old) continue;
        // The HTTP response and live ACK can both get lost after a commit.
        // A fresh server snapshot is equally authoritative. Release the lane
        // now instead of waiting for a timeout and replaying a committed ID.
        const committed = new Map(fresh.letters.map((m) => [m.id, m]));
        for (const m of failed) {
          const match = committed.get(m.id);
          if (match?.by === result.owner) confirmMessage(result.owner, match);
        }
        fresh.letters = preserveSendOrder(fresh.letters, old.letters, result.owner);
      }
      for (const [id, r] of Object.entries(result.live.rooms)) {
        const until = latest.current.live.rooms[id]?.typing[id] || 0;
        if (until > Date.now() && r !== latest.current.live.rooms[id]) r.typing[id] = until;
        const prev = latest.current.live.rooms[id],
          last = r.letters.at(-1);
        if (
          last &&
          last.by === id &&
          last.id !== prev?.letters.at(-1)?.id &&
          last.at > (r.reads[result.owner] || 0) &&
          Date.now() - last.at < 15000
        ) {
          const sender = result.live.people.find((p) => p.id === id);
          if (sender && folderFor(latest.current.desk.prefs[id], r, result.owner, sender.friend) === 'Messages')
            notify(
              id,
              sender.name,
              last,
              last.kind === 'match'
                ? 'Games'
                : ['invite', 'game', 'pulse', 'request', 'affection'].includes(last.kind || '')
                  ? 'Together'
                  : 'Messages',
            );
        }
      }
      if (result.user?.restriction?.scopes.includes('Calls') && inCall.current) changeCall(null);
      const activePerson = active.current;
      if (
        activePerson &&
        latest.current.live.rooms[activePerson]?.letters.length &&
        !result.live.rooms[activePerson] &&
        !result.live.people.some((v) => v.id === activePerson)
      ) {
        active.current = '';
        setChatId('');
        setBrushTarget('');
      }
      set({
        ...latest.current,
        user: result.user || latest.current.user,
        live: result.live,
      });
      inspectSignals(result.live.signals);
      setNow(Date.now());
    } catch {
      /* Offline: preserve the current UI. The next stream refresh reconciles it. */
    } finally {
      polling.current = false;
      if (!blockingWrites.current && pendingSync.current) void poll();
    }
  }
  async function arena(id: string, action: ArenaAction) {
    if (!real(id)) throw Error('Choose a member to play live.');
    if (!allowed('Messages')) return;
    if (!latest.current.user.registered) {
      joinFor(people[id]?.username || '');
      return;
    }
    tag.current = '';
    sequence.current++;
    busy.current++;
    blockingWrites.current++;
    const lane = latest.current.user.id + ':' + id;
    tail.current.delete(lane);
    const task = (lanes.current.get(lane) || Promise.resolve()).then(() =>
      request<{ match: import('@/lib/match').Match }>('sync', {
        op: 'room',
        peer: id,
        action,
      }),
    );
    const completion = task.then(
      () => {},
      () => {},
    );
    lanes.current.set(lane, completion);
    void completion.finally(() => {
      if (lanes.current.get(lane) === completion) lanes.current.delete(lane);
    });
    try {
      const { match } = await task;
      if (match)
        set(
          produce(latest.current, (s) => {
            const r = (s.live.rooms[id] ??= blankRoom());
            if (s.live.versions) delete s.live.versions[id];
            r.matches ??= {};
            r.matches[action.game] = match;
          }),
        );
    } finally {
      busy.current--;
      blockingWrites.current--;
      void poll();
    }
  }
  // Independent ordered lanes keep a stalled peer from freezing other conversations.
  const tail = useRef(new Map<string, { peer: string; items: Letter[]; task?: Promise<void> }>());
  const transfers = useRef(new Map<string, AbortController>());
  const commitWaiters = useRef(new Map<string, (at: number) => void>());
  function confirmMessage(owner: string, item: { id: string; at: number }) {
    outbox.current.remove(owner, item.id);
    commitWaiters.current.get(owner + ':' + item.id)?.(item.at);
  }
  function acknowledgeSend(owner: string, peer: string, items: { id: string; at: number }[]) {
    if (owner !== latest.current.user.id) return;
    const room = latest.current.live.rooms[peer];
    const times = new Map(items.map((m) => [m.id, m.at]));
    const known = room?.letters.filter((m) => m.by === owner && times.has(m.id)) || [];
    for (const item of items) confirmMessage(owner, item);
    if (known.length !== items.length) {
      tag.current = '';
      pendingSync.current = true;
      void poll();
    }
    if (!known.some((m) => m.sending || m.failed || m.at !== times.get(m.id))) return;
    if (polling.current) {
      sequence.current++;
      pendingSync.current = true;
    }
    tag.current = '';
    set(
      produce(latest.current, (s) => {
        const letters = s.live.rooms[peer]?.letters;
        if (!letters) return;
        if (s.live.versions) delete s.live.versions[peer];
        for (const m of letters) {
          const at = times.get(m.id);
          if (at && m.by === owner) {
            m.at = at;
            delete m.sending;
            delete m.failed;
          }
        }
        const confirmed = letters.filter((m) => !m.failed && !m.sending).sort((a, b) => a.at - b.at);
        s.live.rooms[peer].letters = preserveSendOrder(confirmed, letters, owner);
      }),
    );
  }
  function push(body: object, sent?: { peer: string; id: string; ids?: string[] }) {
    tag.current = '';
    sequence.current++;
    const owner = latest.current.user.id;
    const op = (body as { action?: Action }).action;
    const plain =
      sent && op?.op === 'send' && !op.message.kind && !latest.current.live.rooms[sent.peer]?.vanish
        ? op.message
        : undefined;
    const peer = (body as { peer?: string }).peer;
    const lane = peer ? owner + ':' + peer : '';
    // act() has already journaled durable texts. While recovering, keep newer
    // sends behind the oldest unconfirmed ID without creating more failed tasks.
    if (plain && durableMessage(plain) && retryPeers.current.has(lane)) return Promise.resolve();
    if (sent) for (const id of sent.ids || [sent.id]) sendingIds.current.add(id);
    const previous = tail.current.get(lane);
    if (plain && previous && previous.peer === sent?.peer && previous.items.length < 40) {
      previous.items.push(plain);
      return previous.task!;
    }
    const batch =
      plain && sent
        ? {
            peer: sent.peer,
            items: [plain],
            task: undefined as Promise<void> | undefined,
          }
        : null;
    if (batch) tail.current.set(lane, batch);
    else tail.current.delete(lane);
    busy.current++;
    if (!sent) blockingWrites.current++;
    // A short fixed window combines rapid keystrokes without delaying a batch
    // that has already waited behind another write. Never restart on input.
    const previousTask = lane ? lanes.current.get(lane) : queue.current;
    const start =
      previousTask?.catch(() => {}) || (batch ? new Promise<void>((done) => setTimeout(done, 35)) : Promise.resolve());
    const task = start.then(async () => {
      if (batch && batch === tail.current.get(lane)) tail.current.delete(lane);
      if (batch && sent) sent.ids = batch.items.map((m) => m.id);
      const allIds = sent?.ids || (sent ? [sent.id] : []);
      async function commit(payload: object, ids: string[]) {
        for (let attempt = 0; ; attempt++) {
          if (sent && retryPeers.current.has(lane)) throw new Error('Waiting for connection.');
          if (sent && (removed.current.has(sent.peer) || latest.current.user.blocked?.includes(sent.peer)))
            throw new ApiError('This contact is unavailable.', undefined, 403);
          if (latest.current.user.id !== owner || paused.current || switching.current)
            throw new Error('Session changed.');
          try {
            // A transaction's stream acknowledgement can beat its HTTP response.
            // Once every ID is committed, abort only the redundant HTTP wait.
            const controller = new AbortController();
            if (batch) transfers.current.set(lane, controller);
            const timer = setTimeout(() => controller.abort(), batch && !attempt ? 5000 : 8000);
            const committed = new Map<string, number>();
            const ack = new Promise<{ at?: number; times?: number[] }>((resolve) => {
              for (const id of ids)
                commitWaiters.current.set(owner + ':' + id, (at) => {
                  committed.set(id, at);
                  if (committed.size === ids.length)
                    resolve({
                      at: committed.get(ids[0]),
                      times: ids.map((id) => committed.get(id)!),
                    });
                });
            });
            try {
              const result = await Promise.race([
                request<{ at?: number; times?: number[] }>('sync', { ...payload, owner }, controller.signal),
                ack,
              ]);
              if (ids.length && (!result.at || (ids.length > 1 && result.times?.length !== ids.length)))
                throw new Error('Missing delivery confirmation.');
              return result;
            } finally {
              if (transfers.current.get(lane) === controller) transfers.current.delete(lane);
              controller.abort();
              clearTimeout(timer);
              for (const id of ids) commitWaiters.current.delete(owner + ':' + id);
            }
          } catch (e) {
            if (
              (!sent && op?.op !== 'place' && !(op?.op === 'react' && op.mode === 'set')) ||
              attempt >= 1 ||
              (!batch && e instanceof Error && e.name === 'AbortError') ||
              (e instanceof ApiError && e.status && e.status < 500 && ![408, 425].includes(e.status))
            )
              throw e;
            await new Promise((resolve) => setTimeout(resolve, 220));
          }
        }
      }
      async function deliver(ids: string[], items?: Letter[]): Promise<void> {
        const payload = items
          ? items.length === 1
            ? { op: 'room', peer, action: { op: 'send', message: items[0] } }
            : { op: 'texts', peer, items }
          : body;
        try {
          const response = await commit(payload, ids);
          if (sent && response.at)
            acknowledgeSend(
              owner,
              sent.peer,
              ids.map((id, i) => ({
                id,
                at: response.times?.[i] ?? response.at!,
              })),
            );
        } catch (e) {
          // A single invalid text must never mark its valid neighbours failed.
          // Keep order and original IDs even if the first attempt was ambiguous.
          if (
            items &&
            items.length > 1 &&
            e instanceof ApiError &&
            e.code !== 'NETWORK_RESPONSE' &&
            [400, 409, 413, 422].includes(e.status || 0)
          ) {
            const cut = Math.ceil(items.length / 2);
            await deliver(ids.slice(0, cut), items.slice(0, cut));
            await deliver(ids.slice(cut), items.slice(cut));
            return;
          }
          failed(e, new Set(ids));
        }
      }
      function failed(e: unknown, ids: Set<string>) {
        pendingSync.current = true;
        if (sent && owner === latest.current.user.id) {
          const entries = outbox.current.get(owner).filter((v) => ids.has(v.message.id));
          const temporary =
            !(e instanceof ApiError) ||
            e.code === 'NETWORK_RESPONSE' ||
            !e.status ||
            e.status >= 500 ||
            [401, 408, 425, 429].includes(e.status);
          const keep = temporary && entries.length > 0;
          if (keep && !retryPeers.current.has(lane)) {
            retryPeers.current.set(lane, { until: Date.now() + 900 });
          } else if (!temporary) {
            for (const v of entries) outbox.current.write({ ...v, failed: true });
          }
          set(
            produce(latest.current, (d) => {
              for (const m of d.live.rooms[sent!.peer]?.letters ?? [])
                if (m.sending && ids.has(m.id)) {
                  if (keep && entries.some((v) => v.message.id === m.id)) {
                    // Show pending messages while offline instead of silently dropping them.
                    delete m.failed;
                  } else {
                    delete m.sending;
                    m.failed = true;
                  }
                }
            }),
          );
          // The queued bubble owns the retry state. Brief outages recover silently.
          if (keep) return;
          if (!(e instanceof ApiError) || (e.status ?? 0) >= 500) {
            toast('Message not sent. Tap Retry in the chat.');
            return;
          }
        }
        error(e);
      }
      try {
        await deliver(allIds, batch?.items);
      } finally {
        for (const id of allIds) sendingIds.current.delete(id);
        busy.current--;
        if (!sent) blockingWrites.current--;
        if (!blockingWrites.current && pendingSync.current) {
          pendingSync.current = false;
          void poll();
        }
      }
    });
    if (batch) batch.task = task;
    if (lane) {
      lanes.current.set(lane, task);
      void task
        .finally(() => {
          if (lanes.current.get(lane) === task) lanes.current.delete(lane);
        })
        .catch(() => {});
    } else queue.current = task.catch(() => {});
    return task;
  }
  function retryMessage(peer: string, letter: Letter) {
    if (!letter.failed || letter.by !== latest.current.user.id || !allowed('Messages')) return;
    const message = { ...letter };
    delete message.failed;
    set(
      produce(latest.current, (s) => {
        const r = s.live.rooms[peer];
        if (r) r.letters = r.letters.filter((m) => m.id !== letter.id || !m.failed);
      }),
    );
    act(peer, { op: 'send', message });
  }
  const recoverOutbox = useEffectEvent((online = false) => {
    const state = latest.current;
    const owner = state.user.id;
    if (
      !state.user.registered ||
      !ready.current ||
      paused.current ||
      switching.current ||
      state.lock ||
      restricted('Messages')
    )
      return;
    const entries = outbox.current.get(owner);
    const pending = entries.filter((v) => {
      const m = state.live.rooms[v.peer]?.letters.find((l) => l.id === v.message.id);
      if (m && m.by === owner && !m.sending && !m.failed) {
        confirmMessage(owner, m);
        return false;
      }
      if (
        state.desk.hidden?.[v.peer]?.includes(v.message.id) ||
        state.user.blocked?.includes(v.peer) ||
        removed.current.has(v.peer)
      ) {
        outbox.current.remove(owner, v.message.id);
        return false;
      }
      return true;
    });
    // Clear stale backoff after a late ACK, block or explicit removal. New
    // sends to that chat must not inherit a previous outage indefinitely.
    const waiting = new Set(pending.filter((v) => !v.failed).map((v) => owner + ':' + v.peer));
    for (const key of retryPeers.current.keys())
      if (key.startsWith(owner + ':') && !waiting.has(key)) retryPeers.current.delete(key);
    if (!pending.length) return;
    const missing = pending.filter((v) => !state.live.rooms[v.peer]?.letters.some((m) => m.id === v.message.id));
    if (missing.length) {
      const known = new Set(state.live.people.map((p) => p.id));
      const profiles = missing.filter((v) => v.name && v.handle && !known.has(v.peer));
      if (profiles.length)
        remember(
          profiles.map((v) => ({
            id: v.peer,
            name: v.name!,
            username: v.handle!,
            pic: '',
          })),
        );
      set(
        produce(latest.current, (s) => {
          for (const v of missing) {
            const r = (s.live.rooms[v.peer] ??= blankRoom());
            if (s.live.versions) delete s.live.versions[v.peer];
            r.letters.push({
              ...v.message,
              sending: !v.failed,
              failed: v.failed,
            });
          }
        }),
      );
    }
    // navigator.onLine is a hint, not proof of reachability. Probe on the
    // regular recovery timer too, including when the browser misses 'online'.
    if (document.hidden) return;
    for (const peer of [...new Set(pending.map((v) => v.peer))]) {
      const k = owner + ':' + peer;
      const backoff = retryPeers.current.get(k);
      if (backoff && !online && Date.now() < backoff.until) continue;
      if (backoff) {
        // All earlier lane tasks must finish deferring before any replay can
        // append new work. Otherwise later messages can overtake the retry.
        if (lanes.current.has(k)) continue;
        retryPeers.current.delete(k);
      }
      // Replay using stable IDs and original order. Mixed old/new batches are idempotent.
      for (const v of pending.filter((x) => x.peer === peer && !x.failed)) {
        if (sendingIds.current.has(v.message.id)) continue;
        if (latest.current.live.rooms[peer]?.vanish) {
          outbox.current.write({ ...v, failed: true });
          set(
            produce(latest.current, (s) => {
              const m = s.live.rooms[peer]?.letters.find((m) => m.id === v.message.id);
              if (m) {
                delete m.sending;
                m.failed = true;
              }
            }),
          );
          continue;
        }
        void push({ op: 'room', peer, action: { op: 'send', message: v.message } }, { peer, id: v.message.id });
      }
    }
  });
  useEffect(() => {
    if (!user.registered || expired || state.lock) return;
    const resume = () => recoverOutbox(true);
    const retryNow = (event: Event) => {
      const peer = (event as CustomEvent<string>).detail;
      if (peer) transfers.current.get(user.id + ':' + peer)?.abort();
      recoverOutbox(true);
    };
    const first = setTimeout(() => recoverOutbox(), 120);
    const timer = setInterval(() => recoverOutbox(), 1500);
    window.addEventListener('online', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('bc:retry-outbox', retryNow);
    document.addEventListener('visibilitychange', resume);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener('online', resume);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('bc:retry-outbox', retryNow);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [user.id, user.registered, expired, state.lock]);
  // Receipts bypass the media/action queue. Collapse each burst to one
  // acknowledgement per peer. A read also implies successful delivery.
  type ReceiptQueue = {
    owner: string;
    peer: string;
    delivered?: Letter;
    read?: Letter;
    running: boolean;
    failures: number;
    timer?: ReturnType<typeof setTimeout>;
  };
  const acknowledgements = useRef(new Map<string, ReceiptQueue>());
  function pumpReceipts(key: string, q: ReceiptQueue) {
    if (q.running || q.timer) return;
    if (
      latest.current.user.id !== q.owner ||
      paused.current ||
      switching.current ||
      latest.current.lock ||
      latest.current.user.blocked?.includes(q.peer) ||
      removed.current.has(q.peer)
    ) {
      acknowledgements.current.delete(key);
      return;
    }
    const room = latest.current.live.rooms[q.peer];
    if (!room) {
      acknowledgements.current.delete(key);
      return;
    }
    if (q.read && (room.reads[q.owner] || 0) >= q.read.at) q.read = undefined;
    if (q.delivered && Math.max(room.delivered?.[q.owner] || 0, room.reads[q.owner] || 0) >= q.delivered.at)
      q.delivered = undefined;
    const m = q.read || q.delivered;
    if (!m) {
      acknowledgements.current.delete(key);
      return;
    }
    const read = !!q.read;
    q.running = true;
    void request('sync', { op: 'receipt', owner: q.owner, peer: q.peer, id: m.id, read }, AbortSignal.timeout(5000))
      .then(() => {
        q.failures = 0;
        if (latest.current.user.id !== q.owner) return;
        if (polling.current) {
          sequence.current++;
          pendingSync.current = true;
        }
        tag.current = '';
        set(
          produce(latest.current, (s) => {
            const r = s.live.rooms[q.peer];
            if (!r) return;
            (r.delivered ??= {})[q.owner] = Math.max(r.delivered?.[q.owner] || 0, m.at);
            if (read) r.reads[q.owner] = Math.max(r.reads[q.owner] || 0, m.at);
          }),
        );
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status && e.status < 500 && ![401, 408, 425, 429].includes(e.status)) {
          if (read && q.read?.id === m.id) q.read = undefined;
          if (!read && q.delivered?.id === m.id) q.delivered = undefined;
        } else q.failures++;
      })
      .finally(() => {
        q.running = false;
        if (q.failures) {
          q.timer = setTimeout(
            () => {
              q.timer = undefined;
              pumpReceipts(key, q);
            },
            Math.min(2200, 180 * Math.pow(2, Math.min(4, q.failures - 1))),
          );
        } else pumpReceipts(key, q);
      });
  }
  function receipt(peer: string, m: Letter, read: boolean) {
    const owner = latest.current.user.id,
      key = owner + ':' + peer,
      r = latest.current.live.rooms[peer];
    if (!r || m.by !== peer || (r.reads[owner] || 0) >= m.at || (!read && (r.delivered?.[owner] || 0) >= m.at)) return;
    const q = acknowledgements.current.get(key) || {
      owner,
      peer,
      running: false,
      failures: 0,
    };
    const lane = read ? 'read' : 'delivered';
    if (!q[lane] || q[lane]!.at < m.at) q[lane] = m;
    acknowledgements.current.set(key, q);
    pumpReceipts(key, q);
  }
  const deliverNew = useEffectEvent(() => {
    for (const [id, r] of Object.entries(latest.current.live.rooms)) {
      if (blockedIds.includes(id)) continue;
      const m = r.letters.findLast((l) => l.by === id);
      if (m) receipt(id, m, false);
    }
  });
  useEffect(() => {
    if (!user.registered || state.lock || expired) return;
    const t = setTimeout(deliverNew, 55);
    return () => clearTimeout(t);
  }, [live.rooms, user.id, user.registered, state.lock, expired]);
  function markRead(id: string, renderedId?: string) {
    if (
      renderedId &&
      (document.hidden || active.current !== id || document.querySelector('[data-layer]:not(.emoji-board)'))
    )
      return;
    if (latest.current.desk.prefs[id]?.unread) pref(id, { unread: false });
    const m = latest.current.live.rooms[id]?.letters.findLast(
      (l) => l.by === id && (!renderedId || renderedId === l.id),
    );
    if (m) receipt(id, m, true);
  }
  function act(id: string, action: Action, actor = latest.current.user.id) {
    if (!real(id)) return;
    if (real(id)) {
      if (
        action.op === 'send' &&
        (!allowed('Messages') || (action.message.kind === 'request' && !allowed('Couple requests')))
      )
        return;
      if (action.op === 'couple' && action.on && !allowed('Couple requests')) return;
    }
    if (action.op === 'react' || action.op === 'place') {
      if (!allowed('Messages')) return;
      const key = action.id;
      const target = latest.current.live.rooms[id]?.letters.find((m) => m.id === key);
      if (!target || target.sending || target.failed) return toast('Message unavailable.');
      // Resolve a second tap to an explicit removal before the request is queued.
      if (action.op === 'react')
        action = {
          ...action,
          mode: 'set',
          text: target.reactions?.[actor] === action.text ? '' : action.text,
        };
    }
    if (action.op === 'vanish' && action.on) clearComposerDrafts(latest.current.user.id, id);
    if (action.op === 'undo') {
      outbox.current.remove(latest.current.user.id, action.id);
      const m = room(id).letters.find((m) => m.id === action.id && m.by === user.id);
      if (m?.url && ['photo', 'audio', 'video'].includes(m.kind || '')) void forget(user.id, m.url);
    }
    if (action.op === 'typing') {
      if (latest.current.desk.typing !== false)
        void request('sync', {
          op: 'room',
          peer: id,
          action: { ...action, order: Date.now() },
        }).catch(() => {});
      return;
    }
    if (action.op === 'leave' && !latest.current.live.rooms[id]?.vanish) return;
    if (action.op === 'read') {
      if (document.hidden || active.current !== id || document.querySelector('[data-layer]:not(.emoji-board)')) return;
      const r = latest.current.live.rooms[id],
        m = r?.letters.findLast((l) => l.by === id);
      if (m) receipt(id, m, true);
      return;
    }
    const network = real(id),
      t = Date.now();
    if (action.op === 'send' && durableMessage(action.message) && !latest.current.live.rooms[id]?.vanish) {
      const person = people[id];
      if (
        !outbox.current.put(latest.current.user.id, id, action.message, person?.name, person?.username) &&
        !warning.current
      ) {
        warning.current = true;
        toast('Browser storage is full or disabled. Keep this tab open until messages send.');
      }
    }
    const edit = (d: Pick<Desk, 'rooms'>) => {
      const r = (d.rooms[id] ??= blankRoom());
      apply(r, action, actor, actor === id ? latest.current.user.id : id, t, network);
      if (action.op === 'send' && network && r.letters.at(-1)?.id === action.message.id)
        r.letters.at(-1)!.sending = true;
    };
    if (network) {
      set(
        produce(latest.current, (s) => {
          if (s.live.versions) delete s.live.versions[id];
          edit(s.live);
        }),
      );
      if (
        ['choice', 'quiz', 'pairs', 'answer', 'adopt', 'couple', 'care', 'gift', 'hunt', 'affinity', 'closer'].includes(
          action.op,
        )
      )
        pendingSync.current = true;
      void push(
        { op: 'room', peer: id, action },
        action.op === 'send' ? { peer: id, id: action.message.id } : undefined,
      );
      if (action.op === 'send' && latest.current.desk.prefs[id]?.folder === 'Unknown Senders')
        pref(id, { folder: 'Messages' });
    } else update(edit);
    if (action.op === 'send') setNow(t);
  }
  function sendStickers(peer: string, tokens: string[], reply?: string) {
    if (!tokens.length || !allowed('Messages')) return;
    const owner = latest.current.user.id,
      at = Date.now();
    const items = tokens.map((sticker) => ({ id: uid(), sticker }));
    set(
      produce(latest.current, (s) => {
        if (s.live.versions) delete s.live.versions[peer];
        const r = (s.live.rooms[peer] ??= blankRoom());
        for (const [i, item] of items.entries()) {
          apply(
            r,
            {
              op: 'send',
              message: {
                ...item,
                at,
                by: owner,
                kind: 'sticker',
                text: 'Sticker',
                reply: i === 0 ? reply : undefined,
                sending: true,
              },
            },
            owner,
            peer,
            at + i,
            true,
          );
        }
      }),
    );
    if (!latest.current.live.rooms[peer]?.vanish) {
      const p = people[peer];
      for (const item of items) {
        const m = latest.current.live.rooms[peer]?.letters.find((l) => l.id === item.id);
        if (m && !outbox.current.put(owner, peer, m, p?.name, p?.username) && !warning.current) {
          warning.current = true;
          toast('Browser storage is unavailable. Keep this tab open until messages send.');
        }
      }
    }
    void push({ op: 'stickers', peer, reply, items }, { peer, id: items[0].id, ids: items.map((m) => m.id) });
    if (latest.current.desk.sounds !== false) playAlert('drop', 0.22);
    buzz();
  }
  function send(id: string, draft: Draft, _auto = true) {
    const m: Letter = {
      ...draft,
      id: uid(),
      at: Date.now(),
      by: latest.current.user.id,
      font: draft.font ?? (!draft.kind ? latest.current.desk.defaultFont : undefined),
      style: draft.style ?? (!draft.kind ? latest.current.desk.defaultStyle : undefined),
      fx:
        draft.fx ||
        (!draft.kind
          ? latest.current.desk.defaultEffect === 'None'
            ? undefined
            : latest.current.desk.defaultEffect || trigger(draft.text)
          : undefined),
    };
    act(id, { op: 'send', message: m });
    if (latest.current.desk.sounds !== false) playAlert('drop', 0.22);
    buzz();
    return m;
  }
  function open(id: string, letter?: string) {
    setBanner(null);
    focusOn(letter || '');
    if (blockedIds.includes(id)) {
      toast('Unblock this person first.');
      return;
    }
    if ((!people[id] && !real(id)) || removed.current.has(id)) {
      toast('This account is no longer available.');
      return;
    }
    inviteToDraw(null);
    if (real(id) && !latest.current.user.registered) {
      joinFor(people[id]?.username || '');
      return;
    }
    if (active.current && active.current !== id) act(active.current, { op: 'leave' });
    if (backTimer.current) clearTimeout(backTimer.current);
    setClosing(false);
    active.current = id;
    tabTo('Messages');
    setChatId(id);
    find(null);
    showStory('');
    showPost('');
    if (latest.current.desk.prefs[id]?.unread) pref(id, { unread: false });
  }
  function switchTab(next: Tab) {
    if (next !== 'Messages' && active.current) {
      const id = active.current;
      if (backTimer.current) clearTimeout(backTimer.current);
      active.current = '';
      setChatId('');
      focusOn('');
      setBrushTarget('');
      setClosing(false);
      act(id, { op: 'leave' });
    }
    tabTo(next);
  }
  function back() {
    const id = active.current;
    if (!id) return;
    mutedInvite.current = { id, until: Date.now() + 6500 };
    setBrushTarget('');
    setClosing(true);
    active.current = '';
    backTimer.current = setTimeout(
      () => {
        act(id, { op: 'leave' });
        setChatId('');
        setClosing(false);
      },
      latest.current.desk.motion ? 320 : 10,
    );
  }
  function erase(id: string) {
    clearComposerDrafts(latest.current.user.id, id);
    outbox.current.forgetPeer(latest.current.user.id, id);
    for (const m of room(id).letters)
      if (m.url && ['photo', 'audio', 'video'].includes(m.kind || '')) void forget(user.id, m.url);
    if (real(id)) void push({ op: 'room', peer: id, action: { op: 'clear' } });
    update((d) => {
      delete d.rooms[id];
      d.prefs[id] = { cleared: Date.now() };
    });
    if (real(id))
      set(
        produce(latest.current, (s) => {
          delete s.live.rooms[id];
          if (s.live.versions) delete s.live.versions[id];
        }),
      );
    if (active.current === id) back();
    toast('Conversation deleted');
  }
  function postChange(id: string, change: 'comment' | 'like' | 'save' | 'highlight' | 'delete', text = '') {
    if (change === 'save') {
      update((d) => {
        d.saved = d.saved.includes(id) ? d.saved.filter((s) => s !== id) : [...d.saved, id];
      });
      return;
    }
    const edit = (d: Pick<Desk, 'moments'>) => {
      const p = d.moments.find((p) => p.id === id);
      if (!p) return;
      if (change === 'delete') d.moments = d.moments.filter((m) => m.id !== id);
      if (change === 'highlight') p.highlighted = !p.highlighted;
      if (change === 'like')
        p.hearts = p.hearts.includes(user.id) ? p.hearts.filter((x) => x !== user.id) : [...p.hearts, user.id];
      if (change === 'comment') p.comments.push({ id: uid(), by: user.id, text });
    };
    if (real(id)) {
      set(
        produce(latest.current, (s) => {
          if (s.live.versions) delete s.live.versions[id];
          edit(s.live);
        }),
      );
      void push({ op: 'moment', change, id, text });
    } else update(edit);
  }
  async function publish(post: Moment) {
    tag.current = '';
    sequence.current++;
    await request('sync', { op: 'publish', post });
    set(
      produce(latest.current, (s) => {
        s.live.moments.unshift(post);
      }),
    );
    setNow(Date.now());
  }
  function share(p: Moment) {
    find({
      title: 'Share to Chat',
      mode: 'select',
      allowGroups: true,
      select: (id) => {
        send(id, {
          kind: 'post',
          url: p.id,
          text: p.text || 'Shared a moment',
        });
        open(id);
      },
    });
  }
  function remember(list: Person[]) {
    setExtra((old) => [...new Map([...old, ...list].map((p) => [p.id, p])).values()]);
  }
  async function auth(body: { op: string; [key: string]: unknown }) {
    if (offline.current && !paused.current) throw Error('Open bitchat in a separate tab and allow site data.');
    await flush();
    await Promise.allSettled([queue.current, ...lanes.current.values()]);
    switching.current = true;
    tag.current = '';
    sequence.current++;
    let result: Boot & {
      defaults?: Pick<Desk, 'defaultFont' | 'defaultStyle' | 'defaultEffect'>;
    };
    try {
      result = await request<Boot>('session', body);
      if (['login', 'register', 'logout', 'deleteAccount'].includes(body.op)) {
        paused.current = false;
        showLock(false);
        ready.current = true;
        showGames(null);
        offline.current = false;
        help(false);
      }
    } finally {
      switching.current = false;
    }
    if (result.defaults) {
      set({
        ...latest.current,
        desk: {
          ...latest.current.desk,
          defaultEffect: undefined,
          ...result.defaults,
        },
      });
      return;
    }
    if (result.user && result.user.id !== latest.current.user.id) clearPushAlerts(latest.current.user.id);
    if (result.user && !result.user.registered) ready.current = false;
    if (body.op === 'deleteAccount' || body.op === 'logout') clearComposerDrafts(latest.current.user.id);
    if (body.op === 'deleteAccount')
      for (const v of outbox.current.get(latest.current.user.id)) outbox.current.remove(v.owner, v.message.id);
    if (result.desk || result.lock) {
      clearInkState();
      setPairWith('');
      setOpenSpace('');
      setBanner(null);
      find(null);
      focusOn('');
      inviteToDraw(null);
      setBrushTarget('');
      showPost('');
      showStory('');
      showPhoto(null);
      removed.current.clear();
      if (backTimer.current) clearTimeout(backTimer.current);
      tag.current = '';
      sequence.current++;
      revision.current = saved.current = 0;
      set({ ...result, desk: result.desk || seedDesk() });
      active.current = '';
      setChatId('');
      setExtra([]);
      changeCall(null);
      tabTo('Messages');
    } else if (result.user) set({ ...latest.current, user: result.user });
    if (body.op === 'register') {
      active.current = '';
      setChatId('');
      setBrushTarget('');
      setExtra([]);
      tabTo('Messages');
    }
    const next = resume.current;
    setRegister(false);
    resume.current = '';
    if (next && ['register', 'login'].includes(body.op) && !result.lock)
      find({ title: 'Find People', mode: 'both', query: next });
    else find(null);
    if (latest.current.user.registered && !result.desk) void poll();
  }
  async function block(id: string, on: boolean) {
    tag.current = '';
    if (real(id)) {
      await request('safety', { op: 'block', subject: id, on });
      const blocks = new Set(latest.current.user.blocked);
      if (!on) removed.current.delete(id);
      if (on) {
        clearComposerDrafts(latest.current.user.id, id);
        outbox.current.forgetPeer(latest.current.user.id, id);
        blocks.add(id);
      } else blocks.delete(id);
      set(
        produce(latest.current, (s) => {
          s.user.blocked = [...blocks];
          if (on) {
            delete s.live.rooms[id];
            if (s.live.versions) delete s.live.versions[id];
          }
        }),
      );
    } else
      update((d) => {
        const blocks = new Set(d.localBlocks);
        if (on) blocks.add(id);
        else blocks.delete(id);
        d.localBlocks = [...blocks];
        if (on && d.rooms[id]) {
          const r = d.rooms[id];
          r.bond = blankRoom().bond;
          r.drawing = [];
          r.letters = r.letters.filter((m) => m.kind !== 'request' && !m.ephemeral);
        }
      });
    if (on) {
      if (games?.peer === id) showGames(null);
      if (active.current === id) {
        setChatId('');
        active.current = '';
      }
      if (inCall.current?.id === id) changeCall(null);
    }
    toast(on ? 'User blocked' : 'User unblocked');
    void poll();
  }
  const typingOrder = useRef(new Map<string, number>());
  function setConsent(id: string, consent: Consent | null) {
    if (removed.current.has(id) || latest.current.user.blocked?.includes(id)) return;
    if (polling.current) {
      sequence.current++;
      pendingSync.current = true;
    }
    tag.current = '';
    set(
      produce(latest.current, (d) => {
        const room = (d.live.rooms[id] ??= blankRoom());
        if (d.live.versions) delete d.live.versions[id];
        if (consent) room.consent = consent;
        else delete room.consent;
        room.typing[id] = 0;
      }),
    );
  }
  const incoming = useEffectEvent((event: StreamEvent) => {
    if (switching.current) return;
    const id = event.by;
    if (event.type === 'presence') {
      if (blockedIds.includes(id)) return;
      set(
        produce(latest.current, (d) => {
          const p = d.live.people.find((p) => p.id === id);
          if (p?.friend && (!p.activeMs || p.activeMs <= event.at)) {
            p.activeMs = event.at;
            p.activity = event.activity;
          }
        }),
      );
      setNow(Date.now());
      return;
    }
    if (event.type === 'consent') {
      if (blockedIds.includes(id)) return;
      const vote = event.consent;
      setConsent(id, vote);
      if (!people[id]) void poll();
      if (
        vote?.by === id &&
        !vote.accepted &&
        id !== active.current &&
        !document.hidden &&
        people[id] &&
        !desk.prefs[id]?.muted &&
        !inCall.current &&
        desk.notices?.Messages !== false &&
        desk.banners !== false &&
        folderFor(desk.prefs[id], latest.current.live.rooms[id], user.id, people[id]?.friend) === 'Messages'
      )
        setBanner({
          id,
          key: vote.sid,
          name: displayName(id),
          label: 'Invited you to Live Mode',
        });
      else setBanner((old) => (old?.id === id && old.label === 'Invited you to Live Mode' ? null : old));
      return;
    }
    if (event.type === 'group' || event.type === 'draft' || event.type === 'sealed' || event.type === 'notes') {
      if (!blockedIds.includes(id)) window.dispatchEvent(new CustomEvent('bc:' + event.type, { detail: event }));
      return;
    }
    if (event.type === 'reaction') {
      if (blockedIds.includes(id) || removed.current.has(id)) return;
      if (!latest.current.live.rooms[id]?.letters.some((m) => m.id === event.id)) {
        void poll();
        return;
      }
      if (polling.current) {
        sequence.current++;
        pendingSync.current = true;
      }
      tag.current = '';
      set(
        produce(latest.current, (s) => {
          if (s.live.versions) delete s.live.versions[id];
          apply(
            s.live.rooms[id],
            { op: 'react', id: event.id, mode: 'set', text: event.text },
            id,
            s.user.id,
            Date.now(),
            true,
          );
        }),
      );
      return;
    }
    if (event.type === 'selfRead') {
      const owner = latest.current.user.id;
      if (!latest.current.live.rooms[id]) return;
      set(
        produce(latest.current, (s) => {
          const r = s.live.rooms[id];
          r.reads[owner] = Math.max(r.reads[owner] || 0, event.at);
        }),
      );
      return;
    }
    if (event.type === 'activity') {
      if (blockedIds.includes(id) || (!latest.current.live.rooms[id] && (id !== active.current || !people[id]))) return;
      const typing = event.kind === 'typing';
      if (typing && event.time) {
        const before = typingOrder.current.get(id) || 0;
        if (event.time < before && before - event.time < 30000) return;
        typingOrder.current.set(id, event.time);
      }
      if (!typing && polling.current) {
        sequence.current++;
        pendingSync.current = true;
      }
      if (typing) {
        clearTimeout(typingTimers.current.get(id));
        typingTimers.current.set(
          id,
          setTimeout(() => {
            typingTimers.current.delete(id);
            setNow(Date.now());
          }, 4100),
        );
      }
      set(
        produce(latest.current, (s) => {
          const room = (s.live.rooms[id] ??= blankRoom());
          if (typing) room.typing[id] = event.at ? Date.now() + 4000 : 0;
          else {
            (room.delivered ??= {})[id] = Math.max(room.delivered?.[id] || 0, event.at);
            if (event.kind === 'read' && event.at >= (room.reads[id] || 0)) {
              room.reads[id] = event.at;
              (room.readTimes ??= {})[id] = event.time || event.at;
            }
          }
        }),
      );
      return;
    }
    if (event.type === 'sendAck') {
      acknowledgeSend(latest.current.user.id, id, event.items);
      return;
    }
    if (event.type === 'message') {
      if (blockedIds.includes(id) || removed.current.has(id)) return;
      const m = event.more?.at(-1) || event.message,
        r = latest.current.live.rooms[id],
        p = people[id];
      if (!p) {
        void poll();
        return;
      }
      const batch = [event.message, ...(event.more || [])].filter(
        (item) =>
          item.by === id && item.at > (desk.prefs[id]?.cleared || 0) && !r?.letters.some((l) => l.id === item.id),
      );
      if (!batch.length) return;
      if (polling.current) pendingSync.current = true;
      // Invalidate an older snapshot so it cannot overwrite an already delivered letter.
      sequence.current++;
      tag.current = '';
      set(
        produce(latest.current, (s) => {
          if (s.live.versions) delete s.live.versions[id];
          const target = (s.live.rooms[id] ??= blankRoom());
          for (const item of batch) {
            if (target.letters.at(-1)?.sending || (target.letters.at(-1)?.at || 0) > item.at) {
              const i = target.letters.findIndex((v) => v.sending || v.at > item.at);
              target.letters.splice(i, 0, item);
            } else target.letters.push(item);
          }
          target.typing[id] = 0;
        }),
      );
      receipt(id, batch.at(-1)!, false);
      if (
        folderFor(latest.current.desk.prefs[id], latest.current.live.rooms[id], latest.current.user.id, p.friend) ===
        'Messages'
      )
        notify(
          id,
          p.name,
          m,
          ['invite', 'game', 'pulse', 'request', 'affection'].includes(m.kind || '') ? 'Together' : 'Messages',
        );
      setNow(Date.now());
      return;
    }
    if (event.type === 'ink') {
      if (blockedIds.includes(id)) return;
      receiveInk(event);
      if (!event.active) {
        if (drawingInvite?.id === id) inviteToDraw(null);
        return;
      }
      if (mutedInvite.current.id === id && mutedInvite.current.until > Date.now()) return;
      if (event.person && id !== active.current && !inCall.current && !desk.prefs[id]?.muted) {
        if (!people[id]) remember([event.person]);
        inviteToDraw(event.person);
        if (inviteTimer.current) clearTimeout(inviteTimer.current);
        inviteTimer.current = setTimeout(() => inviteToDraw(null), 6300);
      }
      return;
    }
    if (event.type === 'gone') {
      if (games?.peer === id) showGames(null);
      if (id === user.id) {
        expire();
        return;
      }
      if (inCall.current?.id === id) changeCall(null);
      if (active.current === id) {
        active.current = '';
        setChatId('');
        toast('This contact is unavailable.');
      }
      clearComposerDrafts(latest.current.user.id, id);
      removed.current.add(id);
      setExtra((old) => old.filter((p) => p.id !== id));
      inviteToDraw(null);
    } else if (event.type === 'refresh') removed.current.delete(id);
    if (event.type === 'access') changeCall(null);
  });
  const tickPoll = useEffectEvent(poll);
  useEffect(() => {
    if (!live.partial) return;
    const t = setTimeout(() => void tickPoll(), 60);
    return () => clearTimeout(t);
  }, [live.partial, user.id]);
  function expire() {
    if (switching.current || paused.current) return;
    tag.current = '';
    sequence.current++;
    if (latest.current.user.registered) {
      paused.current = true;
      showLock(true);
      setRegister(false);
      changeCall(null);
      showGames(null);
      find(null);
      showPhoto(null);
      showStory('');
      showPost('');
      setChatId('');
      active.current = '';
      setBrushTarget('');
      clearInkState();
    }
  }
  const onExpire = useEffectEvent(expire);
  useEffect(() => {
    if (!user.registered) return;
    const recover = () => onExpire();
    const renew = async () => {
      if (document.hidden || paused.current || switching.current || !ready.current || offline.current) return;
      const old = latest.current.user.id;
      try {
        const { owner } = await request<{ owner: string | null }>('session', {
          op: 'check',
        });
        if (old !== latest.current.user.id || switching.current) return;
        if (!owner) recover();
        else if (owner !== old) void tickPoll();
      } catch {
        /* retry on the next foreground check */
      }
    };
    const first = initial ? setTimeout(renew, 90) : undefined;
    const interval = setInterval(renew, 6 * 3600000);
    window.addEventListener('bitchat:reconnect', recover);
    window.addEventListener('online', renew);
    return () => {
      window.removeEventListener('bitchat:reconnect', recover);
      window.removeEventListener('online', renew);
      clearInterval(interval);
      clearTimeout(first);
    };
  }, [initial, user.registered]);
  const hold = !!state.lock || expired;
  useEffect(() => {
    if (!user.registered || hold || typeof EventSource === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stream: EventSource | undefined,
      last = 0,
      failures = 0,
      disposed = false,
      retry: ReturnType<typeof setTimeout> | undefined;
    function disconnect() {
      stream?.close();
      stream = undefined;
      connected.current = false;
      setStreaming(false);
    }
    function reconnect() {
      if (disposed || retry || !navigator.onLine) return;
      const delay = Math.min(6000, 240 * 2 ** Math.min(5, failures++)) + Math.random() * 180;
      retry = setTimeout(connect, delay);
    }
    function connect() {
      clearTimeout(retry);
      retry = undefined;
      if (disposed || !navigator.onLine) return;
      stream?.close();
      last = Date.now();
      let source: EventSource;
      try {
        source = new EventSource('/api/live');
      } catch {
        disconnect();
        reconnect();
        return;
      }
      stream = source;
      function ready() {
        if (disposed || source !== stream) return;
        last = Date.now();
        failures = 0;
        if (connected.current) return;
        connected.current = true;
        setStreaming(true);
        void tickPoll();
      }
      source.addEventListener('ready', ready);
      source.addEventListener('pulse', ready);
      // Recycle before the hosting timeout. A planned rotation keeps the same
      // keys and active draft until the next stream is ready.
      source.addEventListener('rotate', () => {
        if (source === stream) {
          connect();
          void tickPoll();
        }
      });
      source.onerror = () => {
        if (disposed || source !== stream) return;
        disconnect();
        reconnect();
        if (failures <= 1) void tickPoll();
      };
      source.onmessage = (e) => {
        if (source !== stream) return;
        ready();
        let event: StreamEvent & { sent?: string };
        try {
          event = JSON.parse(e.data);
        } catch {
          void tickPoll();
          return;
        }
        if (
          event.type === 'refresh' &&
          event.sent &&
          latest.current.live.rooms[event.by]?.letters.some((m) => m.id === event.sent && !m.sending && !m.failed)
        )
          return;
        incoming(event);
        if (!['refresh', 'gone', 'access', 'flush'].includes(event.type)) return;
        clearTimeout(timer);
        timer = setTimeout(() => void tickPoll(), 16);
      };
    }
    connect();
    const resume = () => {
      if (document.hidden || disposed || !navigator.onLine || retry) return;
      if (!stream || Date.now() - last > 10500 || stream.readyState === EventSource.CLOSED) {
        disconnect();
        reconnect();
      }
    };
    const watchdog = setInterval(resume, 1600);
    window.addEventListener('offline', disconnect);
    window.addEventListener('online', connect);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      disposed = true;
      window.removeEventListener('offline', disconnect);
      clearInterval(watchdog);
      clearTimeout(retry);
      window.removeEventListener('online', connect);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', resume);
      stream?.close();
      clearTimeout(timer);
      connected.current = false;
      clearInkState();
    };
  }, [user.id, user.registered, hold]);
  useEffect(() => {
    const params = new URL(location.href).searchParams;
    const pair = params.get('pair');
    const name = params.get('user');
    if (pair && real(pair)) {
      const timer = setTimeout(() => {
        setPairWith(pair);
        history.replaceState(history.state, '', location.pathname);
      }, 0);
      return () => clearTimeout(timer);
    }
    if (!name) return;
    const t = setTimeout(() => {
      find({ title: 'Find People', mode: 'both', query: name.slice(0, 30) });
      history.replaceState(null, '', location.pathname);
    }, 380);
    return () => clearTimeout(t);
  }, []);
  const tabId = useRef('');
  const activity = call ? 'On a call' : games ? 'Playing' : 'Online';
  useEffect(() => {
    if (!user.registered || hold) return;
    tabId.current ||= uid();
    const frame = (hidden: boolean) => ({
      op: 'presence',
      owner: user.id,
      tab: tabId.current,
      peer: hidden || !real(chatId) || closing ? null : chatId,
      activity: hidden ? 'Away' : activity,
    });
    function ping() {
      showWindow(!document.hidden);
      void request('social', frame(document.hidden)).catch(() => {});
    }
    function out() {
      navigator.sendBeacon?.('/api/social', new Blob([JSON.stringify(frame(true))], { type: 'application/json' }));
    }
    const timer = setTimeout(ping, 0);
    const id = setInterval(() => {
      if (!document.hidden) ping();
    }, 12000);
    document.addEventListener('visibilitychange', ping);
    window.addEventListener('pagehide', out);
    window.addEventListener('pageshow', ping);
    return () => {
      clearTimeout(timer);
      clearInterval(id);
      document.removeEventListener('visibilitychange', ping);
      window.removeEventListener('pagehide', out);
      window.removeEventListener('pageshow', ping);
    };
  }, [user.registered, user.id, activity, hold, chatId, closing]);
  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 4200);
    return () => clearTimeout(timer);
  }, [banner]);
  useEffect(() => {
    const wake = wakeAlerts;
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);
  const persist = useEffectEvent(flush);

  useEffect(() => {
    if (!user.registered) return;
    let dead = false,
      timer: ReturnType<typeof setTimeout>;
    async function run() {
      await tickPoll();
      if (!dead)
        timer = setTimeout(
          run,
          !ready.current
            ? 4500
            : latest.current.user.registered
              ? inCall.current
                ? 750
                : connected.current
                  ? active.current
                    ? latest.current.live.rooms[active.current]?.consent?.accepted
                      ? 1200
                      : 2300
                    : 4400
                  : 650
              : 15000,
        );
    }
    timer = setTimeout(run, 1100);
    const tick = setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 6000);
    const visibility = () => {
      if (!document.hidden) void tickPoll();
      else void persist();
    };
    const out = () => {
      const peer = active.current;
      if (real(peer) && latest.current.live.rooms[peer]?.vanish)
        navigator.sendBeacon(
          '/api/sync',
          new Blob([JSON.stringify({ op: 'room', peer, action: { op: 'leave' } })], {
            type: 'application/json',
          }),
        );
      if (!offline.current && !paused.current && ready.current && revision.current !== saved.current)
        navigator.sendBeacon(
          '/api/session',
          new Blob(
            [
              JSON.stringify({
                op: 'save',
                owner: latest.current.user.id,
                desk: latest.current.desk,
              }),
            ],
            {
              type: 'application/json',
            },
          ),
        );
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', out);
    return () => {
      dead = true;
      clearTimeout(timer);
      clearInterval(tick);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', out);
    };
  }, [user.registered]);
  return {
    desk,
    user,
    now,
    hasAlerts,
    friendships,
    friendRequests,
    showDiscovery,
    notices,
    pairWith,
    setPairWith,
    openSpace,
    setOpenSpace,
    focusMessage,
    focusOn,
    banner,
    setBanner,
    expired,
    noCookie,
    showGames,
    games,
    arena,
    poll,
    snoozeDraw,

    joinFor,
    block,
    blockedIds,
    allowed,
    restricted,
    streaming,
    drawingInvite,
    inviteToDraw,
    brushTarget,
    setBrushTarget,
    people,
    directory,
    remember,
    unread,
    groups,
    groupAlerts,
    groupUnread,
    split,
    setSplit,
    unreadTotal,
    markRead,
    folder,
    displayName,
    alertCount,
    newNotice,
    room,
    rooms,
    posts,
    signals: live.signals,
    lock: state.lock,
    tab,
    tabTo: switchTab,
    chatId,
    open,
    back,
    closing,
    erase,
    update,
    pref,
    send,
    sendStickers,
    retryMessage,
    setConsent,
    act,
    auth,
    register,
    setRegister: (active: boolean) => {
      if (!active) resume.current = '';
      setRegister(active);
    },
    postChange,
    publish,
    share,
    toastText,
    toast,
    error,
    buzz,
    photo,
    showPhoto,
    viewPost,
    showPost,
    story,
    showStory,
    finder,
    find,
    call,
    changeCall,
    startCall,
  };
}
export type Controller = ReturnType<typeof useController>;
export const Workspace = createContext<Controller | null>(null);
export const useApp = () => useContext(Workspace)!;
