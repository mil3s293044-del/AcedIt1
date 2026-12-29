/* AI marking, the browser's half. The answer goes to our own server (server/mark.js), which holds the rules, the mark points and the key.
   What comes back is checked here before anything is shown: every point present, and every earned point tied to words the student really wrote.
   If the server is missing, slow or unsure, word matching marks instead, or the student decides. */
const BAN = /\bdon[’']t\b|fix it|no excuses|embarrassing|\bmoves?\b|weak|—/i, flat = t => String(t).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
/* where the quoted words sit in the answer, or null. A mark with no words behind it isn't given */
export function find(v, w) { const t = flat(w || '').split(/\.{3}|…/).map(x => x.trim()).find(x => x.length > 1) || '', u = t.trim().replace(/^["'.…\s]+|["'.…\s]+$/g, ''); if (u.length < 2) return null; const p = u.split(/\s+/).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), m = new RegExp(p).exec(flat(v)); return m ? [m.index, m.index + m[0].length] : null }
/* turn the reply into marks, or throw if it isn't one */
export function read(r, v, q) { const P = r && r.points; if (!Array.isArray(P) || P.length != q.m.length) throw Error('shape');
  const by = q.m.map((_, i) => P.find(p => +p.n == i + 1)); if (by.some(p => !p || !['yes', 'no', 'unsure'].includes(p.earned))) throw Error('shape');
  const at = by.map(p => p.earned == 'yes' ? find(v, p.words) : null); if (by.some((p, i) => p.earned == 'yes' && !at[i])) throw Error('quote');
  const hit = by.map(p => p.earned == 'yes'), n = hit.filter(Boolean).length;
  return { hit, at, maybe: by.map(p => p.earned == 'unsure'), got: n == hit.length ? 'right' : n ? 'part' : 'no', why: by.map(p => { const w = String(p.why || '').trim(); return p.earned == 'yes' || !w || w.length > 170 || BAN.test(w) ? '' : w }), by: 'ai' } }

let send = null, off = false, rest = 0;
/* the app hands over how to reach the server. Without it, word matching marks */
export const connect = f => { send = f; off = false; rest = 0 };
export const ready = () => !!send && !off && Date.now() > rest;
/* throws whenever the caller should mark another way. A question the server doesn't know (a student's own page) only skips this one */
export async function ai(v, q, signal) { v = String(v).slice(0, 2400);
  try { return read(await send({ q: q.q, said: q.said || '', points: q.m.map(p => p[1]), answer: v }, signal), v, q) }
  catch (e) { const c = e && e.code; if (c == 'off') off = true; else if (c == 'limit') rest = Date.now() + 36e5; else if (c == 'busy') rest = Date.now() + 6e4; throw e } }
