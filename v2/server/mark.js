/* One answer in, its marks out. Everything it needs from outside is passed in, so the tests can run it without a key or a network. */
import { SYSTEM, SCHEMA, user } from './rules.js';
import { read } from '../src/brain/marker.js';
export const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS' };
const say = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const no = (status, code) => say(status, { code });

/* the codes the app understands: off (not set up), signed_out, limit (this student's marks for the day), busy (try again shortly), unknown (not one of our questions) */
export async function handle(req, { bank, client, take, model = 'claude-opus-5-6', effort = 'medium', log = () => {} }) {
  if (req.method == 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method != 'POST') return no(405, 'method');
  if (!client) return no(503, 'off');
  let b; try { const t = await req.text(); if (t.length > 12000) return no(413, 'long'); b = JSON.parse(t) } catch { return no(400, 'shape') }
  const v = typeof b?.answer == 'string' ? b.answer.trim() && b.answer.slice(0, 2400) : '';
  if (!v || typeof b.q != 'string' || !Array.isArray(b.points)) return no(400, 'shape');
  const k = [b.q, b.said || '', ...b.points].join('\n'), q = Object.hasOwn(bank, k) ? bank[k] : null; if (!q) return no(404, 'unknown');
  const t = await take(req); if (t != 'ok') return t == 'signed_out' ? no(401, t) : t == 'limit' ? no(429, t) : no(503, 'busy');
  try {
    const r = await client.beta.messages.create({ model, max_tokens: 8000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort, format: { type: 'json_schema', schema: SCHEMA } },
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content: user(v, q) }] });
    // tokens only. The answer itself is never written to a log
    log({ model: r.model, stop: r.stop_reason, in: r.usage?.input_tokens, cached: r.usage?.cache_read_input_tokens, out: r.usage?.output_tokens });
    if (r.stop_reason != 'end_turn') return no(502, 'unusable');
    const j = JSON.parse(r.content.filter(c => c.type == 'text').map(c => c.text).join(''));
    read(j, v, { m: q.points });                        // throws unless every point is there and every quote is the student's own words
    return say(200, { points: j.points.map(({ n, earned, words, why }) => ({ n, earned, words, why })) })
  } catch (e) { log({ failed: e?.status || e?.name || 'error' }); return e?.status == 401 || e?.status == 403 ? no(503, 'off') : e?.status >= 429 ? no(503, 'busy') : no(502, 'unusable') }
}
/* who is asking, and are they under today's limit? The database decides from their own sign-in */
export const taker = (url, f = fetch) => async req => { const a = req.headers.get('authorization'), k = req.headers.get('apikey'); if (!a || !k) return 'signed_out';
  try { const r = await f(url + '/rest/v1/rpc/take_mark', { method: 'POST', headers: { authorization: a, apikey: k, 'content-type': 'application/json' }, body: '{}' });
    if (r.status == 401 || r.status == 403) return 'signed_out'; return r.ok ? await r.json() : 'busy' } catch { return 'busy' } };
