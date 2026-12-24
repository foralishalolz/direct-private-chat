import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, Sticker, Trash2, X } from 'lucide-react';
import { type Letter } from '@/lib/model';
import { type Placement, type Placements } from '@/lib/stickers';
import { useApp } from './store';
import { useEscape } from './UI';
import { EmojiBoard } from './EmojiBoard';
import { Stamp } from './GlassEmoji';
import './placement.css';

type CanvasRef = RefObject<HTMLDivElement | null>;
type Source = { id: string; placements?: Placements };
type Point = { x: number; y: number };
type Bounds = { left: number; top: number; width: number; height: number };
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
const scale = (v: number) => Math.max(18, Math.min(180, Math.round(v)));
const relative = (x: number, y: number, r: DOMRect): Point => ({
  x: clamp((100 * (x - r.left)) / Math.max(1, r.width)),
  y: clamp((100 * (y - r.top)) / Math.max(1, r.height)),
});

export function visualPlacements(messages: Source[]) {
  const map = new Map<string, Placements>();
  for (const m of messages)
    for (const [id, p] of Object.entries(m.placements || {})) {
      if (p.scope === 'chat') continue;
      const target = p.scope === 'message' ? p.target || m.id : m.id;
      const items = map.get(target) || {};
      items[m.id + ':' + id] = p;
      map.set(target, items);
    }
  return map;
}

function Stamps({ items }: { items: Placements }) {
  return Object.entries(items).map(([key, { value, x, y, size }]) => (
    <span className="sticker-on" key={key} style={{ left: x + '%', top: y + '%', fontSize: size }}>
      <Stamp value={value} />
    </span>
  ));
}

export function PlacedStickers({ items }: { items?: Placements }) {
  if (!items) return null;
  const old = Object.fromEntries(Object.entries(items).filter(([, p]) => !p.scope));
  const anchored = Object.fromEntries(Object.entries(items).filter(([, p]) => p.scope === 'message'));
  return (
    <>
      {!!Object.keys(old).length && (
        <span className="placed-stickers" aria-label="Stickers">
          <Stamps items={old} />
        </span>
      )}
      {!!Object.keys(anchored).length && (
        <span className="placed-stickers canvas-anchored" aria-label="Stickers">
          <Stamps items={anchored} />
        </span>
      )}
    </>
  );
}

// The chat viewport, not the device screen or the entire scroll history, is the
// coordinate system for free stickers. Anchored stickers use the message itself.
function useCanvas(canvas: CanvasRef) {
  const [layout, setLayout] = useState<{
    parent: HTMLElement;
    bounds: Bounds;
  }>();
  useLayoutEffect(() => {
    const el = canvas.current,
      parent = el?.parentElement;
    if (!el || !parent) return;
    const heading = parent.querySelector<HTMLElement>(':scope > .chat-header, :scope > .peek-heading');
    function measure() {
      if (!el || !parent) return;
      const r = el.getBoundingClientRect(),
        p = parent.getBoundingClientRect();
      const sy = parent.offsetHeight ? p.height / parent.offsetHeight : 1;
      const sx = parent.offsetWidth ? p.width / parent.offsetWidth : 1;
      if (!sx || !sy) return;
      const top = Math.max(r.top, heading?.getBoundingClientRect().bottom || r.top);
      const bounds = {
        left: (r.left - p.left) / sx + parent.scrollLeft,
        top: (top - p.top) / sy + parent.scrollTop,
        width: r.width / sx,
        height: Math.max(0, r.bottom - top) / sy,
      };
      setLayout((old) =>
        old &&
        old.parent === parent &&
        Object.keys(bounds).every((k) => Math.abs(bounds[k as keyof Bounds] - old.bounds[k as keyof Bounds]) < 0.5)
          ? old
          : { parent, bounds },
      );
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(parent);
    if (heading) observer.observe(heading);
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [canvas]);
  return layout;
}

export function SharedChatStickers({ canvas, messages }: { canvas: CanvasRef; messages: Source[] }) {
  const layout = useCanvas(canvas);
  const free: Placements = {};
  for (const m of messages)
    for (const [id, p] of Object.entries(m.placements || {})) {
      if (p.scope === 'chat') free[m.id + ':' + id] = p;
    }
  return layout && Object.keys(free).length
    ? createPortal(
        <div className="chat-sticker-layer" style={layout.bounds} aria-label="Shared chat stickers">
          <span className="placed-stickers canvas-anchored">
            <Stamps items={free} />
          </span>
        </div>,
        layout.parent,
      )
    : null;
}

type Gesture = {
  id: number;
  value: string;
  x: number;
  y: number;
  time: number;
  lastY: number;
  scrolling: boolean;
  dragging: boolean;
  scroller: HTMLElement | null;
};

export function PlacementSheet({
  canvas,
  source,
  items,
  close,
  post,
  group = false,
}: {
  canvas: CanvasRef;
  source: string;
  items?: Placements;
  close: () => void;
  post: (placement: Placement | null) => void | Promise<boolean>;
  group?: boolean;
}) {
  const { user, buzz } = useApp();
  const own = items?.[user.id];
  const layout = useCanvas(canvas);
  const root = useRef<HTMLDivElement>(null),
    trayRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Placement>({
    value: own?.value || '',
    x: own?.scope === 'chat' ? own.x : 50,
    y: own?.scope === 'chat' ? own.y : 50,
    size: own?.size || 52,
  });
  const [tray, setTray] = useState(!own),
    [saving, wait] = useState(false);
  const init = useRef(false);
  const gesture = useRef<Gesture | null>(null);
  const suppress = useRef(0);
  const pointers = useRef(new Map<number, Point>());
  useEscape(close);
  useLayoutEffect(() => {
    if (!layout || !root.current || init.current) return;
    init.current = true;
    if (own?.scope === 'chat') return;
    const id = own?.target || source;
    const r = [...(canvas.current?.querySelectorAll<HTMLElement>('[data-sticker-anchor]') || [])]
      .find((el) => el.dataset.stickerAnchor === id)
      ?.getBoundingClientRect();
    if (!r) return;
    const point = relative(
      r.left + (r.width * (own?.x ?? 50)) / 100,
      r.top + (r.height * (own?.y ?? 50)) / 100,
      root.current.getBoundingClientRect(),
    );
    // This state comes from measured DOM coordinates before the first paint.
    setDraft((p) => ({ ...p, ...point }));
  }, [layout, canvas, own, source]);
  function position(x: number, y: number) {
    return root.current ? relative(x, y, root.current.getBoundingClientRect()) : { x: 50, y: 50 };
  }
  function choose(value: string) {
    if (value) {
      setDraft((p) => ({ ...p, value }));
      setTray(false);
    }
  }
  function pickerDown(e: PointerEvent<HTMLDivElement>) {
    const token = (e.target as Element).closest<HTMLElement>('[data-placement-token]');
    if (!token || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    token.setPointerCapture(e.pointerId);
    gesture.current = {
      id: e.pointerId,
      value: token.dataset.placementToken!,
      x: e.clientX,
      y: e.clientY,
      lastY: e.clientY,
      time: Date.now(),
      scrolling: false,
      dragging: false,
      scroller: token.closest<HTMLElement>('.emoji-scroll, .stamp-scroll, .scroll'),
    };
  }
  function pickerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (Math.hypot(dx, dy) < 7 && !g.dragging && !g.scrolling) return;
    const r = trayRef.current?.getBoundingClientRect();
    if (
      !g.dragging &&
      !g.scrolling &&
      e.pointerType === 'touch' &&
      Math.abs(dy) > Math.abs(dx) &&
      Date.now() - g.time < 170 &&
      r &&
      e.clientY >= r.top &&
      e.clientY <= r.bottom &&
      g.scroller
    )
      g.scrolling = true;
    if (g.scrolling) {
      if (g.scroller) g.scroller.scrollTop -= e.clientY - g.lastY;
      g.lastY = e.clientY;
      return;
    }
    g.dragging = true;
    setDraft((p) => ({
      ...p,
      value: g.value,
      ...position(e.clientX, e.clientY),
    }));
  }
  function pickerEnd(e: PointerEvent<HTMLDivElement>, cancel = false) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    suppress.current = Date.now();
    if (cancel || g.scrolling) return;
    if (g.dragging)
      setDraft((p) => ({
        ...p,
        value: g.value,
        ...position(e.clientX, e.clientY),
      }));
    else setDraft((p) => ({ ...p, value: g.value }));
    setTray(false);
  }
  function canvasDown(e: PointerEvent<HTMLDivElement>) {
    if (!draft.value || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) setDraft((p) => ({ ...p, ...position(e.clientX, e.clientY) }));
  }
  function canvasMove(e: PointerEvent<HTMLDivElement>) {
    const map = pointers.current;
    if (!map.has(e.pointerId)) return;
    const old = map.get(e.pointerId)!;
    map.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const other = [...map.entries()].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(old.x - other.x, old.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      setDraft((p) => ({
        ...p,
        ...position((e.clientX + other.x) / 2, (e.clientY + other.y) / 2),
        size: scale((p.size || 52) * (before > 3 ? after / before : 1)),
      }));
    } else setDraft((p) => ({ ...p, ...position(e.clientX, e.clientY) }));
  }
  async function save(remove = false) {
    if (saving || (!remove && !draft.value)) return;
    wait(true);
    try {
      let next: Placement | null = null;
      if (!remove && root.current) {
        const r = root.current.getBoundingClientRect(),
          x = r.left + (r.width * draft.x) / 100,
          y = r.top + (r.height * draft.y) / 100;
        const target = [...(canvas.current?.querySelectorAll<HTMLElement>('[data-sticker-anchor]') || [])].find(
          (el) => {
            const b = el.getBoundingClientRect();
            return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
          },
        );
        next = target
          ? {
              ...draft,
              ...relative(x, y, target.getBoundingClientRect()),
              scope: 'message',
              target: target.dataset.stickerAnchor,
            }
          : { ...draft, scope: 'chat' };
      }
      if ((await post(next)) !== false) {
        buzz(12);
        close();
      }
    } finally {
      wait(false);
    }
  }
  if (!layout) return null;
  return createPortal(
    <div
      ref={root}
      data-layer
      className="placement-edit"
      role="dialog"
      aria-label="Place sticker"
      style={layout.bounds}
    >
      <div
        className="placement-target"
        tabIndex={0}
        aria-label="Drag sticker anywhere in chat"
        onPointerDown={canvasDown}
        onPointerMove={canvasMove}
        onPointerUp={(e) => pointers.current.delete(e.pointerId)}
        onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
        onLostPointerCapture={(e) => pointers.current.delete(e.pointerId)}
        onWheel={(e) => canvas.current?.scrollBy({ top: e.deltaY })}
        onKeyDown={(e) => {
          const dx = e.key === 'ArrowLeft' ? -3 : e.key === 'ArrowRight' ? 3 : 0;
          const dy = e.key === 'ArrowUp' ? -3 : e.key === 'ArrowDown' ? 3 : 0;
          if (dx || dy) {
            e.preventDefault();
            setDraft((p) => ({ ...p, x: clamp(p.x + dx), y: clamp(p.y + dy) }));
          }
        }}
      />
      {draft.value && (
        <span className="placed-stickers canvas-anchored placement-draft">
          <Stamps items={{ draft }} />
        </span>
      )}
      <div className="placement-controls">
        <div className="place-actions">
          <button aria-label="Cancel placement" onClick={close}>
            <X size={20} />
          </button>
          <button aria-label="Choose emoji or sticker" onClick={() => setTray((v) => !v)}>
            <Sticker size={18} /> {tray ? 'Hide' : 'Choose'}
          </button>
          {own && (
            <button aria-label="Remove sticker" disabled={saving} onClick={() => save(true)}>
              <Trash2 size={17} />
            </button>
          )}
          <button className="place-post" disabled={saving || !draft.value} onClick={() => save()}>
            {own ? 'Update sticker' : 'Post sticker'}
          </button>
        </div>
        {draft.value && (
          <div className="placement-size">
            <button
              aria-label="Shrink sticker"
              onClick={() => setDraft((p) => ({ ...p, size: scale((p.size || 52) - 10) }))}
            >
              <Minus size={17} />
            </button>
            <input
              aria-label="Sticker size"
              type="range"
              min="18"
              max="180"
              value={draft.size}
              onChange={(e) => setDraft((p) => ({ ...p, size: Number(e.target.value) }))}
            />
            <button
              aria-label="Enlarge sticker"
              onClick={() => setDraft((p) => ({ ...p, size: scale((p.size || 52) + 10) }))}
            >
              <Plus size={17} />
            </button>
          </div>
        )}
      </div>
      {tray && (
        <div
          ref={trayRef}
          className="placement-picker"
          onPointerDownCapture={pickerDown}
          onPointerMoveCapture={pickerMove}
          onPointerUpCapture={(e) => pickerEnd(e)}
          onPointerCancelCapture={(e) => pickerEnd(e, true)}
          onClickCapture={(e) => {
            if (
              e.detail &&
              Date.now() - suppress.current < 400 &&
              (e.target as Element).closest('[data-placement-token]')
            ) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          <p className="place-hint">Hold and drag into the chat. Pinch or use the slider to resize.</p>
          <EmojiBoard
            picking
            insert={choose}
            select={choose}
            builtInOnly={group}
            close={() => setTray(false)}
            current={draft.value}
          />
        </div>
      )}
    </div>,
    layout.parent,
  );
}

export function DirectPlacement({
  message,
  peer,
  canvas,
  close,
}: {
  message: Letter;
  peer: string;
  canvas: CanvasRef;
  close: () => void;
}) {
  const { act } = useApp();
  return (
    <PlacementSheet
      canvas={canvas}
      source={message.id}
      items={message.placements}
      close={close}
      post={(placement) => act(peer, { op: 'place', id: message.id, placement })}
    />
  );
}
