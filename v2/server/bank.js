/* Every question the marker will mark, looked up by its own words and points. The server uses its own copy, so nobody can send it made-up points or use it for anything else. */
import * as Z from '../src/brain/enzymes.js';
export const key = q => [q.q, q.said || '', ...q.points].join('\n');
export function bank() { const out = {}, seen = new Set, add = x => { const q = { q: x.q, points: x.m.map(p => p[1]) }; for (const k of ['said', 'given', 'table', 'alt']) if (x[k]) q[k] = x[k]; out[key(q)] = q };
  (function walk(x) { if (!x || typeof x != 'object' || seen.has(x) || x instanceof RegExp) return; seen.add(x); if (typeof x.q == 'string' && Array.isArray(x.m?.[0])) add(x); for (const k in x) walk(x[k]) })({ ...Z });
  Z.ENZYMES.forEach((_, a) => Z.ENZYMES.forEach((_, b) => a != b && add(Z.joinUp(a, b))));
  return out }
