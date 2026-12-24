import { DirectPlacement, PlacedStickers, SharedChatStickers, visualPlacements } from './Placement';
import { composerDraft } from './composer-drafts';
import { messageStatus } from './message-status';
import { Send, X } from './symbols';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
  type MouseEvent,
} from 'react';
import { ChevronDown, Reply } from 'lucide-react';
import { clock, dayLabel, preview, themes, type Letter } from '@/lib/model';
import { useApp } from './store';
import { Sheet, Avatar } from './UI';
import { EmojiKey, RichEmoji, Stamp } from './GlassEmoji';
import { Wallpaper, effectiveLook } from './Wallpaper';
import { EmojiBoard } from './EmojiBoard';
import { useScrollback } from './History';

// Use the same gestures for a mouse, touch screen and pen. Scrolls must not
// open a reply or reaction, and a native touch context menu must not open twice.
function PreviewLetter({
  children,
  className,
  anchor,
  onReply,
  onReact,
}: {
  children: ReactNode;
  className: string;
  anchor?: string;
  onReply?: () => void;
  onReact?: () => void;
}) {
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef({ x: 0, y: 0, cancelled: true });
  const lastTap = useRef(0);
  function stop() {
    clearTimeout(hold.current);
    hold.current = undefined;
  }
  function cancel() {
    stop();
    start.current.cancelled = true;
    lastTap.current = 0;
  }
  useEffect(() => () => clearTimeout(hold.current), []);
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button,a')) return;
    stop();
    start.current = { x: e.clientX, y: e.clientY, cancelled: false };
    if (onReact)
      hold.current = setTimeout(() => {
        cancel();
        onReact();
      }, 420);
  }
  return (
    <div
      className={className}
      data-sticker-anchor={anchor}
      tabIndex={onReply || onReact ? 0 : undefined}
      onPointerDown={down}
      onPointerMove={(e) => {
        if (Math.abs(e.clientX - start.current.x) > 9 || Math.abs(e.clientY - start.current.y) > 9) cancel();
      }}
      onPointerCancel={cancel}
      onPointerLeave={(e) => {
        if (e.buttons) cancel();
      }}
      onPointerUp={(e) => {
        stop();
        if (start.current.cancelled || (e.target as Element).closest('button,a')) return;
        if (e.pointerType !== 'mouse') {
          const time = Date.now();
          if (lastTap.current && time - lastTap.current < 350) {
            lastTap.current = 0;
            onReply?.();
          } else lastTap.current = time;
        }
      }}
      onDoubleClick={(e) => {
        if (!(e.target as Element).closest('button,a') && !start.current.cancelled) onReply?.();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        cancel();
        onReact?.();
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' && onReply) {
          e.preventDefault();
          onReply();
        } else if ((e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) && onReact) {
          e.preventDefault();
          onReact();
        }
      }}
    >
      {children}
    </div>
  );
}

const quickReactions = ['❤️', '😂', '😮', '😢', '🔥', '👍'];
// Opening the preview alone leaves read state untouched. Explicit replies mark the conversation read.
export function ChatPreview({ peer, close, children }: { peer: string; close: () => void; children: ReactNode }) {
  const {
    people,
    room,
    user,
    desk,
    displayName,
    now,
    open,
    send,
    markRead,
    allowed,
    blockedIds,
    retryMessage,
    act,
    buzz,
  } = useApp();
  const r = room(peer),
    p = people[peer],
    name = displayName(peer),
    prefs = desk.prefs[peer];
  const look = effectiveLook(prefs, r.bond),
    index = r.vanish ? 7 : themes.findIndex((t) => t === look.theme);
  const scroller = useRef<HTMLDivElement>(null),
    stick = useRef(true);
  const savedDraft = composerDraft(user.id, peer, 'quick');
  const [restored] = useState(() => (r.vanish ? { text: '', reply: '' } : savedDraft.read()));
  const [away, scrollUp] = useState(false),
    [draft, write] = useState(restored.text),
    [reply, quote] = useState<Letter | undefined>(() => r.letters.find((m) => m.id === restored.reply)),
    [reaction, reactTo] = useState<Letter>(),
    [placing, place] = useState(false),
    [expanded, expand] = useState(false);
  const field = useRef<HTMLInputElement>(null),
    panelPressed = useRef(false);
  const {
    letters: items,
    earlier,
    loading,
    more,
  } = useScrollback(prefs?.cleared ? undefined : r.history, scroller, r.letters, undefined, peer);
  const stickerItems = visualPlacements(items);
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
  // A quoted message can leave the recent window while the page is closed.
  // Keep its draft reachable even when the original is no longer available.
  const composing = !!reply || !!draft;
  const activeIds = new Set(r.letters.map((m) => m.id));
  const target = reaction && r.letters.find((m) => m.id === reaction.id);
  useLayoutEffect(() => {
    if (reply) {
      field.current?.focus({ preventScroll: true });
      if (stick.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
    }
  }, [reply]);
  function beginReply(m: Letter) {
    panelPressed.current = false;
    reactTo(undefined);
    quote(m);
    savedDraft.write(draft, m.id);
  }
  function beginReaction(m: Letter) {
    panelPressed.current = false;
    if (!draft) quote(undefined);
    expand(false);
    place(false);
    reactTo(m);
    buzz(18);
  }
  function guardPanel(e: MouseEvent) {
    if (!panelPressed.current && e.detail !== 0) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
  function react(value: string) {
    if (!target || !canReply || !allowed('Messages')) return;
    act(peer, { op: 'react', id: target.id, text: value });
    reactTo(undefined);
    if (!expanded) buzz();
  }
  function publish() {
    if (!draft.trim() || !canReply || !allowed('Messages')) return;
    markRead(peer);
    stick.current = true;
    send(peer, { text: draft.trim(), reply: reply?.id });
    savedDraft.write('');
    write('');
    quote(undefined);
    scrollUp(false);
  }
  return (
    <Sheet title={name} close={close} className="peek-sheet quick-preview" guardOpeningClick>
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
              hidden = m.ephemeral || m.fx === 'Invisible Ink' || m.kind === 'once',
              interactive = !hidden && !m.sending && !m.failed && canReply && !r.vanish,
              selected = reply?.id === m.id || reaction?.id === m.id;
            return (
              <div key={m.id}>
                {(!i || dayLabel(items[i - 1].at, now) !== day) && (
                  <div className="peek-day">
                    <span>{day}</span>
                  </div>
                )}
                <PreviewLetter
                  className={'peek-letter' + (mine ? ' own' : '') + (selected ? ' targeted' : '')}
                  anchor={interactive && activeIds.has(m.id) ? m.id : undefined}
                  onReply={interactive ? () => beginReply(m) : undefined}
                  onReact={interactive && activeIds.has(m.id) ? () => beginReaction(m) : undefined}
                >
                  {m.reply && (
                    <small className="peek-quote">{preview(items.find((v) => v.id === m.reply)) || 'Reply'}</small>
                  )}
                  <RichEmoji text={preview(m)} />
                  {!hidden && <PlacedStickers items={stickerItems.get(m.id)} />}
                  <time>
                    {clock(m.at)}
                    {mine && <span className="peek-status">{messageStatus(m, r, peer)}</span>}
                  </time>
                  {mine && m.failed && (
                    <button className="peek-retry" onClick={() => retryMessage(peer, m)}>
                      Retry
                    </button>
                  )}
                  {!hidden && Object.values(m.reactions || {}).length > 0 && (
                    <span className="peek-message-reactions">
                      {Object.entries(m.reactions || {}).map(([id, value]) => (
                        <Stamp key={id} value={value} label="Reaction" />
                      ))}
                    </span>
                  )}
                </PreviewLetter>
              </div>
            );
          })}
          {!items.length && (
            <div className="peek-day">
              <span>No messages</span>
            </div>
          )}
        </div>
        <SharedChatStickers canvas={scroller} messages={items} />
        {away && !composing && !target && (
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
        {target && canReply && !placing && (
          <div
            className="peek-reactions"
            role="group"
            aria-label="React to message"
            onPointerDownCapture={() => {
              panelPressed.current = true;
            }}
            onClickCapture={guardPanel}
          >
            <div className="peek-reaction-title">
              <span>{preview(target)}</span>
              <button aria-label="Close reactions" onClick={() => reactTo(undefined)}>
                <X size={16} />
              </button>
            </div>
            <div className="peek-reaction-grid">
              {quickReactions.map((value) => (
                <button
                  key={value}
                  aria-label={'React ' + value}
                  aria-pressed={target.reactions?.[user.id] === value}
                  onClick={() => react(value)}
                >
                  <Stamp value={value} />
                </button>
              ))}
              <button aria-label="More emoji" aria-expanded={expanded} onClick={() => expand(!expanded)}>
                <EmojiKey />
              </button>
            </div>
            {expanded && (
              <Sheet
                title="React"
                className="stamp-sheet reaction-sheet"
                close={() => expand(false)}
                back={() => expand(false)}
              >
                <button
                  className="placement-entry"
                  onClick={() => {
                    expand(false);
                    place(true);
                  }}
                >
                  Place sticker
                </button>
                <EmojiBoard
                  close={() => expand(false)}
                  insert={react}
                  select={react}
                  picking
                  current={target.reactions?.[user.id]}
                />
              </Sheet>
            )}
            {target.reactions?.[user.id] && (
              <button className="peek-remove-reaction" onClick={() => react('')}>
                Remove reaction
              </button>
            )}
          </div>
        )}
        {target && canReply && placing && (
          <DirectPlacement
            message={target}
            canvas={scroller}
            peer={peer}
            close={() => {
              place(false);
              reactTo(undefined);
            }}
          />
        )}
        {composing && !target && canReply && (
          <form
            className="peek-composer"
            onPointerDownCapture={() => {
              panelPressed.current = true;
            }}
            onClickCapture={guardPanel}
            onSubmit={(e) => {
              e.preventDefault();
              publish();
            }}
          >
            <div className="quick-quote">
              <Reply size={14} />
              <span>{reply ? preview(reply) : 'Message without a quote'}</span>
              <button
                type="button"
                aria-label="Cancel reply"
                onClick={() => {
                  quote(undefined);
                  write('');
                  savedDraft.write('');
                }}
              >
                <X size={15} />
              </button>
            </div>
            <div>
              <input
                ref={field}
                aria-label="Quick reply"
                placeholder="Message"
                value={draft}
                maxLength={5000}
                onChange={(e) => {
                  write(e.target.value);
                  savedDraft.write(e.target.value, reply?.id);
                }}
              />
              <button className="plane-button" aria-label="Send quick reply" disabled={!draft.trim()}>
                <Send size={17} />
              </button>
            </div>
          </form>
        )}
      </div>
      <div className="grouped peek-actions">{children}</div>
    </Sheet>
  );
}
