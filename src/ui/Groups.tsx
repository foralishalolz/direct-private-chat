import {
  Sparkles,
  Orbit,
  Cherry,
  CupSoda,
  Cat,
  Volleyball,
  Gamepad2,
  BookOpen,
  Headphones,
  Flower,
  Moon,
  Flower2,
  Heart,
  PawPrint,
  Waves,
  Coffee,
  Clapperboard,
  Rocket,
  Pizza,
  Music,
  House,
  Rainbow,
  Gem as GemIcon,
} from 'lucide-react';
import { PlacedStickers, SharedChatStickers, visualPlacements } from './Placement';
import { placementKey, type Placement } from '@/lib/stickers';
import { composerDraft, clearComposerDrafts } from './composer-drafts';
import { Plus, Search, Send, X } from './symbols';
import { useEffect, useEffectEvent, useLayoutEffect, useState, useRef } from 'react';
import {
  UsersRound,
  Pin,
  Settings2,
  ChartNoAxesColumn,
  ChevronRight,
  VolumeX,
  Check,
  Link2,
  MessageCircle,
} from 'lucide-react';
import { ChatVideo, VideoPicker } from './Video';
import { Film } from 'lucide-react';
import { EmojiBoard } from './EmojiBoard';
import { DraftExpressions, EmojiKey, isSolo, Gem, RichEmoji, Stamp } from './GlassEmoji';
import { request, ApiError } from './api';
import { useApp } from './store';
import { Sheet, Avatar, Switch, Empty } from './UI';
import { clock, dayLabel, stamp } from '@/lib/model';
import { groupIcons, reactions, type GroupDetail, type Group, type Post } from '@/lib/groups';
const marks = [
  MessageCircle,
  Sparkles,
  Orbit,
  Cherry,
  CupSoda,
  Cat,
  Volleyball,
  Gamepad2,
  BookOpen,
  Headphones,
  Flower,
  Moon,
  Flower2,
  Heart,
  PawPrint,
  Waves,
  Coffee,
  Clapperboard,
  Rocket,
  Pizza,
  Music,
  House,
  Rainbow,
  GemIcon,
  UsersRound,
];
const labels = [
  'Conversation',
  'Sparkles',
  'Orbit',
  'Cherries',
  'Bubble tea',
  'Cat',
  'Ball',
  'Games',
  'Books',
  'Headphones',
  'Blossom',
  'Moon',
  'Flower',
  'Heart',
  'Paw',
  'Waves',
  'Coffee',
  'Movies',
  'Rocket',
  'Pizza',
  'Music',
  'Home',
  'Rainbow',
  'Gem',
  'Community',
];
function GroupMark({ value }: { value: string }) {
  const Symbol = marks[groupIcons.findIndex((icon) => icon === value)] || marks[0];
  return <Symbol size={22} aria-hidden />;
}

type Command = { op: string; [key: string]: unknown };
function badge(g: Group) {
  return (
    <span className="club-icon">
      <GroupMark value={g.icon} />
    </span>
  );
}
export default function Groups({
  query,
  hidden,
  onlyUnread = false,
  showAll = false,
  community = false,
}: {
  query: string;
  hidden?: boolean;
  onlyUnread?: boolean;
  showAll?: boolean;
  community?: boolean;
}) {
  const { groups, error, toast, now, desk, chatId, user } = useApp();
  const [selected, open] = useState(''),
    [creating, create] = useState(false),
    [newCommunity, setCommunity] = useState(false),
    [list, show] = useState(false);
  const previousChat = useRef(chatId);
  useEffect(() => {
    if (chatId && chatId !== previousChat.current) {
      open('');
      show(false);
      create(false);
    }
    previousChat.current = chatId;
  }, [chatId]);
  useEffect(() => {
    const view = (ev: Event) => {
      const id = (ev as CustomEvent<string>).detail;
      if (id) open(id);
      else show(true);
    };
    window.addEventListener('bc:open-group', view);
    const start = (event: Event) => {
      setCommunity((event as CustomEvent<string>).detail === 'community');
      create(true);
    };
    window.addEventListener('bc:new-group', start);
    return () => {
      window.removeEventListener('bc:open-group', view);
      window.removeEventListener('bc:new-group', start);
    };
  }, []);
  async function submit(b: Command) {
    try {
      const { gid } = await request<{ gid: string }>('groups', b);
      if (b.op === 'create' || b.op === 'accept') {
        create(false);
        setCommunity(false);
        open(gid);
        show(false);
      }
      if (b.op === 'leave') {
        clearComposerDrafts(user.id, gid);
        open('');
        toast('Group removed');
      }
      window.dispatchEvent(new CustomEvent('bc:group', { detail: { gid } }));
      return true;
    } catch (e) {
      error(e);
      return false;
    }
  }
  const sorted = [...groups].sort(
    (a, b) => Number(!!desk.prefs[b.id]?.pin) - Number(!!desk.prefs[a.id]?.pin) || (b.lastAt || 0) - (a.lastAt || 0),
  );
  const filtered = sorted.filter(
    (g) => g.title.toLowerCase().includes(query) && (!onlyUnread || g.unread > 0 || g.role === 'invited'),
  );
  const total = groups.reduce((n, g) => n + (g.role === 'invited' ? 1 : g.muted ? 0 : g.unread), 0);
  const row = (g: Group) => (
    <div key={g.id} className="club-row">
      <button onClick={() => (g.role === 'invited' ? show(true) : open(g.id))}>
        {badge(g)}
        <span>
          <strong>
            {g.title}
            {desk.prefs[g.id]?.pin && <Pin size={12} />}
          </strong>
          <small>
            {g.role === 'invited'
              ? 'Group invitation'
              : g.last && (!desk.prefs[g.id]?.pin || (!g.lastMine && g.unread > 0)) && desk.previews !== false
                ? g.last
                : g.count + (g.count === 1 ? ' member' : ' members')}
          </small>
        </span>
        {g.lastAt && g.role !== 'invited' ? <time>{stamp(g.lastAt, now)}</time> : null}
        {g.muted ? <VolumeX size={16} /> : !!g.unread && <b>{g.unread}</b>}
        <ChevronRight size={15} />
      </button>
      {g.role === 'invited' && (
        <div>
          <button onClick={() => submit({ op: 'leave', gid: g.id })}>Decline</button>
          <button className="blue" onClick={() => submit({ op: 'accept', gid: g.id })}>
            Join group
          </button>
        </div>
      )}
    </div>
  );
  return (
    <>
      {!hidden && !community && showAll && !query && (
        <div className="club-bar">
          <button onClick={() => show(true)}>
            <UsersRound size={19} />
            Groups {total > 0 && <b>{total}</b>}
            <ChevronRight size={15} />
          </button>
          <button className="blue" onClick={() => create(true)}>
            <Plus size={17} />
            New group
          </button>
        </div>
      )}
      {!hidden && (query || showAll || onlyUnread ? filtered : filtered.slice(0, 3)).map(row)}
      {!hidden &&
        showAll &&
        !filtered.length &&
        (query ? (
          <Empty icon={<UsersRound size={28} />} text="No results" />
        ) : (
          <div className="com-create">
            <UsersRound aria-hidden size={72} strokeWidth={1.35} />
            <button className="primary" onClick={() => create(true)}>
              <Plus size={20} />
              New group
            </button>
          </div>
        ))}
      {list && !selected && !creating && (
        <Sheet className="club-list" title="Groups" close={() => show(false)} large>
          <button className="primary" onClick={() => create(true)}>
            <Plus size={18} />
            New group
          </button>
          {sorted.map(row)}
          {!groups.length && <Empty icon={<UsersRound />} text="No groups" />}
        </Sheet>
      )}
      {creating && (
        <Editor
          community={newCommunity}
          close={() => {
            setCommunity(false);
            create(false);
          }}
          submit={submit}
        />
      )}
      {selected && <Thread key={selected} id={selected} close={() => open('')} submit={submit} />}
    </>
  );
}
type Props = { close: () => void; submit: (b: Command) => Promise<boolean> };
function Editor({ close, submit, detail, community }: { detail?: GroupDetail; community?: boolean } & Props) {
  const [memberQuery, findMember] = useState('');
  const { friendships, user, people: profiles, desk, pref } = useApp();
  const [rosterQuery, filterRoster] = useState('');
  const g = detail?.group,
    owner = g?.role === 'owner',
    admin = owner || !g || g.role === 'admin';
  const [title, name] = useState(g?.title || ''),
    [description, about] = useState(g?.description || ''),
    [icon, choose] = useState<string>(g?.icon || (community ? '👥' : groupIcons[0])),
    [announcements, restrict] = useState(!!g?.announcements),
    [people, pick] = useState<string[]>([]),
    [busy, wait] = useState(false);
  const candidates = friendships.filter((f) => f.accepted && !detail?.members.some((p) => p.id === f.person.id));
  async function run(b: Command, done = false) {
    if (busy) return;
    wait(true);
    const ok = await submit({ ...b, gid: g?.id });
    if (ok && done) close();
    wait(false);
  }
  return (
    <Sheet
      className="club-editor"
      title={g ? 'Group info' : community ? 'New community' : 'New group'}
      large
      back={g ? close : undefined}
      close={close}
    >
      <div className="club-settings">
        <div className="group-hero">
          <span className="club-icon">
            <GroupMark value={icon} />
          </span>
          {title && <strong>{title}</strong>}
          {g && (
            <small>
              {g.count} {g.count === 1 ? 'member' : 'members'} · {g.role}
            </small>
          )}
        </div>
        {admin ? (
          <>
            <h4>Group icon</h4>
            <div className="club-icons rail">
              {groupIcons.map((v, i) => (
                <button key={v} aria-label={labels[i]} aria-pressed={icon === v} onClick={() => choose(v)}>
                  <GroupMark value={v} />
                </button>
              ))}
            </div>
            <label htmlFor="group-name">{community ? 'Community name' : 'Group name'}</label>
            <input
              id="group-name"

              value={title}
              maxLength={60}
              onChange={(e) => name(e.target.value)}
            />
            <label htmlFor="com-desc">Description</label>
            <textarea id="com-desc" value={description} maxLength={240} onChange={(e) => about(e.target.value)} />
            <div>
              Only admins can post
              <Switch label="Only admins can post" on={announcements} toggle={() => restrict(!announcements)} />
            </div>
            {g && (
              <button
                className="secondary"
                disabled={busy || !title.trim()}
                onClick={() => run({ op: 'update', title, description, icon, announcements }, true)}
              >
                Save changes
              </button>
            )}
          </>
        ) : (
          <p>{g?.description || g?.title}</p>
        )}
        {g && (
          <>
            <div>
              Mute group notifications
              <Switch label="Mute group notifications" on={g.muted} toggle={() => run({ op: 'mute' })} />
            </div>
            <div className="group-setting-row">
              Pin group in Messages
              <Switch
                label="Pin group"
                on={!!desk.prefs[g.id]?.pin}
                toggle={() =>
                  pref(g.id, {
                    pin: desk.prefs[g.id]?.pin ? undefined : Date.now(),
                  })
                }
              />
            </div>
            <h4>Members · {g.count}</h4>
            <input aria-label="Find group member" value={rosterQuery} onChange={(e) => filterRoster(e.target.value)} />
            {detail.members
              .filter((m) => m.name.toLowerCase().includes(rosterQuery.toLowerCase()))
              .map((m) => (
                <div key={m.id} className="club-member">
                  <Avatar
                    person={
                      profiles[m.id] || {
                        id: m.id,
                        name: m.name,
                        username: '',
                        pic: '',
                      }
                    }
                    size={36}
                  />
                  <span>
                    {m.id === user.id ? 'You' : m.name}
                    <small>
                      {m.role === 'owner'
                        ? 'Owner'
                        : m.role === 'admin'
                          ? 'Admin'
                          : m.role === 'invited'
                            ? 'Invited'
                            : 'Member'}
                    </small>
                  </span>
                  {admin && m.id !== user.id && m.role !== 'owner' && (owner || m.role !== 'admin') && (
                    <select
                      aria-label={'Manage ' + m.name}
                      value=""
                      onChange={(e) => {
                        const op = e.target.value;
                        if (
                          !['remove', 'transfer'].includes(op) ||
                          confirm(op === 'transfer' ? 'Make ' + m.name + ' the owner?' : 'Remove ' + m.name + '?')
                        )
                          void run({ op, person: m.id });
                      }}
                    >
                      <option value="" disabled>
                        Manage
                      </option>
                      {owner && m.role !== 'invited' && (
                        <>
                          <option value={m.role === 'admin' ? 'demote' : 'promote'}>
                            {m.role === 'admin' ? 'Remove admin' : 'Make admin'}
                          </option>
                          <option value="transfer">Transfer ownership</option>
                        </>
                      )}
                      <option value="remove">{m.role === 'invited' ? 'Cancel invite' : 'Remove'}</option>
                    </select>
                  )}
                </div>
              ))}
          </>
        )}
        {admin && (
          <>
            <h4>
              Invite friends
              {people.length ? ' · ' + people.length + ' selected' : ''}
            </h4>
            {candidates.length > 4 && (
              <input
                type="search"
                value={memberQuery}
                aria-label="Search friends"
                onChange={(e) => findMember(e.target.value)}
              />
            )}

            {candidates
              .filter((f) =>
                `${f.person.name} @${f.person.username}`.toLowerCase().includes(memberQuery.toLowerCase().trim()),
              )
              .map(({ person: p }) => (
                <button
                  key={p.id}
                  className="club-pick"
                  disabled={busy || (!g && people.length >= 49 && !people.includes(p.id))}
                  aria-pressed={people.includes(p.id)}
                  onClick={() =>
                    g
                      ? run({ op: 'invite', person: p.id })
                      : pick(people.includes(p.id) ? people.filter((v) => v !== p.id) : [...people, p.id])
                  }
                >
                  <Avatar person={p} size={36} />
                  <span className="member-label">
                    {p.name}
                    <small>@{p.username}</small>
                  </span>
                  {people.includes(p.id) ? <Check /> : <Plus />}
                </button>
              ))}
            {!candidates.length && <p>{g ? 'All invited' : 'No friends'}</p>}
            {!g && (
              <button
                className="primary"
                disabled={busy || !people.length || !title.trim()}
                onClick={() =>
                  run(
                    {
                      op: 'create',
                      title,
                      description,
                      icon,
                      announcements,
                      people,
                    },
                    true,
                  )
                }
              >
                {community ? 'Create community' : 'Create group'}
              </button>
            )}
          </>
        )}
        {g && (
          <button
            className="danger secondary"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  g.count === 1
                    ? 'Leaving will delete this group and its messages. Continue?'
                    : owner
                      ? 'Leave and pass ownership to another member?'
                      : 'Leave this group?',
                )
              )
                void run({ op: 'leave' });
            }}
          >
            Leave group
          </button>
        )}
      </div>
    </Sheet>
  );
}
function Thread({ id, close, submit }: Props & { id: string }) {
  const { user, error, streaming, now, people, toast } = useApp();
  const [data, put] = useState<GroupDetail>(),
    [settings, manage] = useState(false),
    [q, search] = useState(''),
    [searching, find] = useState(false);
  const [collection, setCollection] = useState<'chat' | 'pins' | 'polls' | 'links' | 'videos'>('chat');
  const [loadedView, setLoadedView] = useState('');
  const loadingView = loadedView !== q + '|' + collection;
  const [emoji, showEmoji] = useState(false),
    [reactTo, setReactTo] = useState(''),
    [videos, showVideos] = useState(false);
  const savedDraft = composerDraft(user.id, id, 'group');
  const [text, setText] = useState(() => savedDraft.read().text),
    [reply, quote] = useState<Post>(),
    [edit, change] = useState<Post>(),
    [poll, options] = useState<string[]>(),
    [selected, select] = useState(''),
    [busy, wait] = useState(false);
  function type(value: string) {
    setText(value);
    if (!edit) savedDraft.write(value);
  }
  const pendingReactions = useRef(Promise.resolve());
  const held = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const press = useRef({ x: 0, y: 0, opened: false });
  function cancelHold() {
    clearTimeout(held.current);
  }
  useEffect(() => () => clearTimeout(held.current), []);
  function setReaction(post: Post, emoji: string) {
    const reaction = post.reactions[user.id] === emoji ? '' : emoji;
    select('');
    setReactTo('');
    put(
      (old) =>
        old && {
          ...old,
          messages: old.messages.map((m) => {
            if (m.id !== post.id) return m;
            const values = { ...m.reactions };
            if (reaction) values[user.id] = reaction;
            else delete values[user.id];
            return { ...m, reactions: values };
          }),
        },
    );
    pendingReactions.current = pendingReactions.current.then(async () => {
      const ok = await run({ op: 'react', id: post.id, reaction, mode: 'set' });
      if (!ok) window.dispatchEvent(new CustomEvent('bc:group', { detail: { gid: id } }));
    });
  }
  const serial = useRef(0),
    scroll = useRef<HTMLDivElement>(null),
    atBottom = useRef(true),
    anchor = useRef(0),
    input = useRef<HTMLInputElement>(null);
  const paging = useRef(false),
    pending = useRef(false),
    previousSearch = useRef(''),
    readTo = useRef(0);
  const [readingUp, reading] = useState(false);
  async function load(older = false) {
    if (paging.current) {
      pending.current = true;
      return;
    }
    if (older) {
      paging.current = true;
      reading(true);
    }
    const seq = ++serial.current;
    try {
      const args = new URLSearchParams({ id, q, view: collection });
      if (older && data?.messages.length) args.set('before', String(data.messages[0].sent));
      const next = await request<GroupDetail>('groups?' + args);
      if (serial.current !== seq) return;
      if (older && data) {
        anchor.current = scroll.current!.scrollHeight - scroll.current!.scrollTop;
        next.messages.push(...data.messages);
      } else if (data && previousSearch.current === q + '|' + collection && next.more && next.messages.length) {
        const first = next.messages[0].sent;
        const prefix = data.messages.filter((p) => p.sent < first);
        if (prefix.length && data.messages.some((p) => p.sent === first)) {
          next.messages.unshift(...prefix);
          next.more = data.more;
        }
      }
      previousSearch.current = q + '|' + collection;
      put(next);
      setLoadedView(q + '|' + collection);
    } catch (e) {
      if (seq === serial.current) {
        error(e);
        if (e instanceof ApiError && e.status === 403) close();
      }
    } finally {
      if (older) {
        paging.current = false;
        reading(false);
        if (pending.current) {
          pending.current = false;
          window.dispatchEvent(new CustomEvent('bc:group', { detail: { gid: id } }));
        }
      }
    }
  }
  const markGroup = useEffectEvent(() => {
    const through = data?.messages.at(-1)?.sent;
    if (
      loadingView ||
      !through ||
      !data?.group.unread ||
      q ||
      collection !== 'chat' ||
      settings ||
      document.hidden ||
      !atBottom.current ||
      readTo.current >= through
    )
      return;
    readTo.current = through;
    void request('groups', { op: 'read', gid: id, through })
      .then(() => {
        put((old) => old && { ...old, pins: old.pins.filter((p) => p.sent > through) });
        window.dispatchEvent(new CustomEvent('bc:group', { detail: { gid: 'read' } }));
      })
      .catch(() => {
        readTo.current = 0;
      });
  });
  const [away, showDown] = useState(false);
  useEffect(() => {
    markGroup();
  }, [data, q, settings, away, collection, loadingView]);
  const reload = useEffectEvent(() => load());
  useEffect(() => {
    const fresh = (e?: Event) => {
      if (!document.hidden && (!(e instanceof CustomEvent) || e.detail.gid === id)) void reload();
    };
    const t = setTimeout(fresh, q ? 180 : 0),
      interval = setInterval(fresh, streaming ? 25000 : 3000);
    window.addEventListener('bc:group', fresh);
    document.addEventListener('visibilitychange', fresh);
    return () => {
      // Invalidate any asynchronous result from the previous session or filter.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      serial.current++;
      clearTimeout(t);
      clearInterval(interval);
      window.removeEventListener('bc:group', fresh);
      document.removeEventListener('visibilitychange', fresh);
    };
  }, [id, q, streaming, collection]);
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el) return;
    if (anchor.current) {
      el.scrollTop = el.scrollHeight - anchor.current;
      anchor.current = 0;
    } else if (atBottom.current) el.scrollTop = el.scrollHeight;
  }, [data, settings]);
  function setPlacement(source: string, placement: Placement | null, stickerId?: string) {
    const key = placementKey(user.id, stickerId);
    put(
      (old) =>
        old && {
          ...old,
          messages: old.messages.map((m) => {
            if (m.id !== source) return m;
            const placements = { ...m.placements };
            if (placement) placements[key] = placement;
            else delete placements[key];
            return { ...m, placements };
          }),
        },
    );
    pendingReactions.current = pendingReactions.current.then(async () => {
      const ok = await run({ op: 'place', id: source, placement, stickerId });
      if (!ok) window.dispatchEvent(new CustomEvent('bc:group', { detail: { gid: id } }));
    });
  }
  function run(b: Command) {
    return submit({ ...b, gid: id });
  }
  if (!data)
    return (
      <Sheet title="Group" close={close}>
        <p className="helper">Loading messages…</p>
      </Sheet>
    );
  if (settings) return <Editor detail={data} close={() => manage(false)} submit={submit} />;
  const { group: g, members, pins } = data,
    messages = loadingView ? [] : data.messages,
    admin = g.role === 'admin' || g.role === 'owner',
    canPost = admin || !g.announcements;
  const stickerItems = visualPlacements(messages);
  const reactionTarget = messages.find((m) => m.id === reactTo);
  const names = new Map(members.map((m) => [m.id, m.name]));
  const mention = text.match(/(?:^|\s)@([^\s@]{0,24})$/)?.[1];
  const suggestions =
    mention === undefined
      ? []
      : members
          .filter(
            (m) => m.id !== user.id && m.role !== 'invited' && m.name.toLowerCase().includes(mention.toLowerCase()),
          )
          .slice(0, 5);
  const send = async () => {
    if (busy || !text.trim()) return;
    wait(true);
    const ok = await run(
      edit ? { op: 'edit', id: edit.id, body: text } : { op: 'send', body: text, reply: reply?.id, options: poll },
    );
    if (ok) {
      if (edit) setText(savedDraft.read().text);
      else type('');
      quote(undefined);
      change(undefined);
      options(undefined);
      atBottom.current = true;
      find(false);
      search('');
      setCollection('chat');
      showEmoji(false);
    }
    wait(false);
    requestAnimationFrame(() => input.current?.focus());
  };
  return (
    <Sheet
      large
      title={g.title}
      close={close}
      className="club-thread group-redesign"
      back={close}
      tools={
        <>
          <div className="club-top">
            <button className="group-identity" data-group={g.id} onClick={() => manage(true)}>
              {badge(g)}
              <span>
                <strong>{g.title}</strong>
                <small>
                  {g.count} {g.count === 1 ? 'member' : 'members'}
                  {g.announcements ? ' · Announcements' : ''}
                </small>
              </span>
              <ChevronRight size={14} />
            </button>
          </div>
          <div className="group-header-tools">
            <button
              aria-label="Search group"
              onClick={() => {
                find(!searching);
                search('');
              }}
            >
              <Search size={19} />
            </button>
            <button aria-label="Group info" onClick={() => manage(true)}>
              <Settings2 size={18} />
            </button>
          </div>
        </>
      }
    >
      <div className="group-tabs" aria-label="Group content">
        {(
          [
            ['chat', 'Chat', MessageCircle],
            ['pins', 'Pinned', Pin],
            ['polls', 'Polls', ChartNoAxesColumn],
            ['links', 'Links', Link2],
            ['videos', 'Videos', Film],
          ] as const
        ).map(([value, label, Symbol]) => (
          <button
            key={value}
            aria-pressed={collection === value}
            onClick={() => {
              setReactTo('');
              showEmoji(false);
              setCollection(value);
              search('');
              find(false);
              atBottom.current = true;
            }}
          >
            <Symbol size={15} />
            {label}
            {value === 'pins' && pins.length > 0 && <small>{pins.length}</small>}
          </button>
        ))}
      </div>
      {searching && (
        <input autoFocus aria-label="Search group messages" value={q} onChange={(e) => search(e.target.value)} />
      )}
      {collection === 'chat' && pins.length > 0 && (
        <details className="club-pins">
          <summary>
            <Pin size={13} /> {pins.length} pinned · {pins[0].body.slice(0, 35)}
          </summary>
          {pins.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                setCollection('pins');
              }}
            >
              {p.body}
            </button>
          ))}
        </details>
      )}
      <div
        className="club-log scroll"
        ref={scroll}
        onScroll={(e) => {
          const n = e.currentTarget;
          atBottom.current = n.scrollHeight - n.scrollTop - n.clientHeight < 80;
          showDown(!atBottom.current);
          if (!loadingView && n.scrollTop < 65 && data.more && !atBottom.current && !paging.current) void load(true);
        }}
      >
        {(readingUp || loadingView) && (
          <p className="helper" role="status">
            Loading…
          </p>
        )}
        {!loadingView && !messages.length && (
          <Empty
            icon={<UsersRound size={28} />}
            text={
              q
                ? 'No results'
                : collection === 'pins'
                  ? 'No pinned messages'
                  : collection === 'polls'
                    ? 'No polls yet'
                    : collection === 'links'
                      ? 'No shared links'
                      : collection === 'videos'
                        ? 'No videos yet'
                        : 'Start the conversation'
            }
            detail={collection === 'chat' ? g.description : ''}
          />
        )}
        {messages.map((p, i) => {
          const mine = p.author === user.id,
            quoted = messages.find((m) => m.id === p.reply),
            votes = p.poll?.votes || {};
          return (
            <div key={p.id} className={'club-item' + (mine ? ' own' : '')}>
              {(!i || dayLabel(messages[i - 1].sent, now) !== dayLabel(p.sent, now)) && (
                <div className="club-day">{dayLabel(p.sent, now)}</div>
              )}
              {!mine && (
                <span className="club-face">
                  <Avatar
                    size={28}
                    person={
                      people[p.author] || {
                        id: p.author,
                        name: names.get(p.author) || 'Former member',
                        pic: '',
                        username: '',
                      }
                    }
                  />
                </span>
              )}
              <button
                data-sticker-anchor={p.id}
                className={'club-bubble' + (isSolo(p.body) ? ' club-expression' : '')}
                onPointerDown={(e) => {
                  cancelHold();
                  if (!e.isPrimary || e.button !== 0) return;
                  press.current = { x: e.clientX, y: e.clientY, opened: false };
                  held.current = setTimeout(() => {
                    press.current.opened = true;
                    showEmoji(false);
                    select(p.id);
                  }, 400);
                }}
                onPointerMove={(e) => {
                  if (Math.abs(e.clientX - press.current.x) > 8 || Math.abs(e.clientY - press.current.y) > 8)
                    cancelHold();
                }}
                onPointerCancel={cancelHold}
                onPointerLeave={cancelHold}
                onPointerUp={cancelHold}
                onContextMenu={(e) => {
                  e.preventDefault();
                  cancelHold();
                  showEmoji(false);
                  select(p.id);
                }}
                onClick={(e) => {
                  if (e.detail && press.current.opened) return;
                  select(selected === p.id ? '' : p.id);
                }}
              >
                <PlacedStickers items={stickerItems.get(p.id)} />
                {!mine && <strong>{names.get(p.author) || 'Former member'}</strong>}
                {p.reply && (
                  <small>
                    Reply · <RichEmoji text={quoted?.body.slice(0, 72) || 'Earlier message'} />
                  </small>
                )}
                <span className={isSolo(p.body) ? 'solo-glyph' : ''}>
                  <RichEmoji text={p.body} />
                </span>
                <time>
                  {p.pinned ? <Pin size={12} /> : ''}
                  {p.edited ? 'Edited · ' : ''}
                  {clock(p.sent)}
                </time>
              </button>
              {p.video && (
                <div className="group-video">
                  <ChatVideo src={p.video} />
                </div>
              )}
              {collection === 'links' &&
                Array.from(p.body.matchAll(/https:\/\/[^\s<>]+/g))
                  .slice(0, 4)
                  .map((m, i) => (
                    <button
                      key={i}
                      className="group-copy-link"
                      onClick={() => {
                        void navigator.clipboard
                          .writeText(m[0])
                          .then(() => toast('Link copied'))
                          .catch(() => toast('Could not copy link'));
                      }}
                    >
                      <Link2 size={15} />
                      <span>{m[0]}</span>Copy
                    </button>
                  ))}
              {p.poll?.options.map((v, i) => (
                <button
                  key={i}
                  className="club-option"
                  aria-pressed={votes[user.id] === i}
                  onClick={() => run({ op: 'vote', id: p.id, option: i })}
                >
                  {v}
                  <b>{Object.values(votes).filter((o) => o === i).length}</b>
                  <i
                    aria-hidden
                    style={{
                      width:
                        (100 * Object.values(votes).filter((o) => o === i).length) /
                          Math.max(1, Object.keys(votes).length) +
                        '%',
                    }}
                  />
                </button>
              ))}
              {Object.keys(p.reactions).length > 0 && (
                <button
                  className="club-reactions"
                  aria-label="Group reactions"
                  onClick={() => select(selected === p.id ? '' : p.id)}
                >
                  {[...new Set(Object.values(p.reactions))].map((glyph) => {
                    const count = Object.values(p.reactions).filter((v) => v === glyph).length;
                    return (
                      <b key={glyph} data-mine={p.reactions[user.id] === glyph}>
                        <Stamp value={glyph} />
                        {count > 1 ? count : ''}
                      </b>
                    );
                  })}
                </button>
              )}
              {selected === p.id && (
                <div className="club-actions" data-placement-context={'group:' + id} data-placement-source={p.id}>
                  {reactions.map((r) => (
                    <button
                      key={r}
                      data-placement-token={r}
                      aria-pressed={p.reactions[user.id] === r}
                      aria-label={'React ' + r}
                      onClick={() => setReaction(p, r)}
                    >
                      <Gem glyph={r} />
                    </button>
                  ))}
                  <button
                    aria-label="More group reactions"
                    onClick={() => {
                      showEmoji(false);
                      setReactTo(p.id);
                      select('');
                    }}
                  >
                    <Plus size={17} />
                  </button>
                  {p.reactions[user.id] && <button onClick={() => setReaction(p, '')}>Remove reaction</button>}
                  {canPost && (
                    <button
                      onClick={() => {
                        quote(p);
                        change(undefined);
                        select('');
                        input.current?.focus();
                      }}
                    >
                      Reply
                    </button>
                  )}
                  {canPost && mine && !p.poll && !p.video && (
                    <button
                      onClick={() => {
                        setText(p.body);
                        change(p);
                        quote(undefined);
                        options(undefined);
                        select('');
                        input.current?.focus();
                      }}
                    >
                      Edit
                    </button>
                  )}
                  {admin && <button onClick={() => run({ op: 'pin', id: p.id })}>{p.pinned ? 'Unpin' : 'Pin'}</button>}
                  {(admin || mine) && (
                    <button
                      className="danger"
                      onClick={() => {
                        if (confirm('Delete this message for everyone?')) void run({ op: 'delete', id: p.id });
                      }}
                    >
                      Delete
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <SharedChatStickers
        canvas={scroll}
        messages={messages}
        context={'group:' + id}
        post={setPlacement}
        closePicker={() => {
          select('');
          setReactTo('');
          showEmoji(false);
        }}
      />
      {away && (
        <button
          className="club-down glass"
          onClick={() => {
            const n = scroll.current!;
            n.scrollTop = n.scrollHeight;
          }}
        >
          Latest messages ↓
        </button>
      )}
      {videos && canPost && (
        <Sheet title="Send group videos" close={() => showVideos(false)}>
          <VideoPicker
            group={id}
            close={() => showVideos(false)}
            done={async (url, caption) => {
              if (
                !(await run({
                  op: 'send',
                  body: 'Video',
                  video: url.split('/').at(-1),
                }))
              )
                throw Error('Could not send video.');
              if (caption) await run({ op: 'send', body: caption });
            }}
          />
        </Sheet>
      )}
      {reactionTarget ? (
        <div className="group-keyboard">
          <EmojiBoard
            picking
            close={() => setReactTo('')}
            current={reactionTarget.reactions[user.id]}
            placementSource={reactionTarget.id}
            placementContext={'group:' + id}
            builtInOnly
            select={(reaction) => setReaction(reactionTarget, reaction)}
            insert={(reaction) => setReaction(reactionTarget, reaction)}
          />
        </div>
      ) : canPost && collection === 'chat' ? (
        <>
          <div className="club-compose">
            {!!suggestions.length && (
              <div className="group-mentions">
                {suggestions.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      type(text.replace(/@[^\s@]*$/, '@' + m.name + ' '));
                      input.current?.focus();
                    }}
                  >
                    <Avatar
                      person={
                        people[m.id] || {
                          id: m.id,
                          name: m.name,
                          username: '',
                          pic: '',
                        }
                      }
                      size={27}
                    />
                    {m.name}
                  </button>
                ))}
              </div>
            )}
            {(reply || edit) && (
              <button
                onClick={() => {
                  quote(undefined);
                  if (edit) setText(savedDraft.read().text);
                  change(undefined);
                }}
              >
                {edit ? 'Editing' : 'Replying'} · {(reply || edit)?.body.slice(0, 36)}
                <X size={15} />
              </button>
            )}
            {poll &&
              poll.map((v, i) => (
                <input
                  key={i}
                  value={v}
                  aria-label={'Option ' + (i + 1)}
                  maxLength={90}
                  onChange={(e) => options(poll.map((o, k) => (k === i ? e.target.value : o)))}
                />
              ))}
            {poll && poll.length < 6 && (
              <button className="blue" onClick={() => options([...poll, ''])}>
                Add option
              </button>
            )}
          </div>
          <form
            className="club-send"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            {!edit && (
              <button
                type="button"
                aria-label="Group poll"
                aria-pressed={!!poll}
                onClick={() => options(poll ? undefined : ['', ''])}
              >
                <ChartNoAxesColumn size={21} />
              </button>
            )}
            <div className="group-input">
              <DraftExpressions text={text} />
              <input
                ref={input}
                onFocus={() => showEmoji(false)}
                aria-label={poll ? 'Ask a question' : 'Group message'}
                value={text}
                maxLength={3000}
                disabled={busy}
                onChange={(e) => type(e.target.value)}
              />
            </div>
            <button type="button" aria-label="Send group videos" onClick={() => showVideos(true)}>
              <Film size={19} />
            </button>
            <button type="button" aria-label="Group emoji" aria-pressed={emoji} onClick={() => showEmoji(!emoji)}>
              <EmojiKey />
            </button>
            <button
              disabled={busy || !text.trim() || poll?.some((v) => !v.trim())}
              className="plane-button"
              aria-label="Send to group"
            >
              <Send size={18} />
            </button>
          </form>
          {emoji && (
            <div className="group-keyboard">
              <EmojiBoard
                placementContext={'group:' + id}
                placementSource={messages.at(-1)?.id}
                close={() => showEmoji(false)}
                insert={(value) => {
                  const field = input.current;
                  let from = field?.selectionStart ?? text.length;
                  const to = field?.selectionEnd ?? text.length;
                  if (!value && from === to && from > 0) {
                    const prefix = text.slice(0, from);
                    from =
                      typeof Intl.Segmenter !== 'undefined'
                        ? ([...new Intl.Segmenter().segment(prefix)].at(-1)?.index ?? 0)
                        : from - ([...prefix].at(-1)?.length || 1);
                  }
                  const next = text.slice(0, from) + value + text.slice(to);
                  if (next.length > 3000) return;
                  type(next);
                  requestAnimationFrame(() => field?.setSelectionRange(from + value.length, from + value.length));
                }}
              />
            </div>
          )}
        </>
      ) : (
        !canPost && <p className="helper">Only admins can post.</p>
      )}
    </Sheet>
  );
}
