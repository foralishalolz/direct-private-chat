import { Plus } from './symbols';
import { Gem } from './GlassEmoji';
import { Bin } from '@/ui/icons';
import { useEffectEvent, useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, ImagePlus, ListChecks } from 'lucide-react';
import { dayMs, firstName, real, uid } from '@/lib/model';
import { useApp } from './store';
import { Avatar, Row, Sheet } from './UI';
import { Icon } from './icons';
import { PhotoGrid } from './Photos';
import Games, { gameNames } from './Games';
import Together from './Together';
import { CloserLink, Closer, SameWave } from './CloseTogether';
import { PetPreview, SharedPet } from './Pet';
import { DailyTasks, TaskPreview, Mood, type Go } from './Challenges';
import { Confirm } from './UI';
import './couple.css';
import './shared.css';

const prompts = [
  [
    'What tiny moment with me do you wish you could replay?',
    'That look you gave me when we both reached for the last slice.',
  ],
  [
    'What does a perfect slow Sunday look like for us?',
    'Fresh coffee, an empty calendar, your playlist and a walk by the water.',
  ],
  ['If we left tonight, where would you take me?', 'A little cabin by a lake with a very big window.'],
  ['What song will always remind you of us?', 'The one you hummed the whole way back from the beach.'],
  ['What new tradition should we start?', 'A sunrise breakfast together on the first day of every month.'],
  ['When do you feel most loved by me?', 'When you tell me every little detail of your day on the way home.'],
  ['What should we learn to make together?', 'Homemade pasta, just like that tiny place in Italy.'],
];
function Heartbeat() {
  const { chatId: id, room, act, people, buzz } = useApp(),
    [holding, hold] = useState(false),
    b = room(id).bond;
  const [t, tick] = useState(() => Date.now());
  const pulse = holding || !!(b.pulse && b.pulse.by === id && t - b.pulse.at < 2400);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 400);
    return () => clearInterval(timer);
  }, []);
  const beat = useEffectEvent(() => {
    buzz(55);
    act(id, { op: 'beat' });
  });
  useEffect(() => {
    if (!holding) return;
    beat();
    const i = setInterval(() => beat(), 1050);
    return () => clearInterval(i);
  }, [holding]);
  return (
    <div className={'heartbeat ' + (pulse ? 'pulsing' : '')}>
      <Avatar person={people[id]} size={68} />
      <h2>{pulse ? 'In sync with ' + firstName(people[id]) : 'Live Heartbeat'}</h2>
      <button
        aria-label="Hold to sync"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          hold(true);
        }}
        onPointerUp={() => hold(false)}
        onPointerCancel={() => hold(false)}
        onKeyDown={(e) => {
          if (e.key === ' ') hold(true);
        }}
        onKeyUp={() => hold(false)}
      >
        <i />
        <i />
        <i />
        <Icon name="heart" size={101} />
      </button>
      <b>{holding ? 'Sending your heartbeat…' : 'Hold to sync'}</b>
    </div>
  );
}
function Goals() {
  const { chatId: id, room, act, buzz, toast } = useApp(),
    goals = room(id).bond.goals;
  const [value, set] = useState('');
  const count = goals.filter((g) => g.done).length;
  return (
    <div className="goals">
      <div className="goal-summary">
        <ListChecks size={31} />
        <h2>
          {count} of {goals.length} complete
        </h2>
        <div className="xp-track">
          <i style={{ width: (goals.length ? (100 * count) / goals.length : 0) + '%' }} />
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!value.trim()) return;
          act(id, { op: 'goal', goal: { id: uid(), text: value.trim(), done: false } });
          set('');
        }}
      >
        <input placeholder="Add a goal together" maxLength={150} value={value} onChange={(e) => set(e.target.value)} />
        <button disabled={!value.trim()} aria-label="Add goal">
          <Plus />
        </button>
      </form>
      <div className="grouped">
        {goals.map((g) => (
          <div key={g.id} className={'goal ' + (g.done ? 'done' : '')}>
            <button
              onClick={() => {
                act(id, { op: 'goal', goal: { ...g, done: !g.done } });
                if (!g.done) {
                  buzz();
                  toast('Goal complete · +20 XP');
                }
              }}
            >
              <i>{g.done && <Check size={16} strokeWidth={3} />}</i>
              <span>{g.text}</span>
            </button>
            <button aria-label="Delete goal" onClick={() => act(id, { op: 'goal', goal: g, remove: true })}>
              <Bin size={18} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
function Memories() {
  const { chatId: id, room, act, showPhoto } = useApp(),
    [pic, setPic] = useState(''),
    [title, set] = useState(''),
    [adding, add] = useState(false);
  const b = room(id).bond;
  if (adding && !pic) return <PhotoGrid peer={id} choose={setPic} />;
  if (pic)
    return (
      <form
        className="form-block"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          act(id, { op: 'memory', memory: { at: Date.now(), title: title.trim(), pic, id: uid() } });
          set('');
          setPic('');
          add(false);
        }}
      >
        <img className="vault-cover" src={pic} alt="" />
        <input
          autoFocus
          value={title}
          maxLength={80}
          onChange={(e) => set(e.target.value)}
          placeholder="Name this memory"
        />
        <button disabled={!title.trim()} className="primary">
          Add Memory
        </button>
      </form>
    );
  return (
    <>
      <button className="primary" onClick={() => add(true)}>
        <ImagePlus size={19} />
        Add Memory
      </button>
      <div className="memory-grid">
        {b.memories.map((m) => (
          <article key={m.id}>
            <button onClick={() => showPhoto({ url: m.pic })}>
              <img src={m.pic} alt="" />
              <b>{m.title}</b>
              <small>
                {new Date(m.at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </small>
            </button>
            <button aria-label="Remove memory" onClick={() => act(id, { op: 'memory', memory: m, remove: true })}>
              <Bin size={14} />
            </button>
          </article>
        ))}
      </div>
    </>
  );
}
function Question() {
  const { chatId: id, room, user, act, now, people } = useApp(),
    [value, set] = useState(''),
    b = room(id).bond;
  const day = Math.floor(now / dayMs),
    [q, a] = prompts[day % prompts.length],
    answered = b.answers[user.id]?.day === day;
  return (
    <div className="daily">
      <div className="question-card">
        <small>TODAY’S QUESTION</small>
        <h2>{q}</h2>
      </div>
      {!answered ? (
        <form
          className="form-block"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) act(id, { op: 'answer', text: value.trim() });
          }}
        >
          <textarea
            maxLength={160}
            rows={4}
            value={value}
            onChange={(e) => set(e.target.value)}
            placeholder="Your answer"
          />
          <button disabled={!value.trim()} className="primary">
            Share Answer · +10 XP
          </button>
        </form>
      ) : (
        <>
          <h4>You</h4>
          <p>{b.answers[user.id].text}</p>
          <h4>{people[id].name}</h4>
          <p>{b.answers[id]?.day === day ? b.answers[id].text : real(id) ? 'Waiting for an answer…' : a}</p>
        </>
      )}
    </div>
  );
}
function PlayTogether({ go, full = false }: { go: Go; full?: boolean }) {
  return (
    <>
      {!full && (
        <div className="couple-label">
          <h3>Play together</h3>
          <button className="all-games" onClick={() => go('Play')}>
            All games <ChevronRight size={14} />
          </button>
        </div>
      )}
      <div className="play-pair">
        {['Memory Match', 'In Sync'].map((title, i) => (
          <button className={i ? 'quiz-tile' : 'pair-tile'} key={title} onClick={() => go(title)}>
            <span>{i ? 'Couples quiz' : 'Co-op'}</span>
            <b>{title}</b>
          </button>
        ))}
      </div>
      {full && (
        <div className="couple-label">
          <h3>More games</h3>
          <small>Earn love XP</small>
        </div>
      )}
      <button className="couple-game-extra" onClick={() => go('Same Wave')}>
        <span>
          <Gem glyph="💞" />
        </span>
        <span className="flex1">
          Same Wave<small>Can you pick the same thing?</small>
        </span>
        <Icon name="right" size={17} />
      </button>
      <div className="game-grid">
        {gameNames.slice(0, 8).map((name, i) => (
          <button key={name} onClick={() => go(name)}>
            <span>
              <Gem glyph={['💕', '🪐', '🌷', '🌌', '🎯', '💌', '⚡', '🎟️'][i]} />
            </span>
            <b>{name}</b>
          </button>
        ))}
      </div>
    </>
  );
}
function SpaceHome({ go, close }: { go: Go; close: () => void }) {
  const { chatId: id, room, people, user, act, buzz, send, now, toast } = useApp(),
    b = room(id).bond,
    p = people[id];
  const { showGames } = useApp();
  const [unmatch, confirm] = useState(false);
  const day = Math.floor(now / dayMs),
    days = Math.max(1, 1 + Math.floor((now - (b.togetherSince || now)) / dayMs));
  return (
    <>
      <div className="space-heading">
        <div className="us">
          <Avatar person={user} size={46} />
          <Avatar person={p} size={46} />
          <i>
            <Icon name="heart" size={12} />
          </i>
        </div>
        <div>
          <h2>You & {firstName(p)}</h2>
          <span>{days === 1 ? 'Day one' : days + ' days together'}</span>
        </div>
        <div className="streak">
          <Gem glyph="🔥" /> {b.streak}
        </div>
      </div>
      <div className="space-level">
        <b>Level {1 + Math.floor(b.xp / 100)}</b>
        <div className="xp-track">
          <i style={{ width: (b.xp % 100) + '%' }} />
        </div>
        <span>{b.xp % 100}/100 XP</span>
      </div>
      <PetPreview enter={() => go('Our Pet')} />
      <TaskPreview go={go} />
      <div className="love-actions">
        <button aria-label="Mood" onClick={() => go('Mood')}>
          <span>
            <Gem glyph={b.mood[id] || b.mood[user.id] || '🥰'} />
          </span>
          {b.mood[id] ? firstName(p) + '’s mood' : 'Mood'}
        </button>
        <button aria-label="Live Heartbeat" onClick={() => go('Live Heartbeat')}>
          <span>
            <Gem glyph="💓" />
          </span>
          Heartbeat
        </button>
        <button
          onClick={() => {
            act(id, { op: 'miss' });
            send(id, { kind: 'pulse', fx: 'Love', text: `I miss you · ${b.miss + 1}` });
            buzz(70);
            close();
          }}
        >
          <span>
            <Gem glyph="🥹" />
          </span>
          I Miss You <b>{b.miss}</b>
        </button>
      </div>
      <CloserLink go={go} />
      <button
        className="arcade-banner"
        onClick={() => {
          close();
          showGames({ peer: id });
        }}
      >
        <div>
          <strong>Live games</strong>
          <span>Chess, Ludo & more</span>
        </div>
        <i>
          <Icon name="right" size={18} />
        </i>
      </button>
      <PlayTogether go={go} />
      <button className="watch-banner" onClick={() => go('Watch Together')}>
        <div>
          <b>Watch Together</b>
          <span>Video, music & Reels</span>
        </div>
        <Icon name="Moments" size={31} />
      </button>
      <button className="question-card" onClick={() => go('Daily Question')}>
        <small>Daily Question</small>
        <h3>{prompts[day % prompts.length][0]}</h3>
        <span>
          {b.answers[user.id]?.day === day ? 'View answers' : 'Answer to unlock'} <ChevronRight size={16} />
        </span>
      </button>
      <div className="grouped">
        <Row
          icon={<ListChecks color="#f25379" />}
          onClick={() => go('Bucket List')}
          end={
            <>
              <small>
                {b.goals.filter((g) => g.done).length}/{b.goals.length}
              </small>
              <ChevronRight size={17} />
            </>
          }
        >
          Bucket List
        </Row>
        <Row icon={<ImagePlus color="#f25379" />} onClick={() => go('Memories Vault')}>
          Memories Vault
        </Row>
      </div>
      <button className="unmatch-link" onClick={() => confirm(true)}>
        Unmatch with {firstName(p)}
      </button>
      {unmatch && (
        <Confirm
          title="End this match?"
          text="Your Love Space, pet, goals and shared memories will be removed for both of you. Regular messages and calls stay available."
          confirm="Unmatch"
          close={() => confirm(false)}
          action={() => {
            act(id, { op: 'couple', on: false });
            close();
            toast('Love Space closed');
          }}
        />
      )}
    </>
  );
}
export default function Couple({ initial = '', close }: { initial?: string; close: () => void }) {
  const [stack, path] = useState<string[]>(initial ? [initial] : []);
  const { chatId: id, room, setBrushTarget, allowed, act } = useApp(),
    b = room(id).bond;
  const page = stack.at(-1) || '',
    game = gameNames.includes(page);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.closest('.scroll')?.scrollTo({ top: 0 });
  }, [page]);
  function to(name: string) {
    if (name === 'Live Draw') {
      if (!real(id) || (allowed('Live Draw') && allowed('Messages'))) {
        close();
        setBrushTarget(id);
      }
      return;
    }
    path((old) => [...old, name]);
  }
  function endLive() {
    if (page === 'Make Love' && b.touch?.status === 'together')
      act(id, { op: 'closer', session: b.touch.id, intent: 'leave' });
  }
  function leave() {
    endLive();
    close();
  }
  if (!b.active) return null;
  return (
    <Sheet
      className="couple-sheet"
      large
      title={page === 'Play' ? 'Play Together' : page || 'Love Space'}
      close={leave}
      back={
        page
          ? () => {
              endLive();
              path(stack.slice(0, -1));
            }
          : undefined
      }
    >
      <div className={'couple-space ' + (!page ? 'space-home' : '')} ref={top} key={page}>
        {game ? (
          <Games name={page} close={close} />
        ) : page === 'Make Love' ? (
          <Closer close={leave} />
        ) : page === 'Same Wave' ? (
          <SameWave />
        ) : page === 'Our Pet' ? (
          <SharedPet />
        ) : page === 'Daily Tasks' ? (
          <DailyTasks go={to} />
        ) : page === 'Play' ? (
          <PlayTogether go={to} full />
        ) : page === 'Mood' ? (
          <Mood close={close} />
        ) : page === 'Watch Together' ? (
          <Together close={close} />
        ) : page === 'Live Heartbeat' ? (
          <Heartbeat />
        ) : page === 'Bucket List' ? (
          <Goals />
        ) : page === 'Memories Vault' ? (
          <Memories />
        ) : page === 'Daily Question' ? (
          <Question />
        ) : (
          <SpaceHome go={to} close={close} />
        )}
      </div>
    </Sheet>
  );
}
