import { useEffect, useRef, useState, useEffectEvent } from 'react';
import { ArrowLeft, ArrowRight, Star } from 'lucide-react';
import { useApp } from './store';
import { firstName } from '@/lib/model';
import { Avatar } from './UI';

// WebGL scenery is decorative; each target remains a keyboard/touch accessible DOM control.
function Sky({ mode }: { mode: number }) {
  const node = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = node.current;
    if (!el || !el.getContext('webgl2')) return;
    let cancelled = false,
      release: () => void = () => {};
    void import('three')
      .then((T) => {
        if (cancelled) return;
        const scene = new T.Scene(),
          camera = new T.PerspectiveCamera(45, el.clientWidth / el.clientHeight, 0.1, 80);
        const renderer = new T.WebGLRenderer({ canvas: el, alpha: true, antialias: true });
        renderer.setPixelRatio(Math.min(2, devicePixelRatio));
        renderer.setSize(el.clientWidth, el.clientHeight, false);
        camera.position.z = 10;
        const stars = new T.BufferGeometry(),
          coords = new Float32Array(2200 * 3);
        for (let i = 0; i < coords.length; i += 3) {
          coords[i] = (Math.random() - 0.5) * 48;
          coords[i + 1] = (Math.random() - 0.5) * 48;
          coords[i + 2] = -Math.random() * 35;
        }
        stars.setAttribute('position', new T.BufferAttribute(coords, 3));
        const cloud = new T.Points(
          stars,
          new T.PointsMaterial({ color: 0xffeaff, size: 0.051, opacity: 0.84, transparent: true }),
        );
        scene.add(cloud);
        const light = new T.DirectionalLight(0xffe9ed, 4.5);
        light.position.set(-4, 5, 6);
        scene.add(light, new T.AmbientLight(0x9e78ff, 1.05));
        const core = new T.Group();
        scene.add(core);
        if (mode !== 3) {
          const planet = new T.Mesh(
            new T.IcosahedronGeometry(mode === 2 ? 0.69 : 1.13, 4),
            new T.MeshStandardMaterial({
              color: mode === 1 ? 0xf7659d : 0xffe1ae,
              metalness: 0.22,
              roughness: 0.5,
              flatShading: true,
            }),
          );
          core.add(planet);
          for (let i = 0; i < 2; i++) {
            const ring = new T.Mesh(
              new T.TorusGeometry(1.65 + 0.19 * i, 0.047 - i * 0.023, 9, 140),
              new T.MeshBasicMaterial({ color: i ? 0xff77b1 : 0xffd7ec }),
            );
            ring.rotation.x = 1.22;
            core.add(ring);
          }
          core.rotation.z = -0.42;
          if (mode === 2) {
            core.position.y = 2.45;
            core.scale.setScalar(0.8);
          }
        } else {
          for (let i = -2; i <= 2; i++) {
            const path = new T.Mesh(
              new T.BoxGeometry(0.025, 0.03, 22),
              new T.MeshBasicMaterial({ color: 0xa385fd }),
            );
            path.position.set(i * 2.5, -3, 0);
            scene.add(path);
          }
        }
        renderer.setAnimationLoop((t) => {
          const time = t * 0.0002;
          cloud.rotation.z = Math.sin(time) * 0.3;
          core.rotation.y = Math.sin(time * 4) * 0.32;
          core.rotation.x = Math.sin(time * 3) * 0.3;
          renderer.render(scene, camera);
        });
        release = () => {
          renderer.setAnimationLoop(null);
          scene.traverse((o) => {
            if (o instanceof T.Mesh || o instanceof T.Points) {
              o.geometry.dispose();
              o.material.dispose();
            }
          });
          renderer.dispose();
        };
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      release();
    };
  }, [mode]);
  return <canvas className="starfield full" ref={node} />;
}
function Orbits({ hit, round }: { hit: () => void; round: number }) {
  const [next, set] = useState(0);
  return (
    <div className="orbit-path" key={round}>
      {[0, 1, 2, 3, 4].map((v, i) => (
        <button
          key={v}
          className={'orb ' + (next === i ? 'charged' : '')}
          onClick={() => {
            if (next === i) {
              hit();
              set((next + 1 + Math.floor(Math.random() * 4)) % 5);
            }
          }}
          style={{
            left: `${50 + 39 * Math.sin(i * Math.PI * 0.4)}%`,
            top: `${50 + 37 * Math.cos(i * Math.PI * 0.4)}%`,
          }}
          aria-label={next === i ? 'Collect heart' : 'Orbit'}
        >
          {next === i ? '💖' : '💜'}
        </button>
      ))}
    </div>
  );
}
function flower() {
  return Math.floor(Math.random() * 4);
}
function Garden({ hit, round }: { hit: () => void; round: number }) {
  const [flowers, set] = useState([2, 0, 3]),
    [step, at] = useState(-1),
    [lit, glow] = useState(-1),
    [wrong, wrongly] = useState(false);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    flowers.forEach((f, i) => {
      timers.push(
        setTimeout(() => glow(f), 350 + i * 543),
        setTimeout(() => glow(-1), 759 + i * 543),
      );
    });
    timers.push(setTimeout(() => at(0), 350 + flowers.length * 543));
    return () => timers.forEach(clearTimeout);
  }, [flowers, round]);
  function tap(i: number) {
    if (step < 0) return;
    if (i !== flowers[step]) {
      at(-1);
      wrongly(true);
      set([...flowers]);
      return;
    }
    wrongly(false);
    hit();
    if (step === flowers.length - 1) {
      at(-1);
      set([...flowers, flower()]);
    } else at(step + 1);
  }
  return (
    <div className="garden">
      <b>
        {step < 0
          ? wrong
            ? 'Once more…'
            : 'Watch the blooms…'
          : `Your turn · ${step + 1}/${flowers.length}`}
      </b>
      <div>
        {['🌷', '🌸', '🌻', '🌹'].map((v, i) => (
          <button
            key={i}
            aria-label={'Bloom ' + (i + 1)}
            className={lit === i ? 'lit' : ''}
            onClick={() => tap(i)}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}
function Rally({ hit, round }: { hit: () => void; round: number }) {
  const lane = useRef(1),
    star = useRef<HTMLDivElement>(null),
    [slot, move] = useState(1),
    score = useRef(hit);
  useEffect(() => {
    score.current = hit;
  }, [hit]);
  useEffect(() => {
    let last = performance.now(),
      target = 1,
      request = 0,
      count = 0;
    function step(t: number) {
      const ratio = (t - last) / Math.max(650, 1470 - count * 65);
      if (star.current) {
        star.current.style.top = 10 + ratio * 64 + '%';
        star.current.style.left = 50 + (target - 1) * (11 + ratio * 21) + '%';
        star.current.style.scale = String(0.48 + 0.74 * ratio);
      }
      if (ratio > 1) {
        if (target === lane.current) score.current();
        last = t;
        target = Math.floor(Math.random() * 3);
        count++;
      }
      request = requestAnimationFrame(step);
    }
    request = requestAnimationFrame(step);
    return () => cancelAnimationFrame(request);
  }, [round]);
  function slide(dir: number) {
    lane.current = Math.min(2, Math.max(0, lane.current + dir));
    move(lane.current);
  }
  return (
    <div className="rally full">
      <div className="rally-star" ref={star}>
        <Star size={31} fill="#ffde6b" />
      </div>
      <i style={{ left: 50 + (slot - 1) * 32 + '%' }}>🚀</i>
      <div className="steer">
        <button onClick={() => slide(-1)} aria-label="Steer left">
          <ArrowLeft />
        </button>
        <button onClick={() => slide(1)} aria-label="Steer right">
          <ArrowRight />
        </button>
      </div>
    </div>
  );
}
export default function Worlds({ mode, reward }: { mode: number; reward: () => void }) {
  const { buzz, user, room, chatId, people, act } = useApp();
  const best = room(chatId).bond.records?.[mode] || {};
  const started = useRef(0);
  const [time, setTime] = useState(0),
    [score, points] = useState(0),
    [round, newRound] = useState(0),
    playing = time > 0;
  const pulse = useEffectEvent(() => {
    const remaining = Math.max(0, 30 - Math.floor((performance.now() - started.current) / 1000));
    setTime(remaining);
    if (!remaining && started.current) {
      started.current = 0;
      act(chatId, { op: 'record', mode, score });
      buzz(28);
    }
  });
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => pulse(), 180);
    return () => clearInterval(t);
  }, [playing]);
  function hit() {
    buzz();
    if ((score + 1) % 3 === 0) reward();
    points((s) => s + 1);
  }
  const Game = [Orbits, Garden, Rally][mode - 1];
  return (
    <>
      {' '}
      <div className={'world mode-' + mode}>
        <Sky mode={mode} />
        <div className="world-score">
          <span>★ {score}</span>
          <span>{time || (round ? 0 : 30)}s</span>
        </div>
        {playing && (
          <div className="round-track">
            <i style={{ width: (time / 30) * 100 + '%' }} />
          </div>
        )}
        {playing ? (
          <Game round={round} hit={hit} />
        ) : (
          <div className="world-start">
            <h2>
              {round
                ? `${score} stars`
                : ['Follow the pink heart', 'Repeat the blooms', 'Catch the falling stars'][mode - 1]}
            </h2>
            <button
              onClick={() => {
                points(0);
                newRound(round + 1);
                started.current = performance.now();
                setTime(30);
              }}
            >
              {round ? 'Play Again' : 'Start Round'}
            </button>
          </div>
        )}
      </div>
      <div className="personal-records">
        <strong>Best scores</strong>
        {[user, people[chatId]].map((person) => (
          <span key={person.id}>
            <Avatar person={person} size={27} />
            <small>{person.id === user.id ? 'You' : firstName(person)}</small>
            <b>{best[person.id] || 0}</b>
          </span>
        ))}
      </div>
    </>
  );
}
