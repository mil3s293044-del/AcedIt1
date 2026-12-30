/* From one session to the next: what a session changes, and every future session with its way of studying.
   Sits on tonight.js (which nights, which topics) and modes.js (what happens inside). Plain functions, no screen code.

   topic: as in tonight.js, plus ideas: [{ id, name, met, last, right, slipped, askNew }]
   topic.see = minutes one full lesson takes, topic.newMax = new ideas a night. With see set, new ideas are spread over as many visits as they need
   s:     as in tonight.js (tests, topics, nights, mins, today, off, extra, date)
   idea:  also stage, part, keep, up, used, missed, jumped once it has been through climb.js. Ideas without a stage work as before
   after(s, topicId, session)  ->  s            session = { way, res, stages, askNew, mock }, res and stages from climb.js, mock = the mixed test before a SAC
   opts(s, topicId, card)      ->  what climb.js begin() needs to open this topic: { day, state, slipped, due, fresh, mins, see, newMax }
   road(s)                     ->  { nights: [{ day, catch: [...], cards: [{..., way, then}] }], left, cut }
   nextFor(s, topicId)         ->  { day, way, why } | null
   nextDay(s, n)               ->  s            midnight: every "last" moves back n days
   pickDate(s, topicId, day)   ->  s            the student chose another date
   canPick(s, topicId, day)    ->  true | false whether that night has room for it */
import * as T from './tonight.js'; import * as M from './modes.js'; import * as C from './climb.js';
const CATCH_MAX = 3;                             // ideas in a "quick catch", about a minute each

const edit = (s, id, f) => ({ ...s, topics: s.topics.map(t => t.id === id ? f(t) : t) });
/* fresh is only counted once a topic lists its ideas */
const view = t => t.ideas ? { ...t, fresh: t.ideas.filter(i => !i.met).length, met: t.ideas.filter(i => i.met).length } : t;
const planFor = s => T.plan({ ...s, topics: s.topics.map(view) });
/* the second half of one night's session ("Memorise it, then new") is the same visit, not another one */
const dueNow = (s, t) => t.last === 0 && t.seen ? false : !t.seen || t.missed || (planFor({ ...s, nights: [0, 1, 2, 3, 4, 5, 6], off: [] }).nights.find(n => n.day === 0)?.cards.some(c => c.topic === t.id) ?? false);

/* one finished session. Only what was asked changes. */
function after(s, id, { res, stages = {}, askNew = [], mock = false }) {
  const t0 = s.topics.find(t => t.id === id), asked = Object.keys(res); if (!t0 || !asked.length) return s;
  const counts = dueNow(s, t0);                  // done early on their own: practice, the dates stay
  if (mock) s = { ...s, tests: s.tests.map(x => x.id === t0.test ? { ...x, mockDone: true } : x) };
  return edit(s, id, t => {
    const ideas = t.ideas.map(i => !(i.id in res) ? i : { ...i, met: true, last: 0,
      right: (i.right || 0) + (res[i.id] === 2 && (counts || !i.met) ? 1 : 0),
      slipped: res[i.id] === 0 || (res[i.id] === 1 && i.met === true), askNew: askNew.includes(i.id), ...(stages[i.id] || {}) });
    const met = ideas.filter(i => i.met), slip = met.filter(i => i.slipped).length, more = t.see && asked.some(i => !t.ideas.find(x => x.id === i)?.met), bad = slip > 1 && slip * 2 >= met.length;
    return { ...t, ideas, right: met.length - slip, of: met.length, shaky: false, pin: counts ? null : t.pin,
      ...(counts ? { seen: t.seen + 1, last: 0 } : {}), missed: bad, slipped: bad, ...(more ? { lessons: t.seen + (counts ? 1 : 0) } : {}) };
  });
}
const KEYS = ['stage', 'part', 'keep', 'up', 'used', 'missed', 'jumped'];
/* now = nights lived so far, so climb.js can tell a later day from tonight */
function opts(s, id, card = {}) {
  const t = s.topics.find(t => t.id === id), met = t.ideas.filter(i => i.met);
  return { day: s.now || 0, state: Object.fromEntries(t.ideas.filter(i => i.stage != null).map(i => [i.id, Object.fromEntries(KEYS.filter(k => i[k] !== undefined).map(k => [k, i[k]]))])),
    slipped: met.filter(i => i.slipped).map(i => i.id), due: met.map(i => i.id), fresh: card.fresh || 0, ...(card.mins ? { mins: card.mins } : {}), ...(t.see ? { see: t.see, newMax: card.fresh ?? t.newMax ?? 2 } : {}) };
}
/* every night ahead. Results aren't known yet, so later ways are the plan if things go right */
function road(s) {
  const p = planFor(s), V = Object.fromEntries(s.topics.filter(t => t.ideas).map(t => [t.id, { type: t.type, visits: t.seen, ideas: t.ideas.map(i => ({ ...i })) }]));
  let waiting = s.topics.filter(t => t.ideas && !t.missed).flatMap(t => t.ideas.filter(i => i.slipped).map(i => ({ topic: t.id, name: t.name, idea: i.id, ideaName: i.name, askNew: !!i.askNew })));
  const nights = p.nights.map(n => {
    const today = new Set(n.cards.map(c => c.topic)), gone = x => { const t = s.topics.find(t => t.id === x.topic), d = s.tests.find(a => a.id === t.test).day; return d != null && n.day >= d; };
    waiting = waiting.filter(x => !gone(x));
    // a slip in tonight's own topic is simply asked first in that session; a slip from today waits for another day
    const at = x => s.topics.find(t => t.id === x.topic).ideas.find(i => i.id === x.idea).last, can = x => n.day > at(x);
    const own = waiting.filter(x => today.has(x.topic) && can(x)), quick = waiting.filter(x => !today.has(x.topic) && can(x)).slice(0, CATCH_MAX);
    waiting = waiting.filter(x => !own.includes(x) && !quick.includes(x));
    for (const x of quick) V[x.topic].ideas.find(i => i.id === x.idea).slipped = false;
    const cards = n.cards.map(c => {
      if (c.why === 'look') return { ...c, way: 'memorise', look: true };
      if (c.why === 'mock') return { ...c, way: 'test' };
      const v = V[c.topic]; if (!v) return { ...c, way: M.wayOf(c.flow) };
      const way = c.visit === 1 ? 'learn' : (v.ideas.some(i => i.stage != null) ? C : M).suggest({ ...v, ideas: v.ideas.map(i => ({ ...i, stage: i.stage || (i.met ? 1 : 0), due: !!i.met })) }) || 'memorise';
      const unmet = v.ideas.filter(i => !i.met), add = unmet.slice(0, c.fresh ?? 0), then = c.visit > 1 && add.length ? 'learn' : null;
      for (const i of add) i.met = true; for (const i of v.ideas) i.slipped = false; v.visits++;
      return { ...c, way, then, first: own.filter(x => x.topic === c.topic).map(x => x.idea) };
    });
    return { day: n.day, catch: quick, cards };
  });
  const left = s.topics.filter(t => t.taught !== false && V[t.id] && s.tests.find(x => x.id === t.test).day != null).map(t => ({ topic: t.id, name: t.name, ideas: V[t.id].ideas.filter(i => !i.met).length })).filter(x => x.ideas);
  return { nights, left, cut: p.cut };
}
/* the line at the end of a session */
function nextFor(s, id) {
  for (const n of road(s).nights) {
    const q = n.catch.filter(x => x.topic === id), c = n.cards.find(c => c.topic === id) || n.cards.find(c => !c.topic && c.test === s.topics.find(t => t.id === id).test);
    if (n.day > 0 && q.length) return { day: n.day, way: 'catch', ideas: q.map(x => x.ideaName || x.idea), why: q.length > 1 ? `${q.length} ideas slipped, so they come back first.` : `${q[0].ideaName || 'One idea'} slipped, so it comes back first.` };
    if (n.day > 0 && c) return { day: n.day, way: c.way, look: !!c.look, why: c.look ? 'One go at everything before the SAC.' : c.why === 'missed' ? 'A few parts slipped, so you\'ll go through it again.' : c.why === 'picked' ? 'You picked this night.' : c.why === 'mock' ? 'Mixed questions, like the real thing.' : 'Long enough to test what stayed.' };
  }
  return null;
}
const nextDay = (s, n = 1) => ({ ...s, now: (s.now || 0) + n, today: (s.today + n) % 7, off: (s.off || []).map(d => d - n), extra: (s.extra || []).map(d => d - n),
  tests: s.tests.map(x => ({ ...x, day: x.day == null ? null : x.day - n })),
  topics: s.topics.map(t => ({ ...t, last: t.last == null ? null : t.last - n, pin: t.pin == null ? null : Math.max(0, t.pin - n), ideas: t.ideas && t.ideas.map(i => ({ ...i, last: i.last == null ? null : i.last - n })) })) });
const pickDate = (s, id, day) => edit({ ...s, extra: T.isNight(day, s) ? s.extra || [] : [...(s.extra || []), day], off: (s.off || []).filter(d => d !== day) }, id, t => ({ ...t, pin: day }));
/* can this topic go on that night? Offer only the nights that say yes: a last look keeps its night, and a short night may already be full */
const canPick = (s, id, day) => (road(pickDate(s, id, day)).nights.find(n => n.day === day)?.cards || []).some(c => c.topic === id);
export { after, opts, road, nextFor, nextDay, pickDate, canPick, CATCH_MAX };
