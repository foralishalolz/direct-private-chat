import { Plus, X } from './symbols';
import { useEffect, useState, useRef } from 'react';
import { Film, Play, Download } from 'lucide-react';
import { cachedFile, localFile } from './cache';
import { useApp } from './store';
import { upload } from './api';

export function ChatVideo({ src, cache = true }: { src: string; cache?: boolean }) {
  const { user } = useApp();
  const [playing, open] = useState(false),
    [url, setUrl] = useState(''),
    [failed, fail] = useState(false);
  useEffect(() => {
    if (!playing) return;
    let active = true,
      object = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (cache ? cachedFile(user.id, src) : Promise.resolve(undefined))
      .then((file) => {
        if (!active) return;
        if (file) {
          object = URL.createObjectURL(file);
          setUrl(object);
          return;
        }
        setUrl(src);
        if (cache)
          timer = setTimeout(() => {
            if (active) void localFile(user.id, src).catch(() => {});
          }, 1800);
      })
      .catch(() => {
        if (active) setUrl(src);
      });
    return () => {
      active = false;
      clearTimeout(timer);
      if (object) URL.revokeObjectURL(object);
    };
  }, [playing, src, cache, user.id]);
  return (
    <div className="video-message" onPointerDown={(e) => e.stopPropagation()}>
      {!playing ? (
        <button className="video-cover" aria-label="Play shared video" onClick={() => open(true)}>
          <span>
            <Play fill="currentColor" size={26} />
          </span>
          <strong>Video</strong>
          <small>Tap to play</small>
        </button>
      ) : failed ? (
        <button
          className="video-cover"
          onClick={() => {
            fail(false);
            setUrl('');
            open(false);
          }}
        >
          Video unavailable · Retry
        </button>
      ) : url ? (
        <>
          <video src={url} controls autoPlay playsInline preload="metadata" onError={() => fail(true)} />
          {cache && (
            <a href={url} download="bitchat-video" aria-label="Download video">
              <Download size={15} /> Save video
            </a>
          )}
        </>
      ) : (
        <span role="status" className="video-cover">
          Loading video…
        </span>
      )}
    </div>
  );
}
export function VideoPicker({
  peer,
  group,
  done,
  close,
}: {
  peer?: string;
  group?: string;
  done: (url: string, caption: string) => void | Promise<void>;
  close: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [files, select] = useState<File[]>([]),
    [caption, write] = useState(''),
    [busy, wait] = useState(false),
    [progress, setProgress] = useState('');
  const { toast } = useApp();
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function send() {
    if (busy || !files.length) return;
    wait(true);
    let note = caption.trim(),
      failed: File[] = [];
    for (const [i, file] of files.entries()) {
      setProgress('Uploading ' + (i + 1) + ' of ' + files.length);
      try {
        const url = await upload(file, peer, false, false, true, false, group);
        if (!active.current) return;
        await done(url, note);
        note = '';
        write('');
      } catch (e) {
        failed.push(file);
        toast((e as Error).message || 'Upload failed. Retry.');
      }
    }
    if (!active.current) return;
    select(failed);
    wait(false);
    setProgress('');
    if (!failed.length) close();
  }
  return (
    <div className="video-picker">
      <input
        hidden
        ref={input}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        multiple
        onChange={(e) => {
          const picked = Array.from(e.target.files || []);
          e.target.value = '';
          const supported = picked.filter(
            (f) =>
              ['video/mp4', 'video/webm', 'video/quicktime'].includes(f.type) &&
              f.size > 0 &&
              f.size <= 20 * 1024 * 1024,
          );
          if (supported.length !== picked.length) toast('Choose MP4, WebM or MOV files up to 20 MB each.');
          select((v) => [...v, ...supported].slice(0, 12));
        }}
      />
      {!files.length && (
        <div className="video-pick-empty">
          <Film size={32} />
          <strong>Send videos</strong>
          <small>MP4, WebM or MOV · Up to 20 MB each</small>
        </div>
      )}
      {files.map((f, i) => (
        <div className="video-pick-row" key={f.name + i}>
          <Film size={20} />
          <span>
            <b>{f.name}</b>
            <small>{(f.size / 1048576).toFixed(1)} MB</small>
          </span>
          <button
            aria-label={'Remove ' + f.name}
            disabled={busy}
            onClick={() => select((v) => v.filter((_, j) => j !== i))}
          >
            <X size={18} />
          </button>
        </div>
      ))}
      <button className="secondary" disabled={busy || files.length === 12} onClick={() => input.current?.click()}>
        <Plus size={18} /> Choose videos
      </button>
      {!!files.length && (
        <>
          <input
            aria-label="Video caption"
            placeholder="Add a caption"
            maxLength={group ? 3000 : 5000}
            value={caption}
            disabled={busy}
            onChange={(e) => write(e.target.value)}
          />
          <button className="primary" disabled={busy} onClick={() => void send()}>
            {busy ? progress : 'Send ' + files.length + (files.length === 1 ? ' video' : ' videos')}
          </button>
        </>
      )}
    </div>
  );
}
