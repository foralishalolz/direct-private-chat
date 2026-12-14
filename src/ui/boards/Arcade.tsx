import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { CircleHelp, Flag, RotateCcw, Send, Users, Gamepad2, Bot } from 'lucide-react';
import {
  isOngoing,
  matchStatus,
  gameKeys,
  rules,
  titles,
  taglines,
  type GameKey,
  type Match,
  type ArenaAction,
  type ArenaTarget,
} from '@/lib/match';
import { changeBoard, command, newBoard, playTurn } from '@/lib/board';
import { botTurn } from '@/lib/opponent';
import { blankRoom, firstName, real, uid, type Person } from '@/lib/model';
import { useApp } from '../store';
import { Avatar, Empty, Search, Sheet, usePeople } from '../UI';
import { Icon } from '../icons';
import { ScreenEffect } from '../Effects';
import Board from './Boards';
import './game.css';

function participant(m: Match, me: string) {
  return m.players[0] === me ? m.players[1] : m.players[0];
}
function People({
  game,
  choose,
  play,
}: {
  game: GameKey;
  choose: (id: string) => void;
  play: (mode: 'solo' | 'local') => void;
}) {
  const { room, user } = useApp(),
    [q, search] = useState('');
  const list = usePeople(q, true).filter((p) => !p.members);
  return (
    <div className="challenger">
      <div className="challenge-top">
        <img src={`/media/${game}.webp`} alt="" />
        <div>
          <h2>{titles[game]}</h2>
          <p>Choose your opponent</p>
        </div>
      </div>
      <div className="game-modes">
        <button onClick={() => play('solo')}>
          <Bot size={19} />
          Practice
        </button>
        <button onClick={() => play('local')}>
          <Users size={18} />
          Pass & Play
        </button>
      </div>
      <div className="arcade-subheading">
        <h3>Challenge a friend</h3>
      </div>
      <Search placeholder="Search name or @username" value={q} onChange={search} />
      <div className="person-list">
        {list.map((p) => {
          const active = room(p.id).matches?.[game];
          return (
            <button
              className="game-friend"
              aria-label={'Play with ' + p.name}
              key={p.id}
              onClick={() => choose(p.id)}
            >
              <Avatar person={p} size={44} />
              <span className="flex1">
                <b>{p.name}</b>
                <small>{real(p.id) ? '@' + p.username : 'Practice partner'}</small>
              </span>
              <span className="challenge">
                {active && isOngoing(active)
                  ? active.status === 'waiting' && active.players[0] !== user.id
                    ? 'Join'
                    : 'Resume'
                  : real(p.id)
                    ? 'Invite'
                    : 'Play'}
              </span>
            </button>
          );
        })}
        {!list.length && (
          <Empty
            icon={<Users size={38} />}
            text="No players found"
            detail="Search for a friend, practice, or share this screen."
          />
        )}
      </div>
    </div>
  );
}
function Player({
  index,
  m,
  person,
  human,
  me,
}: {
  index: number;
  m: Match;
  person?: Person;
  human: boolean;
  me: string;
}) {
  const name = human
    ? 'Player ' + (index + 1)
    : m.players[index] === me
      ? 'You'
      : person
        ? firstName(person)
        : 'Computer';
  const score =
    m.game === 'flip' || m.game === 'boxes'
      ? m.cells.slice(m.game === 'boxes' ? 24 : 0).filter((s) => s === index + 1).length
      : null;
  const side = {
    chess: ['White', 'Black'],
    ludo: ['Blue', 'Red'],
    four: ['Red', 'Gold'],
    grid: ['Cross', 'Circle'],
    flip: ['Black', 'White'],
    boxes: ['Blue', 'Red'],
  }[m.game][index];
  return (
    <div className={'arena-player ' + (m.status === 'live' && m.turn === index ? 'turn' : '')}>
      {person && !human ? (
        <Avatar person={person} size={38} />
      ) : (
        <span className="robot-avatar">{human ? (index === 0 ? '😎' : '🥳') : '🤖'}</span>
      )}
      <span className="flex1">
        <strong>{name}</strong>
        <small>
          <i />
          {side}
          {score !== null ? ' · ' + score : ''}
        </small>
      </span>
    </div>
  );
}
function Playing({
  match: m,
  local,
  bot,
  run,
  rematch,
  busy,
  exit,
}: {
  match: Match;
  local: boolean;
  bot: boolean;
  run: (cmd: ArenaAction, actor?: string) => Promise<void>;
  rematch: () => void;
  busy: boolean;
  exit: () => void;
}) {
  const { people, user, buzz, desk } = useApp(),
    peer = participant(m, user.id),
    p = people[peer],
    me = user.id,
    actor = m.players[m.turn],
    myTurn = actor === me,
    done = m.status === 'finished';
  const [confirm, ask] = useState(false),
    [playingFx, fx] = useState(false);
  const last = useRef(done);
  const reply = useEffectEvent(() => {
    if (!busy && !done && actor === peer && bot) void run(botTurn(m), peer);
  });
  useEffect(() => {
    if (local || busy || !bot || done || myTurn) return;
    const delay = setTimeout(() => reply(), m.game === 'chess' ? 750 : 650);
    return () => clearTimeout(delay);
  }, [m.version, m.game, local, busy, bot, done, myTurn]);
  useEffect(() => {
    if (done && !last.current) {
      const t = setTimeout(() => fx(true), 120);
      return () => clearTimeout(t);
    }
  }, [done]);
  const nameOf = (id: string) =>
    local ? 'Player ' + (1 + m.players.indexOf(id)) : id === me ? 'You' : p ? firstName(p) : 'Computer';
  const can = (myTurn || local) && !done && !busy;
  const status = done
    ? m.winner
      ? nameOf(m.winner) + ' won!'
      : 'Draw'
    : local
      ? `Player ${m.turn + 1}’s turn`
      : myTurn
        ? 'Your turn'
        : `${nameOf(actor)}’s turn`;
  return (
    <div className={'arena-game arena-' + m.game}>
      <div className="arena-top">
        <Player index={0} m={m} person={people[m.players[0]]} human={local} me={me} />
        <span className="versus">VS</span>
        <Player index={1} m={m} person={people[m.players[1]]} human={local} me={me} />
      </div>
      <div className={'arena-state ' + (done ? 'ended' : '')} aria-live="polite">
        <span>{status}</span>
        {m.note && <small>{m.note}</small>}
      </div>
      <div className="arena-board">
        <Board
          match={m}
          can={can}
          me={me}
          local={local}
          move={(v) => {
            if (!can) return;
            buzz();
            void run(command(m, 'move', v), local ? actor : me);
          }}
          roll={() => {
            if (can) void run(command(m, 'roll'), local ? actor : me);
          }}
        />
      </div>
      {done ? (
        <button className="primary" onClick={rematch} disabled={busy}>
          <RotateCcw size={18} />
          Play Again
        </button>
      ) : confirm ? (
        <div className="arena-footer">
          <button className="blue" onClick={() => ask(false)}>
            Keep Playing
          </button>
          <button
            className="danger"
            disabled={busy}
            onClick={() => {
              ask(false);
              void run(command(m, 'resign'), local ? actor : me);
            }}
          >
            Confirm Resign
          </button>
        </div>
      ) : (
        <div className="arena-footer">
          <button onClick={() => ask(true)}>
            <Flag size={16} />
            Resign
          </button>
          <button className="blue" onClick={exit}>
            {p ? 'Back to Chat' : 'Save & Close'}
          </button>
        </div>
      )}
      {playingFx && desk.motion && !!m.winner && (m.winner === me || local) && (
        <ScreenEffect name="Confetti" end={() => fx(false)} />
      )}
    </div>
  );
}
export default function Arcade() {
  const {
    games: target,
    showGames,
    user,
    people,
    rooms,
    room,
    desk,
    arena,
    update,
    open,
    joinFor,
    buzz,
    error,
    allowed,
  } = useApp();
  const [help, info] = useState(false),
    [busy, work] = useState(false);
  const [homePeer] = useState(target?.peer),
    locked = useRef(false);
  if (!target) return null;
  const { peer, game, mode } = target;
  const p = peer ? people[peer] : undefined;
  const current = game
    ? mode
      ? desk.practice?.[mode]?.[game]
      : peer
        ? room(peer).matches?.[game]
        : undefined
    : undefined;
  const playing = current?.status === 'live' || current?.status === 'finished';
  const activeMatches = [
    ...Object.entries(rooms).flatMap(([id, r]) =>
      people[id] && !desk.prefs[id]?.muted && (!homePeer || homePeer === id)
        ? Object.values(r.matches || {})
            .filter((m): m is Match => !!m && isOngoing(m))
            .map((m) => ({ m, to: { peer: id, game: m.game } as ArenaTarget, name: firstName(people[id]) }))
        : [],
    ),
    ...(['solo', 'local'] as const).flatMap((k) =>
      homePeer
        ? []
        : Object.values(desk.practice?.[k] || {})
            .filter((m): m is Match => !!m && isOngoing(m))
            .map((m) => ({
              m,
              to: { game: m.game, mode: k } as ArenaTarget,
              name: k === 'solo' ? 'Computer' : 'Pass & Play',
            })),
    ),
  ].sort((a, b) => b.m.at - a.m.at);
  function close() {
    showGames(null);
  }
  function back() {
    if (help) {
      info(false);
      return;
    }
    if (game && peer && !homePeer) showGames({ game });
    else showGames(homePeer ? { peer: homePeer } : {});
  }
  function exit() {
    close();
    if (peer) open(peer);
  }
  async function run(cmd: ArenaAction, actor = user.id, opponent = peer) {
    if (locked.current) return;
    locked.current = true;
    work(true);
    try {
      if (mode) {
        update((d) => {
          const game = d.practice?.[mode]?.[cmd.game];
          if (game) playTurn(game, cmd, actor, Date.now(), () => 1 + Math.floor(Math.random() * 6));
        });
      } else if (opponent) {
        if (real(opponent)) await arena(opponent, cmd);
        else
          update((d) => {
            const r = (d.rooms[opponent] ??= blankRoom());
            const changed = changeBoard(
              r,
              cmd,
              actor,
              actor === user.id ? opponent : user.id,
              Date.now(),
              () => 1 + Math.floor(Math.random() * 6),
            );
            if (changed && cmd.command === 'invite') {
              const table = r.matches![cmd.game]!;
              playTurn(table, command(table, 'accept'), opponent, Date.now(), () => 1);
              r.reads[opponent] = Date.now();
            }
          });
      }
    } catch (e) {
      error(e);
    } finally {
      work(false);
      locked.current = false;
    }
  }
  function practice(key: GameKey, k: 'solo' | 'local', again = false) {
    const saved = desk.practice?.[k]?.[key];
    if (again || !isOngoing(saved))
      update((d) => {
        d.practice ??= {};
        d.practice[k] ??= {};
        d.practice[k]![key] = newBoard(
          key,
          uid(),
          user.id,
          k === 'solo' ? 'bot' : 'second',
          Date.now(),
          true,
        );
      });
    showGames({ mode: k, game: key });
    buzz();
  }
  function start(key: GameKey, id: string, again = false) {
    if (real(id) && !user.registered) {
      close();
      joinFor(people[id]?.username || '');
      return;
    }
    if (real(id) && !allowed('Messages')) return;
    const table = room(id).matches?.[key];
    showGames({ peer: id, game: key });
    buzz();
    if (again || !isOngoing(table))
      void run({ op: 'arcade', command: 'invite', game: key, round: uid(), version: 0 }, user.id, id);
  }
  function choose(key: GameKey) {
    if (peer && (!real(peer) || isOngoing(room(peer).matches?.[key]))) start(key, peer);
    else showGames({ game: key, peer });
  }
  return (
    <Sheet
      large
      className="arcade-sheet"
      title={help ? 'How to Play' : game ? titles[game] : 'Play Together'}
      close={close}
      back={game ? back : undefined}
      tools={
        game && !help ? (
          <button className="how" aria-label="How to play" onClick={() => info(true)}>
            <CircleHelp size={19} />
          </button>
        ) : null
      }
    >
      {help && game ? (
        <div className="board-rules game-gate">
          <img src={`/media/${game}.webp`} alt="" />
          <h2>{titles[game]}</h2>
          <p>{rules[game]}</p>
          <button className="primary" onClick={() => info(false)}>
            Got It
          </button>
        </div>
      ) : !game ? (
        <div className="arcade-hub">
          {p && (
            <div className="play-with">
              <Avatar person={p} size={36} />
              <span className="flex1">
                Playing with <b>{p.name}</b>
              </span>
              <Icon name="playpad" className="blue" size={23} />
            </div>
          )}
          {!!activeMatches.length && (
            <>
              <div className="arcade-subheading">
                <h3>In progress</h3>
                <small>{activeMatches.length} active</small>
              </div>
              <div className="match-list">
                {activeMatches.map(({ m, name, to }) => (
                  <button key={m.id} onClick={() => showGames(to)}>
                    <img alt="" src={`/media/${m.game}.webp`} />
                    <span className="flex1">
                      <b>{titles[m.game]}</b> · {name}
                      <small>{to.mode === 'local' ? 'Resume' : matchStatus(m, user.id, name)}</small>
                    </span>
                    <Icon name="right" size={15} />
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="arcade-subheading">
            <h3>{activeMatches.length ? 'All games' : 'Two-player games'}</h3>
            <small>6 games</small>
          </div>
          <div className="arcade-covers">
            {gameKeys.map((g, i) => (
              <button
                key={g}
                className="arcade-tile"
                aria-label={titles[g]}
                style={{ animationDelay: `${i * 28}ms` }}
                onClick={() => choose(g)}
              >
                <img src={`/media/${g}.webp`} alt="" />
                <span>
                  <span>
                    <b>{titles[g]}</b>
                    <small>{taglines[g]}</small>
                  </span>
                  <Icon name="right" size={15} />
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : !mode && !peer ? (
        <People game={game} choose={(id) => start(game, id)} play={(kind) => practice(game, kind)} />
      ) : current && playing ? (
        <Playing
          key={current.id}
          match={current}
          busy={busy}
          bot={mode === 'solo' || (!!peer && !real(peer))}
          local={mode === 'local'}
          run={run}
          exit={exit}
          rematch={() => (mode ? practice(game, mode, true) : peer && start(game, peer, true))}
        />
      ) : p && peer ? (
        <div className="game-gate">
          <img src={`/media/${game}.webp`} alt="" />
          <Avatar person={p} size={64} />
          <h2>
            {current?.status === 'waiting'
              ? current.players[0] === user.id
                ? 'Invite sent'
                : `${firstName(p)} invited you`
              : `Play with ${firstName(p)}`}
          </h2>
          <p>
            {current?.status === 'waiting' && current.players[0] === user.id
              ? 'You can leave this screen. The game will be here when they join.'
              : rules[game]}
          </p>
          {current?.status === 'waiting' ? (
            current.players[0] === user.id ? (
              <>
                <button className="primary" onClick={exit}>
                  Back to Chat
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => void run(command(current, 'cancel'))}
                >
                  Cancel Invite
                </button>
              </>
            ) : (
              <>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => void run(command(current, 'accept'))}
                >
                  Accept & Play
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => void run(command(current, 'decline'))}
                >
                  Decline
                </button>
              </>
            )
          ) : (
            <button className="primary" disabled={busy} onClick={() => start(game, peer)}>
              <Send size={17} />
              {busy ? 'Sending…' : 'Send Game Invite'}
            </button>
          )}
        </div>
      ) : (
        <Empty icon={<Gamepad2 />} text="Game unavailable" />
      )}
    </Sheet>
  );
}
