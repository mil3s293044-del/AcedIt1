/* What a student has: subjects, their SACs, the topics in them, the ideas in those, and every visit.
   Every change is a plain function from one state to the next, so the same code runs against this
   browser today and an account later. Nothing worked out from visits is ever stored. */
export const VERSION = 1;
export const blank = () => ({
  v: VERSION,
  me: { name: '', nights: null, mins: 25 },   // nights: weekdays, 0 = Sunday. null = not chosen, so any night
  subjects: [],                               // { id, name, spot }   spot = which of the seven places in the brain
  sacs: [],                                   // { id, subjectId, name, unit|null, date|null }
  topics: [],                                 // { id, subjectId, sacId|null, name, type, unit|null }   unit only counts while there is no SAC
  ideas: [],                                  // { id, topicId, name, back }   back = the student's own words. A ready-made one can also have
                                              //   ask, why, points: [what a full answer says], eg, fresh: [{ q, points }]   see asks.js
  visits: [],                                 // { id, topicId, sacId|null, mode, how, tool, day, mins, early?, stopped? (left half way), swap?: [ideas asked a new way], results: { ideaId: 0|1|2 } }
  draft: null,                                // a session left half way, exactly where it stopped
});

export const SPOT_ORDER = [1, 3, 0, 5, 6, 2, 4]; // front and near first, so a few subjects spread out
export const UNITS = [1, 2, 3, 4];
const aUnit = n => UNITS.includes(+n) ? +n : null;
/* "Unit 3 SAC 1" or "U3 AOS 1" already says which unit it is */
export const unitIn = name => aUnit(String(name || '').match(/\bu(?:nit)?\s*([1-4])(?!\d)/i)?.[1]);
/* a topic belongs to its SAC's unit, and has its own only when it has no SAC */
export const unitOf = (s, t) => 'sacId' in t ? (t.sacId ? sacOf(s, t.sacId)?.unit : t.unit) ?? null : t.unit ?? null;
const id = () => crypto.randomUUID();
const tidy = s => String(s || '').replace(/\s+/g, ' ').trim();
const same = (a, b) => tidy(a).toLowerCase() === tidy(b).toLowerCase();
/* one per line, bullets and numbering off, repeats dropped */
export const lines = text => {
  const out = [];
  for (const raw of String(text || '').split('\n')) {
    const s = tidy(raw.replace(/^\s*(?:[-*•–]|\(?\d{1,2}[.)])\s+/, ''));
    if (s && !out.some(o => same(o, s))) out.push(s);
  }
  return out;
};

export function addSubject(s, name) {
  name = tidy(name); if (!name) return { state: s, id: null };
  const had = s.subjects.find(x => same(x.name, name)); if (had) return { state: s, id: had.id };
  const taken = s.subjects.map(x => x.spot), it = { id: id(), name, spot: SPOT_ORDER.find(i => !taken.includes(i)) ?? SPOT_ORDER[s.subjects.length % SPOT_ORDER.length] };
  return { state: { ...s, subjects: [...s.subjects, it] }, id: it.id };
}
export function addSac(s, subjectId, name, date = null, unit = unitIn(name)) {
  name = tidy(name); if (!name || !subjectOf(s, subjectId)) return { state: s, id: null };
  const it = { id: id(), subjectId, name, unit: aUnit(unit), date: date || null };
  return { state: { ...s, sacs: [...s.sacs, it] }, id: it.id };
}
/* a topic can sit in a SAC, or straight in its subject when there is no SAC yet */
export function addTopics(s, subjectId, sacId, text, unit = null) {
  if (!subjectOf(s, subjectId) || (sacId && sacOf(s, sacId)?.subjectId !== subjectId)) return { state: s, ids: [] };
  const here = topicsIn(s, subjectId, sacId), made = lines(text).filter(n => !here.some(t => same(t.name, n)))
    .map(name => ({ id: id(), subjectId, sacId: sacId || null, name, type: 'ideas', unit: sacId ? null : aUnit(unit) }));
  return { state: { ...s, topics: [...s.topics, ...made] }, ids: made.map(t => t.id) };
}
export function addIdeas(s, topicId, text) {
  if (!topicOf(s, topicId)) return { state: s, ids: [] };
  const here = ideasOf(s, topicId), made = lines(text).filter(n => !here.some(i => same(i.name, n))).map(name => ({ id: id(), topicId, name, back: '' }));
  return { state: { ...s, ideas: [...s.ideas, ...made] }, ids: made.map(i => i.id) };
}
const LIST = { subject: 'subjects', sac: 'sacs', topic: 'topics', idea: 'ideas' };
const FIELDS = { subject: ['name'], sac: ['name', 'date', 'unit'], topic: ['name', 'sacId', 'unit'], idea: ['name', 'back'] };
export function edit(s, kind, itemId, patch) {
  const p = {}; for (const k of FIELDS[kind]) if (k in patch) p[k] = k === 'name' ? tidy(patch.name) : k === 'back' ? patch.back.trim() : patch[k] || null;
  if ('name' in p && !p.name) delete p.name;
  if (p.sacId && sacOf(s, p.sacId)?.subjectId !== topicOf(s, itemId)?.subjectId) delete p.sacId;
  if ('unit' in p) p.unit = aUnit(p.unit);
  // taken off its SAC, a topic stays in the unit it was in
  if (kind === 'topic' && p.sacId === null && !p.unit && topicOf(s, itemId)?.sacId) p.unit = unitOf(s, topicOf(s, itemId));
  // marking points belong to the card they came with; a card the student rewrites is marked against itself
  const own = kind === 'idea' && 'back' in p && p.back !== s.ideas.find(i => i.id === itemId)?.back;
  return { ...s, [LIST[kind]]: s[LIST[kind]].map(x => x.id === itemId ? { ...x, ...p, ...(own && x.points && { points: [] }) } : x) };
}
/* Removing something takes what is inside it too. The one exception: topics outlive their SAC, because the exam still wants them. */
export function remove(s, kind, itemId) {
  if (kind === 'sac') return { ...s, sacs: s.sacs.filter(x => x.id !== itemId), topics: s.topics.map(t => t.sacId === itemId ? { ...t, sacId: null, unit: unitOf(s, t) } : t), draft: dropDraft(s, d => d.sacId === itemId) };
  const topics = new Set(kind === 'subject' ? s.topics.filter(t => t.subjectId === itemId).map(t => t.id) : kind === 'topic' ? [itemId] : []);
  const ideas = new Set(s.ideas.filter(i => topics.has(i.topicId) || (kind === 'idea' && i.id === itemId)).map(i => i.id));
  return {
    ...s,
    subjects: kind === 'subject' ? s.subjects.filter(x => x.id !== itemId) : s.subjects,
    sacs: kind === 'subject' ? s.sacs.filter(x => x.subjectId !== itemId) : s.sacs,
    topics: s.topics.filter(t => !topics.has(t.id)), ideas: s.ideas.filter(i => !ideas.has(i.id)), visits: s.visits.filter(v => !topics.has(v.topicId)),
    draft: dropDraft(s, d => d.topicIds.some(t => topics.has(t)) || Object.keys(d.run?.ideas || {}).some(i => ideas.has(i))),
  };
}
const dropDraft = (s, hit) => s.draft && hit(s.draft) ? null : s.draft;
export const setMe = (s, patch) => ({ ...s, me: { ...s.me, ...patch } });

export const subjectOf = (s, i) => s.subjects.find(x => x.id === i);
export const sacOf = (s, i) => s.sacs.find(x => x.id === i);
export const topicOf = (s, i) => s.topics.find(x => x.id === i);
export const ideasOf = (s, topicId) => s.ideas.filter(i => i.topicId === topicId);
export const topicsIn = (s, subjectId, sacId) => s.topics.filter(t => t.subjectId === subjectId && (t.sacId || null) === (sacId || null));
/* soonest first, undated after the dated ones, finished ones last */
export const sacsIn = (s, subjectId, today) => {
  const key = x => !x.date ? '8' : x.date < today ? '9' + x.date : '1' + x.date;
  return s.sacs.filter(x => x.subjectId === subjectId).sort((a, b) => key(a).localeCompare(key(b)));
};
/* everything in one unit of a subject; 0 = no unit yet */
export const inUnit = (s, list, subjectId, unit) => list.filter(x => x.subjectId === subjectId && (unitOf(s, x) || 0) === unit);
export const unitName = u => u ? `Unit ${u}` : 'No unit yet';
export const visitsOf = (s, topicId) => s.visits.filter(v => v.topicId === topicId).sort((a, b) => a.day.localeCompare(b.day));

/* read back what was saved; anything unreadable is refused rather than guessed at */
export function revive(raw) {
  if (raw == null) return blank();
  const d = typeof raw === 'string' ? JSON.parse(raw) : raw, b = blank();
  if (d?.v !== VERSION) throw new Error(`Saved by a different version (${d?.v})`);
  for (const k of ['subjects', 'sacs', 'topics', 'ideas', 'visits']) if (!Array.isArray(d[k])) throw new Error(`Saved data is missing ${k}`);
  // saved before units existed: a SAC that says its unit in its name gets it
  d.sacs = d.sacs.map(x => 'unit' in x ? x : { ...x, unit: unitIn(x.name) });
  // saved while a subject could be filtered to one unit; every unit is on screen now
  d.subjects = d.subjects.map(({ unit, ...x }) => x);
  // a session left half way before the four ways had their own steps: what was answered is kept, the rest starts again
  if (d.draft && !d.draft.run && !d.draft.needsIdeas) {
    const done = Object.entries(d.draft.results || {}), on = d.draft.startedDay;
    for (const topicId of on && done.length ? d.draft.topicIds : []) {
      const results = Object.fromEntries(done.filter(([i]) => d.ideas.some(x => x.id === i && x.topicId === topicId)));
      if (Object.keys(results).length) d.visits = [...d.visits, { id: id(), topicId, sacId: d.draft.sacId || null, mode: d.draft.mode, day: on, mins: 5, results }];
    }
    d.draft = null;
  }
  return { ...b, ...d, me: { ...b.me, ...d.me } };
}
