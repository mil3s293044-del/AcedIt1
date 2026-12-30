import Anthropic from 'npm:@anthropic-ai/sdk@0.91.1';
import { handle, taker } from './mark.js';
import { bank } from './bank.js';
const env = k => Deno.env.get(k), key = env('ANTHROPIC_API_KEY'), b = bank();
const client = key ? new Anthropic({ apiKey: key, timeout: 20000, maxRetries: 1 }) : null;
const o = { bank: b, client, take: taker(env('SUPABASE_URL')), log: x => console.log(JSON.stringify(x)) };
if (env('MARK_MODEL')) o.model = env('MARK_MODEL'); if (env('MARK_EFFORT')) o.effort = env('MARK_EFFORT');
Deno.serve(req => handle(req, o));
