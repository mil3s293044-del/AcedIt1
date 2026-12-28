/* The four ways into a topic, what each says about itself tonight, and which one to suggest.
   What happens inside each is modes.js; session.js runs it. */
import { ideasOf, sacOf, topicOf, visitsOf } from './model.js';
import { ideaLight } from './memory.js';
import { suggest, wayOf } from './modes.js';
import { pick } from './next.js';

export const WAYS = [
  { how: 'learn', name: 'Learn it' }, { how: 'memorise', name: 'Memorise it' }, { how: 'revise', name: 'Revise it' }, { how: 'test', name: 'Test it' },
];
const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`;

/* null = nothing here is due, so nothing is suggested. All four still open. */
export function suggested(s, topicId, today) {
  const t = topicOf(s, topicId), v = visitsOf(s, topicId), plan = pick(s, today), card = plan?.doneTonight ? null : plan?.card;
  const ideas = ideasOf(s, topicId).map(i => { const l = ideaLight(i.id, v, today); return { id: i.id, met: l.met, slipped: l.first && l.due, due: l.due }; });
  const way = suggest({ type: t.type, ideas, visits: new Set(v.map(x => x.day)).size, testNight: !!t.sacId && card?.why === 'mock' && card.test === t.sacId });
  if (way) return way === 'add' ? 'learn' : way;
  // the plan can bring a topic back a little sooner than its own date, to fit it in before a SAC
  return card?.topic === topicId || (sacOf(s, t.sacId)?.id === card?.test && card?.why === 'look') ? wayOf(card.flow) : null;
}
export function waysInto(s, topicId, today) {
  const all = ideasOf(s, topicId), v = visitsOf(s, topicId), fresh = all.filter(i => !ideaLight(i.id, v, today).met).length, best = suggested(s, topicId, today);
  const about = {
    learn: !all.length ? 'Put in what you need to know' : fresh ? `${n(fresh, 'new idea')}, until you can say why` : 'Go back over it from the start',
    memorise: 'Notes closed, say it from memory',
    revise: 'Everything you know on a blank page',
    test: 'Like the SAC, marked at the end',
  };
  return WAYS.map(w => ({ ...w, about: about[w.how], suggested: w.how === best }));
}
