import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { apply } from '../src/lib/room';
import { blankRoom, preview } from '../src/lib/model';
import { customStamp, isSticker, tokenFor } from '../src/lib/stickers';

test('setting and clearing reactions is retry-safe and independent for each person', () => {
  const room = blankRoom(),
    id = randomUUID();
  room.letters.push({ id, text: 'Hello', by: 'one', at: 1 });
  const put = (by: string, text: string) => apply(room, { op: 'react', id, text, mode: 'set' }, by, 'two', 2);
  put('one', '👋🏼');
  put('two', '❤️');
  put('one', '👋🏼');
  assert.deepEqual(room.letters[0].reactions, { one: '👋🏼', two: '❤️' });
  put('one', '😋');
  put('two', '');
  put('two', '');
  assert.deepEqual(room.letters[0].reactions, { one: '😋' });
});
test('only known packs and opaque asset handles resolve, with a plain preview for notifications', () => {
  const v = tokenFor({ id: randomUUID(), mime: 'video/webm' });
  assert(v.startsWith('v:') && customStamp.test(v));
  assert(isSticker('p:kiss'));
  for (const key of ['__proto__', 'p:fake', 'constructor', 'v:../', 's:https://example.org'])
    assert.equal(isSticker(key), false);
  assert.equal(preview({ kind: 'sticker', by: 'a', text: v, id: randomUUID(), at: 1, sticker: v }), 'Sticker');
});
