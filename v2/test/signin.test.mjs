import test from 'node:test'; import assert from 'node:assert/strict';
import { typo, inbox, inAppBrowser } from '../src/app/email.js'; import { guest, START } from '../src/app/guest.js'; import { createHistory } from '../src/app/history.js';
const box = v => { const m = new Map(v === undefined ? [] : [[START, v]]); return { getItem: k => m.get(k) ?? null, setItem: (k, x) => m.set(k, x), removeItem: k => m.delete(k) } };

test('a slip in the address is caught, and a real one is left alone', () => {
  assert.equal(typo('sam@gmial.com'), 'sam@gmail.com'); assert.equal(typo('sam@gmail.con'), 'sam@gmail.com'); assert.equal(typo('sam@hotmal.com'), 'sam@hotmail.com'); assert.equal(typo('sam@outlok.com'), 'sam@outlook.com');
  for (const fine of ['sam@gmail.com', 'sam@GMAIL.com', 'sam@mail.com', 'sam@gmx.com', 'sam@school.vic.edu.au', 'sam', '', 'sam@']) assert.equal(typo(fine), null, fine);
});
test('the inbox link only shows where we know the inbox', () => { assert.equal(inbox('a@gmail.com').name, 'Gmail'); assert.equal(inbox('a@hotmail.com').name, 'Outlook'); assert.equal(inbox('a@school.edu.au'), null) });
test('Google is hidden inside apps that it refuses', () => {
  assert.ok(inAppBrowser('Mozilla/5.0 (iPhone) AppleWebKit Mobile Instagram 300.0')); assert.ok(inAppBrowser('Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit')); assert.ok(inAppBrowser('Mozilla/5.0 musical_ly_33 BytedanceWebview'));
  assert.ok(!inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1'));
});
test('what onboarding left is used today or tomorrow, then dropped', () => {
  const v = d => JSON.stringify({ age: 16, askedOn: d, history: [{ id: 'a' }] });
  assert.equal(guest('2027-02-02', box(v('2027-02-02'))).age, 16); assert.equal(guest('2027-02-02', box(v('2027-02-01'))).rows.length, 1);
  for (const bad of [v('2027-01-30'), v('nonsense'), '{', 'null', '[]', '3', undefined]) { const b = box(bad), g = guest('2027-02-02', b); assert.equal(g.age, null, bad); assert.deepEqual(g.rows, []); g.clear() }
  const b = box(v('2027-01-30')); guest('2027-02-02', b); assert.equal(b.getItem(START), null, 'an old one is removed');
});
test('guest answers join the account once, even if it happens twice', async () => {
  const sent = [], h = createHistory({ who: 'a', box: box(), remote: { pull: async () => [], push: async i => { sent.push(...i); return i.map(x => ({ item: x.id, saved: true })) } } }), rows = [{ id: 'g1', day: '2027-02-01', kind: 'lit', data: {} }, { id: 'g2' }, null];
  assert.equal(h.adopt(rows), 1); await h.sync(); assert.equal(h.adopt(rows), 0); await h.sync(); assert.deepEqual(sent.map(x => x.id), ['g1']); assert.equal(h.waiting, 0);
});
