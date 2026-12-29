import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankRoom, type Draft, preview, trigger } from '../src/lib/model';
import { apply, winner, type Action } from '../src/lib/room';

function fixture() {
  const room = blankRoom();
  let now = 10;
  function act(cmd: Action, who = 'alex') {
    apply(room, cmd, who, who === 'alex' ? 'sam' : 'alex', now++, true);
  }
  function send(m: Draft, who = 'alex') {
    const id = String(now);
    act({ op: 'send', message: { ...m, id, at: 0, by: who } }, who);
    return id;
  }
  return { room, act, send };
}

test('couple activities require an accepted request in network chats', () => {
  const { room, act, send } = fixture();
  act({ op: 'couple', on: true });
  act({ op: 'miss' });
  assert.equal(room.bond.active, false);
  assert.equal(room.bond.miss, 0);
  send({ text: 'Couple Mode Request', kind: 'request' });
  act({ op: 'couple', on: true });
  assert.equal(room.bond.active, false);
  act({ op: 'couple', on: true }, 'sam');
  assert.equal(room.bond.active, true);
  assert.equal(room.letters.length, 0);
  act({ op: 'goal', goal: { id: 'a', text: 'Sunrise', done: false } });
  const xp = room.bond.xp;
  act({ op: 'goal', goal: { id: 'a', text: 'Sunrise', done: true } }, 'sam');
  act({ op: 'goal', goal: { id: 'a', text: 'Sunrise', done: true } });
  assert.equal(room.bond.xp, xp + 20);
  act({ op: 'couple', on: false });
  act({ op: 'couple', on: true });
  assert.equal(room.bond.active, false);
});
test('clearing for both removes shared history without removing a newer message', () => {
  const { room, act, send } = fixture();
  send({ text: 'Earlier' });
  act({ op: 'clear' });
  send({ text: 'Later' }, 'sam');
  act({ op: 'clear' }, 'sam');
  assert.deepEqual(
    room.letters.map((m) => m.text),
    ['Later'],
  );
});
test('only the author can edit and retract a message', () => {
  const { room, act, send } = fixture();
  const id = send({ text: 'Hello' });
  act({ op: 'edit', id, text: 'Wrong author' }, 'sam');
  act({ op: 'undo', id }, 'sam');
  assert.equal(room.letters[0].text, 'Hello');
  act({ op: 'edit', id, text: 'Hi' });
  assert.equal(room.letters[0].text, 'Hi');
  act({ op: 'undo', id });
  assert.equal(room.letters.length, 0);
});
test('vanishing messages survive until read, then disappear on exit', () => {
  const { room, act, send } = fixture();
  send({ text: 'Permanent' });
  act({ op: 'vanish', on: true });
  send({ text: 'Ephemeral' });
  act({ op: 'leave' });
  assert.equal(room.letters.length, 2);
  act({ op: 'read' }, 'sam');
  act({ op: 'leave' }, 'sam');
  assert.deepEqual(
    room.letters.map((m) => m.text),
    ['Permanent'],
  );
});
test('one-time photo and invisible ink previews never expose the content', () => {
  const { room, act, send } = fixture();
  const id = send({ kind: 'once', url: '/photo', text: 'Photo' });
  act({ op: 'open', id });
  assert.ok(!room.letters[0].opened);
  act({ op: 'open', id }, 'sam');
  assert.equal(room.letters[0].url, undefined);
  assert.equal(preview(room.letters[0]), 'Opened');
  send({ text: 'Secret', fx: 'Invisible Ink' });
  assert.equal(preview(room.letters[1]), 'Invisible Ink');
});
test('direct conversations reject new polls', () => {
  const { room, send } = fixture();
  send({ kind: 'poll', text: 'When?', options: ['Today', 'Tomorrow'] });
  assert.equal(room.letters.length, 0);
});
test('turn order and three-in-a-row are shared', () => {
  const { room, act, send } = fixture();
  send({ text: 'Connect', kind: 'request' });
  act({ op: 'couple', on: true }, 'sam');
  act({ op: 'move', index: 0 });
  act({ op: 'move', index: 8 });
  assert.equal(room.bond.board?.[8], '');
  act({ op: 'move', index: 1 }, 'sam');
  act({ op: 'move', index: 4 });
  act({ op: 'move', index: 6 }, 'sam');
  act({ op: 'move', index: 8 });
  assert.equal(winner(room.bond.board!), 'alex');
});
test('keyword matching respects message content', () => {
  assert.equal(trigger('Happy birthday!'), 'Balloons');
  assert.equal(trigger('CONGRATS 🎉'), 'Confetti');
  assert.equal(trigger('I love you'), 'Love');
  assert.equal(trigger('Hello'), undefined);
});

test('sticker placements survive retries and other people can edit only their own spot', () => {
  const { room, act, send } = fixture();
  const id = send({ text: 'Hi' });
  const sticker = { value: 'p:night', x: 40, y: 80 };
  act({ op: 'react', id, text: '❤️' });
  act({ op: 'place', id, placement: sticker });
  act({ op: 'place', id, placement: sticker });
  act({ op: 'place', id, placement: { value: '🌸', x: 0, y: 100 } }, 'sam');
  const message = room.letters[0];
  assert.equal(Object.keys(message.placements!).length, 2);
  act({ op: 'place', id, placement: null }, 'sam');
  assert.deepEqual(message.placements, { alex: sticker });
  assert.deepEqual(message.reactions, { alex: '❤️' });
  assert.equal(message.text, 'Hi');
});

test('independent sticker drops survive updates and another actor cannot remove them', () => {
  const { room, act, send } = fixture();
  const id = send({ text: 'Sticker canvas' });
  const one = { value: '❤️', x: 20, y: 30, scope: 'chat' as const, size: 52 };
  const two = { value: '😀', x: 65, y: 70, scope: 'chat' as const, size: 80 };
  act({ op: 'place', id, stickerId: 'one', placement: one });
  act({ op: 'place', id, stickerId: 'two', placement: two });
  act({ op: 'place', id, stickerId: 'one', placement: null }, 'sam');
  assert.deepEqual(room.letters[0].placements, { 'alex:one': one, 'alex:two': two });
  act({ op: 'place', id, stickerId: 'one', placement: { ...one, x: 45 } });
  act({ op: 'place', id, stickerId: 'two', placement: null });
  assert.deepEqual(room.letters[0].placements, { 'alex:one': { ...one, x: 45 } });
});

test('unsend expires on both local and network copies', () => {
  for (const network of [true,false]) {
    const {room,send}=fixture();
    const id=send({text:'keep'});
    apply(room,{op:'undo',id},'alex','sam',14*86400000,network);
    assert.equal(room.letters[0]?.text,'keep');
    const fresh=send({text:'remove'});
    apply(room,{op:'undo',id:fresh},'alex','sam',100,network);
    assert.deepEqual(room.letters.map(m=>m.id),[id]);
  }
});
