/* The brain and every level inside it. The address says where you are; the scene follows it. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CONFIG } from '../config.js';
import * as M from '../core/model.js';
import { nextStep } from '../core/next.js';
import { pathTo, scopeFrom, settle, topicScope, up } from '../core/paths.js';
import { begin, visitsFrom } from '../core/session.js';
import { sample } from '../store/sample.js';
import { buildTree, keyOf, sacWhen } from '../scene/tree.js';
import { Scene } from '../scene/Scene.jsx';
import { Icon, LEFT, PENCIL } from './Sheet.jsx';
import * as Sheets from './sheets.jsx';
import { Study } from './Study.jsx';

/* a phone on its side: the words and the button sit beside the brain. Matches app.css. */
const SIDE = '(max-height: 500px) and (min-width: 600px)';
const SHOW_SAMPLE = import.meta.env.DEV || import.meta.env.VITE_PREVIEW === '1';
export function Home({ s, problem, undo, store, today }) {
  const loc = useLocation(), nav = useNavigate(), studying = loc.pathname === '/study';
  const asked = studying ? null : scopeFrom(loc.pathname), dScope = s.draft && (s.draft.sacId ? { subjectId: M.sacOf(s, s.draft.sacId).subjectId, sacId: s.draft.sacId } : topicScope(M.topicOf(s, s.draft.topicIds[0])));
  const [sheet, setSheet] = useState(null), [flight, setFlight] = useState(null), [skip, setSkip] = useState(false);
  const scope = settle(s, studying ? dScope : asked), path = pathTo(scope), at = scope.topicId ? 'topic' : scope.sacId ? 'sac' : scope.subjectId ? 'subject' : 'brain';
  const it = at === 'topic' ? M.topicOf(s, scope.topicId) : at === 'sac' ? M.sacOf(s, scope.sacId) : at === 'subject' ? M.subjectOf(s, scope.subjectId) : null, parent = up(scope);
  useEffect(() => { if (studying ? !s.draft : loc.pathname !== path) nav(studying ? '/' : path, { replace: true }); }, [studying, s.draft, loc.pathname, path, nav]);

  const go = useCallback(to => nav(pathTo(to), { state: { from: loc.pathname } }), [nav, loc.pathname]);
  // one step out. If that is also where they came from, use the browser's own back so the two never disagree
  const out = useCallback(() => { if (!parent || flight || studying) return; const to = pathTo(parent); if (loc.state?.from === to) nav(-1); else nav(to, { replace: true }); }, [parent, flight, studying, loc.state, nav]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = e => { if (e.key === 'Escape' && !sheet && !document.querySelector('dialog[open]')) out(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [out, sheet]);

  useEffect(() => { const lit = loc.state?.lit; if (!lit || sheet) return; const t = setTimeout(() => nav(lit, { replace: true }), CONFIG.watchLight), stop = () => clearTimeout(t); addEventListener('pointerdown', stop, { once: true }); addEventListener('keydown', stop, { once: true }); return () => { stop(); removeEventListener('pointerdown', stop); removeEventListener('keydown', stop); }; }, [loc.state, sheet, nav]);
  // the finished session is only put away once the brain is back on screen, so the light is seen going up
  const finish = useRef(null);
  useEffect(() => { if (!studying && finish.current) { const f = finish.current; finish.current = null; f(); } }, [studying]);
  const land = useRef(null);
  const study = target => {
    const to = target ? (target.sacId ? { subjectId: M.sacOf(s, target.sacId).subjectId, sacId: target.sacId } : topicScope(M.topicOf(s, target.topicId))) : dScope;
    if (target && !CONFIG.startOpensStudy && pathTo(to) !== path) return go(to);
    if (target) store.set(st => { // answers already given in another half-finished session are kept, not dropped
      const visits = st.draft && st.draft.at ? [...st.visits, ...visitsFrom(st, st.draft, today)] : st.visits, base = { ...st, visits }; return { ...base, draft: begin(base, target, today) }; });
    land.current = () => { setFlight(null); setSkip(false); nav('/study', { state: { from: loc.pathname } }); };
    if (keyOf(to) === keyOf(scope)) land.current(); else setFlight(to);
  };
  const act = g => { if (g.resume) study(null); else if (g.study) study(g.study); else if (g.to) go(g.to); else setSheet({ kind: g.open }); };
  const step = useMemo(() => nextStep(s, today, at === 'subject' ? { ...scope, unit: it.unit } : scope), [s, today, scope.subjectId, scope.sacId, scope.topicId]); // eslint-disable-line react-hooks/exhaustive-deps
  const home = useMemo(() => nextStep(s, today), [s, today]);
  const tree = useMemo(() => buildTree(s, today, home), [s, today, home]);
  const open = n => { if (n.kind === 'idea') return setSheet({ kind: 'details', of: 'idea', id: n.id }); if (n.kind === 'topic') return go(topicScope(M.topicOf(s, n.id))); go(n.kind === 'sac' ? { subjectId: M.sacOf(s, n.id).subjectId, sacId: n.id } : { subjectId: n.id }); };

  // going into something from another unit shows that unit, so coming back out never hides where you just were
  const sub = scope.subjectId && M.subjectOf(s, scope.subjectId), inside = at === 'topic' || at === 'sac' ? M.unitOf(s, it) : undefined;
  useEffect(() => { if (sub?.unit && inside !== undefined && inside !== sub.unit) store.set(st => M.showUnit(st, sub.id, inside)); }, [sub?.id, sub?.unit, inside, store]); // eslint-disable-line react-hooks/exhaustive-deps

  const dock = useRef(), title = useRef(), [ins, setIns] = useState({ top: 70, bottom: 190, right: 0 });
  useEffect(() => { const f = () => { if (!dock.current) return; const side = matchMedia(SIDE).matches, r = side ? dock.current.offsetWidth : 0, b = side ? 34 : Math.round(dock.current.offsetHeight), t = Math.round(title.current ? title.current.offsetTop + title.current.offsetHeight + 6 : 64); setIns(o => Math.abs(o.top - t) < 3 && Math.abs(o.bottom - b) < 3 && Math.abs(o.right - r) < 3 ? o : { top: t, bottom: b, right: r }); }; const ro = new ResizeObserver(f); if (dock.current) ro.observe(dock.current); if (title.current) ro.observe(title.current); f(); return () => ro.disconnect(); }, [path, studying]);
  useEffect(() => { if (!undo) return; const t = setTimeout(() => store.forgetUndo(), 7000); return () => clearTimeout(t); }, [undo, store]);

  const ADD = { brain: ['add-subject', 'Add a subject'], subject: ['add-sac', 'Add'], sac: ['add-topic', 'Add a topic'], topic: ['add-idea', 'Add an idea'] }[at];
  const showRing = at === 'topic' ? M.ideasOf(s, scope.topicId).length : step.go.open !== ADD[0];
  const under = at === 'sac' ? [it.unit && !M.unitIn(it.name) && `Unit ${it.unit}`, sacWhen(it, today)].filter(Boolean).join(', ') : at === 'topic' ? (it.sacId ? M.sacOf(s, it.sacId).name : M.subjectOf(s, it.subjectId).name) : at === 'subject' && !s.sacs.some(x => x.subjectId === it.id) && !s.topics.some(t => t.subjectId === it.id) ? 'Nothing in here yet' : '';
  const filled = new Set(at === 'subject' ? [...s.sacs, ...s.topics].filter(x => x.subjectId === it.id).flatMap(x => [null, M.unitOf(s, x)]) : []);
  const back = parent && (parent.sacId ? M.sacOf(s, parent.sacId).name : parent.subjectId ? M.subjectOf(s, parent.subjectId).name : 'Your brain');
  const close = () => setSheet(null), common = { s, store, go, scope, today, onClose: close, study };
  return <div className="app" data-flying={flight ? '' : undefined} style={{ '--dock': `${ins.bottom}px` }}>
    <Scene tree={tree} focus={keyOf(flight || scope)} insets={ins} shown={sub ? `${sub.id}:${sub.unit || 'all'}` : undefined} covered={studying && !flight} skip={skip} onOpen={open} onOut={at === 'brain' ? undefined : out} onMore={() => setSheet({ kind: 'all' })} onArrive={() => { if (flight) land.current?.(); }} />
    {!studying && <><header className="top">{back ? <button type="button" className="back" onClick={out}><Icon d={LEFT} />{back}</button> : <>{CONFIG.extraLinks.map(l => <Link className="toplink" key={l.to} to={l.to}>{l.label}</Link>)}<button type="button" className="pic" aria-label="You and your settings" onClick={() => setSheet({ kind: 'me' })}>{s.me.name.trim()[0]?.toUpperCase() || <Icon d="M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20a7.5 7.5 0 0115 0" />}</button></>}</header>
      {it ? <div className="title rise" key={path} ref={title}><button type="button" onClick={() => setSheet({ kind: 'details', of: at, id: it.id })}><h1>{it.name}</h1><Icon d={PENCIL} /><span className="sr">Change</span></button>{under && <p>{under}</p>}{at === 'subject' && <div className="units" role="group" aria-label="Which unit to show"><span aria-hidden="true">Unit</span>{[null, ...M.UNITS].map(u => <button type="button" key={u} className={filled.has(u) ? 'has' : ''} aria-label={u ? `Unit ${u}` : 'All units'} aria-pressed={(it.unit || null) === u} onClick={() => store.set(st => M.showUnit(st, it.id, u))}>{u || 'All'}</button>)}</div>}</div> : <h1 className="sr">Your brain</h1>}
      <div className="dock" ref={dock}><div className="dock-in rise" key={`${path}${step.title}`}><h2>{step.title}</h2><p>{step.why}</p><button type="button" className="main" onClick={() => act(step.go)}>{step.cta}</button>{step.quiet && <button type="button" className="quiet" onClick={() => act(step.quiet.go)}>{step.quiet.label}</button>}</div></div>
      {!!showRing && <button type="button" className="ring" onClick={() => setSheet({ kind: ADD[0], ring: true })}><i />{ADD[1]}</button>}</>}
    {flight && <button type="button" className="sky" aria-label="Skip ahead" onClick={() => setSkip(true)} />}
    {studying && s.draft && <Study s={s} store={store} today={today} onLeave={(ss, done) => { finish.current = done; const to = ss.sacId ? { subjectId: M.sacOf(s, ss.sacId).subjectId, sacId: ss.sacId } : topicScope(M.topicOf(s, ss.topicIds[0])); // done: land on the topic so its ideas light up in front of them, then follow that light back to where they started
        const from = loc.state?.from || '/'; nav(done ? pathTo(to) : from, { replace: true, state: done && from !== pathTo(to) ? { lit: from } : null }); }} />}
    {sheet?.kind === 'add-subject' && <Sheets.AddSubject {...common} />}{sheet?.kind === 'add-sac' && <Sheets.AddSac {...common} openTopic={sheet.ring && (() => setSheet({ kind: 'add-topic' }))} />}{sheet?.kind === 'add-topic' && <Sheets.AddTopic {...common} />}{sheet?.kind === 'add-idea' && <Sheets.AddIdea {...common} />}
    {sheet?.kind === 'pick' && <Sheets.Pick {...common} />}{sheet?.kind === 'all' && <Sheets.Everything {...common} openItem={(of, id) => setSheet({ kind: 'details', of, id })} />}{sheet?.kind === 'me' && <Sheets.Me {...common} sample={SHOW_SAMPLE && (() => sample(today))} />}
    {sheet?.kind === 'details' && <Sheets.Details {...common} key={sheet.id} kind={sheet.of} id={sheet.id} />}
    {problem && <div className="warn" role="alert">{problem.kind === 'read' ? <><span>We couldn’t open the work saved in this browser. It’s still there and nothing has been written over it.</span><button type="button" className="quiet" onClick={() => store.startOver()}>Clear it and start fresh</button></> : <span>This browser isn’t saving right now. Your work stays while this page is open.</span>}</div>}
    {undo && <div className="toast" role="status"><span>{undo.label}</span><button type="button" onClick={() => store.undo()}>Undo</button></div>}
  </div>;
}
