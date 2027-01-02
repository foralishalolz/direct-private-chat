import { messageStatus } from './message-status';
import { Archive } from './symbols';
import { request } from './api';
import { RichEmoji } from './GlassEmoji';
import GroupChats from './Groups';
import { ChatPreview } from './ChatPreview';
import { Results } from './History';
import Notifications from './Notifications';
import { Bin, AlertIcon } from '@/ui/icons';
import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from 'react';
import {
  Ellipsis,
  Plus,
  Search as Magnifier,
  Bell,
  UserRoundPlus,
  ArchiveRestore,
  Check,
  CircleSlash,
  ImageIcon,
  Inbox as InboxIcon,
  Pin,
  PinOff,
  Mail,
  MailOpen,
} from 'lucide-react';
import { match, type Folder, type Person, preview, stamp, firstName } from '@/lib/model';
import { useApp } from './store';
import { Avatar, Circle, Confirm, Dots, Empty, PersonRow, Row, Search } from './UI';
import { Icon } from './icons';
import { FriendButton } from './Friends';
import { ProfileLink } from './Discover';

const filters: Folder[] = ['Messages', 'Spam', 'Archived'];
function Pinned({ p, more }: { p: Person; more: () => void }) {
  const { user, displayName, desk, now, open, room, unread, posts, showStory, chatId } = useApp();
  const r = room(p.id),
    ms = r.letters,
    last = ms.at(-1),
    typing = r.typing[p.id] > now,
    news = unread(p.id),
    post = posts.find((m) => m.story && m.by === p.id && now - m.at < 86400000);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    held = useRef(false),
    origin = useRef({ x: 0, y: 0 });
  function stop() {
    if (timer.current) clearTimeout(timer.current);
  }
  useEffect(() => () => stop(), []);
  return (
    <button
      className="pinned"
      aria-current={chatId === p.id ? 'true' : undefined}
      aria-label={displayName(p.id) + (news ? ', unread' : '')}
      onContextMenu={(e) => {
        e.preventDefault();
        stop();
        held.current = true;
        more();
      }}
      onKeyDown={(e) => {
        if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
          e.preventDefault();
          more();
        }
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        held.current = false;
        origin.current = { x: e.clientX, y: e.clientY };
        timer.current = setTimeout(() => {
          held.current = true;
          more();
        }, 425);
      }}
      onPointerMove={(e) => {
        if (Math.abs(e.clientX - origin.current.x) > 8 || Math.abs(e.clientY - origin.current.y) > 8) {
          stop();
          held.current = true;
        }
      }}
      onPointerCancel={stop}
      onPointerUp={stop}
      onPointerLeave={stop}
      onClick={(e) => {
        if (held.current && e.detail !== 0) return;
        if (post && (e.target as Element).closest('.avatar')) showStory(post.id);
        else open(p.id);
      }}
    >
      <span className="pin-photo">
        <Avatar person={p} size={84} ring={post ? (desk.seen.includes(post.id) ? 'seen' : 'story') : ''} />
        {news > 0 && (
          <i className="unread-dot" aria-label={news + ' unread'}>
            {news > 99 ? '99+' : news}
          </i>
        )}
        {r.bond.active && (
          <span className="love-mark">
            <Icon name="heart" size={15} />
          </span>
        )}
        {((!!last && last.by === p.id && desk.previews !== false && news > 0 && last.at > (r.reads[user.id] || 0)) ||
          typing) && (
          <span key={typing ? 'typing' : last?.id} className={'peek ' + (typing ? 'dots' : '')}>
            <span>{typing ? <Dots /> : <RichEmoji text={preview(last).slice(0, 70)} />}</span>
          </span>
        )}
      </span>
      <span className="pin-name">
        {displayName(p.id)}
        {desk.prefs[p.id]?.muted && <AlertIcon muted size={12} />}
      </span>
      {last && (
        <time className="pin-time" suppressHydrationWarning>
          {stamp(last.at, now)}
        </time>
      )}
    </button>
  );
}
function Conversation({
  p,
  more,
  reveal,
  setReveal,
  pin,
  mute,
  remove,
}: {
  p: Person;
  more: () => void;
  reveal: string;
  setReveal: (s: string) => void;
  pin: () => void;
  mute: () => void;
  remove: () => void;
}) {
  const { displayName, desk, now, open, room, unread, user, people, chatId } = useApp();
  const id = p.id,
    r = room(id),
    m = r.letters[r.letters.length - 1] || {
      id: '',
      text: r.consent ? 'Live Mode' : r.bond.active ? 'Connected' : 'Live drawing',
      at: r.bond.togetherSince || r.reads[id] || now,
      by: id,
      kind: undefined,
    },
    unseen = unread(id),
    muted = desk.prefs[id]?.muted;
  const slot = reveal === id ? -158 : reveal === 'pin' + id ? 79 : 0;
  const [drag, setDrag] = useState<number | null>(null),
    offset = drag ?? slot;
  const start = useRef({ x: 0, y: 0, offset: 0 }),
    moved = useRef(false),
    hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  function stop() {
    if (hold.current) clearTimeout(hold.current);
  }
  useEffect(() => () => stop(), []);
  function down(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    moved.current = false;
    start.current = { x: e.clientX, y: e.clientY, offset: slot };
    e.currentTarget.setPointerCapture(e.pointerId);
    hold.current = setTimeout(() => {
      moved.current = true;
      more();
    }, 425);
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const d = e.clientX - start.current.x;
    if (Math.abs(d) > 6 || Math.abs(e.clientY - start.current.y) > 8) {
      stop();
      moved.current = true;
    }
    if (Math.abs(d) > 8 || drag !== null) {
      moved.current = true;
      setDrag(Math.min(94, Math.max(-180, start.current.offset + d)));
    }
  }
  function finish() {
    stop();
    if (drag !== null) setReveal(drag > 39 ? 'pin' + id : drag < -55 ? id : '');
    setDrag(null);
  }
  if (!m) return null;
  return (
    <div className="conversation" data-row={id}>
      {offset !== 0 && (
        <div className={'swipe-buttons ' + (offset > 0 ? 'from-left' : '')}>
          {offset > 0 ? (
            <button onClick={pin}>
              <Pin fill="white" size={23} />
              Pin
            </button>
          ) : (
            <>
              <button onClick={mute}>
                {muted ? <AlertIcon size={25} /> : <AlertIcon muted size={25} />}
                {muted ? 'Show Alerts' : 'Hide Alerts'}
              </button>
              <button onClick={remove}>
                <Bin size={24} />
                Delete
              </button>
            </>
          )}
        </div>
      )}
      <button
        aria-current={chatId === p.id ? 'true' : undefined}
        className="convo-inner"
        aria-label={displayName(id)}
        style={{
          transform: `translateX(${offset}px)`,
          transition: drag === null ? undefined : 'none',
        }}
        onPointerDown={down}
        onPointerUp={finish}
        onPointerCancel={() => {
          stop();
          moved.current = true;
          setDrag(null);
        }}
        onPointerMove={move}
        onClick={(e) => {
          if (!moved.current || e.detail === 0) {
            if (reveal) setReveal('');
            else open(id);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          stop();
          moved.current = true;
          more();
        }}
        onKeyDown={(e) => {
          if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
            e.preventDefault();
            more();
          }
          if (e.key === 'ArrowLeft') setReveal(id);
          if (e.key === 'ArrowRight') setReveal('pin' + id);
          if (e.key === 'Escape') setReveal('');
        }}
      >
        <span className="read-state" />
        <Avatar person={p} size={56} />
        <span className="convo-text">
          <span className="convo-top">
            <strong>{displayName(id)}</strong>
            {p.activeMs && p.activity !== 'Away' && now - p.activeMs < 32000 && (
              <i className="online-dot" aria-label="Online" />
            )}
            {r.bond.active && <Icon name="heart" size={15} className="contact-love" />}
            {muted && <AlertIcon muted size={14} />}
            <time suppressHydrationWarning>{stamp(m.at, now)}</time>
          </span>
          <span className="convo-preview">
            {r.consent && !r.consent.accepted ? (
              r.consent.by === id ? (
                'Live Mode invitation'
              ) : (
                'Live Mode invite sent'
              )
            ) : r.typing[id] > now ? (
              <Dots />
            ) : (
              <>
                {desk.previews !== false && m.kind === 'audio' && <Icon name="wave" size={16} />}
                {desk.previews !== false && m.kind === 'photo' && <ImageIcon size={16} />}
                {p.members && m.by !== user.id && people[m.by] ? firstName(people[m.by]) + ': ' : ''}
                <RichEmoji text={desk.previews === false ? 'Message' : preview(m)} />
              </>
            )}
          </span>
        </span>
        {unseen > 0 ? (
          <span className="thread-unread" aria-label={unseen + ' unread'}>
            {unseen > 99 ? '99+' : unseen}
          </span>
        ) : (
          m.by === user.id &&
          m.id &&
          !p.members && (
            <span className="list-status" data-status={messageStatus(m, r, id)}>
              {messageStatus(m, r, id)}
            </span>
          )
        )}
      </button>
    </div>
  );
}
export default function Inbox() {
  const [notifications, setNotifications] = useState(false);
  const { setBanner, hasAlerts, alertCount, folder, displayName, unread, markRead, showDiscovery, friendRequests } =
    useApp();
  const { desk, rooms, people, open, pref, erase, find, buzz, user, setRegister, groupUnread, unreadTotal, groups } =
    useApp();

  const [share, link] = useState(false);
  const [filter, setFilter] = useState<Folder>('Messages'),
    [showFilters, toggleFilters] = useState(false),
    [searching, setSearching] = useState(false),
    [q, setQ] = useState(''),
    [reveal, setReveal] = useState('');
  const [scope, setScope] = useState<'All' | 'Unread' | 'Favourites' | 'Groups'>('All');
  const [selected, select] = useState(''),
    [confirm, setConfirm] = useState('');
  const { directory, remember, friendships } = useApp();
  const found = useEffectEvent(remember);
  const query = q.trim().toLowerCase(),
    term = query.replace(/^@/, '');
  const [page, next] = useState(0);
  const [network, loaded] = useState<{
    term: string;
    people: Person[];
    more: boolean;
  }>({
    term: '',
    people: [],
    more: false,
  });
  const [attempt, retrySearch] = useState(0);
  const [fault, failed] = useState('');
  const cursor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!term || filter !== 'Messages') return;
    const c = new AbortController();
    const t = setTimeout(
      () => {
        void request<{ people: Person[] }>(
          'sync?q=' + encodeURIComponent(term) + '&offset=' + page * 50,
          undefined,
          c.signal,
        )
          .then(({ people }) => {
            if (c.signal.aborted) return;
            found(people);
            failed('');
            loaded((prev) => ({
              term,
              people: page && prev.term === term ? [...prev.people, ...people] : people,
              more: people.length === 50 && page < 200,
            }));
          })
          .catch(() => {
            if (!c.signal.aborted) failed(term);
          });
      },
      page ? 0 : 160,
    );
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [term, page, filter, attempt]);
  const hasMore = network.term === term && network.more;
  useEffect(() => {
    if (!cursor.current || !hasMore || fault === term || network.people.length !== (page + 1) * 50) return;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          watcher.disconnect();
          next((n) => n + 1);
        }
      },
      { rootMargin: '120px' },
    );
    watcher.observe(cursor.current);
    return () => watcher.disconnect();
  }, [hasMore, network, page, fault, term]);
  const matches = term ? directory.filter((p) => match(p, term)) : [];
  const search = (text: string) => {
    next(0);
    setQ(text);
    failed('');
  };
  const ids = Object.keys(rooms).filter(
    (id) =>
      people[id] &&
      (rooms[id].letters.length || rooms[id].consent || rooms[id].bond.active || rooms[id].drawing.length) &&
      folder(id) === filter &&
      (scope !== 'Favourites' || desk.favorites.includes(id)) &&
      (scope !== 'Unread' || unread(id) > 0) &&
      (!query ||
        displayName(id).toLowerCase().includes(query) ||
        matches.some((p) => p.id === id) ||
        rooms[id].letters.some(
          (m) => !m.ephemeral && m.fx !== 'Invisible Ink' && m.text.toLowerCase().includes(query),
        )),
  );
  const last = (id: string) => rooms[id].letters.at(-1)?.at || rooms[id].bond.togetherSince || 0;
  const pins = ids
    .filter((id) => !query && desk.prefs[id]?.pin)
    .sort((a, b) => last(b) - last(a) || desk.prefs[a].pin! - desk.prefs[b].pin!);
  const rows = ids.filter((id) => !pins.includes(id)).sort((a, b) => last(b) - last(a));
  const results =
    term && filter === 'Messages' && network.term === term
      ? [...new Map(network.people.map((p) => [p.id, p])).values()]
      : [];
  const current = desk.prefs[selected] || {};
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      if (menu.current && !menu.current.contains(e.target as Node)) toggleFilters(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  function pin(id: string) {
    pref(id, {
      pin: desk.prefs[id]?.pin ? undefined : Math.min(0, ...Object.values(desk.prefs).map((v) => v.pin || 0)) - 1,
    });
    select('');
    setReveal('');
    buzz();
  }
  function mute(id: string) {
    pref(id, { muted: !desk.prefs[id]?.muted });
    select('');
    setReveal('');
    buzz();
  }
  function remove(id: string) {
    select('');
    setConfirm(id);
    setReveal('');
  }
  function more(id: string) {
    setBanner(null);
    setReveal('');
    select(id);
    buzz();
  }
  return (
    <div className="inbox full">
      <div
        className="scroll full inbox-scroll"
        onScroll={() => {
          toggleFilters(false);
          setReveal('');
        }}
      >
        <div className="inbox-heading">
          <div className="toolbar">
            <div ref={menu} className="filter-wrapper">
              <Circle label="Filter messages" aria-expanded={showFilters} onClick={() => toggleFilters(!showFilters)}>
                <Ellipsis size={24} />
              </Circle>
              {showFilters && (
                <div className="filter-menu glass pop" role="menu">
                  {filters.map((f, i) => (
                    <button
                      key={f}
                      aria-checked={filter === f}
                      role="menuitemradio"
                      onClick={() => {
                        setFilter(f);
                        setScope('All');
                        toggleFilters(false);
                        setQ('');
                      }}
                    >
                      {
                        [
                          <Icon key="in" name="Messages" size={20} />,

                          <CircleSlash key="spam" size={20} />,
                          <Archive key="arch" size={20} />,
                        ][i]
                      }
                      {f}
                      {filter === f && <Check size={18} strokeWidth={3} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="flex1" />
            <Circle
              label="Search chats"
              aria-expanded={searching}
              onClick={() => {
                search('');
                setSearching(!searching);
              }}
            >
              <Magnifier size={20} />
            </Circle>
            <Circle
              label="Find People"
              className="friend-action"
              onClick={() => find({ title: 'Find People', mode: 'both' })}
            >
              <UserRoundPlus size={21} />
              {friendRequests > 0 && <i>{friendRequests}</i>}
            </Circle>
            <Circle
              label="Notifications"
              className="top-notifications"
              onClick={() => {
                setBanner(null);
                setNotifications(true);
              }}
            >
              <Bell size={21} />
              {hasAlerts && <i>{alertCount > 99 ? '99+' : alertCount}</i>}
            </Circle>
            <Circle
              label="New chat"
              className="lilac-primary"
              onClick={() => find({ title: 'New chat', mode: 'message' })}
            >
              <Plus size={26} />
            </Circle>
          </div>
          <div className="message-headline">
            <h1>{filter === 'Messages' ? 'Chats' : filter}</h1>
          </div>
          {searching && <Search value={q} onChange={search} mic label="Search chats and people" />}
          {filter === 'Messages' && !query && (
            <div className="inbox-views" aria-label="Conversation filters">
              {(['All', 'Unread', 'Favourites', 'Groups'] as const).map((v) => (
                <button key={v} aria-pressed={scope === v} onClick={() => setScope(v)}>
                  {v}
                  {v === 'Unread' && unreadTotal + groupUnread > 0 ? ' ' + (unreadTotal + groupUnread) : ''}
                </button>
              ))}
              <button aria-label="New group" onClick={() => window.dispatchEvent(new Event('bc:new-group'))}>
                <Plus size={17} />
              </button>
            </div>
          )}
        </div>
        {term && filter === 'Messages' && (
          <div className="directory-results home-people">
            <h4>People</h4>
            {results.map((p) => {
              const canMessage = !p.privateAccount || friendships.some((f) => f.accepted && f.person.id === p.id);
              return (
                <PersonRow
                  key={p.id}
                  p={p}
                  select={() =>
                    find({
                      title: 'Find People',
                      mode: 'both',
                      query: q,
                      profileId: p.id,
                    })
                  }
                  trailing={
                    <>
                      {!canMessage && <small>Private</small>}
                      <FriendButton compact person={p} />
                      {canMessage && (
                        <button className="soft-icon" aria-label={'Message ' + p.name} onClick={() => open(p.id)}>
                          <Icon name="Messages" size={19} />
                        </button>
                      )}
                    </>
                  }
                />
              );
            })}
            {fault === term ? (
              <button
                className="secondary"
                onClick={() => {
                  failed('');
                  next(0);
                  loaded({ people: [], term: '', more: false });
                  retrySearch((n) => n + 1);
                }}
              >
                Retry search
              </button>
            ) : network.term !== term ? (
              <small>Searching…</small>
            ) : !results.length && ids.length ? (
              <small>No people found</small>
            ) : null}
            {hasMore && (
              <div ref={cursor}>
                <button
                  className="secondary"
                  onClick={() => next((n) => n + 1)}
                  disabled={network.people.length !== (page + 1) * 50}
                >
                  More people
                </button>
              </div>
            )}
          </div>
        )}
        {query && <Results folder={filter} query={query} close={() => setQ('')} />}

        <GroupChats
          query={query}
          hidden={filter !== 'Messages' || scope === 'Favourites'}
          onlyUnread={!query && scope === 'Unread'}
          showAll={scope === 'Groups'}
        />
        {(scope !== 'Groups' || query) && !!pins.length && (
          <div className="pinned-grid rail" aria-label="Pinned conversations">
            {pins.map((id) => (
              <Pinned key={id} p={people[id]} more={() => more(id)} />
            ))}
          </div>
        )}
        {(scope !== 'Groups' || query) && (
          <div className={'conversations ' + (pins.length ? 'with-pins' : '')}>
            {!!pins.length && !!rows.length && <h2 className="conversation-title">Recent</h2>}
            {rows.map((id) => (
              <Conversation
                key={id}
                p={people[id]}
                reveal={reveal}
                setReveal={setReveal}
                more={() => more(id)}
                pin={() => pin(id)}
                mute={() => mute(id)}
                remove={() => remove(id)}
              />
            ))}
            {showDiscovery &&
            !ids.length &&
            !results.length &&
            !query &&
            !desk.history &&
            filter === 'Messages' &&
            scope === 'All' &&
            !groups.length ? (
              <div className="com-create">
                <Icon name="Messages" size={52} />
                <button className="primary" onClick={() => find({ title: 'Find People', mode: 'both' })}>
                  <UserRoundPlus size={19} />
                  Find friends
                </button>
                <button className="blue" onClick={() => (user.registered ? link(true) : setRegister(true))}>
                  Share profile
                </button>
              </div>
            ) : (
              !(
                filter === 'Messages' &&
                !query &&
                groups.some((g) => scope === 'All' || (scope === 'Unread' && (g.unread > 0 || g.role === 'invited')))
              ) &&
              !ids.length &&
              (!term || filter !== 'Messages' || (network.term === term && fault !== term)) &&
              !results.length && (
                <Empty
                  icon={query ? <Icon name="search" size={44} /> : <InboxIcon size={47} />}
                  text={
                    query
                      ? 'No results'
                      : scope === 'Unread'
                        ? 'No unread chats'
                        : filter === 'Messages'
                          ? scope === 'Favourites'
                            ? 'No favourites'
                            : 'No chats'
                          : 'No conversations here'
                  }
                />
              )
            )}
          </div>
        )}
      </div>
      {notifications && <Notifications close={() => setNotifications(false)} />}
      {share && <ProfileLink close={() => link(false)} />}
      {selected && people[selected] && rooms[selected] && (
        <ChatPreview key={selected} peer={selected} close={() => select('')}>
          {!people[selected].friend && <FriendButton person={people[selected]} />}
          <Row
            icon={unread(selected) ? <MailOpen /> : <Mail />}
            onClick={() => {
              if (unread(selected)) markRead(selected);
              else pref(selected, { unread: true });
              select('');
            }}
          >
            {unread(selected) ? 'Mark as Read' : 'Mark as Unread'}
          </Row>
          <Row icon={current.pin ? <PinOff /> : <Pin />} onClick={() => pin(selected)}>
            {current.pin ? 'Unpin' : 'Pin'}
          </Row>
          <Row icon={current.muted ? <AlertIcon /> : <AlertIcon muted />} onClick={() => mute(selected)}>
            {current.muted ? 'Unmute' : 'Mute'}
          </Row>
          <Row
            icon={current.folder && current.folder !== 'Messages' ? <ArchiveRestore /> : <Archive />}
            onClick={() => {
              pref(selected, {
                folder: filter === 'Messages' ? 'Archived' : 'Messages',
              });
              select('');
            }}
          >
            {filter === 'Messages' ? 'Archive' : 'Move to Messages'}
          </Row>
          <Row icon={<Bin />} danger onClick={() => remove(selected)}>
            Delete
          </Row>
        </ChatPreview>
      )}
      {confirm && people[confirm] && (
        <Confirm
          title="Delete Conversation?"
          text={`Your messages with ${displayName(confirm)} will be permanently removed for you.`}
          close={() => setConfirm('')}
          action={() => erase(confirm)}
        />
      )}
    </div>
  );
}
