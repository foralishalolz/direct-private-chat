'use client';
import { useEffectEvent, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { produce } from 'immer';
import {
  blankRoom,
  dayMs,
  emptyLive,
  real,
  trigger,
  uid,
  type Boot,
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
import { friends, guest, response, seedDesk } from '@/lib/seed';
import { request, ApiError, lostAuth } from './api';
import { alerts } from '@/lib/alerts';
import type { ArenaTarget, ArenaAction } from '@/lib/match';
import { receiveInk, clearInkState } from './stream';

export const tabs = ['Messages', 'Moments', 'Phone', 'Profile'] as const;
export type Tab = (typeof tabs)[number];
export type Finder = {
  title: string;
  select?: (id: string) => void;
  voice?: (id: string) => void;
  allowGroups?: boolean;
  query?: string;
  mode?: 'message' | 'call' | 'both' | 'select';
};
export type CallState = { id: string; sid: string; incoming: boolean; mini?: boolean; additional?: string };
const room0 = blankRoom();
export function useController(instant: number, initial?: Boot) {
  const [now, setNow] = useState(instant);
  const [games, showGames] = useState<ArenaTarget | null>(null);
  const [expired, showLock] = useState(false),
    [noCookie, help] = useState(false);
  const offline = useRef(false),
    paused = useRef(false),
    retry = useRef(1000),
    starting = useRef<Promise<Boot> | null>(null);
  const [state, setState] = useState<Boot>(
    () => initial || { user: guest(), desk: seedDesk('me', instant), live: emptyLive() },
  );
  const latest = useRef(state),
    ready = useRef(!!initial),
    busy = useRef(0),
    sequence = useRef(0),
    revision = useRef(0),
    saved = useRef(0);
  const saving = useRef(false),
    queue = useRef(Promise.resolve()),
    savingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [tab, tabTo] = useState<Tab>('Messages'),
    [chatId, setChatId] = useState(''),
    active = useRef('');
  const [closing, setClosing] = useState(false),
    backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toastText, setToast] = useState(''),
    toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [finder, find] = useState<Finder | null>(null),
    [extra, setExtra] = useState<Person[]>([]);
  const [photo, showPhoto] = useState<{ url: string; once?: boolean } | null>(null);
  const [viewPost, showPost] = useState(''),
    [story, showStory] = useState(''),
    [register, setRegister] = useState(false);
  const [call, setCall] = useState<CallState | null>(null),
    inCall = useRef<CallState | null>(null),
    seenSignals = useRef(new Set<string>());
  const tasks = useRef(new Map<string, ReturnType<typeof setTimeout>[]>());
  const [drawingInvite, inviteToDraw] = useState<Person | null>(null);
  const [brushTarget, setBrushTarget] = useState('');
  const [streaming, setStreaming] = useState(false);
  const tag = useRef('');
  const connected = useRef(false),
    pendingSync = useRef(false),
    removed = useRef(new Set<string>());
  const inviteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { desk, user, live } = state;
  const examples = desk.examples ?? !user.registered;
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
    () => Object.fromEntries([...friends, ...extra, ...live.people, user].map((p) => [p.id, p])),
    [extra, live.people, user],
  );
  const directory = Object.values(people).filter(
    (p) => p.id !== user.id && !blockedIds.includes(p.id) && (examples || real(p.id)),
  );
  const rooms = { ...(examples ? desk.rooms : {}), ...live.rooms };
  for (const k of blockedIds) delete rooms[k];
  const room = (id: string) => rooms[id] || room0;
  const unread = (id: string) =>
    room(id).letters.filter((m) => m.at > (room(id).reads[user.id] || 0) && m.by !== user.id).length;
  const unreadTotal = Object.keys(rooms).reduce(
    (n, id) => n + (!desk.prefs[id]?.folder || desk.prefs[id].folder === 'Messages' ? unread(id) : 0),
    0,
  );
  const posts = [...(examples ? desk.moments : []), ...live.moments]
    .filter((p) => !blockedIds.includes(p.by) && (p.highlighted || p.at > now - dayMs))
    .sort((a, b) => b.at - a.at);
  const notices = alerts(desk, rooms, user.id, examples, new Set(directory.map((v) => v.id)));
  const hasAlerts = notices.some(
    (n) => n.at > (desk.alertReadAt || 0) && (n.category !== 'Messages' || unread(n.peer) > 0),
  );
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
    toast(e instanceof Error ? e.message : 'Please try again.');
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
      await request('session', { op: 'save', owner: latest.current.user.id, desk: latest.current.desk });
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
        inCall.current ||
        Date.now() - s.at > 36000 ||
        signals.some((e) => e.call === s.call && e.type === 'end')
      )
        continue;
      changeCall({ id: s.from, sid: s.call, incoming: true });
    }
  }
  function notify(id: string, name: string, category: 'Messages' | 'Together' | 'Games' = 'Messages') {
    if (latest.current.desk.notices?.[category] === false) return;
    const config = latest.current.desk.prefs[id];
    if (
      active.current === id ||
      config?.muted ||
      (config?.folder && config.folder !== 'Messages') ||
      inCall.current
    )
      return;
    buzz(22);
    toast(category === 'Games' ? `${name} invited you to play` : `New message from ${name}`);
  }
  async function poll() {
    if (!ready.current || offline.current || paused.current || switching.current || document.hidden) return;
    if (busy.current) {
      pendingSync.current = true;
      return;
    }
    const run = ++sequence.current;
    try {
      const response = await fetch('/api/sync', {
        cache: 'no-store',
        headers: tag.current ? { 'If-None-Match': tag.current } : {},
      });
      if (response.status === 304 || sequence.current !== run || busy.current) return;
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
      if (sequence.current !== run || busy.current) return;
      tag.current = response.headers.get('etag') || '';
      if (result.lock) {
        changeCall(null);
        set({ ...latest.current, lock: result.lock });
        return;
      }
      if (latest.current.lock || result.owner !== latest.current.user.id) {
        location.reload();
        return;
      }
      for (const [id, r] of Object.entries(result.live.rooms)) {
        const prev = latest.current.live.rooms[id],
          last = r.letters.at(-1);
        if (
          last &&
          last.by === id &&
          last.id !== prev?.letters.at(-1)?.id &&
          last.at > (r.reads[result.owner] || 0) &&
          Date.now() - last.at < 5000
        ) {
          const sender = result.live.people.find((p) => p.id === id);
          if (sender)
            notify(
              id,
              sender.name,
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
      set({ ...latest.current, user: result.user || latest.current.user, live: result.live });
      inspectSignals(result.live.signals);
      setNow(Date.now());
    } catch {
      /* Offline: preserve the current UI. The next stream refresh reconciles it. */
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
    const task = queue.current.then(() => request('sync', { op: 'room', peer: id, action }));
    queue.current = task.then(
      () => {},
      () => {},
    );
    try {
      await task;
    } finally {
      busy.current--;
      await poll();
    }
  }
  function push(body: unknown) {
    tag.current = '';
    sequence.current++;
    busy.current++;
    queue.current = queue.current.then(async () => {
      try {
        await request('sync', body);
      } catch (e) {
        pendingSync.current = true;
        error(e);
      } finally {
        busy.current--;
        if (!busy.current && pendingSync.current) {
          pendingSync.current = false;
          void poll();
        }
      }
    });
    return queue.current;
  }
  function act(id: string, action: Action, actor = latest.current.user.id) {
    if (real(id)) {
      if (
        action.op === 'send' &&
        (!allowed('Messages') || (action.message.kind === 'request' && !allowed('Couple requests')))
      )
        return;
      if (action.op === 'couple' && action.on && !allowed('Couple requests')) return;
    }
    const network = real(id),
      t = Date.now();
    const edit = (d: Pick<Desk, 'rooms'>) => {
      const r = (d.rooms[id] ??= blankRoom());
      apply(r, action, actor, actor === id ? latest.current.user.id : id, t, network);
    };
    if (network) {
      set(
        produce(latest.current, (s) => {
          edit(s.live);
        }),
      );
      if (
        [
          'choice',
          'quiz',
          'pairs',
          'answer',
          'adopt',
          'couple',
          'care',
          'gift',
          'hunt',
          'affinity',
          'closer',
        ].includes(action.op)
      )
        pendingSync.current = true;
      void push({ op: 'room', peer: id, action });
    } else update(edit);
    if (action.op === 'send' || action.op === 'read') setNow(t);
    if (action.op === 'undo' || action.op === 'clear') cancelReply(id);
  }
  function cancelReply(id: string) {
    tasks.current.get(id)?.forEach(clearTimeout);
    tasks.current.delete(id);
  }
  function script(id: string, m: Letter) {
    cancelReply(id);
    const theirs = (action: Action) => act(id, action, id);
    const timers = [setTimeout(() => theirs({ op: 'read' }), 1200)];
    const r = latest.current.desk.rooms[id];
    if (m.kind === 'poll') timers.push(setTimeout(() => theirs({ op: 'vote', id: m.id, choice: 0 }), 2200));
    else if (m.kind === 'request')
      timers.push(
        setTimeout(() => {
          if (latest.current.desk.rooms[id]?.letters.find((l) => l.id === m.id && !l.declined)) {
            theirs({ op: 'couple', on: true });
            toast('Couple Mode connected ❤️');
          }
        }, 4500),
      );
    else if (!['game', 'once', 'sketch'].includes(m.kind || '')) {
      const i = r.letters.filter((l) => l.by === m.by && l.id.length === 36).length - 1;
      timers.push(
        setTimeout(() => theirs({ op: 'typing' }), 1800),
        setTimeout(() => {
          if (!latest.current.desk.rooms[id]?.letters.some((l) => l.id === m.id)) return;
          const name = friends.find((f) => f.id === id)?.members?.[0] || id;
          act(
            id,
            { op: 'send', message: { ...response(id, m, i), by: name, id: uid(), at: Date.now() } },
            name,
          );
          if (active.current === id) act(id, { op: 'read' });
          else notify(id, friends.find((p) => p.id === id)?.name || 'a friend');
        }, 3400),
      );
    }
    tasks.current.set(id, timers);
  }
  function send(id: string, draft: Draft, auto = true) {
    const m: Letter = {
      ...draft,
      id: uid(),
      at: Date.now(),
      by: latest.current.user.id,
      fx: draft.fx || (!draft.kind ? trigger(draft.text) : undefined),
    };
    act(id, { op: 'send', message: m });
    buzz();
    if (!real(id) && auto) script(id, m);
    return m;
  }
  function open(id: string) {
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
    setChatId(id);
    find(null);
    showStory('');
    showPost('');
    act(id, { op: 'read' });
    if (id === 'noah' && latest.current.desk.rooms.noah?.typing.noah > Date.now() + 5000)
      act(id, { op: 'leave' }, 'noah');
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
    if (real(id)) void push({ op: 'room', peer: id, action: { op: 'clear' } });
    cancelReply(id);
    update((d) => {
      delete d.rooms[id];
      d.prefs[id] = { cleared: Date.now() };
    });
    if (real(id))
      set(
        produce(latest.current, (s) => {
          delete s.live.rooms[id];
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
        p.hearts = p.hearts.includes(user.id)
          ? p.hearts.filter((x) => x !== user.id)
          : [...p.hearts, user.id];
      if (change === 'comment') p.comments.push({ id: uid(), by: user.id, text });
    };
    if (real(id)) {
      set(
        produce(latest.current, (s) => {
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
        send(id, { kind: 'post', url: p.id, text: p.text || 'Shared a moment' });
        open(id);
      },
    });
  }
  function remember(list: Person[]) {
    setExtra((old) => [...new Map([...old, ...list].map((p) => [p.id, p])).values()]);
  }
  async function auth(body: { op: string; [key: string]: unknown }) {
    if (!ready.current && !paused.current) {
      await begin();
      if (!ready.current) throw Error('Connecting. Please try again in a moment.');
    }
    if (offline.current && !paused.current)
      throw Error('Open bitchat in a separate tab and allow site data.');
    await flush();
    await queue.current;
    switching.current = true;
    tag.current = '';
    sequence.current++;
    let result: Boot;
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
    if (result.desk || result.lock) {
      clearInkState();
      inviteToDraw(null);
      setBrushTarget('');
      showPost('');
      showStory('');
      showPhoto(null);
      removed.current.clear();
      if (backTimer.current) clearTimeout(backTimer.current);
      tasks.current.forEach((t) => t.forEach(clearTimeout));
      tag.current = '';
      sequence.current++;
      revision.current = saved.current = 0;
      set({ ...result, desk: result.desk || seedDesk(result.user.id, Date.now()) });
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
      tasks.current.forEach((t) => t.forEach(clearTimeout));
    }
    const next = resume.current;
    setRegister(false);
    resume.current = '';
    if (next && ['register', 'login'].includes(body.op) && !result.lock)
      find({ title: 'Find People', mode: 'both', query: next });
    else find(null);
    void poll();
  }
  async function block(id: string, on: boolean) {
    tag.current = '';
    if (real(id)) {
      await request('safety', { op: 'block', subject: id, on });
      const blocks = new Set(latest.current.user.blocked);
      if (!on) removed.current.delete(id);
      if (on) blocks.add(id);
      else blocks.delete(id);
      set(
        produce(latest.current, (s) => {
          s.user.blocked = [...blocks];
          if (on) delete s.live.rooms[id];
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
      cancelReply(id);
      if (active.current === id) {
        setChatId('');
        active.current = '';
      }
      if (inCall.current?.id === id) changeCall(null);
    }
    toast(on ? 'User blocked' : 'User unblocked');
    void poll();
  }
  const incoming = useEffectEvent((event: StreamEvent) => {
    if (switching.current) return;
    const id = event.by;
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
        location.reload();
        return;
      }
      if (inCall.current?.id === id) changeCall(null);
      if (active.current === id) {
        active.current = '';
        setChatId('');
        toast('This contact is unavailable.');
      }
      removed.current.add(id);
      setExtra((old) => old.filter((p) => p.id !== id));
      inviteToDraw(null);
    } else if (event.type === 'refresh') removed.current.delete(id);
    if (event.type === 'access') changeCall(null);
  });
  const tickPoll = useEffectEvent(poll);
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
      tasks.current.forEach((t) => t.forEach(clearTimeout));
      clearInkState();
    } else {
      ready.current = false;
      void begin().catch(() => {});
    }
  }
  async function begin() {
    if (ready.current || switching.current || paused.current) return;
    if (!starting.current) starting.current = request<Boot>('session', { op: 'start' });
    const run = starting.current;
    try {
      const s = await run;
      if (ready.current || switching.current || starting.current !== run) return;
      const check = await request<{ owner: string | null }>('session', { op: 'check' });
      if (ready.current || switching.current || starting.current !== run) return;
      offline.current = !check.owner;
      help(!check.owner);
      ready.current = true;
      if (check.owner && check.owner !== s.user.id) {
        location.reload();
        return;
      }
      // Preserve the private guest workspace if persistence starts after the first interaction.
      const before = latest.current;
      if (
        !s.user.registered &&
        !before.user.registered &&
        (revision.current > 0 || before.user.id !== 'me')
      ) {
        const key = before.user.id;
        const remap = (value: unknown): unknown =>
          Array.isArray(value)
            ? value.map(remap)
            : value && typeof value === 'object'
              ? Object.fromEntries(
                  Object.entries(value).map(([k, v]) => [k === key ? s.user.id : k, remap(v)]),
                )
              : value === key
                ? s.user.id
                : value;
        s.desk = remap(before.desk) as Desk;
        revision.current++;
      }
      set(s);
      inspectSignals(s.live.signals);
      setNow(Date.now());
      void flush();
    } finally {
      if (starting.current === run) starting.current = null;
    }
  }
  const onExpire = useEffectEvent(expire),
    startup = useEffectEvent(begin);
  useEffect(() => {
    const recover = () => onExpire();
    const renew = async () => {
      if (document.hidden || paused.current || switching.current || !ready.current || offline.current) return;
      const old = latest.current.user.id;
      try {
        const { owner } = await request<{ owner: string | null }>('session', { op: 'check' });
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
  }, [initial]);
  const hold = !!state.lock || expired;
  useEffect(() => {
    if (!user.registered || hold || typeof EventSource === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stream = new EventSource('/api/live');
    stream.onopen = () => {
      connected.current = true;
      setStreaming(true);
      void tickPoll();
    };
    stream.onerror = () => {
      connected.current = false;
      setStreaming(false);
    };
    stream.onmessage = (e) => {
      const event = JSON.parse(e.data) as StreamEvent;
      incoming(event);
      if (event.type === 'ink') return;
      clearTimeout(timer);
      timer = setTimeout(() => void tickPoll(), 32);
    };
    return () => {
      stream.close();
      clearTimeout(timer);
      connected.current = false;
      clearInkState();
    };
  }, [user.id, user.registered, hold]);
  useEffect(() => {
    const name = new URL(location.href).searchParams.get('user');
    if (!name) return;
    const t = setTimeout(() => {
      find({ title: 'Find People', mode: 'both', query: name.slice(0, 30) });
      history.replaceState(null, '', location.pathname);
    }, 380);
    return () => clearTimeout(t);
  }, []);
  const persist = useEffectEvent(flush);

  useEffect(() => {
    let dead = false,
      timer: ReturnType<typeof setTimeout>;
    async function run() {
      if (!ready.current) {
        try {
          await startup();
        } catch {
          if (dead) return;
        }
      } else await tickPoll();
      if (!dead)
        timer = setTimeout(
          run,
          !ready.current
            ? 4500
            : latest.current.user.registered
              ? inCall.current
                ? 750
                : connected.current
                  ? 4800
                  : 1200
              : 15000,
        );
    }
    timer = setTimeout(run, 0);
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
            [JSON.stringify({ op: 'save', owner: latest.current.user.id, desk: latest.current.desk })],
            { type: 'application/json' },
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
    notices,
    expired,
    noCookie,
    showGames,
    games,
    arena,
    poll,
    snoozeDraw,
    examples,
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
    unreadTotal,
    room,
    rooms,
    posts,
    signals: live.signals,
    lock: state.lock,
    tab,
    tabTo,
    chatId,
    open,
    back,
    closing,
    erase,
    update,
    pref,
    send,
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
