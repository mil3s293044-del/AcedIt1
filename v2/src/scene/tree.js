/* What there is to draw. This is the contract between the app and the look:
   { key, id, kind: brain|subject|sac|topic|idea, name, detail, light 0..1, tone: dark|green|gold, fading, next, off, kids }
   off = in a unit that is not being shown.
   green = first recalled in the latest visit, gold = recalled again on a later day. */
import { daysBetween, say } from '../core/days.js';
import { groupLight, ideaLight, topicLight } from '../core/memory.js';
import { ideasOf, sacsIn, topicsIn, unitIn, unitOf, visitsOf } from '../core/model.js';
import { shortSubject } from '../core/catalogue.js';

const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const sacWhen = (sac, today) => !sac.date ? 'No date yet' : sac.date === today ? 'Today' : sac.date < today ? `Was ${say(sac.date)}` : say(sac.date);

export function buildTree(s, today, next = {}) {
  const topic = t => {
    const v = visitsOf(s, t.id), m = topicLight(s, t.id, today);
    const kids = ideasOf(s, t.id).map(i => { const l = ideaLight(i.id, v, today); return { key: `i:${i.id}`, id: i.id, kind: 'idea', name: i.name, detail: l.fading ? 'Fading' : '', ...pickLight(l), kids: [] }; });
    return { key: `t:${t.id}`, id: t.id, kind: 'topic', name: t.name, detail: !m.total ? 'Empty' : m.fadingCount ? `${m.fadingCount} fading` : m.held ? `${m.held} of ${m.total} lit` : 'Not started', ...pickLight(m), next: next.topicId === t.id, kids };
  };
  const sac = (x, near) => {
    const ts = topicsIn(s, x.subjectId, x.id);
    return { key: `c:${x.id}`, id: x.id, kind: 'sac', name: x.name, detail: sacWhen(x, today), near, past: !!x.date && x.date < today, ...pickLight(groupLight(s, ts, today)), next: next.sacId === x.id || ts.some(t => t.id === next.topicId), kids: ts.map(topic) };
  };
  const subject = u => {
    const all = s.topics.filter(t => t.subjectId === u.id), sacs = sacsIn(s, u.id, today), soon = sacs.find(x => x.date && x.date >= today);
    const kids = [...sacs.map(x => [x, unitNamed(u, x, sac(x, x === soon))]), ...topicsIn(s, u.id, null).map(t => [t, topic(t)])].map(([x, k]) => ({ ...k, off: !!u.unit && unitOf(s, x) !== u.unit }));
    return { key: `s:${u.id}`, id: u.id, kind: 'subject', spot: u.spot, name: shortSubject(u.name), detail: soon ? `SAC ${daysBetween(today, soon.date) ? say(soon.date) : 'today'}` : kids.length ? plural(all.length, 'topic') : 'Empty', ...pickLight(groupLight(s, all, today)), next: kids.some(k => k.next), kids };
  };
  return { key: 'brain', id: null, kind: 'brain', name: 'Your brain', detail: '', light: 0, tone: 'dark', kids: s.subjects.map(subject) };
}
// with every unit on show, a SAC says which one it is in, unless its name already does
const unitNamed = (u, x, k) => u.unit || !x.unit || unitIn(x.name) ? k : { ...k, detail: `Unit ${x.unit}, ${k.detail === 'No date yet' ? 'no date yet' : k.detail}` };
const pickLight = ({ light, tone, fading }) => ({ light, tone, fading });
export const keyOf = ({ subjectId, sacId, topicId } = {}) => topicId ? `t:${topicId}` : sacId ? `c:${sacId}` : subjectId ? `s:${subjectId}` : 'brain';
