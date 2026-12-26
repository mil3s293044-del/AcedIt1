/* How bright something is. Light only ever comes from recalling it, so the brain is a picture of the
   student's own answers. It is not a scan, not a predicted mark and not a readiness score. */
import { daysBetween } from './days.js';
import { ideasOf, visitsOf } from './model.js';
const LIT = [0, .5, .72, .88, 1];      // by how many different days it has been recalled in a row
const WAIT = [0, 2, 4, 6, 14];         // days it holds before it starts to dim
const none = { light: 0, tone: 'dark', fading: false, days: 0, last: null };

export function ideaLight(ideaId, visits, today) {
  let days = 0, last = null;
  for (const v of visits) {
    const r = v.results[ideaId]; if (r == null) continue;
    if (!r) days = v.day === last ? days : 0; else if (v.day !== last || !days) days++;
    last = v.day;
  }
  if (!last) return none;
  if (!days) return { ...none, last };
  const n = Math.min(4, days), over = daysBetween(last, today) - WAIT[n];
  return { light: LIT[n] * (over > 0 ? Math.max(.35, 1 - over * .09) : 1), tone: days > 1 ? 'gold' : 'green', fading: over > 0, days, last };
}
/* a topic, SAC or subject is as bright as everything inside it on average; something empty is dark */
function blend(parts) {
  if (!parts.length) return none;
  const light = parts.reduce((n, p) => n + p.light, 0) / parts.length, gold = parts.reduce((n, p) => n + (p.tone === 'gold' ? p.light : 0), 0);
  return { light, tone: !light ? 'dark' : gold * 2 > light * parts.length ? 'gold' : 'green', fading: parts.some(p => p.fading), days: 0, last: null };
}
export function topicLight(s, topicId, today) {
  const v = visitsOf(s, topicId), parts = ideasOf(s, topicId).map(i => ideaLight(i.id, v, today));
  return { ...blend(parts), total: parts.length, held: parts.filter(p => p.light && !p.fading).length, fadingCount: parts.filter(p => p.fading).length };
}
export const groupLight = (s, topics, today) => blend(topics.map(t => topicLight(s, t.id, today)));
