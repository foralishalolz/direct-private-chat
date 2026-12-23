import { real, type Letter } from '@/lib/model';

// Regular text and already-uploaded attachment references are persisted. Never save vanish, private drafts,
// one-view content or authentication data. One key per ID prevents different
// tabs from overwriting each other's pending messages.
export type PendingText = {
  owner: string;
  peer: string;
  message: Letter;
  order: number;
  failed?: boolean;
  name?: string;
  handle?: string;
};
export const durableMessage = (m: Letter) =>
  !m.ephemeral && (!m.kind || ['sticker', 'pack', 'photo', 'audio', 'video'].includes(m.kind));
const prefix = 'bc-outbox-v1:';
const key = (owner: string, id: string) => prefix + owner + ':' + id;
export class TextOutbox {
  private memory = new Map<string, PendingText>();
  private unpersisted = new Set<string>();
  private order = 0;
  get(owner: string): PendingText[] {
    try {
      const start = prefix + owner + ':';
      const present = new Map<string, PendingText>();
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k?.startsWith(start)) continue;
        try {
          const v = JSON.parse(localStorage.getItem(k) || '{}') as PendingText;
          if (
            v.owner === owner &&
            real(v.peer) &&
            real(v.message?.id) &&
            v.message.by === owner &&
            durableMessage(v.message) &&
            typeof v.message.text === 'string' &&
            v.message.text.length <= 5000 &&
            Number.isFinite(v.order) &&
            k === key(owner, v.message.id)
          )
            present.set(k, v);
        } catch {}
      }
      for (const k of this.memory.keys())
        if (k.startsWith(start) && !this.unpersisted.has(k) && !present.has(k)) this.memory.delete(k);
      for (const [k, value] of present) this.memory.set(k, value);
    } catch {}
    return [...this.memory.values()].filter((v) => v.owner === owner).sort((a, b) => a.order - b.order);
  }
  put(owner: string, peer: string, message: Letter, name?: string, handle?: string) {
    const k = key(owner, message.id);
    const value = this.memory.get(k) || {
      owner,
      peer,
      message: { ...message },
      name,
      handle,
      order: (this.order = Math.max(this.order + 0.001, Date.now() + (performance.now() % 1))),
    };
    delete value.failed;
    delete value.message.sending;
    delete value.message.failed;
    return this.write(value);
  }
  write(value: PendingText) {
    const k = key(value.owner, value.message.id);
    this.memory.set(k, value);
    try {
      localStorage.setItem(k, JSON.stringify(value));
      this.unpersisted.delete(k);
      return true;
    } catch {
      this.unpersisted.add(k);
      return false;
    }
  }
  remove(owner: string, id: string) {
    const k = key(owner, id);
    this.memory.delete(k);
    this.unpersisted.delete(k);
    try {
      localStorage.removeItem(k);
    } catch {}
  }
  forgetPeer(owner: string, peer: string) {
    for (const p of this.get(owner)) if (p.peer === peer) this.remove(owner, p.message.id);
  }
}

// The server has no row for a rejected send. Keep it by its next outgoing
// neighbour so a sync cannot move it below later successful messages. Replayed
// messages receive new server times, so comparing local clocks is unreliable.
export function preserveSendOrder(confirmed: Letter[], previous: Letter[], owner: string) {
  const ids = new Set(confirmed.map((m) => m.id));
  const before = new Map<string, Letter[]>();
  let pending: Letter[] = [];
  for (const m of previous) {
    if (m.by !== owner) continue;
    if (ids.has(m.id)) {
      if (pending.length) {
        before.set(m.id, pending);
        pending = [];
      }
    } else if (m.sending || m.failed) pending.push(m);
  }
  if (!before.size) return confirmed.concat(pending);
  const merged: Letter[] = [];
  for (const m of confirmed) {
    const group = before.get(m.id);
    if (group) merged.push(...group);
    merged.push(m);
  }
  return merged.concat(pending);
}
