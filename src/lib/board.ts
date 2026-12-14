import { Chess } from 'chess.js';
import { isOngoing, other, titles, type Match, type ArenaAction, type GameKey } from './match';
import type { Room } from './model';
import { complete } from './play';

const clockwise: number[][] = [
  [1, 6],
  [2, 6],
  [3, 6],
  [4, 6],
  [5, 6],
  [6, 5],
  [6, 4],
  [6, 3],
  [6, 2],
  [6, 1],
  [6, 0],
  [7, 0],
  [8, 0],
  [8, 1],
  [8, 2],
  [8, 3],
  [8, 4],
  [8, 5],
  [9, 6],
  [10, 6],
  [11, 6],
  [12, 6],
  [13, 6],
  [14, 6],
  [14, 7],
  [14, 8],
  [13, 8],
  [12, 8],
  [11, 8],
  [10, 8],
  [9, 8],
  [8, 9],
  [8, 10],
  [8, 11],
  [8, 12],
  [8, 13],
  [8, 14],
  [7, 14],
  [6, 14],
  [6, 13],
  [6, 12],
  [6, 11],
  [6, 10],
  [6, 9],
  [5, 8],
  [4, 8],
  [3, 8],
  [2, 8],
  [1, 8],
  [0, 8],
  [0, 7],
  [0, 6],
];
export const track = clockwise;
export const safe = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const cell = (i: number, n: number) => (n + (i < 4 ? 0 : 26)) % 52;
export function ludoPoint(i: number, n: number) {
  if (n < 0)
    return [
      (i < 4 ? 1.345 : 10.345) + 2.31 * (i % 2),
      (i < 4 ? 1.345 : 10.345) + 2.31 * (Math.floor(i / 2) % 2),
    ];
  if (n >= 51) return [i < 4 ? n - 50 : 64 - n, 7];
  return track[cell(i, n)];
}
export function newBoard(
  game: GameKey,
  id: string,
  first: string,
  second: string,
  now: number,
  accepted = false,
): Match {
  const count = { chess: 0, four: 42, grid: 9, flip: 64, boxes: 33, ludo: 8 }[game];
  const cells = Array<number>(count).fill(0);
  if (game === 'flip') {
    cells[27] = cells[36] = 2;
    cells[28] = cells[35] = 1;
  }
  if (game === 'ludo') {
    cells.fill(-1);
    cells[0] = cells[4] = 0;
  }
  const fen = game === 'chess' ? new Chess().fen() : undefined;
  return {
    game,
    id,
    version: 0,
    players: [first, second],
    turn: 0,
    status: accepted ? 'live' : 'waiting',
    at: now,
    cells,
    moves: [],
    fen,
    positions: fen ? [key(fen)] : undefined,
  };
}
function key(fen: string) {
  return fen.split(' ').slice(0, 4).join(' ');
}
function finish(m: Match, msg: string, player?: 0 | 1) {
  m.status = 'finished';
  m.note = msg;
  m.winner = player === undefined ? undefined : m.players[player];
}
const allDirections = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];
export function lineAt(cells: number[], at: number, width: number, length: number) {
  const value = cells[at];
  if (!value) return;
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
    [1, -1],
    [1, 1],
  ]) {
    const hits = [at];
    for (const k of [-1, 1]) {
      let x = (at % width) + dx * k,
        y = Math.floor(at / width) + dy * k;
      while (x >= 0 && x < width && y >= 0 && y < cells.length / width && cells[x + y * width] === value) {
        hits.push(x + y * width);
        x += dx * k;
        y += dy * k;
      }
    }
    if (hits.length >= length) return hits;
  }
}
export function captured(cells: number[], at: number, player: number) {
  if (cells[at] !== 0) return [];
  const targets: number[] = [];
  for (const [dx, dy] of allDirections) {
    let x = (at % 8) + dx,
      y = Math.floor(at / 8) + dy;
    const group: number[] = [];
    while (x >= 0 && x < 8 && y >= 0 && y < 8) {
      const i = x + y * 8;
      if (cells[i] === 0) break;
      if (cells[i] === player) {
        targets.push(...group);
        break;
      }
      group.push(i);
      x += dx;
      y += dy;
    }
  }
  return targets;
}
export const boxEdges = (n: number) => {
  const x = n % 3,
    y = Math.floor(n / 3);
  return [n, n + 3, 12 + y * 4 + x, 13 + y * 4 + x];
};
export function destinations(m: Match) {
  const cells = m.cells;
  switch (m.game) {
    case 'ludo':
      return cells.flatMap((p, i) =>
        Math.floor(i / 4) === m.turn && m.die && (p === -1 ? m.die === 6 : p + m.die <= 56) ? [i] : [],
      );
    case 'four':
      return cells.slice(0, 7).flatMap((v, i) => (v === 0 ? [i] : []));
    case 'grid':
      return cells.flatMap((v, i) => (v === 0 ? [i] : []));
    case 'boxes':
      return cells.slice(0, 24).flatMap((v, i) => (v === 0 ? [i] : []));
    case 'flip':
      return cells.flatMap((_, i) => (captured(cells, i, m.turn + 1).length ? [i] : []));
    default:
      return [];
  }
}
function chessTurn(m: Match, v: string) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(v)) return false;
  const chess = new Chess(m.fen);
  try {
    const played = chess.move({ from: v.slice(0, 2), to: v.slice(2, 4), promotion: v[4] || 'q' });
    const fen = chess.fen();
    m.fen = fen;
    const states = (m.positions ??= []);
    states.push(key(fen));
    m.moves.push(v);
    m.note = played.san + (chess.inCheck() ? ' · Check' : '');
    if (chess.isCheckmate()) finish(m, 'Checkmate', m.turn);
    else if (chess.isStalemate()) finish(m, 'Stalemate');
    else if (chess.isInsufficientMaterial()) finish(m, 'Insufficient material');
    else if (chess.isDrawByFiftyMoves()) finish(m, 'Fifty-move rule');
    else if (states.filter((s) => s === key(fen)).length >= 3) finish(m, 'Threefold repetition');
    else m.turn = other(m.turn);
    return true;
  } catch {
    return false;
  }
}
function countResult(m: Match, offset = 0) {
  const n = m.cells.slice(offset),
    a = n.filter((v) => v === 1).length,
    b = n.filter((v) => v === 2).length;
  finish(m, `${a} – ${b}`, a > b ? 0 : a < b ? 1 : undefined);
}
function advance(m: Match, v: string) {
  if (m.game === 'chess') return chessTurn(m, v);
  if (!/^\d{1,2}$/.test(v) || !destinations(m).includes(Number(v))) return false;
  const n = Number(v),
    p = m.turn + 1,
    c = m.cells;
  m.moves.push(v);
  m.note = undefined;
  switch (m.game) {
    case 'grid':
    case 'four': {
      const four = m.game === 'four';
      let dest = n;
      if (four) while (dest < 35 && !c[dest + 7]) dest += 7;
      c[dest] = p;
      m.line = lineAt(c, dest, four ? 7 : 3, four ? 4 : 3);
      if (m.line) finish(m, four ? 'Four connected' : 'Three in a row', m.turn);
      else if (c.every(Boolean)) finish(m, 'Board full');
      else m.turn = other(m.turn);
      break;
    }
    case 'flip': {
      const take = captured(c, n, p);
      for (const i of take) c[i] = p;
      c[n] = p;
      m.line = [n, ...take];
      m.turn = other(m.turn);
      m.note = `Flipped ${take.length}`;
      if (!destinations(m).length) {
        m.turn = other(m.turn);
        m.note = 'No moves · turn skipped';
        if (!destinations(m).length) countResult(m);
      }
      break;
    }
    case 'boxes': {
      c[n] = p;
      let again = false;
      for (let box = 0; box < 9; box++)
        if (!c[24 + box] && boxEdges(box).every((i) => c[i])) {
          c[24 + box] = p;
          again = true;
        }
      if (c.slice(24).every(Boolean)) countResult(m, 24);
      else if (again) m.note = 'Box claimed · go again';
      else m.turn = other(m.turn);
      break;
    }
    case 'ludo': {
      const roll = m.die!;
      m.die = undefined;
      c[n] = c[n] < 0 ? 0 : c[n] + roll;
      let hit = false;
      const spot = cell(n, c[n]);
      if (c[n] < 51 && !safe.has(spot))
        c.forEach((step, i) => {
          if (Math.floor(i / 4) !== m.turn && step >= 0 && step < 51 && cell(i, step) === spot) {
            c[i] = -1;
            hit = true;
          }
        });
      if (c.slice(4 * m.turn, 4 * m.turn + 4).every((k) => k === 56)) finish(m, 'All four home', m.turn);
      else if (hit) m.note = 'Captured · roll again';
      else if (roll === 6) m.note = 'Six · roll again';
      else {
        if (c[n] === 56) m.note = 'Piece home';
        m.turn = other(m.turn);
      }
      break;
    }
  }
  return true;
}
// Called under a row lock for network games. A move only applies to the expected round and version.
export function playTurn(m: Match, cmd: ArenaAction, by: string, now: number, roll: () => number) {
  if (m.id !== cmd.round || m.version !== cmd.version || m.game !== cmd.game || !m.players.includes(by))
    return false;
  if (m.status === 'waiting') {
    if (by === m.players[0] && cmd.command === 'cancel') m.status = 'canceled';
    else if (by === m.players[1] && cmd.command === 'decline') m.status = 'declined';
    else if (by === m.players[1] && cmd.command === 'accept') m.status = 'live';
    else return false;
  } else if (m.status === 'live') {
    if (cmd.command === 'resign') finish(m, 'Resigned', by === m.players[0] ? 1 : 0);
    else if (m.players[m.turn] !== by) return false;
    else if (cmd.command === 'roll' && m.game === 'ludo' && !m.die) {
      const dice = roll();
      if (!Number.isInteger(dice) || dice < 1 || dice > 6) return false;
      m.die = dice;
      m.lastRoll = dice;
      m.note = 'Choose a piece';
      if (!destinations(m).length) {
        m.note = `${dice} · no legal move`;
        m.turn = other(m.turn);
        m.die = undefined;
      }
    } else if (cmd.command !== 'move' || !advance(m, cmd.value || '')) return false;
  } else return false;
  m.version++;
  m.at = now;
  return true;
}
export function changeBoard(
  room: Room,
  cmd: ArenaAction,
  by: string,
  peer: string,
  now: number,
  roll: () => number,
) {
  const current = room.matches?.[cmd.game];
  if (cmd.command === 'invite') {
    if (isOngoing(current) || room.letters.some((l) => l.id === cmd.round) || cmd.version !== 0) return false;
    const tables = (room.matches ??= {});
    tables[cmd.game] = newBoard(cmd.game, cmd.round, by, peer, now);
    room.letters.push({
      id: cmd.round,
      by,
      kind: 'match',
      at: now,
      text: `${titles[cmd.game]} challenge`,
      url: cmd.game,
    });
    room.reads[by] = now;
    return true;
  }
  if (!current || !current.players.includes(peer) || !playTurn(current, cmd, by, now, roll)) return false;
  if (
    current.status === 'finished' &&
    current.moves.length >= 4 &&
    cmd.command !== 'resign' &&
    room.bond.active
  ) {
    const gain = (n: number) => {
      room.bond.xp += n;
    };
    gain(10);
    for (const id of [by, peer]) complete(room.bond, 'play', id, Math.floor(now / 86400000), gain);
  }
  return true;
}
export function command(m: Match, action: ArenaAction['command'], value?: string): ArenaAction {
  return { op: 'arcade', game: m.game, round: m.id, version: m.version, command: action, value };
}
