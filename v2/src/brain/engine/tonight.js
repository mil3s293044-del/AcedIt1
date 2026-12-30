/* How the app decides what a student studies tonight, and every session after it.
   Plain functions, no screen code. Days are whole numbers, 0 = today.

   tests:  [{id, name, day|null}]                     day = the SAC, null = no date yet
   topics: [{id, test, name, type, taught, shaky, seen, last, missed, right, of}]
           type: facts | ideas | solve | write        right/of = last time's score
   nights: [0..6] weekdays that suit (0 = Sunday)      today = weekday of day 0
   mins:   how long a night is                         off = days the student crossed out
   date = optional, day number to words, so reasons name a date and never count down
   extra = single days added, such as a spare night being used                                */

const FIRST = { facts: 14, ideas: 18, solve: 19, write: 23 };   // minutes, from the flow sample
const BACK  = { facts: 10, ideas: 13, solve: 13, write: 19 };
const TEST_MIN = 17, LOOK = 12;
const FULL = 3;                                                 // a first visit and two returns; the last look is the third return
const OPEN_GAPS = [2, 4, 6, 14];                                // waits when there is no SAC date
const RETRY = 1;                                                // a topic that slipped comes back next study night

/* fresh (optional) = ideas not met yet. A first visit takes three, a return takes up to two more
   at 5 minutes each, only one when nights are short */
const FIRST_IDEAS = 3, MORE_IDEAS = 2, IDEA_MIN = 5;
/* a topic with full lessons: see = minutes one lesson takes, newMax = new ideas a night (2 if left out), met = ideas met so far.
   Its new ideas are spread over several visits, each opening with a question on the ones already met */
const RECALL = 1.3, AROUND = 3.3, RECALLS = 6;                  // around a lesson: the guess, two picks and saying why
const lessonLen = (t, k) => Math.ceil(RECALL * Math.min(RECALLS, t.met || 0) + k * (AROUND + t.see));
function lessonTakes(t) { let k = Math.min(t.fresh || 0, t.newMax ?? 2); while (k > 1 && t.night && lessonLen(t, k) > t.night) k--; return k; }
/* visits still needed to meet every idea */
function lessonsLeft(t) { let n = 0, q = { ...t }; while (q.fresh > 0 && n < 40) { const k = lessonTakes(q); q = { ...q, fresh: q.fresh - k, met: (q.met || 0) + k }; n++; } return n; }
/* the same count for a topic with short explanations */
function ideasLeft(t) { let n = 0, q = { ...t }; while (q.fresh > 0 && n < 40) { q = { ...q, fresh: q.fresh - takes(q), seen: q.seen + 1 }; n++; } return n; }
const takes = t => t.see ? lessonTakes(t) : Math.min(t.fresh || 0, !t.seen ? FIRST_IDEAS : t.night && BACK[t.type] + MORE_IDEAS * IDEA_MIN > t.night ? 1 : MORE_IDEAS);
const len = t => t.see && t.fresh ? lessonLen(t, lessonTakes(t)) : (t.seen ? BACK : FIRST)[t.type] + (t.seen ? IDEA_MIN * takes(t) : 0);
const weekday = (d, today) => (((today + d) % 7) + 7) % 7;
const isNight = (d, s) => (s.nights.includes(weekday(d, s.today)) || (s.extra || []).includes(d)) && !(s.off || []).includes(d);
function nightsBetween(a, b, s) { let n = 0; for (let d = a; d < b; d++) if (isNight(d, s)) n++; return n; }

/* which way of studying suits this visit */
function flowFor(t) {
  if (t.type === 'solve') return !t.seen || t.slipped ? 'Watch one, then solve' : 'Solve it alone';
  if (t.type === 'write') return !t.seen ? 'Gather, then write' : 'Write one paragraph';
  if (!t.seen || t.slipped) return 'Learn it, then recall it';
  if (t.type === 'facts') return 'Quick recall';
  return t.seen % 2 ? 'Quick recall' : 'Blurt it';              // first return is question cards, the second a blank page
}

/* the day a topic is due back: share the days left evenly, never more than 14 */
function dueDay(t, want, end) {
  if (t.pin != null) return t.pin;                              // the student picked this date
  if (!t.seen) return 0;
  if (t.missed) return t.last + RETRY;
  if (end == null) return t.last + OPEN_GAPS[Math.min(t.seen, 4) - 1];
  return t.last + Math.max(1, Math.min(14, Math.floor((end - t.last) / (Math.max(0, want - t.seen) + 1))));
}

/* the last study night before a SAC is a last look at every topic; the one before that is a practice test */
function fixed(s, noMock = []) {
  const at = {}, room = {}, put = (d, c) => { (at[d] = at[d] || []).push(c); room[d] = (room[d] ?? s.mins) - c.mins; };
  const look = {};
  for (const x of s.tests.filter(x => x.day > 0).sort((a, b) => a.day - b.day)) {
    const T = s.topics.filter(t => t.test === x.id && t.taught !== false); if (!T.length) continue;
    const ns = []; for (let d = 0; d < x.day; d++) if (isNight(d, s)) ns.push(d);
    const free = m => ns.filter(d => !at[d] || room[d] >= m);
    const l = free(LOOK).pop() ?? ns[ns.length - 1]; if (l == null) continue;
    look[x.id] = l; put(l, { day: l, test: x.id, name: T.length > 1 ? 'Every topic' : T[0].name, flow: 'Last look', mins: LOOK, why: 'look' });
    // a night the student picked for a topic is theirs: the practice test takes an earlier one
    const before = free(TEST_MIN).filter(d => d < l && !s.topics.some(t => t.pin === d)).pop();
    if (T.length > 1 && !x.mockDone && !noMock.includes(x.id) && before != null && (ns.filter(d => d <= l).length >= 4 || T.every(t => t.seen)))   // every topic met: it still happens as the SAC gets close
      put(before, { day: before, test: x.id, name: 'Every topic, mixed', flow: 'Test it', mins: TEST_MIN, why: 'mock' });
  }
  return { at, look };
}

/* lay out every night with a given number of visits per topic */
function layOut(s, want, horizon, fix, full, need) {
  const tests = Object.fromEntries(s.tests.map(x => [x.id, x])), T = s.topics.map(t => ({ ...t, night: s.mins })), out = [];
  const end = t => tests[t.test].day == null ? null : fix.look[t.test];
  const load = (x, d) => { if (x.day == null) return 0; const n = nightsBetween(d, fix.look[x.id] ?? 0, s); let m = 0;
    for (const t of T) if (t.test === x.id && t.taught !== false) for (let k = t.seen; k < want[t.id]; k++) m += t.see && k < need[t.id] ? Math.min(s.mins, 2 * (AROUND + t.see) + RECALL * 3) : (k ? BACK : FIRST)[t.type];
    return m / (s.mins * Math.max(.5, n)); };
  for (let d = 0; d < horizon; d++) {
    if (!isNight(d, s)) continue;
    const cards = [...(fix.at[d] || [])], done = new Set(); let room = s.mins - cards.reduce((n, c) => n + c.mins, 0), fresh = 0;
    while (cards.length < 2) {
      const c = T.filter(t => t.taught !== false && !done.has(t.id) && t.seen < want[t.id] && (!t.seen || d > t.last) && (t.pin == null || d >= t.pin))
        .filter(t => end(t) === null || (end(t) != null && d < end(t)))
        .map(t => ({ t, x: tests[t.test], due: dueDay(t, want[t.id], end(t)), load: load(tests[t.test], d),
          waits: !!(t.see && t.seen && t.fresh) && T.some(u => u !== t && u.test === t.test && u.taught !== false && !u.seen && want[u.id] > 0) }))
        // when nights are short a topic may come back a little early, but never before two days
        .filter(o => !o.t.seen || d >= o.due || (!full && d - o.t.last >= 2))
        .sort((a, b) => rank(b, d) - rank(a, d) || (a.x.day ?? 999) - (b.x.day ?? 999) || a.due - b.due || (b.t.shaky ? 1 : 0) - (a.t.shaky ? 1 : 0) || a.t.order - b.t.order);
      const o = (!cards.length && c[0] && c[0].t.pin != null && c[0]) || c.find(o => len(o.t) <= room && !(cards.length && !o.t.seen && fresh)) || (cards.length ? null : c[0]);
      if (!o) break;
      const t = o.t;
      cards.push({ day: d, test: t.test, topic: t.id, name: t.name, flow: flowFor(t), visit: t.seen + 1, of: want[t.id], mins: len(t),
        ...(t.fresh != null ? { fresh: takes(t) } : {}),
        why: t.pin != null ? 'picked' : t.missed ? 'missed' : t.seen ? 'due' : o.load >= .9 && s.tests.length > 1 ? 'tight' : t.shaky ? 'shaky' : 'new' });
      room -= len(t); done.add(t.id); if (!t.seen) fresh++;
      if (t.fresh) { const k = takes(t); t.fresh -= k; if (t.see) t.met = (t.met || 0) + k; }
      t.pin = null; t.seen++; t.last = d; t.missed = false; t.slipped = false;
    }
    if (cards.length) out.push({ day: d, cards });
  }
  return { out, short: T.filter(t => t.taught !== false && end(t) !== null && t.seen < want[t.id]) };
}
/* order for tonight: slipped, then the SAC with the least room, then what is due back, then new.
   A topic's next lessons wait until every other topic for that SAC has had its first visit */
function rank(o, d) {
  return (o.t.pin != null ? 2000 : 0) + (o.t.missed ? 1000 : 0) + (o.t.seen && d < o.due ? -500 : 0) + Math.round(Math.min(o.load, 2) * 5) * 20 + (o.t.seen && d >= o.due && !o.waits ? 30 : 0) - (o.x.day == null ? 50 : 0);
}

/* when there isn't room for everything, visits come off the topics you know best first */
function plan(s, skip) {
  s = { mins: 25, off: [], today: 1, ...s, topics: s.topics.map((t, i) => ({ seen: 0, last: null, order: i, ...t })) };
  const horizon = Math.max(28, ...s.tests.map(x => x.day || 0));
  const want = {}, full = {}, need = {}, dated = t => s.tests.find(x => x.id === t.test).day != null;
  const fix = fixed(s, skip);
  const lessonsAbout = s.topics.some(t => t.see);               // topics that carry new ideas compete on equal terms once one of them has full lessons
  for (const t of s.topics) need[t.id] = t.see ? t.fresh ? t.seen + lessonsLeft({ ...t, night: s.mins }) : t.lessons || 1 : lessonsAbout && t.fresh ? t.seen + ideasLeft({ ...t, night: s.mins }) : 1;
  for (const t of s.topics) want[t.id] = full[t.id] = Math.max(FULL - 1 + need[t.id] + (dated(t) ? 0 : 1), t.seen + (t.missed || t.pin != null ? 1 : 0));
  const strength = t => (t.seen ? 2 : 0) + (t.of ? t.right / t.of : 0) - (t.shaky ? 1 : 0) - (t.missed ? 1 : 0);
  let r = layOut(s, want, horizon, fix, true, need), guard = 0;
  // a picked night with no room (the last look's night, or later) is let go, so it can't push other topics out
  const stuck = r.short.filter(t => t.pin != null).map(t => t.id);
  if (stuck.length) for (const m of [...s.tests.map(x => [x.id]), s.tests.map(x => x.id)]) {   // a practice test gives way first
    const no = [...(skip || []), ...m];
    if (m.some(id => !(skip || []).includes(id)) && !layOut(s, want, horizon, fixed(s, no), true, need).short.some(t => t.pin != null)) return plan(s, no);
  }
  if (stuck.length) return plan({ ...s, topics: s.topics.map(t => stuck.includes(t.id) ? { ...t, pin: null } : t) }, skip);
  while (r.short.length && guard++ < 400) {
    const day = Math.max(...r.short.map(t => s.tests.find(x => x.id === t.test).day));
    const pool = s.topics.filter(t => t.taught !== false && want[t.id] > t.seen + (t.pin != null ? 1 : 0) && (s.tests.find(x => x.id === t.test).day ?? 999) <= day);
    if (!pool.length) break;
    // returns go first, then visits that only bring more new ideas, and a topic's first visit last of all
    const spare = t => Math.max(0, want[t.id] - need[t.id]), later = t => want[t.id] > 1 ? 1 : 0;
    pool.sort((a, b) => spare(b) - spare(a) || (lessonsAbout ? later(b) - later(a) || want[b.id] - want[a.id] : 0) || strength(b) - strength(a) || b.order - a.order);
    want[pool[0].id]--; r = layOut(s, want, horizon, fix, false, need);
  }
  // learning comes before a practice test: if a topic hasn't been met by then, the practice test goes
  const met = new Set(s.topics.filter(t => t.seen).map(t => t.id));
  for (const n of r.out) for (const c of n.cards) {
    if (c.why === 'mock' && s.topics.some(t => t.test === c.test && t.taught !== false && !met.has(t.id))) return plan(s, [...(skip || []), c.test]);
    if (c.topic) met.add(c.topic);
  }
  const cut = s.topics.filter(t => t.taught !== false && want[t.id] < full[t.id]).map(t => ({ topic: t.id, name: t.name, test: t.test, visits: want[t.id] }));
  return { nights: r.out, cut, missing: cut.filter(c => c.visits === 0), s };
}

/* tonight's card, one sentence of reason, and two other picks that are really different */
function tonight(s) {
  const p = plan({ ...s, off: (s.off || []).filter(d => d !== 0) }), n = p.nights.find(x => x.day === 0);
  const next = p.nights[0], src = n || next;
  if (!src) return { card: null, others: [], plan: p };
  const card = src.cards[0], others = [];
  const add = (t, label) => { if (t && t.id !== card.topic && !others.some(o => o.topic === t.id)) others.push({ topic: t.id, name: t.name, test: t.test, flow: flowFor(t), mins: len(t), label }); };
  const T = p.s.topics.filter(t => t.taught !== false && !(t.seen && t.last === 0));
  const soon = id => p.s.tests.find(x => x.id === id).day ?? 999, ok = t => soon(t.test) > 0;
  const when = id => (p.nights.find(x => x.cards.some(c => c.topic === id)) || { day: 999 }).day;
  const by = (f) => T.filter(ok).filter(f).sort((a, b) => when(a.id) - when(b.id) || soon(a.test) - soon(b.test) || a.order - b.order)[0];
  add(by(t => t.test !== card.test && t.id !== card.topic), 'A different subject');
  add(T.filter(ok).filter(t => t.id !== card.topic && !others.some(o => o.topic === t.id) && len(t) < card.mins).sort((a, b) => len(a) - len(b) || when(a.id) - when(b.id))[0], 'A shorter one');
  add(by(t => t.id !== card.topic && !others.some(o => o.topic === t.id)), 'Next on your road');
  return { card, second: src.cards[1] || null, tonightIsOff: !n, others: others.slice(0, 2), plan: p };
}
/* ---------- wording ---------- */
/* a date, not a countdown, whenever the app can say one */
const inDays = (n, s, from = 0) => n <= 0 ? 'today' : n === 1 ? 'tomorrow' : s && s.date ? `on ${s.date(from + n)}` : `in ${n} days`;
const ago = n => n === 1 ? 'last night' : `${n} days ago`;
/* one sentence: why this card, tonight. It only ever says things the app can point to. */
function reason(c, s) {
  const x = s.tests.find(x => x.id === c.test), t = s.topics.find(t => t.id === c.topic) || {}, sac = x.day == null ? null : `${x.name} is ${inDays(x.day - c.day, s, c.day)}`;
  const last = t.last == null || c.day !== 0 ? null : ago(-t.last);
  switch (c.why) {
    case 'look': return c.name !== 'Every topic' ? `${sac}, so tonight is one last go at it.` : `${sac}, so tonight is one question on every topic.`;
    case 'mock': return `${sac} and you've met every topic, so tonight you mix them.`;
    case 'picked': return 'You picked this night for it.';
    case 'missed': return last ? `One part slipped ${last}. A quick second go is the best use of tonight.` : 'One part slipped last time, so it comes straight back.';
    case 'due': return last ? `You last did this ${last}. Recalling it now helps it stay.` : `It's been long enough to test what stayed.`;
    case 'tight': return `${sac}, and it has the least room in your week.`;
    case 'shaky': return sac ? `You said this one's shaky, and ${sac}.` : `You said this one's shaky, so it goes first.`;
    default: return sac ? `${sac} and this one's still new.` : `It's what your class is on now.`;
  }
}
/* tonight's goal: something you can do by the end, never minutes or a score */
function goal(c, s) {
  const t = s.topics.find(t => t.id === c.topic) || {}, n = t.name || '';
  if (c.why === 'look') return c.name !== 'Every topic' ? `Have one last go at ${c.name}, notes closed.` : 'Have one go at every topic, notes closed.';
  if (c.why === 'mock') return 'Sit a mixed set like it\'s the real thing.';
  return { facts: `Get ${n} right from memory.`, ideas: `Explain ${n} with your notes closed.`, solve: `Solve ${n} with nothing shown.`, write: `Write one paragraph on ${n} that meets its goal.` }[t.type];
}
/* with four or more nights chosen, one is a spare as long as the road still fits without it.
   Sleeping in on the spare is never a miss; a missed night slides onto it first */
function withSpare(s) {
  const all = plan(s), size = p => p.cut.length ? p.cut.reduce((n, c) => n + c.visits, 0) : 1e9;
  if (s.nights.length < 4) return { spare: null, plan: all, s };
  for (const n of [...s.nights].sort((a, b) => ((a - s.today + 7) % 7) - ((b - s.today + 7) % 7)).reverse()) {
    if (n === s.today) continue;
    const q = { ...s, nights: s.nights.filter(x => x !== n) }, p = plan(q);
    if (p.cut.length <= all.cut.length && size(p) >= size(all)) return { spare: n, plan: p, s: q };
  }
  return { spare: null, plan: all, s };
}
/* what changed, said plainly, when nights run short */
function cutLine(p) {
  if (!p.cut.length) return '';
  const zero = p.cut.filter(c => !c.visits);
  if (zero.length) return `There isn't a night for ${zero.map(c => c.name).join(' and ')} alone. ${zero.length > 1 ? 'They\'re' : 'It\'s'} in your last look. Want to add a night?`;
  return 'Every topic still gets a turn. Want to add a night?';
}
export { withSpare, reason, goal, cutLine, plan, tonight, flowFor, isNight, nightsBetween, weekday, FULL };
