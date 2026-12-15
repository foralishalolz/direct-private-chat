import { useEffect, useRef, useState } from 'react';
import { Camera, SwitchCamera, Video, Mic, MicOff, RotateCcw, Send, Square } from 'lucide-react';
import { firstName } from '@/lib/model';
import { Sheet } from './UI';
import { useApp } from './store';
import { upload } from './api';

const limit = 15;
type Mode = 'photo' | 'video';
type Shot = { file: Blob; kind: 'instantPhoto' | 'instantVideo' };

function stop(stream?: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

export default function Instant({
  peer,
  close,
  send,
}: {
  peer: string;
  close: () => void;
  send: (url: string, type: Shot['kind']) => void;
}) {
  const { people, buzz } = useApp();
  const [mode, choose] = useState<Mode>('photo'),
    [front, flip] = useState(true),
    [sound, mic] = useState(false);
  const [ready, enable] = useState(false),
    [recording, record] = useState(false),
    [seconds, elapsed] = useState(0);
  const [issue, fail] = useState(''),
    [busy, wait] = useState(false),
    [retry, reset] = useState(0),
    [pending, save] = useState<Shot>();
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
    if (pending) return;
    const el = camera.current!;
    let dead = false,
      stream: MediaStream | undefined;
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Error();
        const got = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: front ? 'user' : 'environment' },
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
        if (!dead) enable(true);
      } catch {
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
  }, [front, audio, retry, pending]);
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
  function restart() {
    enable(false);
    fail('');
    save(undefined);
    reset((n) => n + 1);
  }
  async function deliver(shot: Shot) {
    if (!alive.current || lock.current || cancelled.current) return;
    lock.current = true;
    wait(true);
    save(shot);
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
  function snap() {
    const el = camera.current;
    if (!el || !el.videoWidth || lock.current || pending || !ready) return;
    if (!video) {
      enable(false);
      const c = document.createElement('canvas');
      c.width = el.videoWidth;
      c.height = el.videoHeight;
      c.getContext('2d')!.drawImage(el, 0, 0);
      c.toBlob(
        (f) => {
          if (f) void deliver({ file: f, kind: 'instantPhoto' });
          else {
            enable(true);
            fail('Try another photo.');
          }
        },
        'image/jpeg',
        0.91,
      );
      return;
    }
    if (recorder.current) {
      if (recorder.current.state === 'recording') recorder.current.stop();
      return;
    }
    try {
      const mimeType = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp8,opus',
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
        void deliver({ file: new Blob(data, { type: mimeType.split(';')[0] }), kind: 'instantVideo' });
      };
      r.start(500);
      recorder.current = r;
      elapsed(0);
      record(true);
      buzz();
    } catch {
      fail('Video recording is unavailable in this browser. Try Photo.');
    }
  }
  const icon = recording ? (
    <Square fill="currentColor" size={21} />
  ) : video ? (
    <Video size={28} />
  ) : (
    <Camera size={29} />
  );
  return (
    <Sheet
      title="Instants"
      className="instant-sheet"
      large
      close={close}
      locked={busy}
      onDismiss={() => {
        cancelled.current = true;
      }}
    >
      <div className="instant-view">
        <video
          muted
          playsInline
          autoPlay
          ref={camera}
          className={front ? 'mirror-camera' : ''}
          aria-label="Live camera"
        />
        <div className="instant-status">
          {recording ? <b>● 0:{String(seconds).padStart(2, '0')} / 0:15</b> : <>For {firstName(people[peer])}</>}
        </div>
        {(issue || busy || !ready) && (
          <div className="instant-info" role="status">
            {busy ? 'Sending Instant…' : issue || 'Starting camera…'}
            {issue && !busy && (
              <div>
                {pending && (
                  <button onClick={() => void deliver(pending)}>
                    <Send size={17} />
                    Retry send
                  </button>
                )}
                <button onClick={restart}>
                  <RotateCcw size={17} />
                  {pending ? 'Retake' : 'Try again'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="instant-controls">
        <div className="instant-modes">
          {(['photo', 'video'] as const).map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              disabled={recording || !!pending || (m === 'video' && !canRecord)}
              onClick={() => {
                if (mode !== m) {
                  choose(m);
                  restart();
                }
              }}
            >
              {m === 'photo' ? 'Photo' : 'Video'}
            </button>
          ))}
        </div>
        <div className="instant-buttons">
          {video ? (
            <button
              aria-label={audio ? 'Mute microphone' : 'Enable microphone'}
              disabled={recording || !!pending}
              aria-pressed={audio}
              onClick={() => {
                mic(!sound);
                restart();
              }}
            >
              {audio ? <Mic /> : <MicOff />}
            </button>
          ) : (
            <span />
          )}
          <button
            className={'shutter ' + (video ? 'movie ' : '') + (recording ? 'rolling' : '')}
            aria-label={recording ? 'Stop and send video' : video ? 'Record video' : 'Take and send photo'}
            onClick={snap}
            disabled={!ready || !!pending}
          >
            {icon}
          </button>
          <button
            aria-label="Switch camera"
            disabled={recording || !!pending}
            onClick={() => {
              flip(!front);
              restart();
            }}
          >
            <SwitchCamera />
          </button>
        </div>
        <p>{video ? 'Stop to send, or it sends at 15 seconds.' : 'Tap to take and send a photo.'} Opens once.</p>
      </div>
    </Sheet>
  );
}
