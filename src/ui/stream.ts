import type { DraftFrame, StreamEvent, Stroke } from '@/lib/model';
import { request } from './api';
export type BrushFrame = Extract<StreamEvent, { type: 'ink' }>;
type PaintSubscriber = (frame: BrushFrame) => void;
const invites = new Map<string, { frame: DraftFrame; expires: number }>();
export function storeInvite(frame: DraftFrame) {
  for (const [id, v] of invites) if (v.expires < Date.now()) invites.delete(id);
  if (frame.kind === 'offer') invites.set(frame.by, { frame, expires: Date.now() + 30000 });
  if (frame.kind === 'end' && invites.get(frame.by)?.frame.sid === frame.sid) invites.delete(frame.by);
}
export function takeInvite(peer: string) {
  const v = invites.get(peer);
  invites.delete(peer);
  return v && v.expires > Date.now() ? v.frame : undefined;
}
const listeners = new Set<PaintSubscriber>();
const recent = new Map<string, { frame: BrushFrame; expires: number }>();
const orders = new Map<string, number>();
export function receiveInk(frame: BrushFrame) {
  const last = orders.get(frame.by) || 0;
  if (frame.seq <= last && last - frame.seq < 30000) return;
  orders.set(frame.by, frame.seq);
  if (frame.active) recent.set(frame.by, { frame, expires: Date.now() + 6000 });
  else recent.delete(frame.by);
  listeners.forEach((draw) => draw(frame));
}
export function watchInk(peer: string, draw: PaintSubscriber) {
  const fn = (f: BrushFrame) => {
    if (f.by === peer) draw(f);
  };
  const previous = recent.get(peer);
  if (previous && previous.expires > Date.now()) fn(previous.frame);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function clearInkState() {
  invites.clear();
  recent.clear();
  orders.clear();
}

// Send only the freshest pen shape; queuing pointer moves causes lag on cellular networks.
// Final, full-resolution strokes travel through the ordered room action queue.
export function brushSender(peer: string, fail: () => void) {
  let inflight = 0,
    timer: ReturnType<typeof setTimeout> | undefined,
    last = 0,
    order = 0;
  let next: { active: boolean; stroke?: Stroke } | undefined;
  function pump() {
    if (!next || inflight >= 2) return;
    if (timer) clearTimeout(timer);
    const remaining = 45 - (performance.now() - last);
    if (remaining > 0 && next.active) {
      timer = setTimeout(pump, remaining);
      return;
    }
    const { active, stroke } = next;
    next = undefined;
    let preview: Stroke | undefined;
    if (stroke) {
      const count = Math.min(214, stroke.points.length);
      const pts = Array.from(
        { length: count },
        (_, i) => stroke.points[Math.round((i * (stroke.points.length - 1)) / Math.max(1, count - 1))],
      );
      preview = { ...stroke, points: pts.map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)]) };
    }
    inflight++;
    last = performance.now();
    order = Math.max(order + 1, Date.now());
    void request('live', { peer, active, seq: order, stroke: preview })
      .catch(fail)
      .finally(() => {
        inflight--;
        pump();
      });
  }
  return (active: boolean, stroke?: Stroke) => {
    next = { active, stroke };
    pump();
  };
}
