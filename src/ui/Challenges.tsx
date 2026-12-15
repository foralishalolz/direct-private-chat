import { Gem } from './GlassEmoji';
import { useEffect, useState, type CSSProperties } from 'react';
import { ArrowRight, Check, ChevronRight, RotateCcw } from 'lucide-react';
import { dayMs, firstName, real } from '@/lib/model';
import { dailyFor, quests, quizPrompts, deal } from '@/lib/play';
import { useApp } from './store';
import { Avatar } from './UI';
import { Icon } from './icons';

export type Go = (page: string) => void;
export function useTasks() {
  const { room, chatId: id, now, user } = useApp(),
    b = room(id).bond;
  const day = Math.floor(now / dayMs),
    d = dailyFor(b, day),
    items = quests(day);
  const progress = (key: string) => ({
    you: d.done[key]?.includes(user.id),
    partner: d.done[key]?.includes(id),
  });
  const n = items.filter((v) => progress(v.id).you).length;
  return { n, items, progress, day, d };
}
export function TaskPreview({ go }: { go: Go }) {
  const { n, items, progress } = useTasks(),
    next = items.find((q) => !progress(q.id).you);
  return (
    <button className="tasks-preview" aria-label="Daily Tasks" onClick={() => go('Daily Tasks')}>
      <span className="task-count" style={{ '--n': n } as CSSProperties}>
        <b>
          {n}
          <small>/{items.length}</small>
        </b>
      </span>
      <span>
        <b>Daily tasks</b>
        <small>{next?.title || 'You’re all caught up!'}</small>
      </span>
      <ChevronRight size={17} />
    </button>
  );
}
export function DailyTasks({ go }: { go: Go }) {
  const { chatId: id, people, act, user, buzz, toast } = useApp(),
    { day, n, items, progress, d } = useTasks();
  const p = people[id];
  return (
    <div className="daily-tasks">
      <div className="task-header">
        <b>{n === items.length ? 'A good day together' : `${n} of ${items.length} complete`}</b>
        <p>Pick what feels right today. Each shared task earns 10 extra XP.</p>
        <div>
          {items.map((v) => (
            <i key={v.id} className={progress(v.id).you ? 'filled' : ''} />
          ))}
        </div>
      </div>
      {items.map((item) => {
        const { you, partner } = progress(item.id);
        return (
          <article key={item.id} className="task-card">
            <div className="task-copy">
              <span>
                <Gem glyph={item.icon} />
              </span>
              <div>
                <b>{item.title}</b>
                <p>{item.hint}</p>
              </div>
            </div>
            <div className="task-actions">
              <span title="Your progress">
                <Avatar person={user} size={28} />
                {you && (
                  <i>
                    <Check size={11} />
                  </i>
                )}
              </span>
              <span title={p.name}>
                <Avatar person={p} size={28} />
                {partner && (
                  <i>
                    <Check size={11} />
                  </i>
                )}
              </span>
              <small>
                {d.awarded.includes(item.id)
                  ? 'Team bonus!'
                  : you
                    ? '+5 XP'
                    : partner
                      ? firstName(p) + ' finished'
                      : '5 XP'}
              </small>
              <button
                className={you ? 'checked-task' : ''}
                disabled={!!you}
                onClick={() => {
                  if (item.id === 'kindness') {
                    act(id, { op: 'ritual', day });
                    buzz();
                    toast('A little kindness · +5 XP');
                  } else go(item.page);
                }}
              >
                {you ? (
                  <>
                    <Check size={15} />
                    Done
                  </>
                ) : item.id === 'kindness' ? (
                  'Mark done'
                ) : (
                  <>
                    Start <ArrowRight size={15} />
                  </>
                )}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
const moods = [
  ['🥰', 'Loved', 'Want to spend a few minutes together?'],
  ['😌', 'Calm', 'I’d love a quiet evening together.'],
  ['🥳', 'Excited', 'I have something fun to share!'],
  ['😴', 'Sleepy', 'Can we have a slow night?'],
  ['🥹', 'Tender', 'I could use a little reassurance.'],
  ['😢', 'Sad', 'Could you listen for a bit? I don’t need solutions.'],
  ['😤', 'Frustrated', 'I need a moment to unwind. Can we talk later?'],
  ['🤔', 'Thoughtful', 'Can we make some time to catch up today?'],
  ['🫂', 'Need a hug', 'Can I have a hug?'],
];
export function Mood({ close }: { close: () => void }) {
  const { chatId: id, user, people, act, room, buzz, send } = useApp(),
    b = room(id).bond;
  const [msg, write] = useState(moods.find((m) => m[0] === b.mood[user.id])?.[2] || '');
  return (
    <div className="moods">
      <h2>How are you feeling?</h2>
      <p>{firstName(people[id])} can see the mood you choose. A note is optional.</p>
      <div className="mood-options">
        {moods.map(([icon, name, phrase]) => (
          <button
            key={icon}
            aria-pressed={b.mood[user.id] === icon}
            onClick={() => {
              act(id, { op: 'mood', text: icon });
              write(phrase);
              buzz();
            }}
          >
            <span>
              <Gem glyph={icon} />
            </span>
            {name}
          </button>
        ))}
      </div>
      {b.mood[user.id] && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (msg.trim()) {
              send(id, { text: msg.trim() });
              close();
            }
          }}
          className="form-block"
        >
          <h4>A note for {firstName(people[id])}</h4>
          <textarea value={msg} rows={3} onChange={(e) => write(e.target.value)} maxLength={300} />
          <button className="primary" disabled={!msg.trim()}>
            Send Note
          </button>
          <button type="button" className="secondary" onClick={close}>
            Share Mood Only
          </button>
        </form>
      )}
    </div>
  );
}
export function PairGame() {
  const { chatId: id, room, act, buzz, people } = useApp(),
    round = room(id).bond.pairs;
  const [hidden, hide] = useState(0);
  const mismatch = round?.flipped.length === 2,
    finished = round?.found.length === 16;
  useEffect(() => {
    if (!round || !mismatch) return;
    const timer = setTimeout(() => hide(round.at), Math.max(1, 900 - (Date.now() - round.at)));
    return () => clearTimeout(timer);
  }, [round, mismatch]);
  function start() {
    act(id, { op: 'pairs', index: -1, seed: Math.floor(Math.random() * 10000000) + 1 });
  }
  if (!round)
    return (
      <div className="game-intro">
        <div className="memory-art" />
        <h2>Memory Match</h2>
        <p>Find eight pairs on one shared board. Either of you can turn over a card. Can you finish in 14 moves?</p>
        <button className="primary" onClick={start}>
          Start Game
        </button>
      </div>
    );
  const cards = deal(round.seed),
    busy = mismatch && hidden !== round.at;
  return (
    <div className="pair-game">
      <div className="play-meta">
        <b>{round.found.length / 2}/8 pairs</b>
        <span>{round.moves} moves</span>
      </div>
      <div className="memory-board">
        {cards.map((icon, i) => {
          const found = round.found.includes(i),
            up = found || (round.flipped.includes(i) && (!mismatch || busy));
          return (
            <button
              key={i + ':' + round.seed}
              aria-pressed={up}
              aria-label={'Card ' + (i + 1) + (up ? ' ' + icon : '')}
              className={found ? 'solved' : ''}
              onClick={() => {
                if (!up && !busy) {
                  act(id, { op: 'pairs', seed: round.seed, index: i });
                  buzz();
                }
              }}
            >
              <span>
                <i>
                  <Icon name="heart" size={30} />
                </i>
                <i>
                  <Gem glyph={icon} />
                </i>
              </span>
            </button>
          );
        })}
      </div>
      {finished ? (
        <>
          <h2>All paired up! ✨</h2>
          <p>8 pairs in {round.moves} moves · +15 XP</p>
          <button onClick={start} className="primary">
            <RotateCcw size={17} />
            Play Again
          </button>
        </>
      ) : (
        <p>
          {busy
            ? 'Remember those two…'
            : round.by === id
              ? firstName(people[id]) + ' flipped a card'
              : round.flipped.length
                ? 'Find its match'
                : 'Choose any two cards'}
        </p>
      )}
    </div>
  );
}
export function QuizGame() {
  const { chatId: id, room, act, buzz, people, user, now } = useApp();
  const quiz = room(id).bond.quiz,
    round = quiz?.round || 0,
    idx = quiz?.question ?? Math.floor(now / dayMs) % quizPrompts.length;
  const q = quizPrompts[idx],
    who = q[1] === 'You',
    mine = quiz?.votes[user.id],
    other = quiz?.votes[id],
    answered = mine !== undefined && other !== undefined;
  const order = [user.id, id].sort();
  const you = order.indexOf(user.id);
  useEffect(() => {
    if (real(id) || mine === undefined || other !== undefined) return;
    const timer = setTimeout(() => act(id, { op: 'quiz', round, vote: idx % 3 === 0 ? 1 - mine : mine }, id), 980);
    return () => clearTimeout(timer);
  }, [id, mine, other, round, idx, act]);
  return (
    <div className="quiz-game">
      <div className="play-meta">
        <b>Round {round + 1}</b>
        <span>{quiz?.matches || 0} in sync</span>
      </div>
      <div className="quiz-question" key={round}>
        <small>{who ? 'YOU OR ME' : 'PICK ONE'}</small>
        <h2>{q[0]}</h2>
      </div>
      <div className="quiz-options">
        {[0, 1].map((i) => {
          const vote = who ? (i === 0 ? you : 1 - you) : i,
            target = i === 0 ? user : people[id];
          return (
            <button
              aria-pressed={vote === mine}
              className={answered && other === vote ? 'their-pick' : ''}
              disabled={mine !== undefined}
              key={i}
              onClick={() => {
                act(id, { op: 'quiz', round, vote });
                buzz();
              }}
            >
              {who ? <Avatar person={target} size={62} /> : <span>{i === 0 ? 'A' : 'B'}</span>}
              <b>{who ? (i === 0 ? 'Me' : firstName(target)) : q[i + 1]}</b>
              {answered && (
                <div>
                  {vote === mine && <Avatar person={user} size={25} />}
                  {vote === other && <Avatar person={people[id]} size={25} />}
                </div>
              )}
            </button>
          );
        })}
      </div>
      {answered ? (
        <>
          <h3>
            {other === mine ? (
              <>
                In sync! <Gem glyph="💕" />
              </>
            ) : (
              'Two different picks'
            )}
          </h3>
          <p>{other === mine ? 'What made this one so easy?' : 'Ask each other what shaped your choice.'}</p>
          <button className="primary" onClick={() => act(id, { op: 'quiz', round, vote: -1 })}>
            Next Round <ArrowRight size={18} />
          </button>
        </>
      ) : (
        <p>
          {mine === undefined
            ? 'Make your pick. Both answers stay hidden until you choose.'
            : 'Waiting for ' + firstName(people[id]) + '…'}
        </p>
      )}
    </div>
  );
}
