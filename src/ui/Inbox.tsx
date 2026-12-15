import { RichEmoji } from './GlassEmoji';
import GroupChats from './Groups';
import { Results, Groups } from './History';
import Notifications from './Notifications';
import { Bin, AlertIcon } from '@/ui/icons';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  CircleSlash,
  ImageIcon,
  Inbox as InboxIcon,
  Pin,
  PinOff,
  UserRound as UserRoundQuestion,
} from 'lucide-react';
import { type Folder, type Person, preview, stamp, firstName } from '@/lib/model';
import { useApp } from './store';
import { Avatar, Circle, Confirm, Dots, Empty, PersonRow, Row, Search, Sheet, usePeople } from './UI';
import { Icon } from './icons';
import { FriendButton } from './Friends';
import { ProfileLink } from './Discover';

const filters: Folder[] = ['Messages', 'Unknown Senders', 'Spam', 'Archived'];
function Pinned({ p, more }: { p: Person; more: () => void }) {
  const { desk, now, open, room, unread, posts, showStory, chatId } = useApp();
  const r = room(p.id),
    ms = r.letters,
    last = ms[ms.length - 1],
    typing = r.typing[p.id] > now,
    news = unread(p.id),
    post = posts.find((m) => m.story && m.by === p.id && now - m.at < 86400000);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    held = useRef(false);
  function stop() {
    if (timer.current) clearTimeout(timer.current);
  }
  return (
    <button
      className="pinned"
      aria-current={chatId === p.id ? 'true' : undefined}
      aria-label={p.name + (news ? ', unread' : '')}
      onContextMenu={(e) => {
        e.preventDefault();
        stop();
        held.current = true;
        more();
      }}
      onPointerDown={() => {
        held.current = false;
        timer.current = setTimeout(() => {
          held.current = true;
          more();
        }, 550);
      }}
      onPointerCancel={stop}
      onPointerUp={stop}
      onPointerLeave={stop}
      onClick={(e) => {
        if (held.current) return;
        if (post && (e.target as Element).closest('.avatar')) showStory(post.id);
        else open(p.id);
      }}
    >
      <span className="pin-photo">
        <Avatar person={p} size={84} ring={post ? (desk.seen.includes(post.id) ? 'seen' : 'story') : ''} />
        {news > 0 && <i className="unread-dot" />}
        {r.bond.active && (
          <span className="love-mark">
            <Icon name="heart" size={15} />
          </span>
        )}
        {(news > 0 || typing) && (
          <span className={'peek ' + (typing ? 'dots' : '')}>
            <span>{typing ? <Dots /> : <RichEmoji text={preview(last)} />}</span>
          </span>
        )}
      </span>
      <span className="pin-name">
        {firstName(p)}
        {desk.prefs[p.id]?.muted && <AlertIcon muted size={12} />}
      </span>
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
  const { desk, now, open, room, unread, user, people, chatId } = useApp();
  const id = p.id,
    r = room(id),
    m = r.letters[r.letters.length - 1] || {
      id: '',
      text: r.bond.active ? 'Connected' : 'Live drawing',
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
  function down(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    moved.current = false;
    start.current = { x: e.clientX, y: e.clientY, offset: slot };
    e.currentTarget.setPointerCapture(e.pointerId);
    hold.current = setTimeout(() => {
      moved.current = true;
      more();
    }, 550);
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const d = e.clientX - start.current.x;
    if (Math.abs(d) > 6 || Math.abs(e.clientY - start.current.y) > 8) stop();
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
        aria-label={p.name}
        style={{ transform: `translateX(${offset}px)`, transition: drag === null ? undefined : 'none' }}
        onPointerDown={down}
        onPointerUp={finish}
        onPointerCancel={finish}
        onPointerMove={move}
        onClick={() => {
          if (!moved.current) {
            if (reveal) setReveal('');
            else open(id);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          stop();
          more();
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setReveal(id);
          if (e.key === 'ArrowRight') setReveal('pin' + id);
          if (e.key === 'Escape') setReveal('');
        }}
      >
        <span className="read-state">{unseen > 0 && <i className="unread-dot" />}</span>
        <Avatar person={p} size={52} />
        <span className="convo-text">
          <span className="convo-top">
            <strong>{p.name}</strong>
            {!p.members && p.username && <small className="convo-handle">@{p.username}</small>}
            {p.activeMs && p.activity !== 'Away' && now - p.activeMs < 50000 && (
              <i className="online-dot" aria-label="Online" />
            )}
            {r.bond.active && <Icon name="heart" size={15} className="contact-love" />}
            {muted && <AlertIcon muted size={14} />}
            <time suppressHydrationWarning>{stamp(m.at, now)}</time>
            <Icon name="right" size={14} />
          </span>
          <span className="convo-preview">
            {r.typing[id] > now ? (
              <Dots />
            ) : (
              <>
                {m.kind === 'audio' && <Icon name="wave" size={16} />}
                {m.kind === 'photo' && <ImageIcon size={16} />}
                {p.members && m.by !== user.id && people[m.by] ? firstName(people[m.by]) + ': ' : ''}
                <RichEmoji text={preview(m)} />
              </>
            )}
          </span>
        </span>
      </button>
    </div>
  );
}
export default function Inbox() {
  const [notifications, setNotifications] = useState(false);
  const { hasAlerts, showDiscovery, friendRequests } = useApp();
  const { desk, rooms, people, open, pref, erase, find, buzz, user, setRegister } = useApp();
  const [history, archiveGroups] = useState(false);
  const [share, link] = useState(false);
  const [filter, setFilter] = useState<Folder>('Messages'),
    [showFilters, toggleFilters] = useState(false),
    [q, setQ] = useState(''),
    [reveal, setReveal] = useState('');
  const [selected, select] = useState(''),
    [confirm, setConfirm] = useState('');
  const matches = usePeople(q),
    query = q.toLowerCase().trim();
  const ids = Object.keys(rooms).filter(
    (id) =>
      people[id] &&
      (rooms[id].letters.length || rooms[id].bond.active || rooms[id].drawing.length) &&
      (desk.prefs[id]?.folder || 'Messages') === filter &&
      (!query ||
        matches.some((p) => p.id === id) ||
        rooms[id].letters.some(
          (m) => !m.ephemeral && m.fx !== 'Invisible Ink' && m.text.toLowerCase().includes(query),
        )),
  );
  const pins = ids
    .filter((id) => !query && desk.prefs[id]?.pin)
    .sort((a, b) => desk.prefs[a].pin! - desk.prefs[b].pin!);
  const last = (id: string) => rooms[id].letters.at(-1)?.at || rooms[id].bond.togetherSince || 0;
  const rows = ids.filter((id) => !pins.includes(id)).sort((a, b) => last(b) - last(a));
  const results = query
    ? matches.filter((p) =>
        p.members ? !ids.includes(p.id) && filter === 'Messages' : filter === 'Messages' || !ids.includes(p.id),
      )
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
                <Icon name="filter" size={24} />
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
                        toggleFilters(false);
                        setQ('');
                      }}
                    >
                      {
                        [
                          <Icon key="in" name="Messages" size={20} />,
                          <UserRoundQuestion key="person" size={20} />,
                          <CircleSlash key="spam" size={20} />,
                          <Archive key="arch" size={20} />,
                        ][i]
                      }
                      {f}
                      {filter === f && <Check size={18} strokeWidth={3} />}
                    </button>
                  ))}
                  {desk.history && (
                    <button
                      role="menuitem"
                      onClick={() => {
                        toggleFilters(false);
                        archiveGroups(true);
                      }}
                    >
                      <Archive size={20} />
                      Earlier groups
                    </button>
                  )}
                </div>
              )}
            </div>
            <span className="wordmark">
              <span className="chat-logo">
                <Icon name="Messages" size={27} />
                <Icon name="heart" size={13} />
              </span>
              bitchat
            </span>
            <span className="flex1" />
            <Circle label="Notifications" className="top-notifications" onClick={() => setNotifications(true)}>
              <AlertIcon size={22} />
              {hasAlerts && <i />}
            </Circle>
            <Circle
              label="New Message"
              className="compose"
              onClick={() => find({ title: 'New Message', mode: 'message' })}
            >
              <Icon name="compose" size={23} />
            </Circle>
          </div>
          <div className="message-headline">
            <h1>{filter}</h1>
            {showDiscovery && filter === 'Messages' && !query && (
              <button
                className="find-cta"
                aria-label="Find People"
                onClick={() => find({ title: 'Find People', mode: 'both' })}
              >
                <Icon name="addPerson" size={19} />
                <span>Find People</span>
                {friendRequests > 0 && <i>{friendRequests}</i>}
              </button>
            )}
          </div>
          <Search value={q} onChange={setQ} mic placeholder="Search chats or @username" />
        </div>
        {query && <Results query={query} close={() => setQ('')} />}

        {filter === 'Messages' && <GroupChats query={query} />}
        {!!pins.length && (
          <div className="pinned-grid">
            {pins.map((id) => (
              <Pinned key={id} p={people[id]} more={() => more(id)} />
            ))}
          </div>
        )}
        <div className={'conversations ' + (pins.length ? 'with-pins' : '')}>
          {!!pins.length && !!rows.length && (
            <h2 className="conversation-title">
              <Icon name="Messages" size={18} />
              Conversations
            </h2>
          )}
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
          {!!results.length && (
            <div className="directory-results">
              <h4>People</h4>
              {results.map((p) => (
                <PersonRow
                  key={p.id}
                  p={p}
                  select={() =>
                    p.members ? open(p.id) : find({ title: 'Find People', mode: 'both', query: q, profileId: p.id })
                  }
                  trailing={
                    <>
                      {!p.members && <FriendButton compact person={p} />}
                      <button className="soft-icon" aria-label={'Message ' + p.name} onClick={() => open(p.id)}>
                        <Icon name="Messages" size={19} />
                      </button>
                    </>
                  }
                />
              ))}
            </div>
          )}
          {showDiscovery && !ids.length && !results.length && !query && !desk.history && filter === 'Messages' ? (
            <div className="welcome-inbox">
              <div className="message-emblem">
                <span>
                  <Icon name="Messages" size={94} />
                  <Icon name="heart" size={40} />
                </span>
                <i>
                  <Icon name="Messages" size={64} />
                  <em>•••</em>
                </i>
              </div>
              <h2>Say hello, {firstName(user)}</h2>
              <p>Find someone by name or username to start your first conversation.</p>
              <button className="primary" onClick={() => find({ title: 'Find People', mode: 'both' })}>
                Find Someone
              </button>
              <button className="blue" onClick={() => (user.registered ? link(true) : setRegister(true))}>
                {user.registered ? 'Share My Profile' : 'Create Account'}
              </button>
            </div>
          ) : (
            !ids.length &&
            !results.length && (
              <Empty
                icon={query ? <Icon name="search" size={44} /> : <InboxIcon size={47} />}
                text={query ? 'No results' : filter === 'Messages' ? 'No direct messages' : 'No conversations here'}
                detail={
                  query
                    ? 'Try another name or username.'
                    : desk.history
                      ? 'Open Filter messages to see earlier groups.'
                      : undefined
                }
              />
            )
          )}
        </div>
      </div>
      {history && (
        <Sheet
          title="Earlier groups"
          large
          back={() => archiveGroups(false)}
          close={() => archiveGroups(false)}
          className="glass-page"
        >
          <p className="setting-caption">Read-only conversations from your earlier account.</p>
          <Groups />
        </Sheet>
      )}
      {notifications && <Notifications close={() => setNotifications(false)} />}
      {share && <ProfileLink close={() => link(false)} />}
      {selected && (
        <Sheet title={people[selected].name} close={() => select('')}>
          <div className="grouped">
            <Row icon={current.pin ? <PinOff /> : <Pin />} onClick={() => pin(selected)}>
              {current.pin ? 'Unpin' : 'Pin'}
            </Row>
            <Row icon={current.muted ? <AlertIcon /> : <AlertIcon muted />} onClick={() => mute(selected)}>
              {current.muted ? 'Show Alerts' : 'Hide Alerts'}
            </Row>
            <Row
              icon={current.folder && current.folder !== 'Messages' ? <ArchiveRestore /> : <Archive />}
              onClick={() => {
                pref(selected, { folder: filter === 'Messages' ? 'Archived' : 'Messages' });
                select('');
              }}
            >
              {filter === 'Messages' ? 'Archive' : 'Move to Messages'}
            </Row>
            <Row icon={<Bin />} danger onClick={() => remove(selected)}>
              Delete
            </Row>
          </div>
        </Sheet>
      )}
      {confirm && (
        <Confirm
          title="Delete Conversation?"
          text={`Your messages with ${people[confirm].name} will be permanently removed for you.`}
          close={() => setConfirm('')}
          action={() => erase(confirm)}
        />
      )}
    </div>
  );
}
