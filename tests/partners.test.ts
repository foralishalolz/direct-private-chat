import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankRoom, dayMs, type Stroke } from '../src/lib/model';
import { apply, type Action } from '../src/lib/room';
import { deal, quests, wearables } from '../src/lib/play';
import { accountStatus } from '../src/lib/ops';
import { temporaryDashboard } from './admin-fixture';

function pair(matched = true) {
  let t = dayMs * 20063;
  const r = blankRoom();
  const act = (cmd: Action, by = 'a') => apply(r, cmd, by, by === 'a' ? 'b' : 'a', t++, true);
  const request = (by = 'a') =>
    act(
      { op: 'send', message: { by, at: t, id: 'invite' + t, kind: 'request', text: 'Couple Mode Request' } },
      by,
    );
  if (matched) {
    request();
    act({ op: 'couple', on: true }, 'b');
  }
  return {
    r,
    act,
    request,
    tick: (delta: number) => {
      t += delta;
    },
  };
}
const brush: Stroke = {
  tool: 'Rainbow',
  id: 'abc',
  color: '#00ff00',
  size: 4,
  points: [
    [0.2, 0.6],
    [0.4, 0.45],
  ],
};

test('a duplicate, withdrawn or declined invitation cannot grant access', () => {
  const { r, act, request } = pair(false);
  request();
  request();
  assert.equal(r.letters.length, 1);
  act({ op: 'couple', on: true });
  assert.equal(r.bond.active, false);
  act({ op: 'decline', id: r.letters[0].id }, 'b');
  act({ op: 'couple', on: true }, 'b');
  assert.equal(r.bond.active, false);
  request();
  act({ op: 'undo', id: r.letters[1].id });
  act({ op: 'couple', on: true }, 'b');
  assert.equal(r.bond.active, false);
});

test('either person can end the match and stale pet actions cannot recreate it', () => {
  const { r, act } = pair();
  act({ op: 'adopt', species: 'kitten', name: 'Sunny' });
  act({ op: 'goal', goal: { id: 'goal', text: 'Pancakes', done: false } });
  act({ op: 'send', message: { id: 'p', by: 'a', at: 0, kind: 'pulse', text: 'I miss you' } });
  act({ op: 'send', message: { id: 'm', by: 'a', at: 0, text: 'Hello' } });
  act({ op: 'couple', on: false }, 'b');
  act({ op: 'care', care: 'Feed' });
  act({ op: 'adopt', species: 'puppy', name: 'Rex' });
  assert.deepEqual(r.bond, blankRoom().bond);
  assert.deepEqual(
    r.letters.map((m) => m.id),
    ['m'],
  );
});

test('authors own their strokes, shared clear removes both, and no chat image is created', () => {
  const { r, act } = pair(false);
  act({ op: 'stroke', stroke: { ...brush, by: 'b' } });
  assert.equal(r.drawing[0].by, 'a');
  act({ op: 'stroke', stroke: { ...brush, points: [[0, 0]] } }, 'b');
  act({ op: 'removeStroke', id: 'abc' }, 'b');
  assert.deepEqual(r.drawing[0].points, brush.points);
  act({ op: 'stroke', stroke: { ...brush, id: 'two', tool: 'Glitter' } }, 'b');
  assert.equal(r.drawing.length, 2);
  assert.equal(r.letters.length, 0);
  act({ op: 'clearInk' });
  assert.equal(r.drawing.length, 0);
});

test('care bonuses only apply on the first visit of each kind per person each day', () => {
  const { r, act, tick } = pair();
  act({ op: 'adopt', species: 'bunny', name: 'Mochi' });
  act({ op: 'adopt', species: 'puppy', name: 'Bear' }, 'b');
  assert.equal(r.bond.pet?.name, 'Mochi');
  act({ op: 'care', care: 'Feed' });
  const before = r.bond.pet!.coins;
  tick(5000);
  act({ op: 'care', care: 'Feed' });
  assert.equal(r.bond.pet!.coins, before);
  act({ op: 'care', care: 'Feed' }, 'b');
  assert.equal(r.bond.pet!.growth, 24);
  assert.equal(r.bond.daily?.awarded.length, 1);
  tick(dayMs * 10);
  act({ op: 'care', care: 'Play' });
  assert.equal(r.bond.pet!.growth, 32);
  assert.equal(r.bond.daily?.awarded.length, 0);
});

test('the wardrobe debits a shared balance exactly once and prevents overspending', () => {
  const { r, act } = pair();
  act({ op: 'adopt', species: 'puppy', name: 'Bean' });
  const pet = r.bond.pet!;
  act({ op: 'outfit', index: 5 });
  assert.equal(pet.hat, 0);
  const start = pet.coins;
  act({ op: 'outfit', index: 1 });
  act({ op: 'outfit', index: 0 }, 'b');
  act({ op: 'outfit', index: 1 }, 'b');
  assert.equal(pet.coins, start - wearables[1].cost);
  assert.equal(pet.hat, 1);
});

test('cooperative memory board deals eight pairs and ignores stale flips', () => {
  const { r, act } = pair(),
    seed = 817;
  act({ op: 'pairs', index: -1, seed });
  act({ op: 'pairs', index: 2, seed: 302 });
  assert.equal(r.bond.pairs!.flipped.length, 0);
  const tiles = deal(seed);
  assert.equal(new Set(tiles).size, 8);
  for (const v of new Set(tiles)) {
    act({ op: 'pairs', index: tiles.indexOf(v), seed });
    act({ op: 'pairs', index: tiles.lastIndexOf(v), seed }, 'b');
  }
  assert.equal(r.bond.pairs!.moves, 8);
  assert.equal(r.bond.pairs!.found.length, 16);
});

test('quiz locks a choice and requires both people before advancing', () => {
  const { r, act } = pair();
  act({ op: 'quiz', round: 0, vote: 0 });
  act({ op: 'quiz', round: 0, vote: 1 });
  act({ op: 'quiz', round: 0, vote: -1 });
  assert.equal(r.bond.quiz!.round, 0);
  act({ op: 'quiz', round: 0, vote: 0 }, 'b');
  assert.equal(r.bond.quiz!.matches, 1);
  act({ op: 'quiz', round: 0, vote: -1 }, 'b');
  assert.equal(r.bond.quiz!.round, 1);
  assert.deepEqual(r.bond.quiz!.votes, {});
});

test('a shared kindness task is optional, cannot be claimed twice or backdated', () => {
  const { r, act } = pair();
  const day = 20063;
  assert.equal(new Set(quests(day).map((q) => q.id)).size, 4);
  const xp = r.bond.xp;
  act({ op: 'ritual', day: day - 1 });
  assert.equal(r.bond.xp, xp);
  act({ op: 'ritual', day });
  act({ op: 'ritual', day });
  assert.equal(r.bond.xp, xp + 5);
  act({ op: 'ritual', day }, 'b');
  assert.equal(r.bond.xp, xp + 20);
});

test('moderation distinguishes permanent bans from time-limited restrictions', () => {
  const now = dayMs * 20000,
    { users } = temporaryDashboard(now);
  assert.equal(accountStatus(users[2], now), 'Suspended');
  assert.equal(accountStatus(users[3], now), 'Restricted');
  assert.equal(accountStatus(users[2], now + 2 * dayMs), 'Active');
  assert.equal(accountStatus(users[3], now + 2 * dayMs), 'Active');
  assert.equal(accountStatus(users[5], now + 500 * dayMs), 'Banned');
});
