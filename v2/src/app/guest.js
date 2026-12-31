/* What onboarding leaves on this device before there is an account: { age, askedOn, history: [{ id, day, kind, data }], ... }.
   Only today's or yesterday's counts, so on a shared computer one student's answers can't end up in the next one's account. */
import { daysBetween } from '../core/days.js';
export const START = 'acedit2:start';
export function guest(today, box = localStorage) {
  let o = null; try { o = JSON.parse(box.getItem(START)) } catch { /* nothing usable */ }
  const clear = () => { try { box.removeItem(START) } catch { /* storage is off */ } };
  const old = !/^\d{4}-\d\d-\d\d$/.test(o?.askedOn) || !(Math.abs(daysBetween(o.askedOn, today)) <= 1); if (o && old) clear();
  return o && !old ? { age: Number.isInteger(o.age) ? o.age : null, askedOn: o.askedOn, rows: Array.isArray(o.history) ? o.history : [], clear } : { age: null, askedOn: null, rows: [], clear } }
