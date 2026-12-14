import test from 'node:test';
import assert from 'node:assert/strict';
import { blankRoom, dayMs } from '../src/lib/model';
import { apply, type Action } from '../src/lib/room';
import { activeTouch, sharedTime } from '../src/lib/connection';
import { petStage } from '../src/lib/pet-care';
import { seedDesk } from '../src/lib/seed';
import { alerts } from '../src/lib/alerts';
const day = 20328,
  now = dayMs * day;
function couple() {
  const room = blankRoom();
  room.bond.active = true;
  let at = now;
  const act = (cmd: Action, who = 'm') => apply(room, cmd, who, who === 'm' ? 'p' : 'm', at++, true);
  return { room, act, advance: (n: number) => (at += n) };
}
test('couple invitation is time-limited, needs consent, and stops on leave', () => {
  const { room, act } = couple();
  const session = 'join';
  act({ op: 'closer', session, intent: 'invite' });
  act({ op: 'closer', session, intent: 'accept' });
  assert.equal(room.bond.touch?.status, 'waiting');
  act({ op: 'closer', session, intent: 'accept' }, 'p');
  assert.equal(room.bond.touch?.status, 'together');
  act({ op: 'closer', session, intent: 'beat', icon: '❤️' });
  assert.equal(room.bond.touch?.beats.m, 1);
  assert(!activeTouch(room.bond, now + sharedTime + 15));
  act({ op: 'closer', session, intent: 'leave' }, 'p');
  assert.equal(activeTouch(room.bond, now + 40), undefined);
  assert.deepEqual(room.bond.touch?.beats, {});
});
test('unmatched users cannot send shared affection or claim pet rewards', () => {
  const r = blankRoom();
  apply(r, { op: 'closer', session: 'x', intent: 'invite' }, 'a', 'b', now, true);
  apply(r, { op: 'gift', day }, 'a', 'b', now, true);
  assert.equal(r.letters.length, 0);
  assert.equal(r.bond.pet, undefined);
});
test('daily reward is once per member following care and survives a skipped day', () => {
  const { room, act, advance } = couple();
  act({ op: 'adopt', name: 'Pip', species: 'puppy' });
  const p = room.bond.pet!;
  act({ op: 'gift', day });
  assert.equal(p.coins, 10);
  act({ op: 'care', care: 'Feed' });
  const initial = p.coins;
  act({ op: 'gift', day });
  act({ op: 'gift', day });
  act({ op: 'gift', day }, 'p');
  assert.equal(p.coins, initial + 4);
  advance(3 * dayMs);
  act({ op: 'care', care: 'Rest' });
  const before = p.coins;
  act({ op: 'gift', day: day + 3 });
  assert.equal(p.coins, before + 5);
  assert.equal(p.rewards?.m.count, 2);
  assert.equal(petStage(p.growth), 1);
});
test('star rewards pay only improvements and cannot outgrow the daily limit', () => {
  const { room, act } = couple();
  act({ op: 'adopt', name: 'Pip', species: 'puppy' });
  const p = room.bond.pet!;
  for (const stars of [3, 2, 6, 9, 12, 11, 12, 13]) act({ op: 'hunt', day, stars });
  assert.equal(p.growth, 12);
  act({ op: 'hunt', day, stars: 12 }, 'p');
  assert.equal(p.growth, 24);
  assert.equal(petStage(112), 2);
  assert.equal(petStage(240), 3);
});
test('Same Wave prevents vote replacement and rewards a single result per day', () => {
  const { room, act } = couple();
  const pick = (n: number, who: string) => act({ op: 'affinity', day, pick: n, attempt: 0 }, who);
  pick(2, 'm');
  pick(4, 'm');
  pick(2, 'p');
  assert.equal(room.bond.affinity?.matched, true);
  const xp = room.bond.xp;
  pick(-1, 'm');
  pick(3, 'p');
  assert.equal(room.bond.xp, xp);
});
test('alerts respect per-chat mute, category preferences and vanish mode', () => {
  const d = seedDesk(),
    visible = new Set(['noah', 'maya']);
  for (const id of visible) {
    d.prefs[id] = {};
    d.rooms[id] = blankRoom();
    d.rooms[id].letters.push({ by: id, text: 'Alert', at: now, id });
  }
  const list = () => alerts(d, d.rooms, 'me', true, visible);
  assert(list().some((l) => l.peer === 'maya'));
  d.prefs.maya.muted = true;
  assert(!list().some((l) => l.peer === 'maya'));
  d.rooms.noah.letters.forEach((m) => (m.ephemeral = true));
  d.notices = { Calls: false };
  assert.equal(list().length, 0);
});
