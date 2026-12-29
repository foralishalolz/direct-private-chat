import { Camera, X } from './symbols';
import './instant.css';
import dynamic from 'next/dynamic';
const Editor = dynamic(() => import('./PhotoLab'));
import { localFile, forget } from './cache';
import { useEffectEvent, useEffect, useRef, useState } from 'react';
import { ImagePlus, ZoomIn, ZoomOut } from 'lucide-react';
import { useApp } from './store';
import { Circle, Switch, useEscape } from './UI';
import { upload } from './api';

function Thumbnail({ file }: { file: File }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={ref} loading="lazy" decoding="async" alt={file.name} />;
}
export function PhotoGrid({
  peer,
  choose,
  batchDone,
  caption = '',
  canOnce = false,
  share = false,
  onCamera,
  onPrepared,
}: {
  peer?: string;
  batchDone?: () => void;
  choose: (src: string, once: boolean, caption: string, send: boolean, batch?: boolean) => void | Promise<void>;
  caption?: string;
  canOnce?: boolean;
  share?: boolean;
  onCamera?: () => void;
  onPrepared?: (photo: Blob) => void;
}) {
  const [once, toggle] = useState(false),
    [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  const [editing, edit] = useState<File>();
  const { toast } = useApp();
  const [batch, select] = useState<File[]>([]);
  const [completed, count] = useState(0);
  const [batchText, write] = useState(caption);
  async function sendBatch() {
    if (busy || !batch.length) return;
    setBusy(true);
    count(0);
    const failed: File[] = [];
    let text = batchText.trim();
    try {
      for (let i = 0; i < batch.length; i += 3) {
        const files = batch.slice(i, i + 3);
        const results = await Promise.allSettled(files.map((f) => upload(f, peer, once)));
        for (const [j, result] of results.entries()) {
          if (result.status === 'rejected') failed.push(files[j]);
          else
            try {
              await choose(result.value, once, text, true, true);
              text = '';
              write('');
            } catch {
              failed.push(files[j]);
            }
          count(i + j + 1);
        }
      }
      select(failed);
      if (failed.length) toast('Retry ' + failed.length + ' failed ' + (failed.length === 1 ? 'photo' : 'photos'));
      else batchDone?.();
    } finally {
      setBusy(false);
    }
  }
  function pick(f?: File) {
    if (f) {
      edit(f);
      if (file.current) file.current.value = '';
      if (camera.current) camera.current.value = '';
    }
  }
  async function save(f: Blob, one: boolean, text: string, send: boolean) {
    setBusy(true);
    try {
      if (onPrepared) {
        onPrepared(f);
        edit(undefined);
        return;
      }
      const src = await upload(f, peer, one, share, true);
      await choose(src, one, text, send);
      edit(undefined);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {editing && (
        <Editor
          source={editing}
          cancel={() => edit(undefined)}
          done={save}
          canOnce={canOnce}
          initialOnce={once}
          initialCaption={caption}
        />
      )}
      {canOnce && (
        <div className="once-row grouped">
          <span className="one-mark">1</span>View Once{' '}
          <Switch label="View Once" on={once} toggle={() => !busy && toggle(!once)} />
        </div>
      )}
      <input
        hidden
        type="file"
        multiple={canOnce}
        ref={file}
        accept="image/*"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          if (batch.length || files.length > 1) select([...batch, ...files]);
          else pick(files[0]);
        }}
      />
      <input
        hidden
        type="file"
        ref={camera}
        accept="image/*"
        capture="environment"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {batch.length > 0 ? (
        <div className="photo-batch">
          <div className="photo-selection">
            {batch.map((f, i) => (
              <button
                key={i}
                disabled={busy}
                aria-label={'Remove photo ' + (i + 1)}
                onClick={() => select(batch.filter((_, j) => j !== i))}
              >
                <Thumbnail file={f} />
                <b>{i + 1}</b>
                <X size={16} />
              </button>
            ))}
            <button disabled={busy} aria-label="Add photos" onClick={() => file.current?.click()}>
              <ImagePlus size={22} />
            </button>
          </div>
          <input
            placeholder="Add a caption"
            maxLength={5000}
            value={batchText}
            disabled={busy}
            onChange={(e) => write(e.target.value)}
          />
          {busy && <progress value={completed} max={batch.length} />}
          <div className="asset-buttons">
            <button className="secondary" disabled={busy} onClick={() => select([])}>
              Cancel
            </button>
            <button className="secondary" disabled={busy} onClick={sendBatch}>
              {busy
                ? `Uploading ${completed}/${batch.length}`
                : `Send ${batch.length} photo${batch.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      ) : (
        <div className="asset-buttons">
          <button className="secondary" disabled={busy} onClick={() => file.current?.click()}>
            <ImagePlus size={19} />
            {busy ? 'Uploading…' : 'Photo Library'}
          </button>
          <button disabled={busy} className="secondary" onClick={onCamera ?? (() => camera.current?.click())}>
            <Camera size={20} />
            Camera
          </button>
        </div>
      )}
    </>
  );
}
export function Lightbox() {
  const { photo, showPhoto, user, toast } = useApp(),
    [zoom, setZoom] = useState(false),
    [offset, shift] = useState([0, 0]);
  const last = useRef(0),
    drag = useRef([0, 0]),
    moved = useRef(false);
  const once = photo?.once;
  const [display, set] = useState(''),
    [attempt, retry] = useState(0),
    [failed, fail] = useState(false);
  useEffect(() => {
    if (!photo?.url.startsWith('/api/') || once) return;
    let link = '',
      disposed = false;
    void localFile(user.id, photo.url, !photo.temporary)
      .then((b) => {
        if (!disposed) {
          link = URL.createObjectURL(b);
          set(link);
        }
      })
      .catch(() => {
        if (!disposed) fail(true);
      });
    return () => {
      disposed = true;
      if (link) URL.revokeObjectURL(link);
    };
  }, [photo, user.id, once, attempt]);
  function close() {
    if (photo?.url.startsWith('blob:')) URL.revokeObjectURL(photo.url);
    showPhoto(null);
  }
  function toggle() {
    shift([0, 0]);
    setZoom(!zoom);
  }
  useEscape(close);
  const hide = useEffectEvent(close);
  useEffect(() => {
    if (!once) return;
    const dismiss = () => hide();
    window.addEventListener('blur', dismiss);
    document.addEventListener('visibilitychange', dismiss);
    return () => {
      window.removeEventListener('blur', dismiss);
      document.removeEventListener('visibilitychange', dismiss);
    };
  }, [once]);
  if (!photo) return null;
  return (
    <div
      className="lightbox full"
      data-layer
      onContextMenu={(e) => {
        if (once || photo.temporary) e.preventDefault();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      {!display &&
        !photo.preview &&
        photo.url.startsWith('/api/') &&
        (failed ? (
          <button
            className="retry-media"
            onClick={() => {
              fail(false);
              retry((v) => v + 1);
            }}
          >
            Photo unavailable · Retry
          </button>
        ) : (
          <span className="media-wait" role="status">
            Loading photo…
          </span>
        ))}
      <img
        draggable={false}
        src={display || photo.preview || (!photo.url.startsWith('/api/') ? photo.url : undefined)}
        alt={once ? 'View once' : 'Shared photo'}
        style={{
          WebkitTouchCallout: photo.temporary ? 'none' : undefined,
          transform: `translate3d(${offset[0]}px,${offset[1]}px,0) scale(${zoom ? 2 : 1})`,
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          moved.current = false;
          drag.current = [e.clientX - offset[0], e.clientY - offset[1]];
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const x = e.clientX - drag.current[0],
            y = e.clientY - drag.current[1];
          moved.current = Math.abs(x) + Math.abs(y) > 8;
          if (zoom) shift([Math.min(205, Math.max(-205, x)), Math.min(280, Math.max(-280, y))]);
          else if (Math.abs(y) > 95) close();
        }}
        onPointerUp={() => {
          if (!moved.current && Date.now() - last.current < 320) toggle();
          last.current = Date.now();
        }}
      />
      <div className="lightbox-bar">
        <Circle label="Close" onClick={close}>
          <X />
        </Circle>
        {!once && !photo.temporary && (
          <>
            <a download="bitchat-photo" href={display || photo.url}>
              Save
            </a>
            {display && (
              <button
                onClick={async () => {
                  await forget(user.id, photo.url);
                  close();
                  toast('Local copy removed');
                }}
              >
                Remove copy
              </button>
            )}
          </>
        )}
        {once && <b>View Once</b>}
        <Circle label="Zoom" onClick={toggle}>
          {zoom ? <ZoomOut /> : <ZoomIn />}
        </Circle>
      </div>
    </div>
  );
}
