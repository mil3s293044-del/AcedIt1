/* Everything a student can add or change. Each sheet asks for one thing. */
import { useMemo, useState } from 'react';
import { SUBJECT_NAMES } from '../core/catalogue.js';
import { say } from '../core/days.js';
import * as M from '../core/model.js';
import { otherPicks } from '../core/next.js';
import { topicScope } from '../core/paths.js';
import { Sheet } from './Sheet.jsx';
import { DatePick } from './DatePick.jsx';

export function AddSubject({ s, store, go, onClose }) {
  const [q, setQ] = useState(''), [on, setOn] = useState([]);
  const have = useMemo(() => new Set(s.subjects.map(x => x.name.toLowerCase())), [s.subjects]), t = q.trim().toLowerCase();
  const list = [...on.filter(n => !SUBJECT_NAMES.includes(n)), ...SUBJECT_NAMES].filter(n => !have.has(n.toLowerCase()) && (!t || n.toLowerCase().includes(t)));
  const own = t && !SUBJECT_NAMES.concat(on).some(n => n.toLowerCase() === t) && !have.has(t);
  const flip = n => { setOn(o => o.includes(n) ? o.filter(x => x !== n) : [...o, n]); setQ(''); };
  const save = () => { let st = s, id; for (const n of on) ({ state: st, id } = M.addSubject(st, n)); store.set(st); onClose(); if (on.length === 1) go({ subjectId: id }); };
  return <Sheet title="Which subjects do you take?" onClose={onClose}>
    <input aria-label="Find a subject" placeholder="Find a subject" value={q} onChange={e => setQ(e.target.value)} autoComplete="off" />
    <div className="chips">{list.map(n => <button type="button" className="chip" key={n} aria-pressed={on.includes(n)} onClick={() => flip(n)}>{n}</button>)}{own && <button type="button" className="chip" onClick={() => flip(q.trim())}>Add “{q.trim()}”</button>}</div>
    <button type="button" className="main" disabled={!on.length} onClick={save}>{on.length > 1 ? `Add ${on.length} subjects` : on.length ? 'Add it' : 'Tap your subjects'}</button>
  </Sheet>;
}
/* one tap, and only when nothing else already says which unit it is */
function UnitPick({ title, onPick, onClose }) {
  return <Sheet title={title} onClose={onClose}><div className="two">{M.UNITS.map(u => <button type="button" className="other" key={u} onClick={() => onPick(u)}>Unit {u}</button>)}</div><button type="button" className="quiet" onClick={() => onPick(null)}>Not sure yet</button></Sheet>;
}
const UnitChips = ({ value, onPick }) => <div role="group" aria-label="Unit"><b>Unit</b><div className="row" style={{ marginTop: 8 }}>{M.UNITS.map(u => <button type="button" className="chip" key={u} aria-label={`Unit ${u}`} aria-pressed={value === u} onClick={() => onPick(value === u ? null : u)}>{u}</button>)}</div></div>;
export function AddSac({ s, store, go, scope, today, onClose, openTopic }) {
  const [name, setName] = useState(''), [step, setStep] = useState(0), [picked, setPicked] = useState(null);
  const known = M.unitIn(name) || M.subjectOf(s, scope.subjectId).unit;
  const save = date => { const r = M.addSac(s, scope.subjectId, name, date, known || picked); store.set(r.state); onClose(); go({ subjectId: scope.subjectId, sacId: r.id }); };
  if (step === 1) return <UnitPick title={`Which unit is ${name.trim()} in?`} onClose={onClose} onPick={u => { setPicked(u); setStep(2); }} />;
  if (step) return <Sheet title={`When is ${name.trim()}?`} onClose={onClose}><DatePick today={today} value={null} onPick={save} /><button type="button" className="quiet" onClick={() => save(null)}>Not sure yet</button></Sheet>;
  return <Sheet title="What’s the next SAC?" onClose={onClose}><form className="sheet" style={{ padding: 0 }} onSubmit={e => { e.preventDefault(); if (name.trim()) setStep(known ? 2 : 1); }}>
    <input autoFocus aria-label="SAC name" placeholder="For example, Unit 3 SAC 1" maxLength={60} value={name} onChange={e => setName(e.target.value)} /><button className="main" disabled={!name.trim()}>Next</button></form>
    {openTopic && <button type="button" className="quiet" onClick={openTopic}>Just add a topic, no SAC</button>}</Sheet>;
}
export function AddTopic({ s, store, go, scope, onClose }) {
  const [text, setText] = useState(''), [ask, setAsk] = useState(false), n = M.lines(text).length, sac = M.sacOf(s, scope.sacId), known = M.subjectOf(s, scope.subjectId).unit;
  const save = unit => { const r = M.addTopics(s, scope.subjectId, scope.sacId, text, unit); store.set(r.state); onClose(); const here = M.topicsIn(r.state, scope.subjectId, scope.sacId); if (r.ids.length === 1 && here.length === 1) go(topicScope(M.topicOf(r.state, r.ids[0]))); };
  if (ask) return <UnitPick title={n > 1 ? 'Which unit are these in?' : `Which unit is ${M.lines(text)[0]} in?`} onClose={onClose} onPick={save} />;
  return <Sheet title={sac ? `What’s on ${sac.name}?` : 'What’s the topic?'} onClose={onClose}><p>One per line. You can paste a list.</p><textarea autoFocus aria-label="Topics, one per line" placeholder={'Enzymes\nPhotosynthesis'} value={text} onChange={e => setText(e.target.value)} />
    <button type="button" className="main" disabled={!n} onClick={() => sac || known ? save(known) : setAsk(true)}>{n > 1 ? `Add ${n} topics` : 'Add topic'}</button></Sheet>;
}
export function AddIdea({ s, store, scope, onClose }) {
  const [text, setText] = useState(''), n = M.lines(text).length;
  return <Sheet title={`What do you need to know for ${M.topicOf(s, scope.topicId).name}?`} onClose={onClose}><p>One idea per line. You can paste a list.</p><textarea autoFocus aria-label="Ideas, one per line" value={text} onChange={e => setText(e.target.value)} />
    <button type="button" className="main" disabled={!n} onClick={() => { store.set(M.addIdeas(s, scope.topicId, text).state); onClose(); }}>{n > 1 ? `Add ${n} ideas` : 'Add idea'}</button></Sheet>;
}
export function Pick({ s, today, study, onClose }) {
  const { top, rest } = otherPicks(s, today), row = o => <li key={o.topicId}><button type="button" onClick={() => { onClose(); study({ topicId: o.topicId }); }}><span><b>{o.name}</b><br /><small>{o.subject}</small></span><em>{o.label}</em></button></li>;
  return <Sheet title="Pick something else" onClose={onClose}><ul className="list">{top.map(row)}{rest.map(row)}</ul></Sheet>;
}
export function Everything({ s, scope, go, onClose, openItem }) {
  const show = scope.subjectId && M.subjectOf(s, scope.subjectId).unit, seen = x => !show || M.unitOf(s, x) === show;
  const items = scope.topicId ? M.ideasOf(s, scope.topicId).map(i => [i, () => openItem('idea', i.id)]) : scope.sacId ? M.topicsIn(s, scope.subjectId, scope.sacId).map(t => [t, () => go(topicScope(t))])
    : scope.subjectId ? [...s.sacs.filter(x => x.subjectId === scope.subjectId && seen(x)).map(x => [x, () => go({ subjectId: x.subjectId, sacId: x.id })]), ...M.topicsIn(s, scope.subjectId, null).filter(seen).map(t => [t, () => go(topicScope(t))])] : s.subjects.map(x => [x, () => go({ subjectId: x.id })]);
  return <Sheet title="Everything in here" onClose={onClose}><ul className="list">{items.map(([x, f]) => <li key={x.id}><button type="button" onClick={() => { onClose(); f(); }}><b>{x.name}</b></button></li>)}</ul></Sheet>;
}
const WORD = { subject: 'subject', sac: 'SAC', topic: 'topic', idea: 'idea' };
export function Details({ s, store, kind, id, today, onClose }) {
  const it = (kind === 'subject' ? M.subjectOf : kind === 'sac' ? M.sacOf : kind === 'topic' ? M.topicOf : (st, i) => st.ideas.find(x => x.id === i))(s, id);
  const [name, setName] = useState(it?.name || ''), [back, setBack] = useState(it?.back || ''), [date, setDate] = useState(it?.date || null), [sacId, setSac] = useState(it?.sacId || ''), [unit, setUnit] = useState(it && 'unit' in it ? M.unitOf(s, it) : null), [cal, setCal] = useState(false);
  if (!it) return null;
  if (cal) return <Sheet title={`When is ${name.trim() || it.name}?`} onClose={() => setCal(false)}><DatePick today={today} value={date} onPick={d => { setDate(d); setCal(false); }} /><button type="button" className="quiet" onClick={() => { setDate(null); setCal(false); }}>Not sure yet</button></Sheet>;
  const save = e => { e.preventDefault(); store.set(st => M.edit(st, kind, id, { name, ...(kind === 'idea' && { back }), ...(kind === 'sac' && { date, unit }), ...(kind === 'topic' && { sacId, unit }) })); onClose(); };
  return <Sheet title={`Change this ${WORD[kind]}`} onClose={onClose}><form className="sheet" style={{ padding: 0 }} onSubmit={save}>
    <label>Name<input value={name} maxLength={kind === 'idea' ? 200 : 80} onChange={e => setName(e.target.value)} /></label>
    {kind === 'sac' && <label>Date<button type="button" className="chip" style={{ minHeight: 52, fontSize: 17 }} onClick={() => setCal(true)}>{date ? say(date) : 'Not sure yet'}</button></label>}
    {kind === 'idea' && <label>In your own words<textarea value={back} onChange={e => setBack(e.target.value)} /></label>}
    {kind === 'topic' && s.sacs.some(x => x.subjectId === it.subjectId) && <label>Which SAC is it on?<select value={sacId} onChange={e => setSac(e.target.value)}><option value="">No SAC</option>{s.sacs.filter(x => x.subjectId === it.subjectId).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
    {(kind === 'sac' || (kind === 'topic' && !sacId)) && <UnitChips value={unit} onPick={setUnit} />}
    <button className="main" disabled={!name.trim()}>Save</button></form>
    <button type="button" className="quiet danger" onClick={() => { store.set(st => M.remove(st, kind, id), { undoLabel: `${it.name} removed` }); onClose(); }}>Remove {kind === 'idea' ? 'this idea' : it.name}</button>
    {kind === 'sac' && <p className="hint">Its topics stay in the subject.</p>}</Sheet>;
}
const NIGHTS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
export function Me({ s, store, onClose, sample }) {
  const [sure, setSure] = useState(false), nights = s.me.nights || [], set = p => store.set(st => M.setMe(st, p));
  return <Sheet title="You" onClose={onClose}>
    <label>Your name<input value={s.me.name} maxLength={40} onChange={e => set({ name: e.target.value })} /></label>
    <div><b>Which nights do you study?</b><p className="hint">{nights.length ? 'Your plan only uses these.' : 'Any night, until you choose.'}</p><div className="row" style={{ marginTop: 8 }}>{NIGHTS.map(([d, n]) => <button type="button" key={d} className="chip" aria-pressed={nights.includes(d)} onClick={() => { const v = nights.includes(d) ? nights.filter(x => x !== d) : [...nights, d]; set({ nights: v.length ? v : null }); }}>{n}</button>)}</div></div>
    <div><b>How long is a night?</b><div className="row" style={{ marginTop: 8 }}>{[15, 25, 40].map(m => <button type="button" key={m} className="chip" aria-pressed={s.me.mins === m} onClick={() => set({ mins: m })}>{m} minutes</button>)}</div></div>
    {sample && <button type="button" className="quiet" onClick={() => { store.set(sample(), { undoLabel: 'Showing a made-up student' }); onClose(); }}>Show a made-up student</button>}
    <button type="button" className="quiet danger" onClick={() => { if (!sure) return setSure(true); store.startOver(); onClose(); }}>{sure ? 'Tap again to clear everything' : 'Start over'}</button>
    <p className="hint">Saved in this browser only, for now.</p></Sheet>;
}
