/* Which of the student's subjects sits in which part of the brain, and its colour. A subject keeps its usual place if it has one and the rest
   fill the gaps. With more subjects than parts, the last one carries the others. */
const USUAL = ['English', 'Methods', 'Biology', 'History', 'Chemistry'];
/* the five usual colours, then three spares. The same list as onboarding/scene/scene.js */
export const COLOURS = ['#FF578C', '#528CFF', '#1AF2B3', '#A870FF', '#FF803D', '#5CD1FF', '#CCEB6B', '#FF8FDB'];
const TINTS = [[1, .30, .52], [.26, .50, 1], [.10, .95, .70], [.62, .38, 1], [1, .46, .20], [.16, .72, 1], [.72, .88, .25], [1, .38, .78]];
/* a subject's colour: its own if it has one, else the first spare nobody has. taken = colours already in use */
export const slotFor = (name, taken) => { const i = USUAL.indexOf(name); const like = { Physics: 5, Psychology: 6, 'General Maths': 7 }[name]; return i > -1 ? i : like && !taken.includes(like) ? like : [5, 6, 7, 3, 4, 1, 0].find(x => !taken.includes(x)) ?? 5 };
export function regionsFor(subjects) { if (!subjects?.length) return [...USUAL];
  const out = [null, null, 'Biology', null, null], left = [...new Set(subjects)].filter(n => { if (n == 'Biology') return false; const i = USUAL.indexOf(n); if (i < 0) return true; out[i] = n; return false });
  let last = -1; for (const n of [...left]) { const i = out.indexOf(null); if (i < 0) break; out[i] = n; last = i; left.shift() }
  if (left.length) { const i = last < 0 ? 4 : last; out[i] += ` and ${left.length} more` } return out }
/* the glass colour of each part, so it matches the strand they grew */
export const tintsFor = (subjects, slots) => regionsFor(subjects).map((n, g) => { const i = n && subjects ? subjects.findIndex(x => n == x || n.startsWith(x + ' and ')) : -1; return TINTS[i > -1 ? slots?.[i] ?? g : g] });
