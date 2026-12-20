import { X } from './symbols';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { MonitorUp, Play, ExternalLink, Link2, MicOff, PhoneOff, Square, Maximize } from 'lucide-react';
import { watchLink } from '@/lib/watch';
import { uid } from '@/lib/model';
import { useApp } from './store';
import './call-share.css';

type Session = {
  id: string;
  mine: boolean;
  joined: boolean;
  sound?: boolean;
  camera?: boolean;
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
  const [playback, setPlayback] = useState<{
    position: number;
    paused: boolean;
    at: number;
  }>();
  const [selfie, preview] = useState<MediaStream>();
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
    preview(undefined);
    setPlayback(undefined);
    show(false);
    wait(false);
  }
  async function begin(s: Session) {
    const tr = port.current;
    if (!tr || current.current?.id !== s.id || s.joined) return;
    change({ ...s, joined: true });
    show(true);
    if (s.link) return;
    if (!s.mine && !s.camera) {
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
      const videoTrack = screen.getVideoTracks()[0];
      if (s.camera) view(new MediaStream([tr.video.receiver.track]));
      videoTrack.contentHint = 'motion';
      await tr.video.sender.replaceTrack(videoTrack);
      try {
        const parameters = tr.video.sender.getParameters();
        if (parameters.encodings.length) {
          parameters.encodings[0].maxBitrate = 3500000;
          parameters.encodings[0].maxFramerate = 30;
          parameters.degradationPreference = 'maintain-framerate';
          await tr.video.sender.setParameters(parameters);
        }
      } catch {
        /* Browser congestion control remains enabled. */
      }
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
    if (s?.camera && !s.mine && !s.joined) {
      void camera(s);
      return;
    }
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
      if (port.current !== tr || typeof event.data !== 'string' || event.data.length > 3000) return;
      let m;
      try {
        m = JSON.parse(event.data);
      } catch {
        return;
      }
      if (typeof m?.id !== 'string' || !/^[-\da-f]{36}$/.test(m.id)) return;
      const s = current.current;
      if (
        m.type === 'playback' &&
        s &&
        s.id === m.id &&
        s.joined &&
        !s.mine &&
        'native' in (s.link || {}) &&
        typeof m.url === 'string'
      ) {
        try {
          const v = JSON.parse(m.url);
          if (typeof v.paused === 'boolean' && Number.isFinite(v.position) && v.position >= 0 && v.position < 86400)
            setPlayback({ ...v, at: performance.now() });
        } catch {}
        return;
      }
      if (m.type === 'stop' && s?.id === m.id) {
        clear(false);
        return;
      }
      if (m.type === 'join' && s?.id === m.id && s?.mine) {
        void begin(s);
        return;
      }
      if (m.type !== 'screen' && m.type !== 'link' && m.type !== 'camera') return;
      if (s || !allowed.current) {
        tell('stop', m.id);
        return;
      }
      const link = m.type === 'link' && typeof m.url === 'string' ? watchLink(m.url) : undefined;
      if (m.type === 'link' && !link) {
        tell('stop', m.id);
        return;
      }
      change({
        id: m.id,
        mine: false,
        joined: false,
        link,
        sound: m.url === 'audio',
        camera: m.type === 'camera',
      });
      show(false);
    };
  };
  function invite(raw: string) {
    const link = watchLink(raw);
    if (!link) {
      toast('Use a YouTube, Vimeo, Reel or direct video file link.');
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
  async function camera(invite?: Session) {
    if (!allowed.current || busy || current.current !== invite) return;
    const token = ++generation.current;
    wait(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } },
        audio: false,
      });
      if (token !== generation.current || !allowed.current || current.current !== invite) {
        stop(stream);
        return;
      }
      const track = stream.getVideoTracks()[0],
        id = invite?.id || uid();
      if (!track || !port.current?.video || !tell(invite ? 'join' : 'camera', id)) throw Error();
      track.onended = () => {
        if (current.current?.id === id) clear();
      };
      local.current = stream;
      preview(stream);
      if (invite) void begin(invite);
      else {
        change({ id, mine: true, joined: false, camera: true });
        show(true);
      }
    } catch {
      stop(stream);
      if (token === generation.current) {
        if (invite) clear();
        toast('Camera unavailable. Check camera access.');
      }
    } finally {
      if (token === generation.current) wait(false);
    }
  }
  const expire = useEffectEvent(() => clear());
  useEffect(() => {
    if (!session?.camera || session.joined) return;
    const timer = setTimeout(() => expire(), 35000);
    return () => clearTimeout(timer);
  }, [session]);
  async function capture() {
    if (!allowed.current || busy || current.current) return;
    const token = ++generation.current;
    wait(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1920, max: 1920 },
          height: { ideal: 1080, max: 1080 },
          frameRate: { ideal: 30, max: 30 },
        },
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
  function syncPlayback(position: number, paused: boolean) {
    const s = current.current;
    if (s?.mine && s.joined && s.link && 'native' in s.link)
      tell('playback', s.id, JSON.stringify({ position, paused }));
  }
  return {
    playback,
    syncPlayback,
    attach,
    ready: ready && enabled,
    session,
    panel,
    show,
    media,
    invite,
    join,
    clear,
    capture,
    camera,
    selfie,
    busy,
  };
}

function Stream({
  media,
  mine,
  volume,
  camera,
}: {
  media: MediaStream;
  mine: boolean;
  volume: number;
  camera?: boolean;
}) {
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
        controls={!mine && !camera}
        muted={mine || camera}
        ref={ref}
        onPlaying={() => set(false)}
        aria-label={camera ? (mine ? 'Your camera' : 'Call video') : mine ? 'Screen preview' : 'Shared screen'}
      />
      {paused && <button onClick={() => void ref.current?.play()}>Play share</button>}
    </>
  );
}
function TogetherVideo({
  url,
  mine,
  share,
  volume,
}: {
  url: string;
  mine: boolean;
  share: ReturnType<typeof useCallShare>;
  volume: number;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [blocked, allow] = useState(false),
    [failed, fail] = useState(false);
  const send = () => {
    const v = video.current;
    if (v && mine) share.syncPlayback(v.currentTime, v.paused);
  };
  const sendLatest = useEffectEvent(send);
  useEffect(() => {
    if (!mine) return;
    const timer = setInterval(() => sendLatest(), 1500);
    return () => clearInterval(timer);
  }, [mine]);
  useEffect(() => {
    const v = video.current,
      p = share.playback;
    if (!v || !p || mine) return;
    const sync = () => {
      const duration = v.duration;
      const target = Math.max(
        0,
        Math.min(
          Number.isFinite(duration) ? duration : 86400,
          p.position + (p.paused ? 0 : (performance.now() - p.at) / 1000),
        ),
      );
      if (Math.abs(v.currentTime - target) > (p.paused ? 0.15 : 0.75)) v.currentTime = target;
      if (p.paused) v.pause();
      else if (v.paused)
        void v
          .play()
          .then(() => allow(false))
          .catch(() => allow(true));
    };
    if (v.readyState >= 1) sync();
    else {
      v.addEventListener('loadedmetadata', sync, { once: true });
      return () => v.removeEventListener('loadedmetadata', sync);
    }
  }, [mine, share.playback]);
  useEffect(() => {
    if (video.current) video.current.volume = volume;
  }, [volume]);
  return (
    <>
      <video
        ref={video}
        src={url}
        controls={mine}
        playsInline
        preload="auto"
        onPlay={send}
        onPause={send}
        onSeeked={send}
        onEnded={send}
        onError={() => fail(true)}
      />
      {failed ? (
        <p>Video could not play. Open its website and share the tab instead.</p>
      ) : (
        <small>{mine ? 'You control both players' : 'Playback follows the person who shared the video'}</small>
      )}
      {blocked && !mine && (
        <button
          onClick={() =>
            void video.current
              ?.play()
              .then(() => allow(false))
              .catch(() => allow(true))
          }
        >
          Enable playback
        </button>
      )}
      <button
        onClick={() => {
          const v = video.current;
          if (v) void v.requestFullscreen?.().catch(() => {});
        }}
      >
        <Maximize size={16} /> Full screen
      </button>
    </>
  );
}
function external(raw: string) {
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'https:' && !u.username && !u.password && !u.port) return u.href;
  } catch {}
  return '';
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
          {name} invited you to {s.camera ? 'a video call' : s.link ? 'watch ' + s.link.title : 'view their screen'}
        </span>
        <div>
          <button onClick={() => share.clear()}>Decline</button>
          <button className="join-watch" disabled={share.busy} onClick={share.join}>
            {s.camera ? 'Join with camera' : 'Join'}
          </button>
        </div>
      </div>
    );
  return (
    <div className="share-layer" role="dialog" aria-label="Watch together">
      <div className="share-bar">
        <strong>
          {s?.camera
            ? name
            : s?.link?.title || (s ? (s.mine ? 'Sharing your screen' : name + '’s screen') : 'Watch together')}
        </strong>
        <button
          aria-label={s?.camera ? 'Stop video' : s ? 'Stop sharing' : 'Close sharing'}
          onClick={() => share.clear()}
        >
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
          <p>{available ? 'Select tab audio to share sound.' : 'This device can receive screen shares.'}</p>
          <label htmlFor="video-input">Video link</label>
          <div>
            <Link2 size={18} />
            <input
              id="video-input"
              type="url"
              maxLength={2048}
              value={url}
              onChange={(e) => write(e.target.value)}
              placeholder="YouTube, Vimeo, Reel or MP4/WebM"
              autoComplete="off"
            />
          </div>
          <button className="join-watch" disabled={!watchLink(url) || share.busy}>
            <Play size={16} fill="currentColor" />
            Invite to watch
          </button>
          {watchLink(url) && <p>{'native' in watchLink(url)! ? 'Playback synced' : 'Separate playback controls'}</p>}
          {!!external(url) && !watchLink(url) && (
            <a className="share-open-site" href={external(url)} target="_blank" rel="noopener noreferrer">
              Open video website <ExternalLink size={14} />
            </a>
          )}
        </form>
      ) : (
        <div className={'shared-stage' + (s.camera ? ' video-pair' : '')}>
          {media && <Stream media={media} mine={!s.camera && s.mine} volume={volume} camera={s.camera} />}
          {s.camera && share.selfie && (
            <div className={s.joined ? 'video-inset' : 'video-local'}>
              <Stream camera media={share.selfie} mine volume={0} />
            </div>
          )}
          {!s.joined ? (
            <p>Waiting for {name} to join…</p>
          ) : s.link ? (
            <>
              {'native' in s.link ? (
                <TogetherVideo url={s.link.url} mine={s.mine} share={share} volume={volume} />
              ) : (
                <iframe
                  title={s.link.title}
                  className={s.link.vertical ? 'portrait-player' : ''}
                  src={s.link.embed}
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                  allowFullScreen
                />
              )}
              <a href={s.link.url} rel="noopener noreferrer" target="_blank">
                Open video website <ExternalLink size={14} />
              </a>
            </>
          ) : null}
          {s.mine && !s.link && !s.camera && (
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
