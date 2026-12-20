import { X } from './symbols';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { bubbleEffects, screenEffects } from '@/lib/model';
import { useApp } from './store';
import { Circle, Segments, SendButton, useEscape } from './UI';

const tau = Math.PI * 2;
const colors = ['#ff453a', '#ff9f0a', '#ffd60a', '#30d158', '#0a84ff', '#bf5af2', '#ff375f', '#5ac8fa'];
function rand(i: number) {
  const r = Math.sin(44.71 * i + 61.46) * 25603;
  return r - Math.floor(r);
}
function heart(c: CanvasRenderingContext2D, size: number) {
  c.save();
  c.scale(size / 100, size / 100);
  c.beginPath();
  c.moveTo(0, 45);
  c.bezierCurveTo(-96, -21, -25, -68, 0, -30);
  c.bezierCurveTo(25, -68, 96, -21, 0, 45);
  const g = c.createRadialGradient(-25, -29, 2, 0, 0, 62);
  g.addColorStop(0, '#ff9db3');
  g.addColorStop(0.32, '#ff3459');
  g.addColorStop(1, '#e70037');
  c.fillStyle = g;
  c.fill();
  c.restore();
}
function frame(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  name: string,
  text: string,
  t: number,
  originX: number,
  originY: number,
) {
  c.clearRect(0, 0, w, h);
  c.save();
  c.globalAlpha = Math.max(0, Math.min(1, t * 6, (3.65 - t) * 2.5));
  if (name === 'Spotlight') {
    const x = originX - Math.max(0, 1 - t * 1.3) ** 2 * w,
      y = originY - Math.max(0, 1 - t * 1.2) * h * 0.5,
      r = 120 + Math.max(0, t - 2.55) ** 2 * h;
    const g = c.createRadialGradient(x, y, r * 0.52, x, y, r);
    g.addColorStop(0, '#fff0');
    g.addColorStop(1, '#000d');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
  if (name === 'Lasers' || name === 'Fireworks' || name === 'Celebration') {
    c.fillStyle = name === 'Celebration' ? '#13081bb0' : '#020513d9';
    c.fillRect(0, 0, w, h);
  }
  if (name === 'Heartbeat') {
    const cx = w * 0.5,
      cy = h * 0.43;
    const x = cx + (originX - cx) * Math.exp(-5 * t),
      y = cy + (originY - cy) * Math.exp(-5 * t);
    const size = Math.min(w * 0.39, h * 0.24, 185);
    const pulse = (u: number) => Math.exp(-110 * (u - 0.15) ** 2) + 0.56 * Math.exp(-140 * (u - 0.39) ** 2);
    const u = t % 0.97;
    c.save();
    c.translate(x, y);
    for (let i = 0; i < 4; i++) {
      const life = t - 0.97 * i;
      if (life <= 0 || life >= 1.65) continue;
      c.save();
      c.globalAlpha *= Math.sin((Math.PI * life) / 1.65) * 0.55;
      c.strokeStyle = '#dd93ff';
      c.lineWidth = 4 * (1 - life / 1.65);
      c.beginPath();
      c.arc(0, 0, size * (0.43 + life * 1.38), 0, tau);
      c.stroke();
      c.restore();
    }
    for (let i = 0; i < 24; i++) {
      const a = (tau * i) / 24 + t * 0.16,
        r = size * (0.6 + rand(i) * 0.83 + 0.13 * pulse(u));
      c.save();
      c.translate(Math.cos(a) * r, Math.sin(a) * r);
      c.rotate(a + t * 0.8);
      c.fillStyle = i % 2 ? '#fff2fc' : '#daabff';
      const ray = 2 + rand(i + 4) * 6;
      c.fillRect(-1, -ray, 2, ray * 2);
      c.fillRect(-ray, -1, ray * 2, 2);
      c.restore();
    }
    heart(c, size * (1 + 0.18 * pulse(u)) * (1 - Math.exp(-8 * t)));
    c.restore();
  } else if (name === 'Love') {
    for (let i = 7; i >= 0; i--) {
      const s = t - i * 0.14;
      if (s < 0) continue;
      const x = originX - (i === 0 ? w * 0.25 : w * rand(i) * 0.62) * Math.min(1, s * 1.7) + 13 * Math.sin(s * 6 + i);
      c.save();
      c.translate(x, originY - h * (s * 0.16 + Math.max(0, s - 0.9) ** 1.4 * 0.28));
      c.rotate(0.16 * Math.sin(i + s * 5));
      heart(c, (i === 0 ? Math.min(205, w * 0.54) : 55 * rand(i) + 16) * (1 - Math.exp(-6 * s) * Math.cos(9 * s)));
      c.restore();
    }
  } else if (name === 'Balloons') {
    for (let i = 0; i < 21; i++) {
      const s = t - 1.85 * rand(i + 10);
      if (s < 0) continue;
      const r = 27 + rand(i) * 25,
        x = w * rand(i + 37) + 21 * Math.sin(3 * s + i),
        y = h + 74 - s * (h * 0.57 + 105 * rand(i + 73)),
        color = colors[i % 8];
      c.save();
      c.translate(x, y);
      c.rotate(0.12 * Math.sin(i + s * 4));
      c.strokeStyle = color;
      c.beginPath();
      c.moveTo(0, r * 1.2);
      c.bezierCurveTo(-9, r + 23, 16, r + 51, 0, r + 75);
      c.stroke();
      c.beginPath();
      c.moveTo(0, r * 1.1);
      c.lineTo(-5, r * 1.2 + 7);
      c.lineTo(5, r * 1.2 + 7);
      c.fillStyle = color;
      c.fill();
      const g = c.createRadialGradient(-r * 0.4, -r * 0.66, 1, 0, 0, r * 1.22);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.22, color + 'dd');
      g.addColorStop(0.75, color);
      g.addColorStop(1, color + 'ba');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(0, 0, r, r * 1.2, 0, 0, tau);
      c.fill();
      c.fillStyle = '#ffffff99';
      c.beginPath();
      c.ellipse(-r * 0.38, -r * 0.72, r * 0.24, r * 0.077, -0.52, 0, tau);
      c.fill();
      c.restore();
    }
  } else if (name === 'Confetti' || name === 'Celebration') {
    for (let i = 0; i < 185; i++) {
      const s = t - rand(i + 22) * 1.1;
      if (s < 0) continue;
      const gold = name === 'Celebration';
      const x = gold ? w + 40 - (w + 80) * s * rand(i + 30) : w * rand(i) + 30 * Math.cos(i + s * 4),
        y = gold ? -20 + h * s * (0.12 + rand(i) * 0.55) : -20 + s * h * (0.32 + 0.23 * rand(i + 11));
      c.save();
      c.translate(x, y);
      c.rotate(s * 5 + i);
      c.scale(0.15 + Math.abs(Math.cos(7 * s + i)), 1);
      c.fillStyle = gold ? (i % 4 ? '#ffd340' : '#fffbcc') : colors[i % 8];
      if (gold) {
        c.fillRect(-1, -6, 2, 12);
        c.fillRect(-6, -1, 12, 2);
      } else c.fillRect(-3, -6, i % 2 ? 6 : 3, i % 2 ? 11 : 17);
      c.restore();
    }
  } else if (name === 'Lasers') {
    c.globalCompositeOperation = 'lighter';
    c.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const a = (tau * i) / 9 + t * 2 + Math.sin(3 * t + i);
      c.strokeStyle = colors[i % 8];
      c.shadowColor = colors[i % 8];
      c.shadowBlur = 14;
      c.beginPath();
      c.moveTo(originX, originY);
      c.lineTo(originX + h * 2 * Math.cos(a), originY + h * 2 * Math.sin(a));
      c.stroke();
    }
    for (let i = 0; i < 27; i++) {
      c.fillStyle = colors[i % 8];
      c.fillRect(w * rand(i), (h * (rand(i + 1) + t * 0.1)) % h, 3, 3);
    }
  } else if (name === 'Fireworks') {
    c.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 6; j++) {
      const s = t - 0.15 - j * 0.42;
      if (s < 0 || s > 1.4) continue;
      const x = (0.18 + 0.62 * rand(j + 21)) * w,
        y = (0.14 + 0.48 * rand(j + 33)) * h;
      c.save();
      c.globalAlpha *= Math.max(0, 1 - s * 0.72);
      c.lineWidth = 2;
      c.lineCap = 'round';
      for (let i = 0; i < 82; i++) {
        const a = i * 2.4,
          speed = 40 + rand(i + j) * 165,
          dx = Math.cos(a) * speed,
          dy = Math.sin(a) * speed;
        c.strokeStyle = i % 5 ? colors[(j + 2) % 8] : '#fff';
        c.beginPath();
        c.moveTo(x + dx * s, y + dy * s + 93 * s * s);
        c.lineTo(x + dx * (s - 0.055), y + dy * (s - 0.055) + 93 * (s - 0.055) ** 2);
        c.stroke();
      }
      c.restore();
    }
  } else if (name === 'Echo') {
    for (let i = 0; i < 28; i++) {
      const s = (t - rand(3 * i) * 0.6 - (i > 13 ? 0.85 : 0)) * 0.73;
      if (s < 0) continue;
      c.save();
      c.translate(originX + s * (w * rand(i + 22) * 1.3 - originX), originY - s * h * (0.2 + rand(i + 6) * 0.73));
      c.scale(0.4 + rand(i), 0.4 + rand(i));
      c.font = '16px sans-serif';
      const label = text.slice(0, 20),
        l = c.measureText(label).width + 25;
      c.fillStyle = '#8d36d5';
      c.beginPath();
      c.roundRect(-l / 2, -18, l, 36, 18);
      c.fill();
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.fillText(label, 0, 6);
      c.restore();
    }
  }
  c.restore();
}
export function ScreenEffect({
  name,
  text = '',
  loop = false,
  end,
}: {
  name: string;
  text?: string;
  loop?: boolean;
  end?: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    finish = useRef(end);
  useEffect(() => {
    finish.current = end;
  }, [end]);
  const { desk } = useApp();
  useEffect(() => {
    const node = ref.current,
      c = node?.getContext('2d');
    if (!node || !c) return;
    const start = performance.now(),
      reduced = !desk.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const anchor = node.parentElement?.querySelector('.fx-center .msg-bubble');
    let x = 0,
      y = 0,
      cancel = 0;
    let id = 0,
      w = 0,
      h = 0;
    const tick = (time: number) => {
      if (node.clientWidth !== w || node.clientHeight !== h) {
        w = node.clientWidth;
        h = node.clientHeight;
        const ratio = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2400000 / Math.max(1, w * h)));
        const box = anchor?.getBoundingClientRect(),
          bounds = node.getBoundingClientRect();
        x = box ? box.left + box.width / 2 - bounds.left : w * 0.73;
        y = box ? box.top + box.height / 2 - bounds.top : h * 0.79;
        node.width = w * ratio;
        node.height = h * ratio;
        c.scale(ratio, ratio);
      }
      const sec = (time - start) / 1000;
      if (sec > 3.65 && !loop) {
        finish.current?.();
        return;
      }
      if (!w || !h) {
        if (!loop) finish.current?.();
        return;
      }
      frame(c, w, h, name, text, reduced ? 1.4 : sec % 3.65, x, y);
      if (reduced) {
        if (!loop) cancel = window.setTimeout(() => finish.current?.(), 800);
        return;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(id);
      clearTimeout(cancel);
    };
  }, [name, text, loop, desk.motion]);
  return <canvas ref={ref} className="screen-effect full" aria-hidden="true" />;
}
export function InvisibleInk() {
  const ref = useRef<HTMLCanvasElement>(null),
    spots = useRef<{ x: number; y: number; time: number }[]>([]),
    unveil = useRef(0),
    drawn = useRef(false);
  useEffect(() => {
    const n = ref.current,
      c = n?.getContext('2d');
    if (!n || !c) return;
    let frame = 0,
      last = 0;
    const step = (t: number) => {
      frame = requestAnimationFrame(step);
      if (t - last < 55) return;
      last = t;
      const w = n.clientWidth,
        h = n.clientHeight;
      if (n.width !== w * 2 || n.height !== h * 2) {
        n.width = w * 2;
        n.height = h * 2;
        c.scale(2, 2);
      }
      c.clearRect(0, 0, w, h);
      if (unveil.current > t) return;
      c.fillStyle = getComputedStyle(n).getPropertyValue('--bubble');
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < Math.min(4500, w * h * 0.16); i++) {
        c.fillStyle = `rgba(243,248,255,${rand(i + t * 0.00018) * 0.83})`;
        c.fillRect(
          (w * rand(i) + Math.sin(t * 0.003 + i) * 2 + w) % w,
          (h * rand(i + 33) + Math.cos(t * 0.002 + i) + h) % h,
          1.35,
          1.35,
        );
      }
      spots.current = spots.current.filter((p) => t - p.time < 3000);
      c.globalCompositeOperation = 'destination-out';
      for (const p of spots.current) {
        c.beginPath();
        c.arc(p.x, p.y, 26 * Math.min(1, (3000 - t + p.time) / 450), 0, tau);
        c.fillStyle = 'black';
        c.fill();
      }
      c.globalCompositeOperation = 'source-over';
    };
    // Off-screen ink should cost no frames, even in long conversations.
    step(performance.now() + 56);
    cancelAnimationFrame(frame);
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(step);
    });
    observer.observe(n);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <canvas
      ref={ref}
      className="ink"
      aria-label="Invisible Ink"
      onPointerDown={(e) => {
        e.stopPropagation();
        drawn.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={(e) => e.stopPropagation()}
      onPointerMove={(e) => {
        e.stopPropagation();
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        drawn.current = true;
        const r = e.currentTarget.getBoundingClientRect();
        spots.current.push({ time: performance.now(), x: e.clientX - r.left, y: e.clientY - r.top });
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!drawn.current) unveil.current = performance.now() + 4000;
      }}
    />
  );
}
// Only bubble effects need a style name. Screen effects render on the canvas.
export const cssName = (s?: string) => (s && bubbleEffects.includes(s) ? s.toLowerCase().replaceAll(' ', '-') : '');
export function EffectPicker({
  text,
  edit,
  send,
  close,
}: {
  text: string;
  edit: (v: string) => void;
  send: (fx: string) => void;
  close: () => void;
}) {
  const [tab, setTab] = useState<'Bubble' | 'Screen'>('Bubble'),
    [index, setIndex] = useState(0),
    [sel, setSel] = useState(0),
    [key, setKey] = useState(0);
  const start = useRef(0);
  const { desk } = useApp();
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!dialog.current?.querySelector('input')) dialog.current?.focus({ preventScroll: true });
  }, []);
  const [writing, setWriting] = useState(!text.trim());
  const screen = tab === 'Screen',
    fx = screen ? screenEffects[index] : bubbleEffects[sel];
  useEscape(close);
  useEffect(() => {
    if (screen || !desk.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setKey((n) => n + 1), 2600);
    return () => clearInterval(id);
  }, [screen, desk.motion]);
  const move = (n: number) => setIndex((i) => (i + n + screenEffects.length) % screenEffects.length);
  return (
    <div
      className="effects-modal full"
      ref={dialog}
      onKeyDown={(e) => {
        if (!screen || writing) return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          move(e.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
      tabIndex={-1}
      data-layer
      role="dialog"
      aria-label="Send with effect"
    >
      <h3>Send with effect</h3>
      <Segments options={['Bubble', 'Screen'] as const} value={tab} onChange={setTab} />
      {screen && <ScreenEffect name={fx} text={text} loop />}
      <div
        className="fx-center"
        onTouchStart={(e) => (start.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const x = e.changedTouches[0].clientX - start.current;
          if (Math.abs(x) > 30 && screen) move(x > 0 ? -1 : 1);
        }}
      >
        {writing ? (
          <input
            onKeyDown={(e) => {
              if (e.key === 'Enter' && text.trim()) setWriting(false);
            }}
            onBlur={() => {
              if (text.trim()) setWriting(false);
            }}
            autoFocus
            className="text-field"
            aria-label="Message"
            placeholder="bitchat"
            value={text}
            onChange={(e) => edit(e.target.value)}
          />
        ) : (
          <div key={key + fx} className={'msg-bubble mine tail ' + cssName(fx)}>
            {text}
            {fx === 'Invisible Ink' && <InvisibleInk />}
          </div>
        )}
        {screen ? (
          <SendButton disabled={!text.trim()} onClick={() => send(fx)} />
        ) : (
          <div className="fx-options">
            {bubbleEffects.map((v, i) => (
              <div key={v}>
                <button
                  className={i === sel ? 'picked' : ''}
                  onClick={() => {
                    setSel(i);
                    setKey((k) => k + 1);
                  }}
                >
                  {v}
                </button>
                {i === sel ? (
                  <SendButton label={'Send with ' + v} disabled={!text.trim()} onClick={() => send(v)} />
                ) : (
                  <button className="option-dot" aria-label={'Preview ' + v} onClick={() => setSel(i)} />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {screen && (
        <div className="fx-pager glass">
          <button onClick={() => move(-1)} aria-label="Previous effect">
            <ChevronLeft />
          </button>
          <div>
            <b>{fx}</b>
            <span>
              {screenEffects.map((s, i) => (
                <button key={s} aria-label={s} aria-pressed={index === i} onClick={() => setIndex(i)} />
              ))}
            </span>
          </div>
          <button onClick={() => move(1)} aria-label="Next effect">
            <ChevronRight />
          </button>
        </div>
      )}
      <Circle label="Cancel" onClick={close}>
        <X />
      </Circle>
    </div>
  );
}
