/* Every level has its own address, so the browser's back button is "zoom out" and a page can be reopened.
   brain /, subject /s/:id, unit /s/:id/u/:unit, topic /s/:id/u/:unit/t/:id. Unit 0 holds what has no unit yet. */
import { sacOf, subjectOf, topicOf, unitOf, UNITS } from './model.js';
export function pathTo({ subjectId, unit, topicId } = {}) {
  return '/' + [subjectId && `s/${subjectId}`, unit != null && `u/${unit}`, topicId && `t/${topicId}`].filter(Boolean).join('/');
}
export const topicScope = (s, t) => ({ subjectId: t.subjectId, unit: unitOf(s, t) || 0, topicId: t.id });
export const unitScope = (s, it) => ({ subjectId: it.subjectId, unit: unitOf(s, it) || 0 });
/* where a session happens: its topic, or the unit its SAC is in */
export const placeOf = (s, { sacId, topicId }) => sacId ? unitScope(s, sacOf(s, sacId)) : topicScope(s, topicOf(s, topicId));
/* addresses from when a SAC was a level are still read, and settle where that SAC's topics are now */
export function scopeFrom(pathname) {
  const m = pathname.match(/^\/(?:s\/([^/]+)(?:\/u\/([0-4])|\/sac\/([^/]+))?(?:\/t\/([^/]+))?)?\/?$/);
  if (!m) return null;
  const [, subjectId, unit, sacId, topicId] = m;
  return { ...(subjectId && { subjectId }), ...(unit && { unit: +unit }), ...(sacId && { sacId }), ...(topicId && { topicId }) };
}
/* the nearest level that still exists; a topic that changed unit is found where it went */
export function settle(s, scope) {
  if (!scope?.subjectId || !subjectOf(s, scope.subjectId)) return {};
  const { subjectId, unit } = scope, t = topicOf(s, scope.topicId), sac = sacOf(s, scope.sacId);
  if (t) return topicScope(s, t);
  if (sac?.subjectId === subjectId) return unitScope(s, sac);
  return UNITS.includes(unit) || (unit === 0 && hasNoUnit(s, subjectId)) ? { subjectId, unit } : { subjectId };
}
export const hasNoUnit = (s, subjectId) => [...s.sacs, ...s.topics].some(x => x.subjectId === subjectId && !unitOf(s, x));
export function up({ subjectId, unit, topicId }) {
  if (topicId) return { subjectId, unit };
  if (unit != null) return { subjectId };
  return subjectId ? {} : null;
}
