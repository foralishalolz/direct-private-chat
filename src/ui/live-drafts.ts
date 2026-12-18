import type { DraftFrame } from '@/lib/model';

type Wire = Pick<DraftFrame, 'kind' | 'seq' | 'payload' | 'endpoint' | 'target' | 'packet'>;
type Remote = { id: string; pub: string; key: CryptoKey };
type LinkState = { connected: boolean; pending: boolean };
const encode = (data: Uint8Array) => btoa(String.fromCharCode(...data));
const decode = (text: string) => Uint8Array.from(atob(text), (v) => v.charCodeAt(0));
const bytes = (s: string) => new TextEncoder().encode(s);
const params = { name: 'ECDH', namedCurve: 'P-256' };
const now = () => performance.now();
export const liveSparks = [
  ['💗', 'Send heartbeat'],
  ['🫂', 'Send hug'],
  ['💋', 'Send kiss'],
  ['✨', 'Send sparkle'],
] as const;

async function exchange(pair: CryptoKeyPair, encoded: string) {
  const publicKey = await crypto.subtle.importKey('raw', decode(encoded), params, false, []);
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: publicKey },
    pair.privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Latest-value, acknowledged draft transport. No queued keystrokes or stored
 * plaintext. A displayed revision, including an empty string, is acknowledged;
 * lost or partial transmissions are retried with fresh packet IDs. Endpoint
 * IDs isolate browser instances and prevent a different tab resetting a link.
 */
export class LiveDraftLink {
  private endpoint = crypto.randomUUID();
  private stopped = false;
  private available = false;
  private pair?: CryptoKeyPair;
  private pub = '';
  private remote?: Remote;
  private retired = new Set<string>();
  private negotiation?: { id: string; pub: string; hello: boolean };
  private parts = new Map<string, { seq: number; slots: string[]; count: number }>();
  private revision = 1;
  private last = 0;
  private ack = 0;
  private heard = 0;
  private effective = false;
  private text: string;
  private sentRevision = 0;
  private attemptAt = 0;
  private attempts = 0;
  private inflight = 0;
  private sending = new Set<number>();
  private timer?: ReturnType<typeof setTimeout>;
  private interval?: ReturnType<typeof setInterval>;
  private lastControl = -Infinity;
  private announcing = false;
  private pinging = false;
  private pingDirty = false;
  private state: LinkState = { connected: false, pending: false };

  constructor(
    private readonly sid: string,
    private readonly owner: string,
    private readonly peer: string,
    text: string,
    private readonly relay: (wire: Wire) => Promise<unknown>,
    private readonly preview: (text: string) => void,
    private readonly status: (state: LinkState) => void,
    private readonly spark: (emoji: string) => void,
  ) {
    this.text = text;
  }

  async start(available: boolean) {
    this.available = available;
    this.report();
    this.interval = setInterval(() => this.tick(), 350);
    try {
      const pair = await crypto.subtle.generateKey(params, true, ['deriveKey']);
      const pub = encode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
      if (this.stopped) return;
      this.pair = pair;
      this.pub = pub;
      this.announce(true);
    } catch {
      this.report();
    }
  }

  setAvailable(value: boolean) {
    if (this.stopped || this.available === value) return;
    this.available = value;
    if (!value) this.negotiation = undefined;
    this.effective = false;
    this.report();
    clearTimeout(this.timer);
    this.timer = undefined;
    if (value) {
      // Do not rotate the key or lose unsent edits just because SSE reconnects.
      this.announce(true);
      this.heartbeat();
      this.pump(true);
    }
  }

  setText(value: string) {
    if (this.stopped || value === this.text) return;
    this.text = value;
    this.revision++;
    this.attempts = 0;
    this.report();
    // A very fast typist must still publish intermediate edits. Coalesce
    // successive changes into a frame without restarting the delay on each key.
    if (this.timer && this.sentRevision === this.revision - 1) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    this.pump();
  }

  close() {
    if (this.stopped) return;
    const remote = this.remote;
    this.stopped = true;
    clearInterval(this.interval);
    clearTimeout(this.timer);
    this.parts.clear();
    // Keepalive is best effort; the remote also expires this endpoint.
    if (this.pub) void this.relay(this.wire('pause', this.pub, 0, remote?.id)).catch(() => {});
    this.pair = undefined;
    this.remote = undefined;
    this.negotiation = undefined;
    this.text = '';
  }

  sendSpark(emoji: string) {
    if (!this.remote || !this.effective || !this.available || this.stopped) return false;
    if (!liveSparks.some(([v]) => v === emoji)) return false;
    void this.post('spark', encode(bytes(emoji)), 0, this.remote.id).catch(() => {});
    return true;
  }

  private wire(kind: Wire['kind'], payload: string, seq = 0, target?: string, packet?: string): Wire {
    return {
      kind,
      payload,
      seq,
      endpoint: this.endpoint,
      target: target === 'legacy' ? undefined : target,
      packet,
    };
  }

  private post(kind: Wire['kind'], payload: string, seq = 0, target?: string, packet?: string) {
    return this.relay(this.wire(kind, payload, seq, target, packet));
  }

  private report() {
    const next = {
      connected: this.available && this.effective && !this.stopped,
      pending: this.ack < this.revision,
    };
    if (next.connected !== this.state.connected || next.pending !== this.state.pending) {
      this.state = next;
      this.status(next);
    }
  }

  private resetRemote(retire = false) {
    if (retire && this.remote?.id && this.remote.id !== 'legacy') {
      this.retired.add(this.remote.id);
      if (this.retired.size > 24) this.retired.delete(this.retired.values().next().value!);
    }
    this.remote = undefined;
    this.negotiation = undefined;
    this.effective = false;
    this.last = 0;
    this.ack = 0;
    this.sentRevision = 0;
    this.attempts = 0;
    this.parts.clear();
    this.preview('');
    this.report();
  }

  private announce(force = false) {
    if (!this.available || !this.pub || this.stopped || this.announcing || (!force && now() - this.lastControl < 720))
      return;
    this.lastControl = now();
    this.announcing = true;
    void this.post('hello', this.pub)
      .catch(() => {})
      .finally(() => {
        this.announcing = false;
      });
  }

  private heartbeat() {
    const remote = this.remote;
    if (!remote || !this.available || this.stopped) return;
    if (this.pinging) {
      this.pingDirty = true;
      return;
    }
    this.pinging = true;
    this.pingDirty = false;
    this.lastControl = now();
    void this.post('ping', this.pub, this.last, remote.id)
      .catch(() => {})
      .finally(() => {
        this.pinging = false;
        if (this.pingDirty && this.remote === remote && this.available) this.heartbeat();
      });
  }

  private tick() {
    if (this.stopped || !this.available) return;
    if (this.remote && now() - this.heard > 7200) {
      // A temporarily silent stream is not a new endpoint. Keep its sequence
      // and key, but hide the stale preview until a peer handshake arrives.
      this.effective = false;
      this.report();
      this.announce();
      return;
    }
    if (!this.remote) this.announce();
    else if (now() - this.lastControl >= 1650) this.heartbeat();
    this.pump();
  }

  private pump(fresh = false) {
    if (fresh && this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    if (
      this.stopped ||
      !this.available ||
      !this.effective ||
      !this.remote ||
      this.ack >= this.revision ||
      this.inflight >= 2 ||
      this.timer ||
      this.sending.has(this.revision)
    )
      return;
    const delay =
      this.sentRevision === this.revision
        ? Math.max(0, Math.min(1600, 260 * Math.pow(2, Math.min(3, this.attempts - 1))) - (now() - this.attemptAt))
        : 24;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.transmit();
    }, delay);
  }

  private async transmit() {
    const remote = this.remote;
    if (
      !remote ||
      this.stopped ||
      !this.available ||
      !this.effective ||
      this.ack >= this.revision ||
      this.inflight >= 2
    )
      return;
    const seq = this.revision,
      value = this.text;
    if (this.sending.has(seq)) return;
    this.attempts = this.sentRevision === seq ? this.attempts + 1 : 1;
    this.sentRevision = seq;
    this.attemptAt = now();
    this.sending.add(seq);
    this.inflight++;
    try {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await crypto.subtle.encrypt(
        {
          name: 'AES-GCM',
          iv,
          additionalData: bytes(this.sid + this.owner + seq),
        },
        remote.key,
        bytes(value),
      );
      if (!this.stopped && this.available && this.remote === remote)
        await this.post(
          'data',
          encode(new Uint8Array([...iv, ...new Uint8Array(encrypted)])),
          seq,
          remote.id,
          crypto.randomUUID(),
        );
    } catch {
      // The latest value remains in memory, not in a growing retry queue.
    } finally {
      this.sending.delete(seq);
      this.inflight--;
      this.pump();
    }
  }

  async receive(e: DraftFrame) {
    if (this.stopped || !this.available || !this.pair || e.by !== this.peer || e.sid !== this.sid) return;
    if (e.target && e.target !== this.endpoint) return;
    const id = e.endpoint || 'legacy';
    if (id === this.endpoint || this.retired.has(id)) return;
    if (!Number.isSafeInteger(e.seq) || e.seq < 0) return;
    try {
      if (e.kind === 'hello' || e.kind === 'ack') {
        if (!e.payload || e.payload.length > 100) return;
        const old = this.remote;
        if (old && old.id !== id && now() - this.heard < 2000) return;
        if (!old || old.id !== id || old.pub !== e.payload) {
          if (this.negotiation?.id === id && this.negotiation.pub === e.payload) {
            if (e.kind === 'hello') this.negotiation.hello = true;
            return;
          }
          const pending = { id, pub: e.payload, hello: e.kind === 'hello' };
          this.negotiation = pending;
          let key: CryptoKey;
          try {
            key = await exchange(this.pair, e.payload);
          } catch {
            if (this.negotiation === pending) this.negotiation = undefined;
            return;
          }
          if (this.stopped || !this.available || this.negotiation !== pending) return;
          if (old && old.id !== id && old.id !== 'legacy') {
            this.retired.add(old.id);
            if (this.retired.size > 24) this.retired.delete(this.retired.values().next().value!);
          }
          this.remote = { id, pub: e.payload, key };
          this.negotiation = undefined;
          this.last = 0;
          this.ack = 0;
          this.sentRevision = 0;
          this.attempts = 0;
          this.parts.clear();
          this.preview('');
          if (pending.hello) void this.post('ack', this.pub, 0, id).catch(() => {});
        } else if (e.kind === 'hello') {
          void this.post('ack', this.pub, this.last, id).catch(() => {});
        }
        this.heard = now();
        this.effective = true;
        this.report();
        this.pump(true);
        return;
      }
      const remote = this.remote;
      if (!remote || remote.id !== id) return;
      if (e.kind === 'pause') {
        if (e.payload === remote.pub) {
          this.resetRemote(true);
          this.announce(true);
        }
        return;
      }
      if (e.kind === 'ping') {
        if (e.payload !== remote.pub) return;
        this.heard = now();
        this.effective = true;
        this.ack = Math.max(this.ack, Math.min(e.seq, this.revision));
        this.report();
        this.pump();
        return;
      }
      if (e.kind === 'spark') {
        const emoji = new TextDecoder().decode(decode(e.payload));
        if (liveSparks.some(([v]) => v === emoji)) this.spark(emoji);
        return;
      }
      if (e.kind !== 'data') return;
      if (e.seq <= this.last) {
        // Acknowledgement itself could have been lost. A retry is harmless.
        this.heartbeat();
        return;
      }
      const count = e.count ?? 1,
        at = e.part ?? 0;
      if (
        !Number.isInteger(count) ||
        count < 1 ||
        count > 8 ||
        !Number.isInteger(at) ||
        at < 0 ||
        at >= count ||
        e.payload.length > 5800
      )
        return;
      const packet = e.packet || String(e.seq);
      const old = this.parts.get(packet);
      if (old && (old.count !== count || old.seq !== e.seq)) return;
      if (!old && this.parts.size >= 12) this.parts.delete(this.parts.keys().next().value!);
      const partial = old ?? { seq: e.seq, count, slots: [] };
      partial.slots[at] = e.payload;
      this.parts.set(packet, partial);
      if (partial.slots.filter(Boolean).length !== count) return;
      this.parts.delete(packet);
      const data = decode(partial.slots.join(''));
      const opened = await crypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: data.slice(0, 12),
          additionalData: bytes(this.sid + this.peer + e.seq),
        },
        remote.key,
        data.slice(12),
      );
      if (this.stopped || !this.available || this.remote !== remote || e.seq <= this.last) return;
      this.last = e.seq;
      this.heard = now();
      this.effective = true;
      for (const [key, part] of this.parts) if (part.seq <= this.last) this.parts.delete(key);
      this.preview(new TextDecoder().decode(opened));
      this.report();
      this.heartbeat();
    } catch {
      // Never render corrupt, incomplete or obsolete encrypted packets.
    }
  }
}
