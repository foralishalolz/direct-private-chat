import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Radio, X } from 'lucide-react';
import type { DraftFrame } from '@/lib/model';
import { useApp } from './store';
import { takeInvite } from './stream';
import { request } from './api';

const encode = (data: Uint8Array) => btoa(String.fromCharCode(...data));
const decode = (text: string) => Uint8Array.from(atob(text), (v) => v.charCodeAt(0));
const params = { name: 'ECDH', namedCurve: 'P-256' };
const asBytes = (text: string) => new TextEncoder().encode(text);
type State = 'off' | 'confirm' | 'waiting' | 'offer' | 'live';
type Link = {
  sid: string;
  pair?: CryptoKeyPair;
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
// A fresh pair of keys per invitation. Only the two consenting tabs can decode these frames.
// Nothing in this hook is added to message history, push notifications or draft storage.
export function useLiveMode(peer: string, occupied: boolean, disabled: boolean) {
  const { user, streaming, people, toast, allowed } = useApp();
  const [state, change] = useState<State>('off'),
    [preview, display] = useState('');
  const ref = useRef<Link | null>(null),
    starting = useRef(false);
  const label = people[peer]?.name;
  function post(link: Link, kind: DraftFrame['kind'], payload = '', seq = 0) {
    return request('live', { op: 'draft', peer, sid: link.sid, seq, kind, payload });
  }
  function reset(reason = '') {
    const l = ref.current;
    ref.current = null;
    starting.current = false;
    if (l) {
      clearTimeout(l.timer);
      void post(l, 'end').catch(() => {});
    }
    change('off');
    display('');
    if (reason) toast(reason);
  }
  async function begin(accept = false) {
    if (starting.current) return;
    if (occupied) {
      toast('Start with an empty message box to keep existing drafts private.');
      return;
    }
    if (!streaming || !crypto.subtle) {
      toast('Reconnect to use Live Mode.');
      return;
    }
    if (!allowed('Messages')) return;
    const l: Link = accept
      ? ref.current!
      : { sid: crypto.randomUUID(), last: 0, seq: 0, heard: Date.now(), inflight: 0 };
    if (!l) return;
    starting.current = true;
    ref.current = l;
    try {
      const pair = await crypto.subtle.generateKey(params, true, ['deriveKey']);
      const pub = encode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
      l.pair = pair;
      if (accept) l.key = await exchange(pair, l.remote!);
      if (ref.current !== l) return;
      change(accept ? 'live' : 'waiting');
      await post(l, accept ? 'accept' : 'offer', pub);
    } catch {
      if (ref.current === l) reset('Could not start Live Mode.');
    } finally {
      starting.current = false;
    }
  }
  function pump(l: Link) {
    if (l !== ref.current || !l.key || l.inflight >= 2 || l.timer || l.out === undefined) return;
    l.timer = setTimeout(
      async () => {
        l.timer = undefined;
        if (l !== ref.current || !l.key || l.out === undefined) return;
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
          if (ref.current === l) await post(l, 'data', encode(new Uint8Array([...iv, ...bytes])), seq);
        } catch {
          if (ref.current === l) reset('Live Mode disconnected.');
        } finally {
          l.inflight--;
          pump(l);
        }
      },
      l.out ? 55 : 0,
    );
  }
  function share(value: string) {
    const l = ref.current;
    if (!l?.key || state !== 'live' || disabled || document.hidden) return;
    const chars = Array.from(value);
    l.out = chars.length > 1200 ? '…' + chars.slice(-1200).join('') : value;
    pump(l);
  }
  const receive = useEffectEvent(async (e: DraftFrame) => {
    if (e.by !== peer || document.hidden || disabled || !streaming) return;
    const l = ref.current;
    if (e.kind === 'offer' && !l && e.payload && state === 'off') {
      ref.current = { sid: e.sid, remote: e.payload, seq: 0, last: 0, heard: Date.now(), inflight: 0 };
      change('offer');
      return;
    }
    if (!l || l.sid !== e.sid) return;
    if (e.kind === 'end') {
      ref.current = null;
      clearTimeout(l.timer);
      reset(state === 'live' ? 'Live Mode ended.' : 'Invitation closed.');
      return;
    }
    try {
      if (e.kind === 'accept' && state === 'waiting' && l.pair && !l.key) {
        const k = await exchange(l.pair, e.payload);
        if (ref.current !== l) return;
        if (occupied) {
          reset('Start again with an empty message box.');
          return;
        }
        l.key = k;
        l.heard = Date.now();
        change('live');
        return;
      }
      if (!l.key) return;
      if (e.kind === 'ping') {
        l.heard = Date.now();
        return;
      }
      if (e.kind !== 'data' || e.seq <= l.last) return;
      const packet = decode(e.payload);
      const result = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: packet.slice(0, 12), additionalData: asBytes(l.sid + peer + e.seq) },
        l.key,
        packet.slice(12),
      );
      if (ref.current !== l || e.seq <= l.last) return;
      l.heard = Date.now();
      l.last = e.seq;
      display(new TextDecoder().decode(result));
    } catch {
      /* Ignore late or invalid frames. */
    }
  });
  useEffect(() => {
    if (!streaming || disabled) return;
    const t = setTimeout(() => {
      const offer = takeInvite(peer);
      if (offer) void receive(offer);
    }, 50);
    return () => clearTimeout(t);
  }, [streaming, disabled, peer]);
  const end = useEffectEvent(() => reset());
  const heartbeat = useEffectEvent(() => {
    const l = ref.current;
    if (!l) return;
    if (Date.now() - l.heard > (l.key ? 14000 : 35000)) {
      reset('Live Mode timed out.');
      return;
    }
    if (l.key)
      void post(l, 'ping').catch(() => {
        if (ref.current === l) reset('Live Mode disconnected.');
      });
  });
  useEffect(() => {
    const on = (e: Event) => void receive((e as CustomEvent<DraftFrame>).detail);
    const leave = () => end(),
      hide = () => {
        if (document.hidden) leave();
      };
    window.addEventListener('bc:draft', on);
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hide);
    const interval = setInterval(heartbeat, 4000);
    return () => {
      clearInterval(interval);
      window.removeEventListener('bc:draft', on);
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hide);
      leave();
    };
  }, [peer]);
  useEffect(() => {
    if (disabled || !streaming) {
      const t = setTimeout(() => end(), 0);
      return () => clearTimeout(t);
    }
  }, [disabled, streaming]);
  const active = state === 'live';
  const button = (
    <button
      className="live-switch glass"
      aria-label="Live Mode"
      title="Live Mode"
      aria-pressed={state !== 'off'}
      onClick={() => (state !== 'off' ? reset() : !streaming ? toast('Connecting to Live Mode…') : change('confirm'))}
    >
      <Radio size={19} />
    </button>
  );
  const bar =
    state === 'off' ? null : (
      <section className={'live-mode glass ' + state}>
        <header>
          <Radio size={16} />
          <b>
            {active
              ? 'Live · Sharing drafts'
              : state === 'offer'
                ? label + ' invited you'
                : state === 'waiting'
                  ? 'Waiting for ' + label
                  : 'Live Mode'}
          </b>
          <button aria-label={active ? 'End Live Mode' : 'Cancel Live Mode'} onClick={() => reset()}>
            {active ? 'End' : <X size={17} />}
          </button>
        </header>
        {active ? (
          <div className="live-preview">
            <strong>{label}</strong> {preview || <i>Waiting for text…</i>}
          </div>
        ) : (
          state !== 'waiting' && (
            <>
              <p>
                You’ll both see unsent text, edits and deletions. Only sent messages stay in chat. Leaving ends sharing.
              </p>
              <button className="primary" onClick={() => begin(state === 'offer')}>
                {state === 'offer' ? 'Join Live Mode' : 'Invite to Live Mode'}
              </button>
            </>
          )
        )}
      </section>
    );
  return { active, share, bar, button, reset };
}
