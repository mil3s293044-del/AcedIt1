/* A made-up student, so every level can be seen with something in it. Dates are set from today. */
import { addDays } from '../core/days.js';
import { addIdeas, addSac, addSubject, addTopics, blank, edit, unitIn } from '../core/model.js';
const PLAN = [
  ['Biology', [['Unit 3 SAC 1', 9, [
    ['Enzymes', [['What an active site is', 'The part of an enzyme where its substrate fits.'], ['Why high heat stops an enzyme', 'The enzyme changes shape, so the substrate no longer fits.'], ['What limits the rate', 'Once every active site is busy, more substrate makes no difference.'], ['What a cofactor does', 'It helps the enzyme work, often by sitting in the active site.']], [[9, '2210'], [6, '2222'], [1, '2222']]],
    ['Photosynthesis', [['Where the light stage happens', 'In the thylakoid membranes.'], ['What the light stage makes', 'ATP, NADPH and oxygen.'], ['What the dark stage uses', 'Carbon dioxide, ATP and NADPH.']], [[6, '220']]],
    ['Cellular respiration', [['Where glycolysis happens', ''], ['What is made without oxygen', '']], []],
    ['Biochemical pathways', [], []]]],
    ['Unit 3 SAC 2', 34, [['Immunity', [], []], ['Pathogens', [], []]]],
    ['Unit 4 SAC 1', 92, [['Natural selection', [], []], ['Human evolution', [], []]]]], []],
  ['Chemistry', [['Fuels SAC', 16, [
    ['Galvanic cells', [['Which way electrons flow', 'From the anode to the cathode, through the wire.'], ['What the salt bridge does', 'It lets ions through so the charge stays balanced.']], [[3, '22']]],
    ['Combustion', [['Complete and incomplete combustion', '']], []]]]], []],
  ['Mathematical Methods', [['Functions SAC', 22, [['The chain rule', [['When to use it', 'When one function sits inside another.']], [[8, '2'], [4, '2']]], ['Exponential equations', [], []]]]], []],
  ['English', [], [['Essay openings', [['What a contention does', 'It answers the question in one sentence.']], [[12, '2']]]]],
];
export function sample(today) {
  let s = blank(), r;
  const fill = (sub, sac, topics) => { for (const [name, ideas, days] of topics) {
    r = addTopics(s, sub, sac, name, 4); s = r.state; const topicId = r.ids[0]; if (!ideas.length) continue;
    r = addIdeas(s, topicId, ideas.map(i => i[0]).join('\n')); s = r.state; const ids = r.ids;
    ideas.forEach(([, back], k) => { if (back) s = edit(s, 'idea', ids[k], { back }); });
    for (const [ago, marks] of days) s = { ...s, visits: [...s.visits, { id: crypto.randomUUID(), topicId, sacId: null, mode: 'topic', day: addDays(today, -ago), mins: 12, results: Object.fromEntries(ids.map((i, k) => [i, +marks[k]])) }] };
  } };
  for (const [name, sacs, topics] of PLAN) {
    r = addSubject(s, name); s = r.state; const sub = r.id; fill(sub, null, topics);
    for (const [n, d, t] of sacs) { r = addSac(s, sub, n, addDays(today, d), unitIn(n) || 3); s = r.state; fill(sub, r.id, t); }
  }
  return s;
}
