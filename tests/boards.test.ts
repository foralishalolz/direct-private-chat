import test from 'node:test';
import assert from 'node:assert/strict';
import { newBoard, playTurn, changeBoard, command, destinations, track } from '../src/lib/board';
import { botTurn } from '../src/lib/opponent';
import { gameKeys, type Match } from '../src/lib/match';
import { blankRoom } from '../src/lib/model';
function next(m: Match, value: string, die = 1) {
  return playTurn(m, command(m, 'move', value), m.players[m.turn], 100, () => die);
}
function toss(m: Match, die: number) {
  return playTurn(m, command(m, 'roll'), m.players[m.turn], 120, () => die);
}

test('all friend games work outside Couple Space and protect invitations', () => {
  for (const game of gameKeys) {
    const room = blankRoom();
    const cmd = { op: 'arcade', game, round: 'abc', version: 0, command: 'invite' } as const;
    assert.ok(changeBoard(room, cmd, 'alice', 'bob', 1, () => 2));
    assert.equal(room.letters.length, 1);
    assert(!room.bond.active);
    const board = room.matches![game]!;
    assert(!changeBoard(room, cmd, 'bob', 'alice', 2, () => 4));
    assert(!playTurn(board, command(board, 'accept'), 'alice', 3, () => 1));
    assert(playTurn(board, command(board, 'accept'), 'bob', 4, () => 2));
    assert.equal(board.turn, 0);
    const first = botTurn(board);
    assert(!playTurn(board, first, 'bob', 5, () => 3));
    assert(!playTurn(board, first, 'outsider', 5, () => 2));
    assert(playTurn(board, first, 'alice', 5, () => 1));
    assert(!playTurn(board, first, 'alice', 5, () => 1));
    assert(playTurn(board, command(board, 'resign'), 'bob', 6, () => 3));
    assert.equal(board.winner, 'alice');
    assert(!playTurn(board, first, 'alice', 7, () => 2));
  }
});
test('Chess rejects illegal moves, permits castling and detects checkmate', () => {
  const m = newBoard('chess', '1', 'white', 'black', 0, true);
  assert(!next(m, 'e2e5'));
  for (const v of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) assert(next(m, v));
  assert.equal(m.status, 'finished');
  assert.equal(m.note, 'Checkmate');
  assert.equal(m.winner, 'black');
  const castle = newBoard('chess', '2', 'a', 'b', 0, true);
  for (const v of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1e2', 'g8f6', 'e1g1']) assert(next(castle, v));
  assert.match(castle.fen!, /RNBQ1RK1/);
});
test('Chess draws on the third repetition, not the second', () => {
  const m = newBoard('chess', 'c', 'a', 'b', 0, true);
  for (let i = 0; i < 2; i++) {
    assert.equal(m.status, 'live');
    for (const v of ['g1f3', 'g8f6', 'f3g1', 'f6g8']) assert(next(m, v));
  }
  assert.equal(m.note, 'Threefold repetition');
  assert.equal(m.status, 'finished');
});
test('Ludo has 52 distinct squares and server-determined rolls, captures, safe stars and exact finishes', () => {
  assert.equal(new Set(track.map((c) => c.join(':'))).size, 52);
  const m = newBoard('ludo', 'l', 'a', 'b', 0, true);
  assert(!next(m, '0'));
  assert(toss(m, 6));
  assert(!toss(m, 1));
  assert(next(m, '1'));
  assert.equal(m.turn, 0);
  assert.equal(m.cells[1], 0);
  m.cells[4] = 30;
  assert(toss(m, 4));
  assert(next(m, '0'));
  assert.equal(m.cells[4], -1);
  assert.equal(m.turn, 0);
  m.cells[4] = 34;
  assert(toss(m, 4));
  assert(next(m, '0'));
  assert.equal(m.cells[4], 34);
  assert.equal(m.turn, 1);
  m.cells.splice(4, 4, 56, 56, 56, 55);
  assert(toss(m, 3));
  assert.equal(m.turn, 0);
  m.turn = 1;
  assert(toss(m, 1));
  assert(next(m, '7'));
  assert.equal(m.winner, 'b');
});
test('Four in a Row recognizes a diagonal win and a full column', () => {
  const m = newBoard('four', 'f', 'a', 'b', 0, true);
  for (const v of [0, 1, 1, 2, 5, 2, 2, 3, 4, 3, 6, 3, 3]) assert(next(m, String(v)));
  assert.equal(m.line?.length, 4);
  assert.equal(m.winner, 'a');
  const n = newBoard('four', 'e', 'a', 'b', 0, true);
  for (let i = 0; i < 6; i++) assert(next(n, '1'));
  assert(!next(n, '1'));
});
test('Tic Tac Toe only scores a row and detects a full-board draw', () => {
  const m = newBoard('grid', 't', 'a', 'b', 0, true);
  for (const v of [0, 1, 2, 4, 3, 5, 7, 6, 8]) assert(next(m, String(v)));
  assert.equal(m.winner, undefined);
  assert.equal(m.status, 'finished');
});
test('Reversi marks legal squares, flips discs and disallows a move into a filled spot', () => {
  const m = newBoard('flip', 'r', 'a', 'b', 0, true);
  assert.deepEqual(destinations(m), [19, 26, 37, 44]);
  assert(next(m, '19'));
  assert.equal(m.cells[27], 1);
  assert(!next(m, '19'));
  assert(!next(m, '0'));
});
test('Dots & Boxes grants another turn and counts nine squares', () => {
  const m = newBoard('boxes', 'd', 'a', 'b', 0, true);
  for (const k of [0, 3, 12, 13]) assert(next(m, String(k)));
  assert.equal(m.turn, 1);
  assert.equal(m.cells[24], 2);
  while (destinations(m).length) assert(next(m, String(destinations(m)[0])));
  assert.equal(m.status, 'finished');
  assert.equal(m.cells.slice(24).filter(Boolean).length, 9);
});
