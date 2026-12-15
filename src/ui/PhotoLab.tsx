import { track } from './range';
import { useState, useRef, useEffect, useLayoutEffect, useMemo, type PointerEvent } from 'react';
import {
  RotateCw,
  Crop,
  FlipHorizontal,
  ArrowUp,
  PenLine,
  Smile,
  Undo2,
  Redo2,
  Type,
  SlidersHorizontal,
  WandSparkles,
  PaintBucket,
  Eraser,
} from 'lucide-react';
import { Sheet } from './UI';
import { paint } from './ink';
import { templates, paper, region, type PageName } from './art-board';
import { type Stroke, uid } from '@/lib/model';
import { Gem } from './GlassEmoji';
import './photo-lab.css';
const filters = {
  Original: 'none',
  Dusk: 'sepia(23%) contrast(110%) saturate(145%)',
  Ink: 'grayscale(100%) contrast(120%)',
  Ice: 'hue-rotate(18deg) saturate(80%)',
  Film: 'sepia(52%) contrast(92%)',
  Pop: 'saturate(160%) contrast(115%)',
};
const stamps = [
  '🥹',
  '❤️',
  '🌹',
  '🥰',
  '✨',
  '🔥',
  '💋',
  '😭',
  '🌸',
  '😈',
  '🎀',
  '🫶',
  '💜',
  '🦋',
  '💫',
  '🫧',
  '🐱',
  '🍓',
];
const brushes = [
  'Watercolor',
  'Airbrush',
  'Calligraphy',
  'Spray',
  'Crayon',
  'Pearl',
  'Fire',
  'Dots',
  'Sparkle',
  'Double',
  'Pen',
  'Glow',
  'Marker',
  'Rainbow',
  'Pencil',
  'Glitter',
  'Heart',
  'Star',
  'Arrow',
  'Circle',
  'Eraser',
];
const swatches = [
  '#17151b',
  '#ffffff',
  '#ff346b',
  '#ff9034',
  '#ffdf26',
  '#16cc85',
  '#31bdff',
  '#5861ff',
  '#af59ff',
  '#ee81dc',
];
type Entry = Stroke | { area: number; color: string };
type Mode = 'Draw' | 'Adjust' | 'Text' | 'Stickers' | 'Fill';
export type PhotoSource = File | PageName;
type Props = {
  source: PhotoSource;
  cancel: () => void;
  done: (picture: Blob, once: boolean, caption: string, send: boolean) => Promise<void>;
  canOnce: boolean;
  initialOnce: boolean;
  initialCaption: string;
};
const modes = [
  ['Adjust', SlidersHorizontal],
  ['Stickers', Smile],
  ['Text', Type],
  ['Draw', PenLine],
  ['Fill', PaintBucket],
] as const;
export default function PhotoLab({ source, cancel, done, canOnce, initialOnce, initialCaption }: Props) {
  const page = typeof source === 'string' ? source : undefined;
  const shapes = useMemo(() => (page ? templates[page]() : []), [page]);
  const [tab, mode] = useState<Mode>(page ? (page === 'Blank' ? 'Draw' : 'Fill') : 'Adjust'),
    [hd, quality] = useState(false);
  const [photo, set] = useState<ImageBitmap>(),
    [soft, portrait] = useState<ImageBitmap>(),
    [blur, soften] = useState(false);
  const [once, toggle] = useState(initialOnce),
    [caption, write] = useState(initialCaption),
    [busy, wait] = useState(''),
    [issue, fail] = useState('');
  const [turn, rotate] = useState(0),
    [flip, mirror] = useState(false),
    [square, crop] = useState(false),
    [light, adjust] = useState(100);
  const [filter, pick] = useState<keyof typeof filters>('Original');
  const [text, label] = useState(''),
    [pos, place] = useState([0.5, 0.84]),
    [textSize, font] = useState(24),
    [ink, letter] = useState(page ? '#17151b' : '#ffffff');
  const [opacity, fade] = useState(100);
  const [brush, tool] = useState('Pen'),
    [color, tint] = useState('#ff346b'),
    [size, width] = useState(4),
    [stamp, choose] = useState('❤️'),
    [scale, stretch] = useState(14);
  const [undo, commit] = useState<Entry[]>([]),
    [redo, restore] = useState<Entry[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    current = useRef<Stroke | null>(null),
    frame = useRef(0);
  const active = blur ? soft : photo;
  const colors = useMemo(() => {
    const result = new Map<number, string>();
    for (const v of undo) if ('area' in v) result.set(v.area, v.color);
    return result;
  }, [undo]);
  useEffect(() => {
    if (typeof source === 'string') return;
    let dead = false,
      bitmap: ImageBitmap | undefined;
    void (async () => {
      try {
        if (source.size > 45 * 1024 * 1024) throw Error();
        let image = await createImageBitmap(source);
        const ratio = 2880 / Math.max(image.width, image.height);
        if (ratio < 1) {
          const resized = await createImageBitmap(image, {
            resizeWidth: Math.max(1, Math.round(image.width * ratio)),
            resizeHeight: Math.max(1, Math.round(image.height * ratio)),
            resizeQuality: 'high',
          });
          image.close();
          image = resized;
        }
        if (dead) image.close();
        else {
          bitmap = image;
          set(image);
        }
      } catch {
        fail('Could not open this image. Choose a different photo under 45 MB.');
      }
    })();
    return () => {
      dead = true;
      bitmap?.close();
    };
  }, [source]);
  useEffect(() => () => soft?.close(), [soft]);
  useEffect(() => {
    const refresh = () => {
      if (overlay.current) mark(overlay.current);
    };
    window.addEventListener('ink-art', refresh);
    return () => {
      window.removeEventListener('ink-art', refresh);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  });
  function background(c: HTMLCanvasElement, limit: number) {
    const ctx = c.getContext('2d')!;
    if (page) {
      c.width = c.height = limit;
      paper(ctx, shapes, colors);
      return;
    }
    if (!active) return;
    const ratio = Math.min(1, limit / Math.max(active.width, active.height));
    const w = Math.max(1, Math.round(active.width * ratio)),
      h = Math.max(1, Math.round(active.height * ratio));
    c.width = square ? Math.min(w, h) : turn % 2 ? h : w;
    c.height = square ? Math.min(w, h) : turn % 2 ? w : h;
    ctx.save();
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.translate(c.width / 2, c.height / 2);
    ctx.scale(flip ? -1 : 1, 1);
    ctx.rotate((turn * Math.PI) / 2);
    ctx.filter = (filter === 'Original' ? '' : filters[filter] + ' ') + 'brightness(' + light + '%)';
    ctx.drawImage(active, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  function mark(c: HTMLCanvasElement) {
    const ctx = c.getContext('2d')!,
      w = c.width,
      h = c.height;
    ctx.clearRect(0, 0, w, h);
    for (const v of undo) if ('tool' in v) paint(ctx, v, w, h);
    if (current.current) paint(ctx, current.current, w, h);
    if (text) {
      ctx.save();
      ctx.font = 'bold ' + (textSize * w) / 400 + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ink;
      ctx.shadowColor = '#000b';
      ctx.shadowBlur = w / 100;
      ctx.fillText(text, w * pos[0], h * pos[1], w * 0.94);
      ctx.restore();
    }
  }
  useLayoutEffect(() => {
    const base = canvas.current!,
      layer = overlay.current!;
    if (!page && !active) return;
    background(base, 960);
    layer.width = base.width;
    layer.height = base.height;
    mark(layer);
    // Preview the final image at screen resolution. Export uses the original bitmap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, page, turn, flip, square, light, filter, colors]);
  useLayoutEffect(() => {
    mark(overlay.current!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undo, ink, text, pos, textSize]);
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    ];
  }
  function add(entry: Entry) {
    commit((list) => [...list, entry]);
    restore([]);
  }
  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || e.button !== 0 || busy || tab === 'Adjust') return;
    const [x, y] = point(e);
    if (tab === 'Fill') {
      add({ area: region(shapes, x, y, e.currentTarget.getContext('2d')!), color });
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tab === 'Text') {
      place([x, y]);
      return;
    }
    const sticker = tab === 'Stickers';
    current.current = {
      id: uid(),
      opacity: sticker ? 1 : opacity / 100,
      tool: sticker ? 'Emoji' : brush,
      stamp: sticker ? stamp : undefined,
      color,
      size: sticker ? scale : size,
      points: [[x, y]],
    };
    mark(e.currentTarget);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    if (tab === 'Text') {
      place(point(e));
      return;
    }
    const s = current.current;
    if (!s) return;
    if (s.tool === 'Emoji') s.points = [point(e)];
    else if (['Arrow', 'Heart', 'Star', 'Circle', 'Sparkle'].includes(s.tool)) s.points[1] = point(e);
    else if (s.points.length < 1800) s.points.push(point(e));
    if (!frame.current)
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        if (overlay.current) mark(overlay.current);
      });
  }
  function up(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || !current.current) return;
    const s = current.current;
    current.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    add(s);
  }
  async function enhance() {
    if (busy || !photo) return;
    if (soft) {
      soften(!blur);
      return;
    }
    wait('Finding portrait…');
    fail('');
    try {
      const ai = await import('./portrait');
      portrait(await ai.portrait(photo));
      soften(true);
    } catch (e) {
      fail(
        (e as Error).message === 'No person detected'
          ? 'No person detected. Try a portrait.'
          : 'Portrait blur is unavailable in this browser.',
      );
    } finally {
      wait('');
    }
  }
  async function finish(send: boolean) {
    if (busy || (!page && !active)) return;
    wait(send ? 'Sending…' : 'Preparing…');
    fail('');
    try {
      const result = document.createElement('canvas'),
        layer = document.createElement('canvas');
      background(result, hd ? 2880 : 1600);
      layer.width = result.width;
      layer.height = result.height;
      mark(layer);
      result.getContext('2d')!.drawImage(layer, 0, 0);
      const blob = await new Promise<Blob>((res, rej) =>
        result.toBlob((b) => (b ? res(b) : rej(Error('Unable to save image.'))), 'image/jpeg', hd ? 0.95 : 0.87),
      );
      await done(blob, once, caption, send);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait('');
    }
  }
  const hint =
    tab === 'Draw'
      ? 'Draw on the image'
      : tab === 'Stickers'
        ? 'Tap or drag to place a sticker'
        : tab === 'Text'
          ? 'Drag on the image to position text'
          : tab === 'Fill'
            ? 'Tap a region to fill it'
            : hd
              ? 'HD · Up to 2880 px'
              : 'Standard · Up to 1600 px';
  return (
    <Sheet large className="photo-lab" title={page ? 'Doodle' : 'Edit photo'} close={cancel} locked={!!busy}>
      <div className="lab-modes">
        <button title="High definition" aria-label="High definition" aria-pressed={hd} onClick={() => quality(!hd)}>
          HD
        </button>
        {modes.map(([t, I]) =>
          (t === 'Fill' && !page) || (t === 'Adjust' && page) ? null : (
            <button key={t} title={t} aria-label={t} aria-pressed={tab === t} onClick={() => mode(t)}>
              <I size={20} />
            </button>
          ),
        )}
        <button
          aria-label="Undo edit"
          disabled={!undo.length}
          onClick={() => {
            restore([...redo, undo.at(-1)!]);
            commit(undo.slice(0, -1));
          }}
        >
          <Undo2 size={19} />
        </button>
        <button
          aria-label="Redo edit"
          disabled={!redo.length}
          onClick={() => {
            commit([...undo, redo.at(-1)!]);
            restore(redo.slice(0, -1));
          }}
        >
          <Redo2 size={19} />
        </button>
      </div>
      <div className="lab-frame">
        <canvas ref={canvas} aria-hidden="true" />
        <canvas
          ref={overlay}
          aria-label="Edit canvas"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
        {busy && <span role="status">{busy}</span>}
      </div>
      <div className="lab-options">
        <small role={issue ? 'alert' : undefined}>{issue || hint}</small>
        {tab === 'Adjust' && (
          <>
            <div className="lab-actions rail">
              <button onClick={() => rotate((turn + 1) % 4)}>
                <RotateCw />
                Rotate
              </button>
              <button aria-pressed={square} onClick={() => crop(!square)}>
                <Crop />
                Square
              </button>
              <button aria-pressed={flip} onClick={() => mirror(!flip)}>
                <FlipHorizontal />
                Flip
              </button>
              <button aria-pressed={blur} disabled={!!busy || !photo} onClick={() => void enhance()}>
                <WandSparkles />
                AI portrait
              </button>
            </div>
            <div className="lab-actions rail">
              {(Object.keys(filters) as (keyof typeof filters)[]).map((f) => (
                <button key={f} aria-pressed={filter === f} onClick={() => pick(f)}>
                  {f}
                </button>
              ))}
            </div>
            <label>
              Brightness
              <input
                type="range"
                style={track(light, 40, 160)}
                min="40"
                max="160"
                value={light}
                onChange={(e) => adjust(+e.target.value)}
              />
            </label>
          </>
        )}
        {tab === 'Text' && (
          <>
            <input
              type="text"
              placeholder="Add text to photo"
              maxLength={60}
              value={text}
              onChange={(e) => label(e.target.value)}
            />
            <label>
              Text size
              <input
                type="range"
                style={track(textSize, 12, 72)}
                min="12"
                max="72"
                value={textSize}
                onChange={(e) => font(+e.target.value)}
              />
            </label>
          </>
        )}
        {tab === 'Stickers' && (
          <>
            <div className="lab-actions stamps rail">
              {stamps.map((s) => (
                <button key={s} aria-pressed={stamp === s} onClick={() => choose(s)} aria-label={s}>
                  <Gem glyph={s} />
                </button>
              ))}
            </div>
            <label>
              Sticker size
              <input
                type="range"
                style={track(scale, 7, 48)}
                min="7"
                max="48"
                value={scale}
                onChange={(e) => stretch(+e.target.value)}
              />
            </label>
          </>
        )}
        {tab === 'Draw' && (
          <>
            <div className="lab-actions rail">
              {brushes.map((b) => (
                <button key={b} aria-pressed={brush === b} onClick={() => tool(b)}>
                  {b === 'Eraser' && <Eraser />}
                  {b}
                </button>
              ))}
            </div>
            <label>
              Width
              <input
                type="range"
                style={track(size, 1, 25)}
                min="1"
                max="25"
                value={size}
                onChange={(e) => width(+e.target.value)}
              />
            </label>
            <label>
              Opacity
              <input
                type="range"
                style={track(opacity, 10, 100)}
                min="10"
                max="100"
                value={opacity}
                onChange={(e) => fade(+e.target.value)}
              />
            </label>
          </>
        )}
        {['Text', 'Draw', 'Fill'].includes(tab) && (
          <div className="lab-swatches">
            {swatches.map((c) => (
              <button
                key={c}
                style={{ background: c }}
                aria-label={c}
                aria-pressed={(tab === 'Text' ? ink : color) === c}
                onClick={() => (tab === 'Text' ? letter(c) : tint(c))}
              />
            ))}
            <input
              type="color"
              aria-label="Custom ink"
              value={tab === 'Text' ? ink : color}
              onChange={(e) => (tab === 'Text' ? letter(e.target.value) : tint(e.target.value))}
            />
          </div>
        )}
      </div>
      {canOnce && (
        <div className="lab-caption">
          <input
            type="text"
            maxLength={5000}
            placeholder="Add a caption…"
            value={caption}
            onChange={(e) => write(e.target.value)}
          />
          <button aria-label="View once" aria-pressed={once} onClick={() => toggle(!once)}>
            <span className="one-mark">1</span>
          </button>
        </div>
      )}
      <div className="lab-bottom">
        <button className="lab-use" disabled={!!busy || (!page && !photo)} onClick={() => void finish(false)}>
          Use photo
        </button>
        {canOnce && (
          <button
            className="lab-send"
            aria-label="Send photo"
            disabled={!!busy || (!page && !photo)}
            onClick={() => void finish(true)}
          >
            {once ? 'View once' : 'Send'}
            <ArrowUp size={20} strokeWidth={2.8} />
          </button>
        )}
      </div>
    </Sheet>
  );
}
