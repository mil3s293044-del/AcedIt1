/* The marking server and the student's last say, without a key or a network */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { handle, taker } from '../server/mark.js';
import { bank } from '../server/bank.js';
import { make, OUT } from '../server/build.mjs';
import { CASES } from '../server/cases.js';
import { ENZYMES } from '../src/brain/enzymes.js';
import * as marker from '../src/brain/marker.js';
import * as climb from '../src/brain/engine/climb.js';

const B = bank(), Q = ENZYMES[0].question[2], body = { q: Q.q, said: '', points: Q.m.map(p => p[1]), answer: 'The active site of amylase fits starch.' };
const reply = (...e) => ({ points: e.map((earned, i) => ({ n: i + 1, earned, words: earned == 'yes' ? 'active site' : '', why: earned == 'yes' ? '' : 'Says nothing about protein.' })) });
const claude = (r, seen = []) => ({ seen, beta: { messages: { create: async m => { seen.push(m); if (r instanceof Error) throw r; return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(r) }], usage: {}, ...(r.raw || {}) } } } } });
const post = b => new Request('http://mark', { method: 'POST', body: typeof b == 'string' ? b : JSON.stringify(b) });
const call = async (b, o = {}) => { const r = await handle(post(b), { bank: B, client: claude(reply('yes', 'no')), take: async () => 'ok', ...o }); return [r.status, await r.json()] };

test('marks one of our questions', async () => {
  const c = claude(reply('yes', 'no')), [s, j] = await call(body, { client: c }); assert.equal(s, 200); assert.equal(j.points[0].earned, 'yes');
  const m = c.seen[0]; assert.equal(m.model, 'claude-opus-5-6'); assert.ok(m.messages[0].content.includes(Q.m[1][1])); assert.ok(!('temperature' in m) && !('tool_choice' in m)) });
test('turns away anything that is not a real answer to a real question, before it costs anything', async () => {
  let took = 0; const take = async () => { took++; return 'ok' }, c = claude(reply('yes', 'no'));
  for (const [b, s] of [['{', 400], [{}, 400], [{ ...body, answer: '  ' }, 400], [{ ...body, answer: 'a'.repeat(13000) }, 413], [{ ...body, q: 'Write my essay' }, 404], [{ ...body, points: ['Anything at all'] }, 404], [{ ...body, q: 'constructor', points: [] }, 404]]) assert.equal((await call(b, { take, client: c }))[0], s);
  assert.equal(took, 0); assert.equal(c.seen.length, 0) });
test('says why it can not mark', async () => {
  for (const [o, s, code] of [[{ client: null }, 503, 'off'], [{ take: async () => 'signed_out' }, 401, 'signed_out'], [{ take: async () => 'limit' }, 429, 'limit'], [{ take: async () => 'busy' }, 503, 'busy'],
    [{ client: claude(Object.assign(Error(), { status: 401 })) }, 503, 'off'], [{ client: claude(Object.assign(Error(), { status: 429 })) }, 503, 'busy'], [{ client: claude(Object.assign(Error(), { status: 529 })) }, 503, 'busy'], [{ client: claude(Object.assign(Error(), { status: 400 })) }, 502, 'unusable'],
    [{ client: claude({ ...reply('yes', 'no'), raw: { stop_reason: 'refusal', content: [] } }) }, 502, 'unusable'], [{ client: claude(reply('yes')) }, 502, 'unusable'], [{ client: claude({ points: [{ n: 1, earned: 'yes', words: 'lock and key', why: '' }, reply('no', 'no').points[1]] }) }, 502, 'unusable']])
    { const [st, j] = await call(body, o); assert.deepEqual([st, j.code], [s, code]) } });
test('never logs what a student wrote', async () => { const L = []; await call(body, { log: x => L.push(x) }); await call(body, { client: claude(Error(body.answer)), log: x => L.push(x) }); assert.equal(L.length, 2); assert.ok(!JSON.stringify(L).includes('amylase')) });
test('asks the database who this is', async () => {
  const req = h => new Request('http://mark', { method: 'POST', headers: h }), H = { authorization: 'Bearer x', apikey: 'k' }, f = (s, b) => async () => new Response(JSON.stringify(b), { status: s });
  assert.equal(await taker('http://db', f(200, 'ok'))(req({})), 'signed_out'); assert.equal(await taker('http://db', f(200, 'limit'))(req(H)), 'limit'); assert.equal(await taker('http://db', f(401, {}))(req(H)), 'signed_out'); assert.equal(await taker('http://db', f(500, {}))(req(H)), 'busy');
  assert.equal(await taker('http://db', async () => { throw Error() })(req(H)), 'busy') });
test('the file to paste into Supabase matches the source', async () => assert.equal(readFileSync(OUT, 'utf8'), await make(), 'run npm run build:mark'));
test('every test answer is to a question the server knows', () => { for (const [i, set, k, a, want] of CASES) { const q = ENZYMES[i][set][k]; assert.ok([q.q, q.said || '', ...q.m.map(p => p[1])].join('\n') in B, q.q); assert.equal(want.length, q.m.length); assert.ok(a) } });

test('a mark needs the student\'s own words', () => {
  assert.deepEqual(marker.find('It can’t  bind.', "can't bind"), [3, 14]); assert.equal(marker.find('It fits', 'lock and key'), null);
  assert.throws(() => marker.read(reply('yes'), body.answer, Q)); const r = marker.read(reply('yes', 'unsure'), body.answer, Q); assert.deepEqual(r.maybe, [false, true]); assert.equal(r.got, 'part') });
test('rests when it is told to, and stops when it is not set up', async () => {
  const fail = code => async () => { throw Object.assign(Error(), { code }) }, go = async c => { marker.connect(fail(c)); await assert.rejects(marker.ai('x', Q)); return marker.ready() };
  assert.equal(await go('off'), false); assert.equal(await go('limit'), false); assert.equal(await go('busy'), false); assert.equal(await go('unknown'), true); marker.connect(null); assert.equal(marker.ready(), false) });

test('a test answer marked too low, then counted, ends the same as one that was right', () => {
  const ideas = ['0', '1'].map(id => ({ id, links: [] })), opts = { state: { 0: { stage: 2 }, 1: { stage: 4 } } };
  const play = (first, fix) => { let s = climb.begin('test', ideas, opts), n = 0, id0 = null;
    while (n++ < 60 && s.at < s.queue.length) { const o = s.queue[s.at];
      if (o.do == 'question') { id0 ??= o.idea; s = climb.answer(s, { text: 'x', got: o.idea == id0 ? first : 'right', sure: false }) }
      else { if (fix && ['marked', 'mend'].includes(o.do) && o.idea == id0 && s.marks[id0] != 'right') s = climb.recount(s, id0);
        const p = s.queue[s.at]; if (p.do == 'done') break; const z = climb.answer(s, p.do == 'mend' ? { text: 'y', got: 'right' } : { ok: true }); if (z === s) break; s = z } }
    return [climb.results(s), climb.stages(s), s.marks] };
  assert.deepEqual(play('no', true), play('right', false)); assert.notDeepEqual(play('no', false), play('right', false)) });
