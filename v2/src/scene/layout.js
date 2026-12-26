/* Where things sit. Every level is a unit circle inside its parent's, so going in is the same move each time.
   `box` is the free part of the screen measured in that unit: { hx, hy, px } half width, half height, pixels per unit. */
import { SPOT_ORDER } from '../core/model.js';
import { SPOTS } from './shape.js';
const hash = t => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };

const LIFT = .88;
export const boxFor = (w, h) => { const px = Math.max(40, Math.min(w, h) / 2); return { px, hx: Math.min(1.75, w / 2 / px), hy: Math.min(1.6, h / 2 / px) }; };

/* even rows, offset so it reads as a cluster rather than a table; nothing can overlap its neighbour's name */
function rows(n, box, minW, minH, clear) {
  const maxC = Math.max(1, Math.floor(2 * box.hx * box.px / minW)), maxR = Math.max(1, Math.floor(2 * box.hy * box.px / minH));
  const shown = n > maxC * maxR ? maxC * maxR - 1 : n, cells = n > shown ? shown + 1 : n;
  const fits = [];
  for (let c = 1; c <= Math.min(maxC, cells); c++) { const r = Math.ceil(cells / c); if (r > maxR) continue; const cw = 2 * box.hx / c, ch = 2 * box.hy / r, q = Math.min(cw, ch); fits.push({ c, r, cw, ch, q }); }
  fits.sort((a, b) => b.q - a.q);
  const make = best => {
    const { r, cw, ch } = best, at = [], base = Math.floor(cells / r); let left = cells - base * r;
    const cap = cells < 4 ? 1.2 : .95, cwT = Math.min(cw, cap), chT = Math.min(ch, cap);
    for (let j = 0; j < r; j++) { const k = base + (left-- > 0 ? 1 : 0); for (let i = 0; i < k; i++) at.push([(i - (k - 1) / 2) * cwT, ((r - 1) / 2 - j) * chT]); }
    return { at, shown, cw: cwT, ch: chT };
  };
  // inside a topic the middle belongs to the topic itself, so keep ideas off it when some arrangement can
  const all = fits.map(make); return clear && all.find(l => l.at.every(([x, y]) => Math.hypot(x, y) > .3)) || all[0];
}

/* a subject's units, always in the same order. Each is a round cell with its name under it, as big as the screen allows */
const UNDER = 46; // pixels kept under a cell for its name and date
function cells(node, box) {
  const n = node.kids.length; if (!n) return { ...node, kids: [], hidden: 0 };
  let best = null;
  for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), cw = 2 * box.hx / c, ch = 2 * box.hy / r, lr = Math.min(.44, cw * .47, (ch - UNDER / box.px) / 2 * .96); if (!best || lr > best.lr + .001) best = { c, r, cw, ch, lr }; }
  const { c, r, lr } = best, cw = Math.min(best.cw, lr * 2.7), ch = Math.min(best.ch, lr * 2.3 + UNDER / box.px);
  return { ...node, hidden: 0, moreAt: null, kids: node.kids.map((k, i) => {
    const row = Math.floor(i / c), inRow = Math.min(c, n - row * c);
    return { ...closed(place(k, box), lr * box.px), lx: (i % c - (inRow - 1) / 2) * cw, ly: ((r - 1) / 2 - row) * ch + UNDER / 2 / box.px, lz: 0, lr, cw };
  }) };
}
/* how a unit looks from outside: as many topics as can be read are named, one above the other, and the rest are lights beside them */
const NAME = { h: 50, w: R => Math.min(170, Math.max(124, R * 1.45)) };
function closed(unit, R) {
  const n = unit.kids.length; let rows = 0; while (rows < n && Math.hypot(NAME.w(R) * .4, (rows + 1) * NAME.h / 2) <= R) rows++;
  return { ...unit, kids: unit.kids.map((k, i) => {
    if (i < rows) return { ...k, read: { w: NAME.w(R), h: NAME.h }, near: [0, ((rows - 1) / 2 - i) * NAME.h / R + 13 / R], nr: 13 / R };
    const j = i - rows, side = j % 2 ? 1 : -1, m = Math.ceil((n - rows) / 2), up = m > 1 ? .5 - Math.floor(j / 2) / (m - 1) : 0;
    if (rows) return { ...k, near: [side * .82 * Math.cos(up * 1.5), .82 * Math.sin(up * 1.5)], nr: Math.min(.15, 10 / R) };
    const a = i * 2.4, d = n === 1 ? 0 : .68 * Math.sqrt((i + .5) / n); return { ...k, near: [Math.cos(a) * d, Math.sin(a) * d], nr: n > 8 ? .16 : .24 };
  }) };
}
/* inside a unit: a chamber for each SAC, with its topics in it, one under another or side by side, whichever gives more room */
const EDGE = 40, GAP = 10, INSIDE = 8; // pixels: room at the top of a chamber for its name, between chambers, and round its inside
function chambers(node, box) {
  const W = 2 * box.hx * box.px, H = 2 * box.hy * box.px, all = node.groups; if (!all.length) return { ...node, kids: [], groups: [], hidden: 0, moreAt: null };
  const wall = g => g.id ? { top: EDGE, side: INSIDE, end: INSIDE } : { top: 0, side: 0, end: 0 };
  const plan = (counts, extra) => {
    const gs = all.map((g, i) => ({ g, n: counts[i], ...wall(g) })).filter(x => x.n || x.g.id), fits = [], Hf = H - extra;
    const down = gs.reduce((v, x) => v + x.top + x.end, 0) + GAP * (gs.length - 1), wide = Math.max(...gs.map(x => x.side));
    for (let c = 1; c <= 6; c++) { const cw = (W - 2 * wide) / c, r = gs.reduce((v, x) => v + Math.ceil(x.n / c), 0), ch = r ? (Hf - down) / r : 99; if (cw >= 104 && (r ? ch >= 74 : Hf >= down)) fits.push({ cw, ch, c, q: Math.min(cw * .8, ch), stack: true }); }
    const across = gs.reduce((v, x) => v + 2 * x.side, 0) + GAP * (gs.length - 1), top = Math.max(...gs.map(x => x.top + x.end));
    for (let r = 1; gs.length > 1 && r <= 6; r++) { const c = gs.reduce((v, x) => v + Math.max(1, Math.ceil(x.n / r)), 0), cw = (W - across) / c, ch = (Hf - top) / r; if (cw >= 112 && ch >= 74) fits.push({ cw, ch, r, q: Math.min(cw * .8, ch), stack: false }); }
    return fits.length && { gs, ...fits.reduce((a, b) => b.q > a.q + .5 ? b : a) };
  };
  // what does not fit is taken off the end, where the furthest away things are, and opens from a list
  const counts = all.map(g => g.count); let p = plan(counts, 0), hidden = 0; const extra = 46;
  while (!p && counts.some(Boolean)) { counts[counts.findLastIndex(Boolean)]--; hidden++; p = plan(counts, extra); }
  if (!p) p = { gs: all.map((g, i) => ({ g, n: counts[i], ...wall(g) })).slice(0, Math.max(1, Math.floor((H - extra) / (EDGE + INSIDE + GAP)))), cw: W, ch: 74, c: 1, stack: true, q: 0 };
  const cw = Math.min(p.cw, 190), ch = Math.min(p.ch, 150), more = hidden || p.gs.length < all.filter((g, i) => g.id || counts[i]).length, at = new Map(), groups = [];
  const size = p.gs.map(x => { const c = p.stack ? Math.min(p.c, Math.max(1, x.n)) : Math.max(1, Math.ceil(x.n / p.r)), r = Math.ceil(x.n / c); return { ...x, c, r, w: Math.max(c * cw + 2 * x.side, x.g.id ? 200 : 0), h: r * ch + x.top + x.end }; });
  const tall = Math.max(...size.map(x => x.h)), wide = Math.max(...size.map(x => x.w)), span = size.reduce((v, x) => v + (p.stack ? x.h : x.w) + GAP, -GAP), gaps = GAP * (size.length - 1), scale = p.stack ? 1 : Math.min(1, (W - gaps) / (span - gaps));
  let run = -((span - gaps) * scale + gaps) / 2; const lift = more ? extra / 2 : 0;
  for (const x of size) {
    const w = p.stack ? (x.g.id ? Math.min(W, wide) : x.w) : x.w * scale, h = p.stack ? x.h : x.g.id ? tall : x.h, X = p.stack ? 0 : run + w / 2, Y = p.stack ? -(run + h / 2) + lift : lift; run += (p.stack ? h : w) + GAP;
    const gi = all.indexOf(x.g), mine = node.kids.filter(k => k.group === gi), inner = (w - 2 * x.side) / x.c;
    for (let i = 0; i < x.n; i++) { const row = Math.floor(i / x.c), len = Math.min(x.c, x.n - row * x.c); at.set(mine[i].key, [X + (i % x.c - (len - 1) / 2) * Math.min(inner, cw), Y + h / 2 - x.top - (row + .5) * ch + ch * .16]); }
    groups.push({ ...x.g, x: X / box.px, y: Y / box.px, w: w / box.px, h: h / box.px });
  }
  const spare = [0, -(H - extra) / 2 / box.px], lr = Math.min(.34, cw / box.px * .36, ch / box.px * .3);
  const kids = node.kids.map(k => { const q = at.get(k.key), tucked = !q; return { ...place(k, box), lx: q ? q[0] / box.px : spare[0], ly: q ? q[1] / box.px : spare[1], lz: 0, lr, cw: cw / box.px, ch: ch / box.px, ...(tucked && { tucked }) }; });
  return { ...node, kids, groups, hidden, moreAt: more ? spare : null };
}

export function place(node, box) {
  if (node.kind === 'subject') return cells(node, box);
  if (node.kind === 'unit') return chambers(node, box);
  const n = node.kids.length; if (!n) return { ...node, kids: [], hidden: 0 };
  const brain = node.kind === 'brain', topic = node.kind === 'topic'; let at, shown = n, cw = .64, ch = .5, spots = null;
  let list = node.kids;
  // the seven places hold a subject each. With more than seven, the last place is shared and opens a list
  if (brain) {
    const all = spotsFor(list), last = SPOT_ORDER[SPOTS.length - 1], held = new Set(), sit = i => SPOTS[i].map(v => v * LIFT), keep = list.filter((_, i) => n <= SPOTS.length || (all[i] !== last && !held.has(all[i]) && held.add(all[i])));
    const spotOf = new Map(list.map((k, i) => [k.key, keep.includes(k) ? all[i] : last])); shown = keep.length; list = [...keep, ...list.filter(k => !keep.includes(k))]; spots = list.map(k => spotOf.get(k.key)); at = spots.map(sit); if (shown < n) at[shown] = sit(last);
  }
  else if (topic && n === 1) at = [[0, -.62]];
  else ({ at, shown, cw, ch } = rows(n, box, topic ? 150 : 104, topic ? 84 : 104, topic));
  // what does not fit still has a place, under the "more" button, so choosing it from the list zooms in like anything else
  const kids = (topic ? list.slice(0, shown) : list).map((k, i) => {
    if (i >= shown) return { ...place(k, box), lx: at[shown][0], ly: at[shown][1], lz: at[shown][2] ?? 0, lr: brain ? .25 : Math.min(.3, cw * .32, ch * .3), cw, tucked: true, ...(spots && { spot: spots[i] }) };
    const wob = brain ? 0 : .07, r = topic ? .12 : Math.min(.34, cw * .36, ch * .32);
    return { ...place(k, box), lx: at[i][0] + (hash(k.key) - .5) * wob * cw, ly: at[i][1] + (hash(k.key + 'y') - .5) * wob * ch, lz: at[i][2] ?? (hash(k.key + 'z') - .5) * .24, lr: brain ? .25 : r, cw, ...(spots && { spot: spots[i] }) };
  });
  return { ...node, kids, hidden: n - shown, moreAt: n > shown ? at[shown] : null };
}
/* a subject keeps the place it was given; past seven they share */
function spotsFor(kids) { return kids.map((k, i) => Number.isInteger(k.spot) ? k.spot % SPOTS.length : SPOT_ORDER[i % SPOTS.length]); }
/* centre and radius of every node with everything open: what the camera aims at */
export function aims(root) {
  const out = new Map(), go = (n, c, r, parent) => { out.set(n.key, { c, r, node: n, parent }); for (const k of n.kids) go(k, [c[0] + k.lx * r, c[1] + k.ly * r, c[2] + k.lz * r], k.lr * r, n.key); };
  go(root, [0, 0, 0], 1, null); return out;
}
