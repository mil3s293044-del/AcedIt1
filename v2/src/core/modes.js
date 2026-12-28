/* Owned by the study flow rules (design-v2/flow/plan/FOUR-FLOWS.md). Copied unmodified apart from
   this note and the export line. Change the rules there first, then copy again. */
/* What happens inside Learn it, Memorise it, Revise it, Test it and the starter check, one screen at a time.
   Plain functions, no screen code. The words and the reasons are in FOUR-FLOWS.md.

   idea: { id, name, ask, why, fresh: [question, ...] }
         ask = say it from memory, why = explain it, fresh = questions the student hasn't seen
   begin(way, ideas, { ideaState, due, slipped })  ->  s
   screenOf(s)  ->  { do, idea?, ... }             the one thing on screen
   answer(s, a) ->  s                              a is what that screen needs, anything else changes nothing
         typed answers:  { text, got }             got = 'right' | 'part' | 'no', from the AI or from the student's own check
         no answer:      { blank: true }           "Nothing comes to mind"
         read a screen:  { ok: true }
   results(s)   ->  { ideaId: 2 | 1 | 0 }          2 from memory first go, 1 after help today, 0 comes back first next time
   s.askNew = ideas missed in Test it: next time ask them a different question. s.learnFirst = sure but wrong in the starter check.
   Only 2 climbs a card. 2 and 1 light the idea tonight. An idea that was never asked isn't in results. */

const LEARN_MAX = 3, MEMORISE_MAX = 6, TEST_MAX = 8, START_MAX = 10, GAPS_MAX = 4;
const TYPED = ['guess', 'explain', 'recall', 'use', 'link', 'all', 'mend', 'question'];
const q = (d, idea, x = {}) => ({ do: d, idea, ...x });

function begin(way, ideas, o = {}) {
  const st = o.ideaState || {}, met = i => !!st[i.id], first = [...(o.slipped || []), ...(o.due || [])];
  const order = [...ideas].sort((a, b) => place(a.id) - place(b.id)); function place(id) { const k = first.indexOf(id); return k < 0 ? 99 : k; }
  const s = { way, ideas: Object.fromEntries(ideas.map(i => [i.id, i])), queue: [], at: 0, res: {}, tries: {}, said: {}, met: Object.fromEntries(ideas.map(i => [i.id, met(i)])), early: !!o.early };
  if (way === 'learn') {
    const pick = (order.some(i => !met(i)) ? order.filter(i => !met(i)) : order).slice(0, LEARN_MAX);
    for (const i of pick) s.queue.push(q('guess', i.id));
    // one new question per idea, after every explanation, so none follows straight after its own
    s.queue.push(...pick.map(i => q('use', i.id)));
  }
  if (way === 'memorise') for (const i of order.filter(met).slice(0, MEMORISE_MAX)) s.queue.push(q('recall', i.id));
  if (way === 'revise') { const m = order.filter(met); if (m.length) s.queue.push(q('all', null, { ideas: m.map(i => i.id) })); }
  if (way === 'test') { const m = order.filter(met).slice(0, TEST_MAX); if (m.length) s.queue.push(q('ready', null, { count: m.length }), ...m.map(i => q('question', i.id)), q('handin', null)); }
  if (way === 'start') { const m = ideas.slice(0, START_MAX); s.queue.push(...m.map(i => q('recall', i.id, { start: true }))); }
  return s;
}
/* nothing to do here yet: the app opens Learn it instead */
const empty = s => !s.queue.length;
const screenOf = s => s.queue[s.at] || { do: 'done' };
const progress = s => ({ done: s.at, of: s.queue.length });

function answer(s, a = {}) {
  const on = screenOf(s), T = TYPED.includes(on.do);
  if (on.do === 'done') return s;
  if (on.do === 'handin' && a.back != null) { const k = s.queue.findIndex(x => x.do === 'question' && x.idea === a.back); return k < 0 ? s : { ...s, at: k, returning: true }; }
  if (T && !a.blank && !(a.text && a.text.trim())) return s;
  if (T && !a.blank && on.do !== 'all' && on.do !== 'question' && !['right', 'part', 'no'].includes(a.got)) return s;
  if (!T && !a.ok) return s;
  const n = { ...s, res: { ...s.res }, tries: { ...s.tries }, said: { ...s.said }, queue: [...s.queue], returning: false }, id = on.idea, got = a.blank ? 'no' : a.got;
  const soon = (...x) => n.queue.splice(n.at + 1, 0, ...x), later = x => n.queue.splice(Math.min(n.queue.length, n.at + 3), 0, x);
  const set = v => { n.res[id] = v; };
  switch (on.do) {
    case 'guess':                                  // right already: skip the teaching, the new question still checks it
      if (got !== 'right') soon(q('see', id), q('explain', id)); break;
    case 'explain':
      if (got !== 'right') soon(q('marked', id, { got, hint: true }), q('mend', id, { of: 'explain' })); else soon(q('marked', id, { got })); break;
    case 'use':
      if (got === 'right') { set(n.helped?.[id] ? 1 : 2); soon(q('marked', id, { got })); }
      else soon(q('marked', id, { got, hint: true }), q('mend', id, { of: 'use' })); break;
    case 'recall':
      if (on.start) {                              // a first visit, never a climb. Sure is tapped before the answer shows
        const sure = !a.blank && !!a.sure; set(got === 'right' ? 1 : 0);
        n.start = { ...n.start, [id]: got === 'right' ? (sure ? 'knew it' : 'right, not sure') : got === 'part' ? 'close' : 'not yet' };
        if (sure && got !== 'right') n.learnFirst = [...(n.learnFirst || []), id]; soon(q('answer', id, { got })); break; }
      n.tries[id] = (n.tries[id] || 0) + 1;
      if (got === 'right') { set(n.tries[id] === 1 ? 2 : 1); soon(q('marked', id, { got })); }
      else { set(0); if (n.tries[id] < 3) later(q('recall', id, { again: true })); soon(q('answer', id, { got, last: n.tries[id] >= 3 })); } break;
    case 'all': {                                  // a.found = { ideaId: 'right' | 'named' }, anything left out is a gap
      const f = a.blank ? {} : a.found || {}, gaps = on.ideas.filter(i => f[i] !== 'right');
      for (const i of on.ideas) n.res[i] = f[i] === 'right' ? 2 : 0;
      n.found = f; const good = on.ideas.filter(i => f[i] === 'right');
      soon(q('map', null, { ideas: on.ideas, found: f }), ...gaps.slice(0, GAPS_MAX).map(i => q('recall', i, { named: f[i] === 'named' })), ...(on.ideas.length > 1 ? [q('link', null, { ideas: (good.length > 1 ? good : on.ideas).slice(0, 2) })] : []));
      for (const i of gaps) n.tries[i] = 1;        // the big page was their first go
      break;
    }
    case 'link': soon(q('marked', null, { got, link: true, hint: got !== 'right' })); break;
    case 'mend':
      if (n.way === 'test') { n.res[id] = got === 'right' ? 1 : 0; n.askNew = [...(n.askNew || []), id]; soon(q('marked', id, { got, last: got !== 'right' })); break; }
      if (on.of === 'use') set(got === 'right' ? 1 : 0);
      if (on.of === 'explain') n.helped = { ...n.helped, [id]: true };
      soon(got === 'right' ? q('marked', id, { got }) : q('answer', id, { got, last: true })); break;
    case 'question':
      n.said[id] = a.blank ? '' : a.text.trim(); n.sure = { ...n.sure, [id]: a.blank ? null : !!a.sure }; n.marks = { ...n.marks, [id]: got || 'no' };
      if (s.returning) { n.at = n.queue.findIndex(x => x.do === 'handin') - 1; } break;
    case 'handin': {                               // sure but wrong goes first: those are the surprises
      const ids = Object.keys(n.marks), miss = ids.filter(i => n.marks[i] !== 'right').sort((x, y) => (n.sure[y] ? 1 : 0) - (n.sure[x] ? 1 : 0));
      for (const i of ids) n.res[i] = n.marks[i] === 'right' ? 2 : 0;
      soon(q('score', null, { right: ids.length - miss.length, of: ids.length }), ...miss.flatMap(i => [q('marked', i, { got: n.marks[i], hint: true, said: n.said[i] }), q('mend', i, { of: 'question' })])); break;
    }
  }
  n.at++; return n;
}
const results = s => ({ ...s.res });

/* which way to suggest on a topic. t = { type, ideas: [{ id, met, slipped, due }], visits, testNight } ; null = nothing needed today */
function suggest(t) {
  const I = t.ideas; if (!I.length) return 'add';
  const met = I.filter(i => i.met);
  const slipped = met.filter(i => i.slipped).length;
  if (slipped > 1 && slipped * 2 >= met.length) return 'learn';   // half or more slipped: teach it again
  if (slipped) return 'memorise';
  if (met.length === I.length && t.testNight) return 'test';
  if (met.some(i => i.due)) return t.type !== 'facts' && met.length === I.length && t.visits % 2 === 0 ? 'revise' : 'memorise';
  return met.length < I.length ? 'learn' : null;
}
/* after the starter check: only ideas they got right count as met. marks = s.start's values for one topic.
   A first guess only: any later answer wins, through suggest(). Pass s.learnFirst to begin('learn') as slipped. */
const startWay = marks => marks.length && marks.every(m => m === 'knew it' || m === 'right, not sure') ? (marks.length > 1 && marks.every(m => m === 'knew it') ? 'revise' : marks.includes('right, not sure') ? 'memorise' : 'learn') : 'learn';
/* tonight.js names the flow; this is the way it opens */
const wayOf = flow => ({ 'Learn it, then recall it': 'learn', 'Watch one, then solve': 'learn', 'Gather, then write': 'learn', 'Blurt it': 'revise', 'Teach it': 'revise', 'Test it': 'test' })[flow] || 'memorise';
export { begin, empty, screenOf, progress, answer, results, suggest, startWay, wayOf };
