/* What to ask about an idea at each step, and what a full answer says. A ready-made idea brings its own
   questions; one a student typed in has a name and, once learned, a card, so it is asked from those.
   Gives back { text, sub?, points }. */
const OWN = 'It matches what my notes say';
const has = q => typeof q === 'string' ? { q } : q;

export const pointsOf = i => i.points?.length ? i.points : i.back ? [i.back] : [];
/* step = guess | recall | explain | use | question. `fresh` picks which unseen question. */
export function askFor(i, step, fresh = 0) {
  const points = pointsOf(i).length ? pointsOf(i) : [OWN], from = q => ({ text: q.q, points: q.points?.length ? q.points : points });
  if (step === 'explain') return i.why ? from(has(i.why)) : { text: i.name, sub: 'Say why it works that way, or why it matters.', points };
  if (step === 'use' || step === 'question') {
    if (i.fresh?.length) return from(has(i.fresh[fresh % i.fresh.length]));
    if (step === 'use') return { text: i.name, sub: 'Think of an example that isn’t in your notes, and use this idea to explain it.', points };
  }
  return { text: i.ask || i.name, points };
}
