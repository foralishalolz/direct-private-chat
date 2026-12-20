import { Heart, Send } from './symbols';
import { Gem } from './GlassEmoji';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { activeTouch, duetPrompts, loveSignals, sharedTime } from '@/lib/connection';
import { dayMs, firstName, real, uid } from '@/lib/model';
import { useApp } from './store';
import { Avatar } from './UI';
import { Icon } from './icons';
import type { Go } from './Challenges';
import './closer.css';

function Stars() {
  return (
    <div className="twinkling" aria-hidden>
      {Array.from({ length: 73 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((11 + i * 11.09) % 100) + '%',
            top: ((2 + i * 17.15) % 95) + '%',
            width: (i % 3) * 0.8 + 1,
            animationDelay: -(i % 27) / 5 + 's',
          }}
        />
      ))}
    </div>
  );
}
export function CloserLink({ go }: { go: Go }) {
  const { room, chatId, user, now } = useApp();
  const t = activeTouch(room(chatId).bond, now);
  return (
    <button className="closer-link" aria-label="Make Love" onClick={() => go('Make Love')}>
      <Stars />
      <span className="orbit-hearts">
        <Icon name="heart" size={32} />
        <Icon name="heart" size={22} />
      </span>
      <span className="flex1">
        <b>Make Love</b>
        <small>
          {t?.status === 'together'
            ? 'Your moment is live'
            : t?.by === chatId
              ? 'An invitation is waiting'
              : t?.by === user.id
                ? 'Invitation sent'
                : 'One quiet minute, just for two'}
        </small>
      </span>
      <Icon name="right" size={16} />
    </button>
  );
}
export function Closer({ close }: { close: () => void }) {
  const { room, chatId: id, people, user, act, buzz, allowed } = useApp(),
    b = room(id).bond,
    p = people[id];
  const [t, tick] = useState(() => Date.now()),
    [held, holding] = useState(false),
    [ended, end] = useState(false);
  const touch = activeTouch(b, t),
    key = touch?.id,
    live = touch?.status === 'together',
    theirs = touch?.by === id;
  const remaining = Math.max(0, Math.ceil((sharedTime - (t - (touch?.started || t))) / 1000));
  const last = useRef(0);
  const mine = touch?.beats[user.id] || 0,
    partner = touch?.beats[id] || 0;
  const full = !!(b.touch?.started && t - b.touch.started >= sharedTime);
  const over = !touch && (ended || !!b.touch);

  const ping = useEffectEvent((icon: string, who?: string) => {
    if (key) act(id, { op: 'closer', intent: 'beat', session: key, icon }, who);
  });
  const accept = useEffectEvent(() => {
    if (key) act(id, { op: 'closer', intent: 'accept', session: key }, id);
  });
  useEffect(() => {
    if (!key) return;
    if (!real(id) && !live && !theirs) {
      const delay = setTimeout(() => accept(), 2150);
      return () => clearTimeout(delay);
    }
  }, [id, key, live, theirs]);
  useEffect(() => {
    if (!live || real(id) || !mine) return;
    const t = setTimeout(() => ping(mine % 2 ? '💋' : '❤️', id), 455);
    return () => clearTimeout(t);
  }, [id, live, mine]);
  useEffect(() => {
    const interval = setInterval(() => tick(Date.now()), 400);
    return () => clearInterval(interval);
  }, []);
  useEffect(() => {
    if (held && live) {
      const interval = setInterval(() => ping('❤️'), 830);
      return () => clearInterval(interval);
    }
  }, [held, live]);
  useEffect(() => {
    if (!touch?.last || touch.last.by !== id || last.current === touch.last.at) return;
    last.current = touch.last.at;
    buzz(55);
  }, [id, touch?.last, buzz]);
  function invite() {
    if (real(id) && !allowed('Messages')) return;
    end(false);
    act(id, { op: 'closer', intent: 'invite', session: uid() });
    buzz();
  }
  function answer() {
    if (!key) return;
    buzz();
    act(id, { op: 'closer', intent: 'accept', session: key });
  }
  function finish() {
    if (key) act(id, { op: 'closer', session: key, intent: 'leave' });
    holding(false);
    end(true);
    buzz();
  }
  function beat(icon: string) {
    if (live && key) {
      act(id, { op: 'closer', session: key, intent: 'beat', icon });
      buzz(18);
    }
  }
  return (
    <div className="close-together">
      <Stars />
      <div className="glow-sky" />
      <div className="close-heading">
        <span>
          {live
            ? 'TOGETHER · ' + (remaining >= 60 ? '1:00' : '0:' + String(remaining).padStart(2, '0'))
            : touch
              ? 'A MOMENT FOR TWO'
              : over
                ? 'YOUR MOMENT'
                : 'JUST THE TWO OF YOU'}
        </span>
        <h2>
          {live
            ? 'In each other’s orbit'
            : touch
              ? theirs
                ? 'Join ' + firstName(p) + '?'
                : 'Waiting for ' + firstName(p)
              : over
                ? full
                  ? 'A minute together'
                  : 'Moment ended'
                : 'You & ' + firstName(p)}
        </h2>
      </div>
      <div className={'twin-space ' + (live ? 'linked' : '') + (held ? ' holding' : '')}>
        <div className="ripple-rings">
          <i />
          <i />
          <i />
        </div>
        <div className="twin-orbit">
          <Avatar person={user} size={60} />
          <Avatar person={p} size={60} />
        </div>
        {live ? (
          <button
            className="twin-core"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              holding(true);
              beat('❤️');
            }}
            onPointerUp={() => holding(false)}
            onPointerCancel={() => holding(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') beat('❤️');
            }}
            aria-label="Send heartbeat"
          >
            <Icon name="heart" size={79} />
          </button>
        ) : (
          <div className="twin-core">
            <Icon name="heart" size={62} />
          </div>
        )}
        {touch?.last && (
          <div key={touch.last.at} className={'love-burst ' + (touch.last.by === id ? 'returning' : '')}>
            {[0, 1, 2, 3, 4].map((n) => (
              <i key={n} style={{ rotate: n * 28 - 56 + 'deg' }}>
                <span>
                  <Gem glyph={touch.last!.icon} />
                </span>
              </i>
            ))}
          </div>
        )}
      </div>
      {live ? (
        <>
          <p>
            Hold the heart to send pulses
            <br />
            <small>
              You {mine} · {firstName(p)} {partner}
            </small>
          </p>
          <div className="twin-signals">
            {loveSignals.map((i) => (
              <button key={i} onClick={() => beat(i)}>
                {i}
              </button>
            ))}
          </div>
          <button className="end-moment" onClick={finish}>
            End Moment
          </button>
        </>
      ) : touch ? (
        <>
          <p>
            {theirs
              ? 'Share a minute of animated hearts, taps and kisses. You can end it anytime.'
              : 'Your invitation is in the chat. A minute starts only when you both join.'}
          </p>
          {theirs && (
            <button className="start-moment" onClick={answer}>
              Join Moment
            </button>
          )}
          <button className="end-moment" onClick={finish}>
            {theirs ? 'Decline' : 'Cancel Invitation'}
          </button>
        </>
      ) : (
        <>
          <p>
            {over
              ? 'A little time can say a lot.'
              : 'Send a private invitation. Share a minute of heartbeats, hugs and kisses. Either of you can stop anytime.'}
          </p>
          <button className="start-moment" onClick={invite}>
            <Heart size={18} fill="currentColor" />
            Invite {firstName(p)}
          </button>
          <button className="end-moment" onClick={close}>
            Back to Chat
          </button>
        </>
      )}
    </div>
  );
}
export function SameWave() {
  const { chatId: id, user, room, act, people, now, buzz, send, toast } = useApp(),
    p = people[id];
  const game = room(id).bond.affinity,
    day = Math.floor(now / dayMs),
    g = game?.day === day ? game : undefined;
  const attempt = g?.attempts || 0,
    [q, icons, items] = duetPrompts[(day + attempt) % duetPrompts.length];
  const a = g?.pick[user.id],
    b = g?.pick[id],
    ready = a !== undefined && b !== undefined,
    done = ready && (a === b || attempt === 2);
  const other = useEffectEvent(() => {
    act(id, { op: 'affinity', attempt, day, pick: attempt === 0 ? ((a || 0) + 2) % 6 : (a ?? 0) }, id);
  });
  useEffect(() => {
    if (!real(id) && a !== undefined && b === undefined) {
      const timer = setTimeout(() => other(), 920);
      return () => clearTimeout(timer);
    }
  }, [a, b, id, attempt]);
  const [saved, added] = useState(false);
  return (
    <div className="same-wave">
      <div className="wave-question">
        <small>Same Wave · {attempt + 1} / 3</small>
        <h2>{q}</h2>
        <p>
          {a === undefined
            ? 'Pick in secret. See if you think alike.'
            : !ready
              ? 'Waiting for ' + firstName(p) + '…'
              : a === b
                ? 'It’s a match!'
                : 'Two good ideas to explore'}
        </p>
      </div>
      <div className="same-picks" key={attempt}>
        {items.map((name, i) => (
          <button
            key={i}
            aria-pressed={a === i}
            className={ready && b === i ? 'picked-by-them' : ''}
            disabled={a !== undefined}
            onClick={() => {
              act(id, { op: 'affinity', attempt, day, pick: i });
              buzz();
            }}
          >
            <i>{icons[i]}</i>
            <b>{name}</b>
            <span>
              {i === a && <Avatar person={user} size={24} />}
              {ready && i === b && <Avatar person={p} size={24} />}
            </span>
          </button>
        ))}
      </div>
      {done ? (
        <>
          <div className="game-endnote">
            <b>+12 XP together</b>
            <p>A new round opens tomorrow.</p>
          </div>
          <button
            disabled={saved}
            className="primary"
            onClick={() => {
              send(
                id,
                {
                  text:
                    a === b
                      ? 'We both chose ' + items[a] + ' ' + icons[a] + ' 💕'
                      : `What about ${items[a]} ${icons[a]} and ${items[b]} ${icons[b]}?`,
                },
                false,
              );
              added(true);
              toast('Sent to chat');
            }}
          >
            {saved ? <Check size={17} /> : <Send size={16} />}
            {saved ? 'Sent' : 'Share picks in chat'}
          </button>
        </>
      ) : ready ? (
        <button className="primary" onClick={() => act(id, { op: 'affinity', attempt, day, pick: -1 })}>
          Try another <ChevronRight size={16} />
        </button>
      ) : null}
    </div>
  );
}
