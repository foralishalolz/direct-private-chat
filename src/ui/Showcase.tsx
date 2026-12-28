import { useRef, useState } from 'react';
import { Camera, Gamepad2, Heart, Images, Video } from 'lucide-react';

const slides = [
  { title: 'Moments', icon: Images, art: 'duo', alt: 'Two people laughing together by the sea at sunset' },
  { title: 'Instants', icon: Camera, art: 'instants', alt: 'Duo camera preview in Instants' },
  { title: 'Calls', icon: Video, art: 'friends', alt: 'Beach video with a picture-in-picture view' },
  { title: 'Games', icon: Gamepad2, art: 'games', alt: 'Chess, Ludo and more two-player games' },
  { title: 'Love Space', icon: Heart, art: 'pet', alt: 'A shared photo of a corgi in the sun' },
];

function HeartSticker() {
  return (
    <svg className="keepsake" aria-hidden="true" viewBox="0 0 120 115" fill="none">
      <defs>
        <radialGradient id="rose-resin" cx=".39" cy=".17" r=".9">
          <stop stopColor="#ffe0f1" />
          <stop offset=".33" stopColor="#ff71b5" />
          <stop offset=".7" stopColor="#f83781" />
          <stop offset=".92" stopColor="#ba0e60" />
          <stop offset="1" stopColor="#ff8295" />
        </radialGradient>
        <linearGradient id="rose-edge" x1=".15" x2=".75" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".55" stopColor="#ffb4eb" />
          <stop offset="1" stopColor="#ff7d92" />
        </linearGradient>
      </defs>
      <path
        d="M60 104C50 105 7 73 6 42C5 9 43 1 60 24C78 1 115 9 114 42C112 73 70 105 60 104Z"
        fill="url(#rose-resin)"
        stroke="url(#rose-edge)"
        strokeWidth="3"
      />
      <path
        d="M17 42Q18 19 40 21M74 23Q88 13 101 27"
        opacity=".88"
        stroke="white"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <path d="M18 59Q33 86 58 93Q89 83 106 55Q98 79 62 100Q36 94 18 59" fill="#ffbbda" opacity=".54" />
    </svg>
  );
}

function Glint({ name }: { name: string }) {
  return (
    <svg className={'glint ' + name} viewBox="0 0 40 52" fill="currentColor" aria-hidden="true">
      <path d="M20 0C22 19 24 22 40 26C24 29 22 33 20 52C18 33 16 29 0 26C16 22 18 19 20 0Z" />
    </svg>
  );
}

export function Showcase({ ready }: { ready: boolean }) {
  const [index, select] = useState(0);
  const start = useRef<number | null>(null);
  const item = slides[index];
  function step(n: number) {
    select((i) => (i + n + slides.length) % slides.length);
  }
  return (
    <div className="showcase" role="region" aria-label="bitchat features">
      <div
        className="art-stage"
        onPointerDown={(e) => {
          if (!e.isPrimary) return;
          start.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          if (start.current === null || !e.isPrimary) return;
          const dx = e.clientX - start.current;
          if (Math.abs(dx) > 34) step(dx > 0 ? -1 : 1);
          start.current = null;
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
      >
        <div className="art-stack">
          <div className="print print-left">
            <img src="/entry/sea.webp" alt="" draggable={false} />
          </div>
          <div className="print print-right">
            <img src={'/entry/' + (index === 2 ? 'duo' : 'friends') + '.webp'} alt="" draggable={false} />
          </div>
          <div className={'print print-main art-' + item.art} key={item.art} id="feature-image">
            <img src={'/entry/' + item.art + '.webp'} alt={item.alt} fetchPriority="high" draggable={false} />
            {index === 2 && (
              <>
                <img className="video-self" src="/entry/duo.webp" alt="" />
                <span className="live-light">
                  <Video size={18} /> Video call
                </span>
              </>
            )}
            {index === 4 && (
              <span className="live-light">
                <Heart size={16} fill="#fa87cf" />
                Memories
              </span>
            )}
          </div>
          <HeartSticker />
          <Glint name="spark-one" />
          <Glint name="spark-two" />
          <Glint name="spark-three" />
          <svg className="scribble" aria-hidden="true" viewBox="0 0 120 92" fill="none">
            <path
              d="M7 67Q30 58 53 71C-4 20 19 3 41 26C70 -13 96 23 57 66Q90 70 108 47"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
      {ready && (
        <nav
          className="showcase-dock"
          aria-label="Feature previews"
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
            e.preventDefault();
            const next = (index + (e.key === 'ArrowLeft' ? -1 : 1) + slides.length) % slides.length;
            select(next);
            e.currentTarget.querySelectorAll('button')[next].focus();
          }}
        >
          {slides.map(({ title, icon: Icon }, i) => (
            <button
              type="button"
              key={title}
              aria-pressed={index === i}
              aria-controls="feature-image"
              onClick={() => select(i)}
            >
              <Icon aria-hidden size={22} />
              <span>{title}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
