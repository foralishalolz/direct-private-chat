import { Gem } from './GlassEmoji';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Radio, X } from 'lucide-react';
import type { DraftFrame, Consent } from '@/lib/model';
import { useApp } from './store';

import { request } from './api';

const encode = (data: Uint8Array) => btoa(String.fromCharCode(...data));
const decode = (text: string) => Uint8Array.from(atob(text), (v) => v.charCodeAt(0));
const monotonic = () => performance.now();
const params = { name: 'ECDH', namedCurve: 'P-256' };
const asBytes = (text: string) => new TextEncoder().encode(text);
type Link = {
  sid: string;
  pair?: CryptoKeyPair;
  pub?: string;
  parts: Map<number, string[]>;
  text?: string;
  lastSent?: number;
  privateDraft: boolean;
  epoch: number;
  key?: CryptoKey;
  remote?: string;
  seq: number;
  last: number;
  heard: number;
  out?: string;
  timer?: ReturnType<typeof setTimeout>;
  inflight: number;
};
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
// Consent survives navigation. Keys and unsent text belong to this visible chat only.
export function useLiveMode(peer: string, occupied: boolean, disabled: boolean) {
  const { user, streaming, displayName, toast, allowed, room, setConsent, poll, buzz } = useApp();
  const vote = room(peer).consent;
  const sid = vote?.accepted ? vote.sid : '';
  const [confirm, ask] = useState(false),
    [preview, display] = useState(''),
    [connected, connect] = useState(false);
  const pendingKey = 'bitchat:stop:' + user.id + ':' + peer;
  const [pendingEnd, stop] = useState(() => {
    try {
      return sessionStorage.getItem(pendingKey) || '';
    } catch {
      return '';
    }
  });
  const ending = !!sid && sid === pendingEnd;
  const [privateDraft, protect] = useState(false),
    [busy, wait] = useState(false);
  const [spark, show] = useState<{ emoji: string; own: boolean; at: number }>();
  const ref = useRef<Link | null>(null);
  const label = displayName(peer);
  const active = !!sid;
  const state = active ? 'live' : vote ? (vote.by === peer ? 'offer' : 'waiting') : confirm ? 'confirm' : 'off';
  const post = (l: Link, kind: DraftFrame['kind'], payload = '', seq = 0) =>
    request('live', { op: 'draft', owner: user.id, peer, sid: l.sid, seq, kind, payload }, AbortSignal.timeout(5000));
  function pause() {
    const l = ref.current;
    ref.current = null;
    if (l) {
      clearTimeout(l.timer);
      void post(l, 'pause', l.pub).catch(() => {});
    }
    connect(false);
    display('');
    show(undefined);
  }
  async function decide(intent: 'invite' | 'accept' | 'end') {
    if (busy) return;
    if (intent === 'end' && !vote) {
      ask(false);
      return;
    }
    if (intent !== 'end') {
      if (occupied) {
        toast('Clear your draft before starting Live Mode.');
        return;
      }
      if (!allowed('Messages')) return;
      if (!crypto.subtle) {
        toast('Use a secure browser for Live Mode.');
        return;
      }
    } else {
      if (sid) {
        stop(sid);
        try {
          sessionStorage.setItem(pendingKey, sid);
        } catch {}
      }
      pause();
    }
    wait(true);
    try {
      const result = await request<{ consent: Consent | null }>(
        'live',
        { op: 'consent', owner: user.id, intent, peer, sid: vote?.sid ?? crypto.randomUUID() },
        AbortSignal.timeout(9000),
      );
      if (intent === 'end') {
        stop('');
        try {
          sessionStorage.removeItem(pendingKey);
        } catch {}
      }
      setConsent(peer, result.consent);
      ask(false);
    } catch {
      toast(
        intent === 'end'
          ? 'Sharing paused. Reconnect to confirm ending Live Mode.'
          : 'Could not update Live Mode. Reconnect and retry.',
      );
      void poll();
    } finally {
      wait(false);
    }
  }
  function pump(l: Link) {
    if (l !== ref.current || !l.key || l.inflight >= 2 || l.timer || l.out === undefined) return;
    l.timer = setTimeout(
      async () => {
        l.timer = undefined;
        if (ref.current !== l || !l.key || l.out === undefined || document.hidden) return;
        const seq = ++l.seq,
          body = l.out;
        l.out = undefined;
        l.inflight++;
        try {
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const bytes = new Uint8Array(
            await crypto.subtle.encrypt(
              { name: 'AES-GCM', iv, additionalData: asBytes(l.sid + user.id + seq) },
              l.key,
              asBytes(body),
            ),
          );
          if (ref.current === l && !document.hidden)
            await post(l, 'data', encode(new Uint8Array([...iv, ...bytes])), seq);
          l.lastSent = monotonic();
        } catch {
          if (l === ref.current && seq === l.seq && l.out === undefined) l.lastSent = 0;
        } finally {
          l.inflight--;
          pump(l);
        }
      },
      l.out ? 18 : 0,
    );
  }
  function share(value: string) {
    const l = ref.current;
    if (!l || l.sid !== sid || disabled || document.hidden) return;
    if (l.privateDraft) {
      if (value) return;
      l.privateDraft = false;
      protect(false);
    }
    l.text = value;
    l.out = value;
    pump(l);
  }
  function flash(emoji: string, own: boolean) {
    show({ emoji, own, at: monotonic() });
    if (!own) buzz(35);
  }
  function sendSpark(emoji: string) {
    const l = ref.current;
    if (!l?.key || !connected || disabled || document.hidden) return;
    flash(emoji, true);
    void post(l, 'spark', encode(asBytes(emoji))).catch(() => toast('Reconnecting…'));
  }
  const receive = useEffectEvent(async (e: DraftFrame) => {
    const l = ref.current;
    if (!l || e.by !== peer || e.sid !== l.sid || sid !== l.sid || disabled || document.hidden) return;
    try {
      if (e.kind === 'pause') {
        if (l.remote !== e.payload) return;
        l.key = undefined;
        l.remote = undefined;
        l.epoch++;
        display('');
        connect(false);
        return;
      }
      if ((e.kind === 'hello' || e.kind === 'ack') && l.pair && l.pub) {
        if (e.payload !== l.remote) {
          const epoch = ++l.epoch;
          const key = await exchange(l.pair, e.payload);
          if (l !== ref.current || epoch !== l.epoch) return;
          l.remote = e.payload;
          l.key = key;
          l.last = 0;
          l.parts.clear();
          display('');
          l.out = l.text;
        }
        l.heard = monotonic();
        connect(true);
        if (e.kind === 'hello') await post(l, 'ack', l.pub);
        pump(l);
        return;
      }
      if (!l.key) return;
      if (e.kind === 'ping') {
        if (e.payload !== l.remote) return;
        l.heard = monotonic();
        connect(true);
        if (e.seq < l.seq && l.text !== undefined && !l.inflight) {
          l.out = l.text;
          pump(l);
        }
        return;
      }
      if (e.kind === 'spark') {
        const emoji = new TextDecoder().decode(decode(e.payload));
        if (['💗', '🫂', '💋'].includes(emoji)) flash(emoji, false);
        return;
      }
      if (e.kind !== 'data' || e.seq <= l.last) return;
      const parts = l.parts.get(e.seq) ?? [];
      parts[e.part ?? 0] = e.payload;
      if (l.parts.size > 10) l.parts.clear();
      l.parts.set(e.seq, parts);
      if (parts.filter(Boolean).length !== (e.count ?? 1)) return;
      const packet = decode(parts.join('')),
        key = l.key;
      l.parts.delete(e.seq);
      const data = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: packet.slice(0, 12), additionalData: asBytes(l.sid + peer + e.seq) },
        key,
        packet.slice(12),
      );
      if (l !== ref.current || l.key !== key || e.seq <= l.last || document.hidden) return;
      l.heard = monotonic();
      l.last = e.seq;
      display(new TextDecoder().decode(data));
      connect(true);
    } catch {
      /* An old key or partial frame will be superseded by a fresh snapshot. */
    }
  });
  const enter = useEffectEvent(async () => {
    if (!sid || disabled || document.hidden || !streaming || !crypto.subtle || ref.current) return;
    const l: Link = {
      sid,
      last: 0,
      seq: 0,
      heard: monotonic(),
      inflight: 0,
      epoch: 0,
      parts: new Map(),
      privateDraft: occupied,
    };
    ref.current = l;
    protect(occupied);
    ask(false);
    try {
      const pair = await crypto.subtle.generateKey(params, true, ['deriveKey']);
      const pub = encode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
      if (ref.current !== l) return;
      l.pair = pair;
      l.pub = pub;
      await post(l, 'hello', pub);
    } catch {
      if (!l.pub && ref.current === l) ref.current = null;
    }
  });
  const leave = useEffectEvent(pause);
  const heartbeat = useEffectEvent(() => {
    const l = ref.current;
    if (!l || !l.pub || document.hidden) return;
    if (l.key && monotonic() - l.heard > 8500) {
      l.key = undefined;
      l.remote = undefined;
      l.epoch++;
      connect(false);
      display('');
    }
    if (l.key && l.text !== undefined && !l.inflight && l.lastSent === 0) {
      l.out = l.text;
      pump(l);
    }
    void post(l, l.key ? 'ping' : 'hello', l.pub, l.last).catch(() => {});
  });
  useEffect(() => {
    if (!sid || disabled || !streaming || ending) return;
    const on = (e: Event) => void receive((e as CustomEvent<DraftFrame>).detail);
    const hide = () => leave();
    const resume = () => {
      if (document.hidden) leave();
      else void enter();
    };
    window.addEventListener('bc:draft', on);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', resume);
    const timer = setInterval(heartbeat, 2600);
    void enter();
    return () => {
      clearInterval(timer);
      window.removeEventListener('bc:draft', on);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', resume);
      leave();
    };
  }, [peer, sid, disabled, streaming, ending]);
  const retryEnd = useEffectEvent(() => {
    if (ending && !busy && navigator.onLine) void decide('end');
  });
  useEffect(() => {
    if (!ending) return;
    const retry = () => retryEnd();
    const timer = setInterval(retry, 5000);
    window.addEventListener('online', retry);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', retry);
    };
  }, [ending]);
  useEffect(() => {
    if (!spark) return;
    const t = setTimeout(() => show(undefined), 2200);
    return () => clearTimeout(t);
  }, [spark]);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = bottom.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [preview]);
  const button = (
    <button
      className="live-switch glass"
      aria-label="Live Mode"
      title="Live Mode"
      aria-pressed={state !== 'off'}
      disabled={busy}
      onClick={() => (state === 'off' ? ask(true) : void decide('end'))}
    >
      <Radio size={19} />
    </button>
  );
  const bubble =
    active && connected && !disabled ? (
      <div className="live-inline">
        <div ref={bottom} className="live-preview">
          <strong>{label}</strong> {preview || <i>Waiting for text…</i>}
        </div>
      </div>
    ) : null;
  const bar =
    state === 'off' ? null : (
      <section className={'live-mode glass ' + state}>
        {spark && (
          <div key={spark.at} className="live-spark" role="status">
            <span>
              <Gem glyph={spark.emoji} />
            </span>
            {spark.own ? 'You' : label}
          </div>
        )}
        <header>
          <Radio size={16} />
          <b>
            {active
              ? ending
                ? 'Ending · Sharing paused'
                : disabled
                  ? 'Live · Paused'
                  : !streaming
                    ? 'Live · Reconnecting'
                    : !connected
                      ? 'Live · Waiting for ' + label
                      : privateDraft
                        ? 'Clear draft to share'
                        : 'Live · Sharing drafts'
              : state === 'offer'
                ? label + ' invited you'
                : state === 'waiting'
                  ? 'Waiting for ' + label
                  : 'Live Mode'}
          </b>
          {active && connected && !disabled && (
            <div className="live-sparks">
              {['💗', '🫂', '💋'].map((emoji, i) => (
                <button
                  key={emoji}
                  aria-label={['Send heartbeat', 'Send hug', 'Send kiss'][i]}
                  onClick={() => sendSpark(emoji)}
                >
                  <Gem glyph={emoji} />
                </button>
              ))}
            </div>
          )}
          <button
            disabled={busy}
            aria-label={active ? 'End Live Mode' : 'Cancel Live Mode'}
            onClick={() => void decide('end')}
          >
            {active ? 'End' : <X size={17} />}
          </button>
        </header>
        {!active && state !== 'waiting' && (
          <>
            <p>
              You’ll both see unsent text, edits and deletions while this chat is open. Sharing resumes when you return,
              until either of you ends it. Drafts aren’t saved.
            </p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => void decide(state === 'offer' ? 'accept' : 'invite')}
            >
              {state === 'offer' ? 'Join Live Mode' : 'Invite to Live Mode'}
            </button>
          </>
        )}
      </section>
    );
  return { active, share, bar, bubble, button };
}
