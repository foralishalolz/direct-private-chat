import { X } from './symbols';
import { Bin } from '@/ui/icons';
import { useEffectEvent, useEffect, useRef, useState, type CSSProperties } from 'react';
import { FileAudio, Pause, Play } from 'lucide-react';
import { duration, type Draft } from '@/lib/model';
import { localFile } from './cache';
import { upload } from './api';
import { useApp } from './store';
import { HoldSend } from './UI';

export function Waveform({ ratio = 0, playing = false, n = 41 }: { ratio?: number; playing?: boolean; n?: number }) {
  return (
    <span className={'waveform ' + (playing ? 'running' : '')}>
      {Array.from({ length: n }, (_, i) => (
        <i
          key={i}
          className={i / n < ratio ? 'filled' : ''}
          style={
            {
              height: 15 + 74 * Math.abs(Math.sin(4.2 * i) * Math.cos(i / 7 + 0.6)) + '%',
              animationDelay: `-${(i * 71) % 630}ms`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}
export function Player({
  src,
  seconds,
  transcript,
  cache = true,
}: {
  cache?: boolean;
  src: string;
  seconds: number;
  transcript?: string;
}) {
  const { toast, user } = useApp();
  const [recording, loaded] = useState('');
  useEffect(() => {
    if (!cache || !src.startsWith('/api/media/')) return;
    let stopped = false,
      url = '';
    void localFile(user.id, src)
      .then((file) => {
        if (!stopped) {
          url = URL.createObjectURL(file);
          loaded(url);
        }
      })
      .catch(() => {
        if (!stopped) loaded(src);
      });
    return () => {
      stopped = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [user.id, src, cache]);
  const playSrc = cache && src.startsWith('/api/media/') ? recording : src;
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, play] = useState(false),
    [speed, setSpeed] = useState(1),
    [t, setT] = useState(0),
    [len, setLen] = useState(seconds);
  const ratio = t / Math.max(1, len),
    words = transcript?.split(' ') || [];
  function toggle() {
    const a = ref.current!;
    if (a.paused) {
      document.querySelectorAll('audio').forEach((b) => {
        if (b !== a && !b.srcObject) b.pause();
      });
      a.playbackRate = speed;
      a.play().catch(() => toast('This recording couldn’t be played.'));
    } else a.pause();
  }
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setT(ref.current?.currentTime || 0), 60);
    return () => clearInterval(id);
  }, [playing]);
  return (
    <div className={'audio-block ' + (transcript ? 'transcript' : '')}>
      <audio
        preload="metadata"
        ref={ref}
        src={playSrc || undefined}
        onLoadedMetadata={(e) => {
          const n = e.currentTarget.duration;
          if (Number.isFinite(n) && n > 0) setLen(Math.round(n));
        }}
        onPlay={() => play(true)}
        onPause={() => play(false)}
        onEnded={() => {
          play(false);
          setT(0);
        }}
      />
      <div className="player">
        <button className="play-icon" disabled={!playSrc} onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
        </button>
        <button
          className="wave-btn"
          aria-label="Seek recording"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const pos = ((e.clientX - r.left) * len) / r.width;
            setT(pos);
            if (ref.current) ref.current.currentTime = Math.max(0, pos);
          }}
        >
          <Waveform ratio={ratio} playing={playing} n={transcript ? 54 : 32} />
        </button>
        <small>{duration(t ? Math.max(0, len - t) : len)}</small>
        <button
          className="speed"
          aria-label="Playback speed"
          onClick={() => {
            const n = speed === 2 ? 1 : speed + 0.5;
            ref.current!.playbackRate = n;
            setSpeed(n);
          }}
        >
          {speed}x
        </button>
      </div>
      {transcript && (
        <p>
          {words.map((word, i) => (
            <span key={i} className={playing && i === Math.floor(ratio * words.length) ? 'spoken' : ''}>
              {word}{' '}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
export function RecordNote({
  peer,
  send,
  close,
}: {
  peer: string;
  send: (d: Draft, options: boolean) => void;
  close: () => void;
}) {
  const { toast } = useApp(),
    [seconds, setSeconds] = useState(0),
    [status, setStatus] = useState<'waiting' | 'recording' | 'uploading' | 'file'>('waiting');
  const recorder = useRef<MediaRecorder | null>(null),
    file = useRef<HTMLInputElement>(null),
    start = useRef(0),
    save = useRef(false),
    showOptions = useRef(false);
  async function attach(blob: Blob, len: number) {
    setStatus('uploading');
    try {
      const url = await upload(blob, peer);
      send({ kind: 'audio', url, duration: len, text: 'Voice message' }, showOptions.current);
      close();
    } catch (e) {
      toast((e as Error).message);
      setStatus('file');
    }
  }
  const uploadRecording = useEffectEvent((data: Blob, seconds: number) => attach(data, seconds));
  const unavailable = useEffectEvent(() => {
    setStatus('file');
    toast('Microphone unavailable. Choose an audio file instead.');
  });
  useEffect(() => {
    let alive = true,
      timer: ReturnType<typeof setInterval>,
      stream: MediaStream | undefined;
    async function init() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!alive) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const r = new MediaRecorder(stream),
          chunks: Blob[] = [];
        recorder.current = r;
        r.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        r.onstop = () => {
          stream?.getTracks().forEach((t) => t.stop());
          clearInterval(timer);
          if (save.current && alive)
            void uploadRecording(
              new Blob(chunks, { type: r.mimeType }),
              Math.max(1, Math.round((Date.now() - start.current) / 1000)),
            );
        };
        r.start();
        start.current = Date.now();
        setStatus('recording');
        timer = setInterval(() => {
          const s = Math.floor((Date.now() - start.current) / 1000);
          setSeconds(s);
          if (s >= 120 && r.state === 'recording') {
            save.current = true;
            showOptions.current = true;
            r.stop();
          }
        }, 200);
      } catch {
        stream?.getTracks().forEach((t) => t.stop());
        if (alive) unavailable();
      }
    }
    void init();
    return () => {
      alive = false;
      clearInterval(timer);
      if (recorder.current?.state === 'recording') recorder.current.stop();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <div className="record-note glass">
      <button aria-label="Cancel recording" disabled={status === 'uploading'} onClick={close} className="danger">
        {status === 'recording' ? <Bin size={21} /> : <X />}
      </button>
      {status === 'file' ? (
        <>
          <input
            ref={file}
            type="file"
            hidden
            accept="audio/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const url = URL.createObjectURL(f);
              const a = new Audio(url);
              a.onloadedmetadata = () => {
                URL.revokeObjectURL(url);
                showOptions.current = true;
                void attach(f, Number.isFinite(a.duration) ? Math.ceil(a.duration) : 0);
              };
              a.onerror = () => {
                URL.revokeObjectURL(url);
                toast('Choose a playable audio file.');
              };
            }}
          />
          <button onClick={() => file.current?.click()}>
            <FileAudio size={18} />
            Choose Audio
          </button>
        </>
      ) : (
        <>
          <Waveform playing={status === 'recording'} n={38} />
          <b>{status === 'recording' ? duration(seconds) : status === 'waiting' ? 'Connecting…' : 'Uploading…'}</b>
          <HoldSend
            label="Send voice note"
            disabled={status !== 'recording'}
            send={() => {
              if (recorder.current?.state === 'recording') {
                save.current = true;
                showOptions.current = false;
                recorder.current.stop();
              }
            }}
            options={() => {
              if (recorder.current?.state === 'recording') {
                save.current = true;
                showOptions.current = true;
                recorder.current.stop();
              }
            }}
          />
        </>
      )}
    </div>
  );
}
