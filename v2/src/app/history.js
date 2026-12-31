/* The student's history: everything they've finished or changed, oldest first. It is kept on this device first and sent
   to their account straight after, so a dropped connection never loses a session. Nothing is ever edited or removed. */
import { daysBetween } from '../core/days.js';
const read = (box, k) => { try { return JSON.parse(box.getItem(k)) || [] } catch { return [] } };
const write = (box, k, v) => { try { box.setItem(k, JSON.stringify(v)); return true } catch { return false } };
export const BATCH = 50;

/* remote: { pull(after) -> rows with seq, push(items) -> [{ item, saved }] }, or null to keep it in this browser only */
export function createHistory({ who, remote, box = localStorage, newId = () => crypto.randomUUID(), onState = () => {} }) {
  const K = `acedit2:${who}:history`, Q = `acedit2:${who}:unsent`; let rows = read(box, K), extra = [], sending = null, state = 'saved', lost = 0;
  const unsent = () => [...read(box, Q), ...extra], set = s => { if (s != state) onState(state = s) };
  const keep = more => { const by = new Map(rows.map(r => [r.id, r])); for (const r of more) by.set(r.id, { ...by.get(r.id), ...r }); rows = [...by.values()]; write(box, K, rows) };
  /* by the student's day, then the order it reached the account, then the order it happened here */
  const sorted = () => { const at = new Map(); const all = [...rows]; for (const r of unsent()) if (!all.some(x => x.id == r.id)) all.push(r); all.forEach((r, i) => at.set(r.id, i));
    return all.sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : (a.seq ?? Infinity) == (b.seq ?? Infinity) ? at.get(a.id) - at.get(b.id) : (a.seq ?? Infinity) - (b.seq ?? Infinity)) };
  const last = () => rows.reduce((m, r) => Math.max(m, r.seq || 0), 0);
  /* bring in what other devices saved. Says whether there was anything new */
  async function pull() { if (!remote) return false; let any = false; for (;;) { const got = await remote.pull(last()); if (!got.length) return any; const have = new Set(rows.map(r => r.id)), mine = new Set(unsent().map(r => r.id)); if (got.some(r => !have.has(r.id) && !mine.has(r.id))) any = true; keep(got) } }
  async function send() { for (;;) { const q = unsent().slice(0, BATCH); if (!q.length) return set('saved'); const got = await remote.push(q.map(({ id, day, kind, data }) => ({ id, day, kind, data }))), done = new Set(got.map(x => x.item)); if (!done.size) throw Error('nothing answered');
    lost += got.filter(x => !x.saved).length; write(box, Q, read(box, Q).filter(x => !done.has(x.id))); extra = extra.filter(x => !done.has(x.id)) } }
  const sync = () => remote ? sending ||= send().catch(e => set(e?.signedOut ? 'signedout' : 'waiting')).finally(() => { sending = null }) : Promise.resolve();
  return { sync, pull, get state() { return state }, get waiting() { return remote ? unsent().length : 0 }, get lost() { return lost },
    add(kind, data, day) { const r = { id: newId(), day, kind, data }; rows.push(r); write(box, K, rows); if (remote) { if (!write(box, Q, [...read(box, Q), r])) extra.push(r); sync() } return r },
    /* what they did as a guest, before they had an account. The ids stay the same, so doing this twice saves it once */
    adopt(guest) { const have = new Set([...rows, ...unsent()].map(r => r.id)), fresh = guest.filter(r => r?.id && r.day && r.kind && r.data && !have.has(r.id)).map(({ id, day, kind, data }) => ({ id, day, kind, data })); if (!fresh.length) return 0;
      rows.push(...fresh); write(box, K, rows); if (remote) { if (!write(box, Q, [...read(box, Q), ...fresh])) extra.push(...fresh); sync() } return fresh.length },
    /* what the brain needs to start: the first day, and each thing with the night it happened on */
    replay(today) { const all = sorted(), start = all.length && all[0].day < today ? all[0].day : today; return { start, rows: all.map(r => ({ kind: r.kind, data: r.data, night: Math.max(0, daysBetween(start, r.day)) })), today: daysBetween(start, today) } },
    /* signing out clears this device, except anything that hasn't reached the account yet */
    forget() { try { box.removeItem(K); if (!unsent().length) box.removeItem(Q) } catch { /* storage is off */ } } };
}
