/* One study session as a list of single actions. Pure: the screen shows `screenOf(session)` and hands
   back an answer. The whole session is saved after every step, so leaving returns to the exact screen.

   learn    notes open, say the idea in your own words. Those words become the card.
   recall   notes closed, say it from memory
   check    the card beside the answer; the student decides
   A test asks everything once and only marks it at the end, so its checks wait in the queue.
   A miss comes round once more at the end. After two tries it is kept for next time. */
import { ideasOf, topicOf, visitsOf, sacOf } from './model.js';
import { ideaLight } from './memory.js';
import { ideasFor } from './ways.js';
import { CONFIG } from '../config.js';

export const MODES = { topic: 'topic', mock: 'mock', look: 'look' };

/* what most needs doing first: missed, then new, then dimmest */
function ordered(s, topicId, today) {
  const v = visitsOf(s, topicId);
  return ideasOf(s, topicId).map((i, k) => ({ i, k, m: ideaLight(i.id, v, today) }))
    .sort((a, b) => rank(a.m) - rank(b.m) || a.m.light - b.m.light || a.k - b.k).map(x => x.i);
}
const rank = m => m.last && !m.days ? 0 : !m.last ? 1 : 2;

/* target: { topicId, how } where how is one of ways.js (left out by Start: learn what has no card, recall the rest), or { sacId, mode: 'mock' | 'look' } */
export function begin(s, target, today) {
  const sac = target.sacId ? sacOf(s, target.sacId) : null, mode = sac ? target.mode || 'look' : 'topic';
  const topicIds = sac ? s.topics.filter(t => t.sacId === sac.id && ideasOf(s, t.id).length).map(t => t.id) : [target.topicId];
  const how = sac ? null : target.how || null, wanted = how && new Set(ideasFor(s, target.topicId, how, today).map(i => i.id));
  const each = sac ? topicIds.map(t => ordered(s, t, today).slice(0, mode === 'mock' ? 2 : 1)) : [ordered(s, target.topicId, today).filter(i => !wanted || wanted.has(i.id)).slice(0, CONFIG.ideasPerSession)];
  // a mixed set really mixes: one from each topic, then round again
  const picked = []; for (let k = 0; each.some(e => e[k]); k++) for (const e of each) if (e[k]) picked.push(e[k]);
  const steps = [];
  // learning it again puts every card back in the student's hands; from memory means from memory, card or no card
  if (how ? how === 'learn' : mode === 'topic') for (const i of picked) if (how || !i.back) steps.push({ do: 'learn', ideaId: i.id });
  for (const i of picked) steps.push({ do: 'recall', ideaId: i.id, tries: 1, ...(how === 'test' && { held: true }) });
  if (how === 'test') for (const i of picked) steps.push({ do: 'check', ideaId: i.id, tries: 2 });
  return { topicIds, sacId: sac?.id || null, mode, how, startedDay: today, startedAt: Date.now(), needsIdeas: !picked.length && !sac, queue: steps, at: 0, text: '', shown: null, results: {}, said: {} };
}
export function screenOf(ss) {
  if (ss.needsIdeas) return { do: 'ideas', topicId: ss.topicIds[0] };
  const q = ss.queue[ss.at];
  if (!q) return { do: 'done' };
  if (q.do === 'check') return { ...q, blank: ss.said[q.ideaId] === '' };
  return ss.shown == null ? q : { ...q, do: 'check', blank: ss.shown === '' };
}
export const progress = ss => ({ done: ss.at, of: ss.queue.length });
export const typed = (ss, text) => ({ ...ss, text });
/* what the student said about an idea on the screen in front of them */
export const saidFor = (ss, ideaId) => ss.shown ?? ss.said?.[ideaId] ?? '';
const next = ss => ({ ...ss, at: ss.at + 1, text: '', shown: null });

/* returns { session, idea } where idea is a change to save on the card, if any */
export function answer(ss, a) {
  const on = screenOf(ss);
  if (on.do === 'learn' && a.text?.trim()) return { session: next(ss), idea: { id: on.ideaId, back: a.text.trim() } };
  if (on.do === 'recall' && on.held && (a.blank || a.text?.trim())) return { session: next({ ...ss, said: { ...ss.said, [on.ideaId]: a.blank ? '' : a.text.trim() } }) };
  if (on.do === 'recall' && (a.blank || a.text?.trim())) return { session: { ...ss, shown: a.blank ? '' : a.text.trim() } };
  if (on.do === 'check' && typeof a.had === 'boolean') {
    const had = a.had && !on.blank, first = on.tries === 1, atEnd = ss.queue[ss.at].do === 'check';
    const results = { ...ss.results, [on.ideaId]: had ? (first || atEnd ? 2 : 1) : 0 };
    const queue = !had && first ? [...ss.queue, { do: 'recall', ideaId: on.ideaId, tries: 2 }] : ss.queue;
    // no card yet (a last look at something never learned): an answer the student stands by becomes the card
    return { session: next({ ...ss, results, queue }), idea: had && a.keep ? { id: on.ideaId, back: saidFor(ss, on.ideaId) } : undefined };
  }
  return { session: ss };
}
/* one visit per topic touched, on the day it finished */
export function visitsFrom(s, ss, today) {
  const mins = Math.max(1, Math.min(60, Math.round((Date.now() - ss.startedAt) / 6e4)));
  return ss.topicIds.map(topicId => {
    const results = Object.fromEntries(ideasOf(s, topicId).filter(i => i.id in ss.results).map(i => [i.id, ss.results[i.id]]));
    return { id: crypto.randomUUID(), topicId, sacId: ss.sacId, mode: ss.mode, ...(ss.how && { how: ss.how }), day: today, mins, results };
  }).filter(v => topicOf(s, v.topicId) && Object.keys(v.results).length);
}
