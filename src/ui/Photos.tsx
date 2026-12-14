import { Editor } from './Picture';
import { localFile, forget } from './cache';
import { useEffectEvent, useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, X, ZoomIn, ZoomOut } from 'lucide-react';
import { pictures } from '@/lib/model';
import { useApp } from './store';
import { Circle, Switch, useEscape } from './UI';
import { upload } from './api';

export function PhotoGrid({
  peer,
  choose,
  canOnce = false,
  share = false,
  items = pictures,
}: {
  peer?: string;
  choose: (src: string, once: boolean) => void;
  canOnce?: boolean;
  share?: boolean;
  items?: string[];
}) {
  const [once, toggle] = useState(false),
    [busy, setBusy] = useState(false);
  const { error } = useApp(),
    file = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  const [editing, edit] = useState<File>();
  function pick(f?: File) {
    if (f) {
      edit(f);
      if (file.current) file.current.value = '';
      if (camera.current) camera.current.value = '';
    }
  }
  async function save(f: Blob) {
    if (!f) return;
    edit(undefined);
    setBusy(true);
    try {
      const src = await upload(f, peer, once, share);
      choose(src, once);
    } catch (e) {
      error(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {editing && <Editor file={editing} cancel={() => edit(undefined)} done={(v) => void save(v)} />}
      {canOnce && (
        <div className="once-row grouped">
          <b>①</b>View Once <Switch label="View Once" on={once} toggle={() => toggle(!once)} />
        </div>
      )}
      <input
        hidden
        type="file"
        ref={file}
        accept="image/*"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      <input
        hidden
        type="file"
        ref={camera}
        accept="image/*"
        capture="environment"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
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
      <div className="picture-grid">
        {items.map((src, i) => (
          <button
            key={src + i}
            disabled={busy}
            aria-label={'Photo ' + (i + 1)}
            onClick={() => choose(src, once)}
          >
            <img src={src} alt="" />
          </button>
        ))}
      </div>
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
        {once && <b>① View Once</b>}
        <Circle label="Zoom" onClick={toggle}>
          {zoom ? <ZoomOut /> : <ZoomIn />}
        </Circle>
      </div>
    </div>
  );
}
