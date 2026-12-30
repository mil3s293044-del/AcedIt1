/* Every idea climbs five stages. What happens inside Learn it, Memorise it, Revise it and Test it, one screen at a time.
   Same shape as modes.js, which this replaces for topics whose ideas have a stage. Plain functions, no screen code.
   The words and the reasons are in CLIMB.md.

   stage = the highest one passed:  0 new  1 get it  2 explain it  3 connect it  4 use it  5 keep it
   idea:   { id, name, links?: [ideaId], topic? }        its material lives with the screens. Screens say which one to show: n = 0, 1, 2 ...
   state:  { ideaId: { stage, part, keep, up, used } }   saved between sessions, comes back from stages(s)
           part = pieces of the next stages already passed (fix, link, near)   keep = later days it was right (0 or 1 at stage 4)
           up = the day number it last moved      used = how many of each kind of question it has had
           missed = the day number of the last first-go miss, cleared by a right one      jumped = got to 4 by the early question, and the stage to go back to if it misses next time (2 or 3)

   begin(way, ideas, { day, state, slipped, due, fresh, mins, see, newMax })  ->  s
           way: learn | memorise | revise | test | look (the last look) | catch (the quick one before tonight's card)
           fresh = how many new ideas a return may add (the schedule's card says)   mins = the card's minutes
           see = minutes the first explanation takes, a number or { ideaId: minutes }, 1 if left out   newMax = new ideas a Learn it may start, 3 if left out
   screenOf(s) -> { do, idea?, n?, ... }           answer(s, a) -> s     progress(s) -> { done, of }     empty(s)
   results(s)  -> { ideaId: 2 | 1 | 0 }            2 no help needed, 1 got there with help, 0 not yet
   stages(s)   -> { ideaId: { stage, part, keep, up, used, slipped } }       for the ideas touched. Hand both to schedule.after()
   s.rose = { idea, from, to } for one screen after an idea moves up, so it can be shown on the way past. No extra tap.

   what each screen needs:
     typed     { text, got: 'right' | 'part' | 'no' }  or { blank: true }      guess small explain fix link near far recall mend all question
     pick      { got: 'right' | 'no' }  or { blank: true }                     the example that fits, out of two. Asked twice (go: 1, 2), as one is right by luck half the time
     skip      { go: true | false }                "Try a harder one now?"
     reading   { ok: true }                        see other marked answer map ready score handin
     any time  { early: true }                     the quiet link: try the harder question now. Only where canSkip(s) */

const NEW_MAX = 3, BACK_MAX = 6, TEST_MAX = 8, GAPS_MAX = 4;
const TYPED = ['guess', 'small', 'explain', 'fix', 'link', 'near', 'far', 'recall', 'mend', 'all', 'question'], ASKED = [...TYPED, 'pick'];
/* minutes, a guess until real sessions are timed */
const MIN = { guess: .5, see: 1, pick: .5, small: .7, other: .7, explain: 1.5, fix: 1, link: 1, near: 1.5, far: 2, recall: 1, mend: 1, all: 4, question: 1.5, map: .5 }, minOf = d => MIN[d] ?? .3;
const NIGHT = { learn: 18, memorise: 13, revise: 13, test: 17, look: 12, catch: 3 };
const blankIdea = () => ({ stage: 0, part: [], keep: 0, up: null, missed: null, used: {} });
const stageOf = i => i.stage ?? 0;

function begin(way, ideas, o = {}) {
  const st = Object.fromEntries(ideas.map(i => [i.id, { ...blankIdea(), ...structuredClone((o.state || {})[i.id] || {}) }]));
  const slipped = (o.slipped || []).filter(i => st[i]), rank = i => slipped.includes(i.id) ? 0 : (o.due || []).includes(i.id) ? 1 : 2;
  const order = ideas.map((i, k) => [i, k]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0].id);
  const s = { way, day: o.day || 0, see: o.see ?? MIN.see, ideas: Object.fromEntries(ideas.map(i => [i.id, { id: i.id, name: i.name, links: i.links, topic: i.topic }])), st, start: structuredClone(st), queue: [], at: 0, spent: 0, budget: o.mins || NIGHT[way],
    pool: [], again: [], stuck: {}, parked: {}, helped: {}, lost: {}, touched: {}, tries: {}, tried: {}, said: {}, sure: {}, marks: {}, rose: null };
  const got = order.filter(i => st[i].stage > 0), low = [...order].sort((a, b) => st[a].stage - st[b].stage);
  if (way === 'learn') {                           // slipped ones again, then new ones, then the lowest
    s.again = slipped.filter(i => st[i].stage > 0).slice(0, NEW_MAX);
    const unseen = i => !st[i].stage && !st[i].used.guess, skip = low.filter(unseen).slice(o.newMax ?? NEW_MAX);   // the rest of the new ones wait for another night
    s.pool = [...new Set([...s.again, ...slipped, ...low.filter(i => st[i].stage < 4 && !skip.includes(i))])].slice(0, NEW_MAX);
    if (!s.pool.length) s.queue.push(...low.slice(0, NEW_MAX).map(i => q(s, 'far', i, { extra: true })));   // all of it is at stage 4 or 5: fresh practice
  }
  if (way === 'memorise') s.queue.push(...got.slice(0, BACK_MAX).map(i => q(s, 'recall', i)));
  if (way === 'revise' && got.length) s.queue.push(q(s, 'all', null, { ideas: got }));
  if ((way === 'memorise' || way === 'revise') && got.length) { const none = order.filter(i => !st[i].stage), again = none.filter(i => slipped.includes(i)); s.pool = [...got, ...again, ...none.filter(i => !again.includes(i)).slice(0, o.fresh || 0)]; }   // got none of the way last time: another try
  if (way === 'test' || way === 'look') {          // closest to proving it first: stage 4, then 3, then 5, then the rest
    const m = spread(s, got.map((i, k) => [i, k]).sort((a, b) => near5(st[a[0]]) - near5(st[b[0]]) || a[1] - b[1]).map(x => x[0])).slice(0, way === 'test' ? TEST_MAX : Math.min(TEST_MAX, Math.floor(s.budget / 1.8)));
    if (m.length) s.queue.push(...(way === 'test' ? [q(s, 'ready', null, { count: m.length })] : []), ...m.map(i => q(s, 'question', i)), ...(way === 'test' ? [q(s, 'handin')] : []));
  }
  if (way === 'catch') for (const i of order) { if (st[i].stage) s.queue.push(q(s, 'recall', i, { quick: true })); else s.queue.push(...teach(s, i), q(s, 'pick', i, { of: 1, go: 1 })); }
  return fill(s);
}
const near5 = x => x.stage === 4 ? 0 : x.stage === 3 ? 1 : x.stage === 5 ? 2 : 3;
/* mixed: one from every topic before a second from any, so no topic is left out */
function spread(s, l) { const seen = {}; return l.map((i, k) => { const t = s.ideas[i].topic; return [i, t == null ? 0 : (seen[t] = (seen[t] ?? -1) + 1), k]; }).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]); }
/* a screen. n = which question of that kind, so the same one isn't asked twice until they run out */
function q(s, d, id = null, x = {}) {
  const o = { do: d, ...(id != null ? { idea: id } : {}), ...x };
  if (id != null && (ASKED.includes(d) || d === 'see' || d === 'other') && d !== 'mend') { const u = s.st[id].used; o.n = u[d] || 0; u[d] = o.n + 1; }
  return o;
}
/* the first explanation. If they've had it, a smaller question, and a short second explanation only if that one misses too */
const teach = (s, id) => [s.st[id].used.see ? q(s, 'small', id) : q(s, 'see', id)];
const partner = (s, id) => { const m = Object.keys(s.st).filter(x => x !== id && s.st[x].stage > 0 && !s.stuck[x]), l = (s.ideas[id].links || []).filter(x => m.includes(x)), from = l.length ? l : m; return from.length ? from[(s.st[id].used.link || 0) % from.length] : null; };
const alone = s => Object.keys(s.st).length < 2;   // nothing to link it to

/* the next step up for one idea. After stage 2, connecting comes first but never blocks using it:
   if the mistake or the link won't come tonight it's parked and the question they've seen something like opens anyway */
function step(s, id) {
  const x = s.st[id], todo = p => !x.part.includes(p) && !(s.parked[id] || []).includes(p);
  if (s.again.includes(id)) return 'back';
  if (x.stage === 0) return x.used.guess ? 'pick' : 'guess';
  if (x.stage === 1) return 'explain';
  if (x.stage === 2 && todo('fix')) return 'fix';
  if (x.stage === 2 && todo('link') && partner(s, id)) return 'link';
  return x.stage > 3 ? null : x.part.includes('near') ? 'far' : 'near';
}
const COST = { back: 2.5, pick: 2, guess: 1.5, explain: 1.8, fix: 1.3, link: 1.3, near: 1.8, far: 2.3 };
const seeOf = (s, id) => typeof s.see === 'number' ? s.see : s.see[id] ?? MIN.see;
const cost = (s, id) => { const d = step(s, id); return (COST[d] || 0) + (d === 'guess' ? seeOf(s, id) : 0); };
function open(s, id) {
  const d = step(s, id);
  if (d === 'back') return [...teach(s, id), q(s, 'explain', id, { of: 2, back: true })];
  if (d === 'pick') return [...teach(s, id), q(s, 'pick', id, { of: 1, go: 1 })];
  if (d === 'link') return [q(s, 'link', id, { of: 3, with: partner(s, id) })];
  return d ? [q(s, d, id, { of: { guess: 1, explain: 2, fix: 3, near: 4, far: 4 }[d] })] : [];
}
/* when the queue runs out, the lowest idea takes its next step, while there's time.
   A new idea only starts if there's time to get every idea already started to stage 2 */
function fill(s) {
  if (s.at < s.queue.length) return s;
  const left = s.budget - s.spent, pend = id => s.st[id].stage < 2 && s.st[id].used.guess;
  const can = s.pool.filter(id => !s.stuck[id] && !s.lost[id] && (s.again.includes(id) || s.st[id].stage < 4) && step(s, id));
  const last = s.queue.at(-1)?.idea, half = id => s.st[id].part.length ? 0 : 1;
  can.sort((a, b) => (s.again.includes(b) ? 1 : 0) - (s.again.includes(a) ? 1 : 0) || s.st[a].stage - s.st[b].stage || (a === last ? 1 : 0) - (b === last ? 1 : 0) || half(a) - half(b));
  for (const id of can) {
    const started = Object.keys(s.touched).length > 0, brandNew = s.st[id].stage === 0 && !s.st[id].used.guess;
    const owed = brandNew ? 1.8 + can.filter(x => x !== id && pend(x)).reduce((n, x) => n + cost(s, x) + (s.st[x].stage ? 0 : 1.8), 0) : 0;
    if (started && cost(s, id) + owed > left) continue;
    const b = open(s, id); if (b.length) { s.queue.push(...b); return s; }
  }
  return s;
}
const empty = s => !s.queue.length;
const screenOf = s => s.queue[s.at] || { do: 'done' };
/* the quiet link. Never on a question they're already part way through getting help with */
const canSkip = s => { const o = screenOf(s), x = s.st[o.idea]; return !!x && ['see', 'pick', 'explain', 'fix', 'link', 'near'].includes(o.do) && !o.back && x.stage < 4 && !s.tried[o.idea] && ['learn', 'memorise', 'revise'].includes(s.way); };

/* moving up, half a stage or a whole one */
function rise(n, id, to) { const x = n.st[id]; if (to <= x.stage) return; n.rose = { idea: id, from: x.stage, to }; Object.assign(x, { stage: to, part: [], keep: 0, up: n.day, missed: null, jumped: 0 }); }
function half(n, id, p) {
  const x = n.st[id]; if (x.stage !== 2 && !(p === 'near' && x.stage === 3)) return;
  if (!x.part.includes(p)) x.part.push(p);
  if (x.stage === 2 && x.part.includes('fix') && (x.part.includes('link') || alone(n))) { const near = x.part.includes('near'); rise(n, id, 3); if (near) x.part = ['near']; }
}
/* gone on a later day. The first miss takes nothing away: it's rebuilt tonight and asked a new way next visit.
   A second miss in a row, on another day, takes one stage. One that jumped to 4 goes back to where it was, 2 at least, on its first miss */
function miss(n, id) {
  const x = n.st[id]; n.lost[id] = true; if (x.up === n.day || x.missed === n.day) return;
  const to = x.jumped ? x.jumped : x.missed != null ? Math.max(1, x.stage - 1) : x.stage;
  if (to < x.stage) Object.assign(x, { stage: to, part: [], keep: 0, up: n.day, jumped: 0, missed: null }); else x.missed = n.day;
}
const held = (n, id) => { const x = n.st[id]; if (x.missed !== n.day) x.missed = null; };
/* right first go on an exam-style question. One right answer a day counts */
function proved(n, id) { const x = n.st[id]; held(n, id); if (x.stage < 4) return rise(n, id, 4); if (x.up === n.day) return; x.up = n.day; x.jumped = 0; if (x.stage === 4 && ++x.keep >= 2) { n.rose = { idea: id, from: 4, to: 5 }; x.stage = 5; } }

function answer(s, a = {}) {
  const on = screenOf(s), d = on.do;
  if (d === 'done') return s;
  if (a.early) { if (!canSkip(s)) return s; }
  else if (d === 'handin' && a.back != null) { const k = s.queue.findIndex(x => x.do === 'question' && x.idea === a.back); return k < 0 ? s : { ...s, at: k, returning: true, rose: null }; }
  else if (d === 'skip') { if (typeof a.go !== 'boolean') return s; }
  else if (d === 'pick') { if (!a.blank && !['right', 'no'].includes(a.got)) return s; }
  else if (TYPED.includes(d)) { if (!a.blank && !(a.text && a.text.trim())) return s; if (!a.blank && d !== 'all' && d !== 'question' && !['right', 'part', 'no'].includes(a.got)) return s; }
  else if (!a.ok) return s;
  const n = structuredClone(s), id = on.idea, got = a.blank ? 'no' : a.got, ok = got === 'right', x = id != null ? n.st[id] : null;
  n.rose = null; n.returning = false; if (!s.returning) n.spent += d === 'see' ? seeOf(s, id) : minOf(d);
  const soon = (...z) => n.queue.splice(n.at + 1, 0, ...z), later = z => n.queue.splice(Math.min(n.queue.length, n.at + 3), 0, z);
  const say = (o = {}) => q(n, 'marked', id, { got, ...o }), show = o => q(n, 'answer', id, { got, last: true, ...o }), stop = () => { n.stuck[id] = true; }, park = p => { (n.parked[id] = n.parked[id] || []).push(p); soon(show()); };
  if (id != null && ASKED.includes(d) && d !== 'guess' && d !== 'small') n.touched[id] = true;
  if (a.early) { n.tried[id] = true; n.queue.length = n.at + 1; soon(q(n, 'far', id, { early: true })); n.at++; return n; }
  switch (d) {
    case 'guess': if (ok && !n.tried[id]) soon(q(n, 'skip', id)); else soon(...teach(n, id), q(n, 'pick', id, { of: 1, go: 1 })); break;
    case 'small': n.helped[id] = true; soon(ok ? say({ small: true }) : q(n, 'other', id)); break;
    case 'skip': if (a.go) { n.tried[id] = true; soon(q(n, 'far', id, { early: true })); } else if (!x.stage) soon(q(n, 'pick', id, { of: 1, go: 1 })); break;
    case 'pick':
      if (ok) on.go === 1 ? soon(q(n, 'pick', id, { of: 1, go: 2, again: on.again })) : rise(n, id, 1); else if (!on.again) { n.helped[id] = true; soon(...teach(n, id), q(n, 'pick', id, { of: 1, go: 1, again: true })); } else { stop(); soon(show()); } break;
    case 'explain':
      if (ok) { soon(say()); on.back ? backAgain(n, id) : rise(n, id, 2); }
      else if (!on.again) { n.helped[id] = true; got === 'part' ? soon(say({ hint: true }), q(n, 'mend', id, { of: 'explain', back: on.back })) : soon(...teach(n, id), q(n, 'explain', id, { of: 2, again: true, back: on.back })); }
      else fail(); break;
    case 'fix':
      if (ok) { half(n, id, 'fix'); soon(say()); } else if (!on.again) { n.helped[id] = true; soon(...teach(n, id), q(n, 'fix', id, { of: 3, again: true })); } else park('fix'); break;
    case 'link':
      if (on.join) { for (const i of on.ideas) if (ok) half(n, i, 'link'); soon(q(n, 'marked', null, { got, link: true, hint: !ok })); break; }
      if (ok) { half(n, id, 'link'); soon(say({ link: true })); } else { n.helped[id] = true; soon(say({ link: true, hint: true }), q(n, 'mend', id, { of: 'link', with: on.with })); } break;
    case 'near':
      if (ok) { half(n, id, 'near'); soon(say()); } else if (!on.again) { n.helped[id] = true; soon(say({ hint: true }), q(n, 'near', id, { of: 4, again: true })); } else fail(); break;
    case 'far':
      if (on.extra) { if (!ok) n.helped[id] = true; soon(ok ? say() : show()); break; }
      if (ok) { const from = x.stage; rise(n, id, 4); if (on.early) x.jumped = Math.max(2, from); soon(say()); }
      else if (on.early) soon(say({ early: true }));  // no harm done: the climb carries on from where it was
      else if (!on.again) { n.helped[id] = true; soon(say(), ...teach(n, id), q(n, 'far', id, { of: 4, again: true })); } else fail(); break;
    case 'recall':
      n.tries[id] = (n.tries[id] || 0) + 1;
      if (ok) { if (n.tries[id] === 1) held(n, id); soon(say(), ...offer(n, id)); } else { if (n.tries[id] === 1) miss(n, id); const last = n.tries[id] >= (on.quick ? 2 : 3); if (last) stop(); else later(q(n, 'recall', id, { again: true, quick: on.quick })); soon(show({ last })); } break;
    case 'all': {                                  // a.found = { ideaId: 'right' | 'named' }
      const f = a.blank ? {} : a.found || {}, gaps = on.ideas.filter(i => f[i] !== 'right'), good = on.ideas.filter(i => f[i] === 'right');
      for (const i of on.ideas) n.touched[i] = true; for (const i of gaps) { n.tries[i] = 1; miss(n, i); } for (const i of good) held(n, i);
      const pair = [...good].sort((p, r) => wants(n, r) - wants(n, p)).slice(0, 2);
      soon(q(n, 'map', null, { ideas: on.ideas, found: f }), ...gaps.slice(0, GAPS_MAX).map(i => q(n, 'recall', i, { named: f[i] === 'named' })), ...(pair.length > 1 ? [{ do: 'link', ideas: pair, join: true }] : []));
      for (const i of gaps.slice(GAPS_MAX)) n.stuck[i] = true; break;
    }
    case 'mend':
      if (on.of === 'question') { if (!ok) stop(); soon(say({ last: !ok })); break; }
      if (!ok) { on.of === 'link' ? park('link') : fail(); break; }
      soon(say()); if (on.of === 'explain') on.back ? backAgain(n, id) : rise(n, id, 2); if (on.of === 'link') half(n, id, 'link'); break;
    case 'question':
      n.said[id] = a.blank ? '' : a.text.trim(); n.sure[id] = a.blank ? null : !!a.sure; n.marks[id] = got || 'no';
      if (n.way === 'look') { if (ok) { proved(n, id); soon(say()); } else { miss(n, id); soon(say({ hint: true }), q(n, 'mend', id, { of: 'question' })); } break; }
      if (s.returning) n.at = n.queue.findIndex(z => z.do === 'handin') - 1; break;
    case 'handin': {                               // sure but wrong goes first
      const ids = n.queue.filter(z => z.do === 'question').map(z => z.idea), bad = ids.filter(i => n.marks[i] !== 'right').sort((p, r) => (n.sure[r] ? 1 : 0) - (n.sure[p] ? 1 : 0)), rose = [];
      n.was = structuredClone(n.st);
      for (const i of ids) if (n.marks[i] === 'right') { n.rose = null; proved(n, i); if (n.rose) rose.push(n.rose); } else miss(n, i);
      n.rose = null; soon(q(n, 'score', null, { right: ids.length - bad.length, of: ids.length, rose }), ...bad.flatMap(i => [q(n, 'marked', i, { got: n.marks[i], hint: true, said: n.said[i] }), q(n, 'mend', i, { of: 'question' })])); break;
    }
  }
  function fail() { stop(); if (on.back) { n.again = n.again.filter(i => i !== id); miss(n, id); } soon(show()); }
  n.at++; return fill(n);
}
const wants = (n, i) => n.st[i].stage === 2 && !n.st[i].part.includes('link') ? 1 : 0;
/* came back right first go on a later day: ready to try using it, connected or not. Two a night at most, and never in time a new idea needs */
const OFFERS = 2;
function offer(n, id) { const x = n.st[id]; if (n.way !== 'memorise' || n.tries[id] !== 1 || n.tried[id] || x.stage < 2 || x.stage > 3 || (n.offers || 0) >= OFFERS || n.spent + 2.6 * (1 + (n.offers || 0)) + 1.3 * n.queue.slice(n.at + 1).filter(z => z.do === 'recall').length + n.pool.reduce((m, i) => m + (n.st[i].stage ? 0 : cost(n, i) + 1.8), 0) > n.budget) return []; n.offers = (n.offers || 0) + 1; return [q(n, 'skip', id)]; }
function backAgain(n, id) { n.again = n.again.filter(i => i !== id); delete n.lost[id]; if (n.st[id].stage < 2) rise(n, id, 2); }

/* a test answer that was marked too low and now has every mark: as if it had been right when it was handed in */
function recount(s, id) {
  const n = structuredClone(s), mine = z => z.idea === id && (z.do === 'marked' || z.do === 'mend');
  n.st[id] = structuredClone(s.was[id]); delete n.lost[id]; n.marks[id] = 'right'; n.rose = null; proved(n, id);
  n.queue = [...n.queue.slice(0, n.at), { do: 'marked', idea: id, got: 'right' }, ...n.queue.slice(n.at).filter(z => !mine(z))]; return n;
}

const results = s => Object.fromEntries(Object.keys(s.touched).map(i => [i, s.stuck[i] ? 0 : s.helped[i] || s.lost[i] ? 1 : 2]));
/* slipped = comes back as a quick catch next study night: something they had is gone, or the first two stages wouldn't stick.
   Stuck on stage 3 or 4 is just where the climb is up to, so it waits for the topic's next date */
const stages = s => Object.fromEntries(Object.keys(s.touched).map(i => [i, { ...structuredClone(s.st[i]), slipped: !!s.lost[i] || (!!s.stuck[i] && s.st[i].stage < 2) }]));
/* how far through, if the rest goes right */
function progress(s) { let n = s, k = 0; while (screenOf(n).do !== 'done' && k++ < 80) { const o = screenOf(n); n = answer(n, { text: 'x', got: 'right', ok: true, go: false, found: o.do === 'all' ? Object.fromEntries(o.ideas.map(i => [i, 'right'])) : undefined }); } return { done: s.at, of: s.at + k }; }

/* which way to suggest. t = { type, visits, testNight, ideas: [{ stage, slipped, due }] }; null = nothing needed today */
function suggest(t) {
  const I = t.ideas; if (!I.length) return 'add';
  const got = I.filter(i => stageOf(i) > 0), slip = got.filter(i => i.slipped).length;
  if (!got.length || (slip > 1 && slip * 2 >= got.length)) return 'learn';
  if (slip) return 'memorise';
  if (t.testNight && got.length === I.length) return 'test';
  if (got.some(i => i.due)) return I.every(i => stageOf(i) >= 4) ? 'test' : t.type !== 'facts' && got.length === I.length && t.visits % 2 === 0 ? 'revise' : 'memorise';
  return I.some(i => stageOf(i) < 4) ? 'learn' : null;
}
export { begin, empty, screenOf, canSkip, progress, answer, recount, results, stages, suggest, MIN };
