import { Gem } from './GlassEmoji';
import { useEffectEvent, useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { firstName, real, uid } from '@/lib/model';
import { winner, winLines } from '@/lib/room';
import { useApp } from './store';
import { Switch } from './UI';
import { Icon } from './icons';

import Worlds from './Worlds';
import { PairGame, QuizGame } from './Challenges';

export const gameNames = [
  'Tic-Tac-Love',
  'Promise Orbits',
  'Moonlit Garden',
  'Starlight Rally',
  'Spin the Date Wheel',
  'Truth or Dare',
  'Would You Rather',
  'Scratch-Off Date Passes',
  'Memory Match',
  'In Sync',
];
const dates = [
  'Picnic at sunset',
  'Pasta from scratch',
  'Museum & coffee',
  'Arcade night',
  'Breakfast in bed',
  'A movie marathon',
  'Stargazing',
  'Bookstore date',
];
const truths = [
  'What was the first thing you noticed about me?',
  'Which of our dates would you relive?',
  'What little thing do I do that makes you smile?',
  'What’s your favorite photo of us?',
  'Which song reminds you of me?',
];
const dares = [
  'Send a voice note singing our song.',
  'Make up a secret handshake for us.',
  'Draw a portrait of me in the chat.',
  'Plan a date using only three emojis.',
  'Recreate the face I make when I’m sleepy.',
];
const darkTruth = [
  'What’s something you’ve been afraid to ask me?',
  'When was the last time you were jealous?',
  'What’s an old fear you’re ready to let go of?',
  'What’s one thing you want us to do more honestly?',
];
const darkDare = [
  'Tell me a secret in Invisible Ink.',
  'Send the most dramatic love confession you can improvise.',
  'Let me choose your profile photo for an hour.',
  'Send a voice note admitting your most embarrassing crush.',
];
const would = [
  ['A weekend in Paris', 'A cabin in the mountains'],
  ['Always be early', 'Always be spontaneous'],
  ['Get a surprise gift', 'Plan a surprise adventure'],
  ['Slow dance in the rain', 'Swim under the stars'],
  ['Travel back to our first date', 'Peek at our life in 10 years'],
  ['Dinner by the sea', 'Breakfast above the clouds'],
];

function Tic() {
  const { user, room, chatId: id, act, people, buzz } = useApp(),
    board = room(id).bond.board || [];
  const cells = board.length === 9 ? board : Array<string>(9).fill('');
  const win = winner(cells),
    waiting = cells.filter((c) => c === user.id).length > cells.filter((c) => c === id).length;
  const line = winLines.find(([a, b, c]) => cells[a] && cells[b] === cells[a] && cells[a] === cells[c]);
  const boardKey = cells.join();
  const respond = useEffectEvent((roll: number) => {
    const open = cells.map((c, i) => (c ? -1 : i)).filter((n) => n !== -1);
    const finish = (who: string) => open.find((i) => winner(cells.map((c, j) => (j === i ? who : c))) === who);
    const next = finish(id) ?? (roll > 0.35 ? finish(user.id) : undefined) ?? open[Math.floor(roll * open.length)];
    act(id, { op: 'move', index: next }, id);
  });
  useEffect(() => {
    if (real(id) || win || !waiting) return;
    const t = setTimeout(() => respond(Math.random()), 650);
    return () => clearTimeout(t);
  }, [boardKey, win, waiting, id]);
  return (
    <div className="center-game">
      <h2>
        {win
          ? win === 'tie'
            ? 'It’s a tie!'
            : win === user.id
              ? 'You won! +15 XP'
              : `${firstName(people[id])} won!`
          : waiting
            ? firstName(people[id]) + '’s turn'
            : 'Your turn'}
      </h2>
      <div className="tic">
        {cells.map((v, i) => (
          <button
            key={i}
            className={line?.includes(i) ? 'winning' : ''}
            aria-label={'Square ' + (i + 1)}
            disabled={!!win || waiting || !!v}
            onClick={() => {
              buzz();
              act(id, { op: 'move', index: i });
            }}
          >
            {v && (
              <span className={v === user.id ? 'coral' : 'purple'}>
                <Icon name="heart" size={50} />
              </span>
            )}
          </button>
        ))}
      </div>
      {!!win && (
        <button className="primary" onClick={() => act(id, { op: 'move', index: -1 })}>
          Play Again
        </button>
      )}
    </div>
  );
}
function AddDate({ text }: { text: string }) {
  const { act, room, chatId: id } = useApp(),
    added = room(id).bond.goals.some((g) => g.text === text);
  return (
    <button
      className="secondary"
      disabled={added}
      onClick={() => act(id, { op: 'goal', goal: { id: uid(), done: false, text } })}
    >
      {added ? 'Added to Bucket List' : 'Add to Bucket List'}
    </button>
  );
}
function Wheel({ reward }: { reward: () => void }) {
  const [rotation, spin] = useState(0),
    [busy, setBusy] = useState(false),
    [result, show] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  function start() {
    setBusy(true);
    show('');
    const i = Math.floor(Math.random() * 8);
    spin(Math.ceil(rotation / 360) * 360 + 1800 - i * 45);
    timer.current = setTimeout(() => {
      setBusy(false);
      show(dates[i]);
      reward();
    }, 3080);
  }
  return (
    <div className="center-game">
      <div className="wheel-wrap">
        <i />
        <div className="wheel" style={{ transform: `rotate(${rotation}deg)` }}>
          {['🌅', '🍝', '☕', '🎮', '🥞', '🎬', '✨', '📚'].map((v, i) => (
            <span key={v} style={{ transform: `rotate(${i * 45}deg)` }}>
              <Gem glyph={v} />
            </span>
          ))}
        </div>
        <Icon name="heart" size={26} />
      </div>
      {result && <h2>{result}</h2>}
      <button className="primary" onClick={start} disabled={busy}>
        {busy ? 'Spinning…' : result ? 'Spin Again' : 'Spin'}
      </button>
      {result && <AddDate text={result} />}
    </div>
  );
}
function Scratch({ reward }: { reward: () => void }) {
  const [step, next] = useState(0),
    [revealed, reveal] = useState(false),
    canvas = useRef<HTMLCanvasElement>(null),
    bins = useRef(new Set<number>());
  const [start] = useState(() => Math.floor(Math.random() * dates.length)),
    date = dates[(start + step) % dates.length];
  useEffect(() => {
    const c = canvas.current?.getContext('2d');
    if (!c) return;
    bins.current.clear();
    const g = c.createLinearGradient(0, 0, 600, 270);
    ['#b4a7b2', '#f7edf6', '#b0c2cf', '#f7dce5', '#b1a4c3'].forEach((color, i) => g.addColorStop(i / 4, color));
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = g;
    c.fillRect(0, 0, 600, 270);
    for (let i = 0; i < 28000; i++) {
      c.fillStyle = i % 2 ? '#ffffff5c' : '#38344221';
      c.fillRect(Math.random() * 600, Math.random() * 270, 2, 2);
    }
    c.fillStyle = '#443d50';
    c.textAlign = 'center';
    c.font = 'bold 30px sans-serif';
    c.fillText('Scratch to reveal', 300, 145);
    c.globalCompositeOperation = 'destination-out';
  }, [step]);
  function scrape(x: number, y: number) {
    const n = canvas.current!,
      c = n.getContext('2d')!,
      r = n.getBoundingClientRect(),
      u = (600 * (x - r.x)) / r.width,
      v = (270 * (y - r.y)) / r.height;
    c.beginPath();
    c.arc(u, v, 43, 0, Math.PI * 2);
    c.fill();
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const col = Math.floor(u / 30) + dx,
          row = Math.floor(v / 30) + dy;
        if (col >= 0 && col < 20 && row >= 0 && row < 9) bins.current.add(col + row * 20);
      }
    if (!revealed && bins.current.size > 74) {
      reveal(true);
      reward();
    }
  }
  return (
    <div className="center-game">
      <div className="pass">
        <small>ADMIT TWO</small>
        <h2>Date Night Pass</h2>
        <div className="scratch">
          <b>{date}</b>
          <canvas
            width={600}
            height={270}
            ref={canvas}
            aria-label="Scratch date pass"
            className={revealed ? 'revealed' : ''}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              scrape(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) scrape(e.clientX, e.clientY);
            }}
          />
        </div>
        <p>Valid for one night together</p>
      </div>
      {revealed && (
        <>
          <AddDate text={date} />
          <button
            className="primary"
            onClick={() => {
              next(step + 1);
              reveal(false);
            }}
          >
            Next Pass
          </button>
        </>
      )}
    </div>
  );
}
function Prompts({ rather, reward }: { rather: boolean; reward: () => void }) {
  const [dark, toggle] = useState(false),
    [kind, select] = useState(''),
    [i, set] = useState(0);
  const { chatId: id, room, act, send, people, toast, user } = useApp(),
    b = room(id).bond;
  const items = kind === 'Truth' ? (dark ? darkTruth : truths) : dark ? darkDare : dares,
    round = b.preferenceGame?.round || 0,
    picked = b.preferenceGame?.votes[user.id] ?? -1,
    q = would[round % would.length];
  const say = (text: string) => {
    send(id, { text }, false);
    toast('Sent to ' + firstName(people[id]));
  };
  const other = b.preferenceGame?.votes[id] ?? -1;
  if (rather)
    return (
      <div className="center-game">
        <h2>Would you rather…</h2>
        <div className="rather">
          {q.map((v, j) => (
            <button
              key={v}
              aria-pressed={j === picked}
              onClick={() => {
                if (picked >= 0) return;
                act(id, { op: 'choice', choice: j, round });
                if (!real(id)) act(id, { op: 'choice', choice: (round + 1) % 2, round }, id);
              }}
            >
              {v}
              {j === picked && <small>You</small>}
              {picked >= 0 && j === other && <small>{firstName(people[id])}</small>}
            </button>
          ))}
        </div>
        {picked !== -1 && (
          <h3>
            {other === -1 ? (
              'Waiting for ' + firstName(people[id])
            ) : picked === other ? (
              <>
                It’s a match! <Gem glyph="💕" />
              </>
            ) : (
              'Opposites attract!'
            )}
          </h3>
        )}
        <button
          className="primary"
          onClick={() => {
            act(id, { op: 'choice', choice: -1, round });
          }}
        >
          Next Question
        </button>
      </div>
    );
  return (
    <div className={'center-game ' + (dark ? 'darker' : '')}>
      <div className="dark-toggle">
        DArK{' '}
        <Switch
          label="DArK"
          on={dark}
          toggle={() => {
            toggle(!dark);
            select('');
          }}
        />
      </div>
      <div className="prompt-card" key={kind + i}>
        <span>{kind || 'Truth or Dare'}</span>
        <h2>{kind ? items[i % items.length] : 'Your move, ' + firstName(people[id])}</h2>
      </div>
      <div className="couple-pair">
        {['Truth', 'Dare'].map((v) => (
          <button
            key={v}
            onClick={() => {
              select(v);
              set(kind ? i + 1 : i);
              if (kind) reward();
            }}
          >
            {v}
          </button>
        ))}
      </div>
      {kind && (
        <button className="primary" onClick={() => say(kind + ': ' + items[i % items.length])}>
          Send to {firstName(people[id])}
        </button>
      )}
    </div>
  );
}
export default function Games({ name, close }: { name: string; close: () => void }) {
  const { chatId: id, act, send, buzz } = useApp(),
    [fx, set] = useState(0);
  const n = gameNames.indexOf(name);
  function reward() {
    act(id, { op: 'award', points: 5 });
    buzz(26);
    set((v) => v + 1);
  }
  return (
    <div className="game-pane">
      {n === 8 ? (
        <PairGame />
      ) : n === 9 ? (
        <QuizGame />
      ) : n === 0 ? (
        <Tic />
      ) : n <= 3 ? (
        <Worlds mode={n} reward={reward} />
      ) : n === 4 ? (
        <Wheel reward={reward} />
      ) : n === 7 ? (
        <Scratch reward={reward} />
      ) : (
        <Prompts rather={n === 6} reward={reward} />
      )}
      <button
        className="invite-game"
        onClick={() => {
          send(id, { kind: 'game', url: name, text: 'Play ' + name + ' with me' }, false);
          close();
        }}
      >
        <Send size={16} />
        Send Game Invite
      </button>
      {fx > 0 && (
        <div className="score-pop" key={fx}>
          +5 XP
        </div>
      )}
    </div>
  );
}
