/* The ways into a topic. Four names a student already uses, each a different kind of work:
   learn     notes open, say each idea in your own words. Those words become the card
   memorise  notes closed, everything in the topic from memory
   revise    only what slipped or is fading, so it is short
   test      notes closed, every idea once, marked together at the end
   Pure: says what each holds tonight and which one to suggest. session.js turns the choice into steps. */
import { ideasOf, visitsOf } from './model.js';
import { ideaLight } from './memory.js';

export const WAYS = [
  { how: 'learn', name: 'Learn it' }, { how: 'memorise', name: 'Memorise it' }, { how: 'revise', name: 'Revise it' }, { how: 'test', name: 'Test it' },
];
const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`;

/* the ideas each way would use, before any limit on length */
export function ideasFor(s, topicId, how, today) {
  const v = visitsOf(s, topicId), all = ideasOf(s, topicId), look = i => ideaLight(i.id, v, today);
  if (how === 'learn') { const fresh = all.filter(i => !i.back); return fresh.length ? fresh : all; }
  if (how === 'revise') { const seen = all.filter(i => look(i).last), weak = seen.filter(i => { const l = look(i); return !l.days || l.fading; }); return weak.length ? weak : seen; }
  return all;
}
export function waysInto(s, topicId, today) {
  const all = ideasOf(s, topicId), v = visitsOf(s, topicId), lights = all.map(i => ideaLight(i.id, v, today));
  const fresh = all.filter(i => !i.back).length, seen = lights.filter(l => l.last).length, weak = lights.filter(l => l.last && (!l.days || l.fading)).length;
  const suggest = !all.length || fresh ? 'learn' : weak ? 'revise' : seen < all.length ? 'memorise' : 'test';
  const about = {
    learn: !all.length ? 'Put in what you need to know' : fresh ? `${n(fresh, 'idea')} to put in your own words` : 'Go back over it, notes open',
    memorise: 'Notes closed, say it from memory',
    revise: weak ? `${n(weak, 'idea')} to bring back` : seen ? 'Keep it from fading' : 'Opens once you’ve studied it',
    test: 'One try each, marked at the end',
  };
  return WAYS.map(w => ({ ...w, about: about[w.how], suggested: w.how === suggest, ready: w.how === 'learn' || !!all.length && (w.how !== 'revise' || seen > 0) }));
}
