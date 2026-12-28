import { readFileSync } from 'node:fs';
/* node --test. The rules a student would notice if they broke. */
import { waysInto } from '../src/core/ways.js';
import { buildTree } from '../src/scene/tree.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/core/model.js';
import { addDays, daysBetween, monthWeeks, say } from '../src/core/days.js';
import { ideaLight, topicLight } from '../src/core/memory.js';
import { answer, begin, progress, questionOf, screenOf, visitsFrom } from '../src/core/session.js';
import { nextStep, otherPicks, pick } from '../src/core/next.js';
import { pathTo, placeOf, scopeFrom, settle, topicScope, unitScope, up } from '../src/core/paths.js';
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

/* plays a whole session the way a student would: says something at every question, then marks it. had(on) = 'all' | 'some' | 'none' | 'blank' */
const play = (s, ss, had = () => 'all') => {
  const seen = [];
  for (let k = 0; screenOf(s, ss).do !== 'done'; k++) {
    assert.ok(k < 120, 'it ends'); const on = screenOf(s, ss), h = had(on), was = progress(ss); seen.push(on.do); let a;
    if (on.do === 'mark') { const n = questionOf(s, ss, on).points.length; assert.ok(n); ss = { ...ss, ticks: Array.from({ length: h === 'all' ? n : h === 'some' ? 1 : 0 }, (_, i) => i) }; a = { ok: true }; }
    else if (on.do === 'sort') { ss = { ...ss, ticks: h === 'all' ? Object.fromEntries(on.ideas.map(i => [i, 'right'])) : h === 'some' ? { [on.ideas[0]]: 'right', ...(on.ideas[1] && { [on.ideas[1]]: 'open' }) } : {} }; a = { ok: true }; }
    else if (['marked', 'answer', 'see', 'map', 'ready', 'score', 'handin'].includes(on.do)) a = { ok: true };
    else a = h === 'blank' && on.do !== 'make' ? { blank: true } : { text: 'words', sure: true };
    if (!['map', 'ready', 'score', 'handin', 'sort', 'all'].includes(on.do)) assert.ok(questionOf(s, ss, on)?.text, on.do);
    const r = answer(s, ss, a); assert.notEqual(r.session, ss, `${on.do} took the answer`); if (r.idea) s = M.edit(s, 'idea', r.idea.id, { back: r.idea.back });
    ss = M.revive(JSON.stringify({ ...s, draft: r.session })).draft; assert.deepEqual(ss, r.session, 'saved after every step'); assert.ok(progress(ss) >= was, 'progress never goes backwards');
  }
  return { s, ss, seen, marks: Object.values(visitsFrom(s, ss, T)[0]?.results || {}) };
};
const cards = s => ({ ...s, ideas: s.ideas.map(i => ({ ...i, back: `card for ${i.name}` })) });

test('Learn it: guess, see it, explain it, use it. An idea with only a name gets its card made on the way', () => {
  const { s, topicId } = make(9, 1), r = play(s, begin(s, { topicId }, T));
  assert.deepEqual(r.seen, ['guess', 'make', 'explain', 'mark', 'use', 'mark']); assert.equal(r.s.ideas[0].back, 'words'); assert.deepEqual(r.marks, [2]);
  const c = cards(s); assert.deepEqual(play(c, begin(c, { topicId, how: 'learn' }, T), on => on.of === 'guess' ? 'none' : 'all').seen, ['guess', 'mark', 'see', 'explain', 'mark', 'use', 'mark']);
});
test('a step cannot be passed without doing it, and a blank is never marked right', () => {
  const { s, topicId } = make(9, 1), c = cards(s); let ss = begin(c, { topicId, how: 'memorise' }, T); if (ss.turned) ss = begin(visit(c, topicId, 1, [2]), { topicId, how: 'memorise' }, T);
  for (const a of [{}, { text: '  ' }, { ok: true }, { got: 'right' }]) assert.equal(answer(c, ss, a).session, ss);
  const b = answer(c, ss, { blank: true }).session; assert.equal(screenOf(c, b).do, 'answer');
  const v = visit(c, topicId, 1, [2]), all = play(v, begin(v, { topicId, how: 'memorise' }, T), () => 'blank'); assert.deepEqual(all.marks, [0]);
});
test('Memorise it: a miss comes round once more, and help is worth less than getting it first go', () => {
  const { s, topicId } = make(9, 2), v = visit(cards(s), topicId, 1, [2, 2]); let n = 0;
  const r = play(v, begin(v, { topicId, how: 'memorise' }, T), on => on.do === 'mark' && !n++ ? 'none' : 'all'); assert.deepEqual([...r.marks].sort(), [1, 2]);
  assert.deepEqual(play(v, begin(v, { topicId, how: 'memorise' }, T)).seen, ['recall', 'mark', 'recall', 'mark']);
});
test('Revise it: the whole page first, then only what was left out', () => {
  const { s, topicId } = make(9, 3), v = visit(cards(s), topicId, 1, [2, 2, 2]), go = h => play(v, begin(v, { topicId, how: 'revise' }, T), h).seen;
  assert.deepEqual(go(() => 'all').slice(0, 3), ['all', 'sort', 'map']); assert.ok(!go(() => 'all').includes('recall')); assert.equal(go(on => on.do === 'sort' ? 'some' : 'all').filter(x => x === 'recall').length, 2);
});
test('Test it: nothing is marked until the end, and only the misses are gone over', () => {
  const { s, topicId } = make(9, 2), v = visit(cards(s), topicId, 1, [2, 2]), r = play(v, begin(v, { topicId, how: 'test' }, T));
  assert.deepEqual(r.seen, ['ready', 'question', 'question', 'handin', 'mark', 'mark', 'score']); assert.deepEqual(r.marks, [2, 2]); assert.equal(visitsFrom(v, r.ss, T)[0].how, 'test');
  let n = 0; const miss = play(v, begin(v, { topicId, how: 'test' }, T), on => on.do === 'mark' && !n++ ? 'none' : 'all'); assert.deepEqual(miss.seen.slice(6), ['score', 'marked', 'mend', 'mark']); assert.deepEqual([...miss.marks].sort(), [1, 2]);
  assert.deepEqual(play(v, begin(v, { topicId, how: 'test' }, T), on => on.do === 'question' ? 'blank' : 'all').seen.slice(0, 5), ['ready', 'question', 'question', 'handin', 'score']);
  let ss = begin(v, { topicId, how: 'test' }, T); for (const a of [{ ok: true }, { text: 'first', sure: true }, { text: 'second' }]) ss = answer(v, ss, a).session; const id = ss.run.queue.find(x => x.do === 'question').idea;
  ss = answer(v, ss, { back: id }).session; assert.equal(screenOf(v, ss).ideaId, id); assert.equal(ss.text, 'first', 'what was written is still there');
});
test('3,000 sessions on made-up topics: every way ends, whatever is answered, and leaving part way keeps the answers', () => {
  let seed = 5; const R = n => { seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 1 | 0; return (seed >>> 0) % n; };
  for (let k = 0; k < 3000; k++) {
    let { s, topicId } = R(4) ? make(9, 1 + R(5)) : (() => { const x = sample(T); return { s: x, topicId: x.topics[R(3)].id }; })(); if (R(2)) s = cards(s);
    for (const ago of [9, 3, 1]) if (R(2)) s = visit(s, topicId, ago, [R(3), R(3), R(3), R(3), R(3)], R(3) ? {} : { how: 'test' });
    const how = [undefined, 'learn', 'memorise', 'revise', 'test'][R(5)], r = play(s, begin(s, { topicId, how }, T), () => ['all', 'some', 'none', 'blank'][R(4)]);
    assert.ok(r.marks.length && r.marks.every(m => [0, 1, 2].includes(m)));
  }
});
test('work from before the four ways had their own steps is kept: its answers count, and the session starts again', () => {
  const { s, topicId } = make(9, 2), [a] = s.ideas, old = { topicIds: [topicId], sacId: null, mode: 'topic', startedDay: T, queue: [{ do: 'recall', ideaId: a.id }], at: 1, text: '', shown: null, results: { [a.id]: 2 }, said: {} };
  const b = M.revive(JSON.stringify({ ...s, draft: old })); assert.equal(b.draft, null); assert.deepEqual(b.visits[0].results, { [a.id]: 2 }); assert.equal(topicLight(b, topicId, T).held, 1);
});
test('going over something before it is due changes no dates, but a miss still counts', () => {
  const { s, topicId } = make(9, 1), id = s.ideas[0].id, v = visit(cards(s), topicId, 0, [2], { mins: 25, day: T }), dueOn = x => ideaLight(id, x.visits, T).dueOn; let ss = begin(v, { topicId, how: 'memorise' }, T); assert.ok(ss.early);
  const good = { ...v, visits: [...v.visits, ...visitsFrom(v, play(v, ss).ss, T)] }; assert.equal(dueOn(good), dueOn(v));
  const bad = { ...v, visits: [...v.visits, ...visitsFrom(v, play(v, ss, () => 'none').ss, T)] }; assert.equal(dueOn(bad), addDays(T, 1)); assert.ok(begin(bad, { topicId, how: 'memorise' }, addDays(T, 1)).early === false);
});
test('a missed question comes back asked a different way', () => {
  const s = sample(T), t = s.topics.find(x => x.name === 'Enzymes').id, q = st => { let ss = begin(st, { topicId: t, how: 'test' }, T); ss = answer(st, ss, { ok: true }).session; return questionOf(st, ss, screenOf(st, ss)).text; }, i = s.ideas.find(x => x.topicId === t).id;
  const again = { ...s, visits: [...s.visits, { ...visitsFrom(s, play(s, begin(s, { topicId: t, how: 'test' }, T), () => 'none').ss, T)[0] }] }; assert.notEqual(q(again), q(s)); assert.ok(begin(again, { topicId: t, how: 'memorise' }, T).swap.includes(i));
});
test('rewriting a ready-made card drops its marking points, so it is marked against the new words', () => {
  const s = sample(T), i = s.ideas.find(x => x.points); assert.deepEqual(M.edit(s, 'idea', i.id, { back: 'mine' }).ideas.find(x => x.id === i.id).points, []); assert.deepEqual(M.edit(s, 'idea', i.id, { name: 'x' }).ideas.find(x => x.id === i.id).points, i.points);
});
test('a half-finished session comes back exactly where it stopped', () => {
  const { s, topicId } = make(); let ss = answer(s, begin(s, { topicId }, T), { text: 'a' }).session; ss = { ...ss, text: 'half a sen' };
  const back = M.revive(JSON.stringify({ ...s, draft: ss })); assert.deepEqual(back.draft, ss); const n = nextStep(back, T); assert.equal(n.cta, 'Carry on'); assert.equal(n.topicId, topicId);
});
test('a visit says what was studied with, and whether it was left half way', () => {
  const { s: s0, topicId } = make(9, 2), s = visit(cards(s0), topicId, 9, [2, 2]), all = begin(s, { topicId, how: 'memorise' }, T);
  const done = visitsFrom(s, play(s, all).ss, T)[0]; assert.equal(done.tool, 'Question cards'); assert.ok(!done.stopped);
  let ss = answer(s, all, { text: 'a' }).session; ss = answer(s, { ...ss, ticks: [0] }, { ok: true }).session;
  const half = visitsFrom(s, ss, T)[0]; assert.equal(Object.keys(half.results).length, 1); assert.equal(half.stopped, true);
});
test('the practice test still comes up when the SAC is close', () => {
  let { s, sacId, topicIds } = make(3, 0, 'A\nB'); for (const t of topicIds) for (const ago of [6, 3, 1]) s = visit(M.addIdeas(s, t, 'one\ntwo').state, t, ago, [2, 2]);
  const ways = [0, 1, 2].map(n => pick(s, addDays(T, n))?.card).filter(c => c?.test === sacId).map(c => c.why); assert.ok(ways.includes('mock'), ways.join());
});
test('a topic with nothing in it opens by asking for ideas', () => { const { s, topicId } = make(9, 0); assert.equal(screenOf(s, begin(s, { topicId }, T)).do, 'ideas'); });
test('a practice test mixes the topics', () => {
  let { s, sacId, topicIds } = make(3, 0, 'A\nB'); for (const t of topicIds) s = visit(M.addIdeas(s, t, 'one\ntwo\nthree').state, t, 5, [2, 2, 2]);
  const q = begin(s, { sacId, mode: 'mock' }, T).run.queue.filter(x => x.do === 'question').map(x => s.ideas.find(i => i.id === x.idea).topicId); assert.deepEqual(q, [topicIds[0], topicIds[1], topicIds[0], topicIds[1]]);
});

test('Start always has something to do, from the very first screen', () => {
  assert.equal(nextStep(M.blank(), T).go.open, 'add-subject');
  let { state: s, id: subjectId } = M.addSubject(M.blank(), 'Biology'); assert.deepEqual(nextStep(s, T).go, { to: { subjectId } });
  for (const sc of [{ subjectId }, { subjectId, unit: 2 }]) { assert.equal(nextStep(s, T, sc).go.open, 'add-topic'); assert.equal(nextStep(s, T, sc).quiet.go.open, 'add-sac'); }
  let r = M.addSac(s, subjectId, 'Unit 3 SAC 1'); s = r.state; const sacId = r.id; assert.deepEqual(nextStep(s, T).go, { to: { subjectId, unit: 3 } });
  for (const sc of [{ subjectId }, { subjectId, unit: 3 }]) assert.deepEqual(nextStep(s, T, sc).go, { open: 'add-topic', sacId }); assert.equal(nextStep(s, T, { subjectId, unit: 4 }).title, 'Nothing in Unit 4 yet');
  r = M.addTopics(s, subjectId, sacId, 'Enzymes'); s = r.state; const topicId = r.ids[0]; for (const sc of [undefined, { subjectId }, { subjectId, unit: 3 }, { subjectId, unit: 3, topicId }]) assert.deepEqual(nextStep(s, T, sc).go, { study: { topicId } });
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
    for (let a = R(4); a--;) { const r = M.addSubject(s, `S${a}`); s = r.state; for (let b = R(4); b--;) s = M.addSac(s, r.id, `C${b}`, R(4) ? addDays(T, R(30) - 6) : null, R(5)).state;
      for (const c of [null, ...s.sacs.filter(x => x.subjectId === r.id).map(x => x.id)]) for (let t = R(4); t--;) { const q = M.addTopics(s, r.id, c, `T${t}`, R(5)); s = q.state; if (R(3)) { s = M.addIdeas(s, q.ids[0], 'a\nb').state; for (const ago of [20, 9, 4, 1, 0]) if (!R(3)) s = visit(s, q.ids[0], ago, [R(3), R(3)], R(9) || !c ? {} : { mode: R(2) ? 'mock' : 'look', sacId: c }); } } }
    const scopes = [{}, ...s.subjects.map(x => ({ subjectId: x.id })), ...s.subjects.flatMap(x => [0, 1, 2, 3, 4].map(unit => ({ subjectId: x.id, unit }))), ...s.topics.map(t => topicScope(s, t))];
    for (const sc of scopes) { const n = nextStep(s, T, sc), m = `student ${k} ${JSON.stringify(sc)} ${JSON.stringify(n)}`; assert.ok(n.title && n.why && n.cta, m); assert.doesNotMatch(`${n.title}${n.why}${n.cta}`, /undefined|NaN|null|Don't|Fix it|\bMove\b|Embarrassing|No excuses/, m);
      const st = n.go.study; if (st?.topicId) assert.ok(M.topicOf(s, st.topicId), m); if (st?.sacId) assert.ok(begin(s, st, T).run.queue.length, m); if (sc.unit != null && st) assert.equal(placeOf(s, st).unit, sc.unit, m); }
  }
});

test('every level has an address, and one step out is always its parent', () => {
  const sc = { subjectId: 'a', unit: 3, topicId: 'c' }; assert.equal(pathTo(sc), '/s/a/u/3/t/c'); assert.deepEqual(scopeFrom(pathTo(sc)), sc); assert.deepEqual(scopeFrom('/s/a/u/0'), { subjectId: 'a', unit: 0 }); assert.deepEqual(scopeFrom('/'), {}); for (const p of ['/nope', '/s/a/u/5']) assert.equal(scopeFrom(p), null);
  const walk = []; for (let x = sc; x; x = up(x)) walk.push(pathTo(x)); assert.deepEqual(walk, ['/s/a/u/3/t/c', '/s/a/u/3', '/s/a', '/']);
});
test('an address to something moved or removed lands on the nearest level left', () => {
  const { s, subjectId, sacId, topicId } = make(), in3 = M.edit(s, 'sac', sacId, { unit: 3 }), at = { subjectId, unit: 3, topicId };
  assert.deepEqual(settle(in3, at), at); assert.deepEqual(settle(M.remove(in3, 'topic', topicId), at), { subjectId, unit: 3 }); assert.deepEqual(settle(M.remove(in3, 'subject', subjectId), at), {}); assert.deepEqual(settle(s, null), {});
  assert.equal(settle(M.edit(in3, 'sac', sacId, { unit: 4 }), at).unit, 4, 'its SAC changed unit'); assert.deepEqual(settle(s, { subjectId, topicId }), { subjectId, unit: 0, topicId });
  assert.deepEqual(settle(s, { subjectId, unit: 0 }), { subjectId, unit: 0 }); assert.deepEqual(settle(in3, { subjectId, unit: 0 }), { subjectId }, 'nothing is without a unit');
});
test('addresses from when a SAC was a level still open the right place', () => {
  const { s, subjectId, sacId, topicId } = make(), in3 = M.edit(s, 'sac', sacId, { unit: 3 }); assert.deepEqual(settle(in3, scopeFrom(`/s/${subjectId}/sac/${sacId}`)), { subjectId, unit: 3 }); assert.deepEqual(settle(in3, scopeFrom(`/s/${subjectId}/sac/${sacId}/t/${topicId}`)), { subjectId, unit: 3, topicId }); assert.deepEqual(settle(in3, scopeFrom(`/s/${subjectId}/sac/gone`)), { subjectId });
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
const SIZES = [[366, 540], [296, 300], [336, 380], [1256, 560], [800, 700], [420, 300]];
const unitWith = counts => { let s = M.blank(), r = M.addSubject(s, 'Biology'); s = r.state; const sub = r.id; counts.forEach((n, i) => { let sac = null; if (i < counts.length - 1) { r = M.addSac(s, sub, `SAC ${i}`, addDays(T, i + 3), 3); s = r.state; sac = r.id; } for (let k = 0; k < n; k++) s = M.addTopics(s, sub, sac, `T${i}.${k}`, 3).state; }); return { s, sub }; };
const cell = (st, sub, box, n) => place(buildTree(st, T), box).kids.find(k => k.id === sub).kids.find(k => k.unit === n);
test('inside a unit no name overlaps another, every topic sits in its own SAC, and nothing is out of reach', () => {
  // the last number is topics on no SAC
  for (const [w, h] of SIZES) for (const counts of [[0], [1], [5], [14], [30], [0, 0], [1, 0], [4, 0], [2, 2], [4, 2, 1], [6, 6, 3], [1, 1, 1, 1, 1, 1, 0], [40, 3], [0, 0, 0, 0, 0, 0, 0, 5]]) {
    const { s, sub } = unitWith(counts), box = boxFor(w, h), u = cell(s, sub, box, 3), on = u.kids.filter(k => !k.tucked), m = `${w}x${h} ${counts}`, px = v => v * box.px;
    assert.equal(u.kids.length, counts.reduce((a, b) => a + b, 0), m); assert.equal(on.length + u.hidden, u.kids.length, m); if (u.hidden || u.groups.length < u.kids.reduce((q, k) => q.add(k.group), new Set()).size) assert.ok(u.moreAt, m);
    for (const g of u.groups) { assert.ok(px(Math.abs(g.x) + g.w / 2) <= w / 2 + 1 && px(Math.abs(g.y) + g.h / 2) <= h / 2 + 1, `${m} chamber off the edge`); for (const o of u.groups) if (o !== g) assert.ok(px(Math.abs(g.x - o.x)) >= px(g.w + o.w) / 2 - 1 || px(Math.abs(g.y - o.y)) >= px(g.h + o.h) / 2 - 1, `${m} chambers overlap`); }
    on.forEach((a, i) => { const g = u.groups.find(x => x.id === (s.topics.find(t => t.id === a.id).sacId || null)); assert.ok(g && Math.abs(a.lx - g.x) < g.w / 2 && Math.abs(a.ly - g.y) < g.h / 2, `${m} ${a.name} outside its SAC`);
      if (u.moreAt) assert.ok(px(Math.abs(a.ly - u.moreAt[1])) > 40 || px(Math.abs(a.lx - u.moreAt[0])) > 88, `${m} on the more button`);
      on.slice(0, i).forEach(b => { const dx = px(Math.abs(a.lx - b.lx)), dy = px(Math.abs(a.ly - b.ly)); assert.ok(dx > 88 || dy > 70, `${m}: ${dx} ${dy}`); }); });
  }
});
test('a subject shows all four units side by side, and a fifth only for things with no unit', () => {
  const s = sample(T), sub = s.subjects.find(x => x.name === 'Biology').id; let more = M.addTopics(s, sub, null, 'Loose').state;
  for (const [w, h] of SIZES) for (const [st, n] of [[s, 4], [more, 5]]) { const box = boxFor(w, h), p = place(buildTree(st, T), box).kids.find(k => k.id === sub); assert.deepEqual(p.kids.map(k => k.unit), [1, 2, 3, 4, 0].slice(0, n)); assert.deepEqual(p.kids.map(k => k.kids.length), [0, 0, 6, 2, 1].slice(0, n));
    p.kids.forEach((a, i) => { assert.ok(a.lr * box.px >= 38, `${w}x${h} cell too small`); assert.ok(Math.abs(a.lx) + a.lr <= box.hx + .02 && a.ly + a.lr <= box.hy + .02 && (a.ly - a.lr) * box.px >= -box.hy * box.px + 38, `${w}x${h}`);
      p.kids.slice(0, i).forEach(b => assert.ok(Math.hypot(a.lx - b.lx, a.ly - b.ly) >= a.lr + b.lr, `${w}x${h} cells touch`)); for (const k of a.kids) assert.ok(Math.hypot(...k.near) + k.nr <= 1.01, 'a topic is seen inside its unit'); }); }
  assert.ok(place(buildTree(s, T), boxFor(1256, 560)).kids.find(k => k.id === sub).kids[2].kids.some(k => k.read), 'on a laptop some names can be read from the subject');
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
test('units: Start inside a unit keeps to it, and Start on the brain looks at everything', () => {
  const s = sample(T), subjectId = s.subjects.find(x => x.name === 'Biology').id; for (const unit of [3, 4]) assert.equal(M.unitOf(s, M.topicOf(s, nextStep(s, T, { subjectId, unit }).topicId)), unit);
  assert.equal(nextStep(s, T, { subjectId, unit: 1 }).go.open, 'add-topic');
});
test('units: a SAC is a group inside its unit, soonest first, with topics on no SAC last', () => {
  const s = M.addTopics(sample(T), sample(T).subjects[0].id, null, 'x').state, sub = s.subjects.find(x => x.name === 'Biology').id, st = M.addTopics(s, sub, null, 'Loose', 3).state;
  const u = buildTree(st, T).kids.find(k => k.id === sub).kids[2]; assert.deepEqual(u.groups.map(g => [g.name, g.count]), [['SAC 1', 4], ['SAC 2', 2], ['', 1]]); assert.equal(u.detail.replaceAll('\u00a0', ' '), `SAC ${say(addDays(T, 9))}`); assert.equal(u.kids.at(-1).name, 'Loose'); assert.equal(unitScope(st, st.sacs[0]).unit, 3);
});
test('units: work saved before they existed still opens', () => {
  const s = sample(T), old = { ...s, sacs: s.sacs.map(({ unit, ...x }) => x), topics: s.topics.map(({ unit, ...x }) => x), subjects: s.subjects.map(x => ({ ...x, unit: 3 })) }; // and from when a subject could be filtered to one unit
  const back = M.revive(JSON.stringify(old)); assert.equal(back.sacs.find(x => x.name === 'Unit 4 SAC 1').unit, 4); assert.equal(back.sacs.find(x => x.name === 'Fuels SAC').unit, null); assert.ok(back.subjects.every(x => !('unit' in x))); buildTree(back, T);
});
test('ways: all four are always open, and what is suggested follows the answers', () => {
  let { s, topicId } = make(9, 2); const best = st => waysInto(st, topicId, T).filter(w => w.suggested).map(w => w.how).join();
  assert.equal(best(s), 'learn'); assert.equal(waysInto(s, topicId, T).length, 4); assert.equal(best(visit(s, topicId, 1, [2, 0])), 'memorise');
  const held = visit(s, topicId, 0, [2, 2], { mins: 25 }); assert.equal(best(held), '', 'nothing due, nothing suggested'); assert.match(nextStep(held, T, topicScope(held, M.topicOf(held, topicId))).why, /due again/);
  for (const how of ['memorise', 'revise', 'test']) { const ss = begin(s, { topicId, how }, T); assert.ok(ss.turned && ss.how === 'learn', 'nothing met yet: learned first'); }
});
test('ways: an empty topic asks for its ideas whichever way is picked', () => { const { s, topicId } = make(9, 0); for (const w of waysInto(s, topicId, T)) assert.equal(screenOf(s, begin(s, { topicId, how: w.how }, T)).do, 'ideas'); });
test('every step has a screen', () => {
  const src = readFileSync(new URL('../src/screens/Study.jsx', import.meta.url), 'utf8').split('SCREENS = {')[1].split('\n};')[0];
  for (const k of ['ideas', 'guess', 'see', 'make', 'explain', 'use', 'mark', 'marked', 'mend', 'recall', 'answer', 'all', 'sort', 'map', 'link', 'ready', 'question', 'handin', 'score', 'done']) assert.match(src, new RegExp(`\\n  ${k}: `), k);
});
