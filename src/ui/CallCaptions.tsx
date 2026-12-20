import { X } from './symbols';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Captions, ArrowUp } from 'lucide-react';
import { uid } from '@/lib/model';
import { useApp } from './store';

type Session = { id: string; state: 'offer' | 'waiting' | 'live' };
type Line = { mine: boolean; text: string; final: boolean };
type Speech = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  abort: () => void;
  onresult: (event: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
};
function recognizer() {
  const w = window as Window & { SpeechRecognition?: new () => Speech; webkitSpeechRecognition?: new () => Speech };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

// Each device can opt in to caption its OWN mic only. Never send text through
// the message queue, analytics, call history, or the signalling endpoint.
export function useCallCaptions(available: boolean, muted: boolean) {
  const { toast } = useApp();
  const [channel, attach] = useState<RTCDataChannel>();
  const wire = useRef<RTCDataChannel | null>(null),
    current = useRef<Session | undefined>(undefined);
  const [session, setSession] = useState<Session>(),
    [lines, write] = useState<Line[]>([]),
    [language, choose] = useState(navigator.language || 'en-US'),
    [issue, fail] = useState(''),
    [attempt, retry] = useState(0);
  const [setup, show] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);
  const paused = muted || hidden;
  function change(next?: Session) {
    current.current = next;
    setSession(next);
  }
  function send(id: string, op: string, text = '', final = false) {
    const ch = wire.current;
    if (!ch || ch.readyState !== 'open' || ch.bufferedAmount > 128000) return false;
    try {
      ch.send(JSON.stringify({ captions: 1, id, op, text, final }));
      return true;
    } catch {
      return false;
    }
  }
  function stop(notify = true) {
    if (current.current && notify) send(current.current.id, 'stop');
    change();
    write([]);
    fail('');
    show(false);
  }
  function put(line: Line) {
    write((prev) => {
      const list = prev.filter((v) => v.mine !== line.mine || v.final);
      if (line.text) list.push(line);
      return list.slice(-40);
    });
  }
  function start() {
    const incoming = current.current?.state === 'offer';
    if (!available || (current.current && !incoming)) return;
    const id = current.current?.id || uid();
    if (!send(id, incoming ? 'accept' : 'ask')) {
      stop(false);
      toast('Reconnect the call first.');
      return;
    }
    show(false);
    change({ id, state: incoming ? 'live' : 'waiting' });
  }
  const receive = useEffectEvent((event: MessageEvent) => {
    if (event.target !== wire.current || typeof event.data !== 'string' || event.data.length > 3000) return;
    let packet;
    try {
      packet = JSON.parse(event.data);
    } catch {
      return;
    }
    if (packet?.captions !== 1 || typeof packet.id !== 'string' || !/^[-a-f0-9]{36}$/.test(packet.id)) return;
    const { id, op, text, final } = packet,
      s = current.current;
    if (op === 'ask') {
      if (!available || s) {
        send(id, 'stop');
        return;
      }
      show(false);
      change({ id, state: 'offer' });
      return;
    }
    if (!s || id !== s.id) return;
    if (op === 'stop') {
      stop(false);
      toast(s.state === 'waiting' ? 'Caption invite closed' : 'Captions ended');
      return;
    }
    if (op === 'accept' && s.state === 'waiting' && available) change({ id, state: 'live' });
    if (
      op === 'line' &&
      s.state === 'live' &&
      available &&
      typeof text === 'string' &&
      text.length <= 600 &&
      typeof final === 'boolean'
    )
      put({ mine: false, text, final });
  });
  const disconnected = useEffectEvent(() => stop(false));
  useEffect(() => {
    if (!channel) return;
    wire.current = channel;
    const closed = () => {
      wire.current = null;
      disconnected();
    };
    channel.addEventListener('message', receive);
    channel.addEventListener('close', closed);
    return () => {
      channel.removeEventListener('message', receive);
      channel.removeEventListener('close', closed);
      wire.current = null;
    };
  }, [channel]);
  const closeSession = useEffectEvent(() => stop());
  useEffect(() => {
    if (!available) {
      const clean = setTimeout(() => closeSession(), 0);
      return () => clearTimeout(clean);
    }
    if (!session || session.state === 'live') return;
    const timer = setTimeout(() => closeSession(), 35000);
    return () => clearTimeout(timer);
  }, [available, session]);
  function publish(text: string, final: boolean) {
    const s = current.current;
    if (!s || s.state !== 'live' || !available || paused) return false;
    const clipped = text.trim().slice(0, 600);
    if (!send(s.id, 'line', clipped, final)) {
      stop();
      toast('Captions disconnected.');
      return false;
    }
    put({ mine: true, text: clipped, final });
    return true;
  }
  const emit = useEffectEvent(publish);
  useEffect(() => {
    if (!available || paused || session?.state !== 'live') return;
    const Engine = recognizer();
    if (!Engine || language === 'type') return;
    let active = true,
      failed = false,
      restarts = 0,
      timer: ReturnType<typeof setTimeout>;
    let speech: Speech | undefined;
    function error(message: string) {
      failed = true;
      fail(message);
    }
    function run() {
      if (!active || !Engine || failed) return;
      try {
        const instance = new Engine();
        speech = instance;
        instance.lang = language;
        instance.continuous = true;
        instance.interimResults = true;
        const since = performance.now();
        instance.onresult = (e) => {
          if (!active || failed || instance !== speech) return;
          restarts = 0;
          let partial = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const item = e.results[i];
            if (item.isFinal) emit(item[0].transcript, true);
            else partial += item[0].transcript;
          }
          if (partial) emit(partial, false);
        };
        instance.onerror = (e) => {
          if (!active || instance !== speech || e.error === 'no-speech') return;
          error(e.error === 'not-allowed' ? 'Speech permission denied.' : 'Speech unavailable. Type below.');
        };
        instance.onend = () => {
          if (!active || failed || instance !== speech) return;
          if (performance.now() - since > 7000) restarts = 0;
          if (++restarts > 3) {
            error('Speech paused. Type below.');
            return;
          }
          timer = setTimeout(run, 320 * restarts);
        };
        instance.start();
      } catch {
        error('Speech unavailable. Type below.');
      }
    }
    run();
    return () => {
      active = false;
      clearTimeout(timer);
      try {
        speech?.abort();
      } catch {}
    };
  }, [available, session, paused, language, attempt]);
  return {
    session,
    lines,
    setup,
    show,
    start,
    stop,
    attach,
    issue,
    language,
    choose,
    paused,
    publish,
    again: () => {
      fail('');
      retry((v) => v + 1);
    },
  };
}

export function Transcript({ cc, name }: { cc: ReturnType<typeof useCallCaptions>; name: string }) {
  const [text, type] = useState('');
  const log = useRef<HTMLDivElement>(null),
    follow = useRef(true);
  useEffect(() => {
    const node = log.current;
    if (node && follow.current) node.scrollTop = node.scrollHeight;
  }, [cc.lines]);
  const support = !!recognizer(),
    state = cc.session?.state;
  const languages = Array.from(
    new Set(
      [navigator.language, 'en-US', 'en-IN', 'hi-IN', 'bn-IN', 'ur-PK', 'es-ES', 'fr-FR', 'de-DE', 'ja-JP'].filter(
        Boolean,
      ),
    ),
  );
  if (!cc.setup && !state) return null;
  return (
    <section className="call-transcript" aria-label="Live transcript">
      <header>
        <Captions size={21} />
        Live captions
        <button aria-label="Close captions" onClick={() => cc.stop()}>
          <X size={18} />
        </button>
      </header>
      {state === 'live' ? (
        <>
          <div
            className="transcript-lines"
            ref={log}
            role="log"
            aria-live="polite"
            onScroll={(e) => {
              const n = e.currentTarget;
              follow.current = n.scrollHeight - n.scrollTop - n.clientHeight < 45;
            }}
          >
            {!cc.lines.length && (
              <span>
                {cc.paused ? 'Paused' : cc.language === 'type' || !support || cc.issue ? 'Ready' : 'Listening…'}
              </span>
            )}
            {cc.lines.map((v, i) => (
              <p key={i} className={v.final ? '' : 'partial'}>
                <small>{v.mine ? 'You' : name}</small>
                {v.text}
              </p>
            ))}
          </div>
          {cc.paused ? (
            <small>Microphone paused</small>
          ) : (
            <>
              {cc.issue && (
                <button className="caption-retry" onClick={cc.again}>
                  {cc.issue} Retry
                </button>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (text.trim() && cc.publish(text, true)) type('');
                }}
              >
                <input
                  aria-label="Type a caption"
                  placeholder="Type a caption"
                  maxLength={500}
                  value={text}
                  onChange={(e) => type(e.target.value)}
                />
                <button aria-label="Send caption" disabled={!text.trim()}>
                  <ArrowUp size={18} />
                </button>
              </form>
            </>
          )}
        </>
      ) : state === 'waiting' ? (
        <p>Waiting for {name} to join…</p>
      ) : (
        <div className="caption-opt">
          <b>{state === 'offer' ? name + ' invited you to use captions' : 'Share captions with ' + name + '?'}</b>
          <p>
            Both of you see captions. BitChat doesn’t save them.{' '}
            {support && cc.language !== 'type'
              ? 'Your browser may send microphone audio to its speech service.'
              : 'Type to share your words.'}
          </p>
          {support && (
            <select aria-label="Caption language" value={cc.language} onChange={(e) => cc.choose(e.target.value)}>
              {languages.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
              <option value="type">Type only</option>
            </select>
          )}
          <button onClick={cc.start}>{state === 'offer' ? 'Join captions' : 'Invite to captions'}</button>
        </div>
      )}
    </section>
  );
}
