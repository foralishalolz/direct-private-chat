import { canUndo } from '@/lib/room';
import { messageStatus } from './message-status';
import { Camera, Heart } from './symbols';
import { PackMessage } from './Packs';
import { Picture } from './Picture';
import { ChatVideo } from './Video';
import { activeTouch } from '@/lib/connection';
import { titles, isGame, matchStatus } from '@/lib/match';
import { Gem, Stamp, RichEmoji } from './GlassEmoji';
import type { Placements } from '@/lib/stickers';
import { customStamp } from '@/lib/stickers';
import { copySticker } from './sticker-upload';
import { EmojiBoard, isLargeEmoji } from './EmojiBoard';
import { Report } from './Safety';
import { isSolo } from './GlassEmoji';
import { PlacedStickers } from './Placement';
import { Flag, BookmarkPlus } from 'lucide-react';
import { memo, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronRight, Copy, Pencil, Reply, RotateCcw, SmilePlus, Undo2 } from 'lucide-react';
import { clock, dayLabel, firstName, preview, real, screenEffects, type Letter } from '@/lib/model';
import { useApp } from './store';
import { Avatar, Row, Sheet, useEscape } from './UI';
import { Icon } from './icons';
import { InvisibleInk, cssName } from './Effects';
import { Player } from './Audio';

export function Timestamp({ at }: { at: number }) {
  const { now } = useApp();
  return (
    <div className="timestamp">
      <b>{dayLabel(at, now)}</b> {clock(at)}
    </div>
  );
}
export function EmojiText({ text, style, font }: { text: string; style?: string; font?: string }) {
  const animated = text.length < 240 && ['Ripple', 'Explode', 'Bloom'].includes(style || '');
  return (
    <span
      className={'typed-text format-' + cssName(style) + ' face-' + cssName(font) + (isSolo(text) ? ' solo-glyph' : '')}
    >
      <RichEmoji text={text} animated={animated} />
    </span>
  );
}
function ListenOnce({ url, close }: { url: string; close: () => void }) {
  const player = useRef<HTMLAudioElement>(null);
  const [playing, play] = useState(false);
  const { toast } = useApp();
  return (
    <div className="listen-single">
      <audio
        src={url}
        ref={player}
        autoPlay
        playsInline
        onPlay={() => play(true)}
        onPause={() => play(false)}
        onEnded={close}
        onError={() => toast('Recording unavailable.')}
      />
      <button
        className="primary"
        onClick={() => {
          const audio = player.current;
          if (!audio) return;
          if (!audio.paused) audio.pause();
          else void audio.play().catch(() => toast('Recording unavailable.'));
        }}
      >
        <Icon name="wave" size={21} />
        {playing ? 'Pause' : 'Play voice note'}
      </button>
    </div>
  );
}
function WatchOnce({ url, close }: { url: string; close: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [paused, pause] = useState(true),
    [failed, fail] = useState(false);
  return (
    <>
      <video
        playsInline
        autoPlay
        disablePictureInPicture
        disableRemotePlayback
        ref={ref}
        src={url}
        onPlaying={() => pause(false)}
        onPause={() => pause(true)}
        onEnded={close}
        onError={() => fail(true)}
      />
      {failed ? (
        <p role="alert">This browser couldn’t play this video.</p>
      ) : (
        <button
          className="secondary"
          onClick={() => {
            const v = ref.current;
            if (!v) return;
            if (v.paused) void v.play().catch(() => fail(true));
            else v.pause();
          }}
        >
          {paused ? 'Play video' : 'Pause video'}
        </button>
      )}
    </>
  );
}
function OpenOnce({ m, selfie }: { m: Letter; selfie: () => void }) {
  const { user, act, chatId, toast, now, allowed } = useApp();
  const [loading, wait] = useState(false),
    [value, set] = useState<{ content: string; text: string }>();
  const instant = m.onceType?.startsWith('instant'),
    movie = m.onceType === 'instantVideo',
    expired = instant && !m.opened && m.at <= now - 86400000;
  const voice = m.onceType === 'voice',
    plain = m.onceType === 'text';
  useEffect(() => {
    if (!value) return;
    const close = () => set(undefined);
    window.addEventListener('blur', close);
    document.addEventListener('visibilitychange', close);
    return () => {
      if (value.content) URL.revokeObjectURL(value.content);
      window.removeEventListener('blur', close);
      document.removeEventListener('visibilitychange', close);
    };
  }, [value]);
  async function open() {
    if (!m.url || loading || m.opened || value) return;
    if (real(chatId) && user.id === m.by) return toast('Only the recipient can open this.');
    wait(true);
    try {
      const r = await fetch(m.url, { cache: 'no-store' });
      if (!r.ok) {
        if (r.status === 410) act(chatId, { op: 'open', id: m.id });
        throw Error();
      }
      const content = await r.blob();
      let text = plain ? await content.text() : '';
      if (m.captionUrl) {
        const caption = await fetch(m.captionUrl, { cache: 'no-store' });
        if (caption.ok) text = await caption.text();
      }
      if (document.hidden) {
        act(chatId, { op: 'open', id: m.id });
        return;
      }
      set({ content: plain ? '' : URL.createObjectURL(content), text });
      act(chatId, { op: 'open', id: m.id });
    } catch {
      toast('This message is no longer available.');
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button className="once-photo" disabled={m.opened || loading || expired} onClick={() => void open()}>
        <span className="one-mark">1</span>{' '}
        {expired
          ? 'Expired Instant'
          : m.opened
            ? instant
              ? 'Opened Instant'
              : 'Opened'
            : loading
              ? 'Opening…'
              : instant
                ? 'Instant'
                : voice
                  ? 'Voice note'
                  : plain
                    ? 'Message'
                    : 'Photo'}
      </button>
      {value && (
        <Sheet
          large
          title={instant ? 'Instant' : voice ? 'Listen once' : 'View once'}
          close={() => set(undefined)}
          className="single-view"
        >
          <div className="single-content" onContextMenu={(e) => e.preventDefault()}>
            {movie ? (
              <WatchOnce url={value.content} close={() => set(undefined)} />
            ) : voice ? (
              <ListenOnce url={value.content} close={() => set(undefined)} />
            ) : !plain ? (
              <img alt="View once" draggable={false} src={value.content} />
            ) : null}
            {value.text && <EmojiText text={value.text} style={m.style} font={m.font} />}
            {instant && user.id !== m.by && (
              <button
                className="primary instant-reply"
                onClick={() => {
                  if (!allowed('Messages')) return;
                  set(undefined);
                  selfie();
                }}
              >
                <Camera size={19} /> Reply with selfie
              </button>
            )}
            <small>This disappears when you leave.</small>
          </div>
        </Sheet>
      )}
    </>
  );
}
function Content({ m, space, selfie }: { m: Letter; space: (page?: string) => void; selfie: () => void }) {
  const { chatId, room, act, user, posts, people, showPost, showPhoto, toast, showGames, now, send, buzz } = useApp();
  const bond = room(chatId).bond;
  if (m.kind === 'pack' && m.bundle) return <PackMessage m={m} />;
  if (m.kind === 'sticker' && m.sticker)
    return (
      <span className={'message-art ' + (m.mini ? 'mini' : '')}>
        <Stamp value={m.sticker} label={m.mini ? 'Custom emoji' : 'Sticker'} />
      </span>
    );
  if (m.kind === 'photo')
    return (
      <button
        className="chat-image"
        aria-label="View photo"
        onClick={(e) =>
          showPhoto({
            url: m.url!,
            temporary: m.ephemeral,
            preview: e.currentTarget.querySelector('img')?.src,
          })
        }
      >
        <Picture src={m.url!} cache={!m.ephemeral} />
      </button>
    );
  if (m.kind === 'video') return <ChatVideo src={m.url!} cache={!m.ephemeral} />;
  if (m.kind === 'audio') return <Player cache={!m.ephemeral} src={m.url!} seconds={m.duration || 0} />;
  if (m.kind === 'once') return <OpenOnce m={m} selfie={selfie} />;
  if (m.kind === 'poll') return <RichEmoji text={m.text} />;
  if (m.kind === 'post') {
    const post = posts.find((p) => p.id === m.url),
      p = post && people[post.by];
    return post ? (
      <button className="shared-post" onClick={() => showPost(post.id)}>
        <strong>
          {p && <Avatar person={p} size={23} />} {p?.name || 'Moments'}
          <Icon name="Moments" size={17} />
        </strong>
        <img src={post.pic} alt="" />
        <span>
          <RichEmoji text={post.text || post.place} />
        </span>
      </button>
    ) : (
      <i>Moment unavailable</i>
    );
  }
  if (m.kind === 'match' && isGame(m.url)) {
    const game = m.url,
      match = room(chatId).matches?.[game];
    return (
      <button className="arcade-invite" onClick={() => showGames({ peer: chatId, game })}>
        <img src={'/media/' + game + '.webp'} alt="" />
        <span>
          <b>{titles[game]}</b>
          <Icon name="right" size={14} />
        </span>
        <small>
          {match && match.id === m.id
            ? match.status === 'waiting' && m.by !== user.id
              ? 'Tap to accept'
              : matchStatus(match, user.id, firstName(people[chatId]))
            : 'Play again'}
        </small>
      </button>
    );
  }
  if (m.kind === 'affection') {
    const t = activeTouch(bond, now),
      available = t?.id === m.id;
    return available ? (
      <button className="invite-love" onClick={() => space('Make Love')}>
        <span>
          <Gem glyph="💞" />
        </span>
        <b>A moment together</b>
        <small>
          {t.status === 'together'
            ? 'Live now'
            : m.by === user.id
              ? 'Waiting for ' + firstName(people[chatId])
              : 'One minute of shared heartbeats'}
        </small>
        <i>
          {t.status === 'together' ? 'Open' : m.by === user.id ? 'View invitation' : 'View & respond'}
          <ChevronRight size={14} />
        </i>
      </button>
    ) : (
      <span>Moment ended</span>
    );
  }
  if (m.kind === 'pulse' && bond.active) {
    const recent = room(chatId).letters.slice(-1)[0]?.id === m.id;
    return (
      <button
        className="invite-love"
        onClick={() => {
          if (m.by === user.id || !recent) {
            space('Live Heartbeat');
            return;
          }
          act(chatId, { op: 'miss' });
          send(
            chatId,
            {
              kind: 'pulse',
              fx: 'Love',
              text: `Miss you too · ${bond.miss + 1}`,
            },
            false,
          );
          buzz(60);
        }}
      >
        <span>
          <Gem glyph="💓" />
        </span>
        <b>
          <RichEmoji text={m.text} />
        </b>
        <i>
          {m.by !== user.id && recent ? 'Miss you too' : 'Live Heartbeat'}
          <ChevronRight size={14} />
        </i>
      </button>
    );
  }
  if (m.kind === 'request') {
    if (m.declined) return <i>Request declined</i>;
    const incoming = m.by !== user.id;
    return (
      <div className="request-card">
        <Heart size={31} fill="currentColor" />
        <b>Couple request</b>
        <small>
          {incoming
            ? firstName(people[chatId]) + ' wants to share a Love Space with you.'
            : 'Waiting for ' + firstName(people[chatId])}
        </small>
        {incoming ? (
          <div>
            <button onClick={() => act(chatId, { op: 'decline', id: m.id })}>Decline</button>
            <button onClick={() => act(chatId, { op: 'couple', on: true })}>Accept</button>
          </div>
        ) : (
          <button className="cancel-match" onClick={() => act(chatId, { op: 'undo', id: m.id })}>
            Cancel Request
          </button>
        )}
      </div>
    );
  }
  if (m.kind === 'game' || m.kind === 'invite' || m.kind === 'pulse')
    return bond.active ? (
      <button
        className="bond-message"
        onClick={() => space(m.kind === 'invite' ? 'Watch Together' : m.kind === 'game' ? m.url : undefined)}
      >
        <span>
          <Gem glyph={m.kind === 'invite' ? '🎬' : m.kind === 'game' ? '🎲' : '💓'} />
        </span>
        {m.text}
        <ChevronRight size={18} />
      </button>
    ) : (
      <span>Activity ended</span>
    );
  if (/^https:\/\/((www\.)?instagram\.com\/reel\/)[A-Za-z0-9_-]+\/?(?:\?\S*)?$/.test(m.text))
    return (
      <a href={m.text} rel="noreferrer" target="_blank" className="bond-message">
        <Icon name="Moments" />
        Instagram Reel <ChevronRight size={17} />
      </a>
    );
  return (
    <>
      <EmojiText text={m.text} style={m.style} font={m.font} />
      {m.fx === 'Invisible Ink' && <InvisibleInk />}
    </>
  );
}
export const Bubble = memo(
  function Bubble({
    quoted,
    m,
    stickerItems,
    stickerAnchor,
    tail,
    start,
    receipt,
    actions,
    reply,
    selfie,
    replay,
    space,
    removed,
  }: {
    m: Letter;
    stickerItems?: Placements;
    stickerAnchor?: string;
    quoted?: Letter;
    tail: boolean;
    start: boolean;
    receipt: boolean;
    actions: () => void;
    reply: () => void;
    selfie: () => void;
    replay: () => void;
    space: (page?: string) => void;
    removed: boolean;
  }) {
    const { room, chatId, people, user, buzz, retryMessage, now } = useApp();
    const r = room(chatId),
      mine = m.by === user.id,
      group = !!people[chatId]?.members,
      author = people[m.by];
    const [x, shift] = useState(0),
      init = useRef({ x: 0, y: 0 }),
      timer = useRef<ReturnType<typeof setTimeout> | null>(null),
      cancel = useRef(false),
      lastTap = useRef(0);
    const isEmoji = m.kind === 'sticker' || (!m.kind && m.fx !== 'Invisible Ink' && isLargeEmoji(m.text));
    const photo = m.kind === 'photo' || m.kind === 'video',
      reactions = Object.values(m.reactions || {}),
      read = r.reads[chatId],
      parent = m.reply ? quoted || r.letters.find((a) => a.id === m.reply) : undefined;
    function stop() {
      if (timer.current) clearTimeout(timer.current);
    }
    function down(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0) return;
      stop();
      init.current = { x: e.clientX, y: e.clientY };
      cancel.current = false;
      timer.current = setTimeout(() => {
        buzz(18);
        cancel.current = true;
        actions();
      }, 380);
    }
    function move(e: PointerEvent<HTMLDivElement>) {
      if (!e.isPrimary || !e.buttons || cancel.current) return;
      const dx = e.clientX - init.current.x,
        dy = e.clientY - init.current.y;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 7) stop();
      if (Math.abs(dx) > 8 && Math.abs(dy) < Math.abs(dx) * 0.8) {
        e.currentTarget.setPointerCapture(e.pointerId);
        shift(Math.max(-84, Math.min(78, dx * 0.73)));
      }
    }
    function up(e: PointerEvent) {
      stop();
      if (x > 39) {
        reply();
        buzz();
        cancel.current = true;
      }
      if (x < -8) cancel.current = true;
      shift(0);
      if (e.pointerType !== 'mouse' && !cancel.current && !(e.target as Element).closest('button,a')) {
        if (Date.now() - lastTap.current < 320) reply();
        lastTap.current = Date.now();
      }
    }
    useEffect(() => () => stop(), []);
    return (
      <div
        className={
          'letter ' +
          (mine ? 'sent' : 'received') +
          (start ? ' start' : '') +
          (group && !mine ? ' group-letter' : '') +
          (removed ? ' puff' : '') +
          (reactions.length ? ' reacted' : '')
        }
        id={'letter-' + m.id}
      >
        {group && !mine && author && start && <small className="byline">{author.name}</small>}
        <div
          className="letter-line"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => {
            stop();
            shift(0);
          }}
          onPointerLeave={stop}
          onDoubleClick={reply}
          onClickCapture={(e) => {
            if (cancel.current) {
              e.stopPropagation();
              e.preventDefault();
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            stop();
            if (!cancel.current || e.nativeEvent.button === 2) actions();
            cancel.current = true;
          }}
          style={{
            transform: x ? `translateX(${x}px)` : undefined,
            transition: x ? 'none' : undefined,
          }}
        >
          {x < 0 && (
            <time aria-hidden="true" className="swipe-time" style={{ opacity: Math.min(1, -x / 62) }}>
              {clock(m.at)}
            </time>
          )}
          {x > 0 && (
            <i className="swipe-reply" style={{ opacity: x / 45 }}>
              <Reply size={19} />
            </i>
          )}
          {group && !mine && tail && author && <Avatar person={author} size={28} />}
          <div
            onClick={(e) => {
              if (cancel.current || m.fx === 'Invisible Ink' || (e.target as Element).closest('button')) return;
              const node =
                (e.target as Element).closest<HTMLElement>('.message-art') ||
                (e.target as Element).closest<HTMLElement>('.liquid-gem');
              if (node) {
                const video = node.querySelector('video');
                if (video && (node.closest('.reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches)) {
                  video.loop = false;
                  if (video.paused) void video.play().catch(() => {});
                  else video.pause();
                }
              }
            }}
            data-sticker-anchor={stickerAnchor}
            title={new Date(m.at).toLocaleString()}
            className={`msg-bubble ${mine ? 'mine' : 'from'} ${tail ? 'tail' : ''} ${isEmoji ? 'big-emoji' : ''} ${photo ? 'photo-bubble' : ''} ${m.kind || ''} ${cssName(m.fx)}`}
          >
            {parent && (
              <button
                className="quote"
                onClick={() => {
                  const el = document.getElementById('letter-' + parent.id);
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  el?.animate([{ opacity: 0.35 }, { opacity: 1 }], 600);
                }}
              >
                <b>{parent.by === user.id ? 'You' : people[parent.by]?.name}</b>
                <RichEmoji text={preview(parent)} />
              </button>
            )}
            <Content m={m} space={space} selfie={selfie} />
            <PlacedStickers items={stickerItems} />
            {['photo', 'audio', 'video'].includes(m.kind || '') && m.fx === 'Invisible Ink' && <InvisibleInk />}
            <time className="sr-only" dateTime={new Date(m.at).toISOString()} suppressHydrationWarning>
              {clock(m.at)}
            </time>
            {!!reactions.length && (
              <button
                className="reactions"
                aria-label={'Reactions ' + reactions.join(' ')}
                onClick={actions}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                {reactions.slice(-3).map((v, i) => (
                  <span key={i + v} className={v === 'HAHA' ? 'haha' : ''}>
                    <Stamp value={v} />
                  </span>
                ))}
              </button>
            )}
          </div>
        </div>
        {m.failed && (
          <button className="retry-letter" onClick={() => retryMessage(chatId, m)}>
            Not sent · Retry
          </button>
        )}
        {!m.failed && (m.edited || receipt) && (
          <small className="receipt" suppressHydrationWarning>
            {m.edited && (receipt ? 'Edited · ' : 'Edited')}
            {receipt &&
              (m.sending ? (
                now - m.at > 3000 ? (
                  <button
                    className="retry-letter"
                    onClick={() => window.dispatchEvent(new CustomEvent('bc:retry-outbox', { detail: chatId }))}
                  >
                    Queued · Retry now
                  </button>
                ) : (
                  <b>Sending…</b>
                )
              ) : read >= m.at ? (
                <>
                  <b>Read</b> {clock(r.readTimes?.[chatId] || read)}
                </>
              ) : (
                <b>{messageStatus(m, r, chatId)}</b>
              ))}
          </small>
        )}
        {m.fx && screenEffects.includes(m.fx) && (
          <button className="replay" onClick={replay}>
            <RotateCcw size={12} strokeWidth={2.6} /> Replay
          </button>
        )}
      </div>
    );
    // Only draft state changes while typing. Actions for this message use stable setters.
  },
  (a, b) =>
    a.m === b.m &&
    a.stickerItems === b.stickerItems &&
    a.stickerAnchor === b.stickerAnchor &&
    a.quoted === b.quoted &&
    a.tail === b.tail &&
    a.start === b.start &&
    a.receipt === b.receipt &&
    a.removed === b.removed,
);

export function Tapbacks({
  m,
  close,
  reply,
  edit,
  undo,
}: {
  m: Letter;
  close: () => void;
  reply: () => void;
  edit: () => void;
  undo: () => void;
}) {
  const { user, act, chatId, toast, buzz, now } = useApp();
  const mine = m.by === user.id;
  const [saving, wait] = useState(false);
  const pressedHere = useRef(false);
  const [more, setMore] = useState(false),
    [report, reporting] = useState(false);
  useEscape(close);
  function react(text: string) {
    if (m.failed || m.sending) return toast('Wait for the message to send first.');
    act(chatId, { op: 'react', id: m.id, text });
    close();
    if (!more) buzz();
  }
  async function copy() {
    try {
      if (!navigator.clipboard) throw Error();
      await navigator.clipboard.writeText(m.text);
      toast('Copied');
    } catch {
      const input = document.createElement('textarea');
      document.body.append(input);
      input.value = m.text;
      input.select();
      toast(document.execCommand('copy') ? 'Copied' : 'Unable to copy');
      input.remove();
    }
    close();
  }
  if (more)
    return (
      <Sheet title="React" close={close} back={() => setMore(false)} className="stamp-sheet reaction-sheet">
        <EmojiBoard
          close={close}
          picking
          insert={react}
          select={react}
          current={m.reactions?.[user.id]}
          placementSource={!m.failed && !m.sending ? m.id : undefined}
          placementContext={'chat:' + chatId}
        />
      </Sheet>
    );
  if (report) return <Report id={chatId} kind="Message" item={m.id} close={close} />;
  return (
    <div
      data-layer
      className={'tap-layer full ' + (mine ? 'sent' : 'received')}
      onPointerDownCapture={() => {
        pressedHere.current = true;
      }}
      onContextMenu={(e) => e.preventDefault()}
      onClickCapture={(e) => {
        // Touch browsers may deliver the release of the original long press
        // to the newly mounted overlay, even over Undo Send.
        if (!pressedHere.current && e.detail !== 0) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className="tap-bar glass pop"
        role="group"
        aria-label="Quick reactions"
        data-placement-source={!m.failed && !m.sending ? m.id : undefined}
        data-placement-context={'chat:' + chatId}
      >
        {['❤️', '😂', '😮', '😢', '🔥', '👍'].map((v) => (
          <button
            key={v}
            data-placement-token={v}
            aria-label={v}
            aria-pressed={m.reactions?.[user.id] === v}
            onClick={() => react(v)}
          >
            <Stamp value={v} />
          </button>
        ))}
        <button aria-label="More emoji" onClick={() => setMore(true)}>
          <SmilePlus size={23} />
        </button>
      </div>
      <div className={`msg-bubble ${mine ? 'mine' : 'from'} tail lifted`}>
        {m.kind === 'photo' ? (
          <Picture src={m.url!} cache={!m.ephemeral} />
        ) : m.sticker ? (
          <span className="stamp-lift">
            <Stamp value={m.sticker} />
          </span>
        ) : (
          <RichEmoji text={preview(m)} />
        )}
        {m.fx === 'Invisible Ink' && <InvisibleInk />}
      </div>
      <div className="tap-menu glass pop">
        <time className="tap-time" dateTime={new Date(m.at).toISOString()}>
          {new Date(m.at).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })}
        </time>
        <Row onClick={reply} end={<Reply size={19} />}>
          Reply
        </Row>
        <Row onClick={() => setMore(true)} end={<SmilePlus size={19} />}>
          React
        </Row>
        {m.reactions?.[user.id] && (
          <Row
            onClick={() => react('')}
            end={
              <span className="remove-gem" aria-hidden="true">
                <Stamp value={m.reactions[user.id]} />
              </span>
            }
          >
            Remove reaction
          </Row>
        )}
        {m.sticker && customStamp.test(m.sticker) && !m.ephemeral && !mine && (
          <Row
            onClick={() => {
              if (saving) return;
              wait(true);
              void copySticker(m.sticker!)
                .then(() => {
                  toast(m.mini ? 'Saved to Emoji' : 'Saved to Stickers');
                  close();
                })
                .catch(() => toast('Could not save this sticker.'))
                .finally(() => wait(false));
            }}
            end={<BookmarkPlus size={19} />}
          >
            {saving ? 'Saving…' : m.mini ? 'Save emoji' : 'Save sticker'}
          </Row>
        )}
        {!m.kind && (
          <>
            <Row onClick={copy} end={<Copy size={18} />}>
              Copy
            </Row>
            {mine && (
              <Row onClick={edit} end={<Pencil size={18} />}>
                Edit
              </Row>
            )}
          </>
        )}
        {!mine && real(chatId) && (
          <Row danger onClick={() => reporting(true)} end={<Flag size={18} />}>
            Report
          </Row>
        )}
        {mine && canUndo(m, now) && (
          <Row danger onClick={undo} end={<Undo2 size={19} />}>
            Undo Send
          </Row>
        )}
      </div>
    </div>
  );
}
