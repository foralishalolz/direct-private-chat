import { X } from './symbols';
import { Gem, RichEmoji } from './GlassEmoji';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Radio, Pause, Play, ChevronDown, ChevronUp } from 'lucide-react';
import type { DraftFrame, Consent } from '@/lib/model';
import { useApp } from './store';
import { LiveDraftLink, liveSparks } from './live-drafts';
import { ApiError, request, wait as sleep } from './api';

// Consent belongs to the conversation. Only the visible composer owns the
// temporary keys. Restored local text is private until explicitly shared.
export function useLiveMode(peer: string, draft: string, occupied: boolean, disabled: boolean) {
  const { user, streaming, displayName, toast, allowed, room, setConsent, poll, buzz } = useApp();
  const vote = room(peer).consent;
  const sid = vote?.accepted ? vote.sid : '';
  const [confirm, ask] = useState(false),
    [preview, display] = useState(''),
    [linkStatus, status] = useState({ connected: false, pending: false }),
    [paused, pauseSharing] = useState(false),
    [expanded, expand] = useState(false),
    [editing, setEditing] = useState(false);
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
  const link = useRef<LiveDraftLink | null>(null);
  const local = useRef<{ sid: string; private: boolean; text: string } | null>(null);
  const label = displayName(peer);
  const active = !!sid;
  const [backup, setBackup] = useState(false);
  const [stalled, setStalled] = useState(false);
  const available = streaming || backup;
  const connected = available && linkStatus.connected && !disabled && !paused && !ending;
  // Avoid flashing an update or announcing a status change on every keystroke.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!connected || !linkStatus.pending) return;
    const timer = setTimeout(() => setSlow(true), 1100);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [connected, linkStatus.pending]);
  const state = active ? 'live' : vote ? (vote.by === peer ? 'offer' : 'waiting') : confirm ? 'confirm' : 'off';

  function leave() {
    const current = link.current;
    link.current = null;
    current?.close();
    status({ connected: false, pending: false });
    display('');
    expand(false);
    setEditing(false);
    show(undefined);
  }
  function memory() {
    if (local.current?.sid !== sid) local.current = { sid, private: occupied, text: '' };
    return local.current!;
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
      leave();
    }
    const body = { op: 'consent', owner: user.id, intent, peer, sid: vote?.sid ?? crypto.randomUUID() };
    wait(true);
    try {
      const update = () => request<{ consent: Consent | null }>('live', body, AbortSignal.timeout(5200));
      const result = await update().catch(async (e) => {
        // Accept and end are scoped to a specific invitation. Retrying a new
        // invite after an ambiguous response could undo the other person's decline.
        if (
          intent === 'invite' ||
          !navigator.onLine ||
          (e instanceof ApiError && e.status && e.status < 500 && ![408, 429].includes(e.status))
        )
          throw e;
        await sleep(300);
        return update();
      });
      if (intent === 'end') {
        stop('');
        try {
          sessionStorage.removeItem(pendingKey);
        } catch {}
      }
      setConsent(peer, result.consent);
      ask(false);
    } catch (e) {
      if (intent !== 'end')
        toast(e instanceof ApiError && e.status && e.status < 500 ? e.message : 'Check your connection and try again.');

      void poll();
    } finally {
      wait(false);
    }
  }

  function share(value: string) {
    if (!sid || ending) return;
    const data = memory();
    // Text written while paused, editing, or outside the shared view must not
    // be revealed automatically when the live connection returns.
    if (disabled || paused || document.hidden) {
      data.private = !!value;
      data.text = '';
      protect(data.private);
      return;
    }
    if (data.private && value) return;
    if (data.private) {
      data.private = false;
      protect(false);
    }
    data.text = value;
    link.current?.setText(value);
  }

  function flash(emoji: string, own: boolean) {
    show((previous) => ({ emoji, own, at: (previous?.at || 0) + 1 }));
    if (!own) buzz(35);
  }
  function sendSpark(emoji: string) {
    if (connected && link.current?.sendSpark(emoji)) flash(emoji, true);
  }

  const enter = useEffectEvent(() => {
    if (!sid || disabled || paused || ending || document.hidden || !crypto.subtle || link.current) return;
    const data = memory();
    if (draft !== data.text) {
      data.private = !!draft;
      data.text = '';
    }
    protect(data.private);
    ask(false);
    const next = new LiveDraftLink(
      sid,
      user.id,
      peer,
      data.private ? '' : data.text,
      (wire) => request('live', { op: 'draft', owner: user.id, peer, sid, ...wire }, AbortSignal.timeout(3200)),
      (value) => {
        if (link.current === next && !document.hidden) {
          display(value);
          if (!value) expand(false);
        }
      },
      (value) => {
        if (link.current === next) status(value);
      },
      (emoji) => {
        if (link.current === next && !document.hidden) flash(emoji, false);
      },
    );
    link.current = next;
    void next.start(available);
  });
  const receive = useEffectEvent((e: DraftFrame) => {
    if (!disabled && !paused && !ending && !document.hidden) void link.current?.receive(e);
  });
  const exit = useEffectEvent(leave);
  const transport = useEffectEvent(() => {
    link.current?.setAvailable(available);
    if (!link.current) enter();
  });
  const reset = useEffectEvent(() => {
    local.current = null;
    pauseSharing(false);
    protect(false);
  });
  useEffect(() => {
    if (!sid) {
      const timer = setTimeout(reset, 0);
      return () => clearTimeout(timer);
    }
    if (disabled || paused || ending) return;
    const on = (e: Event) => {
      const frame = (e as CustomEvent<DraftFrame>).detail;
      if (frame.by === peer && frame.sid === sid) setStalled(false);
      receive(frame);
    };
    const hide = () => exit();
    const resume = () => {
      if (document.hidden) exit();
      else enter();
    };
    window.addEventListener('bc:draft', on);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', resume);
    enter();
    return () => {
      window.removeEventListener('bc:draft', on);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', resume);
      exit();
    };
  }, [peer, sid, disabled, paused, ending]);
  useEffect(() => {
    transport();
  }, [available]);
  // A proxy may deliver SSE pulses but buffer the draft events. In that
  // case the connection looks healthy even though no peer handshake arrives.
  const waitingForLink = active && !disabled && !ending && !paused && streaming && !linkStatus.connected;
  useEffect(() => {
    // A successful fallback handshake says nothing about SSE. Stay on
    // backup until a real draft frame arrives from that channel.
    if (!waitingForLink && active && streaming) return;
    const t = setTimeout(() => setStalled(waitingForLink), waitingForLink ? 4200 : 0);
    return () => clearTimeout(t);
  }, [waitingForLink, active, streaming]);
  const recover = useEffectEvent(() => void poll());
  useEffect(() => {
    if (!sid || disabled || ending || paused || (streaming && !stalled)) return;
    let stopped = false,
      generation = 0;
    let current: AbortController | undefined;
    async function listen(run: number) {
      let failures = 0;
      while (!stopped && run === generation && !document.hidden && navigator.onLine) {
        const abort = new AbortController();
        current = abort;
        const timeout = setTimeout(() => abort.abort(), 9200);
        setBackup(true);
        try {
          const result = await request<{ frames: DraftFrame[] }>(
            'live',
            {
              op: 'listen',
              owner: user.id,
              peer,
              sid,
            },
            abort.signal,
          );
          if (stopped || generation !== run || document.hidden) return;
          failures = 0;
          for (const frame of result.frames) receive(frame);
        } catch (e) {
          if (stopped || generation !== run) return;
          if (e instanceof ApiError && [401, 403, 409].includes(e.status || 0)) {
            setBackup(false);
            recover();
            return;
          }
          if (++failures > 1) setBackup(false);
          await sleep(Math.min(3600, 220 * 2 ** Math.min(4, failures - 1)));
        } finally {
          clearTimeout(timeout);
        }
      }
    }
    const resume = () => {
      generation++;
      current?.abort();
      if (document.hidden || !navigator.onLine) setBackup(false);
      else void listen(generation);
    };
    const timer = setTimeout(resume, 420);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    window.addEventListener('offline', resume);
    return () => {
      stopped = true;
      clearTimeout(timer);
      current?.abort();
      setBackup(false);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
      window.removeEventListener('offline', resume);
    };
  }, [sid, user.id, peer, disabled, ending, paused, streaming, stalled]);
  const retryEnd = useEffectEvent(() => {
    if (ending && !busy && navigator.onLine) void decide('end');
  });
  useEffect(() => {
    if (!ending) return;
    const retry = () => retryEnd();
    const timer = setInterval(retry, 3500);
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
  const followTail = useRef(true);
  // Only actual changes to the remote draft activate the typing affordance.
  // Stop showing a blinking caret when the other person stops editing.
  useEffect(() => {
    if (!preview) return;
    const start = setTimeout(() => setEditing(true), 0);
    const idle = setTimeout(() => setEditing(false), 1800);
    return () => {
      clearTimeout(start);
      clearTimeout(idle);
    };
  }, [preview]);
  useEffect(() => {
    const box = bottom.current;
    if (box && followTail.current) box.scrollTop = box.scrollHeight;
    if (!preview) followTail.current = true;
  }, [preview, expanded]);
  const button = (
    <button
      className="live-switch glass"
      aria-label="Live Mode"
      title="Live Mode"
      aria-pressed={state !== 'off'}
      data-connection={connected ? 'connected' : active ? 'waiting' : 'off'}
      disabled={busy}
      onClick={() => (state === 'off' ? ask(true) : state === 'confirm' ? ask(false) : void decide('end'))}
    >
      <Radio size={19} />
    </button>
  );
  const bubble =
    active && connected ? (
      <div
        className={'live-inline' + (preview ? ' writing' : '')}
        data-editing={editing}
        data-expanded={expanded}
        aria-hidden={!preview}
      >
        <div className="live-draft-label">
          <span className="live-draft-dot" />
          <span className="live-peer-name">{label}</span>
          <small>{editing ? 'Writing' : 'Draft'}</small>
          {preview.length > 100 && (
            <button
              className="live-expand"
              aria-label={expanded ? 'Collapse live draft' : 'Expand live draft'}
              aria-expanded={expanded}
              onClick={() => {
                followTail.current = false;
                expand(!expanded);
              }}
            >
              {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          )}
        </div>
        <div
          ref={bottom}
          className="live-preview"
          onScroll={(event) => {
            const node = event.currentTarget;
            followTail.current = node.scrollHeight - node.clientHeight - node.scrollTop < 20;
          }}
          tabIndex={preview ? 0 : undefined}
          aria-label="Live draft"
        >
          {preview && <RichEmoji text={preview} />}
        </div>
      </div>
    ) : null;
  const description = active
    ? ending
      ? 'Ending'
      : paused
        ? 'Sharing paused'
        : disabled
          ? 'Paused'
          : !available
            ? 'Reconnecting'
            : !connected
              ? 'Waiting for ' + label
              : privateDraft
                ? 'Private draft'
                : slow && linkStatus.pending
                  ? 'Sharing…'
                  : 'Live together'
    : state === 'offer'
      ? label + ' invited you'
      : state === 'waiting'
        ? 'Waiting for ' + label
        : 'Live Mode';
  const bar =
    state === 'off' ? null : (
      <section className={'live-mode glass ' + state} data-connected={connected} data-paused={paused}>
        {spark && (
          <div key={spark.at} className="live-spark" role="status">
            <span>
              <Gem glyph={spark.emoji} />
            </span>
            {spark.own ? 'You' : label}
          </div>
        )}
        <header>
          <span className="live-state-icon">
            <Radio size={16} />
          </span>
          <div className="live-state-copy" role="status">
            <b>{description}</b>
            {active && draft && !ending && !paused && !disabled && connected && !privateDraft && (
              <small className="live-ack">{linkStatus.pending ? 'Syncing draft' : 'Draft shared'}</small>
            )}
          </div>
          {active && !ending && (
            <div className="live-controls">
              {privateDraft && !paused && !disabled && draft ? (
                <button
                  className="share-restored"
                  aria-label="Share current draft"
                  title="Share current draft"
                  onClick={() => {
                    memory().private = false;
                    protect(false);
                    share(draft);
                  }}
                >
                  Share
                </button>
              ) : (
                connected && (
                  <div className="live-sparks">
                    {liveSparks.map(([emoji, action]) => (
                      <button key={emoji} aria-label={action} onClick={() => sendSpark(emoji)}>
                        <Gem glyph={emoji} />
                      </button>
                    ))}
                  </div>
                )
              )}
              <button
                aria-label={paused ? 'Resume live sharing' : 'Pause live sharing'}
                title={paused ? 'Resume sharing' : 'Pause sharing'}
                onClick={() => {
                  if (!paused) leave();
                  pauseSharing(!paused);
                }}
              >
                {paused ? <Play size={16} /> : <Pause size={16} />}
              </button>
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
  return { active, share, bar, bubble, button, connected, preview };
}
