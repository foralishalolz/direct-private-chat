import { X } from './symbols';
import { useRef, useState, useEffect, type PointerEvent } from 'react';
import { Check, Eraser, Eye, Paintbrush, Undo2, LoaderCircle } from 'lucide-react';
import { composite, CutoutSession, exportCutout, surface } from './cutout';
import './cutout.css';

type Point = { x: number; y: number };
type Stroke = { restore: boolean; diameter: number; path: Point[] };
function paint(mask: HTMLCanvasElement, stroke: Stroke, from: Point, to: Point) {
  const ctx = mask.getContext('2d')!;
  ctx.globalCompositeOperation = stroke.restore ? 'source-over' : 'destination-out';
  ctx.lineWidth = stroke.diameter;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x + 0.001, to.y);
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

export default function CutoutEditor({
  source,
  close,
  apply,
}: {
  source: HTMLCanvasElement;
  close: () => void;
  apply: (file: Blob) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null),
    view = useRef<HTMLCanvasElement>(null);
  const [phase, status] = useState('Loading on-device tools…');
  const [error, warn] = useState(''),
    [size, resize] = useState(25),
    [original, compare] = useState(false);
  const [tool, select] = useState<'erase' | 'restore'>('erase');
  const [count, number] = useState(0);
  const [mask] = useState(() => surface(source.width, source.height));
  const base = useRef<HTMLCanvasElement | null>(null),
    history = useRef<Stroke[]>([]);
  const active = useRef<number | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    const dialog = modal.current!,
      canvas = view.current!;
    alive.current = true;
    dialog.showModal();
    canvas.getContext('2d')!.drawImage(source, 0, 0);
    const session = new CutoutSession();
    let cancelled = false;
    void session
      .mask(source, () => {
        if (!cancelled) status('Removing background…');
      })
      .catch((error) => {
        if (cancelled) return;
        warn(
          (error instanceof Error && error.message === 'No clear subject found.'
            ? error.message
            : 'Auto cutout unavailable.') + ' Use Erase to cut by hand.',
        );
        const manual = surface(source.width, source.height);
        manual.getContext('2d')!.fillRect(0, 0, manual.width, manual.height);
        return manual;
      })
      .then((start) => {
        if (cancelled || !start) return;
        base.current = start;
        mask.getContext('2d')!.drawImage(start, 0, 0);
        composite(canvas, source, mask);
        status('');
      })
      .finally(() => session.close());
    return () => {
      alive.current = false;
      cancelled = true;
      session.close();
      dialog.close();
    };
  }, [mask, source]);
  function toggle() {
    const canvas = view.current!;
    if (original) composite(canvas, source, mask);
    else {
      const c = canvas.getContext('2d')!;
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.drawImage(source, 0, 0);
    }
    compare(!original);
  }
  function draw(e: PointerEvent<HTMLCanvasElement>) {
    if (phase || original) return;
    const canvas = e.currentTarget;
    const bounds = canvas.getBoundingClientRect();
    const p = {
      x: ((e.clientX - bounds.left) * canvas.width) / bounds.width,
      y: ((e.clientY - bounds.top) * canvas.height) / bounds.height,
    };
    if (e.type === 'pointerdown') {
      if (active.current !== null || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      active.current = e.pointerId;
      history.current.push({ restore: tool === 'restore', diameter: (size * canvas.width) / bounds.width, path: [] });
      number(history.current.length);
      warn('');
    }
    if (e.pointerId !== active.current) return;
    const stroke = history.current[history.current.length - 1];
    paint(mask, stroke, stroke.path[stroke.path.length - 1] || p, p);
    stroke.path.push(p);
    composite(canvas, source, mask);
  }
  function undo() {
    if (!base.current || active.current !== null) return;
    history.current.pop();
    number(history.current.length);
    warn('');
    const c = mask.getContext('2d')!;
    c.clearRect(0, 0, mask.width, mask.height);
    c.drawImage(base.current, 0, 0);
    for (const stroke of history.current)
      stroke.path.forEach((point, i) => paint(mask, stroke, stroke.path[i - 1] || point, point));
    composite(view.current!, source, mask);
  }
  async function finish() {
    status('Preparing PNG…');
    try {
      const file = await exportCutout(view.current!);
      if (alive.current) apply(file);
    } catch (e) {
      status('');
      warn((e as Error).message);
    }
  }
  const disabled = !!phase || original;
  return (
    <dialog
      className="cut-editor"
      data-layer
      ref={modal}
      aria-label="Remove background"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <header>
        <button type="button" aria-label="Cancel cutout" onClick={close}>
          <X size={21} />
        </button>
        <strong>Remove background</strong>
        <button type="button" aria-label="Show original" aria-pressed={original} disabled={!!phase} onClick={toggle}>
          <Eye size={20} />
        </button>
      </header>
      <div className="cut-art">
        <canvas
          width={source.width}
          height={source.height}
          ref={view}
          aria-label="Background preview"
          onPointerDown={draw}
          onPointerMove={draw}
          onLostPointerCapture={(e) => {
            if (e.pointerId === active.current) active.current = null;
          }}
        />
        {phase ? (
          <span role="status">
            <LoaderCircle size={18} />
            {phase}
          </span>
        ) : original ? (
          <span>Original</span>
        ) : null}
      </div>
      {error && <div role="alert">{error}</div>}
      <div className="cut-tools">
        <button type="button" disabled={disabled} aria-pressed={tool === 'erase'} onClick={() => select('erase')}>
          <Eraser size={17} />
          Erase
        </button>
        <button type="button" disabled={disabled} aria-pressed={tool === 'restore'} onClick={() => select('restore')}>
          <Paintbrush size={17} />
          Restore
        </button>
        <button type="button" disabled={disabled || !count} onClick={undo} aria-label="Undo edit">
          <Undo2 size={19} />
        </button>
      </div>
      <label>
        Brush size
        <input
          aria-label="Brush size"
          type="range"
          min="3"
          max="68"
          value={size}
          disabled={disabled}
          onChange={(e) => resize(Number(e.target.value))}
        />
        <output>{size}</output>
      </label>
      <button
        type="button"
        className="cut-apply"
        disabled={disabled || (!count && !!error)}
        onClick={() => void finish()}
      >
        <Check size={19} />
        Use cutout
      </button>
    </dialog>
  );
}
