/* The five stages, and which question each screen asks. The material itself is in enzymes.js, one file per topic. */
import { ENZYMES as X, joinUp } from './enzymes.js';
export const STAGES = ['Get it', 'Explain it', 'Connect it', 'Use it', 'Keep it'];
/* said when an idea moves up, and what's waiting next. Never "mastered" */
export const UP = ['', 'You get it', 'You can explain it', 'You can connect it', 'You can use it', 'You’ve kept it'];
export const NEXT = ['Next: the lesson', 'Next: explain it, notes hidden', 'Next: connect it to another idea', 'Next: use it somewhere new', 'Next: get it right on later days', 'Kept'];
/* the question for a screen. o = what the engine says is next; n picks the version, so none repeats until they run out */
export function ask(id, o) { const c = X[+id], L = c[o.do]; if (o.do == 'guess') return c.guess; if (o.do == 'link') return joinUp(id, o.with); return Array.isArray(L) ? L[(o.n || 0) % L.length] : null }
export const brief = id => X[+id].see.join(' ');
export const lesson = id => X[+id].lesson, asks = id => X[+id].asks, links = id => X[+id].links;
export const climbs = i => i == 5;
