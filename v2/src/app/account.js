/* Who is signed in, and the two calls to their saved history. The browser can read its own student's rows and nothing else. */
import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_V2_SUPABASE_URL, key = import.meta.env.VITE_V2_SUPABASE_KEY;
export const isSetUp = !!(url && key);
const db = isSetUp ? createClient(url, key, { auth: { flowType: 'pkce', storageKey: 'acedit2:signin' } }) : null;
const ok = ({ data, error }) => { if (error) throw Object.assign(Error(error.message), { status: error.status, code: error.code, signedOut: error.code == '28000' || error.code == '42501' || /jwt/i.test(error.message) }); return data };
/* with no connection an old sign-in can't be renewed, but it's still the same student, so they keep their brain */
const before = () => { try { return JSON.parse(localStorage.getItem('acedit2:signin')).user || null } catch { return null } };
export const current = () => Promise.race([db.auth.getSession().then(({ data, error }) => data.session?.user || (error?.name == 'AuthRetryableFetchError' ? before() : null)), new Promise(r => setTimeout(() => r(before()), 4000))]);
export const google = async () => ok(await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } }));
/* Google only shows once it's turned on in the project. If we can't tell, show it */
export const hasGoogle = () => fetch(url + '/auth/v1/settings', { headers: { apikey: key }, signal: AbortSignal.timeout(2000) }).then(r => r.json()).then(s => s.external?.google !== false).catch(() => true);
export const sendCode = async (email, box) => { const captchaToken = await person(box); return ok(await db.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, captchaToken } })) };
/* Cloudflare's check that a person is asking, so nobody can use our form to flood an inbox. Off until its key is set. It stays invisible unless Cloudflare is unsure */
const site = import.meta.env.VITE_V2_TURNSTILE_KEY; let loading;
const person = box => { if (!site || !box) return undefined; loading ||= new Promise((r, no) => { const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.onload = r; s.onerror = () => { loading = null; no(Error('captcha')) }; document.head.append(s) });
  return loading.then(() => new Promise((r, no) => { box.innerHTML = ''; const w = document.createElement('div'); box.append(w); window.turnstile.render(w, { sitekey: site, appearance: 'interaction-only', callback: r, 'error-callback': () => { no(Error('captcha')); return true } }) })) };
export const useCode = async (email, token) => ok(await db.auth.verifyOtp({ email, token, type: 'email' })).user;
export const signOut = () => db.auth.signOut({ scope: 'local' });
export const signOutEverywhere = async () => { const { error } = await db.auth.signOut({ scope: 'global' }); if (error) throw error };
/* The age on this account: true, false, or null when we can't tell (no connection, or 0004_age.sql hasn't been run). The database is what enforces it */
export const hasAge = async () => { try { return ok(await db.rpc('has_age')) } catch { return null } };
export const saveAge = async (age, asked) => ok(await db.rpc('save_age', { age, asked }));
export const onSignedOut = f => db.auth.onAuthStateChange(e => e == 'SIGNED_OUT' && f());
export const remote = { pull: async after => ok(await db.from('study_history').select('id,seq,day,kind,data').gt('seq', after).order('seq').limit(500)), push: async items => ok(await db.rpc('add_history', { items })) };
/* one answer to our marking server. Only the question and the answer go, never who the student is */
export const mark = async (body, signal) => { const { data, error } = await db.functions.invoke('mark', { body, signal }); if (!error) return data;
  let code = ''; try { code = (await error.context.json()).code } catch { /* no reply at all */ } if (error.context?.status == 404 && code != 'unknown') code = 'off'; throw Object.assign(Error('marking'), { code: code || 'busy' }) };
