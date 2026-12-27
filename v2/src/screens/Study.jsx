/* The table. One action per screen; the main button waits for an answer. */
import { useEffect, useRef, useState } from 'react';
import { CONFIG } from '../config.js';
import { answer, begin, progress, saidFor, screenOf, typed, visitsFrom } from '../core/session.js';
import * as M from '../core/model.js';
import { topicLight } from '../core/memory.js';

/* One screen for each kind of step (session.js, STEPS), and the two every session has. */
export const SCREENS = {
  ideas: ({ s, store, ss, topic, today, ideas, setIdeas }) => { const n = M.lines(ideas).length; return <><p className="from">{topic.name}</p><h1 tabIndex={-1}>What do you need to know?</h1><p>One idea per line. A few is plenty to begin.</p><textarea aria-label="Ideas, one per line" value={ideas} onChange={e => setIdeas(e.target.value)} />
    <button className="main" disabled={!n} onClick={() => { const r = M.addIdeas(s, topic.id, ideas).state; store.set({ ...r, draft: begin(r, { topicId: topic.id, how: ss.how }, today) }); }}>{n > 1 ? `Study these ${n}` : 'Study this'}</button></>; },
  learn: ({ ss, idea, topic, text, send }) => <><p className="from">{topic.name}. Notes open for this one.</p><h1 tabIndex={-1}>{idea.name}</h1><p>Say it in your own words. This becomes your card.</p>{idea.back && <p className="say"><b>Your card so far</b>{idea.back}</p>}{text}<button className="main" disabled={!ss.text.trim()} onClick={() => send({ text: ss.text })}>Make the card</button></>,
  recall: ({ ss, on, idea, topic, text, send }) => <><p className="from">{on.tries > 1 ? 'One more go.' : `${topic.name}.`} Notes closed.{on.held && ' Marked at the end.'}</p><h1 tabIndex={-1}>{idea.name}</h1>{text}<button className="main" disabled={!ss.text.trim()} onClick={() => send({ text: ss.text })}>{on.held ? 'Next' : 'Check it'}</button><button className="quiet" onClick={() => send({ blank: true })}>Nothing comes to mind</button></>,
  check: ({ ss, on, idea, send }) => <><p className="from">{idea.back ? 'Is the idea there? The wording can be different.' : on.blank ? 'No card for this one yet.' : 'No card for this one yet. Check it against your notes.'}</p><h1 tabIndex={-1}>{idea.name}</h1>
    {!on.blank && <p className="say yours"><b>You said</b>{saidFor(ss, on.ideaId)}</p>}{idea.back && <p className="say"><b>Your card</b>{idea.back}</p>}
    {on.blank ? <button className="main" onClick={() => send({ had: false })}>{on.tries > 1 ? 'Keep it for next time' : 'Bring it back in a minute'}</button> : <div className="two"><button className="other" onClick={() => send({ had: false })}>Not yet</button><button className="main" onClick={() => send({ had: true, keep: !idea.back })}>Got it</button></div>}</>,
  done: ({ s, ss, today, finish }) => { const r = Object.values(ss.results), got = r.filter(Boolean).length, before = ss.topicIds.reduce((n, t) => n + topicLight(s, t, today).held, 0); return <><h1 tabIndex={-1}>{got ? `You recalled ${got} of ${r.length}` : 'These are the ones to come back to'}</h1><p>{got === r.length ? 'Every one of them is lit.' : got ? 'Those light up. The rest come first next time.' : 'They come first next time, with your cards ready.'}{before && got ? ' Each day you recall one again, it holds longer.' : ''}</p><button className="main" onClick={finish}>{got ? 'See it light up' : 'Back to your brain'}</button></>; },
};

export function Study({ s, store, today, onLeave }) {
  const ss = s.draft, on = screenOf(ss), p = progress(ss), [closing, setClosing] = useState(false), [ideas, setIdeas] = useState(''), locked = useRef(0), box = useRef();
  const idea = s.ideas.find(i => i.id === on.ideaId), topic = M.topicOf(s, idea?.topicId || ss.topicIds[0]), stepKey = `${ss.at}-${on.do}`;
  // a double tap must not answer the screen that has only just appeared
  useEffect(() => { locked.current = performance.now() + 260; box.current?.querySelector('textarea,h1')?.focus({ preventScroll: true }); }, [stepKey]);
  useEffect(() => { const f = e => { if (e.key === 'Escape') leave(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); });
  const put = next => store.set(st => ({ ...st, draft: next }));
  const send = a => { if (performance.now() < locked.current || closing) return; const r = answer(ss, a); if (r.session === ss) return; store.set(st => ({ ...(r.idea ? M.edit(st, 'idea', r.idea.id, { back: r.idea.back }) : st), draft: r.session })); };
  const leave = () => { if (!closing) { setClosing(true); setTimeout(() => onLeave(ss), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400); } };
  const finish = () => { if (closing) return; setClosing(true); setTimeout(() => onLeave(ss, () => store.set(st => ({ ...st, visits: [...st.visits, ...visitsFrom(st, ss, today)], draft: null }))), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400); };
  const text = <textarea key={stepKey} aria-label="Your answer" value={ss.text} onChange={e => put(typed(ss, e.target.value))} />;
  const body = SCREENS[on.do]({ s, store, ss, on, idea, topic, today, text, send, finish, ideas, setIdeas });
  return <main className={`table ${CONFIG.studyOnTable ? '' : 'night'} ${closing ? 'closing' : ''}`}><div className="table-top"><button className="leave" onClick={leave} hidden={on.do === 'done'}>Save and leave</button><div className="bar" role="progressbar" aria-label="This session" aria-valuenow={p.done} aria-valuemin={0} aria-valuemax={p.of || 1}><i style={{ width: `${p.of ? p.done / p.of * 100 : 0}%` }} /></div></div>
    <div className="play" ref={box}><section className="card" key={stepKey} aria-live="polite">{body}</section></div></main>;
}
