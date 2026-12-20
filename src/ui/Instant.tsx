import { Grid3X3, Mic, Send } from './symbols';
import { useEffect, useRef, useState } from 'react';
import { Zap, ZapOff, Timer, ArrowLeftRight, SwitchCamera, CircleDot, MicOff, RotateCcw, Square } from 'lucide-react';
import { firstName } from '@/lib/model';
import { Sheet } from './UI';
import { useApp } from './store';
import { upload } from './api';

const limit = 15;
type Mode = 'photo' | 'video' | 'duo';
type Shot = { file: Blob; kind: 'instantPhoto' | 'instantVideo' };

function frame(el: HTMLVideoElement, mirrored: boolean) {
  const c = document.createElement('canvas'),
    rect = el.getBoundingClientRect();
  const aspect = rect.width / rect.height || el.videoWidth / el.videoHeight;
  const w = Math.min(el.videoWidth, el.videoHeight * aspect),
    h = w / aspect;
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d')!;
  if (mirrored) {
    g.translate(c.width, 0);
    g.scale(-1, 1);
  }
  g.drawImage(el, (el.videoWidth - w) / 2, (el.videoHeight - h) / 2, w, h, 0, 0, c.width, c.height);
  return c;
}
function combine(primary: HTMLCanvasElement, secondary?: HTMLCanvasElement) {
  const c = document.createElement('canvas');
  c.width = primary.width;
  c.height = primary.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(primary, 0, 0);
  if (secondary) {
    const w = c.width * 0.29,
      h = Math.min(c.height * 0.37, w * 1.29),
      pad = Math.min(c.height, c.width) * 0.038;
    const zoom = Math.max(w / secondary.width, h / secondary.height),
      sw = w / zoom,
      sh = h / zoom;
    ctx.beginPath();
    ctx.roundRect(pad, pad, w, h, w * 0.17);
    ctx.clip();
    ctx.drawImage(secondary, (secondary.width - sw) / 2, (secondary.height - sh) / 2, sw, sh, pad, pad, w, h);
    ctx.lineWidth = Math.max(3, w * 0.043);
    ctx.strokeStyle = '#110c18';
    ctx.stroke();
  }
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(Error())), 'image/jpeg', 0.93),
  );
}
function Still({ source }: { source: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    ref.current?.getContext('2d')?.drawImage(source, 0, 0);
  }, [source]);
  return <canvas ref={ref} width={source.width} height={source.height} />;
}

function stop(stream?: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

export default function Instant({
  peer,
  close,
  send,
  moment,
}: { close: () => void } & (
  | { peer: string; send: (url: string, type: Shot['kind']) => void; moment?: never }
  | { peer?: never; send?: never; moment: (file: Blob) => void }
)) {
  const { people, buzz } = useApp();
  const destination = moment ? 'New Moment' : firstName(people[peer]) + ' · View once';
  const [mode, choose] = useState<Mode>('duo'),
    [front, flip] = useState(false),
    [sound, mic] = useState(false);
  const [ready, enable] = useState(false),
    [recording, record] = useState(false),
    [seconds, elapsed] = useState(0);
  const [issue, fail] = useState(''),
    [busy, wait] = useState(false),
    [retry, reset] = useState(0),
    [pending, save] = useState<Shot>();
  const [device, pickDevice] = useState(''),
    [devices, listDevices] = useState<MediaDeviceInfo[]>([]),
    [current, using] = useState('');
  const [torch, capable] = useState(false),
    [flash, light] = useState(false),
    [grid, guide] = useState(false),
    [delay, timer] = useState(0),
    [count, countdown] = useState(0);
  const [swapping, setSwapping] = useState(false);
  const [first, keep] = useState<HTMLCanvasElement>(),
    [second, keepSecond] = useState<HTMLCanvasElement>(),
    [preview, view] = useState(''),
    [remaining, setRemaining] = useState(120),
    [mirrored, mirror] = useState(false);
  const timerStart = useRef(Date.now());
  const revision = useRef(0);
  const camera = useRef<HTMLVideoElement>(null),
    recorder = useRef<MediaRecorder | null>(null);
  const cancelled = useRef(false);
  const lock = useRef(false),
    alive = useRef(false);
  const video = mode === 'video',
    audio = video && sound;
  const canRecord = typeof MediaRecorder !== 'undefined';
  useEffect(() => {
    alive.current = true;
    const hide = () => {
      if (document.hidden && !lock.current) {
        cancelled.current = true;
        close();
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', hide);
    };
  }, [close]);
  useEffect(() => {
    if (mode !== 'duo' || pending) return;
    const tick = () => setRemaining(Math.max(0, 120 - Math.floor((Date.now() - timerStart.current) / 1000)));
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [mode, pending]);
  useEffect(() => {
    if (!pending) return;
    const url = URL.createObjectURL(pending.file);
    const id = requestAnimationFrame(() => view(url));
    return () => {
      cancelAnimationFrame(id);
      URL.revokeObjectURL(url);
    };
  }, [pending]);
  useEffect(() => {
    if (pending) return;
    const el = camera.current!;
    let dead = false,
      stream: MediaStream | undefined;
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Error();
        const got = await navigator.mediaDevices.getUserMedia({
          video: {
            ...(device ? { deviceId: { exact: device } } : { facingMode: { ideal: front ? 'user' : 'environment' } }),
            width: { ideal: 1280 },
            height: { ideal: 1280 },
            frameRate: { ideal: 24 },
          },
          audio,
        });
        if (dead) {
          stop(got);
          return;
        }
        stream = got;
        el.srcObject = got;
        await el.play();
        if (dead) return;
        const track = got.getVideoTracks()[0];
        mirror(track.getSettings().facingMode ? track.getSettings().facingMode === 'user' : front);
        track.onended = () => {
          if (!dead) {
            enable(false);
            fail('Camera disconnected.');
          }
        };
        using(track.getSettings().deviceId || '');
        capable(!!(track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean })?.torch);
        enable(true);
        if (navigator.mediaDevices.enumerateDevices)
          void navigator.mediaDevices
            .enumerateDevices()
            .then((all) => {
              if (!dead) listDevices(all.filter((d) => d.kind === 'videoinput' && d.deviceId));
            })
            .catch(() => {});
      } catch (e) {
        stop(stream);
        if (!dead && e instanceof DOMException && e.name === 'NotFoundError') {
          fail('No camera found. Connect a webcam and try again.');
          return;
        }
        if (!dead && e instanceof DOMException && e.name === 'NotReadableError') {
          fail('Camera in use. Close other camera apps and retry.');
          return;
        }
        if (!dead)
          fail(
            audio
              ? 'Allow microphone access or turn sound off.'
              : 'Allow camera access in your browser, then try again.',
          );
      }
    }
    void start();
    return () => {
      dead = true;
      const r = recorder.current;
      if (r) {
        r.onstop = null;
        r.onerror = null;
        if (r.state !== 'inactive') r.stop();
        recorder.current = null;
      }
      stop(stream);
      el.srcObject = null;
    };
  }, [front, audio, retry, pending, device]);
  async function toggleFlash() {
    const track = (camera.current?.srcObject as MediaStream | null)?.getVideoTracks()[0];
    if (!track) return;
    if (torch) {
      try {
        await track.applyConstraints({ advanced: [{ torch: !flash } as MediaTrackConstraintSet] });
        const settings = track.getSettings() as MediaTrackSettings & { torch?: boolean };
        if (settings.torch === flash) capable(false);
      } catch {
        capable(false);
      }
    }
    if (track.readyState === 'live') light(!flash);
  }
  useEffect(() => {
    if (!count) return;
    const t = setTimeout(() => {
      countdown(count - 1);
      if (count === 1) snap();
    }, 1000);
    return () => clearTimeout(t);
    // The timer runs independently of other camera state updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  useEffect(() => {
    if (!recording) return;
    const start = performance.now();
    const tick = setInterval(() => elapsed(Math.floor((performance.now() - start) / 1000)), 200);
    const end = setTimeout(() => {
      if (recorder.current?.state === 'recording') recorder.current.stop();
    }, limit * 1000);
    return () => {
      clearInterval(tick);
      clearTimeout(end);
    };
  }, [recording]);
  function switchCamera() {
    const nextFront = !front;
    const other = devices.filter((d) => d.deviceId !== current);
    const preferred = other.find((d) => (nextFront ? /front|user|selfie/i : /back|environment|rear/i).test(d.label));
    const next =
      preferred ||
      (devices.length > 1 && devices[(devices.findIndex((d) => d.deviceId === current) + 1) % devices.length]);
    pickDevice(next ? next.deviceId : '');
    flip(nextFront);
    restart();
  }
  function retake() {
    keep(undefined);
    keepSecond(undefined);
    view('');
    restart();
  }
  function restart() {
    revision.current++;
    countdown(0);
    light(false);
    capable(false);
    enable(false);
    fail('');
    save(undefined);
    reset((n) => n + 1);
  }
  async function deliver(shot: Shot) {
    if (!alive.current || lock.current || cancelled.current) return;
    if (moment) {
      moment(shot.file);
      return;
    }
    lock.current = true;
    wait(true);
    fail('');
    try {
      const url = await upload(shot.file, peer, true, false, true, true);
      if (alive.current) {
        send(url, shot.kind);
      }
    } catch (e) {
      if (alive.current) fail((e as Error).message);
    } finally {
      lock.current = false;
      if (alive.current) wait(false);
    }
  }
  async function prepare(main: HTMLCanvasElement, inset?: HTMLCanvasElement) {
    const id = ++revision.current;
    try {
      const file = await combine(main, inset);
      if (alive.current && !cancelled.current && revision.current === id) {
        if (inset) {
          keep(main);
          keepSecond(inset);
        }
        save({ file, kind: 'instantPhoto' });
      }
    } catch {
      if (revision.current === id) {
        fail('Try another photo.');
        enable(true);
      }
    }
  }
  function snap() {
    const el = camera.current;
    if (!el || !el.videoWidth || lock.current || pending || !ready) return;
    if (!video) {
      const still = frame(el, mirrored);
      buzz();
      if (mode === 'duo' && !first) {
        keep(still);
        if (devices.length > 1 || (el.srcObject as MediaStream)?.getVideoTracks()[0]?.getSettings().facingMode)
          switchCamera();
        return;
      }
      enable(false);

      void prepare(first || still, first ? still : undefined);
      return;
    }
    if (recorder.current) {
      if (recorder.current.state === 'recording') recorder.current.stop();
      return;
    }
    try {
      const mimeType = [
        audio ? 'video/webm;codecs=vp8,opus' : 'video/webm;codecs=vp8',
        audio ? 'video/mp4;codecs=avc1.42E01E,mp4a.40.2' : 'video/mp4;codecs=avc1.42E01E',
        'video/mp4',
        'video/webm',
      ].find((m) => MediaRecorder.isTypeSupported(m));
      if (!mimeType) throw Error();
      const r = new MediaRecorder(el.srcObject as MediaStream, { mimeType, videoBitsPerSecond: 1800000 });
      const data: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) data.push(e.data);
      };
      r.onerror = () => {
        r.onstop = null;
        record(false);
        recorder.current = null;
        fail('Could not record. Try switching to Photo.');
      };
      r.onstop = () => {
        if (cancelled.current) return;
        record(false);
        recorder.current = null;
        if (!data.length) {
          fail('Try recording a little longer.');
          return;
        }
        save({ file: new Blob(data, { type: mimeType.split(';')[0] }), kind: 'instantVideo' });
      };
      fail('');
      r.start(300);
      recorder.current = r;
      elapsed(0);
      record(true);
      buzz();
    } catch {
      fail('Video recording is unavailable in this browser. Try Photo.');
    }
  }
  const duo = mode === 'duo';
  const stamp = String(Math.floor(remaining / 60)) + ':' + String(remaining % 60).padStart(2, '0');
  const swap = () => {
    if (!first || !second || busy) return;
    setSwapping(true);
    void prepare(second, first).finally(() => {
      if (alive.current) setSwapping(false);
    });
  };
  return (
    <Sheet
      title="Instants"
      className="instant-sheet"
      large
      close={close}
      locked={busy}
      tools={
        <span className="instant-clock">
          {recording
            ? '0:' + String(seconds).padStart(2, '0') + ' / 0:15'
            : duo
              ? remaining
                ? stamp
                : 'Late'
              : video
                ? '15s'
                : '1×'}
        </span>
      }
      onDismiss={() => {
        cancelled.current = true;
      }}
    >
      <div
        className={
          'instant-view' + (flash && !torch && !pending ? ' screen-light' : '') + (pending ? ' reviewing' : '')
        }
      >
        {grid && !pending && <span className="instant-grid" aria-hidden />}
        {!!count && <strong className="instant-count">{count}</strong>}
        {!pending ? (
          <video
            muted
            playsInline
            autoPlay
            ref={camera}
            className={mirrored ? 'mirror-camera' : ''}
            aria-label="Live camera"
          />
        ) : (
          preview &&
          (video ? (
            <video aria-label="Video preview" playsInline controls src={preview} />
          ) : (
            <img src={preview} alt="Instant preview" draggable={false} />
          ))
        )}
        {!pending && first && (
          <div className="instant-inset">
            <Still source={first} />
          </div>
        )}
        {pending && first && second && (
          <button className="swap-inset" aria-label="Swap photos" onClick={swap} disabled={busy || swapping}>
            <ArrowLeftRight size={19} />
          </button>
        )}
        {!pending && (
          <div className="instant-tools">
            <button aria-label="Grid" title="Grid" aria-pressed={grid} onClick={() => guide(!grid)}>
              <Grid3X3 size={19} />
            </button>
            <button
              aria-label="Timer"
              title="Timer"
              aria-pressed={!!delay}
              onClick={() => timer(delay === 0 ? 3 : delay === 3 ? 5 : 0)}
              disabled={!!count || recording}
            >
              {delay ? delay + 's' : <Timer size={20} />}
            </button>
            {video && (
              <button
                aria-label={audio ? 'Mute microphone' : 'Enable microphone'}
                disabled={!!count || recording}
                aria-pressed={audio}
                onClick={() => {
                  mic(!sound);
                  restart();
                }}
              >
                {audio ? <Mic size={19} /> : <MicOff size={19} />}
              </button>
            )}
            {!!devices.length && (
              <label title="Camera source">
                <CircleDot size={19} />
                <select
                  aria-label="Camera source"
                  value={current}
                  disabled={!!count || recording}
                  onChange={(e) => {
                    pickDevice(e.target.value);
                    flip(
                      !/back|rear|environment/i.test(devices.find((d) => d.deviceId === e.target.value)?.label || ''),
                    );
                    restart();
                  }}
                >
                  {devices.map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || 'Camera ' + (i + 1)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
        {!pending && ready && (
          <div className="instant-status">
            {duo ? (first ? '2 of 2' : '1 of 2') + ' · ' : ''}
            {destination}
          </div>
        )}
        {(issue || busy || (!ready && !pending)) && (
          <div className="instant-info" role="status">
            {busy ? 'Sending…' : issue || 'Starting camera…'}
            {issue && !busy && !pending && (
              <div>
                <button
                  onClick={() => {
                    pickDevice('');
                    restart();
                  }}
                >
                  <RotateCcw size={17} />
                  Try again
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="instant-controls">
        {pending ? (
          <div className="instant-review">
            <button disabled={busy || swapping} onClick={retake}>
              <RotateCcw size={18} />
              Retake
            </button>
            <button
              disabled={busy || swapping || !preview}
              className="send-instant"
              aria-label={moment ? 'Continue to Moment' : 'Send Instant'}
              onClick={() => void deliver(pending)}
            >
              {issue ? 'Retry' : moment ? 'Next' : 'Send'}
              <Send size={18} />
            </button>
            <small>{destination}</small>
          </div>
        ) : (
          <>
            <div className="instant-buttons">
              <button
                aria-label={torch ? 'Flash' : 'Screen light'}
                title={torch ? 'Flash' : 'Screen light'}
                aria-pressed={flash}
                disabled={!ready}
                onClick={toggleFlash}
              >
                {flash ? <Zap fill="currentColor" size={25} /> : <ZapOff size={25} />}
              </button>
              <button
                className={'shutter ' + (video ? 'movie ' : '') + (recording ? 'rolling' : '')}
                aria-label={
                  count
                    ? 'Cancel timer'
                    : recording
                      ? 'Stop recording'
                      : video
                        ? 'Record video'
                        : duo
                          ? first
                            ? 'Take second photo'
                            : 'Take first photo'
                          : 'Take photo'
                }
                onClick={() => (count ? countdown(0) : delay && !recording ? countdown(delay) : snap())}
                disabled={!ready}
              >
                {recording ? <Square fill="currentColor" size={22} /> : count ? <Square size={20} /> : null}
              </button>
              <button aria-label="Switch camera" disabled={!!count || recording} onClick={switchCamera}>
                <SwitchCamera size={27} />
              </button>
            </div>
            <div className="instant-modes">
              {(['photo', 'duo', 'video'] as const)
                .filter((m) => !moment || m !== 'video')
                .map((m) => (
                  <button
                    key={m}
                    aria-pressed={mode === m}
                    disabled={!!count || recording || (m === 'video' && !canRecord)}
                    onClick={() => {
                      if (mode === m) return;
                      choose(m);
                      keep(undefined);
                      keepSecond(undefined);
                      if (sound || !ready) restart();
                      else fail('');
                    }}
                  >
                    {m === 'photo' ? 'Photo' : m === 'video' ? 'Video' : 'Duo'}
                  </button>
                ))}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
