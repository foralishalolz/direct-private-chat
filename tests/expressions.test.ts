import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import rgi from '@unicode/unicode-17.0.0/Sequence_Property/RGI_Emoji/index.mjs';
import {
  animatedGlyphs,
  couples,
  expressions,
  expressionMap,
  funFaces,
  glossFaces,
  glossIndex,
  motionFor,
} from '../src/lib/expressions';
test('BitChat expressions are short, unique single graphemes and do not override standard emoji', async () => {
  process.env.DATABASE_URL = 'postgresql://localhost:1/unused';
  const { actionSchema } = await import('../src/server/validation');
  const unicode = new Set(rgi);
  for (const glyph of animatedGlyphs) assert(unicode.has(glyph), glyph);
  for (const glyph of unicode)
    assert(actionSchema.safeParse({ op: 'react', mode: 'set', id: randomUUID(), text: glyph }).success, glyph);
  const segmenter = new Intl.Segmenter();
  assert.equal(couples.length, 32);
  assert.equal(funFaces.length, 225);
  assert.equal(new Set(funFaces.map((f) => f.eyes + ':' + f.mouth)).size, 225);
  assert.equal(new Set(expressions.map((f) => f.name)).size, 273);
  assert.equal(expressionMap.size, 273);
  for (const { glyph } of expressions) {
    assert.equal(unicode.has(glyph), false, glyph);
    assert.equal(Array.from(segmenter.segment(glyph)).length, 1, glyph);
    assert(glyph.length <= 16);
    assert(motionFor(glyph) && motionFor(glyph) !== 'float', glyph);
    assert(actionSchema.safeParse({ op: 'react', id: randomUUID(), text: glyph }).success, glyph);
  }
  assert(!actionSchema.safeParse({ op: 'react', id: randomUUID(), text: 'bad\u200djoin' }).success);
});
test('glossy sheets cover 72 different standard emoji and motion groups handle modifiers', () => {
  assert.equal(glossIndex.size, 72);
  assert.equal(glossFaces.length, glossIndex.size);
  assert(animatedGlyphs.length >= 385);
  assert.equal(motionFor('👋🏽'), 'wave');
  assert.equal(motionFor('💋'), 'kiss');
  assert.equal(motionFor('😜'), 'cheek');
});
