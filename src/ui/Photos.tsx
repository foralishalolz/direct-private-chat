import './instant.css';
import dynamic from 'next/dynamic';
import type { PhotoSource } from './PhotoLab';
import { Flower, Sunset, PenLine } from 'lucide-react';
const Editor = dynamic(() => import('./PhotoLab'));
import { localFile, forget } from './cache';
import { useEffectEvent, useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useApp } from './store';
import { Circle, Switch, useEscape } from './UI';
import { upload } from './api';

export function PhotoGrid({
  peer,
  choose,
  caption = '',
  canOnce = false,
  share = false,
}: {
  peer?: string;
  choose: (src: string, once: boolean, caption: string, send: boolean) => void | Promise<void>;
  caption?: string;
  canOnce?: boolean;
  share?: boolean;
}) {
  const [once, toggle] = useState(false),
    [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  const [editing, edit] = useState<PhotoSource>();
  const { toast } = useApp();
  const [batch, select] = useState<File[]>([]);
  const [completed, count] = useState(0);
  async function sendBatch() {
    setBusy(true);
    count(0);
    const urls: string[] = [];
    try {
      for (let i = 0; i < batch.length; i += 3) {
        const results = await Promise.allSettled(batch.slice(i, i + 3).map((f) => upload(f, peer, once)));
        for (const result of results) if (result.status === 'fulfilled') urls.push(result.value);
        count(Math.min(i + 3, batch.length));
      }
      for (const [i, url] of urls.entries()) {
        await choose(url, once, i === (once ? 0 : urls.length - 1) ? caption : '', true);
      }
      if (urls.length < batch.length) toast(`${batch.length - urls.length} photos could not be uploaded`);
    } catch {
      toast('Could not finish sending photos');
    } finally {
      setBusy(false);
      select([]);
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
          if (files.length > 1) select(files);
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
        <div className="asset-buttons">
          <button className="secondary" disabled={busy} onClick={() => select([])}>
            Cancel
          </button>
          <button className="secondary" disabled={busy} onClick={sendBatch}>
            {busy ? `Uploading ${completed}/${batch.length}` : `Send ${batch.length} photos`}
          </button>
        </div>
      ) : (
        <div className="asset-buttons">
          <button className="secondary" disabled={busy} onClick={() => file.current?.click()}>
            <ImagePlus size={19} />
            {busy ? 'Uploading…' : 'Photo Library'}
          </button>
          <button disabled={busy} className="secondary" onClick={() => camera.current?.click()}>
            <Camera size={20} />
            Camera
          </button>
        </div>
      )}
      {canOnce && !batch.length && (
        <>
          <p className="helper">Doodle or color a page</p>
          <div className="page-picks">
            {(
              [
                ['Blank', PenLine],
                ['Mandala', Flower],
                ['Sunset', Sunset],
              ] as const
            ).map(([name, Icon]) => (
              <button key={name} onClick={() => edit(name)}>
                <Icon size={25} />
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      <p className="helper">Add stickers, text or a drawing. Uploaded photos expire after 24 hours.</p>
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
  const [display, set] = useState('');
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
      .catch(() => toast('Photo unavailable'));
    return () => {
      disposed = true;
      if (link) URL.revokeObjectURL(link);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo, user.id, once]);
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
        if (once) e.preventDefault();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <img
        src={display || (!photo.url.startsWith('/api/') ? photo.url : undefined)}
        alt={once ? 'View once' : 'Shared photo'}
        style={{ transform: `translate3d(${offset[0]}px,${offset[1]}px,0) scale(${zoom ? 2 : 1})` }}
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
