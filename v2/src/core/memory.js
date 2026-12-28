/* How bright something is. Light only ever comes from recalling it, so the brain is a picture of the
   student's own answers. It is not a scan, not a predicted mark and not a readiness score. */
import { addDays, daysBetween } from './days.js';
import { ideasOf, visitsOf } from './model.js';
const LIT = [0, .5, .72, .88, 1];      // by how many different days it has been recalled in a row
const WAIT = [0, 2, 4, 6, 14];         // days it holds before it starts to dim
const none = { light: 0, tone: 'dark', fading: false, days: 0, last: null, met: false, first: false, due: false, dueOn: null };

/* A result is 2 (from memory, first go), 1 (after help) or 0. Only a 2 climbs. `first` = it slipped or needed
   help last time, so it leads the next session. Going over something before it is due (an `early` visit)
   neither climbs nor puts its next date off, though one that slipped or needed help still comes back sooner. */
export function ideaLight(ideaId, visits, today) {
  let days = 0, last = null, first = false;
  for (const v of visits) {
    const r = v.results[ideaId]; if (r == null || (v.early && r > 1 && days)) continue;
    if (!r) days = v.day === last ? days : 0; else if (!days) days = 1; else if (v.day !== last && r > 1) days++;
    first = r < 2; last = v.day;
  }
  if (!last) return none;
  const n = Math.min(4, days), dueOn = addDays(last, first ? 1 : WAIT[n]), due = dueOn <= today;
  if (!days) return { ...none, last, met: true, first, due, dueOn };
  const over = daysBetween(last, today) - WAIT[n];
  return { light: LIT[n] * (over > 0 ? Math.max(.35, 1 - over * .09) : 1), tone: days > 1 ? 'gold' : 'green', fading: over > 0, days, last, met: true, first, due, dueOn };
}
/* a topic, SAC or subject is as bright as everything inside it on average; something empty is dark */
function blend(parts) {
  if (!parts.length) return none;
  const light = parts.reduce((n, p) => n + p.light, 0) / parts.length, gold = parts.reduce((n, p) => n + (p.tone === 'gold' ? p.light : 0), 0);
  return { light, tone: !light ? 'dark' : gold * 2 > light * parts.length ? 'gold' : 'green', fading: parts.some(p => p.fading), days: 0, last: null };
}
export function topicLight(s, topicId, today) {
  const v = visitsOf(s, topicId), parts = ideasOf(s, topicId).map(i => ideaLight(i.id, v, today));
  return { ...blend(parts), total: parts.length, held: parts.filter(p => p.light && !p.fading).length, fadingCount: parts.filter(p => p.fading).length, dueOn: parts.map(p => p.dueOn).filter(Boolean).sort()[0] || null };
}
export const groupLight = (s, topics, today) => blend(topics.map(t => topicLight(s, t.id, today)));
