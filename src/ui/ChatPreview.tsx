import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, CheckCheck, ChevronDown, Send, Reply, X, MoreHorizontal } from 'lucide-react';
import { clock, dayLabel, preview, themes, type Letter } from '@/lib/model';
import { useApp } from './store';
import { Sheet, Avatar } from './UI';
import { RichEmoji } from './GlassEmoji';
import { Wallpaper, effectiveLook } from './Wallpaper';
import { useScrollback } from './History';

// Opening the preview alone leaves read state untouched. Explicit replies mark the conversation read.
export function ChatPreview({ peer, close, children }: { peer: string; close: () => void; children: ReactNode }) {
  const { people, room, user, desk, displayName, now, open, send, markRead, allowed, blockedIds, retryMessage } =
    useApp();
  const r = room(peer),
    p = people[peer],
    name = displayName(peer),
    prefs = desk.prefs[peer];
  const look = effectiveLook(prefs, r.bond),
    index = r.vanish ? 7 : themes.findIndex((t) => t === look.theme);
  const scroller = useRef<HTMLDivElement>(null),
    stick = useRef(true);
  const [away, scrollUp] = useState(false),
    [draft, write] = useState(''),
    [reply, quote] = useState<Letter>(),
    [actions, toggle] = useState(true);
  const field = useRef<HTMLInputElement>(null);
  const {
    letters: items,
    earlier,
    loading,
    more,
  } = useScrollback(prefs?.cleared ? undefined : r.history, scroller, r.letters, undefined, peer);
  const latest = items.at(-1)?.id;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [latest]);
  const online = p.activeMs && p.activity !== 'Away' && now - p.activeMs < 32000;
  const status =
    r.typing[peer] > now
      ? 'Typing…'
      : online
        ? 'Online'
        : p.activeMs
          ? 'Last seen ' + dayLabel(p.activeMs, now).toLowerCase() + ' at ' + clock(p.activeMs)
          : '';
  const canReply = !r.vanish && !blockedIds.includes(peer) && (!p.privateAccount || p.friend);
  function publish() {
    if (!draft.trim() || !canReply || !allowed('Messages')) return;
    markRead(peer);
    stick.current = true;
    send(peer, { text: draft.trim(), reply: reply?.id });
    write('');
    quote(undefined);
    scrollUp(false);
    field.current?.focus();
  }
  return (
    <Sheet title={name} close={close} className="peek-sheet quick-preview">
      <div className={'peek-card crystal scene-' + index}>
        <Wallpaper look={{ ...look, theme: r.vanish ? themes[7] : look.theme }} />
        <div className="quick-peek-head">
          <button
            className="peek-heading"
            aria-label={'Open chat with ' + name}
            onClick={() => {
              close();
              open(peer);
            }}
          >
            <Avatar person={p} size={34} />
            <span>
              <strong>{name}</strong>
              {status && <small>{status}</small>}
            </span>
          </button>
          <button
            className="peek-menu-toggle"
            aria-label="Conversation actions"
            aria-expanded={actions}
            onClick={() => toggle(!actions)}
          >
            <MoreHorizontal size={20} />
          </button>
        </div>
        <div
          className="peek-log scroll"
          ref={scroller}
          onScroll={(e) => {
            const n = e.currentTarget;
            stick.current = n.scrollHeight - n.clientHeight - n.scrollTop < 32;
            scrollUp(!stick.current);
            if (n.scrollTop < 80 && !stick.current && more && !loading) void earlier();
          }}
        >
          {more && (
            <button
              className="peek-older"
              disabled={loading}
              onClick={() => {
                stick.current = false;
                void earlier();
              }}
            >
              {loading ? 'Loading…' : 'Scroll for earlier messages'}
            </button>
          )}
          {items.map((m, i) => {
            const mine = m.by === user.id,
              day = dayLabel(m.at, now),
              hidden = m.ephemeral || m.fx === 'Invisible Ink' || m.kind === 'once';
            return (
              <div key={m.id}>
                {(!i || dayLabel(items[i - 1].at, now) !== day) && (
                  <div className="peek-day">
                    <span>{day}</span>
                  </div>
                )}
                <div
                  className={'peek-letter' + (mine ? ' own' : '')}
                  onContextMenu={(e) => {
                    if (!hidden && canReply) {
                      e.preventDefault();
                      quote(m);
                      field.current?.focus();
                    }
                  }}
                >
                  {m.reply && (
                    <small className="peek-quote">{preview(items.find((v) => v.id === m.reply)) || 'Reply'}</small>
                  )}
                  <RichEmoji text={preview(m)} />
                  <time>
                    {clock(m.at)}
                    {mine &&
                      !m.sending &&
                      !m.failed &&
                      ((r.delivered?.[peer] || 0) >= m.at || (r.reads[peer] || 0) >= m.at ? (
                        <CheckCheck size={13} aria-label={(r.reads[peer] || 0) >= m.at ? 'Read' : 'Delivered'} />
                      ) : (
                        <Check size={12} />
                      ))}
                  </time>
                  {mine && m.failed && (
                    <button className="peek-retry" onClick={() => retryMessage(peer, m)}>
                      Retry
                    </button>
                  )}
                  {!hidden && canReply && (
                    <button
                      className="peek-reply"
                      aria-label="Reply to message"
                      onClick={() => {
                        quote(m);
                        field.current?.focus();
                      }}
                    >
                      <Reply size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {!items.length && (
            <div className="peek-day">
              <span>No messages</span>
            </div>
          )}
        </div>
        {away && (
          <button
            className="peek-jump"
            aria-label="Latest message"
            onClick={() => {
              stick.current = true;
              scroller.current?.scrollTo({
                top: scroller.current.scrollHeight,
                behavior: desk.motion ? 'smooth' : 'auto',
              });
            }}
          >
            <ChevronDown size={20} />
          </button>
        )}
        {canReply ? (
          <form
            className="peek-composer"
            onSubmit={(e) => {
              e.preventDefault();
              publish();
            }}
          >
            {reply && (
              <div className="quick-quote">
                <Reply size={14} />
                <span>{preview(reply)}</span>
                <button type="button" aria-label="Cancel reply" onClick={() => quote(undefined)}>
                  <X size={15} />
                </button>
              </div>
            )}
            <div>
              <input
                ref={field}
                aria-label="Quick reply"
                placeholder="Reply without opening…"
                value={draft}
                maxLength={5000}
                onChange={(e) => write(e.target.value)}
              />
              <button aria-label="Send quick reply" disabled={!draft.trim()}>
                <Send size={17} />
              </button>
            </div>
          </form>
        ) : (
          <div className="peek-unavailable">Open chat to reply</div>
        )}
      </div>
      {actions && <div className="grouped peek-actions">{children}</div>}
    </Sheet>
  );
}
