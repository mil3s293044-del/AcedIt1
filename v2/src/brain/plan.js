/* The student's nights: a small layer between the brain and the scheduling rules in engine/.
   Nothing here decides anything. It keeps the state, passes results in, and reads the road back out. */
import * as sch from './engine/schedule.js'; import * as tls from './engine/tools.js'; import * as T from './engine/tonight.js'; import * as climb from './engine/climb.js'; import { climbs } from './stages.js';
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* how many nights each idea has been worked on, in any of the four ways, and the last one. It counts visits, not how well it went */
let cnt = {}; export const times = (i, j) => { const c = cnt[i + '.' + j]; return { n: c ? c.n : 0, day: c ? c.day : -999, on: c ? c.day == day ? 'today' : date(c.day - day) : '' } };
let st, day = 0, log = [], used = {}, turns = {}, choice = {}, more = {}, run = 0, left = null;
/* the student's first night, as a real date. Every other night is counted from it */
let zero = new Date(), hear = () => {}; export const heard = f => { hear = f };
export const date = d => { const x = new Date(zero.getFullYear(), zero.getMonth(), zero.getDate() + day + d); return `${DAY[x.getDay()]} ${x.getDate()} ${MON[x.getMonth()]}` };
export const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'], dayNames = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
/* TOP: [name, unit, test, kinds], names: topic index -> its idea names */
export function init(TOP, names, start, open) { zero = start; const w = start.getDay();
  cnt = {};
  day = 0; used = {}; turns = {}; choice = {}; more = {}; run = 0; left = null; log = []; came = 0; isPlanned = true;
  /* Sunday to Wednesday and the night they started, or Saturday if that's one of them. They can change it */
  st = { today: w, nights: [0, 1, 2, 3, w < 4 ? 6 : w], mins: 25, off: [], extra: [], date,
    tests: [{ id: 'x', name: 'Exam', day: null }], // SAC dates come from the student, in a later part
    topics: TOP.map(([name, , , k], i) => ({ id: 't' + i, test: 'x', name, type: 'ideas', taught: open(i), ...(climbs(i) ? { see: 5, newMax: 2 } : {}), seen: 0, last: null,
      ideas: [...k].map((_, j) => ({ id: String(j), name: names(i)[j], met: false, last: null, right: 0, slipped: false, ...(climbs(i) ? { stage: 0, up: -3 } : {}) })) })) } }
export const state = () => st, now = () => day;
let memo, key; export const road = () => { if (key == st) return memo; key = st; return memo = sch.road(st) };
const idx = id => +id.slice(1);
/* what tonight holds, first card first: { topic, way, then, mins, why } or a mixed one: { mix: test id, topics, way } */
export const tonight = () => { if (left == 0) return []; const n = road().nights.find(n => n.day == 0); if (!n) return []; const by = {}; for (const c of n.catch) (by[c.topic] ||= []).push(c.idea);
  return [...Object.entries(by).map(([t, ideas]) => ({ topic: idx(t), way: 'memorise', catch: ideas, mins: 2 * ideas.length, why: 'missed', day: 0, test: st.topics[idx(t)].test })), ...n.cards.map(c => c.topic ? { ...c, topic: idx(c.topic) } : { ...c, mix: c.test, topics: st.topics.map((t, i) => t.test == c.test ? i : -1).filter(i => i > -1) })] };
export const next = i => sch.nextFor(st, 't' + i);
/* a session ends. Once tonight's cards are done the rest of tonight is off, so nothing piles on */
export function finish(res, mix, stages = {}) { const had = tonight(); if (left == null) left = had.length; for (const i in res) st = sch.after(st, 't' + i, { res: res[i], stages: stages[i] || {}, mock: mix == 'mock' });
  const hit = had.some(c => c.mix ? mix : c.topic in res); if (hit && left) left--; if (!left) st = { ...st, off: [...new Set([...(st.off || []), 0])] }; const full = isPlanned && !came && ++run >= st.nights.length; came = 1; if (full) { run = 0; return st.nights.length } return 0 }
let came = 0, isPlanned = true;
export const clear = () => !tonight().length;
export const sleep = () => { if (isPlanned && !came) run = 0; came = 0; left = null; st = sch.nextDay(st); st.off = (st.off || []).filter(d => d >= 0); st.tests = st.tests.filter(x => x.day == null || x.day > 0); st.topics = st.topics.map(t => st.tests.some(x => x.id == t.test) ? t : { ...t, test: 'x' }); day++; isPlanned = isNight(0) };
export const setNight = (w, on) => { st = { ...st, nights: on ? [...st.nights, w].sort() : st.nights.filter(x => x != w) } };
/* the student's own changes, which are saved. The plain versions above are what loading them back uses */
export const chooseNight = (w, on) => { setNight(w, on); hear('night', { weekday: w, on }) }, chooseDate = (i, d) => { moveTo(i, d); hear('date', { i, night: day + d }) }, chooseMore = (p, t) => { useMore(p, t); hear('tool', { place: p, tool: t }) };
export const moveTo = (i, d) => { st = sch.pickDate(st, 't' + i, d) };
export const canPick = (i, d) => sch.canPick(st, 't' + i, d);
export const isNight = d => T.isNight(d, st), weekday = d => (st.today + d) % 7;
/* tonight is open even if it isn't one of their nights */
export const openTonight = () => { st = { ...st, extra: [...new Set([...(st.extra || []), 0])] } };
/* the student's next SAC, in days from tonight. No date yet is null */
export const setSac = (name, d) => { st = { ...st, tests: st.tests.map(x => x.id == 'x' ? { ...x, name, day: d } : x) } };
/* how long a night is, in minutes */
export const setMins = m => { st = { ...st, mins: m } };
export const kinds = i => st.topics[i].ideas.map(q => !q.met || q.stage < 2 && !q.slipped ? 'n' : q.slipped ? 'd' : 'g').join('');
/* the starter check: only ideas they got right count as met, and it counts as a first visit */
export const met = by => { for (const i in by) st = sch.after(st, 't' + i, { res: by[i], stages: climbs(+i) ? Object.fromEntries(Object.keys(by[i]).map(j => [j, { stage: 1 }])) : {} }) };
/* how far each idea has climbed, 0 to 5, and what the climb needs to open */
export const stage = (i, j) => st.topics[i].ideas[j].stage, opts = (i, card) => sch.opts(st, 't' + i, card);
export const suggest = (i, kinds) => climb.suggest({ type: 'ideas', visits: visits(i), ideas: kinds.map((k, j) => ({ stage: stage(i, j), slipped: k == 'd', due: k == 'd' })) });
export const visits = i => st.topics[i].seen;

/* the nights this topic comes back on, for the end of a session. [label, date, is it the SAC] */
export function path(i) { const id = 't' + i, t = st.topics[i], x = st.tests.find(q => q.id == t.test), out = [['Tonight', date(0)]];
  for (const n of road().nights) { if (n.day < 1 || out.length > 3) continue; const c = n.cards.find(c => c.topic == id || (!c.topic && c.test == t.test)); if (c || n.catch.some(q => q.topic == id)) out.push([c?.why == 'look' ? 'Last look' : c?.why == 'mock' ? 'Test it' : out.length == 1 ? 'Next' : 'Then', date(n.day)]) }
  if (x.day != null) out.push([x.name, date(x.day), 1]); return out }
export const reason = c => T.reason(st.topics[c.topic] && !c.test ? { ...c, topic: 't' + c.topic } : { ...c, topic: c.topic == null ? undefined : 't' + c.topic }, st);
export const sacs = () => st.tests.filter(x => x.day != null);

/* ---- tools ---- */
export const TOOLS = {
  'Own words': 'Say why it’s true, your way.', 'Teach it': 'Explain it to someone who’s never heard of it.', 'Sketch it': 'Draw it, then hold it next to the real one.',
  'Question cards': 'One question, answered from memory.', 'Say it out loud': 'Say the answer, then check what you missed.',
  'Blurt it': 'A blank page. Everything you know.', 'Mind map': 'Grow it from memory, branch by branch.' };
const topicFor = { type: 'ideas', picture: true, linked: true };
export const toolsAt = p => tls.toolsFor(p, topicFor), says = p => tls.PLACES[p].says, need = tls.ENOUGH;
export const suggested = p => tls.suggestTool(p, topicFor, turns[p] || 0, { more: more[p] });
export const tool = p => choice[p] || suggested(p);
export const choose = (p, t) => { choice[p] = t };
/* what has happened so far: counts for each tool, and one sentence once two tools have enough */
export const counts = p => Object.fromEntries(toolsAt(p).map(t => { const m = log.filter(r => r.place == p && r.tool == t); return [t, { tried: m.length, held: m.filter(r => r.held).length }] }));
export const verdict = p => { const v = tls.forStudent(log, p); return v && { ...v, on: more[p] } };
export const useMore = (p, t) => { more[p] = t };
/* a finished session: what came back is credited to the tool used the time before, then tonight's tools are remembered */
export function record(i, way, res, tools) { for (const j in res) { const c = cnt[i + '.' + j]; cnt[i + '.' + j] = { n: (c ? c.n : 0) + 1, day } } if (way == 'memorise') for (const j in res) { const k = i + '.' + j, u = used[k]; if (u && u.day < day) log.push({ student: 'me', subject: 'bio', topic: i, idea: j, ...u, day, type: 'ideas', visit: visits(i), gap: day - u.day, held: res[j] == 2 }) }
  for (const j in res) if (tools[j]) used[i + '.' + j] = { ...tools[j], day }; for (const p of new Set(Object.values(tools).map(t => t.place))) { turns[p] = (turns[p] || 0) + 1; delete choice[p] } }
