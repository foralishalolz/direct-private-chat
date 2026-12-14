import { Chess } from 'chess.js';
import { captured, boxEdges, command, destinations, lineAt } from './board';
import { other, type Match } from './match';

// A fast local playing partner for practice. Network actions never use a bot.
export function botTurn(m: Match) {
  if (m.status === 'waiting') return command(m, 'accept');
  if (m.game === 'chess') {
    const board = new Chess(m.fen),
      scores = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 50 };
    const moves = board.moves({ verbose: true }).map((move) => {
      const worth = move.captured ? scores[move.captured] : 0;
      const next = new Chess(move.after);
      const unsafe = next.isAttacked(move.to, next.turn()) ? -scores[move.piece] * 0.61 : 0;
      const development = /[cdef][3456]/.test(move.to) ? 0.49 : 0;
      return {
        notation: move.from + move.to + (move.promotion || ''),
        score:
          (move.san.includes('#') ? 100 : move.san.includes('+') ? 0.7 : 0) +
          worth +
          unsafe +
          development +
          (move.promotion === 'q' ? 8 : 0) +
          Math.random() * 0.85,
      };
    });
    moves.sort((a, b) => b.score - a.score);
    return command(m, 'move', moves[0]?.notation);
  }
  if (m.game === 'ludo' && !m.die) return command(m, 'roll');
  const options = destinations(m);
  function weight(n: number) {
    const c = m.cells;
    if (m.game === 'flip') return ([0, 7, 56, 63].includes(n) ? 30 : 0) + captured(c, n, m.turn + 1).length;
    if (m.game === 'ludo')
      return c[n] === -1 ? 65 : c[n] + (m.die || 0) === 56 ? 100 : c[n] + Math.random() * 23;
    if (m.game === 'boxes') {
      let score = 0;
      for (let i = 0; i < 9; i++) {
        const edges = boxEdges(i);
        if (!edges.includes(n)) continue;
        const total = edges.filter((j) => c[j]).length;
        score += total === 3 ? 10 : total === 2 ? -3 : 0;
      }
      return score;
    }
    const four = m.game === 'four';
    let dest = n;
    if (four) while (dest < 35 && !c[dest + 7]) dest += 7;
    for (const p of [m.turn, other(m.turn)]) {
      const copy = [...c];
      copy[dest] = p + 1;
      if (lineAt(copy, dest, four ? 7 : 3, four ? 4 : 3)) return p === m.turn ? 30 : 20;
    }
    return four ? 2 - Math.abs(3 - n) * 0.3 : n === 4 ? 2 : n % 2 === 0 ? 1 : 0;
  }
  const choices = options.map((n) => ({ n, s: weight(n) + Math.random() })).sort((a, b) => b.s - a.s);
  return command(m, 'move', String(choices[0]?.n));
}
