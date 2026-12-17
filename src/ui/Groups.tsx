import { useEffect, useEffectEvent, useLayoutEffect, useState, useRef } from 'react';
import {
  UsersRound,
  Plus,
  Pin,
  Send,
  Settings2,
  Search,
  ChartNoAxesColumn,
  ChevronRight,
  X,
  VolumeX,
  Check,
} from 'lucide-react';
import { isSolo, Gem, RichEmoji } from './GlassEmoji';
import { request, ApiError } from './api';
import { useApp } from './store';
import { Sheet, Avatar, Switch, Empty } from './UI';
import { clock, dayLabel, stamp } from '@/lib/model';
import { groupIcons, reactions, type GroupDetail, type Group, type Post } from '@/lib/groups';

type Command = { op: string; [key: string]: unknown };
function badge(g: Group) {
  return (
    <span className="club-icon">
      <Gem glyph={g.icon} />
    </span>
  );
}
export default function Groups({ query, hidden }: { query: string; hidden?: boolean }) {
  const { groups, error, toast, now } = useApp();
  const [selected, open] = useState(''),
    [creating, create] = useState(false),
    [list, show] = useState(false);
  useEffect(() => {
    const view = (ev: Event) => {
      const id = (ev as CustomEvent<string>).detail;
      if (id) open(id);
      else show(true);
    };
    window.addEventListener('bc:open-group', view);
    return () => window.removeEventListener('bc:open-group', view);
  }, []);
  async function submit(b: Command) {
    try {
      const { gid } = await request<{ gid: string }>('groups', b);
      if (b.op === 'create' || b.op === 'accept') {
        create(false);
        open(gid);
        show(false);
      }
      if (b.op === 'leave') {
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
  const filtered = groups.filter((g) => g.title.toLowerCase().includes(query));
  const total = groups.reduce((n, g) => n + (g.role === 'invited' ? 1 : g.muted ? 0 : g.unread), 0);
  const row = (g: Group) => (
    <div key={g.id} className="club-row">
      <button onClick={() => (g.role === 'invited' ? show(true) : open(g.id))}>
        {badge(g)}
        <span>
          <strong>{g.title}</strong>
          <small>{g.role === 'invited' ? 'Group invitation' : g.last || g.count + ' members'}</small>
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
      {!hidden && !query && (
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
      {!hidden && (query ? filtered : filtered.slice(0, 3)).map(row)}
      {list && !selected && !creating && (
        <Sheet className="club-list" title="Groups" close={() => show(false)} large>
          <button className="primary" onClick={() => create(true)}>
            <Plus size={18} />
            New group
          </button>
          {groups.map(row)}
          {!groups.length && (
            <Empty icon={<UsersRound />} text="No groups yet" detail="Invite friends to start a group." />
          )}
        </Sheet>
      )}
      {creating && <Editor close={() => create(false)} submit={submit} />}
      {selected && <Thread key={selected} id={selected} close={() => open('')} submit={submit} />}
    </>
  );
}
type Props = { close: () => void; submit: (b: Command) => Promise<boolean> };
function Editor({ close, submit, detail }: { detail?: GroupDetail } & Props) {
  const [memberQuery, findMember] = useState('');
  const { friendships, user } = useApp();
  const g = detail?.group,
    owner = g?.role === 'owner',
    admin = owner || !g || g.role === 'admin';
  const [title, name] = useState(g?.title || ''),
    [description, about] = useState(g?.description || ''),
    [icon, choose] = useState<string>(g?.icon || groupIcons[0]),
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
    <Sheet className="club-editor" title={g ? 'Group info' : 'New group'} large back={close} close={close}>
      <div className="club-settings">
        {admin ? (
          <>
            <div className="club-icons rail">
              {groupIcons.map((v) => (
                <button key={v} aria-pressed={icon === v} onClick={() => choose(v)}>
                  <Gem glyph={v} />
                </button>
              ))}
            </div>
            <input
              placeholder="Group name"
              aria-label="Group name"
              value={title}
              maxLength={60}
              onChange={(e) => name(e.target.value)}
            />
            <textarea
              placeholder="Description (optional)"
              value={description}
              maxLength={240}
              onChange={(e) => about(e.target.value)}
            />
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
              Mute unread badges
              <Switch label="Mute unread badges" on={g.muted} toggle={() => run({ op: 'mute' })} />
            </div>
            <h4>Members · {g.count}</h4>
            {detail.members.map((m) => (
              <div key={m.id} className="club-member">
                <span>
                  {m.id === user.id ? 'You' : m.name}
                  <small>{m.role}</small>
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
            <h4>Invite friends{people.length ? ' · ' + people.length + ' selected' : ''}</h4>
            {candidates.length > 4 && (
              <input
                type="search"
                value={memberQuery}
                placeholder="Search friends"
                onChange={(e) => findMember(e.target.value)}
              />
            )}
            <p>Members can read earlier group messages once they join.</p>
            {candidates
              .filter((f) => f.person.name.toLowerCase().includes(memberQuery.toLowerCase().trim()))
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
                  {p.name}
                  {people.includes(p.id) ? <Check /> : <Plus />}
                </button>
              ))}
            {!candidates.length && <p>{g ? 'All available friends are already invited.' : 'No friends to add.'}</p>}
            {!g && (
              <button
                className="primary"
                disabled={busy || !people.length || !title.trim()}
                onClick={() => run({ op: 'create', title, description, icon, announcements, people }, true)}
              >
                Create group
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
  const { user, error, streaming, now } = useApp();
  const [data, put] = useState<GroupDetail>(),
    [settings, manage] = useState(false),
    [q, search] = useState(''),
    [searching, find] = useState(false);
  const [text, type] = useState(''),
    [reply, quote] = useState<Post>(),
    [edit, change] = useState<Post>(),
    [poll, options] = useState<string[]>(),
    [selected, select] = useState(''),
    [busy, wait] = useState(false);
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
      const args = new URLSearchParams({ id, q });
      if (older && data?.messages.length) args.set('before', String(data.messages[0].sent));
      const next = await request<GroupDetail>('groups?' + args);
      if (serial.current !== seq) return;
      if (older && data) {
        anchor.current = scroll.current!.scrollHeight - scroll.current!.scrollTop;
        next.messages.push(...data.messages);
      } else if (data && previousSearch.current === q && next.more && next.messages.length) {
        const first = next.messages[0].sent;
        const prefix = data.messages.filter((p) => p.sent < first);
        if (prefix.length && data.messages.some((p) => p.sent === first)) {
          next.messages.unshift(...prefix);
          next.more = data.more;
        }
      }
      previousSearch.current = q;
      put(next);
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
      !through ||
      !data?.group.unread ||
      q ||
      settings ||
      document.hidden ||
      !atBottom.current ||
      readTo.current >= through
    )
      return;
    readTo.current = through;
    void request('groups', { op: 'read', gid: id, through })
      .then(() => window.dispatchEvent(new CustomEvent('bc:group', { detail: { gid: 'read' } })))
      .catch(() => {
        readTo.current = 0;
      });
  });
  const [away, showDown] = useState(false);
  useEffect(() => {
    markGroup();
  }, [data, q, settings, away]);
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
  }, [id, q, streaming]);
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el) return;
    if (anchor.current) {
      el.scrollTop = el.scrollHeight - anchor.current;
      anchor.current = 0;
    } else if (atBottom.current) el.scrollTop = el.scrollHeight;
  }, [data, settings]);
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
  const { group: g, messages, members, pins } = data,
    admin = g.role === 'admin' || g.role === 'owner',
    canPost = admin || !g.announcements;
  const names = new Map(members.map((m) => [m.id, m.name]));
  const send = async () => {
    if (busy || !text.trim()) return;
    wait(true);
    const ok = await run(
      edit ? { op: 'edit', id: edit.id, body: text } : { op: 'send', body: text, reply: reply?.id, options: poll },
    );
    if (ok) {
      type('');
      quote(undefined);
      change(undefined);
      options(undefined);
      atBottom.current = true;
      find(false);
      search('');
    }
    wait(false);
    requestAnimationFrame(() => input.current?.focus());
  };
  return (
    <Sheet large title={g.title} close={close} className="club-thread" back={close}>
      <div className="club-top">
        <button onClick={() => manage(true)}>
          {badge(g)}
          {g.count} {g.count === 1 ? 'member' : 'members'}
        </button>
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
          <Settings2 size={21} />
        </button>
      </div>
      {searching && (
        <input autoFocus placeholder="Search group messages" value={q} onChange={(e) => search(e.target.value)} />
      )}
      {pins.length > 0 && (
        <details className="club-pins">
          <summary>
            <Pin size={13} /> {pins.length} pinned · {pins[0].body.slice(0, 35)}
          </summary>
          {pins.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                find(true);
                search(p.body.slice(0, 90));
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
          if (n.scrollTop < 65 && data.more && !atBottom.current && !paging.current) void load(true);
        }}
      >
        {readingUp && (
          <p className="helper" role="status">
            Loading…
          </p>
        )}
        {!messages.length && (
          <Empty icon={<UsersRound />} text={q ? 'No results' : 'Start the conversation'} detail={g.description} />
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
                    person={{ id: p.author, name: names.get(p.author) || 'Former member', pic: '', username: '' }}
                  />
                </span>
              )}
              <button className="club-bubble" onClick={() => select(selected === p.id ? '' : p.id)}>
                {!mine && <strong>{names.get(p.author) || 'Former member'}</strong>}
                {p.reply && <small>Reply · {quoted?.body.slice(0, 72) || 'Earlier message'}</small>}
                <span className={isSolo(p.body) ? 'solo-glyph' : ''}>
                  <RichEmoji text={p.body} />
                </span>
                <time>
                  {p.pinned ? <Pin size={12} /> : ''}
                  {p.edited ? 'Edited · ' : ''}
                  {clock(p.sent)}
                </time>
              </button>
              {p.poll?.options.map((v, i) => (
                <button
                  key={i}
                  className="club-option"
                  aria-pressed={votes[user.id] === i}
                  onClick={() => run({ op: 'vote', id: p.id, option: i })}
                >
                  {v}
                  <b>{Object.values(votes).filter((o) => o === i).length}</b>
                </button>
              ))}
              {Object.keys(p.reactions).length > 0 && (
                <small>
                  <RichEmoji text={Object.values(p.reactions).join(' ')} />
                </small>
              )}
              {selected === p.id && (
                <div className="club-actions">
                  {reactions.map((r) => (
                    <button
                      key={r}
                      aria-pressed={p.reactions[user.id] === r}
                      onClick={() => run({ op: 'react', id: p.id, reaction: r })}
                    >
                      <Gem glyph={r} />
                    </button>
                  ))}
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
                  {canPost && mine && !p.poll && (
                    <button
                      onClick={() => {
                        type(p.body);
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
      {canPost ? (
        <>
          <div className="club-compose">
            {(reply || edit) && (
              <button
                onClick={() => {
                  quote(undefined);
                  if (edit) type('');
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
                  placeholder={'Option ' + (i + 1)}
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
            <input
              ref={input}
              placeholder={poll ? 'Ask a question' : 'Group message'}
              value={text}
              maxLength={3000}
              disabled={busy}
              onChange={(e) => type(e.target.value)}
            />
            <button disabled={busy || !text.trim() || poll?.some((v) => !v.trim())} aria-label="Send to group">
              <Send size={18} />
            </button>
          </form>
        </>
      ) : (
        <p className="helper">Only admins can post.</p>
      )}
    </Sheet>
  );
}
