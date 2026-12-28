/* The table. One action per screen; the main button waits for an answer. */
import { useEffect, useRef, useState } from 'react';
import { CONFIG } from '../config.js';
import { answer, begin, gotFrom, progress, questionOf, screenOf, ticked, typed, visitsFrom } from '../core/session.js';
import { results } from '../core/modes.js';
import * as M from '../core/model.js';

const BLANK = 'Nothing comes to mind';
const CHECK = 'M5 12.5l4.5 4.5L19 7.5';
const Tick = ({ on }) => <i className={on ? 'tick on' : 'tick'} aria-hidden="true"><svg viewBox="0 0 24 24"><path d={CHECK} /></svg></i>;
const Said = ({ children }) => children ? <p className="say yours"><b>You said</b>{children}</p> : null;
const Card = ({ idea }) => idea?.back ? <p className="say"><b>{idea.points?.length ? 'The idea' : 'Your card'}</b>{idea.back}{idea.eg && <span className="eg">{idea.eg}</span>}</p> : null;
/* what a full answer says, with the parts they had ticked */
const Points = ({ list, had = [] }) => <ul className="points">{list.map((p, k) => <li key={p} className={had.includes(k) ? 'had' : ''}><Tick on={had.includes(k)} /><span>{p}<span className="sr">{had.includes(k) ? ', you had this' : ', missing'}</span></span></li>)}</ul>;
/* one question, one box, one button */
const Ask = ({ from, q, note, said, text, ss, send, go, blank = true }) => <><p className="from">{from}</p><h1 tabIndex={-1}>{q.text}</h1>{(note || q.sub) && <p>{q.sub || note}</p>}<Said>{said}</Said>{text}<button className="main" disabled={!ss.text.trim()} onClick={() => send({ text: ss.text })}>{go}</button>{blank && <button className="quiet" onClick={() => send({ blank: true })}>{BLANK}</button>}</>;
const things = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/* One screen for each kind of step (modes.js), the student's own marking (session.js), and the two every session has. */
export const SCREENS = {
  ideas: ({ s, store, ss, topic, today, ideas, setIdeas }) => { const n = M.lines(ideas).length; return <><p className="from">{topic.name}</p><h1 tabIndex={-1}>What do you need to know?</h1><p>One idea per line. A few is plenty to begin.</p><textarea aria-label="Ideas, one per line" value={ideas} onChange={e => setIdeas(e.target.value)} />
    <button className="main" disabled={!n} onClick={() => { const r = M.addIdeas(s, topic.id, ideas).state; store.set({ ...r, draft: begin(r, { topicId: topic.id, how: ss.how }, today) }); }}>{n > 1 ? `Study these ${n}` : 'Study this'}</button></>; },

  // Learn it
  guess: x => <Ask {...x} from={x.ss.turned && x.ss.run.at === 0 ? 'You haven’t met this one yet, so let’s learn it first.' : x.topic.name} note="Have a guess. Even a wild one helps." go="That’s my guess" />,
  see: ({ idea, send }) => <><p className="from">Read it once, then say it back.</p><h1 tabIndex={-1}>{idea.name}</h1><Card idea={idea} /><button className="main" onClick={() => send({ ok: true })}>Cover it up</button></>,
  make: ({ idea, ss, text, send }) => <><p className="from">Notes open for this one.</p><h1 tabIndex={-1}>{idea.name}</h1><p>Find it in your notes and put it in your own words. This becomes your card.</p>{text}<button className="main" disabled={!ss.text.trim()} onClick={() => send({ text: ss.text })}>Make the card</button></>,
  explain: x => <Ask {...x} from="Covered up now." note="In your own words." go="Check it" />,
  use: x => <Ask {...x} from="A new question. Use what you just learned." go="Check it" />,

  // the student marks their own answer
  mark: ({ s, store, ss, on, q, send }) => { const t = ss.ticks || [], got = gotFrom(t, q.points.length), said = ss.shown ?? ss.last[on.ideaId]?.text;
    return <><p className="from">{on.left ? `Marking. ${things(on.left, 'answer')} to go.` : 'Tick what you said. Your own wording counts.'}</p><h1 tabIndex={-1}>{q.text}</h1><Said>{said}</Said>
      <div className="ticks" role="group" aria-label="What a full answer says">{q.points.map((p, k) => <button type="button" key={p} aria-pressed={t.includes(k)} onClick={() => store.set(st => ({ ...st, draft: ticked(s.draft, t.includes(k) ? t.filter(x => x !== k) : [...t, k]) }))}><Tick on={t.includes(k)} /><span>{p}</span></button>)}</div>
      <button className="main" onClick={() => send({ ok: true })}>{got === 'right' ? (q.points.length > 1 ? 'I had all of it' : 'I had it') : got === 'part' ? 'I had some of it' : 'I didn’t have it'}</button></>; },
  // a blank, or a miss in a test: what was missing, then a go at putting it right
  marked: ({ s, ss, on, idea, q, send }) => { const was = ss.last[on.ideaId || 'link'], test = ss.how === 'test', go = c => <button className="main" onClick={() => send({ ok: true })}>{c}</button>;
    if (on.link) return <><p className="from">Side by side. Look for what they share.</p><h1 tabIndex={-1}>{q.text}</h1>{q.two.map(i => <p className="say" key={i.id}><b>{i.name}</b>{i.back}</p>)}{go('Got it')}</>;
    if (on.last) return <><p className="from">This one comes back first next time.</p><h1 tabIndex={-1}>{q.text}</h1><Points list={q.points} had={was?.ticks} />{go('Next')}</>;
    if (test) return <><p className="from">{was?.text ? (ss.run.sure[on.ideaId] ? 'You were sure about this one, so it’s worth a look.' : 'Your answer, beside what a full one says.') : 'You left this one blank.'}</p><h1 tabIndex={-1}>{q.text}</h1><Said>{was?.text}</Said><Points list={q.points} had={was?.ticks} />{go(was?.text ? 'Write it again' : 'Write it now')}</>;
    return <><p className="from">That’s fine. Here’s a start.</p><h1 tabIndex={-1}>{q.text}</h1><p className="say">{q.points[0] || idea.back}</p>{go('Have another go')}</>; },
  mend: x => <Ask {...x} from="Once more, with it covered." note={x.said ? 'Say it again, with the part you left out.' : null} go="Check it" />,

  // Memorise it, and the gaps in Revise it
  recall: x => <Ask {...x} from={x.on.named ? `You mentioned “${x.idea.name}”. Say a bit more.` : x.ss.how === 'revise' ? 'You left this one out.' : x.on.again ? 'One more go at this one.' : `${x.topic.name}. Notes closed.`} go="Check it" />,
  answer: ({ idea, on, q, send }) => <><p className="from">{on.last ? 'This one comes back first next time.' : 'Here it is. It comes back in a minute.'}</p><h1 tabIndex={-1}>{q.text}</h1>{idea.back ? <Card idea={idea} /> : <Points list={q.points} />}<button className="main" onClick={() => send({ ok: true })}>Got it</button></>,

  // Revise it
  all: ({ topic, ss, text, send }) => <><p className="from">Notes closed.</p><h1 tabIndex={-1}>Everything you know about {topic.name}</h1><p>Messy is fine.</p><div className="page">{text}</div><button className="main" disabled={!ss.text.trim()} onClick={() => send({ text: ss.text })}>That’s all of it</button><button className="quiet" onClick={() => send({ blank: true })}>{BLANK}</button></>,
  sort: ({ s, store, ss, on, send }) => { const t = ss.ticks || {}, set = (id, v) => store.set(st => ({ ...st, draft: ticked(s.draft, { ...t, [id]: v }) }));
    return <><p className="from">Tap the ideas you wrote about.</p><h1 tabIndex={-1}>What’s on your page?</h1><Said>{ss.shown}</Said>
      <ul className="sort">{on.ideas.map(id => s.ideas.find(i => i.id === id)).map(i => <li key={i.id} className={t[i.id] ? 'open' : ''}><button type="button" className="row" aria-expanded={!!t[i.id]} onClick={() => set(i.id, t[i.id] ? undefined : 'open')}><Tick on={t[i.id] === 'right'} /><span>{i.name}</span></button>{t[i.id] && <div><p>{i.back || 'Check it against your notes.'}</p><div className="pair"><button type="button" aria-pressed={t[i.id] === 'right'} onClick={() => set(i.id, 'right')}>I said this</button><button type="button" aria-pressed={t[i.id] === 'named'} onClick={() => set(i.id, 'named')}>Only named it</button></div></div>}</li>)}</ul>
      <button className="main" onClick={() => send({ ok: true })}>{Object.values(t).some(Boolean) ? 'That’s all I wrote' : 'None of these'}</button></>; },
  map: ({ s, on, send }) => { const good = on.ideas.filter(i => on.found[i] === 'right').length, left = on.ideas.length - good;
    return <><p className="from">Your page, as a map.</p><h1 tabIndex={-1}>{!left ? 'Every idea is there' : good ? `${things(good, 'idea')} ${good === 1 ? 'is' : 'are'} there` : 'A blank page is a good place to start'}</h1><p>{left > 1 ? 'Let’s find the others, one at a time.' : left ? 'Let’s find the other one.' : on.ideas.length > 1 ? 'Now join two of them up.' : 'All of it came from memory.'}</p>
      <ul className="map">{on.ideas.map(id => <li key={id} data-on={on.found[id] || 'out'}><i />{on.found[id] ? s.ideas.find(i => i.id === id).name : 'Left out'}</li>)}</ul><button className="main" onClick={() => send({ ok: true })}>{left ? 'Find the gaps' : 'Carry on'}</button></>; },
  link: x => <><Ask {...x} from="Last one. Join two ideas." note={x.q.two.map(i => i.name).join('  +  ')} go="Check it" /></>,

  // Test it
  ready: ({ on, send }) => <><p className="from">Notes closed. Marks come at the end.</p><h1 tabIndex={-1}>{things(on.count, 'question')}, about {Math.max(2, Math.round(on.count * 2.8))} minutes</h1><p>Say whether you’re sure as you send each one.</p><button className="main" onClick={() => send({ ok: true })}>Begin</button></>,
  question: ({ ss, q, text, send }) => { const qs = ss.run.queue.filter(x => x.do === 'question'), at = qs.indexOf(ss.run.queue[ss.run.at]) + 1, off = !ss.text.trim(); return <><p className="from">Question {at} of {qs.length}</p><h1 tabIndex={-1}>{q.text}</h1>{text}<div className="two"><button className="main" disabled={off} onClick={() => send({ text: ss.text, sure: false })}>Not sure</button><button className="main" disabled={off} onClick={() => send({ text: ss.text, sure: true })}>Sure</button></div><button className="quiet" onClick={() => send({ blank: true })}>Leave it blank</button></>; },
  handin: ({ s, ss, send }) => { const { said, sure } = ss.run, ids = Object.keys(said), blank = ids.filter(i => !said[i]).length, un = ids.filter(i => said[i] && !sure[i]).length;
    return <><p className="from">Tap a question to go back to it.</p><h1 tabIndex={-1}>{blank || un ? [blank && `${blank} blank`, un && `${un} you weren’t sure of`].filter(Boolean).join(', ') : 'You were sure of every one'}</h1><ul className="back-to">{ss.run.queue.filter(x => x.do === 'question').map((x, k) => <li key={x.idea}><button type="button" onClick={() => send({ back: x.idea })}><b>{k + 1}</b><span>{questionOf(s, ss, { do: 'question', ideaId: x.idea }).text}</span><em>{!said[x.idea] ? 'Blank' : sure[x.idea] ? 'Sure' : 'Not sure'}</em></button></li>)}</ul><button className="main" onClick={() => send({ ok: true })}>Hand it in</button></>; },
  score: ({ on, send }) => { const left = on.of - on.right; return <><p className="from">Handed in and marked.</p><h1 tabIndex={-1}>{on.right} of {on.of}</h1><p>{left ? `${left === 1 ? 'One' : left} to sort out now, while it’s fresh.` : 'Every point, with nothing in front of you.'}</p><button className="main" onClick={() => send({ ok: true })}>{left ? 'Sort it out' : 'Finish'}</button></>; },

  done: ({ ss, finish }) => { const r = Object.values(results(ss.run)), of = r.length, got = r.filter(Boolean).length, first = r.filter(x => x > 1).length, verb = ss.how === 'learn' ? 'You can use' : ss.how === 'test' ? 'You now have' : 'You recalled';
    const next = !got ? 'They come first next time, with your cards ready.' : got < of ? 'Those are lit. The rest come first next time.' : first < of ? 'All lit. The ones that took a second go come back soonest.' : ss.early ? 'None of it was due yet, so it all keeps its next date.' : 'Every one of them is lit.';
    return <><h1 tabIndex={-1}>{got ? `${verb} ${got} of ${of}` : 'These are the ones to come back to'}</h1><p>{next}</p><button className="main" onClick={finish}>{got ? 'See it light up' : 'Back to your brain'}</button></>; },
};

export function Study({ s, store, today, onLeave }) {
  const ss = s.draft, on = screenOf(s, ss), p = progress(ss), [closing, setClosing] = useState(false), [ideas, setIdeas] = useState(''), locked = useRef(0), box = useRef();
  const idea = s.ideas.find(i => i.id === on.ideaId), topic = M.topicOf(s, idea?.topicId || ss.topicIds[0]), q = questionOf(s, ss, on), stepKey = `${ss.run.at}-${on.do}-${on.left || 0}`;
  // a double tap must not answer the screen that has only just appeared
  useEffect(() => { locked.current = performance.now() + 260; box.current?.querySelector('textarea,h1')?.focus({ preventScroll: true }); }, [stepKey]);
  useEffect(() => { const f = e => { if (e.key === 'Escape') leave(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); });
  const put = next => store.set(st => ({ ...st, draft: next }));
  const send = a => { if (performance.now() < locked.current || closing) return; const r = answer(s, ss, a); if (r.session === ss) return; store.set(st => ({ ...(r.idea ? M.edit(st, 'idea', r.idea.id, { back: r.idea.back }) : st), draft: r.session })); };
  const leave = () => { if (!closing) { setClosing(true); setTimeout(() => onLeave(ss), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400); } };
  const finish = () => { if (closing) return; setClosing(true); setTimeout(() => onLeave(ss, () => store.set(st => ({ ...st, visits: [...st.visits, ...visitsFrom(st, ss, today)], draft: null }))), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400); };
  const text = <textarea key={stepKey} aria-label="Your answer" value={ss.text} onChange={e => put(typed(ss, e.target.value))} />;
  const body = SCREENS[on.do]({ s, store, ss, on, idea, topic, today, q, said: on.do === 'mend' ? ss.last[on.ideaId]?.text : null, text, send, finish, ideas, setIdeas });
  return <main className={`table ${CONFIG.studyOnTable ? '' : 'night'} ${closing ? 'closing' : ''}`}><div className="table-top"><button className="leave" onClick={leave} hidden={on.do === 'done'}>Save and leave</button><div className="bar" role="progressbar" aria-label="This session" aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${p * 100}%` }} /></div></div>
    <div className="play" ref={box}><section className="card" key={stepKey} aria-live="polite">{body}</section></div></main>;
}
