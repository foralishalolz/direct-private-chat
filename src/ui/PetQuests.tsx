import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronRight, Gift, LockKeyhole } from 'lucide-react';
import { dayMs, type Pet } from '@/lib/model';
import { gifts, giftValue, milestones, petStage } from '@/lib/pet-care';
import { Sheet } from './UI';
import { useApp } from './store';
import { ScreenEffect } from './Effects';
import './pet-quests.css';

export const petUrl = (pet: Pet) => `/media/${pet.species}${petStage(pet.growth) >= 2 ? '-grown' : ''}.webp`;
function StarHunt({ pet, close }: { pet: Pet; close: () => void }) {
  const { user, act, chatId, now, buzz } = useApp();
  const [status, set] = useState<'intro' | 'running' | 'finished'>('intro'),
    [score, point] = useState(0),
    [left, time] = useState(20),
    [position, pos] = useState([50, 44]),
    [previous, initial] = useState(0);
  const started = useRef(0),
    running = useRef(false),
    collected = useRef(0);
  const day = Math.floor(now / dayMs),
    entry = pet.treasure?.[user.id],
    best = entry?.day === day ? entry.stars : 0;
  function place() {
    pos([13 + Math.random() * 74, 17 + Math.random() * 53]);
  }
  function start() {
    running.current = true;
    started.current = performance.now();
    collected.current = 0;
    time(20);
    point(0);
    set('running');
    initial(best);
    place();
  }
  function finish() {
    if (!running.current) return;
    running.current = false;
    set('finished');
    if (collected.current > best) act(chatId, { op: 'hunt', day, stars: collected.current });
  }
  const tick = useEffectEvent(() => {
    const t = 20 - Math.floor((performance.now() - started.current) / 1000);
    time(Math.max(0, t));
    if (t <= 0) finish();
  });
  useEffect(() => {
    if (status !== 'running') return;
    const t = setInterval(() => tick(), 150);
    return () => clearInterval(t);
  }, [status]);
  function hit() {
    if (!running.current || collected.current >= 12) return;
    buzz();
    point(++collected.current);
    if (collected.current === 12) finish();
    else place();
  }
  return (
    <Sheet title="Star Chase" className="pet-minigame" close={close}>
      <div className="chase-panel">
        <div className="chase-sky habitat habitat-1">
          <div className="chase-score">
            <b>⭐ {score}/12</b>
            <b>{left}s</b>
          </div>
          {status === 'running' ? (
            <button
              className="chase-star"
              aria-label="Catch star"
              onClick={hit}
              style={{ left: position[0] + '%', top: position[1] + '%' }}
            >
              <span key={score}>⭐</span>
            </button>
          ) : (
            <div className="chase-note">
              <h2>
                {status === 'finished'
                  ? score === 12
                    ? 'All stars caught!'
                    : score + ' stars caught'
                  : 'Star Chase'}
              </h2>
              <p>
                {status === 'finished'
                  ? score > previous
                    ? `+${score - previous} growth · +${score - previous} coins`
                    : 'Today’s best: ' + best
                  : 'Tap 12 stars in 20 seconds.'}
              </p>
            </div>
          )}
          <img
            className={status === 'running' ? 'chasing' : ''}
            src={petUrl(pet)}
            alt={pet.name}
            style={{ left: status === 'running' ? position[0] + '%' : '50%' }}
          />
        </div>
        {status !== 'running' && (
          <button className="primary" onClick={start}>
            {status === 'intro' ? 'Start Round' : 'Play Again'}
          </button>
        )}
        <p className="helper">
          Beat today’s best to grow {pet.name} and earn a coin for each new star. You can each earn up to 12
          per day.
        </p>
      </div>
    </Sheet>
  );
}
function Journey({ pet, close }: { pet: Pet; close: () => void }) {
  const stage = petStage(pet.growth);
  return (
    <Sheet title="Growth Journal" close={close}>
      <div className="pet-stages">
        {milestones.map(({ xp, title, detail }, i) => (
          <div key={title} className={stage === i ? 'current-stage' : ''}>
            <div>
              <img
                alt=""
                style={{ height: 48 + i * 8 }}
                src={'/media/' + pet.species + (i >= 2 ? '-grown' : '') + '.webp'}
              />
              {i === 3 && <i>✨</i>}
            </div>
            <span>
              <b>{title}</b>
              <small>{detail}</small>
              <em>{xp} growth</em>
            </span>
            {stage >= i ? <Check size={21} color="#22b167" /> : <LockKeyhole size={17} className="muted" />}
          </div>
        ))}
      </div>
    </Sheet>
  );
}
export function PetQuests({ pet }: { pet: Pet }) {
  const { user, chatId, now, act, buzz } = useApp(),
    [panel, show] = useState(''),
    [party, celebrate] = useState('');
  const day = Math.floor(now / dayMs),
    visit = pet.rewards?.[user.id],
    today = visit?.day === day,
    count = visit?.count || 0;
  const cleared = today ? ((count - 1) % 7) + 1 : count % 7;
  const cared = Object.values(pet.visits).some((record) => Math.floor(record[user.id] / dayMs) === day);
  const bonus = giftValue(count);
  const lastLevel = useRef(petStage(pet.growth));
  useEffect(() => {
    const next = petStage(pet.growth);
    if (next <= lastLevel.current) return;
    lastLevel.current = next;
    const t = setTimeout(() => celebrate(`${pet.name} grew into a ${milestones[next].title}!`), 400);
    return () => clearTimeout(t);
  }, [pet.growth, pet.name]);
  function claim() {
    if (today || !cared) return;
    act(chatId, { op: 'gift', day });
    buzz(38);
    celebrate(`+${bonus} coins · +8 growth`);
  }
  return (
    <>
      <div className="pet-daily">
        <div>
          <b>
            <Gift size={18} />
            Daily gift
          </b>
          <small>{today ? 'Collected today' : cared ? 'Ready to collect' : 'Care for your pet first'}</small>
        </div>
        <div className="daily-road">
          {gifts.map((n, i) => (
            <span key={n} className={i < cleared ? 'collected' : !today && i === cleared ? 'available' : ''}>
              <i>{i < cleared ? <Check size={18} strokeWidth={3} /> : i === 6 ? '🎁' : '🪙'}</i>
              <small>+{n}</small>
            </span>
          ))}
        </div>
        <button className="claim-gift" onClick={claim} disabled={!cared || today}>
          {today ? (
            <>
              <Check size={16} /> Gift collected
            </>
          ) : (
            <>Claim gift · {bonus} coins</>
          )}
        </button>
      </div>
      <div className="pet-road-actions">
        <button onClick={() => show('hunt')}>
          <span>⭐</span>
          <div>
            <b>Star Chase</b>
            <small>Win coins</small>
          </div>
          <ChevronRight size={14} />
        </button>
        <button onClick={() => show('growth')}>
          <span>🌱</span>
          <div>
            <b>Growth</b>
            <small>{pet.growth} points</small>
          </div>
          <ChevronRight size={14} />
        </button>
      </div>
      {panel === 'hunt' && <StarHunt pet={pet} close={() => show('')} />}
      {panel === 'growth' && <Journey pet={pet} close={() => show('')} />}
      {party && (
        <div className="gift-toast" key={party}>
          <b>{party}</b>
          <ScreenEffect name="Celebration" end={() => celebrate('')} />
        </div>
      )}
    </>
  );
}
export function FetchToy({ pet, win }: { pet: Pet; win: () => void }) {
  const [run, restart] = useState(0),
    [at, move] = useState([0.8, 0.58]),
    active = useRef(false),
    target = useRef<HTMLButtonElement>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { buzz } = useApp();
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  function toss(x: number, y: number) {
    if (active.current) return;
    active.current = true;
    const r = target.current!.getBoundingClientRect();
    const dx = Math.max(0.18, Math.min(0.82, (x - r.x) / r.width)),
      dy = Math.max(0.33, Math.min(0.78, (y - r.y) / r.height));
    move([dx, dy]);
    restart((n) => n + 1);
    buzz();
    timer.current = setTimeout(() => {
      active.current = false;
      win();
    }, 830);
  }
  return (
    <button
      ref={target}
      className="fetch-target"
      aria-label="Throw toy"
      onClick={(e) => toss(e.clientX, e.clientY)}
    >
      {run > 0 && (
        <span key={run} style={{ '--x': at[0] * 100 + '%', '--y': at[1] * 100 + '%' } as CSSProperties}>
          {pet.species === 'kitten' ? '🧶' : pet.species === 'bunny' ? '🥕' : '🎾'}
        </span>
      )}
    </button>
  );
}
