/* How the brain grows. Shape is history: only a right answer from memory adds to it, once a night for each idea.
   Colour is still tonight (green, gold, dim), so forgetting dims a branch but never takes it away.
   Every right night adds a little.
   The first two stages come quickly. After that each one takes one more night than the last, so a big night can't rush it. */
export const NEED = [1, 2, 4, 7, 11], EXAM = 4; // right nights for each stage, and the stage that also needs an exam-style question
/* what keeps a full brain tidy: past these, lines get better instead of more */
export const TWIGS = 18, LINKS = 5, ROADS = 8;
export const DAY1 = -33, LAST = 160; // Mon 19 Apr to Fri 29 Oct 2027, counted from the sample's first night
let R = {}, J = {}, X = [], fresh = false, sizes = [];
const key = (i, j) => i + '.' + j, cl = x => x < 0 ? 0 : x > 1 ? 1 : x;
export function init(TOP, seen, isFresh) {
  R = {}; J = {}; X = []; fresh = isFresh; sizes = TOP; if (fresh) return;
  TOP.forEach(([, , , k], i) => [...k].forEach((q, j) => { if (q == 'n') return; const { n, day } = seen(i, j), m = Math.max(1, q == 'd' ? n - 1 : n), last = q == 'd' ? day - 6 : day, a = DAY1 + 1 + (i * 5) % 17 + j * 2;
    R[key(i, j)] = { on: [...Array(m)].map((_, x) => m < 2 ? last : Math.round(a + (last - a) * (x / (m - 1)) ** 1.4)), ex: m > 3 ? [last] : [] } }));
  TOP.forEach(([, , , k], i) => { for (let j = 1; j < k.length; j++) { const a = R[key(i, j - 1)], b = R[key(i, j)]; if (a && b && (a.on[1] ?? b.on[1]) != null && (i + j) % 3) J[i + '.' + (j - 1) + '-' + j] = [Math.max(a.on[1] ?? a.on[0], b.on[1] ?? b.on[0])] } });
  X = [[6, 7, -5], [0, 1, -12]];
}
/* a right answer. Says whether it was the first for this idea tonight */
export function right(i, j, day, exam) { const r = R[key(i, j)] ||= { on: [], ex: [] }; if (exam && r.ex.at(-1) != day) r.ex.push(day); if (r.on.at(-1) == day) return false; r.on.push(day); return true }
export function link(i, a, b, day) { const k = i + '.' + [+a, +b].sort((x, y) => x - y).join('-'), l = J[k] ||= []; if (l.at(-1) == day) return false; l.push(day); return true }
/* every right night adds something you can see; a finished stage adds the most. As [night, how much] */
const steps = r => { let v = 0; return r.on.map((d, n) => { const k = n + 1, ex = r.ex[0] <= d; let s = 0; while (s < NEED.length && NEED[s] <= k && (s + 1 < EXAM || ex)) s++; const to = s < NEED.length ? s + .5 * cl((k - NEED[s - 1]) / (NEED[s] - NEED[s - 1])) : s, up = Math.max(0, to - v); v += up; return [d, up] }) };
export const stage = (i, j) => { const r = R[key(i, j)]; return r ? steps(r).reduce((s, x) => s + x[1], 0) : 0 };
/* lines never cross each other: short links first, then any longer one that fits around them */
const tidy = l => { const out = []; for (const x of [...l].sort((p, q) => (p.b - p.a) - (q.b - q.a))) if (out.length < LINKS && x.b - x.a < 5 && !out.some(o => o.a < x.a && x.a < o.b && o.b < x.b || x.a < o.a && o.a < x.b && x.b < o.b) && out.filter(o => o.a >= x.a && o.b <= x.b).length < 3) out.push(x); return out };
export const links = i => tidy(linkList(i));
const linkList = i => Object.keys(J).filter(k => k.startsWith(i + '.')).map(k => { const [a, b] = k.split('.')[1].split('-'); return { a: +a, b: +b, w: Math.min(3, J[k].length) } });
export const roads = () => X.map(([a, b]) => ({ a, b, w: 1 })).slice(0, ROADS);
export const first = () => fresh ? 0 : DAY1, last = now => fresh ? now : LAST;

/* ---- looking back, and an example of what's ahead ---- */
/* the example year: the same student carrying on, with longer and longer gaps */
const GAPS = [4, 7, 11, 16, 21, 26, 31, 36];
function ahead(i, j, now) { const r = R[key(i, j)], on = r ? [...r.on] : [], ex = r ? [...r.ex] : []; let d = r ? Math.max(now, on.at(-1)) : now + 2 + ((i * 7) % 12) * 6 + j * 4, k = Math.max(0, on.length - 1); if (!r) on.push(d); for (; ; k++) { d += (GAPS[k] || 40) + (i * 3 + j * 5) % 5; if (d > LAST - 2) break; on.push(d); if (on.length > 3) ex.push(d) } return { on, ex } }
let plans = null, plannedFor = '';
const plan = now => { const k = now + JSON.stringify(R).length + sizes.map(t => t[3].length).join(); if (k == plannedFor) return plans; plannedFor = k; return plans = sizes.map((t, i) => [...t[3]].map((_, j) => { const a = ahead(i, j, now); return { st: steps(a), third: a.on[NEED[2] - 1] ?? 1e9 } })) };
const FUT = [[5, 6, 12], [5, 7, 24], [8, 9, 38], [10, 11, 66], [1, 8, 80], [2, 5, 96], [3, 4, 118]];
/* stage as a smooth number on any day */
export const stageOn = (i, j, d, now) => { const r = R[key(i, j)], e = d > now && !fresh ? plan(now)[i][j].st : r ? steps(r) : []; let s = 0; for (const [x, up] of e) s += up * (x > now ? cl((d - x) / 6) : cl(d - x + 1)); return s };
export const linksOn = (i, d, now) => tidy(linksAll(i, d, now));
function linksAll(i, d, now) { const out = []; for (const k in J) if (k.startsWith(i + '.')) { const [a, b] = k.split('.')[1].split('-'), v = cl(d - J[k][0] + 1); if (v) out.push({ a: +a, b: +b, w: v * Math.min(3, 1 + J[k].filter(x => x <= d).length * .5) }) }
  if (d > now && !fresh) { const E = plan(now)[i]; for (let j = 1; j < E.length; j++) { if (out.some(l => l.a == j - 1 && l.b == j) || (i + j) % 4 == 0) continue; const x = Math.max(E[j - 1].third, E[j].third), v = cl((d - x) / 6); if (v) out.push({ a: j - 1, b: j, w: v }) } } return out }
export const roadsOn = (d, now) => [...X.map(([a, b, x]) => ({ a, b, w: cl(d - x + 1) })), ...(d > now && !fresh ? FUT.map(([a, b, x]) => ({ a, b, w: cl((d - now - x) / 6) })) : [])].filter(r => r.w).slice(0, ROADS);
/* plain counts for any day: ideas with a branch, deep ones with twigs, links */
export function count(d, now, only) { let ideas = 0, deep = 0, l = 0; sizes.forEach((t, i) => { if (only != null && i != only) return; [...t[3]].forEach((_, j) => { const s = stageOn(i, j, d, now); if (s > .99) ideas++; if (s > 3.99) deep++ }); l += linksAll(i, d, now).filter(x => x.w > .99).length }); if (only == null) l += roadsOn(d, now).filter(x => x.w > .99).length; return { ideas, deep, links: l } }
/* what one session added, in the student's words */
export const snap = i => ({ s: [...sizes[i][3]].map((_, j) => stage(i, j)), l: linkList(i).length, drawn: links(i) });
export function gained(i, was) { const now = snap(i), up = now.s.map((s, j) => [was.s[j] || 0, s]), f = up.filter(([a, b]) => !a && b).length, w = up.filter(([a, b]) => a < EXAM && b >= EXAM).length, t = up.filter(([a, b]) => a && b > a).length - w, l = Math.max(0, now.l - was.l), say = (n, one, many) => n ? n > 1 ? `${n} ${many}` : one : 0;
  return { any: f + t + w + l > 0, lines: [say(f, 'One new branch', 'new branches'), say(t, 'One branch got thicker', 'branches got thicker'), say(w, 'One branch grew twigs', 'branches grew twigs'), say(l, 'One new link', 'new links')].filter(Boolean) } }
