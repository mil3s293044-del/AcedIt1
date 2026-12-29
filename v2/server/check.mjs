/* How often the AI marker agrees with our own marks, on the 25 answers in cases.js. This one uses a real key and costs real money, so it only runs by hand:
     ANTHROPIC_API_KEY=... npm run check:mark              Claude Opus 5.6, what the app uses
     ANTHROPIC_API_KEY=... npm run check:mark -- claude-sonnet-5-6 */
import Anthropic from '@anthropic-ai/sdk';
import { handle } from './mark.js';
import { bank } from './bank.js';
import { read } from '../src/brain/marker.js';
import { CASES } from './cases.js';
import { ENZYMES } from '../src/brain/enzymes.js';
if (!process.env.ANTHROPIC_API_KEY) { console.log('Set ANTHROPIC_API_KEY first.'); process.exit(1) }
const PRICE = { 'claude-opus-5-6': [4, 20, .2], 'claude-sonnet-5-6': [2, 10, .1], 'claude-haiku-5-5': [.1, .5, .01] };
const model = process.argv[2] || 'claude-opus-5-6', client = new Anthropic(), B = bank(), rows = []; let cost = 0;
for (const [i, set, k, answer, want, note] of CASES) {
  const q = ENZYMES[i][set][k], t = Date.now(); let usage = {};
  const r = await handle(new Request('http://mark', { method: 'POST', body: JSON.stringify({ q: q.q, said: q.said || '', points: q.m.map(p => p[1]), answer }) }), { bank: B, client, model, take: async () => 'ok', log: x => { usage = x } });
  const j = await r.json(), ms = Date.now() - t, p = PRICE[model]; if (p && usage.in) cost += (usage.in * p[0] + (usage.cached || 0) * p[2] + usage.out * p[1]) / 1e6;
  if (!r.ok) { rows.push({ note, bad: j.code }); console.log('--', j.code.padEnd(9), note); continue }
  const m = read(j, answer, q), n = i => m.maybe[i] ? '?' : m.hit[i] ? '1' : '0', got = m.hit.map((_, i) => n(i)).join('');
  rows.push({ note, want, got, ms }); console.log(got == want ? 'ok' : 'NO', `ours ${want} AI ${got}`, `${(ms / 1000).toFixed(1)}s`, note, got == want ? '' : '\n     ' + answer + '\n     ' + m.why.filter(Boolean).join(' ')) }
const D = rows.filter(r => r.got), P = D.flatMap(r => [...r.got].map((g, i) => [g, r.want[i]])), ms = D.map(r => r.ms).sort((a, b) => a - b);
console.log(`\n${model}: ${D.filter(r => r.got == r.want).length} of ${CASES.length} answers marked the same as ours. ${rows.length - D.length} not marked.`);
console.log(`Points given that shouldn't be: ${P.filter(([g, w]) => g == '1' && w == '0').length}. Points missed: ${P.filter(([g, w]) => g == '0' && w == '1').length}. Left to the student: ${P.filter(([g]) => g == '?').length}. Out of ${P.length}.`);
if (D.length) console.log(`Usual time ${(ms[ms.length >> 1] / 1000).toFixed(1)}s, slowest ${(ms.at(-1) / 1000).toFixed(1)}s. Cost about $${(cost / D.length).toFixed(4)} an answer, by list prices.`);
