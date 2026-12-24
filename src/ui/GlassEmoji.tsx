import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import emojiRegex from 'emoji-regex';
import art from '@/lib/emoji-art.json';
import { customStamp, stickerUrl, pack, isPack } from '@/lib/stickers';
import { pastel, useFaceArt } from './face-art';
import { useApp } from './store';
import './glass-emoji.css';
import './expressions.css';
import { expressionMap, glossIndex, motionFor } from '@/lib/expressions';

const lookup = new Map(art.map((s, i) => [s, i]));
export const sprite = (s: string) =>
  lookup.get(s) ?? lookup.get(s + '\uFE0F') ?? lookup.get(s.replaceAll('\uFE0F', ''));
export const spritePage = (index: number) => '/emoji-art/v1-' + Math.floor(index / 64) + '.webp';
export const appleEmoji = () => /iPad|iPhone|iPod|Mac/.test(navigator.platform);
const love = /[❤💕💜💖💔💓💗💘💝💟💌😍🥰🫶💏😘💋💞🩷🫂💑🌹😻💙🩵💚🧡💛🖤🤍🤎]/u;
const position = (index: number, n: number) =>
  `${((index % n) * 100) / (n - 1)}% ${(Math.floor(index / n) * 100) / (n - 1)}%`;
const colors = ['#ffb632', '#f99abe', '#81d4ff', '#b9aeff', '#a0e494', '#ffb46e', '#fe837a', '#ffe279'];
const accents: Record<string, string[]> = {
  kiss: ['💗', '💋'],
  beat: ['💕', '💗'],
  cheek: ['💞', '✨'],
  blush: ['🩷', '💗'],
  laugh: ['💦', '💧'],
  rain: ['💧', '💧'],
  twinkle: ['✨', '⭐'],
  flare: ['🔥', '💥'],
  party: ['🎉', '🎊'],
  snooze: ['💤', '🌙'],
  peek: ['❕', '❔'],
  wave: ['✨', '💫'],
  roll: ['⭐', '💫'],
  snuggle: ['🩷', '❤️'],
  dream: ['⭐', '🌙'],
  hop: ['✨', '💫'],
  bloom: ['🌸', '🌷'],
  jiggle: ['💥', '✨'],
  smooch: ['💋', '💗'],
  sip: ['🫧', '🫧'],
  groove: ['🎵', '🎶'],
  drizzle: ['💧', '💧'],
};
export const Gem = memo(function Gem({
  glyph,
  featured = false,
  layer = false,
}: {
  glyph: string;
  featured?: boolean;
  layer?: boolean;
}) {
  const custom = expressionMap.get(glyph);
  const face = glossIndex.get(glyph === '🤣' ? '😂' : glyph) ?? (glyph === '❤' ? glossIndex.get('❤️') : undefined);
  const special = glyph === '👅' ? 'tongue' : glyph === '😜' ? 'wink' : '';
  const motion = motionFor(glyph);
  const flair = featured && accents[motion];
  const candy = pastel[glyph.replaceAll('\uFE0F', '')];
  const layered = custom?.kind === 'pair' || custom?.kind === 'charm';
  const index = sprite(glyph);
  let theme = '',
    files = '',
    style: CSSProperties | undefined;
  if (layered) {
    theme = ' layered ' + custom.kind;
  } else if (custom?.kind === 'fun' || candy) {
    const [eyes, mouth, tint] = candy || [
      custom!.eyes!,
      custom!.mouth!,
      (custom!.tile * 3 + custom!.eyes!) % colors.length,
    ];
    theme = ' fun-face';
    files = '/expressions/fun-eyes-v1.webp /expressions/fun-mouth-v1.webp';
    style = { '--eyes': position(eyes, 4), '--mouth': position(mouth, 4), '--candy': colors[tint] } as CSSProperties;
  } else if (custom?.kind === 'moment') {
    theme = ' affection couple-moment';
    files = '/expressions/couple-moments-v' + (Math.floor(custom.tile / 16) + 1) + '.webp';
    style = { '--cell': position(custom.tile % 16, 4), backgroundImage: 'url(' + files + ')' } as CSSProperties;
  } else if (custom) {
    theme = ' affection' + (custom.kind === 'extra' ? ' extra-face' : custom.tile >= 16 ? ' together-face' : '');
    files =
      '/expressions/' + (custom.kind === 'extra' ? 'extras' : custom.tile >= 16 ? 'together' : 'duets') + '-v1.webp';
    style = { '--cell': position(custom.tile % 16, 4) } as CSSProperties;
  } else if (special) {
    files = '/expressions/' + special + '.webp';
    theme = ' painted ' + special;
    style = { backgroundImage: 'url(' + files + ')' };
  } else if (face !== undefined) {
    theme = ' polished' + (face >= 36 ? ' gem-moods' : '');
    files = face >= 36 ? '/expressions/moods-v1.webp' : '/expressions/faces-v2.webp';
    style = { '--cell': position(face % 36, 6), rotate: glyph === '🤣' ? '-31deg' : undefined } as CSSProperties;
  } else if (index !== undefined) {
    theme = ' has-art';
    files = spritePage(index);
    style = { '--tile': `url(${files})`, '--pos': position(index % 64, 8) } as CSSProperties;
  }
  const loaded = useFaceArt(files);
  const pieces = layered ? glyph.split('\u200d') : [];
  return (
    <span
      className={
        'liquid-gem ' +
        (['beat', 'laugh', 'twinkle', 'flare'].includes(motion) ? motion : '') +
        (loaded ? theme : ' awaiting-art')
      }
      style={loaded ? style : undefined}
      data-motion={motion}
      role={custom ? 'img' : undefined}
      aria-label={custom?.name}
    >
      <span className="native-glyph" data-layer-glyph={layer ? glyph : undefined}>
        {!layer && glyph}
      </span>
      {loaded && layered && (
        <span className="art-layers" aria-hidden="true">
          <Gem layer glyph={pieces[0]} />
          <Gem layer glyph={pieces[1]} />
          {custom.accent && <Gem layer glyph={custom.accent} />}
        </span>
      )}
      {loaded && (custom?.kind === 'fun' || candy) && (
        <>
          {candy?.[1] !== -1 && <span aria-hidden="true" className="fun-mouth" />}
          {candy?.[3] && (
            <span className="art-layers" aria-hidden="true">
              <Gem layer glyph={candy[3]} />
            </span>
          )}
          <span aria-hidden="true" className="fun-eyes" />
        </>
      )}
      {flair && <span className="gem-orbit" aria-hidden="true" data-a={flair[0]} data-b={flair[1]} />}
    </span>
  );
});
export function EmojiKey() {
  return (
    <span className="emoji-key-icon" aria-hidden>
      <Gem glyph="😊" />
    </span>
  );
}
const regex = emojiRegex();
// Match our exact joined pairs first. All other sequences including flags,
// families, multi-tone couples and emoji with modifiers stay with emoji-regex.
const extended = new RegExp('(?:' + [...expressionMap.keys()].join('|') + '|' + regex.source + ')', 'g');
const solo = new RegExp('^(?:' + extended.source + ')$');
export const isSolo = (s: string) => s.length <= 48 && solo.test(s.trim());
const split = new RegExp('(' + regex.source + ')', 'g');
const splitExtended = new RegExp('(' + extended.source + ')', 'g');
const segmenter = typeof Intl.Segmenter === 'undefined' ? null : new Intl.Segmenter();
export function onlyEmoji(s: string) {
  if (!s || s.length > 100) return false;
  const t = s.replace(/\s/g, '');
  const glyphs = t.match(t.includes('\u200d') ? extended : regex);
  return !!glyphs && glyphs.length <= 3 && glyphs.join('') === t;
}
export const RichEmoji = memo(function RichEmoji({ text, animated = false }: { text: string; animated?: boolean }) {
  let n = 0;
  const parts = text.split(text.includes('\u200d') ? splitExtended : split);
  const featured = parts.length === 3 && !parts[0].trim() && !parts[2].trim();
  if ((parts.length === 1 && !animated) || parts.length > 501) return text;
  return parts.map((chunk, i) => {
    if (!chunk) return null;
    if (i % 2 === 1)
      return animated ? (
        <span key={i} style={{ animationDelay: Math.min(n++, 48) * 0.042 + 's' }}>
          <Gem glyph={chunk} featured={featured} />
        </span>
      ) : (
        <Gem key={i} glyph={chunk} featured={featured} />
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
export const DraftExpressions = memo(function DraftExpressions({ text }: { text: string }) {
  if (!text.includes('\u200d') || !onlyEmoji(text)) return null;
  return (
    <span className="draft-expressions" aria-hidden="true">
      <RichEmoji text={text} />
    </span>
  );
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
  const sparks =
    accents[motionFor(glyph)] || (love.test(glyph) ? ['💜', '🩷', '💖', '✨', '💕'] : ['✨', glyph, '💫', glyph, '⭐']);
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
    if (index !== undefined && !appleEmoji() && !glossIndex.has(c) && !pastel[c] && !['🤣', '😜', '👅'].includes(c)) {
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
