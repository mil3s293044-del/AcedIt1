import { useState } from 'react';
import { dateOf, MONTHS, monthWeeks, say } from '../core/days.js';
import { Icon, LEFT, RIGHT } from './Sheet.jsx';
export function DatePick({ value, onPick, today }) {
  const first = dateOf(value && value >= today ? value : today), [at, setAt] = useState([first.getFullYear(), first.getMonth()]);
  const step = n => setAt(([y, m]) => { const d = new Date(y, m + n, 1); return [d.getFullYear(), d.getMonth()]; });
  const now = dateOf(today), atStart = at[0] === now.getFullYear() && at[1] === now.getMonth();
  return <div className="cal"><div className="cal-top"><button type="button" aria-label="Month before" disabled={atStart} onClick={() => step(-1)}><Icon d={LEFT} /></button><span aria-live="polite">{MONTHS[at[1]]} {at[0]}</span><button type="button" aria-label="Next month" onClick={() => step(1)}><Icon d={RIGHT} /></button></div>
    <div className="cal-grid">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d}>{d}</span>)}
      {monthWeeks(...at).flat().map((d, i) => d ? <button type="button" key={d} disabled={d < today} className={d === today ? 'today' : ''} aria-label={say(d)} aria-pressed={d === value} onClick={() => onPick(d)}>{+d.slice(8)}</button> : <span key={`x${i}`} />)}</div></div>;
}
