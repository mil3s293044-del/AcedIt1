import test from 'node:test'; import assert from 'node:assert/strict';
import { createHistory, BATCH } from '../src/app/history.js';
const box = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) } };
/* a pretend account that behaves like add_history: repeats are answered, never saved twice */
const account = () => { const rows = []; return { rows, down: false, refuse: null, async pull(after) { if (this.down) throw Error('fetch'); return rows.filter(r => r.seq > after) }, async push(items) { if (this.down) throw Error('fetch'); return items.map(i => { if (i.kind == this.refuse) return { item: i.id, saved: false }; if (!rows.some(r => r.id == i.id)) rows.push({ ...i, seq: rows.length + 1 }); return { item: i.id, saved: true } }) } } };
let n = 0; const make = (remote, b = box(), who = 'a') => createHistory({ who, remote, box: b, newId: () => 'id' + ++n });

test('work done with no connection is kept, and sent once when it is back', async () => {
  const acc = account(), b = box(); acc.down = true; let h = make(acc, b); h.add('lit', { x: 1 }, '2027-02-01'); await h.sync(); assert.equal(h.waiting, 1); assert.equal(h.state, 'waiting');
  h = make(acc, b); assert.equal(h.replay('2027-02-01').rows.length, 1, 'still there after closing the page');
  acc.down = false; await h.sync(); await h.sync(); assert.equal(h.waiting, 0); assert.equal(acc.rows.length, 1);
});
test('a second device gets the same history, on the right nights', async () => {
  const acc = account(), one = make(acc); one.add('session', { a: 1 }, '2027-02-01'); one.add('lit', { b: 1 }, '2027-02-04'); await one.sync();
  const two = make(acc); assert.equal(await two.pull(), true); assert.equal(await two.pull(), false);
  const r = two.replay('2027-02-06'); assert.equal(r.start, '2027-02-01'); assert.equal(r.today, 5); assert.deepEqual(r.rows.map(x => [x.kind, x.night]), [['session', 0], ['lit', 3]]);
});
test('more than one batch all arrives', async () => { const acc = account(), h = make(acc); acc.down = true; for (let i = 0; i < BATCH + 7; i++) h.add('lit', { i }, '2027-02-01'); await h.sync(); acc.down = false; await h.sync(); assert.equal(acc.rows.length, BATCH + 7); assert.equal(h.waiting, 0) });
test('something the account refuses is dropped from the queue, and owned up to', async () => { const acc = account(), h = make(acc); acc.refuse = 'bad'; h.add('bad', {}, '2027-02-01'); h.add('lit', {}, '2027-02-01'); await h.sync(); await h.sync(); assert.equal(h.waiting, 0); assert.equal(h.lost, 1); assert.equal(acc.rows.length, 1) });
test('students sharing a computer never see each other, and signing out keeps only unsaved work', async () => {
  const acc = account(), b = box(), a = make(acc, b, 'a'); a.add('lit', {}, '2027-02-01'); await a.sync(); assert.equal(make(account(), b, 'b').replay('2027-02-01').rows.length, 0);
  a.forget(); assert.equal(make(account(), b, 'a').replay('2027-02-01').rows.length, 0);
  acc.down = true; const again = make(acc, b, 'a'); again.add('lit', {}, '2027-02-02'); await again.sync(); again.forget(); assert.equal(make(acc, b, 'a').waiting, 1);
});
test('a full or blocked browser store still saves to the account', async () => { const acc = account(), h = make(acc, { getItem: () => null, setItem() { throw Error('full') }, removeItem() {} }); h.add('lit', {}, '2027-02-01'); await h.sync(); await h.sync(); assert.equal(acc.rows.length, 1); assert.equal(h.waiting, 0) });
