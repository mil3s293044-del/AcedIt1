/* What happens in each way of studying, as a list of steps. To change a way, change its line here.
   Each step kind is answered in session.js (STEPS) and drawn in screens/Study.jsx (SCREENS); a new
   kind needs an entry in both, and a test holds the two lists together.
   `ideas` are already chosen and in order. A step is { do, ideaId, tries?, ...anything its screen needs }. */
const learn = i => ({ do: 'learn', ideaId: i.id });
const recall = i => ({ do: 'recall', ideaId: i.id, tries: 1 });

export const FLOWS = {
  learn: ideas => [...ideas.map(learn), ...ideas.map(recall)],
  memorise: ideas => ideas.map(recall),
  revise: ideas => ideas.map(recall),
  // everything asked once, then marked together
  test: ideas => [...ideas.map(i => ({ ...recall(i), held: true })), ...ideas.map(i => ({ do: 'check', ideaId: i.id, tries: 2 }))],
  // no way was picked: a card for whatever has none, then all of it from memory
  topic: ideas => [...ideas.filter(i => !i.back).map(learn), ...ideas.map(recall)],
  mock: ideas => ideas.map(recall),
  look: ideas => ideas.map(recall),
};
