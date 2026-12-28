/* The flow rules' own check (design-v2/flow/plan/modes-check.cjs), run against the copy the app uses. */
/* 40,000 made-up sessions with random answers: nobody gets stuck, nothing is skipped, lights are honest */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as M from '../src/core/modes.js';
test('40,000 made-up sessions through the four ways', () => {
const bad={},hit=k=>bad[k]=(bad[k]||0)+1;let r=7;const R=()=>(r=(r*16807)%2147483647)/2147483647,pick=a=>a[Math.floor(R()*a.length)];const len={};
for(let k=0;k<40000;k++){const way=['learn','memorise','revise','test','start'][k%5],N=1+Math.floor(R()*9),ideas=[...Array(N)].map((_,i)=>({id:'i'+i})),st={};ideas.forEach(i=>{if(R()<.7)st[i.id]=1});
 let s=M.begin(way,ideas,{ideaState:st,due:ideas.filter(()=>R()<.3).map(i=>i.id)}),n=0,seen={},prev=null;if(M.empty(s)){if(way==='learn'||way==='start'||Object.keys(st).length)hit('empty '+way);continue}
 const skill=R();
 while(M.screenOf(s).do!=='done'&&n<200){const o=M.screenOf(s);
  if(M.answer(s,{})!==s||M.answer(s,{text:'  ',got:'right'})!==s)hit('passed empty '+o.do);
  if(o.do==='use'&&prev&&prev.idea===o.idea&&N>1&&!Object.keys(st).length)hit('new question straight after');
  if(way==='test'&&['marked','answer'].includes(o.do)&&!seen.handin)hit('marks early');
  seen[o.do]=1;const g=R()<skill?'right':pick(['part','no']);
  const a=R()<.1?{blank:true}:{text:'x',got:g,ok:true,sure:R()<.5};if(o.do==='all'&&!a.blank)a.found=Object.fromEntries(o.ideas.filter(()=>R()<skill).map(i=>[i,pick(['right','named'])]));
  const t=['see','marked','answer','map','ready','score'].includes(o.do)?{ok:true}:o.do==='handin'?(R()<.3?{back:pick(Object.keys(s.said))}:{ok:true}):a;
  prev=o;s=M.answer(s,t);n++}
 if(n>=200)hit('stuck '+way);(len[way]=len[way]||[]).push(n);
 const res=M.results(s);if(Object.keys(res).length===0)hit('no result '+way);if(Object.values(res).some(v=>![0,1,2].includes(v)))hit('value');
 const want=way==='learn'?Math.min(3,ideas.some(i=>!st[i.id])?ideas.filter(i=>!st[i.id]).length:N):way==='memorise'?Math.min(6,Object.keys(st).length):way==='test'?Math.min(8,Object.keys(st).length):way==='start'?N:Object.keys(st).length;
 if(Object.keys(res).length!==want)hit('unanswered '+way)}
/* exact cases */
const E=['enz','fast','heat','inh'].map(id=>({id})),go=(s,...a)=>a.reduce((s,x)=>M.answer(s,x),s),right={text:'x',got:'right'},no={text:'x',got:'no'},ok={ok:true},eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))hit(m+' '+JSON.stringify(a))};
let a=go(M.begin('memorise',E.slice(0,1),{ideaState:{enz:1}}),no,ok,right,ok);eq(M.results(a),{enz:1},'second go');
a=go(M.begin('learn',E.slice(0,1)),no,ok,right,ok,right,ok);eq(M.results(a),{enz:2},'learned');
a=go(M.begin('revise',E,{ideaState:{enz:1,fast:1,heat:1}}),{text:'x',found:{enz:'right',heat:'named'}},ok);eq([M.screenOf(a).do,M.screenOf(a).idea],['recall','fast'],'gap');
a=go(a,right);eq(M.results(a).fast,1,'gap found after the page is not first go');
eq(M.startWay(['knew it','knew it']),'revise','start');eq(M.startWay(['knew it']),'learn','start1');eq(M.startWay(['knew it','right, not sure']),'memorise','start2');eq(M.startWay(['knew it','close']),'learn','start3');
a=go(M.begin('start',E.slice(0,3)),{...right,sure:true},ok,{...no,sure:true},ok,right,ok);eq([a.start,a.learnFirst,M.results(a)],[{enz:'knew it',fast:'not yet',heat:'right, not sure'},['fast'],{enz:1,fast:0,heat:1}],'starter');
a=go(M.begin('test',E.slice(0,1),{ideaState:{enz:1}}),ok,no,ok,ok,ok,right,ok);eq([a.askNew,M.results(a)],[['enz'],{enz:1}],'mended');
eq(M.suggest({type:'ideas',visits:2,ideas:[{met:1,due:1}]}),'revise','s1');eq(M.suggest({type:'ideas',visits:1,ideas:[{met:1,due:1}]}),'memorise','s1b');eq(M.suggest({type:'ideas',visits:1,ideas:[{met:1,slipped:1},{met:1,slipped:1},{met:1}]}),'learn','s5');eq(M.suggest({type:'facts',visits:1,ideas:[{met:1,due:1},{}]}),'memorise','s2');eq(M.suggest({type:'ideas',visits:3,ideas:[{met:1}]}),null,'s3');eq(M.suggest({type:'ideas',visits:1,ideas:[{met:1,slipped:1}],testNight:true}),'memorise','s4');
assert.deepEqual(bad, {});
});
