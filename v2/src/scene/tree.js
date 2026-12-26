/* What there is to draw. This is the contract between the app and the look:
   { key, id, kind: brain|subject|unit|topic|idea, name, detail, light 0..1, tone: dark|green|gold, fading, next, kids }
   A subject always has a cell for each of the four units, and a fifth only while something in it has no unit yet.
   A unit also has groups: [{ key, id|null, name, when, past, count }], one per SAC and a last one (id null) for topics on no SAC.
   Its kids are topics in that order, each with group = its place in groups.
   green = first recalled in the latest visit, gold = recalled again on a later day. */
import { say } from '../core/days.js';
import { groupLight, ideaLight, topicLight } from '../core/memory.js';
import { ideasOf, inUnit, sacsIn, topicsIn, unitName, UNITS, visitsOf } from '../core/model.js';
import { hasNoUnit } from '../core/paths.js';
import { shortSubject } from '../core/catalogue.js';

const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const sacWhen = (sac, today) => !sac.date ? 'No date yet' : sac.date === today ? 'Today' : sac.date < today ? `Was ${say(sac.date)}` : say(sac.date);

export function buildTree(s, today, next = {}) {
  const topic = (t, group) => {
    const v = visitsOf(s, t.id), m = topicLight(s, t.id, today);
    const kids = ideasOf(s, t.id).map(i => { const l = ideaLight(i.id, v, today); return { key: `i:${i.id}`, id: i.id, kind: 'idea', name: i.name, detail: l.fading ? 'Fading' : '', ...pickLight(l), kids: [] }; });
    return { key: `t:${t.id}`, id: t.id, kind: 'topic', group, name: t.name, detail: !m.total ? 'Empty' : m.fadingCount ? `${m.fadingCount} fading` : m.held ? `${m.held} of ${m.total} lit` : 'Not started', ...pickLight(m), next: next.topicId === t.id, kids };
  };
  const soonest = sacs => { const x = sacs.find(x => x.date && x.date >= today); return x && `SAC ${x.date === today ? 'today' : say(x.date).replaceAll(' ', '\u00a0')}`; };
  const unit = (u, sacs) => n => {
    const mine = inUnit(s, sacs, u.id, n), loose = inUnit(s, topicsIn(s, u.id, null), u.id, n), all = [...mine.flatMap(x => topicsIn(s, u.id, x.id)), ...loose];
    const groups = mine.map(x => ({ key: `c:${x.id}`, id: x.id, name: x.name.replace(new RegExp(`^unit\\s*${n}[\\s:,-]+(?=\\S)`, 'i'), ''), when: sacWhen(x, today), past: !!x.date && x.date < today, count: topicsIn(s, u.id, x.id).length }));
    if (loose.length) groups.push({ key: `c:${u.id}:${n}`, id: null, name: '', when: '', past: false, count: loose.length });
    return { key: `u:${u.id}:${n}`, id: u.id, unit: n, kind: 'unit', name: unitName(n), detail: soonest(mine) || (all.length ? plural(all.length, 'topic') : mine.length ? plural(mine.length, 'SAC') : 'Empty'), ...pickLight(groupLight(s, all, today)),
      next: mine.some(x => x.id === next.sacId) || all.some(t => t.id === next.topicId), groups, kids: all.map(t => topic(t, groups.findIndex(g => g.id === (t.sacId || null)))) };
  };
  const subject = u => {
    const all = s.topics.filter(t => t.subjectId === u.id), sacs = sacsIn(s, u.id, today), kids = [...UNITS, ...(hasNoUnit(s, u.id) ? [0] : [])].map(unit(u, sacs));
    return { key: `s:${u.id}`, id: u.id, kind: 'subject', spot: u.spot, name: shortSubject(u.name), detail: soonest(sacs) || (all.length ? plural(all.length, 'topic') : sacs.length ? plural(sacs.length, 'SAC') : 'Empty'), ...pickLight(groupLight(s, all, today)), next: kids.some(k => k.next), kids };
  };
  return { key: 'brain', id: null, kind: 'brain', name: 'Your brain', detail: '', light: 0, tone: 'dark', kids: s.subjects.map(subject) };
}
const pickLight = ({ light, tone, fading }) => ({ light, tone, fading });
export const keyOf = ({ subjectId, unit, topicId } = {}) => topicId ? `t:${topicId}` : unit != null ? `u:${subjectId}:${unit}` : subjectId ? `s:${subjectId}` : 'brain';
