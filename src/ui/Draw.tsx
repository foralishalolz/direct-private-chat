import { Heart, Smile } from './symbols';
import { track } from './range';
import { Bin } from '@/ui/icons';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowUpRight,
  PaintBucket,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Layers,
  Brush,
  Check,
  Circle,
  CircleDashed,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal,
  Highlighter,
  Minus,
  Pencil,
  PenLine,
  Rainbow,
  Redo2,
  Star,
  Sparkles,
  Square,
  Sun,
  Undo2,
} from 'lucide-react';
import { brushNames, firstName, real, uid, type Stroke } from '@/lib/model';
import { useApp } from './store';
import { isSticker } from '@/lib/stickers';
import { isExpression } from '@/lib/expressions';
const placedArt = (value: string) => isSticker(value) || isExpression(value);
import { EmojiBoard } from './EmojiBoard';
import { Stamp } from './GlassEmoji';
import { SmilePlus } from 'lucide-react';
import { Avatar, Sheet, useEscape } from './UI';
import { brushSender, watchInk, type BrushFrame } from './stream';
import { paint } from './ink';
import './draw.css';

import { Droplets, Wind, PenTool, SprayCan, Paintbrush, Gem, Flame, Ellipsis, Sparkle, Equal } from 'lucide-react';
const icons = [
  PenLine,
  Sun,
  Highlighter,
  Rainbow,
  Sparkles,
  CircleDashed,
  Brush,
  Pencil,
  Minus,
  ArrowUpRight,
  Heart,
  Star,
  Circle,
  Square,
  Smile,
  Eraser,
  Droplets,
  Wind,
  PenTool,
  SprayCan,
  Paintbrush,
  Gem,
  Flame,
  Ellipsis,
  Sparkle,
  Equal,
] as const satisfies readonly (typeof PenLine)[] & {
  length: typeof brushNames.length;
};
const colors = ['#19191d', '#ffffff', '#ff3360', '#ff8f00', '#ffe31c', '#23cb62', '#00c4e8', '#007aff', '#ad4dfc'];
const stamps = ['❤️', '✨', '💋', '🥹', '😂', '🫶', '🔥', '🌸', '🦋', '🍒'];
type Props = {
  id: string;
  active: boolean;
  close: () => void;
  join: () => void;
};
function Keys({ close }: { close: () => void }) {
  useEscape(close);
  return <span data-layer />;
}
export function Drawing({ id, active, close, join }: Props) {
  const { user, act, room, streaming, people, buzz } = useApp(),
    strokes = room(id).drawing;
  const canvas = useRef<HTMLCanvasElement>(null),
    base = useRef<HTMLCanvasElement | null>(null),
    cursor = useRef<HTMLSpanElement>(null);
  const current = useRef<Stroke | null>(null),
    peer = useRef<Stroke | null>(null),
    pending = useRef(0),
    started = useRef(false);
  const send = useRef<ReturnType<typeof brushSender> | null>(null),
    peerTTL = useRef<ReturnType<typeof setTimeout> | null>(null),
    frameTTL = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [tool, pick] = useState<string>('Pen'),
    [color, tint] = useState(colors[2]),
    [size, resize] = useState(5),
    [mirror, reflect] = useState(false),
    [stamp, choose] = useState('❤️');
  const [remote, together] = useState(false),
    [offline, lost] = useState(false),
    [hidden, hide] = useState(false),
    [redo, redraw] = useState<Stroke[]>([]);
  const [opacity, fade] = useState(1),
    [filled, fill] = useState(false),
    [paper, surface] = useState(false),
    [compact, fold] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 600px)').matches),
    [settings, adjust] = useState(false);
  const painted = useRef<string[]>([]);
  const [picker, openPicker] = useState(false);
  function selectStamp(value: string) {
    choose(value);
    openPicker(false);
  }
  const [erase, confirm] = useState(false);
  const mine = strokes.findLast((s) => !s.by || s.by === user.id);
  const network = real(id),
    p = people[id];
  function render() {
    pending.current = 0;
    const el = canvas.current,
      c = el?.getContext('2d');
    if (!el || !c || !base.current) return;
    const w = el.clientWidth,
      h = el.clientHeight;
    c.clearRect(0, 0, w, h);
    c.drawImage(base.current, 0, 0, w, h);
    if (peer.current) paint(c, peer.current, w, h);
    if (current.current) paint(c, current.current, w, h);
    if (cursor.current) {
      const s = peer.current,
        xy = s?.points.at(-1);
      if (!xy || !s) {
        cursor.current.style.opacity = '0';
        return;
      }
      const [x, y] = xy;
      cursor.current.style.opacity = '1';
      cursor.current.style.left = x * 100 + '%';
      cursor.current.style.top = y * 100 + '%';
      cursor.current.style.setProperty('--pen', s.color);
      cursor.current.classList.toggle('flip-cursor', x > 0.68);
    }
  }
  function schedule() {
    if (!pending.current) pending.current = requestAnimationFrame(render);
  }
  const rebuild = useEffectEvent((force = false) => {
    const el = canvas.current;
    if (!el) return;
    const w = el.clientWidth,
      h = el.clientHeight,
      dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!w || !h) return;
    if (!active && !remote && !strokes.length && !current.current && !peer.current) {
      if (base.current) {
        el.width = 1;
        el.height = 1;
        if (cursor.current) cursor.current.style.opacity = '0';
        base.current = null;
        painted.current = [];
      }
      return;
    }
    const buf = (base.current ??= document.createElement('canvas'));
    for (const node of [el, buf]) {
      if (node.width !== Math.round(w * dpr) || node.height !== Math.round(h * dpr)) {
        force = true;
        node.width = Math.round(w * dpr);
        node.height = Math.round(h * dpr);
      }
      node.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const ctx = buf.getContext('2d')!;
    // On append, paint only the new strokes. Resizes, erasure, undo and new art rebuild the buffer.
    const ids = strokes.map((s) => s.id);
    const append = !force && painted.current.every((id, i) => ids[i] === id);
    if (!append) ctx.clearRect(0, 0, w, h);
    if (peer.current && ids.includes(peer.current.id)) peer.current = null;
    for (let i = append ? painted.current.length : 0; i < strokes.length; i++) paint(ctx, strokes[i], w, h);
    painted.current = ids;
    schedule();
  });
  useLayoutEffect(() => {
    const element = canvas.current!;
    const ob = new ResizeObserver(() => rebuild());
    const loaded = () => rebuild(true);
    window.addEventListener('ink-art', loaded);
    ob.observe(element);
    return () => {
      window.removeEventListener('ink-art', loaded);
      ob.disconnect();
      cancelAnimationFrame(pending.current);
      pending.current = 0;
    };
  }, []);
  useLayoutEffect(() => {
    rebuild();
  }, [strokes, active, remote]);
  const incoming = useEffectEvent((packet: BrushFrame) => {
    together(packet.active);
    if (peerTTL.current) clearTimeout(peerTTL.current);
    if (packet.active)
      peerTTL.current = setTimeout(() => {
        together(false);
        peer.current = null;
        schedule();
      }, 6500);
    if (packet.stroke && !strokes.some((s) => s.id === packet.stroke!.id)) {
      peer.current = packet.stroke;
      if (frameTTL.current) clearTimeout(frameTTL.current);
      frameTTL.current = setTimeout(() => {
        peer.current = null;
        schedule();
      }, 2200);
      schedule();
    }
    if (!packet.active && peer.current) {
      peer.current = null;
      schedule();
    }
  });
  useEffect(() => {
    if (!network) return;
    const off = watchInk(id, (e) => incoming(e));
    return () => {
      off();
      if (peerTTL.current) clearTimeout(peerTTL.current);
      if (frameTTL.current) clearTimeout(frameTTL.current);
    };
  }, [id, network]);
  useEffect(() => {
    if (!active || !network) return;
    let alive = true;
    const write = brushSender(id, () => {
      if (alive) lost(true);
    });
    send.current = write;
    const kickoff = setTimeout(() => {
      started.current = true;
      write(true);
    }, 20);
    const heartbeat = setInterval(() => {
      if (!current.current) write(true);
    }, 2800);
    return () => {
      alive = false;
      clearTimeout(kickoff);
      clearInterval(heartbeat);
      if (started.current) write(false);
      started.current = false;
      send.current = null;
    };
  }, [active, id, network]);
  function pos(e: { clientX: number; clientY: number }) {
    const r = canvas.current!.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, +((e.clientX - r.left) / r.width).toFixed(4))),
      Math.min(1, Math.max(0, +((e.clientY - r.top) / r.height).toFixed(4))),
    ];
  }
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (!active || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    redraw([]);
    confirm(false);
    current.current = {
      by: user.id,
      id: uid(),
      tool,
      color,
      size,
      mirror,
      opacity,
      filled: tool === 'Heart' || tool === 'Star' || tool === 'Sparkle' ? !filled : filled,
      stamp: tool === 'Emoji' ? stamp : undefined,
      points: [pos(e)],
    };
    if (!placedArt(current.current.stamp || '')) send.current?.(true, current.current);
    schedule();
  }
  function move(e: { isPrimary: boolean; clientX: number; clientY: number }) {
    const s = current.current;
    if (!s || !e.isPrimary) return;
    if (placedArt(s.stamp || '')) {
      s.points = [pos(e)];
      return;
    }
    if (s.points.length >= 790) s.points = s.points.filter((_, i) => i % 2 === 0);
    const v = pos(e),
      last = s.points.at(-1)!;
    if (v[0] === last[0] && v[1] === last[1]) return;
    if (['Circle', 'Box', 'Line', 'Arrow', 'Heart', 'Star', 'Sparkle'].includes(s.tool)) s.points[1] = v;
    else s.points.push(v);
    schedule();
    send.current?.(true, s);
  }
  function finish(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || !current.current) return;
    if (e.type !== 'pointercancel') move(e);
    const s = current.current;
    if (!placedArt(s.stamp || '')) send.current?.(true, s);
    act(id, { op: 'stroke', stroke: s });
    current.current = null;
  }
  function undo() {
    if (!mine) return;
    redraw([...redo, mine]);
    act(id, { op: 'removeStroke', id: mine.id });
    buzz();
  }
  const preview = active || !hidden;
  const fillable = ['Pen', 'Circle', 'Box', 'Heart', 'Star', 'Sparkle'].includes(tool);
  const solid = tool === 'Heart' || tool === 'Star' || tool === 'Sparkle' ? !filled : filled;
  return (
    <div
      className={
        'draw ink-layer full ' +
        (active ? 'drawing' + (paper ? ' ink-paper' : '') : '') +
        (hidden && !active ? ' ink-hidden' : '')
      }
    >
      <canvas
        ref={canvas}
        aria-label="Drawing on conversation"
        className="full"
        onPointerDown={start}
        onPointerMove={(e) => {
          const batch = e.nativeEvent.getCoalescedEvents?.();
          if (batch?.length) for (const event of batch) move(event);
          else move(e);
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
      />
      {picker && active && (
        <Sheet title="Drawing stamps" className="stamp-sheet" close={() => openPicker(false)}>
          <EmojiBoard close={() => openPicker(false)} picking insert={selectStamp} select={selectStamp} />
        </Sheet>
      )}
      {preview &&
        strokes.map((s) => {
          if (s.tool !== 'Emoji' || !s.stamp || !placedArt(s.stamp)) return null;
          const [x, y] = s.points.at(-1)!;
          return (s.mirror ? [x, 1 - x] : [x]).map((left, i) => (
            <span
              key={s.id + i}
              className="ink-piece"
              style={{
                left: left * 100 + '%',
                top: y * 100 + '%',
                fontSize: `clamp(42px,${s.size * 1.6}cqw,124px)`,
                opacity: s.opacity,
              }}
            >
              <Stamp value={s.stamp!} />
            </span>
          ));
        })}
      <span className="pen-location" ref={cursor}>
        <b>{firstName(p)}</b>
      </span>
      {!active && remote && (
        <button
          className="join-artist glass"
          onClick={() => {
            hide(false);
            join();
          }}
        >
          <Avatar person={p} size={22} />
          {firstName(p)} is drawing <strong>Join</strong>
        </button>
      )}
      {!active && (strokes.length > 0 || remote) && (
        <button
          className="hide-ink glass"
          aria-label={preview ? 'Hide drawing' : 'Show drawing'}
          onClick={() => hide(!hidden)}
        >
          {preview ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      )}
      {active && (
        <>
          <div className="ink-bar glass">
            <button title="Undo" disabled={!mine} onClick={undo}>
              <Undo2 size={21} />
            </button>
            <button
              title="Redo"
              disabled={!redo.length}
              onClick={() => {
                const s = redo.at(-1)!;
                redraw(redo.slice(0, -1));
                act(id, { op: 'stroke', stroke: s });
                buzz();
              }}
            >
              <Redo2 size={21} />
            </button>
            <span aria-live="polite">
              <b>Live Draw</b>
              <small>
                {network ? (
                  <>
                    <i className={streaming && !offline ? 'online' : ''} />
                    {!streaming || offline ? 'Syncing' : remote ? 'Together' : 'Connected'}
                  </>
                ) : (
                  tool
                )}
              </small>
            </span>
            <button
              className="danger"
              onClick={() => confirm(!erase)}
              disabled={!strokes.length}
              aria-label="Clear drawing"
            >
              <Bin size={20} />
            </button>
            <button
              className="done-ink"
              onClick={() => {
                hide(false);
                close();
              }}
            >
              Done
            </button>
          </div>
          {erase && (
            <div className="clear-ink glass pop">
              <button onClick={() => confirm(false)}>Cancel</button>
              <button
                className="danger"
                onClick={() => {
                  confirm(false);
                  act(id, { op: 'clearInk' });
                  redraw([]);
                  peer.current = null;
                  buzz();
                }}
              >
                Clear for Both
              </button>
            </div>
          )}
          <div className={'ink-tools glass' + (compact ? ' folded' : '')}>
            <div className="ink-strip">
              <button
                aria-pressed={paper}
                onClick={() => surface(!paper)}
                title="Hide or show the chat behind your drawing"
              >
                <Layers size={16} />
                {paper ? 'Chat' : 'Paper'}
              </button>
              {fillable && (
                <button aria-pressed={solid} aria-label="Fill shape" onClick={() => fill(!filled)}>
                  <PaintBucket size={16} />
                  Fill
                </button>
              )}
              <button
                aria-label="Brush opacity"
                aria-pressed={settings}
                onClick={() => {
                  fold(false);
                  adjust(!settings);
                }}
              >
                <SlidersHorizontal size={16} />
                {Math.round(opacity * 100)}%
              </button>
              <button aria-label={compact ? 'Show tools' : 'Hide tools'} onClick={() => fold(!compact)}>
                {compact ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>
            </div>
            {settings && !compact && (
              <label className="ink-opacity">
                Opacity
                <input
                  type="range"
                  style={track(Math.round(opacity * 100), 10, 100)}
                  aria-label="Opacity"
                  min={10}
                  max={100}
                  value={Math.round(opacity * 100)}
                  onChange={(e) => fade(+e.target.value / 100)}
                />
              </label>
            )}
            <div className="tool-meta">
              <strong>{tool === 'Emoji' ? (placedArt(stamp) ? 'Tap to stamp' : 'Emoji trail') : tool}</strong>
              <input
                type="range"
                style={track(size, 1, 32)}
                aria-label="Brush width"
                min={1}
                max={32}
                value={size}
                onChange={(e) => resize(+e.target.value)}
              />
              <span style={{ width: Math.max(4, size) + 2, background: color }} />
              <button title="Mirror mode" aria-pressed={mirror} onClick={() => reflect(!mirror)}>
                <FlipHorizontal size={17} />
                Mirror
              </button>
            </div>
            <div className="ink-brushes rail">
              {icons.map((I, i) => (
                <button
                  key={brushNames[i]}
                  title={brushNames[i]}
                  aria-label={brushNames[i]}
                  aria-pressed={brushNames[i] === tool}
                  onClick={(e) => {
                    pick(brushNames[i]);
                    fill(false);
                    e.currentTarget.scrollIntoView({
                      block: 'nearest',
                      inline: 'nearest',
                      behavior: 'smooth',
                    });
                    buzz(6);
                  }}
                >
                  <I size={21} strokeWidth={2.25} />
                </button>
              ))}
            </div>
            {tool === 'Emoji' ? (
              <div className="ink-stamps">
                <button aria-label="Choose drawing stamp" onClick={() => openPicker(true)}>
                  <SmilePlus size={20} />
                </button>
                {[...new Set([stamp, ...stamps])].slice(0, 9).map((s) => (
                  <button key={s} aria-pressed={stamp === s} onClick={() => choose(s)}>
                    <Stamp value={s} />
                  </button>
                ))}
              </div>
            ) : (
              <div className="ink-swatches">
                {colors.map((c) => (
                  <button
                    key={c}
                    aria-label={c}
                    style={{ background: c }}
                    onClick={() => {
                      tint(c);
                      if (['Eraser', 'Rainbow'].includes(tool)) pick('Pen');
                    }}
                  >
                    {color === c && <Check strokeWidth={3.3} size={15} />}
                  </button>
                ))}
                <label>
                  <input
                    type="color"
                    aria-label="Custom color"
                    value={color}
                    onChange={(e) => {
                      tint(e.target.value);
                      if (tool === 'Eraser') pick('Pen');
                    }}
                  />
                </label>
              </div>
            )}
          </div>
          <Keys close={close} />
        </>
      )}
    </div>
  );
}
