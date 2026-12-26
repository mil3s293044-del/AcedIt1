/* node --test. The rules a student would notice if they broke. */
import { buildTree } from '../src/scene/tree.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/core/model.js';
import { addDays, daysBetween, monthWeeks, say } from '../src/core/days.js';
import { ideaLight, topicLight } from '../src/core/memory.js';
import { answer, begin, screenOf, visitsFrom } from '../src/core/session.js';
import { nextStep, otherPicks, pick } from '../src/core/next.js';
import { pathTo, scopeFrom, settle, up } from '../src/core/paths.js';
import { createStore } from '../src/store/store.js';
import { sample } from '../src/store/sample.js';
import { aims, boxFor, place } from '../src/scene/layout.js';
import { between, msFor, openness, viewFrom } from '../src/scene/camera.js';

const T = '2026-12-26';
const make = (sacIn = 9, ideas = 2, names = 'Enzymes') => {
  let s = M.blank(), r = M.addSubject(s, 'Biology'); s = r.state; const subjectId = r.id;
  r = M.addSac(s, subjectId, 'SAC 1', sacIn == null ? null : addDays(T, sacIn)); s = r.state; const sacId = r.id;
  r = M.addTopics(s, subjectId, sacId, names); s = r.state; const topicId = r.ids[0], topicIds = r.ids;
  if (ideas) s = M.addIdeas(s, topicId, Array.from({ length: ideas }, (_, i) => `Idea ${i + 1}`).join('\n')).state;
  return { s, subjectId, sacId, topicId, topicIds };
};
const visit = (s, topicId, ago, marks, extra = {}) => ({ ...s, visits: [...s.visits, { id: `${topicId}${ago}`, topicId, sacId: null, mode: 'topic', day: addDays(T, -ago), mins: 12, results: Object.fromEntries(M.ideasOf(s, topicId).map((i, k) => [i.id, marks[k]])), ...extra }] });

test('days survive daylight saving and month ends', () => {
  assert.equal(daysBetween('2026-10-03', '2026-10-05'), 2); assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(say(T), 'Sat 26 Dec'); const w = monthWeeks(2026, 11); assert.equal(w[0].indexOf('2026-12-01'), 1); assert.ok(w.every(x => x.length === 7));
});
test('a pasted list becomes clean lines, without repeats', () => {
  assert.deepEqual(M.lines('1. Enzymes\n- photosynthesis\n\n(2) enzymes\n3D shapes\n•  Cells '), ['Enzymes', 'photosynthesis', '3D shapes', 'Cells']);
});
test('the same subject cannot be added twice', () => { const a = M.addSubject(M.blank(), 'Biology'), b = M.addSubject(a.state, ' biology '); assert.equal(b.state.subjects.length, 1); assert.equal(b.id, a.id); });
test('removing a SAC keeps its topics and what was learned; removing a subject takes everything', () => {
  const { s, subjectId, sacId, topicId } = make(); const v = visit(s, topicId, 1, [1, 1]);
  const a = M.remove(v, 'sac', sacId); assert.equal(a.topics[0].sacId, null); assert.equal(a.visits.length, 1);
  const b = M.remove(v, 'subject', subjectId); for (const k of ['subjects', 'sacs', 'topics', 'ideas', 'visits']) assert.equal(b[k].length, 0, k);
});
test('removing something clears a half-finished session that used it', () => {
  const { s, topicId, sacId } = make(); const d = { ...s, draft: begin(s, { topicId }, T) };
  assert.equal(M.remove(d, 'topic', topicId).draft, null); assert.equal(M.remove(d, 'idea', s.ideas[0].id).draft, null); assert.ok(M.remove(d, 'sac', sacId).draft);
});
test('a topic cannot be put on another subject’s SAC', () => {
  const { s, topicId, sacId } = make(); const b = M.addSubject(s, 'Chemistry'), c = M.addSac(b.state, b.id, 'Other');
  assert.equal(M.topicOf(M.edit(c.state, 'topic', topicId, { sacId: c.id }), topicId).sacId, sacId);
});

test('light comes only from recall: green once, gold on a later day, dimmer when due', () => {
  const { s, topicId } = make(); const id = s.ideas[0].id, at = (...d) => ideaLight(id, d.map(([day, r]) => ({ day: addDays(T, day), results: { [id]: r } })), T);
  assert.equal(at().light, 0); assert.equal(at([0, 0]).light, 0); assert.equal(at([0, 2]).tone, 'green'); assert.equal(at([0, 2], [0, 2]).tone, 'green', 'twice in one day is still one day');
  assert.equal(at([-2, 2], [0, 2]).tone, 'gold'); assert.ok(at([-9, 2]).fading); assert.ok(at([-9, 2]).light < at([-1, 2]).light); assert.ok(at([-60, 2]).light > 0);
  assert.equal(at([-2, 2], [0, 0]).light, 0, 'a miss goes dark until it is recalled');
  assert.equal(topicLight(s, topicId, T).light, 0);
});

test('one session: learn, recall, compare, and a miss comes round once', () => {
  let { s, topicId } = make(); let ss = begin(s, { topicId }, T); const seen = [];
  const go = a => { const r = answer(ss, a); assert.notEqual(r.session, ss, 'the answer was taken'); ss = r.session; if (r.idea) s = M.edit(s, 'idea', r.idea.id, { back: r.idea.back }); seen.push(screenOf(ss).do); };
  assert.equal(answer(ss, { text: '  ' }).session, ss, 'nothing typed is not an answer');
  go({ text: 'mine one' }); go({ text: 'mine two' }); assert.deepEqual(s.ideas.map(i => i.back), ['mine one', 'mine two']);
  assert.equal(answer(ss, { had: true }).session, ss, 'recall cannot be skipped');
  go({ text: 'try' }); go({ had: true }); go({ blank: true }); go({ had: true }); // "got it" on a blank is not believed
  go({ text: 'second' }); go({ had: true });
  assert.deepEqual(seen, ['learn', 'recall', 'check', 'recall', 'check', 'recall', 'check', 'done']);
  const v = visitsFrom(s, ss, T); assert.equal(v.length, 1); assert.deepEqual(Object.values(v[0].results), [2, 1]);
});
test('two misses are kept for next time, not asked a third time', () => {
  const { s, topicId } = make(9, 1); let ss = begin({ ...s, ideas: [{ ...s.ideas[0], back: 'x' }] }, { topicId }, T);
  for (const a of [{ blank: true }, { had: false }, { blank: true }, { had: false }]) ss = answer(ss, a).session;
  assert.equal(screenOf(ss).do, 'done'); assert.equal(Object.values(ss.results)[0], 0);
});
test('a half-finished session comes back exactly where it stopped', () => {
  const { s, topicId } = make(); let ss = answer(begin(s, { topicId }, T), { text: 'a' }).session; ss = { ...ss, text: 'half a sen' };
  const back = M.revive(JSON.stringify({ ...s, draft: ss })); assert.deepEqual(back.draft, ss); const n = nextStep(back, T); assert.equal(n.cta, 'Carry on'); assert.equal(n.topicId, topicId);
});
test('a topic with nothing in it opens by asking for ideas', () => { const { s, topicId } = make(9, 0); assert.equal(screenOf(begin(s, { topicId }, T)).do, 'ideas'); });
test('a practice test mixes the topics', () => {
  let { s, sacId, topicIds } = make(3, 0, 'A\nB'); for (const t of topicIds) s = M.addIdeas(s, t, 'one\ntwo\nthree').state;
  const q = begin(s, { sacId, mode: 'mock' }, T).queue.map(x => s.ideas.find(i => i.id === x.ideaId).topicId); assert.deepEqual(q, [topicIds[0], topicIds[1], topicIds[0], topicIds[1]]);
});

test('Start always has something to do, from the very first screen', () => {
  assert.equal(nextStep(M.blank(), T).go.open, 'add-subject');
  let { state: s, id: subjectId } = M.addSubject(M.blank(), 'Biology'); assert.deepEqual(nextStep(s, T).go, { to: { subjectId } });
  assert.equal(nextStep(s, T, { subjectId }).go.open, 'add-sac'); assert.equal(nextStep(s, T, { subjectId }).quiet.go.open, 'add-topic');
  let r = M.addSac(s, subjectId, 'SAC 1'); s = r.state; const sacId = r.id; assert.deepEqual(nextStep(s, T, { subjectId }).go, { to: { subjectId, sacId } }); assert.equal(nextStep(s, T, { subjectId, sacId }).go.open, 'add-topic');
  r = M.addTopics(s, subjectId, sacId, 'Enzymes'); s = r.state; assert.deepEqual(nextStep(s, T).go, { study: { topicId: r.ids[0] } }); assert.deepEqual(nextStep(s, T, { subjectId, sacId, topicId: r.ids[0] }).go, { study: { topicId: r.ids[0] } });
});
test('Start says only what it knows', () => {
  const { s } = make(null); assert.equal(nextStep(s, T).why, 'You haven’t started this one yet.'.replace('’', "'")); assert.doesNotMatch(nextStep(s, T).why, /class/);
});
test('after tonight’s work, Start says so and offers what is next', () => {
  let { s, topicId } = make(9, 1); s = visit(s, topicId, 0, [2], { mins: 25 }); const n = nextStep(s, T); assert.equal(n.kind, 'early'); assert.match(n.why, /done for tonight/i); assert.ok(n.go.study);
});
test('a SAC that has been and gone is never the reason', () => {
  let { s, topicId } = make(-3, 1); assert.equal(pick(s, T), null); assert.ok(nextStep(s, T).go.study, 'but it can still be studied');
  s = visit(s, topicId, 9, [2]); assert.ok(pick(s, T)); assert.doesNotMatch(nextStep(s, T).why, /SAC 1/);
});
test('everything else is one tap away, once each', () => {
  const s = sample(T), o = otherPicks(s, T), all = [pick(s, T).card.topic, ...o.top.map(x => x.topicId), ...o.rest.map(x => x.topicId)]; assert.equal(new Set(all).size, all.length); assert.equal(all.length, s.topics.length);
});
test('2,000 made-up students: Start never breaks and always points at something real', () => {
  let seed = 7; const R = n => { seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 1 | 0; return (seed >>> 0) % n; };
  for (let k = 0; k < 2000; k++) {
    let s = M.blank(); if (R(3)) s = M.setMe(s, { nights: [R(7), R(7)], mins: [15, 25, 40][R(3)] });
    for (let a = R(4); a--;) { const r = M.addSubject(s, `S${a}`); s = r.state; for (let b = R(4); b--;) s = M.addSac(s, r.id, `C${b}`, R(4) ? addDays(T, R(30) - 6) : null).state;
      for (const c of [null, ...s.sacs.filter(x => x.subjectId === r.id).map(x => x.id)]) for (let t = R(4); t--;) { const q = M.addTopics(s, r.id, c, `T${t}`); s = q.state; if (R(3)) { s = M.addIdeas(s, q.ids[0], 'a\nb').state; for (const ago of [20, 9, 4, 1, 0]) if (!R(3)) s = visit(s, q.ids[0], ago, [R(3), R(3)], R(9) || !c ? {} : { mode: R(2) ? 'mock' : 'look', sacId: c }); } } }
    const scopes = [{}, ...s.subjects.map(x => ({ subjectId: x.id })), ...s.sacs.map(x => ({ subjectId: x.subjectId, sacId: x.id })), ...s.topics.map(t => ({ subjectId: t.subjectId, sacId: t.sacId || undefined, topicId: t.id }))];
    for (const sc of scopes) { const n = nextStep(s, T, sc), m = `student ${k} ${JSON.stringify(sc)} ${JSON.stringify(n)}`; assert.ok(n.title && n.why && n.cta, m); assert.doesNotMatch(`${n.title}${n.why}${n.cta}`, /undefined|NaN|null|Don't|Fix it|\bMove\b|Embarrassing|No excuses/, m);
      const st = n.go.study; if (st?.topicId) assert.ok(M.topicOf(s, st.topicId), m); if (st?.sacId) assert.ok(begin(s, st, T).queue.length, m); if (sc.sacId && st?.topicId) assert.equal(M.topicOf(s, st.topicId).sacId, sc.sacId, m); }
  }
});

test('every level has an address, and one step out is always its parent', () => {
  const sc = { subjectId: 'a', sacId: 'b', topicId: 'c' }; assert.equal(pathTo(sc), '/s/a/sac/b/t/c'); assert.deepEqual(scopeFrom(pathTo(sc)), sc); assert.deepEqual(scopeFrom('/s/a/t/c'), { subjectId: 'a', topicId: 'c' }); assert.deepEqual(scopeFrom('/'), {}); assert.equal(scopeFrom('/nope'), null);
  const walk = []; for (let x = sc; x; x = up(x)) walk.push(pathTo(x)); assert.deepEqual(walk, ['/s/a/sac/b/t/c', '/s/a/sac/b', '/s/a', '/']); assert.deepEqual(up({ subjectId: 'a', topicId: 'c' }).sacId, undefined);
});
test('an address to something removed lands on the nearest level left', () => {
  const { s, subjectId, sacId, topicId } = make(); assert.deepEqual(settle(M.remove(s, 'topic', topicId), { subjectId, sacId, topicId }), { subjectId, sacId }); assert.deepEqual(settle(M.remove(s, 'subject', subjectId), { subjectId, sacId, topicId }), {}); assert.deepEqual(settle(s, null), {});
  assert.equal(settle(M.remove(s, 'sac', sacId), { subjectId, sacId, topicId }).topicId, topicId);
});

test('work that cannot be read is never written over', () => {
  let kept = '{"v":99}'; const st = createStore({ read: () => kept, write: s => { kept = JSON.stringify(s); } }); assert.equal(st.snapshot().problem.kind, 'read'); st.set(s => M.setMe(s, { name: 'x' })); assert.equal(kept, '{"v":99}'); st.startOver(); assert.equal(JSON.parse(kept).v, 1);
});
test('a browser that will not save says so and keeps going', () => {
  const st = createStore({ read: () => null, write: () => { throw new Error('full'); } }); st.set(s => M.setMe(s, { name: 'x' })); assert.equal(st.get().me.name, 'x'); assert.equal(st.snapshot().problem.kind, 'write');
});
test('a removal can be undone, once', () => {
  const { s, topicId } = make(); const st = createStore({ read: () => JSON.stringify(s), write() {} }); st.set(x => M.remove(x, 'topic', topicId), { undoLabel: 'gone' }); assert.equal(st.get().topics.length, 0); st.undo(); assert.equal(st.get().topics.length, 1); assert.equal(st.snapshot().undo, null);
});

const tree = (kind, n, kid = 'topic') => ({ key: 'r', kind, kids: Array.from({ length: n }, (_, i) => ({ key: `k${i}`, kind: kid, kids: [] })) });
test('names never overlap and nothing is out of reach, phone or laptop, 1 to 40 things', () => {
  for (const [w, h] of [[366, 540], [336, 380], [1256, 560], [800, 700]]) { const box = boxFor(w, h); for (let n = 1; n <= 40; n++) { const p = place(tree('sac', n), box); assert.equal(p.kids.length, n); p.kids = p.kids.filter(k => !k.tucked); assert.equal(p.kids.length + p.hidden, n); if (p.hidden) assert.ok(p.moreAt);
    p.kids.forEach((a, i) => { assert.ok(Math.abs(a.lx) <= box.hx + .01 && Math.abs(a.ly) <= box.hy + .01); p.kids.slice(0, i).forEach(b => { const dx = Math.abs(a.lx - b.lx) * box.px, dy = Math.abs(a.ly - b.ly) * box.px; assert.ok(dx > 88 || dy > 80, `${w}x${h} n=${n}: ${dx} ${dy}`); }); }); } }
});
test('the camera starts and ends exactly right, and keeps what was tapped inside the screen', () => {
  const a = { c: [0, 0, 0], r: 1 }, b = { c: [.6, .4, .3], r: .25 }; assert.deepEqual(between(a, b, 0), a); assert.deepEqual(between(a, b, 1), b);
  let off = 9; for (let e = 0; e <= 1; e += .05) { const c = between(a, b, e), d = Math.hypot(...c.c.map((v, i) => v - b.c[i])) / c.r; assert.ok(d <= off + 1e-9); off = d; assert.ok(Number.isFinite(c.c[0] + c.c[1] + c.c[2] + c.r)); }
  assert.ok(Number.isFinite(between(b, { ...b, c: [1, 0, 0] }, .5).c[0])); assert.ok(msFor(a, b) < 1000 && msFor(b, a) < 1000 && msFor(a, { c: [0, 0, 0], r: 1 / 64 }) <= 1500);
  assert.equal(openness({ c: b.c, r: .265 }, b.c, .25), 1); assert.equal(openness(a, b.c, .25), 0);
});
test('what the camera is aimed at lands in the middle of the free part of the screen, at the right size', () => {
  const cam = { c: [.3, -.2, .5], r: .2 }, v = viewFrom(cam, { w: 390, h: 844, mid: [195, 360], px: 180 }, .4, -.2), q = v.at(cam.c);
  assert.ok(Math.abs(q.x - 195) < 1e-9 && Math.abs(q.y - 360) < 1e-9); assert.ok(Math.abs(q.k * cam.r - 180) < 1e-6);
});
test('subjects keep their own place in the brain when another one goes, and up to seven never share', () => {
  let s = M.blank(); for (const n of 'abcdefg') s = M.addSubject(s, n).state; assert.equal(new Set(s.subjects.map(x => x.spot)).size, 7);
  const kept = s.subjects.filter(x => x.name !== 'b'), gone = s.subjects.find(x => x.name === 'b'); s = M.remove(s, 'subject', gone.id);
  assert.deepEqual(s.subjects, kept); s = M.addSubject(s, 'h').state; assert.equal(s.subjects.at(-1).spot, gone.spot); assert.ok(Number.isInteger(M.addSubject(M.addSubject(s, 'i').state, 'j').state.subjects.at(-1).spot));
});
test('an idea never sits on top of the topic it belongs to', () => {
  for (const [w, h] of [[366, 470], [1256, 480], [420, 300]]) for (let n = 1; n <= 8; n++) for (const k of place(tree('topic', n, 'idea'), boxFor(w, h)).kids) assert.ok(Math.hypot(k.lx, k.ly) > .22, `${n} ideas at ${w}x${h}`);
});
test('with more than seven subjects the rest share the last place, and each can still be zoomed into', () => {
  const p = place(tree('brain', 11, 'subject'), boxFor(296, 400)), shown = p.kids.filter(k => !k.tucked); assert.equal(shown.length, 6); assert.equal(p.hidden, 5);
  assert.equal(new Set(shown.map(k => k.spot)).size, 6); assert.ok(p.kids.filter(k => k.tucked).every(k => k.lx === p.moreAt[0] && k.ly === p.moreAt[1])); assert.equal(aims(p).size, 12);
});
test('the made-up student opens cleanly', () => { const s = sample(T); assert.deepEqual(M.revive(JSON.stringify(s)), s); assert.equal(nextStep(s, T).kind, 'study'); assert.ok(aims(place({ ...tree('brain', 3, 'subject') }, boxFor(366, 540))).size === 4); });

test('units: read from a name, taken from the SAC, and kept when the SAC goes', () => {
  assert.deepEqual(['Unit 3 SAC 1', 'U4 AOS 2', 'unit1 test', 'Unit 12', 'SAC 3', 'Menu 3'].map(M.unitIn), [3, 4, 1, null, null, null]);
  let r = M.addSubject(M.blank(), 'Biology'), s = r.state; const sub = r.id;
  r = M.addSac(s, sub, 'Unit 3 SAC 1'); s = r.state; const sac = r.id; assert.equal(M.sacOf(s, sac).unit, 3);
  r = M.addTopics(s, sub, sac, 'Enzymes', 2); s = r.state; const t = r.ids[0], unit = st => M.unitOf(st, M.topicOf(st, t));
  assert.equal(unit(s), 3); assert.equal(unit(M.edit(s, 'sac', sac, { unit: 4 })), 4);
  assert.equal(unit(M.remove(s, 'sac', sac)), 3); const off = M.edit(s, 'topic', t, { sacId: '' }); assert.equal(unit(off), 3);
  assert.equal(unit(M.edit(off, 'topic', t, { sacId: '', unit: null })), null); assert.equal(unit(M.edit(off, 'topic', t, { unit: 9 })), null);
});
test('units: Start inside a subject keeps to the unit being shown, and an empty unit offers the next step', () => {
  const s = sample(T), sub = s.subjects.find(x => x.name === 'Biology').id;
  const four = nextStep(s, T, { subjectId: sub, unit: 4 }); assert.equal(M.unitOf(s, M.topicOf(s, four.topicId)), 4);
  assert.equal(M.unitOf(s, M.topicOf(s, nextStep(s, T, { subjectId: sub, unit: 3 }).topicId)), 3);
  const none = nextStep(s, T, { subjectId: sub, unit: 1 }); assert.equal(none.title, 'Nothing in Unit 1 yet'); assert.equal(none.go.open, 'add-sac');
  const shown = M.showUnit(s, sub, 1); assert.deepEqual(nextStep(shown, T), nextStep(s, T));
});
test('units: only the shown unit is drawn, but the others can still be zoomed straight into', () => {
  const s = sample(T), sub = s.subjects.find(x => x.name === 'Biology').id, node = u => place(buildTree(M.showUnit(s, sub, u), T), boxFor(366, 540)).kids.find(k => k.id === sub);
  const seen = u => node(u).kids.filter(k => !k.tucked).map(k => k.name);
  assert.deepEqual(seen(4), ['Unit 4 SAC 1']); assert.equal(seen(3).length, 2); assert.equal(seen(1).length, 0); assert.equal(seen(null).length, 3);
  for (const u of [1, 3, 4, null]) { assert.equal(node(u).kids.length, 3); assert.equal(node(u).hidden, 0); }
});
test('units: work saved before they existed still opens', () => {
  const s = sample(T), old = { ...s, sacs: s.sacs.map(({ unit, ...x }) => x), topics: s.topics.map(({ unit, ...x }) => x), subjects: s.subjects.map(({ unit, ...x }) => x) };
  const back = M.revive(JSON.stringify(old)); assert.equal(back.sacs.find(x => x.name === 'Unit 4 SAC 1').unit, 4); assert.equal(back.sacs.find(x => x.name === 'Fuels SAC').unit, null); buildTree(back, T);
});
test('units: with every unit on show, a SAC says its unit unless its name already does', () => {
  const s = sample(T), sub = s.subjects.find(x => x.name === 'Biology').id, x = s.sacs.find(c => c.name === 'Unit 4 SAC 1');
  const line = st => buildTree(st, T).kids.find(k => k.id === sub).kids.find(k => k.id === x.id).detail, renamed = M.edit(s, 'sac', x.id, { name: 'Evolution SAC' });
  assert.doesNotMatch(line(s), /Unit/); assert.match(line(renamed), /^Unit 4, /); assert.doesNotMatch(line(M.showUnit(renamed, sub, 4)), /Unit/);
});
