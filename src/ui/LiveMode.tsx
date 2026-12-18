import { Gem, RichEmoji } from './GlassEmoji';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Radio, X, Pause, Play, CheckCircle2 } from 'lucide-react';
import type { DraftFrame, Consent } from '@/lib/model';
import { useApp } from './store';
import { LiveDraftLink, liveSparks } from './live-drafts';
import { request } from './api';

// Consent belongs to the conversation. Only the visible composer owns the
// temporary keys and local draft; none of that plaintext enters storage.
export function useLiveMode(peer: string, draft: string, occupied: boolean, disabled: boolean) {
  const { user, streaming, displayName, toast, allowed, room, setConsent, poll, buzz } = useApp();
  const vote = room(peer).consent;
  const sid = vote?.accepted ? vote.sid : '';
  const [confirm, ask] = useState(false),
    [preview, display] = useState(''),
    [linkStatus, status] = useState({ connected: false, pending: false }),
    [paused, pauseSharing] = useState(false);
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
  const connected = streaming && linkStatus.connected && !disabled && !paused && !ending;
  const state = active ? 'live' : vote ? (vote.by === peer ? 'offer' : 'waiting') : confirm ? 'confirm' : 'off';

  function leave() {
    const current = link.current;
    link.current = null;
    current?.close();
    status({ connected: false, pending: false });
    display('');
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
      (wire) => request('live', { op: 'draft', owner: user.id, peer, sid, ...wire }, AbortSignal.timeout(4500)),
      (value) => {
        if (link.current === next && !document.hidden) display(value);
      },
      (value) => {
        if (link.current === next) status(value);
      },
      (emoji) => {
        if (link.current === next && !document.hidden) flash(emoji, false);
      },
    );
    link.current = next;
    void next.start(streaming);
  });
  const receive = useEffectEvent((e: DraftFrame) => {
    if (!disabled && !paused && !ending && !document.hidden) void link.current?.receive(e);
  });
  const exit = useEffectEvent(leave);
  const transport = useEffectEvent(() => {
    link.current?.setAvailable(streaming);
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
    const on = (e: Event) => receive((e as CustomEvent<DraftFrame>).detail);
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
  }, [streaming]);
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
      data-connection={connected ? 'connected' : active ? 'waiting' : 'off'}
      disabled={busy}
      onClick={() => (state === 'off' ? ask(true) : state === 'confirm' ? ask(false) : void decide('end'))}
    >
      <Radio size={19} />
    </button>
  );
  const bubble =
    active && connected ? (
      <div className={'live-inline' + (preview ? ' writing' : '')}>
        <div className="live-draft-label">
          <span className="live-draft-dot" /> {label} <small>Live draft</small>
        </div>
        <div ref={bottom} className="live-preview">
          {preview ? <RichEmoji text={preview} /> : <i>Waiting for text…</i>}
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
          : !streaming
            ? 'Reconnecting'
            : !connected
              ? 'Waiting for ' + label
              : privateDraft
                ? 'Clear draft to share'
                : linkStatus.pending
                  ? 'Sharing drafts'
                  : 'Synced'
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
            {connected && !linkStatus.pending && !privateDraft ? <CheckCircle2 size={15} /> : <Radio size={16} />}
          </span>
          <div className="live-state-copy" role="status">
            {active && <small>LIVE MODE</small>}
            <b>{description}</b>
          </div>
          {active && !ending && (
            <div className="live-controls">
              {connected && (
                <div className="live-sparks">
                  {liveSparks.map(([emoji, action]) => (
                    <button key={emoji} aria-label={action} onClick={() => sendSpark(emoji)}>
                      <Gem glyph={emoji} />
                    </button>
                  ))}
                </div>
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
            <p>
              You’ll both see unsent text, edits and deletions while this chat is open. Pause whenever you need privacy,
              or end sharing altogether. Drafts aren’t saved.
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
  return { active, share, bar, bubble, button, connected };
}
