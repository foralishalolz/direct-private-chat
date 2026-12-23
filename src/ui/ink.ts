import { isSticker } from '@/lib/stickers';
import { pastel } from './face-art';
import { glossIndex, isExpression } from '@/lib/expressions';
const placedArt = (value: string) => isSticker(value) || isExpression(value);
import { appleEmoji, sprite, spritePage } from './GlassEmoji';
const pages = new Map<string, HTMLImageElement>();
function inkSprite(value: string) {
  const face = glossIndex.get(value === '🤣' ? '😂' : value === '❤' ? '❤️' : value);
  const painted = value === '👅' ? 'tongue' : value === '😜' ? 'wink' : '';
  if (pastel[value.replaceAll('\uFE0F', '')]) return;
  if (appleEmoji() && face === undefined && !painted) return;
  const idx = painted ? 0 : (face ?? sprite(value));
  if (idx === undefined) return;
  const cols = painted ? 1 : face === undefined ? 8 : 6;
  const url = painted
    ? '/expressions/' + painted + '.webp'
    : face === undefined
      ? spritePage(idx)
      : face >= 36
        ? '/expressions/moods-v1.webp'
        : '/expressions/faces-v2.webp';
  let img = pages.get(url);
  if (!img) {
    img = new Image();
    pages.set(url, img);
    img.onload = () => window.dispatchEvent(new Event('ink-art'));
    img.src = url;
  }
  if (img.complete && img.naturalWidth) {
    const width = img.naturalWidth / cols,
      height = img.naturalHeight / cols;
    return { img, x: (idx % cols) * width, y: (Math.floor(idx / cols) % cols) * height, width, height };
  }
}
import type { Stroke } from '@/lib/model';

const burstStar = 'M0 -16L4 -5L15 -5L6 2L9 14L0 7L-9 14L-6 2L-15 -5L-4 -5Z';
const star = 'M0 -17Q1 -1 14 0Q1 1 0 17Q-1 1 -14 0Q-1 -1 0 -17Z';
const heart = 'M0 14C-28 -4 -10 -23 0 -9C10 -23 28 -4 0 14Z';
function rand(n: number) {
  const v = Math.sin(n * 153.24) * 584.31;
  return v - Math.floor(v);
}
export function paint(c: CanvasRenderingContext2D, s: Stroke, w: number, h: number, flip = false) {
  const pts = s.points.map(([x, y]) => [(flip ? 1 - x : x) * w, y * h]);
  if (!pts.length) return;
  const [x, y] = pts[0],
    [ex, ey] = pts.at(-1)!;
  const size = s.size * (w / 400),
    kind = s.tool;
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = c.fillStyle = s.color;
  c.lineWidth = size;
  c.globalAlpha = s.opacity ?? 1;
  const path = () => {
    c.beginPath();
    c.moveTo(x, y);
    if (pts.length === 1) c.lineTo(x + 0.1, y + 0.1);
    for (let i = 1; i < pts.length - 1; i++)
      c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    c.lineTo(ex, ey);
    if (s.filled && kind === 'Pen' && pts.length >= 3) {
      c.closePath();
      c.fill('evenodd');
    }
    c.stroke();
  };
  switch (kind) {
    case 'Watercolor':
    case 'Airbrush': {
      const air = kind === 'Airbrush';
      const opacity = c.globalAlpha;
      for (let j = 6; j > 0; j--) {
        c.globalAlpha = opacity * (air ? 0.04 + 0.12 * (1 - j / 6) : 0.091);
        c.lineWidth = size * (air ? 0.75 * j : 2.2 + 0.22 * j);
        c.save();
        if (!air) c.translate(size * 0.18 * Math.sin(j), size * 0.18 * Math.cos(j * 3));
        path();
        c.restore();
      }
      break;
    }
    case 'Calligraphy': {
      const dx = 0.78 * size,
        dy = -0.52 * size;
      c.beginPath();
      for (const [px, py] of pts) c.lineTo(px + dx, py + dy);
      for (let i = pts.length - 1; i >= 0; i--) c.lineTo(pts[i][0] - dx, pts[i][1] - dy);
      c.closePath();
      c.fill();
      c.lineWidth = Math.max(0.65, size * 0.2);
      c.stroke();
      break;
    }
    case 'Double':
      for (const dir of [-1, 1]) {
        c.save();
        c.translate(dir * size * 0.5, dir * size * 0.5);
        c.lineWidth = size * 0.46;
        path();
        c.restore();
      }
      break;
    case 'Pearl':
    case 'Fire': {
      const fire = kind === 'Fire';
      c.lineWidth = size * 1.9;
      c.strokeStyle = fire ? '#ff441a' : s.color;
      c.shadowBlur = fire ? 12 : 3;
      c.shadowColor = c.strokeStyle;
      path();
      c.shadowBlur = 0;
      c.lineWidth = size * 1.2;
      c.strokeStyle = fire ? '#ffc020' : '#ffffff80';
      path();
      c.translate(0, -size * 0.25);
      c.lineWidth = size * 0.38;
      c.strokeStyle = fire ? '#fffdb9' : '#ffffffe8';
      path();
      break;
    }
    case 'Spray':
    case 'Crayon':
    case 'Dots': {
      const dot = kind === 'Dots',
        wax = kind === 'Crayon';
      c.globalAlpha *= dot ? 1 : wax ? 0.48 : 0.65;
      const step = Math.max(w / 550, size * (dot ? 1.8 : 0.24));
      let remaining = 0,
        k = 0;
      for (let i = 0; i < pts.length; i++) {
        const [a, b] = pts[Math.max(i - 1, 0)],
          [u, v] = pts[i];
        const len = Math.hypot(u - a, v - b);
        for (; remaining <= len; remaining += step) {
          const t = remaining / (len || 1),
            px = a + t * (u - a),
            py = b + t * (v - b);
          for (let n = 0; n < (dot ? 1 : 11); n++) {
            const r = dot ? 0 : size * (wax ? 0.9 : 2.5) * Math.sqrt(rand(++k));
            const theta = rand(k + 91) * Math.PI * 2;
            c.beginPath();
            c.arc(
              px + r * Math.sin(theta),
              py + r * Math.cos(theta),
              dot ? size * 0.51 : Math.max(w / 1100, size * (wax ? 0.11 : 0.055)),
              0,
              2 * Math.PI,
            );
            c.fill();
          }
        }
        remaining -= len;
      }
      break;
    }
    case 'Eraser':
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'destination-out';
      c.lineWidth = size * 3.4;
      path();
      break;
    case 'Marker':
      c.lineWidth = size * 2.8;
      c.globalAlpha *= 0.41;
      c.lineCap = 'square';
      path();
      break;
    case 'Glow':
      c.shadowBlur = 20;
      c.shadowColor = s.color;
      c.lineWidth = size * 1.34;
      path();
      c.lineWidth = size * 0.44;
      c.strokeStyle = '#fff';
      path();
      break;
    case 'Dashes':
      c.setLineDash([size * 1.6, size * 1.7]);
      path();
      break;
    case 'Rainbow': {
      const g = c.createLinearGradient(0, h * 0.05, w, h * 0.95);
      for (let j = 0; j <= 18; j++) g.addColorStop(j / 18, `hsl(${(j * 55 + 342) % 360} 93% 59%)`);
      c.strokeStyle = g;
      path();
      break;
    }
    case 'Glitter':
    case 'Pencil': {
      c.globalAlpha *= kind === 'Pencil' ? 0.33 : 0.75;
      const granule = kind === 'Pencil' ? 0.07 : 0.23;
      if (pts.length === 1) pts.push(pts[0]);
      let n = 0;
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = pts[i - 1],
          [p, q] = pts[i];
        const dist = Math.hypot(p - a, q - b),
          count = Math.min(120, Math.max(2, Math.ceil((dist * 400) / w) * (kind === 'Pencil' ? 3 : 2)));
        for (let j = 0; j < count; j++) {
          const xx = a + ((p - a) * j) / count,
            yy = b + ((q - b) * j) / count;
          const r = rand(n + 13) * size * (kind === 'Pencil' ? 0.61 : 1.6),
            angle = rand(n + 33) * Math.PI * 2;
          c.fillStyle = kind === 'Glitter' && n % 3 === 0 ? '#ffe97d' : s.color;
          c.beginPath();
          c.arc(
            xx + Math.sin(angle) * r,
            yy + Math.cos(angle) * r,
            Math.max((0.46 * w) / 400, rand(n) * size * granule),
            0,
            Math.PI * 2,
          );
          c.fill();
          if (kind === 'Glitter' && n % 37 === 0) {
            c.save();
            c.translate(xx + Math.cos(angle) * r, yy + Math.sin(angle) * r);
            c.scale(size / 13, size / 13);
            c.fill(new Path2D(star));
            c.restore();
          }
          n++;
        }
      }
      break;
    }
    case 'Ribbon': {
      if (pts.length === 1) {
        path();
        break;
      }
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = pts[i - 1],
          [p, q] = pts[i];
        const phase = 1 + Math.sin(i * 0.15) * 0.76;
        c.lineWidth = size * phase * 1.35;
        c.beginPath();
        c.moveTo(a, b);
        c.lineTo(p, q);
        c.stroke();
      }
      c.lineWidth = size * 0.35;
      c.strokeStyle = '#ffffffb8';
      path();
      break;
    }
    case 'Line':
    case 'Arrow': {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(ex, ey);
      if (kind === 'Arrow') {
        const rad = Math.atan2(ey - y, ex - x),
          len = 10 + 2 * size;
        for (const a of [rad + 0.6, rad - 0.6]) {
          c.moveTo(ex, ey);
          c.lineTo(ex - Math.cos(a) * len, ey - Math.sin(a) * len);
        }
      }
      c.stroke();
      break;
    }
    case 'Circle':
      c.beginPath();
      c.ellipse((x + ex) / 2, (y + ey) / 2, Math.abs(ex - x) / 2, Math.abs(ey - y) / 2, 0, 0, Math.PI * 2);
      if (s.filled) c.fill();
      else c.stroke();
      break;
    case 'Box':
      c.beginPath();
      c.roundRect(x, y, ex - x, ey - y, Math.min(12, size * 2));
      if (s.filled) c.fill();
      else c.stroke();
      break;
    case 'Heart':
    case 'Star':
    case 'Sparkle': {
      const dx = ex - x,
        dy = ey - y,
        diameter = Math.max(6 * size, Math.hypot(dx, dy));
      c.translate(x + dx / 2, y + dy / 2);
      c.scale(diameter / 30, diameter / 30);
      const shape = new Path2D(kind === 'Heart' ? heart : kind === 'Star' ? burstStar : star);
      if (s.filled === false) {
        c.lineWidth = Math.min(6, (size * 30) / diameter);
        c.stroke(shape);
      } else c.fill(shape);
      break;
    }
    case 'Emoji': {
      if (placedArt(s.stamp || '')) break;
      const art = inkSprite(s.stamp || '❤️');
      const diameter = Math.max((29 * w) / 400, size * 5);
      let prev = [-400, -400];
      c.font = `${diameter}px 'Apple Color Emoji','Segoe UI Emoji', 'Noto Color Emoji', sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const [px, py] of pts) {
        if (Math.hypot(px - prev[0], py - prev[1]) < diameter * 0.95) continue;
        if (art)
          c.drawImage(
            art.img,
            art.x,
            art.y,
            art.width,
            art.height,
            px - diameter / 2,
            py - diameter / 2,
            diameter,
            diameter,
          );
        else c.fillText(s.stamp || '❤️', px, py);
        prev = [px, py];
      }
      break;
    }
    default:
      path();
      break;
  }
  c.restore();
  if (!flip && s.mirror) paint(c, s, w, h, true);
}
