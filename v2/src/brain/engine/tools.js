/* Which study tools are working. Two questions, kept apart:
   forStudent(log, place)  what happened for this student so far? Shown as counts. Changes nothing until they say yes
   forApp(log, place)      which tool works better across students? For us, to pick better defaults

   log row: { student, subject, topic, idea, place, tool, type, visit, gap, day, held, secs, left }
     written when an idea comes back on a LATER day as a question card, first go only (Memorise it, a quick catch, Last look).
     place + tool = what the student used on that idea the session before. Blank pages and typed drills don't write rows:
     they are harder or easier, so they would flatter one tool.
     secs = time spent with the tool, left = they left it halfway */

/* which tools can be swapped, by what the topic is made of. First is the default. Matching is the Neuro thread's judgement */
const PLACES = {
  why:    { way: 'learn',    says: 'Say why',             facts: ['Type it back'], ideas: ['Own words', 'Teach it', 'Sketch it'] },
  recall: { way: 'memorise', says: 'From memory',         facts: ['Question cards', 'Say it out loud'], ideas: ['Question cards', 'Say it out loud'] },
  all:    { way: 'revise',   says: 'Everything you know', facts: ['Blurt it'], ideas: ['Blurt it', 'Mind map', 'Teach it'], write: ['Blurt it'] },
};
/* a map or a sketch needs a process or a structure to draw, and a sketch needs a real picture to check against */
const NEEDS = { 'Sketch it': t => !!t.picture, 'Mind map': t => !!t.linked };
/* joining ideas up isn't a taste, so the topic decides */
const linkTool = t => t.type === 'solve' ? 'Mixed problems' : t.mixedUp ? 'Tell them apart' : 'What they share';
/* after a miss on a fact: gaps filled in, then the full answer again. After two misses: a memory hook, if they want one */
const afterMiss = misses => misses >= 2 ? 'Memory hook' : 'Fill the gap';

const ENOUGH = 30, GAP = .25, APP_STUDENTS = 50, APP_SURE = 2.8;
const toolsFor = (place, topic) => (PLACES[place][topic.type] || PLACES[place].ideas || []).filter(x => !NEEDS[x] || NEEDS[x](topic));

/* same subject, same kind of material, after a similar wait: only those rows are compared */
const alike = r => [r.subject, r.type, r.gap <= 3 ? 'short' : 'long'].join('|');
function compare(rows, a, b) {
  const g = {}; let num = 0, w = 0;
  for (const r of rows) { if (r.tool !== a && (b ? r.tool !== b : false)) continue; const k = g[alike(r)] = g[alike(r)] || [0, 0, 0, 0], i = r.tool === a ? 0 : 2; k[i]++; k[i + 1] += r.held ? 1 : 0; }
  for (const [n1, x1, n2, x2] of Object.values(g)) if (n1 && n2) { const m = n1 * n2 / (n1 + n2); num += m * (x1 / n1 - x2 / n2); w += m; }
  return { diff: w ? num / w : 0, shared: w };    // shared: how much of it was a fair comparison
}
const count = (rows, tool) => { const m = rows.filter(r => r.tool === tool); return { tool, tried: m.length, held: m.filter(r => r.held).length }; };

/* null until two tools have 30 later-day answers each. Then only what happened */
function forStudent(log, place) {
  const rows = log.filter(r => r.place === place), c = [...new Set(rows.map(r => r.tool))].map(t => count(rows, t)).filter(x => x.tried >= ENOUGH).sort((a, b) => b.held / b.tried - a.held / a.tried);
  if (c.length < 2) return null;
  const a = c[0], b = c[c.length - 1], d = compare(rows, a.tool, b.tool), apart = d.diff >= GAP && d.shared >= ENOUGH / 3 && a.held / a.tried - b.held / b.tried >= GAP;
  return { counts: c, more: apart ? a.tool : null, less: apart ? b.tool : null,
    says: apart ? `So far, ${a.held} of ${a.tried} ideas came back after ${a.tool}, and ${b.held} of ${b.tried} after ${b.tool}. Want to use ${a.tool} more?` : 'Both are holding up about the same.'.replace('Both', c.length > 2 ? 'They' : 'Both') };
}
/* the tool to suggest. By turns, until the student says "use it more" (more = that tool), then 3 times in 4.
   turn = how many times this place has come up. The student can always change it, and the topic always comes first */
function suggestTool(place, topic, turn, { more = null, off = [] } = {}) {
  const fits = toolsFor(place, topic), all = fits.filter(t => !off.includes(t)); if (!all.length) return fits[0] || null;
  if (!more || !all.includes(more)) return all[turn % all.length];
  const rest = all.filter(t => t !== more);
  return turn % 4 === 3 && rest.length ? rest[Math.floor(turn / 4) % rest.length] : more;
}
/* across everyone. One student counts once per tool, so a keen student can't tip it. No names, no answers */
function forApp(log, place) {
  const rows = log.filter(r => r.place === place), by = {}; for (const r of rows) (by[r.student] = by[r.student] || []).push(r);
  return [...new Set(rows.map(r => r.tool))].map(t => {
    const d = Object.values(by).map(m => { const c = compare(m, t); return c.shared >= 1 ? c.diff : null; }).filter(x => x != null);
    const n = d.length, mean = d.reduce((a, b) => a + b, 0) / (n || 1), sd = Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1)), z = n > 1 && sd ? mean / (sd / Math.sqrt(n)) : 0;
    const mine = rows.filter(r => r.tool === t), mins = mine.reduce((a, r) => a + (r.secs || 0), 0) / 60;
    return { tool: t, students: n, tried: mine.length, diff: mean, heldPer10Min: mins ? mine.filter(r => r.held).length / mins * 10 : null, leftHalfway: mine.filter(r => r.left).length / mine.length,
      state: n < APP_STUDENTS ? 'finding out' : z >= APP_SURE ? 'better' : z <= -APP_SURE ? 'worse' : 'about the same' };
  });
}
export { PLACES, toolsFor, linkTool, afterMiss, forStudent, suggestTool, forApp, ENOUGH, GAP };
