import { useEffect, useRef, useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { request } from './api';
import { useApp } from './store';
import { Sheet } from './UI';
const encoder = new TextEncoder();
const encode = (data: Uint8Array) => btoa(String.fromCharCode(...data));
const decode = (data: string) => Uint8Array.from(atob(data), (x) => x.charCodeAt(0));
async function derive(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode('bc/1/' + salt), iterations: 600000 },
    key,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export function Private({ peer, close }: { peer: string; close: () => void }) {
  const { user, people, streaming } = useApp();
  const [key, unlock] = useState<CryptoKey>(),
    [pass, type] = useState(''),
    [body, write] = useState(''),
    [ready, connect] = useState(false),
    [waiting, busy] = useState(false),
    [problem, issue] = useState('');
  const [items, set] = useState<{ mine: boolean; text: string }[]>([]);
  const view = useRef<HTMLDivElement>(null),
    seen = useRef(new Set<string>());
  const pair = [peer, user.id].sort().join('/');
  async function relay(k: CryptoKey, kind: string, text = '') {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const content = encoder.encode(JSON.stringify({ kind, text, at: Date.now() }));
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(user.id) },
      k,
      content,
    );
    await request('social', {
      op: 'sealed',
      peer,
      packet: encode(new Uint8Array([...iv, ...new Uint8Array(ciphertext)])),
    });
  }
  const send = useRef(relay);
  useEffect(() => {
    send.current = relay;
  });
  useEffect(() => {
    if (!key) return;
    let alive = true,
      last = 0;
    async function receive(e: Event) {
      const { by, packet } = (e as CustomEvent).detail;
      if (by !== peer || seen.current.has(packet)) return;
      try {
        const bytes = decode(packet),
          data = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: encoder.encode(peer) },
            key!,
            bytes.slice(12),
          );
        const m = JSON.parse(new TextDecoder().decode(data));
        if (!alive || Math.abs(Date.now() - m.at) > 60000) return;
        seen.current.add(packet);
        if (seen.current.size > 150) seen.current.delete(seen.current.values().next().value!);
        last = Date.now();
        connect(m.kind !== 'bye');
        issue('');
        if (m.kind === 'hello') await send.current(key!, 'ack');
        if (m.kind === 'message') set((old) => [...old.slice(-99), { mine: false, text: m.text }]);
      } catch {
        issue('Check that you both entered the same passphrase.');
      }
    }
    const ping = () => {
      if (Date.now() - last > 20000) connect(false);
      void send.current(key, 'hello').catch(() => issue('Reconnect to continue.'));
    };
    const lock = () => {
      if (document.hidden) {
        unlock(undefined);
        set([]);
        connect(false);
        write('');
        type('');
      }
    };
    ping();
    const t = setInterval(ping, 8000);
    window.addEventListener('bc:sealed', receive);
    document.addEventListener('visibilitychange', lock);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener('bc:sealed', receive);
      document.removeEventListener('visibilitychange', lock);
      void send.current(key, 'bye').catch(() => {});
    };
  }, [key, peer, streaming]);
  useEffect(() => {
    view.current?.scrollTo(0, view.current.scrollHeight);
  }, [items]);
  return (
    <Sheet title="Private chat" close={close}>
      <div className="notebook private-chat">
        <LockKeyhole size={32} />
        <strong>{people[peer]?.name}</strong>
        <p className="helper">
          Both people must open this chat and enter the same secret phrase. Messages are encrypted on this
          device, relayed live and cleared when you leave or hide the app. No history or offline delivery.
        </p>
        {problem && <p role="alert">{problem}</p>}
        {!key ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              busy(true);
              try {
                unlock(await derive(pass, pair));
                type('');
                issue('');
              } catch {
                issue('Encryption unavailable.');
              } finally {
                busy(false);
              }
            }}
          >
            <input
              autoComplete="off"
              type="password"
              minLength={12}
              maxLength={200}
              required
              placeholder="Shared passphrase · 12+ characters"
              value={pass}
              onChange={(e) => type(e.target.value)}
            />
            <button className="primary" disabled={waiting}>
              Unlock
            </button>
          </form>
        ) : (
          <>
            <small>
              {!streaming
                ? 'Connecting…'
                : ready
                  ? 'Connected · Encrypted'
                  : 'Waiting for matching passphrase…'}
            </small>
            <div ref={view} className="past-list scroll">
              {items.map((m, i) => (
                <article key={i} className={m.mine ? 'mine' : ''}>
                  <p>{m.text}</p>
                </article>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!ready || !streaming || !body.trim() || waiting) return;
                busy(true);
                try {
                  await relay(key, 'message', body);
                  set((old) => [...old.slice(-99), { mine: true, text: body }]);
                  write('');
                } catch {
                  issue('Message could not be sent.');
                } finally {
                  busy(false);
                }
              }}
            >
              <input
                autoComplete="off"
                spellCheck={false}
                placeholder="Private message"
                maxLength={700}
                value={body}
                onChange={(e) => write(e.target.value)}
              />
              <button className="primary" disabled={!ready || !streaming || waiting}>
                Send privately
              </button>
            </form>
            <button onClick={close}>Lock and clear</button>
          </>
        )}
      </div>
    </Sheet>
  );
}
