import { useEffect, useRef, useState } from 'react';
import { MonitorUp, Play, X, ExternalLink, Link2, MicOff, PhoneOff, Square } from 'lucide-react';
import { watchLink } from '@/lib/watch';
import { uid } from '@/lib/model';
import { useApp } from './store';
import './call-share.css';

type Session = {
  id: string;
  mine: boolean;
  joined: boolean;
  sound?: boolean;
  link?: NonNullable<ReturnType<typeof watchLink>>;
};
type Transport = {
  pc: RTCPeerConnection;
  channel: RTCDataChannel;
  video?: RTCRtpTransceiver;
  sound?: RTCRtpTransceiver;
};
export type SharePort = (pc: RTCPeerConnection, channel: RTCDataChannel) => void;
function stop(stream?: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}
export function useCallShare(enabled: boolean) {
  const { toast } = useApp();
  const [ready, setReady] = useState(false),
    [session, setSession] = useState<Session>(),
    [panel, show] = useState(false);
  const current = useRef<Session | undefined>(undefined),
    local = useRef<MediaStream | null>(null),
    port = useRef<Transport | null>(null),
    generation = useRef(0);
  const [media, view] = useState<MediaStream>(),
    [busy, wait] = useState(false);
  const allowed = useRef(enabled);
  function change(next?: Session) {
    current.current = next;
    setSession(next);
  }
  function tell(type: string, id: string, url = '') {
    const channel = port.current?.channel;
    if (channel?.readyState !== 'open') return false;
    try {
      channel.send(JSON.stringify({ type, id, url }));
      return true;
    } catch {
      return false;
    }
  }
  function clear(notify = true) {
    if (notify && current.current) tell('stop', current.current.id);
    generation.current++;
    stop(local.current);
    local.current = null;
    const tr = port.current;
    if (tr?.video?.sender.track) void tr.video.sender.replaceTrack(null).catch(() => {});
    if (tr?.sound?.sender.track) void tr.sound.sender.replaceTrack(null).catch(() => {});
    change();
    view(undefined);
    show(false);
    wait(false);
  }
  async function begin(s: Session) {
    const tr = port.current;
    if (!tr || current.current?.id !== s.id || s.joined) return;
    change({ ...s, joined: true });
    show(true);
    if (s.link) return;
    if (!s.mine) {
      if (!tr.video) {
        clear();
        return;
      }
      view(new MediaStream([tr.video.receiver.track, ...(tr.sound && s.sound ? [tr.sound.receiver.track] : [])]));
      return;
    }
    const screen = local.current;
    if (!tr.video || !screen || !screen.active) {
      clear();
      return;
    }
    try {
      await tr.video.sender.replaceTrack(screen.getVideoTracks()[0]);
      if (current.current?.id !== s.id) return;
      if (tr.sound && screen.getAudioTracks()[0]) await tr.sound.sender.replaceTrack(screen.getAudioTracks()[0]);
    } catch {
      if (current.current?.id === s.id) {
        clear();
        toast('Unable to share this screen. Try a tab instead.');
      }
    }
  }
  function join() {
    const s = current.current;
    if (s && !s.mine && !s.joined && tell('join', s.id)) void begin(s);
  }
  const attach: SharePort = (pc, channel) => {
    const tr: Transport = { pc, channel };
    port.current = tr;
    const onOpen = () => {
      if (port.current !== tr) return;
      tr.video = pc.getTransceivers().find((t) => t.receiver.track.kind === 'video');
      tr.sound = pc.getTransceivers().filter((t) => t.receiver.track.kind === 'audio')[1];
      setReady(true);
    };
    channel.onopen = onOpen;
    if (channel.readyState === 'open') onOpen();
    channel.onclose = () => {
      if (port.current === tr) {
        clear(false);
        port.current = null;
        setReady(false);
      }
    };
    channel.onmessage = (event) => {
      if (port.current !== tr || typeof event.data !== 'string' || event.data.length > 512) return;
      let m;
      try {
        m = JSON.parse(event.data);
      } catch {
        return;
      }
      if (typeof m?.id !== 'string' || !/^[-\da-f]{36}$/.test(m.id)) return;
      const s = current.current;
      if (m.type === 'stop' && s?.id === m.id) {
        clear(false);
        return;
      }
      if (m.type === 'join' && s?.id === m.id && s?.mine) {
        void begin(s);
        return;
      }
      if (m.type !== 'screen' && m.type !== 'link') return;
      if (s || !allowed.current) {
        tell('stop', m.id);
        return;
      }
      const link = m.type === 'link' && typeof m.url === 'string' ? watchLink(m.url) : undefined;
      if (m.type === 'link' && !link) {
        tell('stop', m.id);
        return;
      }
      change({ id: m.id, mine: false, joined: false, link, sound: m.url === 'audio' });
      show(false);
    };
  };
  function invite(raw: string) {
    const link = watchLink(raw);
    if (!link) {
      toast('Use a YouTube video, Short or Instagram Reel link.');
      return;
    }
    if (!allowed.current || current.current) return;
    const id = uid();
    if (!tell('link', id, link.url)) {
      toast('Reconnect the call first.');
      return;
    }
    change({ id, mine: true, joined: false, link });
    show(true);
  }
  async function capture() {
    if (!allowed.current || busy || current.current) return;
    const token = ++generation.current;
    wait(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: { ideal: 1600 }, frameRate: { ideal: 24, max: 30 } },
        audio: true,
      });
      if (token !== generation.current || !allowed.current || current.current) {
        stop(stream);
        return;
      }
      const track = stream.getVideoTracks()[0];
      if (!track || track.readyState === 'ended' || !port.current?.video) throw Error();
      const id = uid();
      if (!tell('screen', id, stream.getAudioTracks().length ? 'audio' : 'silent')) throw Error();
      track.onended = () => {
        if (current.current?.id === id) clear();
      };
      local.current = stream;
      view(stream);
      change({ id, mine: true, joined: false });
      show(true);
    } catch (e) {
      stop(stream);
      if (token === generation.current)
        toast(
          (e as Error).name === 'NotAllowedError'
            ? 'Screen sharing cancelled.'
            : 'Screen sharing unavailable. Try a video link.',
        );
    } finally {
      if (token === generation.current) wait(false);
    }
  }
  useEffect(() => {
    allowed.current = enabled;
    if (!enabled && (current.current || local.current || busy || panel)) clear();
    // Cleanup concerns the ongoing call only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
  useEffect(() => {
    const leave = () => {
      generation.current++;
      stop(local.current);
      local.current = null;
    };
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
      port.current = null;
    };
  }, []);
  return { attach, ready: ready && enabled, session, panel, show, media, invite, join, clear, capture, busy };
}

function Stream({ media, mine, volume }: { media: MediaStream; mine: boolean; volume: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [paused, set] = useState(false);
  useEffect(() => {
    const el = ref.current!;
    el.srcObject = media;
    void el.play().catch(() => set(true));
    return () => {
      el.srcObject = null;
    };
  }, [media]);
  useEffect(() => {
    if (ref.current) ref.current.volume = volume;
  }, [volume]);
  return (
    <>
      <video
        autoPlay
        playsInline
        muted={mine}
        ref={ref}
        onPlaying={() => set(false)}
        aria-label={mine ? 'Screen preview' : 'Shared screen'}
      />
      {paused && <button onClick={() => void ref.current?.play()}>Play share</button>}
    </>
  );
}
export function Sharing({
  share,
  name,
  end,
  mute,
  muted,
  volume,
}: {
  share: ReturnType<typeof useCallShare>;
  name: string;
  end: () => void;
  mute: () => void;
  muted: boolean;
  volume: number;
}) {
  const [url, write] = useState('');
  const { session: s, panel, show, media } = share;
  const available = typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
  if (!share.ready) return null;
  if (!s && !panel)
    return (
      <button aria-label="Share screen or watch together" className="call-share-trigger" onClick={() => show(true)}>
        <MonitorUp size={18} />
        Share
      </button>
    );
  if (s && !s.mine && !s.joined)
    return (
      <div className="share-invite">
        <span>
          {name} invited you to {s.link ? 'watch ' + s.link.title : 'view their screen'}
        </span>
        <div>
          <button onClick={() => share.clear()}>Decline</button>
          <button className="join-watch" onClick={share.join}>
            Join
          </button>
        </div>
      </div>
    );
  return (
    <div className="share-layer" role="dialog" aria-label="Watch together">
      <div className="share-bar">
        <strong>
          {s?.link?.title || (s ? (s.mine ? 'Sharing your screen' : name + '’s screen') : 'Watch together')}
        </strong>
        <button aria-label={s ? 'Stop sharing' : 'Close sharing'} onClick={() => share.clear()}>
          {s ? (
            <>
              <Square fill="currentColor" size={12} />
              Stop
            </>
          ) : (
            <X size={21} />
          )}
        </button>
      </div>
      {!s ? (
        <form
          className="watch-form"
          onSubmit={(e) => {
            e.preventDefault();
            share.invite(url);
          }}
        >
          {available ? (
            <button type="button" className="screen-pick" disabled={share.busy} onClick={() => void share.capture()}>
              <MonitorUp size={22} />
              Share screen
            </button>
          ) : null}
          <p>
            {available
              ? 'Choose a window or tab. Include tab audio to share sound.'
              : 'You can view a shared screen here. Use a video link to watch together on this device.'}
          </p>
          <label htmlFor="video-input">Video link</label>
          <div>
            <Link2 size={18} />
            <input
              id="video-input"
              type="url"
              maxLength={2048}
              value={url}
              onChange={(e) => write(e.target.value)}
              placeholder="YouTube, Shorts or Instagram Reel"
              autoComplete="off"
            />
          </div>
          <button className="join-watch" disabled={!watchLink(url) || share.busy}>
            <Play size={16} fill="currentColor" />
            Invite to watch
          </button>
          <p>
            Both players open when your friend joins. Each person controls playback. Use screen sharing for synchronized
            play and pause.
          </p>
        </form>
      ) : (
        <div className="shared-stage">
          {media && <Stream media={media} mine={s.mine} volume={volume} />}
          {!s.joined ? (
            <p>Waiting for {name} to join…</p>
          ) : s.link ? (
            <>
              <iframe
                title={s.link.title}
                className={s.link.vertical ? 'portrait-player' : ''}
                src={s.link.embed}
                referrerPolicy="strict-origin-when-cross-origin"
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                allowFullScreen
              />
              <a href={s.link.url} rel="noopener noreferrer" target="_blank">
                Open on {s.link.title === 'Instagram Reel' ? 'Instagram' : 'YouTube'} <ExternalLink size={14} />
              </a>
            </>
          ) : null}
          {s.mine && !s.link && (
            <small>
              {media?.getAudioTracks().length ? 'Screen and tab sound' : 'Screen only'} · Microphone{' '}
              {muted ? 'off' : 'on'}
            </small>
          )}
        </div>
      )}
      <div className="share-actions">
        <button onClick={mute} aria-pressed={muted}>
          <MicOff size={18} />
          {muted ? 'Unmute' : 'Mute'}
        </button>
        <button onClick={end}>
          <PhoneOff size={18} />
          End Call
        </button>
      </div>
    </div>
  );
}
