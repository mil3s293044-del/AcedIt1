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

export function place(node, box) {
  // another unit's things are not drawn, but keep a place in the middle so going straight to one still zooms in
  const off = node.kids.filter(k => k.off); if (off.length) {
    const p = place({ ...node, kids: node.kids.filter(k => !k.off) }, box);
    return { ...p, kids: [...p.kids, ...off.map(k => ({ ...place(k, box), lx: 0, ly: 0, lz: 0, lr: .3, cw: .64, tucked: true }))] };
  }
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
    const wob = brain ? 0 : .07, r = topic ? .12 : Math.min(.34, cw * .36, ch * .32) * (k.kind === 'sac' ? k.near ? 1.12 : .9 : 1);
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
