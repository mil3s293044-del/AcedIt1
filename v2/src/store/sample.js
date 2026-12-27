/* A made-up student, so every level can be seen with something in it. Dates are set from today. */
import { addDays } from '../core/days.js';
import { addIdeas, addSac, addSubject, addTopics, blank, edit, unitIn } from '../core/model.js';
import { BIO } from './sample-cards.js';
const PLAN = [
  ['Biology', [['Unit 3 SAC 1', 9, [
    ['Enzymes', BIO.enzymes, [[9, '2210'], [6, '2222'], [1, '2222']]],
    ['Photosynthesis', BIO.photosynthesis, [[6, '220']]],
    ['Cellular respiration', BIO.respiration, []],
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
    ideas.forEach(([, back, more], k) => { if (back) s = edit(s, 'idea', ids[k], { back }); if (more) s = { ...s, ideas: s.ideas.map(i => i.id === ids[k] ? { ...i, ...more } : i) }; });
    for (const [ago, marks] of days) s = { ...s, visits: [...s.visits, { id: crypto.randomUUID(), topicId, sacId: null, mode: 'topic', day: addDays(today, -ago), mins: 12, results: Object.fromEntries(ids.map((i, k) => [i, +marks[k]])) }] };
  } };
  for (const [name, sacs, topics] of PLAN) {
    r = addSubject(s, name); s = r.state; const sub = r.id; fill(sub, null, topics);
    for (const [n, d, t] of sacs) { r = addSac(s, sub, n, addDays(today, d), unitIn(n) || 3); s = r.state; fill(sub, r.id, t); }
  }
  return s;
}
