/* One study session. modes.js decides which step comes next; this file ties it to the student's own ideas,
   lets them mark themselves, and keeps the whole thing in one plain object that is saved after every step,
   so leaving returns to the exact screen.

   Marking: there is no AI marking yet. After an answer the points a full answer makes appear beside it and
   the student ticks what they said (`mark`, or `sort` for a whole page). When AI marking arrives it replaces
   those two steps with its own result and nothing else here changes. */
import { ideasOf, topicOf, visitsOf, sacOf } from './model.js';
import { ideaLight } from './memory.js';
import { askFor, pointsOf } from './asks.js';
import { suggested } from './ways.js';
import * as modes from './modes.js';

/* what most needs doing first: slipped, then new, then dimmest */
function ordered(s, topicId, today) {
  const v = visitsOf(s, topicId), rank = m => m.first ? 0 : !m.met ? 1 : 2;
  return ideasOf(s, topicId).map((i, k) => ({ i, k, m: ideaLight(i.id, v, today) }))
    .sort((a, b) => rank(a.m) - rank(b.m) || a.m.light - b.m.light || a.k - b.k);
}
/* target: { topicId, how }, or { sacId, mode: 'mock' | 'look' } for a practice test or a last look */
export function begin(s, target, today) {
  const sac = target.sacId ? sacOf(s, target.sacId) : null, mode = sac ? target.mode || 'look' : 'topic';
  const topicIds = sac ? s.topics.filter(t => t.sacId === sac.id && ideasOf(s, t.id).length).map(t => t.id) : [target.topicId];
  const asked = sac ? (mode === 'mock' ? 'test' : 'memorise') : target.how || suggested(s, target.topicId, today) || 'memorise';
  let each = topicIds.map(t => ordered(s, t, today));
  // a SAC takes a little from each topic, from what has been met
  if (sac) { if (each.flat().some(x => x.m.met)) each = each.map(e => e.filter(x => x.m.met)); each = each.map(e => e.slice(0, mode === 'mock' ? 2 : 1)); }
  // a mixed set really mixes: one from each topic, then round again
  const mix = []; for (let k = 0; each.some(e => e[k]); k++) for (const e of each) if (e[k]) mix.push(e[k]);
  const ids = mix.map(x => ({ id: x.i.id })), opts = { ideaState: Object.fromEntries(mix.filter(x => x.m.met).map(x => [x.i.id, 1])), slipped: mix.filter(x => x.m.first).map(x => x.i.id), due: mix.filter(x => x.m.due).map(x => x.i.id) };
  let run = modes.begin(asked, ids, opts), turned = false;
  if (modes.empty(run) && ids.length) { run = modes.begin('learn', ids, opts); turned = true; }
  const seen = id => s.visits.filter(v => id in v.results), swap = [];
  if (run.way === 'memorise') { // asked a new way: whatever a test caught last time, and one other that has come back at least once
    for (const x of mix) { const v = seen(x.i.id).sort((a, b) => a.day.localeCompare(b.day)).at(-1); if (v?.how === 'test' && v.results[x.i.id] < 2) swap.push(x.i.id); }
    const one = mix.find(x => !swap.includes(x.i.id) && x.i.fresh?.length && topicOf(s, x.i.topicId).type !== 'facts' && new Set(seen(x.i.id).map(v => v.day)).size > 1); if (one) swap.push(one.i.id);
  }
  return { topicIds, sacId: sac?.id || null, mode, how: run.way, turned, startedDay: today, startedAt: Date.now(), needsIdeas: !ids.length && !sac,
    early: !sac && !!mix.length && mix.every(x => x.m.met) && !suggested(s, target.topicId, today),
    run, swap, fresh: Object.fromEntries(ids.map(({ id }) => [id, seen(id).length])), // a different unseen question every visit
    text: '', shown: null, ticks: null, last: {}, marking: [], bar: 0 };
}
const ideaIn = (s, id) => s.ideas.find(i => i.id === id);
export function screenOf(s, ss) {
  if (ss.needsIdeas) return { do: 'ideas' };
  if (ss.marking.length) return { do: 'mark', of: 'question', ideaId: ss.marking[0], left: ss.marking.length };
  const m = modes.screenOf(ss.run), on = { ...m, ideaId: m.idea };
  if (ss.shown != null) return { ...on, do: m.do === 'all' ? 'sort' : 'mark', of: m.do === 'mend' ? m.of : m.do, mended: m.do === 'mend' };
  // nothing to read yet, so the student writes the card from their notes
  if (m.do === 'see' && !pointsOf(ideaIn(s, m.idea)).length) return { ...on, do: 'make' };
  return on;
}
/* the question on screen, and what a full answer says */
export function questionOf(s, ss, on) {
  const pair = on.ideas?.map(i => ideaIn(s, i)), of = on.of || on.do;
  if (of === 'link' || on.link) { const two = pair || modes.screenOf({ ...ss.run, at: ss.run.queue.findIndex(x => x.do === 'link') }).ideas.map(i => ideaIn(s, i)); return { text: `What do these two have in common?`, two, points: two.map(i => `It’s true of “${i.name}”`) }; }
  const i = ideaIn(s, on.ideaId); if (!i) return null;
  const step = ['marked', 'answer', 'see', 'make', 'mark'].includes(of) ? ss.last[i.id]?.of || 'recall' : of;
  return askFor(i, step === 'recall' && ss.swap.includes(i.id) ? 'question' : step, ss.fresh[i.id]);
}
export const typed = (ss, text) => ({ ...ss, text });
export const ticked = (ss, ticks) => ({ ...ss, ticks });
export const gotFrom = (ticks, of) => !ticks?.length ? 'no' : ticks.length < of ? 'part' : 'right';

/* on to the next step. Someone who has just seen the points beside their own answer is not shown them again. */
function on(ss, a, { seen, idea } = {}) {
  let run = modes.answer(ss.run, a); if (run === ss.run) return null;
  for (let m = modes.screenOf(run); seen && ['marked', 'answer'].includes(m.do) && m.idea === idea; m = modes.screenOf(run)) run = modes.answer(run, { ok: true });
  const m = modes.screenOf(run);
  const text = m.do === 'question' ? run.said[m.idea] || '' : m.do === 'see' ? ss.last[m.idea]?.text || '' : ''; // back to a question, or a guess ready to be put right
  return { ...ss, run, shown: null, ticks: null, text, bar: Math.max(ss.bar, run.at / run.queue.length) };
}
const TYPED = ['guess', 'explain', 'use', 'recall', 'mend', 'link', 'all'];
/* { session, idea }: idea is a card to save, if any. The same session back means that was not an answer. */
export function answer(s, ss, a = {}) {
  const now = screenOf(s, ss), id = now.ideaId, key = id || now.do, text = a.text?.trim() || '', no = { session: ss }, keep = x => ({ ...ss, last: { ...ss.last, [key]: x } });
  const of = now.do === 'mend' ? now.of : now.do;
  if (TYPED.includes(now.do)) {
    if (a.blank) return { session: on(keep({ of, text: '', ticks: [] }), { blank: true }) || ss };
    if (!text) return no;
    // a guess at something with no card yet has nothing to be marked against: straight on to the notes
    if (now.do === 'guess' && !pointsOf(ideaIn(s, id)).length) return { session: on(keep({ of, text, ticks: [] }), { text, got: 'no' }) || ss };
    return { session: { ...keep({ of, text, ticks: [] }), shown: text, text: '', ticks: now.do === 'all' ? {} : [] } };
  }
  if (now.do === 'mark') {
    if (!a.ok) return no;
    const got = gotFrom(ss.ticks, questionOf(s, ss, now).points.length), was = { ...ss, last: { ...ss.last, [id || 'link']: { ...ss.last[id || 'link'], ticks: ss.ticks || [] } } };
    if (!ss.marking.length) return { session: on(was, { text: ss.shown, got }, { seen: true, idea: id }) || ss };
    const next = { ...was, ticks: [], marking: ss.marking.slice(1), run: { ...ss.run, marks: { ...ss.run.marks, [id]: got } } };
    return { session: next.marking.length ? next : on(next, { ok: true }) };
  }
  // 'open' = tapped to look at the card, but not said to be right
  if (now.do === 'sort') return a.ok ? { session: on(ss, { text: ss.shown, found: Object.fromEntries(Object.entries(ss.ticks || {}).map(([i, v]) => [i, v === 'right' ? 'right' : 'named'])) }) } : no;
  if (now.do === 'make') return text ? { session: on(ss, { ok: true }), idea: { id, back: text } } : no;
  if (now.do === 'question') return { session: on(a.blank || text ? { ...ss, last: { ...ss.last, [id]: { of: 'question', text, ticks: [] } } } : ss, { text, blank: a.blank, sure: a.sure }) || ss };
  if (now.do === 'handin') {
    if (a.back) return { session: on(ss, { back: a.back }) || ss };
    if (!a.ok) return no;
    const marking = Object.keys(ss.run.said).filter(i => ss.run.said[i]);
    return { session: marking.length ? { ...ss, marking, ticks: [] } : on(ss, { ok: true }) };
  }
  return { session: on(ss, a) || ss };
}
export const progress = ss => ss.bar;
/* what the student studied with. One tool each way for now; names as in the flow plan's tools.js. Kept with every visit
   from day one, because whether a tool works can only be asked later about sessions that said which it was */
const TOOL = { learn: 'Own words', memorise: 'Question cards', revise: 'Blurt it', test: 'Test it' };
/* one visit per topic touched, on the day it finished. Works half way through too: it holds what was answered. */
export function visitsFrom(s, ss, today) {
  const mins = Math.max(1, Math.min(60, Math.round((Date.now() - ss.startedAt) / 6e4))), res = modes.results(ss.run), stopped = modes.screenOf(ss.run).do !== 'done';
  return ss.topicIds.map(topicId => {
    const results = Object.fromEntries(ideasOf(s, topicId).filter(i => i.id in res).map(i => [i.id, res[i.id]])), swap = ss.swap.filter(i => i in results);
    return { id: crypto.randomUUID(), topicId, sacId: ss.sacId, mode: ss.mode, how: ss.how, tool: TOOL[ss.how], ...(ss.early && { early: true }), ...(stopped && { stopped: true }), ...(swap.length && { swap }), day: today, mins, results };
  }).filter(v => topicOf(s, v.topicId) && Object.keys(v.results).length);
}
