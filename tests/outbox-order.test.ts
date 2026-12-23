import test from 'node:test';
import assert from 'node:assert/strict';
import { preserveSendOrder } from '../src/ui/outbox';
import type { Letter } from '../src/lib/model';

test('an acknowledgement and subsequent refresh keep failed and pending sends in place', () => {
  const message = (id: string, by = 'me'): Letter => ({ by, id, text: id, at: 1 });
  const a = message('sent');
  const b = { ...message('retry'), failed: true };
  const c = message('also sent');
  const d = { ...message('queued'), sending: true };
  const incoming = message('hello', 'them');
  const deleted = message('deleted');
  const confirmed = [a, incoming, c];
  const previous = [a, deleted, b, { ...c, sending: true }, d];
  const result = preserveSendOrder(confirmed, previous, 'me');
  assert.deepEqual(result, [a, incoming, b, c, d]);
  assert.deepEqual(preserveSendOrder(confirmed, result, 'me'), result);
  const retried = [a, incoming, c, message('retry'), message('queued')];
  assert.deepEqual(preserveSendOrder(retried, result, 'me'), retried);
});
