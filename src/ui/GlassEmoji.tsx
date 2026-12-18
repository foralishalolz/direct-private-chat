import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import emojiRegex from 'emoji-regex';
import art from '@/lib/emoji-art.json';
import { customStamp, stickerUrl, pack, isPack } from '@/lib/stickers';
import { useApp } from './store';
import './glass-emoji.css';

const lookup = new Map(art.map((s, i) => [s, i]));
export const sprite = (s: string) =>
  lookup.get(s) ?? lookup.get(s + '\uFE0F') ?? lookup.get(s.replaceAll('\uFE0F', ''));
export const spritePage = (index: number) => '/emoji-art/v1-' + Math.floor(index / 64) + '.webp';
export const appleEmoji = () => /iPad|iPhone|iPod|Mac/.test(navigator.platform);
const love = /[❤💕💜💖💔💓💗💘💝💟💌😍🥰🫶💏😘💋💞🩷🫂💑🌹😻💙🩵💚🧡💛🖤🤍🤎]/u;
function mood(g: string) {
  if (love.test(g)) return 'beat';
  if (/[😂🤣🥳😆😁🥹😭😜🙃]/u.test(g)) return 'laugh';
  if (/[✨🌟💫🦋⭐🌙🎊💥🎉]/u.test(g)) return 'twinkle';
  if (/[🔥😡🤯👻😈]/u.test(g)) return 'flare';
  return 'float';
}
export const Gem = memo(function Gem({ glyph }: { glyph: string }) {
  const index = sprite(glyph);
  const special = glyph === '👅' ? 'tongue' : glyph === '😜' ? 'wink' : '';
  if (special)
    return (
      <span className={'liquid-gem expression ' + special}>
        <span className="native-glyph">{glyph}</span>
      </span>
    );
  const style =
    index === undefined
      ? undefined
      : ({
          '--tile': `url(${spritePage(index)})`,
          '--pos': `${((index % 8) * 100) / 7}% ${(Math.floor((index % 64) / 8) * 100) / 7}%`,
        } as CSSProperties);
  return (
    <span className={'liquid-gem ' + mood(glyph) + (style ? ' has-art' : '')} style={style}>
      <span className="native-glyph">{glyph}</span>
    </span>
  );
});
const regex = emojiRegex();
const solo = new RegExp('^(?:' + regex.source + ')$');
export const isSolo = (s: string) => s.length <= 48 && solo.test(s.trim());
const split = new RegExp('(' + regex.source + ')', 'g');
const segmenter = typeof Intl.Segmenter === 'undefined' ? null : new Intl.Segmenter();
export function onlyEmoji(s: string) {
  if (!s || s.length > 100) return false;
  const t = s.replace(/\s/g, '');
  const glyphs = t.match(regex);
  return !!glyphs && glyphs.length <= 3 && glyphs.join('') === t;
}
export const RichEmoji = memo(function RichEmoji({ text, animated = false }: { text: string; animated?: boolean }) {
  let n = 0;
  const parts = text.split(split);
  if ((parts.length === 1 && !animated) || parts.length > 501) return text;
  return parts.map((chunk, i) => {
    if (!chunk) return null;
    if (i % 2 === 1)
      return animated ? (
        <span key={i} style={{ animationDelay: Math.min(n++, 48) * 0.042 + 's' }}>
          <Gem glyph={chunk} />
        </span>
      ) : (
        <Gem key={i} glyph={chunk} />
      );
    if (!animated || text.length > 600) return chunk;
    const chars = segmenter ? Array.from(segmenter.segment(chunk), (c) => c.segment) : [...chunk];
    return chars.map((c) => (
      <span key={n} style={{ animationDelay: Math.min(n++, 48) * 0.042 + 's' }}>
        {c}
      </span>
    ));
  });
});
function CustomArt({ value, label }: { value: string; label: string }) {
  const [failed, fail] = useState(false),
    ref = useRef<HTMLVideoElement>(null);
  const { desk } = useApp();
  const url = stickerUrl(value);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let inView = false;
    const play = () => {
      if (inView && desk.motion && !reduce.matches && !document.hidden) void video.play().catch(() => {});
      else video.pause();
    };
    const watcher = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      play();
    });
    watcher.observe(video);
    document.addEventListener('visibilitychange', play);
    reduce.addEventListener('change', play);
    return () => {
      watcher.disconnect();
      document.removeEventListener('visibilitychange', play);
      reduce.removeEventListener('change', play);
      video.pause();
    };
  }, [desk.motion, value]);
  if (failed)
    return (
      <span className="lost-stamp" title="Sticker unavailable">
        ◇
      </span>
    );
  if (value.startsWith('v:'))
    return (
      <video
        aria-label={label}
        className="custom-art"
        ref={ref}
        preload="metadata"
        loop
        muted
        playsInline
        src={url}
        onError={() => fail(true)}
      />
    );
  return (
    <img draggable={false} className="custom-art" loading="lazy" src={url} alt={label} onError={() => fail(true)} />
  );
}
export function Stamp({ value, label = 'Sticker' }: { value: string; label?: string }) {
  if (customStamp.test(value)) return <CustomArt key={value} label={label} value={value} />;
  if (isPack(value)) {
    const [name, main, a, b] = pack[value];
    return (
      <span role="img" aria-label={name} className="love-pack">
        <Gem glyph={main} />
        <Gem glyph={a} />
        <Gem glyph={b} />
        <Gem glyph={a} />
      </span>
    );
  }
  return <Gem glyph={value} />;
}
// Particles are temporary and deliberately outside scrolled/overflow-clipped bubbles.
export function burst(node: HTMLElement) {
  if (node.closest('.reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches || !node.animate) return;
  const r = node.getBoundingClientRect();
  const glyph = node.querySelector('.native-glyph')?.textContent || '💜';
  const sparks = love.test(glyph) ? ['💜', '🩷', '💖', '✨', '💕'] : ['✨', glyph, '💫', glyph, '⭐'];
  node.animate(
    [
      { scale: 1 },
      { scale: '1.23 0.85', offset: 0.22 },
      { scale: '.9 1.22', offset: 0.48 },
      { scale: '1.06 .96', offset: 0.76 },
      { scale: 1 },
    ],
    { duration: 550 },
  );
  if (document.getElementsByClassName('gem-burst').length >= 3) return;
  const root = document.createElement('div');
  root.className = 'gem-burst';
  root.ariaHidden = 'true';
  root.style.left = r.x + r.width / 2 + 'px';
  root.style.top = r.y + r.height / 2 + 'px';
  document.body.appendChild(root);
  for (let i = 0; i < 12; i++) {
    const p = document.createElement('span');
    const c = sparks[i % sparks.length],
      index = sprite(c);
    p.textContent = c;
    if (c === '👅' || c === '😜') {
      p.style.background = 'url(/expressions/' + (c === '👅' ? 'tongue' : 'wink') + '.webp) center / contain no-repeat';
      p.style.textIndent = '-200px';
    } else if (index !== undefined && !appleEmoji()) {
      p.style.background = `url(${spritePage(index)}) ${((index % 8) * 100) / 7}% ${(Math.floor((index % 64) / 8) * 100) / 7}% / 800% 800%`;
      p.style.textIndent = '-200px';
    }
    root.appendChild(p);
    const a = (i * Math.PI) / 6,
      travel = 48 + (i % 4) * 19,
      x = Math.cos(a) * travel,
      y = Math.sin(a) * travel;
    p.animate(
      [
        { opacity: 0, transform: 'scale(.25)' },
        { opacity: 1, offset: 0.27 },
        { opacity: 1, offset: 0.62, transform: `translate(${x}px,${y - 20}px) scale(1.2) rotate(${x / 2}deg)` },
        { opacity: 0, transform: `translate(${x * 1.32}px,${y - 58}px) scale(.46) rotate(${x}deg)` },
      ],
      { duration: 870 + i * 30, easing: 'ease-out', fill: 'both' },
    );
  }
  setTimeout(() => root.remove(), 1300);
}
