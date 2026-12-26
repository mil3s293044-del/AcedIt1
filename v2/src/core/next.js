/* What Start says and does, at any level. It always names the next useful step, so it is never a dead button.
   Order: a session left half way, then whatever is missing (a subject, a topic), then tonight's pick. */
import { tonight, reason } from './tonight.js';
import { addDays, dateOf, daysBetween, say } from './days.js';
import { ideasOf, sacOf, subjectOf, topicOf, topicsIn, unitOf, visitsOf } from './model.js';
import { topicLight } from './memory.js';

const loose = subjectId => `loose:${subjectId}`;
const NIGHT = [0, 1, 2, 3, 4, 5, 6];

/* the student, in the words the rules file uses */
export function forRules(s, today, within = () => true) {
  const tests = [], topics = [], looked = new Set(s.visits.filter(v => v.mode === 'look' && v.day === today).map(v => v.sacId));
  for (const x of s.sacs) if (x.date && x.date > today && !looked.has(x.id))
    tests.push({ id: x.id, name: x.name, day: daysBetween(today, x.date), mockDone: s.visits.some(v => v.mode === 'mock' && v.sacId === x.id) });
  for (const x of s.sacs) if (!x.date) tests.push({ id: x.id, name: x.name, day: null });
  for (const x of s.subjects) tests.push({ id: loose(x.id), name: x.name, day: null });
  const known = new Set(tests.map(t => t.id));
  for (const t of s.topics) {
    if (!within(t) || looked.has(t.sacId)) continue;
    const v = visitsOf(s, t.id), last = v.at(-1), r = last ? Object.values(last.results) : [];
    const over = t.sacId && !known.has(t.sacId);              // its SAC has been: keep what was learned, leave the rest
    if (over && !v.length) continue;
    topics.push({ id: t.id, test: over || !t.sacId ? loose(t.subjectId) : t.sacId, name: t.name, type: t.type, taught: true,
      seen: new Set(v.map(x => x.day)).size, last: last ? daysBetween(today, last.day) : null,
      missed: r.some(x => !x), slipped: r.some(x => !x), right: r.filter(Boolean).length, of: r.length });
  }
  const used = new Set(topics.map(t => t.test)), sd = s.me.nights?.length ? s.me.nights : NIGHT;
  return { tests: tests.filter(t => used.has(t.id)), topics, nights: sd, mins: s.me.mins, today: dateOf(today).getDay(), date: n => say(addDays(today, n)) };
}
const inScope = (s, scope) => t => !scope || (scope.topicId ? t.id === scope.topicId : scope.sacId ? t.sacId === scope.sacId : scope.subjectId ? t.subjectId === scope.subjectId && (!scope.unit || unitOf(s, t) === scope.unit) : true);

function why(c, r, s) {
  // "it's what your class is on now" is something we have not been told, so say only what we know
  if (c.why === 'new' && r.tests.find(x => x.id === c.test)?.day == null) return `You haven't started this one yet.`;
  return reason(c, r);
}
const target = c => c.topic ? { topicId: c.topic } : { sacId: c.test, mode: c.why };
const named = (s, c) => c.topic ? c.name : `${sacOf(s, c.test).name}: ${c.why === 'look' ? 'last look' : 'practice test'}`;

/* tonight's card for one scope, and two others that really differ */
export function pick(s, today, scope) {
  const r = forRules(s, today, inScope(s, scope)); if (!r.topics.length) return null;
  const doneMins = s.visits.filter(v => v.day === today && inScope(s, scope)(topicOf(s, v.topicId) || {})).reduce((n, v) => n + v.mins, 0);
  const t = tonight(r); if (!t.card) return null;
  const did = s.visits.some(v => v.day === today);
  return { card: t.card, rules: r, off: t.tonightIsOff, doneTonight: did && (t.tonightIsOff || t.card.mins > r.mins - doneMins),
    others: t.others.map(o => ({ ...o, subject: subjectOf(s, topicOf(s, o.topic).subjectId).name })) };
}

/* { title, why, cta, go } where go is { study: target } | { open: 'add-subject' ... } */
export function nextStep(s, today, scope = {}) {
  const { subjectId, sacId, topicId, unit } = scope;
  const d = s.draft, mine = d && (!subjectId || (topicId ? d.topicIds.length === 1 && d.topicIds[0] === topicId : d.topicIds.some(i => inScope(s, scope)(topicOf(s, i) || {}))));
  if (mine) return { kind: 'resume', title: d.sacId ? sacOf(s, d.sacId).name : topicOf(s, d.topicIds[0]).name, why: 'You left this half way. It opens right where you stopped.', cta: 'Carry on', go: { resume: true }, topicId: d.sacId ? null : d.topicIds[0], sacId: d.sacId };
  if (!s.subjects.length) return { kind: 'setup', title: 'Your brain is ready', why: 'Add a subject and its part of the brain opens up.', cta: 'Add your first subject', go: { open: 'add-subject' } };

  if (topicId) {
    const t = topicOf(s, topicId), m = topicLight(s, topicId, today), left = m.total - m.held - m.fadingCount;
    if (!m.total) return { kind: 'setup', title: 'Nothing in here yet', why: `Put in the ideas you need to know for ${t.name}, then study them straight away.`, cta: 'Study', go: { study: { topicId } }, topicId };
    const bits = [m.held && `${m.held} you can recall`, m.fadingCount && `${m.fadingCount} fading`, left && `${left} still dark`].filter(Boolean);
    return { kind: 'study', title: bits.join(', '), why: m.fadingCount ? 'Recall the fading ones and they brighten again.' : left ? 'The dark ones come first.' : 'All of it is lit. Going over it again on a later day is what makes it stay.', cta: 'Study', go: { study: { topicId } }, topicId };
  }
  const here = s.topics.filter(inScope(s, scope));
  if (!here.length) {
    if (sacId) return { kind: 'setup', title: `What's on this SAC?`, why: 'Add its topics. Each one becomes a place you can go in and study.', cta: 'Add the topics', go: { open: 'add-topic' } };
    if (subjectId) {
      const sac = s.sacs.find(x => x.subjectId === subjectId && (!unit || x.unit === unit));
      if (sac) return { kind: 'setup', title: `${sac.name} is empty`, why: 'Go in and add its topics.', cta: `Open ${sac.name}`, go: { to: { subjectId, sacId: sac.id } } };
      const add = { cta: 'Add a SAC', go: { open: 'add-sac' }, quiet: { label: 'No SAC yet, just add a topic', go: { open: 'add-topic' } } };
      if (unit) return { kind: 'setup', title: `Nothing in Unit ${unit} yet`, why: 'Add a SAC and its topics go inside it.', ...add };
      return { kind: 'setup', title: 'A new part of your brain', why: 'Add the next SAC and its topics go inside it.', ...add };
    }
    const to = s.sacs[0] || s.subjects[0], name = to.name;
    return { kind: 'setup', title: `${name} is ready to fill`, why: 'Add one topic and you can start studying.', cta: `Open ${name}`, go: { to: s.sacs[0] ? { subjectId: to.subjectId, sacId: to.id } : { subjectId: to.id } } };
  }
  const p = pick(s, today, scope);
  if (!p) {
    const t = here.find(t => !visitsOf(s, t.id).length) || here[0];
    return { kind: 'early', title: t.name, why: `Nothing is due here. You can still go over this one.`, cta: 'Start', go: { study: { topicId: t.id } }, topicId: t.id };
  }
  const c = p.card, empty = !c.topic && !here.some(t => t.sacId === c.test && ideasOf(s, t.id).length);
  // a last look at a SAC with nothing in its topics yet: begin with its first topic
  const first = empty && here.find(t => t.sacId === c.test), go = { study: first ? { topicId: first.id } : target(c) };
  const base = { title: first ? first.name : named(s, c), go, topicId: first ? first.id : c.topic || null, sacId: c.topic ? null : c.test, quiet: !subjectId && s.topics.length > 1 ? { label: 'Pick something else', go: { open: 'pick' } } : null };
  if (p.doneTonight) return { ...base, kind: 'early', why: `You're done for tonight. ${c.day > 0 ? `This one is next, ${p.rules.date(c.day)}.` : 'This one is next if you want it.'}`, cta: 'Do one more' };
  if (p.off) return { ...base, kind: 'early', why: `Tonight is a night off. This is the one for ${p.rules.date(c.day)}, if you want it early.`, cta: 'Start early' };
  return { ...base, kind: 'study', why: why(c, p.rules, s), cta: 'Start' };
}
/* the other cards behind "Pick something else": the rules' two, then every other topic */
export function otherPicks(s, today) {
  const p = pick(s, today), sub = t => subjectOf(s, t.subjectId).name;
  const top = (p?.others || []).map(o => ({ topicId: o.topic, name: o.name, subject: o.subject, label: o.label }));
  const skip = new Set([p?.card.topic, ...top.map(t => t.topicId)]);
  return { top, rest: s.topics.filter(t => !skip.has(t.id)).map(t => ({ topicId: t.id, name: t.name, subject: sub(t), label: null })) };
}
