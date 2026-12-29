/* The brain's growth: only a right answer from memory adds to it, once a night, quick at first and slower later, and never a tangle. */
import test from 'node:test'; import assert from 'node:assert/strict';
import * as grow from '../src/brain/grow.js';
const TOP = [['Enzymes', 0, 0, 'nnnnnnnnnnnnnnnn'], ['Other', 0, 0, 'nnnn']], start = () => grow.init(TOP, () => ({ n: 0, day: 0 }), true);
const nights = (n, exam = () => true) => { start(); for (let d = 0; d < n; d++) grow.right(0, 0, d, exam(d)); return grow.stage(0, 0) };
test('a new student starts with nothing grown', () => { start(); assert.deepEqual(grow.count(0, 0), { ideas: 0, deep: 0, links: 0 }); assert.equal(grow.stage(0, 0), 0) });
test('the first two stages come quickly, then each takes longer', () => { assert.deepEqual([1, 2, 4, 7, 11].map(n => Math.floor(nights(n))), [1, 2, 3, 4, 5]); assert.deepEqual([3, 6, 10].map(n => Math.floor(nights(n))), [2, 3, 4]); assert.equal(nights(60), 5) });
test('getting one idea right again the same night adds nothing', () => { start(); assert.equal(grow.right(0, 0, 3), true); for (let k = 0; k < 40; k++) assert.equal(grow.right(0, 0, 3), false); assert.equal(grow.stage(0, 0), 1) });
test('every right night grows something, until it is full', () => { let was = 0; for (let n = 1; n <= 11; n++) { const s = nights(n); assert.ok(s > was, `night ${n}: ${s} after ${was}`); was = s } });
test('the last two stages wait for an exam-style question', () => { assert.ok(nights(30, () => false) < 4); assert.ok(nights(30, d => d == 29) >= 4) });
test('nothing is ever taken away, whatever order the nights come in', () => { start(); let was = 0; for (let d = 0; d < 200; d += 1 + (d * 7) % 5) { grow.right(0, 0, d, d % 3 == 0); const s = grow.stage(0, 0); assert.ok(s >= was); was = s } });
test('a full topic still draws at most five links, and none cross', () => {
  start(); for (let a = 0; a < 16; a++) for (let b = a + 1; b < 16; b++) grow.link(0, a, b, 1);
  const l = grow.links(0); assert.ok(l.length > 0 && l.length <= grow.LINKS); for (const x of l) for (const o of l) assert.ok(!(o.a < x.a && x.a < o.b && o.b < x.b)); assert.equal(grow.count(1, 1).links, 120) });
test('looking back shows only what had happened by then', () => { start(); grow.right(0, 0, 2); grow.right(0, 1, 9); assert.deepEqual([0, 2, 9].map(d => grow.count(d, 20).ideas), [0, 1, 2]); assert.equal(grow.count(20, 9).ideas, 2) });
test('what grew tonight matches the growth, and says nothing when nothing grew', () => { start(); grow.right(0, 0, 0); let was = grow.snap(0); assert.equal(grow.gained(0, was).any, false); grow.right(0, 0, 1); grow.right(0, 1, 1); grow.link(0, 0, 1, 1); assert.deepEqual(grow.gained(0, was).lines, ['One new branch', 'One branch got thicker', 'One new link']) });
