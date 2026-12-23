import test from 'node:test';
import assert from 'node:assert/strict';
import { liftShadows, shadowCurve } from '../src/ui/light-meter';

test('screen light raises dark exposures without clipping or changing bright frames', () => {
  const low = shadowCurve(19)!;
  assert.equal(low[0], 0);
  assert.equal(low[255], 255);
  assert(low[20] >= 55 && low[20] > shadowCurve(75)![20]);
  assert(low[230] < 255);
  assert(low.every((v, i) => !i || low[i - 1] <= v));
  assert.equal(shadowCurve(145), undefined);
});

test('metering is independent of bright edges and keeps alpha intact', () => {
  const data = new Uint8ClampedArray(12 * 12 * 4).fill(255);
  for (let y = 2; y < 10; y++) {
    for (let x = 2; x < 10; x++) data.set([18, 18, 18, 201], (y * 12 + x) * 4);
  }
  let writes = 0;
  const ctx = {
    canvas: { width: 12, height: 12 },
    getImageData: () => ({ data }),
    putImageData: () => writes++,
  } as unknown as CanvasRenderingContext2D;
  liftShadows(ctx);
  assert.equal(writes, 1);
  assert.equal(data[0], 255);
  const center = (6 * 12 + 6) * 4;
  assert(data[center] > 50);
  assert.equal(data[center + 3], 201);
  data.fill(178);
  liftShadows(ctx);
  assert.equal(writes, 1);
});
