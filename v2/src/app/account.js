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
export const hasGoogle = () => fetch(url + '/auth/v1/settings', { headers: { apikey: key }, signal: AbortSignal.timeout(3000) }).then(r => r.json()).then(s => s.external?.google !== false).catch(() => true);
export const sendCode = async email => ok(await db.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } }));
export const useCode = async (email, token) => ok(await db.auth.verifyOtp({ email, token, type: 'email' })).user;
export const signOut = () => db.auth.signOut({ scope: 'local' });
export const onSignedOut = f => db.auth.onAuthStateChange(e => e == 'SIGNED_OUT' && f());
export const remote = { pull: async after => ok(await db.from('study_history').select('id,seq,day,kind,data').gt('seq', after).order('seq').limit(500)), push: async items => ok(await db.rpc('add_history', { items })) };
/* one answer to our marking server. Only the question and the answer go, never who the student is */
export const mark = async (body, signal) => { const { data, error } = await db.functions.invoke('mark', { body, signal }); if (!error) return data;
  let code = ''; try { code = (await error.context.json()).code } catch { /* no reply at all */ } if (error.context?.status == 404 && code != 'unknown') code = 'off'; throw Object.assign(Error('marking'), { code: code || 'busy' }) };
