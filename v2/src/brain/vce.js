/* The VCE layer: how a question reads on the paper, what its command term wants, and where the marks in an answer are.
   Marks here come from word matching. In the real app the AI returns the same thing: which mark points were earned, and by which words. */
import { TERMS, termsIn } from './enzymes.js';
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), cap = t => t[0].toUpperCase() + t.slice(1);
const REASON = /\b(because|so|since|therefore|as|which|this|means?|due to|leads? to|causes?|results?|by|when)\b/i, STRONG = /\b(because|so|since|therefore|due to|leads? to|causes?|results?|whereas|but|while|however|than|although|unlike)\b/i, BUT = /\b(but|whereas|while|however|than|although|instead|only|unlike)\b/i;
/* one everyday fact, answered for every term, so the example never gives away the question */
const T = {
  state: { shape: 'One clear fact.', eg: 'The ice melts.', by: 'explain' }, name: { shape: 'One word or phrase.', eg: 'Melting.', by: 'describe' }, identify: { shape: 'Pick it out. One phrase is enough.', eg: 'The ice.', by: 'describe' },
  define: { shape: '[The word] is [its exact meaning].', eg: 'Melting is a solid turning into a liquid.', by: 'describe' },
  describe: { shape: '[What happens first], then [what happens next].', eg: 'The ice shrinks, then it’s gone after ten minutes.', by: 'explain' },
  explain: { shape: '[What happens] because [why].', eg: 'The ice melts because heat passes into it from the warmer drink.', by: 'describe', ok: REASON, yes: 'You gave a reason, which is what explain asks for.', no: 'Explain needs the why. Try joining your points with “because” or “so”.' },
  compare: { shape: 'Both [same]. But [one], whereas [the other].', eg: 'Both drinks cool down, but the one with crushed ice cools faster.', by: 'contrast', ok: BUT, yes: 'You put the two side by side.', no: 'Compare needs both sides. Try “both…”, then “but…”.' },
  contrast: { shape: '[One does this], whereas [the other does that].', eg: 'Crushed ice melts quickly, whereas a big cube melts slowly.', by: 'compare', ok: BUT, yes: 'You set one against the other.', no: 'Set one against the other with “whereas”. Leave out what’s the same.' },
  distinguish: { shape: '[One is this], whereas [the other is that].', eg: 'Ice is a solid, whereas water is a liquid.', by: 'compare', ok: BUT, yes: 'You made the difference clear.', no: 'Put the two in one sentence, joined with “whereas”.' },
  predict: { shape: '[This] will [go up, go down or stay the same].', eg: 'The drink with more ice will end up colder.', by: 'justify' },
  justify: { shape: '[Your answer], because [the evidence].', eg: 'It’ll be colder because more ice takes in more heat.', by: 'predict', ok: REASON, yes: 'You backed it up.', no: 'Justify needs your evidence. Add “because” and the reason.' },
  suggest: { shape: '[A likely reason], using what you know.', eg: 'The cup may be insulated, so the ice lasts longer.', by: 'state' } };
/* the terms in the order they're asked */
export const terms = q => termsIn(q).sort((a, b) => q.toLowerCase().search(new RegExp('\\b' + a + '\\b')) - q.toLowerCase().search(new RegExp('\\b' + b + '\\b')));
/* which command term each mark belongs to: one each in order, and any extra go to the last */
export const termOf = (q, i) => { const L = terms(q.q); return L[Math.min(i, L.length - 1)] };
const marks = n => n + ' mark' + (n > 1 ? 's' : '');
/* the question as it's printed: the command term underlined, the marks at the end */
export function ask(q, o = {}) { let h = esc(q.q).replace(/(\d) (°C|M\b|%)/g, '$1\u00a0$2'); if (o.plain) h = h.replace(new RegExp('\\b(' + Object.keys(TERMS).join('|') + ')\\b', 'gi'), '<u class="ct">$1</u>'); else { const seen = {}; h = h.replace(new RegExp('\\b(' + Object.keys(TERMS).join('|') + ')\\b', 'gi'), t => seen[t.toLowerCase()] ? t : (seen[t.toLowerCase()] = 1, `<button type="button" class="ct" data-ct="${t.toLowerCase()}" aria-label="${t}. What this command term asks for">${t}</button>`)) } return `${h} <span class="vm">${marks(q.m.length)}</span>` }
/* how to spend the marks, said once under the question */
export function plan(q) { const L = terms(q.q), n = q.m.length; if (!L.length) return ''; const c = L.map(t => q.m.filter((_, i) => termOf(q, i) == t).length);
  return `<p class="cmd">${L.map((t, i) => `<span><i>${cap(t)}</i> ${TERMS[t]}</span>`).join('')}<span class="hw">${L.length > 1 ? L.map((t, i) => `${marks(c[i])} to ${t}`).join(', ') : n > 1 ? `${n} marks, so make ${n} separate points.` : '1 mark, so one clear point.'}</span></p>` }
export const boxes = q => `<span class="mbs">${q.m.map((_, i) => `<i aria-hidden="true">${i + 1}</i>`).join('')}${marks(q.m.length)}</span>`;
/* the same advice in one line, for the card that opens from the underlined word */
export const spend = q => { const L = terms(q.q), n = q.m.length; return L.length > 1 ? L.map(t => `${marks(q.m.filter((_, i) => termOf(q, i) == t).length)} to ${t}`).join(', ') + '.' : n > 1 ? `${n} marks, so make ${n} separate points.` : '1 mark, so one clear point.' };
export const figure = (q, pic) => q.table ? `<table class="dt"><thead><tr>${q.table[0].map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${q.table.slice(1).map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>` : q.fig ? `<figure class="qf">${pic(q.fig, q.alt || 'Graph for this question')}</figure>` : '';
/* their words, numbered by the mark each part earned */
export function numbered(v, q, at) { const R = []; if (at) at.forEach((x, k) => x && R.push([x[0], x[1], [k + 1]])); else q.m.forEach(([re], k) => { const m = re.exec(v); if (!m || !m[0].trim()) return; let a = m.index, b = a + m[0].length; while (a > 0 && /[\w’'-]/.test(v[a - 1])) a--; while (b < v.length && /[\w’'-]/.test(v[b])) b++; R.push([a, b, [k + 1]]) }); R.sort((x, y) => x[0] - y[0]);
  const J = []; for (const r of R) { const l = J.at(-1); if (l && r[0] < l[1]) { l[1] = Math.max(l[1], r[1]); l[2].push(...r[2]) } else J.push(r) }
  let h = "", e = 0; J.forEach(([a, b, k], i) => { h += esc(v.slice(e, a)) + `<mark data-m="${k}" style="--k:${i}">${esc(v.slice(a, b))}<sup>${k.sort().join(', ')}</sup></mark>`; e = b }); return h + esc(v.slice(e)) }
/* words a marker wouldn't credit, and the ones they would */
const SWAP = [[/\b(kill(s|ed|ing)?|dies?|dead|died)\b/i, 'denatured', 'Enzymes aren’t alive, so heat or pH can’t kill them.', v => !/bacteria|germ|cells? d/i.test(v)],
  [/\b(same|identical) shape\b/i, 'complementary shape', 'They fit together. They aren’t the same shape.', v => !/inhibit|similar|compet/i.test(v)],
  [/\bspeeds? (it |things |them |the reaction |reactions |up )+/i, 'lowers the activation energy', 'In 2025, “speeds up reactions” earned nothing without how.', v => !/activation/i.test(v)],
  [/\bamounts?\b/i, 'concentration, or volume', 'Examiners ask students to steer clear of “amount”.'],
  [/\b(melts?|melted|cooked|burnt|destroyed)\b/i, 'denatured', 'That’s the word that scores for a permanent change of shape.']];
export const swaps = v => SWAP.filter(([re, , , ok]) => re.test(v) && (!ok || ok(v))).map(([re, to, why]) => ({ was: re.exec(v)[0].trim(), to, why }));
/* the marked answer: what each mark was for, which words earned it, and the one thing to change */
export function marked(v, q, hit, o = {}) { const n = q.m.filter((_, i) => hit && hit[i]).length, all = n == q.m.length, L = terms(q.q), two = L.length > 1, w = v ? swaps(v)[0] : 0, c = v && L.map(t => T[t].ok && [t, T[t].ok.test(v)]).filter(Boolean), miss = c && c.find(x => !x[1]), good = c && STRONG.test(v) && c.find(x => x[1]);
  return `<section class="mkd" aria-label="Where the marks are, ${n} of ${q.m.length}"><header><b>Where the marks are</b><span class="mps" aria-hidden="true">${q.m.map((_, i) => `<i class="${hit && hit[i] ? 'y' : ''}"></i>`).join('')}</span><span class="cnt">${n} of ${q.m.length}</span></header>${v ? `<p class="yr">${numbered(v, q, o && o.at)}</p>` : ''}<ol>${q.m.map((p, i) => { const y = hit && hit[i]; return `<li class="${y ? 'y' : ''}" style="--k:${i}"><i>${y ? '✓' : i + 1}</i><span>${two ? `<small>${cap(termOf(q, i))}</small>` : ''}${p[1]}${y || !v ? '' : ` <em>${o && o.why && o.why[i] ? esc(o.why[i]) : 'Not there yet'}</em>`}</span></li>` }).join('')}</ol>${miss && !all ? `<p class="tip"><b>${cap(miss[0])}</b> ${T[miss[0]].no.replace(new RegExp('^' + cap(miss[0]) + ' needs'), 'needs')}</p>` : good && all && !w ? `<p class="tip g">${T[good[0]].yes}</p>` : ''}${w ? `<p class="tip"><s>${esc(w.was)}</s> <b>${w.to}</b> ${w.why}</p>` : ''}${v && o && o.by ? `<p class="mby">${o.by == 'ai' ? 'Practice marking by AI, based on VCAA exam reports. It can get things wrong.' : 'Marked by matching words, so an unusual answer can be marked wrong.'}${o.own ? ' You had the last say here.' : ''} </p>` : ''}</section>` }
/* marks by command term, across a whole paper */
export function byTerm(L) { const o = new Map; for (const [q, hit] of L) q.m.forEach((_, i) => { const t = termOf(q, i) || 'other', x = o.get(t) || { t, got: 0, of: 0 }; x.of++; if (hit && hit[i]) x.got++; o.set(t, x) }); return [...o.values()].sort((a, b) => b.of - a.of) }
export function breakdown(L) { const B = byTerm(L), lost = [...B].sort((a, b) => (b.of - b.got) - (a.of - a.got))[0];
  return `<div class="byt en"><h2>Your marks by command term</h2><ul>${B.map(x => `<li><b>${cap(x.t)}</b><span class="bx" aria-hidden="true">${Array.from({ length: x.of }, (_, i) => `<i class="${i < x.got ? 'y' : ''}"></i>`).join('')}</span><span>${x.got} of ${x.of}</span></li>`).join('')}</ul>${lost && lost.got < lost.of && T[lost.t] ? `<p>Most to gain on <b>${lost.t}</b>. The shape is: ${T[lost.t].shape}</p>` : ''}</div>` }
/* tap a command term and see what it wants, on a fact that has nothing to do with the question */
export function card(t) { const x = T[t], y = T[x.by]; return `<p class="ctn">${cap(t)}</p><p>${TERMS[t]}</p><p class="shp">${esc(x.shape).replace(/\[(.+?)\]/g, '<i>$1</i>')}</p><dl><dt>${cap(t)}</dt><dd>${x.eg}</dd><dt>${cap(x.by)}</dt><dd>${y.eg}</dd></dl>` }
export { TERMS };
export const time = n => Math.max(2, Math.round(n * 1.25));
