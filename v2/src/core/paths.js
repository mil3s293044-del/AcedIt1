/* Every level has its own address, so the browser's back button is "zoom out" and a page can be reopened. */
import { sacOf, subjectOf, topicOf } from './model.js';
export function pathTo({ subjectId, sacId, topicId } = {}) {
  return '/' + [subjectId && `s/${subjectId}`, sacId && `sac/${sacId}`, topicId && `t/${topicId}`].filter(Boolean).join('/');
}
export const topicScope = t => ({ subjectId: t.subjectId, sacId: t.sacId || undefined, topicId: t.id });
export function scopeFrom(pathname) {
  const m = pathname.match(/^\/(?:s\/([^/]+)(?:\/sac\/([^/]+))?(?:\/t\/([^/]+))?)?\/?$/);
  if (!m) return null;
  const [, subjectId, sacId, topicId] = m;
  return { ...(subjectId && { subjectId }), ...(sacId && { sacId }), ...(topicId && { topicId }) };
}
/* the nearest level that still exists; a topic that changed SAC is found where it went */
export function settle(s, scope) {
  if (!scope?.subjectId || !subjectOf(s, scope.subjectId)) return {};
  const t = scope.topicId && topicOf(s, scope.topicId); if (t) return topicScope(t);
  return sacOf(s, scope.sacId)?.subjectId === scope.subjectId ? { subjectId: scope.subjectId, sacId: scope.sacId } : { subjectId: scope.subjectId };
}
export function up(scope) {
  if (scope.topicId) return { subjectId: scope.subjectId, sacId: scope.sacId };
  if (scope.sacId) return { subjectId: scope.subjectId };
  return scope.subjectId ? {} : null;
}
