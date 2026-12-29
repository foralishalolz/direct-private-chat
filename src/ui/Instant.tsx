import { Grid3X3, Mic, Send } from './symbols';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  Zap,
  ZapOff,
  Timer,
  ArrowLeftRight,
  SwitchCamera,
  CircleDot,
  MicOff,
  RotateCcw,
  Square,
  Layers2,
  Move,
  Sun,
  Clock3,
  ScanFace,
} from 'lucide-react';
import { firstName } from '@/lib/model';
import { Sheet } from './UI';
import { useApp } from './store';
import { upload, wait as sleep } from './api';
import { liftShadows } from './light-meter';
import './instant-camera.css';

const limit = 15;
type Mode = 'photo' | 'video' | 'duo';
type Shot = { file: Blob; kind: 'instantPhoto' | 'instantVideo' };
type PreviewShot = Shot & { preview: string };

function frame(el: HTMLVideoElement, mirrored: boolean, lit: boolean, extreme: boolean, warm: boolean) {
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
  if (lit) liftShadows(g, extreme, warm);
  return c;
}
function combine(primary: HTMLCanvasElement, secondary?: HTMLCanvasElement, corner = 0) {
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
    const x = corner === 1 || corner === 2 ? c.width - pad - w : pad;
    const y = corner >= 2 ? c.height - pad - h : pad;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, w * 0.17);
    ctx.clip();
    ctx.drawImage(secondary, (secondary.width - sw) / 2, (secondary.height - sh) / 2, sw, sh, x, y, w, h);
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
  selfie = false,
  single = false,
}: { close: () => void; selfie?: boolean; single?: boolean } & (
  | {
      peer: string;
      send: (url: string, type: Shot['kind']) => void;
      moment?: never;
    }
  | {
      peer?: never;
      send?: never;
      moment: (file: Blob, meta: { duo: boolean; retakes: number }) => void;
    }
)) {
  const { people, buzz } = useApp();
  const destination = moment ? 'New Moment' : firstName(people[peer]) + ' · View once';
  const [mode, choose] = useState<Mode>(selfie || single ? 'photo' : 'duo'),
    [front, flip] = useState(selfie),
    [sound, mic] = useState(false);
  const [ready, enable] = useState(false),
    [recording, record] = useState(false),
    [seconds, elapsed] = useState(0);
  const [issue, fail] = useState(''),
    [busy, wait] = useState(false),
    [retry, reset] = useState(0),
    [pending, save] = useState<PreviewShot>();
  const [device, pickDevice] = useState(''),
    [devices, listDevices] = useState<MediaDeviceInfo[]>([]),
    [current, using] = useState('');
  const [torch, capable] = useState(false),
    [flash, light] = useState(false),
    [grid, guide] = useState(false),
    [delay, timer] = useState(0),
    [count, countdown] = useState(0);
  const [swapping, setSwapping] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [autoChoice, chooseAuto] = useState<boolean>();
  const [corner, moveTo] = useState(0);
  const [retakes, addRetake] = useState(0);
  const [exposing, expose] = useState(false);
  const [extreme, setExtreme] = useState(true);
  const [warm, setWarm] = useState(false);
  const auto = autoChoice ?? devices.length > 1;
  const screenLight = flash && !torch && !pending && ready;
  const shutterBusy = useRef(false);
  const lightWanted = useRef(false);
  const [first, keep] = useState<HTMLCanvasElement>(),
    [second, keepSecond] = useState<HTMLCanvasElement>(),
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
  const preview = pending?.preview || '';
  useEffect(() => {
    // Keep the current preview visible while a replacement is encoded.
    // Release each object URL only when its preview is replaced or closed.
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);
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
        const settings = track.getSettings();
        const selfie = settings.facingMode ? settings.facingMode === 'user' : front;
        mirror(selfie);
        track.onended = () => {
          if (!dead) {
            enable(false);
            fail('Camera disconnected.');
          }
        };
        using(settings.deviceId || '');
        // Some phones advertise a torch even on the selfie lens. Use the
        // display for that lens and the hardware torch only on a rear lens.
        const hasTorch =
          !selfie &&
          !!(
            track.getCapabilities?.() as MediaTrackCapabilities & {
              torch?: boolean;
            }
          )?.torch;
        capable(hasTorch);
        light(!hasTorch && lightWanted.current);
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
    lightWanted.current = !flash;
    if (torch) {
      try {
        await track.applyConstraints({
          advanced: [{ torch: !flash } as MediaTrackConstraintSet],
        });
        const settings = track.getSettings() as MediaTrackSettings & {
          torch?: boolean;
        };
        if (settings.torch === flash || settings.torch === undefined) capable(false);
      } catch {
        capable(false);
      }
    }
    if (track.readyState === 'live') light(!flash);
  }
  // Start the second exposure only once the new lens is actually playing.
  // No second permission prompt, slow lens, or timer should trigger a send.
  const capture = useEffectEvent(() => void snap());
  useEffect(() => {
    if (!auto || !first || mode !== 'duo' || pending || !ready || count || issue || exposing) return;
    const timer = setTimeout(capture, 1800);
    return () => clearTimeout(timer);
  }, [auto, first, mode, pending, ready, count, issue, exposing, retry]);
  useEffect(() => {
    if (!count) return;
    const t = setTimeout(() => {
      countdown(count - 1);
      if (count === 1) capture();
    }, 1000);
    return () => clearTimeout(t);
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
    const nextFront = !(ready ? mirrored : front);
    const other = devices.filter((d) => d.deviceId !== current);
    const preferred = other.find((d) => (nextFront ? /front|user|selfie/i : /back|environment|rear/i).test(d.label));
    // On multi-lens phones the next enumerated camera can be another
    // rear lens. Prefer a named lens, then facingMode when it is reported.
    const facing = (camera.current?.srcObject as MediaStream | null)?.getVideoTracks()[0]?.getSettings().facingMode;
    const next =
      preferred ||
      (!facing &&
        devices.length > 1 &&
        devices[(devices.findIndex((d) => d.deviceId === current) + 1) % devices.length]);
    pickDevice(next ? next.deviceId : '');
    flip(nextFront);
    restart();
  }
  function retake() {
    addRetake((n) => n + 1);
    moveTo(0);
    keep(undefined);
    keepSecond(undefined);
    restart();
  }
  function restart() {
    revision.current++;
    shutterBusy.current = false;
    expose(false);
    setPreparing(false);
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
      moment(shot.file, { duo, retakes: Math.min(999, retakes) });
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
  async function prepare(main: HTMLCanvasElement, inset?: HTMLCanvasElement, position = corner) {
    const id = ++revision.current;
    setPreparing(true);
    let url = '';
    try {
      const file = await combine(main, inset, position);
      if (alive.current && !cancelled.current && revision.current === id) {
        url = URL.createObjectURL(file);
        // Decode before replacing the previous live/preview frame to avoid a blank flash.
        const image = new Image();
        image.src = url;
        await image.decode();
      }
      if (alive.current && !cancelled.current && revision.current === id) {
        if (inset) {
          moveTo(position);
          keep(main);
          keepSecond(inset);
        }
        save({ file, kind: 'instantPhoto', preview: url });
        url = '';
      }
    } catch {
      if (revision.current === id) {
        fail('Try another photo.');
        enable(true);
      }
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (alive.current && revision.current === id) setPreparing(false);
    }
  }
  async function snap() {
    const el = camera.current;
    if (!el || !el.videoWidth || lock.current || shutterBusy.current || pending || !ready || document.hidden) return;
    if (!video) {
      shutterBusy.current = true;
      const version = revision.current;
      try {
        if (screenLight) {
          // Give automatic exposure time to adjust to reflected light.
          // Only video pixels are drawn, so the light is never baked into the JPEG.
          expose(true);
          await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          await sleep(extreme ? 1000 : 750);
        }
        if (version !== revision.current || cancelled.current || !alive.current || document.hidden) return;
        if (el.readyState < 2 || !el.videoWidth) throw Error();
        const still = frame(el, mirrored, screenLight, extreme, warm);
        buzz();
        if (mode === 'duo' && !first) {
          keep(still);
          if (devices.length > 1 || (el.srcObject as MediaStream)?.getVideoTracks()[0]?.getSettings().facingMode)
            switchCamera();
          return;
        }
        enable(false);
        await prepare(first || still, first ? still : undefined);
      } catch {
        if (alive.current) fail('Camera interrupted. Try again.');
      } finally {
        shutterBusy.current = false;
        if (alive.current) expose(false);
      }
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
      const r = new MediaRecorder(el.srcObject as MediaStream, {
        mimeType,
        videoBitsPerSecond: 1800000,
      });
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
        const file = new Blob(data, { type: mimeType.split(';')[0] });
        save({
          file,
          kind: 'instantVideo',
          preview: URL.createObjectURL(file),
        });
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
  const rearrange = (swap: boolean) => {
    if (!first || !second || busy || swapping) return;
    setSwapping(true);
    void (swap ? prepare(second, first) : prepare(first, second, (corner + 1) % 4)).finally(() => {
      if (alive.current) setSwapping(false);
    });
  };
  return (
    <Sheet
      title="Instants"
      className={
        'instant-sheet' +
        (screenLight ? ' lit-camera' + (extreme ? ' extreme-light' : '') + (warm ? ' warm-light' : '') : '') +
        (screenLight && exposing ? ' light-exposure' : '') +
        (pending ? ' instant-reviewing' : '')
      }
      large
      close={close}
      locked={busy}
      tools={
        (duo || video) && (
          <span className={'instant-clock' + (recording ? ' rec' : '')}>
            {duo ? <Clock3 size={14} /> : null}
            {recording
              ? '0:' + String(seconds).padStart(2, '0') + ' / 0:15'
              : duo
                ? remaining
                  ? stamp
                  : 'Late'
                : video
                  ? '15s'
                  : ''}
          </span>
        )
      }
      onDismiss={() => {
        cancelled.current = true;
      }}
    >
      <div
        className={
          'instant-view' +
          (screenLight ? ' screen-light' : '') +
          (pending ? ' reviewing' : ready || preparing ? ' camera-ready' : '')
        }
      >
        {screenLight && <div className={'light-ring' + (exposing ? ' exposure' : '')} aria-hidden />}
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
        {duo && !pending && (
          <button
            className="instant-auto"
            aria-label="Automatic second photo"
            aria-pressed={auto}
            disabled={!!count || exposing}
            onClick={() => chooseAuto(!auto)}
          >
            <Layers2 size={16} /> {auto ? 'Auto' : 'Manual'}
          </button>
        )}
        {!pending && (
          <div className="instant-tools" inert={exposing}>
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
        {screenLight && !exposing && !count && !recording && (
          <div className="lamp-settings">
            <div role="group" aria-label="Light colour">
              <button aria-pressed={!warm} onClick={() => setWarm(false)}>
                White
              </button>
              <button aria-pressed={warm} onClick={() => setWarm(true)}>
                Warm
              </button>
            </div>
            <div role="group" aria-label="Light strength">
              <button aria-pressed={!extreme} onClick={() => setExtreme(false)}>
                Fill
              </button>
              <button aria-pressed={extreme} onClick={() => setExtreme(true)}>
                Max
              </button>
            </div>
          </div>
        )}
        {!pending && ready && (
          <div className="instant-status" role="status">
            {duo && (
              <span className="duo-steps" aria-label={first ? '2 of 2' : '1 of 2'}>
                <i />
                <i className={first ? 'filled' : ''} />
              </span>
            )}
            {exposing
              ? 'Hold still'
              : duo && first && auto
                ? 'Hold still for photo 2'
                : screenLight
                  ? 'Turn phone brightness up to 100%'
                  : duo
                    ? first
                      ? 'Take your second shot'
                      : auto
                        ? 'One tap for two shots'
                        : 'Take your first shot'
                    : destination}
          </div>
        )}
        {(issue || busy || (!ready && !pending && !preparing)) && (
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
      <div className="instant-controls" inert={exposing}>
        {pending ? (
          <div className="instant-review">
            {first && second && (
              <div className="instant-arrange">
                <button aria-label="Swap photos" onClick={() => rearrange(true)} disabled={busy || swapping}>
                  <ArrowLeftRight size={17} /> Swap
                </button>
                <button aria-label="Move inset" onClick={() => rearrange(false)} disabled={busy || swapping}>
                  <Move size={17} /> Move
                </button>
              </div>
            )}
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
            <small>
              {destination}
              {duo && retakes > 0 ? ' · ' + retakes + (retakes === 1 ? ' retake' : ' retakes') : ''}
            </small>
          </div>
        ) : (
          <>
            {duo && <div className="instant-recipient">{destination}</div>}
            <div className="instant-buttons">
              <button
                aria-label={torch ? 'Flash' : 'Screen light'}
                title={torch ? 'Flash' : 'Screen light'}
                aria-pressed={flash}
                disabled={!ready}
                onClick={toggleFlash}
              >
                {torch ? flash ? <Zap fill="currentColor" size={25} /> : <ZapOff size={25} /> : <Sun size={25} />}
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
                {recording ? (
                  <Square fill="currentColor" size={22} />
                ) : count ? (
                  <Square size={20} />
                ) : duo ? (
                  first ? (
                    <ScanFace size={30} />
                  ) : (
                    <Layers2 size={29} />
                  )
                ) : null}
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
                      revision.current++;
                      choose(m);
                      moveTo(0);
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
