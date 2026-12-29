import { memo, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Trash2 } from 'lucide-react';
import { type Placement, type Placements } from '@/lib/stickers';
import { useApp } from './store';
import { Stamp } from './GlassEmoji';
import './placement.css';

type CanvasRef = RefObject<HTMLDivElement | null>;
type Source = { id: string; placements?: Placements };
type Point = { x: number; y: number };
type Bounds = { left: number; top: number; width: number; height: number };
type Post = (source: string, placement: Placement | null, stickerId?: string) => void | Promise<boolean>;
const holdMs = 220;
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
const scale = (v: number) => Math.max(18, Math.min(180, Math.round(v)));
const relative = (x: number, y: number, r: { left: number; top: number; width: number; height: number }): Point => ({
  x: clamp((100 * (x - r.left)) / Math.max(1, r.width)),
  y: clamp((100 * (y - r.top)) / Math.max(1, r.height)),
});
function viewBounds(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const header = el.parentElement?.querySelector<HTMLElement>(':scope > .chat-header, :scope > .peek-heading');
  const top = Math.max(r.top, header?.getBoundingClientRect().bottom || r.top);
  return {
    left: r.left,
    right: r.right,
    top,
    bottom: r.bottom,
    width: r.width,
    height: Math.max(0, r.bottom - top),
  };
}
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
const Stamps = memo(function Stamps({ items, owner }: { items: Placements; owner: string }) {
  return Object.entries(items).map(([key, { value, x, y, scope, size }]) => {
    const [source, account, stickerId] = key.split(':');
    const own = account === owner;
    return (
      <span
        className={'sticker-on' + (own ? ' movable-sticker' : '')}
        key={key}
        style={{
          left: scope === 'chat' ? 'clamp(.5em, ' + x + '%, 100% - .5em)' : x + '%',
          top: scope === 'chat' ? 'clamp(.5em, ' + y + '%, 100% - .5em)' : y + '%',
          fontSize: size,
        }}
        data-sticker-source={own ? source : undefined}
        data-sticker-id={own ? stickerId || 'legacy' : undefined}
        data-sticker-value={own ? value : undefined}
        data-sticker-size={own ? size || undefined : undefined}
        tabIndex={own ? 0 : undefined}
        aria-label={own ? 'Your sticker. Hold to move or delete.' : undefined}
      >
        <Stamp value={value} />
      </span>
    );
  });
});
export function PlacedStickers({ items }: { items?: Placements }) {
  const { user } = useApp();
  if (!items) return null;
  const old = Object.fromEntries(Object.entries(items).filter(([, p]) => !p.scope));
  const anchored = Object.fromEntries(Object.entries(items).filter(([, p]) => p.scope === 'message'));
  return (
    <>
      {!!Object.keys(old).length && (
        <span className="placed-stickers" aria-label="Stickers">
          <Stamps items={old} owner={user.id} />
        </span>
      )}
      {!!Object.keys(anchored).length && (
        <span className="placed-stickers canvas-anchored" aria-label="Stickers">
          <Stamps items={anchored} owner={user.id} />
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

type Drag = {
  source: string;
  stickerId?: string;
  value: string;
  size: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  pointer: number;
  touch: boolean;
  origin: HTMLElement;
  existing: boolean;
  live: boolean;
  timer?: ReturnType<typeof setTimeout>;
  pinch?: number;
  stage: HTMLElement;
  moved: boolean;
  pinched?: boolean;
};
type Ghost = {
  value: string;
  existing: boolean;
  stage: HTMLElement;
  trash: Point;
  context: string;
};

// Install one gesture surface per conversation. A picker tap is unmodified.
// After a hold, hide the picker visually (without unmounting the touch target),
// and follow the pointer using DOM transforms, not a React render per move.
export function SharedChatStickers({
  canvas,
  messages,
  context,
  post,
  closePicker,
}: {
  canvas: CanvasRef;
  messages: Source[];
  context: string;
  post: Post;
  closePicker: () => void;
}) {
  const { user, buzz } = useApp();
  const layout = useCanvas(canvas);
  const [ghost, setGhost] = useState<Ghost>();
  const drag = useRef<Drag | null>(null);
  const art = useRef<HTMLSpanElement>(null),
    trash = useRef<HTMLDivElement>(null);
  const latest = useRef({ messages, post, closePicker, buzz, owner: user.id });
  useLayoutEffect(() => {
    latest.current = { messages, post, closePicker, buzz, owner: user.id };
  }, [messages, post, closePicker, buzz, user.id]);
  const free: Placements = {};
  for (const m of messages)
    for (const [id, p] of Object.entries(m.placements || {})) if (p.scope === 'chat') free[m.id + ':' + id] = p;
  useLayoutEffect(() => {
    const g = drag.current;
    if (g?.live && art.current) {
      art.current.style.transform = 'translate3d(' + g.x + 'px,' + g.y + 'px,0) translate(-50%,-50%)';
      art.current.style.fontSize = g.size + 'px';
    }
  }, [ghost]);
  useEffect(() => {
    let suppressUntil = 0,
      frame = 0;
    function belongs(node: HTMLElement) {
      const log = canvas.current;
      return (
        !!log &&
        (log.contains(node) || !!log.parentElement?.querySelector(':scope > .chat-sticker-layer')?.contains(node))
      );
    }
    function paint() {
      frame = 0;
      const g = drag.current;
      if (!g?.live) return;
      if (art.current) {
        art.current.style.transform = 'translate3d(' + g.x + 'px,' + g.y + 'px,0) translate(-50%,-50%)';
        art.current.style.fontSize = g.size + 'px';
      }
      if (trash.current) {
        const r = trash.current.getBoundingClientRect();
        trash.current.dataset.hot = String(
          g.x >= r.left - 10 && g.x <= r.right + 10 && g.y >= r.top - 10 && g.y <= r.bottom + 10,
        );
      }
    }
    function repaint() {
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function begin(g: Drag) {
      if (drag.current !== g || g.live || !canvas.current?.isConnected) return;
      g.live = true;
      g.stage.classList.add('sticker-dragging');
      if (g.existing) g.origin.dataset.stickerLifted = 'true';
      const b = viewBounds(canvas.current);
      latest.current.buzz(12);
      setGhost({
        value: g.value,
        existing: g.existing,
        stage: g.stage,
        context,
        trash: { x: b.left + b.width / 2, y: b.top + 32 },
      });
      repaint();
    }
    function down(target: EventTarget | null, x: number, y: number, pointer: number, touch: boolean) {
      if (drag.current || !(target instanceof Element)) return false;
      const el = canvas.current,
        stage = el?.closest<HTMLElement>('.stage');
      if (!el || !stage) return false;
      const existing = target.closest<HTMLElement>('[data-sticker-source][data-sticker-value]');
      const token = target.closest<HTMLElement>('[data-placement-token]');
      const board = token?.closest<HTMLElement>('[data-placement-context][data-placement-source]');
      let origin: HTMLElement,
        source: string,
        value: string,
        stickerId: string | undefined,
        size = 52;
      if (existing && belongs(existing)) {
        origin = existing;
        source = existing.dataset.stickerSource!;
        value = existing.dataset.stickerValue!;
        stickerId = existing.dataset.stickerId === 'legacy' ? undefined : existing.dataset.stickerId;
        size = scale(Number(existing.dataset.stickerSize) || parseFloat(getComputedStyle(existing).fontSize) || 52);
      } else if (token && board?.dataset.placementContext === context && board.dataset.placementSource) {
        origin = token;
        source = board.dataset.placementSource;
        value = token.dataset.placementToken!;
        stickerId = undefined;
      } else return false;
      if (!latest.current.messages.some((m) => m.id === source)) return false;
      suppressUntil = 0;
      const g: Drag = {
        source,
        stickerId,
        value,
        size,
        x,
        y,
        startX: x,
        startY: y,
        pointer,
        touch,
        origin,
        existing: !!(existing && origin === existing),
        live: false,
        stage,
        moved: false,
      };
      drag.current = g;
      g.timer = setTimeout(() => begin(g), g.existing ? 130 : holdMs);
      return g.existing;
    }
    function move(x: number, y: number) {
      const g = drag.current;
      if (!g) return false;
      const distance = Math.hypot(x - g.startX, y - g.startY);
      if (!g.live && distance > 9) {
        // Before a touch hold, the gesture is an ordinary picker scroll.
        if (g.touch && !g.existing) {
          clearTimeout(g.timer);
          drag.current = null;
          return false;
        }
        clearTimeout(g.timer);
        begin(g);
      }
      g.x = x;
      g.y = y;
      if (distance > 4) g.moved = true;
      if (g.live) repaint();
      return g.live;
    }
    function finish(cancel = false) {
      const g = drag.current;
      if (!g) return;
      clearTimeout(g.timer);
      drag.current = null;
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      if (!g.live) {
        if (g.existing) suppressUntil = Date.now() + 420;
        return;
      }
      suppressUntil = Date.now() + 420;
      // Measure while the keyboard is still hidden; removing the class can
      // resize the scroll viewport and move its last message immediately.
      const tr = trash.current?.getBoundingClientRect(),
        el = canvas.current;
      const b = el ? viewBounds(el) : undefined;
      const target =
        el &&
        [...el.querySelectorAll<HTMLElement>('[data-sticker-anchor]')].find((node) => {
          const r = node.getBoundingClientRect();
          return g.x >= r.left && g.x <= r.right && g.y >= r.top && g.y <= r.bottom;
        });
      const targetRect = target?.getBoundingClientRect();
      g.stage.classList.remove('sticker-dragging');
      delete g.origin.dataset.stickerLifted;
      setGhost(undefined);
      if (cancel || !el || !b || !g.moved) return;
      if (
        g.existing &&
        tr &&
        g.x >= tr.left - 10 &&
        g.x <= tr.right + 10 &&
        g.y >= tr.top - 10 &&
        g.y <= tr.bottom + 10
      ) {
        void latest.current.post(g.source, null, g.stickerId);
        latest.current.buzz(10);
        return;
      }
      if (g.x < b.left || g.x > b.right || g.y < b.top || g.y > b.bottom) return;
      const p: Placement =
        target && targetRect
          ? {
              value: g.value,
              size: g.size,
              scope: 'message',
              target: target.dataset.stickerAnchor,
              ...relative(g.x, g.y, targetRect),
            }
          : {
              value: g.value,
              size: g.size,
              scope: 'chat',
              ...relative(g.x, g.y, b),
            };
      // Each new drop has its own durable ID. Moving/removing keeps that ID,
      // including legacy stickers with no ID.
      const key = g.existing ? g.stickerId : crypto.randomUUID();
      void latest.current.post(g.source, p, key);
      if (!g.existing) latest.current.closePicker();
      latest.current.buzz(10);
    }
    function stop(e: Event) {
      e.preventDefault();
      e.stopPropagation();
    }
    function pointerDown(e: PointerEvent) {
      if (!drag.current) suppressUntil = 0;
      if (e.pointerType === 'touch') {
        const own = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-sticker-source]') : null;
        if (own && belongs(own)) e.stopPropagation();
        return;
      }
      if (!e.isPrimary || e.button !== 0) return;
      if (down(e.target, e.clientX, e.clientY, e.pointerId, false)) stop(e);
    }
    function pointerMove(e: PointerEvent) {
      if (drag.current && !drag.current.touch && drag.current.pointer === e.pointerId && move(e.clientX, e.clientY))
        stop(e);
    }
    function pointerUp(e: PointerEvent) {
      const g = drag.current;
      if (!g || g.touch || g.pointer !== e.pointerId) return;
      if (g.live || g.existing) stop(e);
      if (g.live) move(e.clientX, e.clientY);
      finish();
    }
    function pointerCancel(e: PointerEvent) {
      if (drag.current && !drag.current.touch && drag.current.pointer === e.pointerId) finish(true);
    }
    function touchStart(e: TouchEvent) {
      const g = drag.current;
      if (g?.live && g.touch && e.touches.length >= 2) {
        stop(e);
        g.pinch = undefined;
        return;
      }
      if (g || e.touches.length !== 1) return;
      const t = e.changedTouches[0];
      if (t && down(e.target, t.clientX, t.clientY, t.identifier, true)) stop(e);
    }
    function touchMove(e: TouchEvent) {
      const g = drag.current;
      if (!g?.touch) return;
      const t = Array.from(e.touches).find((t) => t.identifier === g.pointer);
      if (!t) return;
      const second = Array.from(e.touches).find((t) => t.identifier !== g.pointer);
      if (g.live && second) {
        const distance = Math.hypot(t.clientX - second.clientX, t.clientY - second.clientY);
        if (g.pinch && g.pinch > 3) g.size = scale((g.size * distance) / g.pinch);
        g.pinch = distance;
        g.moved = true;
        g.pinched = true;
        move((t.clientX + second.clientX) / 2, (t.clientY + second.clientY) / 2);
        stop(e);
      } else {
        g.pinch = undefined;
        g.pinched = false;
        if (move(t.clientX, t.clientY)) stop(e);
      }
    }
    function touchEnd(e: TouchEvent) {
      const g = drag.current;
      if (!g?.touch) return;
      const ended = Array.from(e.changedTouches).find((t) => t.identifier === g.pointer);
      if (!ended) {
        g.pinch = undefined;
        return;
      }
      if (g.live || g.existing) stop(e);
      // Keep the pinch centroid rather than jumping to the first finger on lift.
      if (g.live && !g.pinched && e.touches.length === 0) move(ended.clientX, ended.clientY);
      finish();
    }
    function touchCancel() {
      if (drag.current?.touch) finish(true);
    }
    function click(e: MouseEvent) {
      if (Date.now() < suppressUntil && e.detail !== 0) {
        stop(e);
        suppressUntil = 0;
      }
    }
    function menu(e: MouseEvent) {
      const t = e.target;
      if (drag.current || (t instanceof Element && t.closest('[data-sticker-source]'))) stop(e);
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && drag.current?.live) {
        stop(e);
        finish(true);
        return;
      }
      const el = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-sticker-source]') : null;
      if (el && belongs(el) && (e.key === 'Delete' || e.key === 'Backspace')) {
        stop(e);
        void latest.current.post(
          el.dataset.stickerSource!,
          null,
          el.dataset.stickerId === 'legacy' ? undefined : el.dataset.stickerId,
        );
      }
    }
    function wheel(e: WheelEvent) {
      const g = drag.current;
      if (g?.live) {
        stop(e);
        g.size = scale(g.size + (e.deltaY < 0 ? 8 : -8));
        g.moved = true;
        repaint();
      }
    }
    function blur() {
      finish(true);
    }
    window.addEventListener('pointerdown', pointerDown, true);
    window.addEventListener('pointermove', pointerMove, true);
    window.addEventListener('pointerup', pointerUp, true);
    window.addEventListener('pointercancel', pointerCancel, true);
    const opts = { capture: true, passive: false } as const;
    window.addEventListener('touchstart', touchStart, opts);
    window.addEventListener('touchmove', touchMove, opts);
    window.addEventListener('touchend', touchEnd, opts);
    window.addEventListener('touchcancel', touchCancel, true);
    window.addEventListener('click', click, true);
    window.addEventListener('contextmenu', menu, true);
    window.addEventListener('keydown', key, true);
    window.addEventListener('wheel', wheel, opts);
    window.addEventListener('blur', blur);
    return () => {
      const g = drag.current;
      if (g) {
        clearTimeout(g.timer);
        g.stage.classList.remove('sticker-dragging');
        delete g.origin.dataset.stickerLifted;
      }
      drag.current = null;
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', pointerDown, true);
      window.removeEventListener('pointermove', pointerMove, true);
      window.removeEventListener('pointerup', pointerUp, true);
      window.removeEventListener('pointercancel', pointerCancel, true);
      window.removeEventListener('touchstart', touchStart, true);
      window.removeEventListener('touchmove', touchMove, true);
      window.removeEventListener('touchend', touchEnd, true);
      window.removeEventListener('touchcancel', touchCancel, true);
      window.removeEventListener('click', click, true);
      window.removeEventListener('contextmenu', menu, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('wheel', wheel, true);
      window.removeEventListener('blur', blur);
    };
  }, [canvas, context]);
  return (
    <>
      {layout &&
        !!Object.keys(free).length &&
        createPortal(
          <div className="chat-sticker-layer" style={layout.bounds} aria-label="Shared chat stickers">
            <span className="placed-stickers canvas-anchored">
              <Stamps items={free} owner={user.id} />
            </span>
          </div>,
          layout.parent,
        )}
      {ghost &&
        ghost.context === context &&
        createPortal(
          <div className="sticker-drag-ghost" aria-hidden="true">
            <span ref={art} className="sticker-drag-art">
              <Stamp value={ghost.value} />
            </span>
            {ghost.existing && (
              <div ref={trash} className="sticker-drop-trash" style={{ left: ghost.trash.x, top: ghost.trash.y }}>
                <Trash2 size={23} />
              </div>
            )}
          </div>,
          ghost.stage,
        )}
    </>
  );
}
