import test from 'node:test';
import assert from 'node:assert/strict';
import { seedDesk } from '../src/lib/seed';
import { pushDetails, shortText } from '../src/lib/notification';
import type { Letter } from '../src/lib/model';

const note: Letter = { id: 'one', by: 'alex', at: 1, text: 'Meet me at 5' };

test('private unless chosen, then sender-only or full, including groups', () => {
  const desk = seedDesk();
  const details = () => pushDetails(desk, 'message', 'Alex', note, 'Friends');
  assert.equal(details().title, undefined);
  assert.equal(details().body, undefined);
  desk.pushPreview = 'sender';
  assert.equal(details().title, 'Alex');
  assert.equal(details().body, undefined);
  desk.pushPreview = 'full';
  assert.equal(details().title, 'Alex · Friends');
  assert.equal(details().body, note.text);
  assert.equal(shortText('🌕'.repeat(240)).length, 351);
  assert.equal(shortText('Yes\n\u202ehello'), 'Yes hello');
});

test('previews hide sensitive content and attachment locations', () => {
  const desk = seedDesk();
  desk.pushPreview = 'full';
  for (const extra of [
    { ephemeral: true },
    { fx: 'Invisible Ink' },
    { kind: 'once', onceType: 'text' },
    { kind: 'once', onceType: 'instantPhoto' },
    { kind: 'photo' },
    { kind: 'audio' },
    { kind: 'video' },
    { kind: 'sticker' },
  ] as const) {
    const details = pushDetails(desk, 'message', 'Alex', { ...note, ...extra, url: 'secret.jpg' });
    assert.ok(details.body);
    assert.doesNotMatch(JSON.stringify(details), /Meet me|secret.jpg/);
  }
});
test('call and message audio are independent and silent pushes cannot vibrate', () => {
  const desk = seedDesk();
  desk.sounds = false;
  assert.equal(pushDetails(desk, 'message', 'Alex').silent, true);
  assert.equal(pushDetails(desk, 'message', 'Alex').vibration, false);
  assert.equal(pushDetails(desk, 'ring', 'Alex').silent, false);
  desk.ringtone = false;
  assert.equal(pushDetails(desk, 'ring', 'Alex').silent, true);
  desk.sounds = true;
  desk.vibration = false;
  assert.equal(pushDetails(desk, 'message', 'Alex').vibration, false);
});
