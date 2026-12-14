import { useState, useEffect, useRef } from 'react';
import { localFile } from './cache';
import { useApp } from './store';
import { Sheet } from './UI';
import { RotateCw, Crop, FlipHorizontal } from 'lucide-react';
export function Picture({
  src,
  cache = true,
  alt = 'Shared photo',
}: {
  src: string;
  cache?: boolean;
  alt?: string;
}) {
  const { user } = useApp(),
    [url, set] = useState(''),
    root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let done = false,
      link = '';
    const ob = new IntersectionObserver(
      (entries) => {
        // The slide-in transition can queue both hidden and visible entries in the same frame.
        if (!entries.some((entry) => entry.isIntersecting)) return;
        ob.disconnect();
        void localFile(user.id, src, cache)
          .then((file) => {
            if (!done) {
              link = URL.createObjectURL(file);
              set(link);
            }
          })
          .catch(() => {
            if (!done) set('expired');
          });
      },
      { rootMargin: '380px' },
    );
    ob.observe(root.current!);
    return () => {
      done = true;
      ob.disconnect();
      if (link) URL.revokeObjectURL(link);
    };
  }, [src, cache, user.id]);
  return (
    <span ref={root} className="picture-cache">
      {url === 'expired' ? 'Photo unavailable' : url ? <img src={url} alt={alt} /> : <span>Photo</span>}
    </span>
  );
}
const filters = {
  Original: 'none',
  Dusk: 'sepia(23%) contrast(110%) saturate(145%)',
  Ink: 'grayscale(100%) contrast(120%)',
  Ice: 'hue-rotate(18deg) saturate(80%)',
  Film: 'sepia(52%) contrast(92%)',
  Pop: 'saturate(160%) contrast(115%)',
};
export function Editor({ file, done, cancel }: { file: File; done: (f: Blob) => void; cancel: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [image, set] = useState<ImageBitmap>(),
    [turn, rotate] = useState(0),
    [flip, mirror] = useState(false),
    [square, crop] = useState(false),
    [brightness, light] = useState(100),
    [filter, pick] = useState<keyof typeof filters>('Original'),
    [caption, write] = useState(''),
    [busy, wait] = useState(false);
  const { toast } = useApp();
  useEffect(() => {
    let alive = true,
      b: ImageBitmap | undefined;
    void createImageBitmap(file)
      .then((i) => {
        if (!alive) {
          i.close();
          return;
        }
        b = i;
        set(i);
      })
      .catch(() => toast('Unable to open photo'));
    return () => {
      alive = false;
      b?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);
  useEffect(() => {
    const c = canvas.current,
      ctx = c?.getContext('2d');
    if (!image || !c || !ctx) return;
    const ratio = Math.min(1, 1580 / Math.max(image.width, image.height));
    const w = Math.round(image.width * ratio),
      h = Math.round(image.height * ratio);
    c.width = square ? Math.min(w, h) : turn % 2 ? h : w;
    c.height = square ? Math.min(w, h) : turn % 2 ? w : h;
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    ctx.scale(flip ? -1 : 1, 1);
    ctx.rotate((turn * Math.PI) / 2);
    ctx.filter = (filter === 'Original' ? '' : filters[filter] + ' ') + 'brightness(' + brightness + '%)';
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
    ctx.restore();
    if (caption) {
      ctx.font = 'bold ' + Math.round(c.width / 15) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'black';
      ctx.shadowBlur = 6;
      ctx.fillStyle = 'white';
      ctx.fillText(caption, c.width / 2, c.height * 0.87, c.width * 0.94);
    }
  }, [image, turn, flip, square, brightness, filter, caption]);
  return (
    <Sheet title="Edit photo" close={cancel}>
      <div className="notebook editor">
        <canvas ref={canvas} />
        <div className="note-tabs rail">
          {(Object.keys(filters) as (keyof typeof filters)[]).map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => pick(f)}>
              {f}
            </button>
          ))}
        </div>
        <div className="note-tools">
          <button onClick={() => rotate(turn + 1)}>
            <RotateCw />
            Rotate
          </button>
          <button aria-pressed={square} onClick={() => crop(!square)}>
            <Crop />
            Square
          </button>
          <button onClick={() => mirror(!flip)}>
            <FlipHorizontal />
            Flip
          </button>
        </div>
        <label>
          Brightness
          <input
            aria-label="Brightness"
            type="range"
            value={brightness}
            min="40"
            max="160"
            onChange={(e) => light(Number(e.target.value))}
          />
        </label>
        <input
          placeholder="Add text to photo"
          maxLength={60}
          value={caption}
          onChange={(e) => write(e.target.value)}
        />
        <button
          className="primary"
          disabled={busy || !image}
          onClick={() => {
            wait(true);
            canvas.current?.toBlob(
              (v) => {
                if (v) done(v);
                else {
                  wait(false);
                  toast('Unable to process photo');
                }
              },
              'image/jpeg',
              0.93,
            );
          }}
        >
          Use photo
        </button>
      </div>
    </Sheet>
  );
}
