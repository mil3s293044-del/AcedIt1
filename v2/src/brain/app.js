import*as marker from'./marker.js';import{regionsFor,tintsFor}from'./regions.js';
import{load,build,U,spots,fibre,rng,TINT,T}from'./scene.js';
import{topic}from'./topics.js';import*as table from'./table.js';import*as show from'./show.js';import*as plan from'./plan.js';import*as nights from'./nights.js';import{climbs}from'./stages.js';import{suggest}from'./engine/modes.js';import*as grow from'./grow.js';import{TOPIC,OPEN,codesOf,pack,unpack}from'../app/codes.js';
const $=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e},stage=document.getElementById('stage'),note=document.getElementById('note'),mq=matchMedia('(max-width:700px)'),quiet=matchMedia('(prefers-reduced-motion:reduce)'),P=()=>mq.matches;
const say=t=>note.textContent=t;
const V3=(x,y,z)=>new T.Vector3(x,y,z),TAN=Math.tan(13*Math.PI/180);
/* got: what changed tonight, 'topic.idea' to '!' (right) or 'd' (comes back first). day0: no made-up lights anywhere. start0: something has been studied */
let got=new Map,day0=true,start0=null,last={},cu=2,cur=5,mode='memorise',here='home',busy=false,S=null,ui=null,W=1,H=1;
const canvas=$('canvas'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');canvas.setAttribute('aria-hidden','true');svg.setAttribute('aria-hidden','true');stage.append(canvas,svg);

/* ---- Biology's topics ---- */
const GOLD=[1,.66,.19],DUE=[.62,.38,.10],NEW=[.30,.72,.60],GREEN=[.42,1,.22],AQUA=[.10,.95,.70],LINK=[.22,.62,.52];
const SUBJ=[{n:'English',g:0,c:9},{n:'Methods',g:1,c:12},{n:'History',g:3,c:4},{n:'Chemistry',g:4,c:0}];
/* name, unit, group inside the unit (-1 none), one letter for each idea. Everyone starts with every idea new */
const TOP=[['Cells',0,-1,'ggg'],['Cell cycle',0,-1,'gg'],['Homeostasis',0,-1,'gn'],['Inheritance',1,-1,'gg'],['Adaptations',1,-1,'gn'],['Enzymes',2,0,'ggndnnnn'],['Photosynthesis',2,0,'ggg'],['Respiration',2,0,'gnn'],['DNA',2,1,'gnn'],['Proteins',2,1,'nnn'],['Immunity',3,2,'nnn'],['Vaccines',3,2,'nn']].map(([a,b,c,k])=>[a,b,c,'n'.repeat(k.length)]);
const SAC=[['Area of study 2','',2],['Area of study 1','',2],['Area of study 1','',3]],E=5,isOpen=i=>OPEN.includes(TOPIC[i]);
/* what each idea looked like when tonight began; got holds what changed since */
let base=TOP.map(t=>t[3]);const names=i=>topic(i).ideas.map(x=>x.name);
/* yr: the day being looked at when someone scrubs through their year; null means now. ten: the replay after a session */
let yr=null,ten=null;const held=i=>ten&&ten.hold&&ten.i==i&&ten.was,gs=(i,j)=>held(i)?held(i).s[j]||0:yr!=null?grow.stageOn(i,j,yr,plan.now()):grow.stage(i,j),gl=i=>held(i)?held(i).drawn:yr!=null?grow.linksOn(i,yr,plan.now()):grow.links(i),gr=()=>yr!=null?grow.roadsOn(yr,plan.now()):grow.roads();
const kinds=i=>[...base[i]].map((k,j)=>got.get(i+'.'+j)||k),lit=()=>[...got.values()].filter(v=>v=='!').length;
/* L: only these ideas, when the student is studying just what's in their notes */
const tally=(i,L)=>{const k=kinds(i).filter((_,j)=>!L||L.includes(String(j))),c=q=>k.filter(x=>q.includes(x)).length;return{ok:c('g!'),due:c('d'),nw:c('n'),n:k.length}};
const words=(i,L)=>{const t=tally(i,L);return t.ok==t.n?`All ${t.n} remembered`:[t.ok&&t.ok+' remembered',t.due&&t.due+' due back',t.nw&&t.nw+' new'].filter(Boolean).join(', ')};
/* what to offer first: due beats new; everything remembered means nothing is needed today */
const mineOf=()=>0;
const card=i=>plan.tonight().find(c=>c.topic===i),pick=i=>card(i)?.way||(climbs(i)?plan.suggest(i,kinds(i)):0)||suggest({type:'ideas',visits:plan.visits(i),ideas:kinds(i).map(k=>({met:k!='n',due:k=='d'}))});
/* anything left half done comes first */
const offer=i=>WAYS.map(w=>w[0]).find(w=>table.inProgress(mineOf(i)?i+'n':i,w))||(mineOf(i)?(t=>t.due?'memorise':t.nw?'learn':'revise')(tally(i,mineOf(i))):pick(i));
/* what Start opens: the first card the schedule holds for tonight */
const next=()=>{const c=plan.tonight()[0];return c?c.topics?c.topics[0]:c.topic:-1},nextName=()=>{const c=plan.tonight()[0];return c.mix?c.why=='look'?'your last look':'the mixed test':c.catch?'the quick one':TOP[c.topic][0]};let mixing=null;

/* ---- where things sit, in fractions of the stage height from its middle: [desktop, phone] ---- */
const CELL=[[[-.625,0,.160,.285],[0,.3165,.233,.0755]],[[-.285,-.01,.160,.285],[0,.153,.233,.0755]],[[.135,0,.235,.300],[0,-.0605,.233,.1255]],[[.590,-.005,.190,.285],[0,-.266,.233,.0700]]];
const TPOS=[[[-.055,.085],[-.142,-.006]],[[.050,-.045],[0,-.006]],[[-.040,-.175],[.142,-.006]],[[-.030,.060],[-.085,-.006]],[[.030,-.120],[.085,-.006]],[[-.105,.085],[-.142,.044]],[[.105,.065],[0,.044]],[[-.105,-.055],[.142,.044]],[[.105,-.085],[-.085,-.062]],[[-.045,-.190],[.085,-.062]],[[-.045,.055],[-.085,-.004]],[[.045,-.110],[.085,-.004]]];
const UCELL=[[0,.002,.790,.355],[0,.005,.262,.372]];
const UPOS=[[[-.40,.06],[-.10,.215]],[[0,-.04],[.095,.030]],[[.40,.07],[-.085,-.165]],[[-.22,.06],[-.08,.140]],[[.22,-.03],[.08,-.100]],[[-.505,.070],[-.104,.232]],[[-.232,-.045],[.108,.205]],[[-.005,.070],[-.020,.085]],[[.325,.055],[-.104,-.185]],[[.555,-.030],[.104,-.205]],[[-.20,.05],[-.108,.02]],[[.20,-.02],[.108,-.01]]];
const CHAM=[[[-.262,.005,.415,.250],[0,.165,.214,.172]],[[.440,.005,.245,.250],[0,-.190,.214,.114]],[[0,.005,.440,.250],[0,0,.214,.135]]];
/* the four ways to study, and where each branch ends */
const WAYS=[['learn','Learn it',[-.315,.165],[-.118,.068]],['memorise','Memorise it',[.315,.165],[.118,.068]],['revise','Revise it',[-.315,-.175],[-.008,-.250]],['test','Test it',[.315,-.175],[.008,-.250]]];
const D0=V3(-.9,.75,8.4).normalize(),D1=V3(.30,.34,1).normalize(),UP=V3(0,1,0),C0=V3(.72,.66,1.02);
const R1=V3().crossVectors(UP,D1).normalize(),U1=V3().crossVectors(D1,R1);
const pl=(u,v)=>C0.clone().addScaledVector(R1,u).addScaledVector(U1,v);
const ripe=s=>s.length?s.reduce((a,b)=>a+b,0)/s.length/5:0;
/* the growth screens are the brain, the subject and the topic again, seen on any day */
const BASE={g1:'grown',g2:'subject',g3:'home'};
const hs={grown:()=>P()?.76:.43,subject:()=>P()?1.85:1.35,unit:()=>P()?1.25:.86,choose:()=>P()?.86:.54,topic:()=>P()?.62:.36};hs.check=hs.subject;
/* where Unit 3 and 4 topics wait while the starter cards run */
const CPOS=[[[-.70,.02],[-.172,.350]],[[-.53,.21],[-.062,.350]],[[-.28,.325],[.062,.350]],[[0,.350],[.172,.350]],[[.28,.325],[-.125,.215]],[[.53,.21],[0,.215]],[[.70,.02],[.125,.215]]],CLOW=[[-.92,.02],[-.74,.26],[-.38,.33],[0,.33],[.38,.33],[.74,.26],[.92,.02]];
const low=()=>!P()&&H<560,K=()=>P()?1:0;
/* each level looks at the spot the last one was tapped on, so going in always feels like going in */
const centre=v=>{v=BASE[v]||v;if(v=='subject'||v=='check')return[0,0];const c=CELL[cu][K()],h=hs.subject(),q=[c[0]*h*.8,c[1]*h*.8];if(v=='unit')return q;const t=UPOS[cur][K()],hu=hs.unit();return[q[0]+t[0]*hu*.8,q[1]+t[1]*hu*.8]};
const homeH=()=>{const a=W/H;return P()?Math.max(3.72/a,3.6):Math.max(3.85,5.4/a)};
function camOf(v){if(v=='g3'&&!P())return{at:V3(0,-.47,0),d:D0.clone(),h:homeH()*1.34};if(v=='g2'){const h=hs.subject();return P()?{at:pl(0,-.10*h),d:D1.clone(),h:h*1.12}:{at:pl(0,-.115*h),d:D1.clone(),h:h*1.24}};v=BASE[v]||v;if(v=='home')return{at:V3(0,P()?-.10:-.30,0),d:D0.clone(),h:homeH()};return{at:pl(...centre(v)),d:D1.clone(),h:hs[v]()}}
/* where the study table leaves its round opening, in fractions of the stage */
const eye=()=>{const s=stage.getBoundingClientRect(),o=table.hole(stage);return[(o.x-s.left-W/2)/H,(H/2-o.y+s.top)/H,o.R/H]};
const spot=(v,[x,y])=>{const c=centre(v),h=hs[v]();return pl(c[0]+x*h,c[1]+y*h)};
/* tips of a neuron: its ideas reach up and out, so the name can sit underneath */
const tip=(hub,r,j,n,s)=>{const q=n==1?1.57:3.75-(j+.5)/n*4.35+Math.sin(s*3.1+j)*.12,l=r*(1+.16*Math.sin(s*5+j*2.3));return hub.clone().addScaledVector(R1,Math.cos(q)*l*1.08).addScaledVector(U1,Math.sin(q)*l)};
/* everything in Biology for a given level: cells, SAC chambers, neurons, idea lights, branches to the ways to study */
let bioAt=null;
const LEN=[.46,.66,.82,.93,1,1.04],WID=[.42,.62,.85,1.12,1.24,1.32],at5=(A,s)=>{const f=Math.min(4,Math.floor(s));return A[f]+(A[f+1]-A[f])*(s-f)};
function place(v){v=BASE[v]||v;const k=K(),deep=v=='choose'||v=='topic'||v=='grown',o={cells:[],cham:[],tops:[],ways:0};
 if(v=='home'){const s=bioAt||[];TOP.forEach((t,i)=>{const hub=(s[i]||pl(0,0)).clone(),S5=[...t[3]].map((_,j)=>gs(i,j)),r=.050+.036*ripe(S5);o.tops.push({hub,r,a:.0,s:S5,l:gl(i),ids:S5.map((x,j,q)=>tip(hub,r*at5(LEN,x),j,q.length,i))})});CELL.forEach((c,i)=>{const m=V3();let n=0;TOP.forEach((t,j)=>t[1]==i&&(m.add(o.tops[j].hub),n++));o.cells.push({at:m.multiplyScalar(1/n),rx:.10,ry:.10,a:0})});SAC.forEach(s=>o.cham.push({at:o.cells[s[2]].at.clone(),rx:.05,ry:.05,a:0}));return o}
 const h=hs[v](),hS=hs.subject(),cc=centre(v);
 CELL.forEach((c0,i)=>{const c=c0[k];if(v=='subject'||v=='check')o.cells.push({at:spot(v,c),rx:c[2]*h,ry:c[3]*h,a:v=='check'?0:1});else if(i==cu){const u=UCELL[k],b=deep?2.3:1;o.cells.push({at:spot(v,[u[0],u[1]]),rx:u[2]*h*b,ry:u[3]*h*b,a:1,sq:1})}else{const d=[c[0]-CELL[cu][k][0],c[1]-CELL[cu][k][1]],m=k?[0,Math.sign(d[1])*1.1]:[Math.sign(d[0])*1.9,d[1]];o.cells.push({at:pl(cc[0]+m[0]*h,cc[1]+m[1]*h),rx:c[2]*hS,ry:c[3]*hS,a:0})}});
 SAC.forEach((s,i)=>{const c=CHAM[i][k],own=s[2]==cu;if(v=='unit'&&own)o.cham.push({at:spot(v,c),rx:c[2]*h,ry:c[3]*h,a:1});else{const p=v=='subject'||v=='check'?CELL[s[2]][k]:[0,0,.3,.3];o.cham.push({at:spot(v,p),rx:p[2]*h*(deep?3:.8),ry:p[3]*h*(deep?3:.8),a:0})}});
 TOP.forEach((t,i)=>{let hub,r,a=1;const own=t[1]==cu;if(v=='subject'){const c=CELL[t[1]][k],q=TPOS[i][k];hub=spot(v,[c[0]+q[0],c[1]+q[1]]);r=(k?.029:.056)*h}
  else if(v=='check'){if(i>4){hub=spot(v,low()?CLOW[i-5]:CPOS[i-5][k]);r=(k?.036:.062)*h}else{const c=CELL[t[1]][k];hub=spot(v,[c[0],c[1]]);r=.03*h;a=0}}
  else if(v=='unit'){if(own){hub=spot(v,UPOS[i][k]);r=(k?.048:.108)*h}else{hub=o.cells[t[1]].at.clone();r=.05*h;a=0}}
  else if(i==cur){if(v=='topic'){const[x,y,q]=eye();hub=spot(v,[x,y-q*.17]);r=q*.60*h}else if(v=='grown'){hub=spot(v,k?[0,.055]:[0,.012]);r=(k?.150:.255)*h}else{hub=spot(v,k?[0,.245]:[0,0]);r=(k?.092:.190)*h}}
  else{const c=UPOS[cur][k],q=own?UPOS[i][k]:[3,3];hub=spot(v,[(q[0]-c[0])*3.2,(q[1]-c[1])*3.2]);r=.09*h;a=0}
  const S5=[...t[3]].map((_,j)=>gs(i,j)),ids=S5.map((x,j,q)=>tip(hub,r*at5(LEN,x)*(v=='choose'&&i==cur&&!k&&j%2?1.05:1),j,q.length,i));o.tops.push({hub,r,a,ids,s:S5,l:gl(i)})});
 o.ways=v=='choose'?1:0;return o}
const mix=(A,B,e)=>{const V=(a,b)=>a.clone().lerp(b,e),N=(a,b)=>a+(b-a)*e,G=(a,b)=>a<=0||b<=0?N(a,b):Math.exp(N(Math.log(a),Math.log(b)));const bx=(a,b)=>({at:V(a.at,b.at),rx:G(a.rx,b.rx),ry:G(a.ry,b.ry),a:N(a.a,b.a),sq:N(a.sq||0,b.sq||0)});return{cells:A.cells.map((c,i)=>bx(c,B.cells[i])),cham:A.cham.map((c,i)=>bx(c,B.cham[i])),tops:A.tops.map((t,i)=>{const u=B.tops[i];return{hub:V(t.hub,u.hub),r:G(t.r,u.r),a:N(t.a,u.a),s:u.s.map((x,j)=>N(t.s[j]??0,x)),l:u.l.map(q=>{const w=t.l.find(z=>z.a==q.a&&z.b==q.b);return{...q,w:N(w?w.w:0,q.w)}}),ids:u.ids.map((x,j)=>V(t.ids[j]||t.hub,x))}}),ways:N(A.ways,B.ways)}};

/* ---- the scene ---- */
let G,net,home,A={t:1};const C=new T.PerspectiveCamera(26,1,.02,60);const cam={at:V3(),d:D0.clone(),h:4};
const st={sel:-1,selA:0,open:0,net:0,home:1,yaw:0},hov={k:-1,a:0},ptr={x:0,y:0,sx:0,sy:0,drag:0,yaw:0};
const KIND={g:GOLD,d:DUE,n:NEW,'!':GREEN},HOT=[V3(-.92,.18,.62),V3(-.42,.64,.72),V3(.66,.54,.72),V3(1.40,-.20,.4),V3(.10,-.42,1.0)];
/* how far through the year, 1 being tonight, for the subjects drawn only as lights */
let homeRank=[];const seen01=()=>yr==null?1:yr<=plan.now()?ramp(grow.first(),plan.now(),yr):1+ramp(plan.now(),grow.LAST,yr);
function homeLights(){const R=rng(11),L=[],p=[],c=[],z=[],h=[];const I=G.attributes.inf,Po=G.attributes.position,N=G.attributes.normal;for(let i=0;i<620;i++){const k=R()*81924|0;if(I.getX(k)<120&&I.getY(k)<4.5)L.push(fibre(V3(Po.getX(k),Po.getY(k),Po.getZ(k)),V3(N.getX(k),N.getY(k),N.getZ(k)),[...TINT[I.getY(k)].map(v=>v*.075),R()],R))}
 /* in the order they were first remembered, so looking back only has to draw fewer */
 const n0=L.length,A5=[];for(const s of SUBJ){const c=s.c||4;spots(G,s.g,c*2+5,{z:.2,edge:5}).filter(q=>px0(q,HOT[s.g])).slice(0,c*2).forEach((a,k)=>A5.push([s.c?(k+1)/c:1.3+k*.09,a,s.g]))}A5.sort((a,b)=>a[0]-b[0]);const rank=A5.map(a=>a[0]);homeRank=A5.map(a=>[a[0],a[2]]);{A5.forEach(([,a])=>{p.push(a.x,a.y,a.z);c.push(...GOLD,1);z.push(.050);h.push(R());L.push(fibre(a,a.nrm,[.24,.16,.05,R()],R,.45))})}
 const mp=[],mc=[],mz=[],mh=[];for(let i=0;i<260;i++){const w=pl((R()-.5)*2.6,(R()-.5)*1.5).addScaledVector(D1,.12-R()*1.1),b=.12+R()*.3;mp.push(...w.toArray());mc.push(.25*b,.95*b,.75*b,.45);mz.push(.007+.009*R());mh.push(R())}
 const o={L:S.lines(L,7),D:S.dots(p,c,z,h,.55),n0,rank,M:S.dots(mp,mc,mz,mh,.6)};S.root.add(o.M);S.root.add(o.L,o.D);return o}
/* keep lights out from under the name written on the section */
const px0=(q,w)=>Math.abs(q.x-w.x)>.36||Math.abs(q.y-w.y)>.17;
const curve=(a,b,col,bow,w0,w1)=>{const m=a.clone().lerp(b,.33),n=a.clone().lerp(b,.67),l=a.distanceTo(b),q=V3().crossVectors(b.clone().sub(a),D1).normalize().multiplyScalar(l*bow);return{a,b,col,w0,w1,m:m.add(q),n:n.addScaledVector(q,.6)}};
/* cells, neurons and idea lights; rebuilt while they travel */
function netBuild(o){const p=[],c=[],z=[],h=[],L=[],Q=[],mul=(k,m)=>k.map(v=>v*m),H1=st.home;
 o.cells.forEach((q,i)=>Q.push({...q,g:q.sq||0,kind:0,seed:i,col:AQUA}));o.cham.forEach((q,i)=>Q.push({...q,a:q.a**3,kind:1,seed:i+.5,col:[.45,1,.85]}));const B=[];
 o.tops.forEach((q,i)=>{const t=TOP[i],k=kinds(i),ty=tally(i),on=ty.ok/ty.n,r=q.r,big=o.ways>.01&&i==cur?o.ways:0;B.push({at:q.hub,rx:r*.40,ry:r*.40,kind:2,seed:i,a:q.a,g:on,col:mul(AQUA,(.55+.55*on)*(i==hovT?1.9:1))});
  const m5=ripe(q.s),see=ramp(34,64,r/cam.h*H)*q.a,home1=H1*.55;
  if(q.a>.01){/* roots: they fill out as the whole topic does */const n4=2+Math.round(m5*2);for(let e=0;e<n4;e++){const w=-.9-(e+(4-n4)/2)*.42+Math.sin(i*2.1+e)*.14,l=r*(.62+.15*Math.sin(i+e*2))*(.72+.4*m5),b=q.hub.clone().addScaledVector(R1,Math.cos(w)*l).addScaledVector(U1,Math.sin(w)*l*.62);L.push(curve(q.hub,b,[...mul(AQUA,.20*q.a),e*.23],(e%2?1:-1)*.14,r*(.055+.03*m5),r*.006))}}
  const room=Math.min(3,Math.floor(grow.TWIGS/k.length)),mids=[];
  k.forEach((x0,j)=>{const G5=q.s[j]||0,x=yr!=null&&yr!=plan.now()?(G5>.5?'g':'n'):x0,g=x=='!',b=q.ids[j],s=(j%2?1:-1)*.13,live=x!='n',col=g?GREEN:x=='g'?GOLD:x=='d'?DUE:LINK,ph=(i*.31+j*.17)%1,d=b.clone().sub(q.hub),len=d.length(),w0=Math.min(r*.085,r*.098)*at5(WID,G5),nor=V3().crossVectors(d,D1).normalize(),dir=d.clone().normalize(),on=u=>q.hub.clone().addScaledVector(dir,u*len).addScaledVector(nor,len*s*3*u*(1-u)*((1-u)+.6*u));mids.push(on(.72));
   if(q.a>.01||home1>.01)L.push(curve(q.hub,b,[...mul(live?col:AQUA,(live?.55:G5>.2?.26:.16)*(i==hovT?1.9:1)*Math.max(q.a,home1)),ph],s,w0,w0*.16));
   if(q.a>.01){/* a fork, once it has held for a second night */const f=ramp(1,2,G5);if(f>.02){const o=on(.66);L.push(curve(o,o.clone().addScaledVector(dir,len*.27*f).addScaledVector(nor,-s*1.9*len*f),[...mul(live?col:AQUA,(live?.32:.14)*q.a),ph],-s*.8,w0*.42,w0*.06))}
    /* fine twigs, only on ideas used in exam questions, and only when they're close enough to see */const T5=ramp(3.5,4,G5)*see;if(T5>.02)for(let e=0;e<room;e++){const u=[.42,.56,.82][e],z=(e%2?1:-1)*(j%2?1:-1),o=on(u),l=r*(.17+.03*Math.sin(j*2+e*3))*T5*(1+.25*ramp(4,5,G5)),t=o.clone().addScaledVector(dir,l*.8).addScaledVector(nor,z*l*.72);L.push(curve(o,t,[...mul(live?col:AQUA,(live?.36:.16)*q.a),ph],z*.16,w0*.34,w0*.05));}}
   const al=Math.max(q.a,H1);p.push(...b.toArray());c.push(...KIND[x],al);z.push((g?.078:x=='n'?.046:x=='d'?.050:.054)*(1+.06*Math.max(0,G5-1)));h.push(x=='n'?9.5:(i*.37+j*.21)%1)})
  /* links between two ideas: one clean arc each, around the outside */
  if(q.a>.01)q.l.forEach(({a,b,w})=>{if(!q.ids[a]||!q.ids[b])return;const A5=mids[a],B5=mids[b],out=A5.clone().lerp(B5,.5).sub(q.hub),nr=V3().crossVectors(B5.clone().sub(A5),D1),sg=out.dot(nr)>0?1:-1;L.push(curve(A5,B5,[...mul([.62,1,.92],.55*Math.min(1,w)*q.a),(a*.3+b*.2)%1],sg*Math.min(.42,.10+.07*Math.abs(a-b)),r*.012*(.6+.4*w),r*.012*(.6+.4*w)))})
  ;for(let j=i+1;j<TOP.length;j++)if(TOP[j][1]==t[1]&&TOP[j][2]==t[2]&&j==i+1&&q.a>.01)L.push(curve(q.hub,o.tops[j].hub,[...mul(AQUA,.10*Math.min(q.a,o.tops[j].a)),(i*.4)%1],.12,r*.03,r*.02));
  if(big>.01){const first=offer(cur);WAYS.forEach((w,j)=>{const e=spot('choose',w[2+K()]),b=q.hub.clone().lerp(e,Math.min(1,big*1.02)),hot=w[0]==first;L.push(curve(q.hub,b,[...mul(hot?[.75,1,.88]:AQUA,(hot?.85:.42)*big),j*.27],(K()&&j>1?(j%2?1:-1)*.10:(j%2?1:-1)*(j>1?-.10:.10)),r*(hot?.075:.055),r*.022));p.push(...b.toArray());c.push(...(hot?[.8,1,.9]:[.2,.8,.6]),big);z.push(hot?.040:.026);h.push(j*.2)})}});
 /* roads between topics: one a pair, never more */
 const rv=Math.max(st.home*.9,o.tops.filter(t=>t.a>.5).length>6?1:0)*(o.ways>.01?0:1);if(rv>.02)gr().forEach(({a,b,w})=>{const A5=o.tops[a],B5=o.tops[b],t=Math.max(Math.min(A5.a,B5.a),st.home*.9);if(t>.02)L.push(curve(A5.hub,B5.hub,[...mul([.62,1,.92],.34*w*t),(a*.3)%1],(a%2?1:-1)*.2,A5.r*.055,A5.r*.055))});
 if(net)for(const k in net){const m=net[k];S.root.remove(m);m.geometry.dispose();m.material.dispose()}
 net={Q:S.quads(Q,R1,U1,7.5),L:S.ribs(L,D1,8),B:S.quads(B,R1,U1,8.5),D:S.dots(p,c,z,h,.55,9)};S.root.add(net.Q,net.L,net.B,net.D);al()}
const al=()=>{if(net)net.D.material.uniforms.al.value=intro!=null?st.home:1;if(home){home.D.material.uniforms.al.value=day0?0:st.home;{const f=seen01(),n=day0?0:home.rank.filter(x=>x<=f+.001).length;home.D.geometry.setDrawRange(0,n);home.L.geometry.setDrawRange(0,(home.n0+n)*52)}home.L.material.uniforms.al.value=st.home;home.M.material.uniforms.al.value=st.open*st.net}};
const ramp=(a,b,x)=>Math.max(0,Math.min(1,(x-a)/(b-a))),lerp=(a,b,t)=>a+(b-a)*t,ease=t=>(t=Math.max(0,t))<.5?2*t*t:1-2*(1-t)*(1-t);
function setCam(){const c=C,d=cam.h/(2*TAN);c.position.copy(cam.at).addScaledVector(cam.d,d);if(st.open>.01&&!quiet.matches){c.position.addScaledVector(R1,ptr.sx*d*.035*st.open).addScaledVector(U1,-ptr.sy*d*.025*st.open)}c.lookAt(cam.at);c.updateMatrixWorld();c.matrixWorldInverse.copy(c.matrixWorld).invert()}
const want={home:{sel:-1,selA:0,open:0,net:0,home:1},subject:{sel:2,selA:1,open:.55,net:1,home:0},unit:{sel:2,selA:1,open:.75,net:1,home:0},choose:{sel:2,selA:1,open:.9,net:1,home:0},topic:{sel:2,selA:1,open:1,net:1,home:0}};want.g1={sel:2,selA:1,open:.92,net:1,home:0};want.g2=want.subject;want.g3=want.home;want.check={sel:2,selA:1,open:.7,net:1,home:0};
let ripple=null,intro=null;
const burst=(at,dur,reach)=>{if(quiet.matches)return;ripple={t0:performance.now(),dur,reach};U.rw.value=20/reach;U.rc.value.copy(at)};
function tick(now){requestAnimationFrame(tick);if(frozen||!S||document.hidden||!seen||show.busy()&&A.t==1)return;const moving=A.t<1||swell||film||ripple||intro||hov.a%1;if(!moving&&now-(tick.l||0)<30)return;const dt=Math.min(.05,(now-(tick.l||now))/1000);tick.l=now;frame(now,dt)}
let seen=true;
function frame(now,dt){U.time.value=quiet.matches?1:now/1000;
 if(A.t<1){A.t=Math.min(1,(now-A.t0)/A.ms);const e=ease(A.t);const a=A.a,b=A.b;cam.at.lerpVectors(a.at,b.at,e);cam.d.copy(a.d).lerp(b.d,e).normalize();cam.h=Math.exp(lerp(Math.log(a.h),Math.log(b.h),e));for(const k of['selA','open','net','home'])st[k]=lerp(a.s[k],b.s[k],e);
  if(A.pa)netBuild(mix(A.pa,A.pb,e));if(A.t==1)A.done()}
 if(swell&&A.t==1){const q=Math.max(0,Math.min(1,(now-swell.t0)/swell.ms));netBuild(q<1?swell.turn?inTurn(swell,q):mix(swell.from,swell.to,1-(1-q)**3):swell.to);if(q==1)swell=null}
 if(film)roll(now);
 const k=1-Math.pow(.002,dt);ptr.sx+=(ptr.x-ptr.sx)*k;ptr.sy+=(ptr.y-ptr.sy)*k;if(!ptr.drag)ptr.yaw*=1-k*.45;
 const m=1-Math.min(1,st.open*2.9);S.root.rotation.set(quiet.matches?0:ptr.sy*.05*m,((quiet.matches?0:Math.sin(now/5200)*.10+ptr.sx*.10)+ptr.yaw)*m,0);S.root.updateMatrixWorld();
 hov.a+=((hov.k>-1?1:0)-hov.a)*(quiet.matches?1:k);if(hov.a<.004)hov.a=0;if(hov.a>.996)hov.a=1;U.hovA.value=hov.a;if(hov.k>-1){if(here=='home')U.hov.value=hov.k;else U.hc.value=hov.k}U.hovA.value=here=='home'?hov.a:0;U.hcA.value=here=='subject'?hov.a:0;
 if(st.sel>-1)U.sel.value=st.sel;U.selA.value=st.selA;U.open.value=st.open;
 if(ripple){const q=(now-ripple.t0)/ripple.dur;if(q>=1){ripple=null;U.rt.value=0}else U.rt.value=Math.max(.001,ripple.reach*q)}
 if(intro!=null){const q=Math.min(1,(now-intro)/1500),e=1-Math.pow(1-q,3);S.cloud.material.uniforms.scat.value=.9*(1-e);S.cloud.material.uniforms.al.value=q<.55?Math.min(.98,q*4):.98*(1-(q-.55)/.45);U.show.value=Math.max(0,(q-.4)/.6);st.home=Math.max(0,(q-.5)/.5);if(q==1){intro=null;U.show.value=1;st.home=1;S.cloud.material.uniforms.al.value=1}}
 al();setCam();S.draw();follow()}
/* ---- words follow the lights ---- */
let tags=[];const v0=V3();
const px=(w)=>{v0.copy(w).applyMatrix4(S?S.root.matrixWorld:new T.Matrix4).project(C);return[(v0.x+1)/2*W,(1-v0.y)/2*H]};
function follow(){for(const t of tags){const[x,y]=px(t.w);if(t.line){t.line.setAttribute('d',`M${t.x.toFixed(1)} ${t.y.toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`);t.dot.setAttribute('cx',x);t.dot.setAttribute('cy',y)}else t.e.style.transform=`translate(${Math.max(4,Math.min(W-2*t.w2-4,x-t.w2)).toFixed(1)}px,${(y+t.dy).toFixed(1)}px)`}}
const lab=(t,s,c,f)=>{const e=$(f?'button':'div','lb '+c+(f?'':' st'),t+(s?`<small class="${/tonight/.test(s)?'gr':/due/i.test(s)?'du':/^(\d+ rem|All)/.test(s)?'go1':''}">${s}</small>`:''));if(f)e.onclick=f;return e};
const only=t=>()=>say(`${t} is coming later. Biology is ready now.`),back=(t,to)=>{const b=$('button','back','‹&nbsp; '+t);b.onclick=()=>go(to);return b};
const act=(p,b,f)=>{const a=$('div','ac',p?`<p>${p}</p>`:''),g=$('button','go',b);g.onclick=f;a.append(g);return a};
const hangs=(u,e,w,dy)=>{u.append(e);tags.push({e,w,dy:0,off:dy})};
const start=()=>{const n=next(),c=plan.tonight()[0];cu=TOP[n][1];cur=n;mixing=c.mix||c.catch?c:null;mode=mixing?c.way:offer(n)||'memorise';go('topic')},road=(e,o={})=>{const r=e?.currentTarget?.getBoundingClientRect();nights.open({x:r&&r.left+r.width/2,y:r&&r.top+r.height/2,start:()=>here=='topic'?table.leaveHome(start):start(),...o})},startAct=(u,p)=>{const n=next();const a=n<0?act((p?p+' ':'')+'You’re clear tonight.','See your nights',road):act(p,'Start '+nextName(),start);if(n>-1&&here=='home'){const b=$('button','qn','Your nights');b.onclick=road;a.append(b)}u.append(a)},open=i=>()=>{if(!isOpen(i))return void say(`${TOP[i][0]} is coming later. Enzymes is ready now.`);cu=TOP[i][1];cur=i;mixing=null;go('choose')},into=i=>()=>{cu=i;go('unit')};
const V={
home(u){u.append($('div','bar','<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C9 7 3 10 3 15a4.500 4.500 0 0 0 8 2.800C10.800 19.500 10 21 8.500 22h7c-1.500-1-2.300-2.500-2.500-4.200A4.500 4.500 0 0 0 21 15c0-5-6-8-9-13z"/></svg><b>Acedit</b></span><span></span>'));me&&u.querySelector('.bar span:last-child').append(me());const gb=$('button','gb','Your brain');gb.onclick=seeGrowth;u.querySelector('.bar span:last-child').prepend(gb);
 const bio=TOP.reduce((s,_,i)=>s+tally(i).ok,0),cn=[0,1,2,3,4].map(i=>i==2?bio?bio+' remembered':'Not started':'Coming later');
 mine.forEach((n,g)=>{if(!n)return;const e=lab(n,cn[g],'pc',g==2?()=>go('subject'):only(n));e.onpointerenter=e.onfocus=()=>hov.k=g;e.onpointerleave=e.onblur=()=>hov.k=-1;hangs(u,e,HOT[g],'mid')});
 const n=next(),c=plan.tonight()[0];
 startAct(u,fresh?fresh:day0&&!start0?'First time here? Start with Enzymes. We’ll teach it from the beginning.':last.way?(last.n?'Green is what you just got right.':'Those come back first.')+(n>-1?` ${nextName()[0].toUpperCase()+nextName().slice(1)} is next.`:''):n<0?'':c.catch?`Quick one first: “${names(c.topic)[c.catch[0]]}” slipped last time.`:plan.reason(c))},
subject(u){u.append($('div','hd','Biology'),back('Brain','home'));const pos=place('subject'),k=K(),h=hs.subject();
 CELL.forEach((c0,i)=>{const c=c0[k],s=SAC.find(s=>s[2]==i),e=lab('Unit '+(i+1),'','un1',into(i));e.onpointerenter=e.onfocus=()=>hov.k=i;hangs(u,e,spot('subject',[c[0],c[1]+c[3]-(k?.004:.030)]),'top')});
 TOP.forEach((t,i)=>{const e=lab(t[0],'','nm'+(isOpen(i)?'':' soon'),open(i));e.dataset.t=i;e.setAttribute('aria-label',t[0]+', '+(isOpen(i)?words(i):'coming later'));e.onpointerenter=e.onfocus=()=>hov.k=t[1];hangs(u,e,pos.tops[i].hub.clone().addScaledVector(U1,-(k?.017:.034)*h),'top')});
 startAct(u,'')},
unit(u){const pos=place('unit'),k=K(),h=hs.unit();u.append($('div','hd','Unit '+(cu+1)),back('Biology','subject'));
 SAC.forEach((s,i)=>{if(s[2]!=cu)return;const c=CHAM[i][k];hangs(u,lab(s[0],'','sac'),spot('unit',[c[0],c[1]+c[3]]),'mid')});
 TOP.forEach((t,i)=>{if(t[1]!=cu)return;const e=lab(t[0],isOpen(i)?words(i):'Coming later','t'+(isOpen(i)?'':' soon'),open(i));e.dataset.t=i;hangs(u,e,pos.tops[i].hub.clone().addScaledVector(U1,-(k?.028:.060)*h),'top')});
 if(next()>-1&&TOP[next()][1]==cu)startAct(u,'')},
choose(u){const M=mineOf(cur),t=TOP[cur],y=tally(cur,M),f=offer(cur),k=K();u.append($('div','hd two',`${t[0]}<small>${words(cur,M)}</small>`),back('Unit '+(cu+1),'unit'));
 const it=(n,a,b)=>n==1?a:b,none=!y.ok&&!y.due,sub={learn:y.nw?it(y.nw,'One new idea to meet',y.nw+' new ideas to meet'):'Go over the ideas again',memorise:y.due?it(y.due,'One idea is due back',y.due+' ideas are due back'):y.ok?'Bring back what you know':'Opens once you’ve learned one',revise:none?'Opens once you’ve learned one':'Fill a blank page, then the gaps',test:none?'Opens once you’ve learned one':'SAC-style, marks at the end'};
 const g=$('div','ways');WAYS.forEach(([id,n])=>{const hot=id==f,on=table.inProgress(M?cur+'n':cur,id),off=id!='learn'&&!y.ok&&!y.due&&!on,b=$('button','way'+(hot?' hot':'')+(off?' off':''),`<b>${n}</b><span>${on?'Carry on where you left off':sub[id]}</span>${hot&&!on?'<i>Suggested</i>':''}`);b.disabled=off;b.onclick=()=>{mode=id;mixing=null;go('topic')};g.append(b)});u.append(g);
 if(climbs(cur)){const b=$('button','qn up',`How far each idea has got`);b.onclick=e=>road(e,{view:'ideas',ideas:topic(cur).ideas.map((x,j)=>({...x,stage:plan.stage(cur,j),slip:kinds(cur)[j]=='d'})),name:t[0]});u.append(b)}
 if(!f)u.append($('p','rest',`Nothing needed here today.${plan.next(cur)?` It comes back ${plan.date(plan.next(cur).day)}.`:''}`))},
topic(){},
g1(u){ten?tonight(u):past(u,'g1')},g2(u){past(u,'g2')},g3(u){past(u,'g3')}};
/* ---- how the brain has grown ---- */
let film=null;const quit=()=>{yr=null;ten=null;film=null},SEE=[['g1',()=>TOP[cur][0]],['g2',()=>'Biology'],['g3',()=>'Whole brain']];
const seeGrowth=()=>{ten=null;yr=plan.now();return go(P()||day0?'g1':'g1')};
/* straight after a session: what it was when they sat down, then what they added */
function tonight(u){const t=ten;u.append($('div','hd two gt',`${TOP[t.i][0]}<small>What grew tonight</small>`));const a=$('div','ac gw',`<p class="big">${t.lines.map(x=>`<span>${x}</span>`).join('')}</p>`),b=$('button','go','Back to your brain'),q=$('button','qn','See it from day one');b.onclick=()=>{go('home');quit()};q.onclick=()=>{if(busy)return;ten=null;yr=plan.now();go('g1')};a.append(b,q);u.append(a);
 const from=S&&!quiet.matches&&place('g1');t.hold=0;const to=S&&place('g1');if(from){const up=to.tops[t.i].s.map((x,j)=>x>from.tops[t.i].s[j]+.001?j:-1).filter(j=>j>-1),turn=[];up.forEach((j,n)=>turn[j]=n);A.p=to;netBuild(from);swell={from,to,i:t.i,turn,n:up.length,t0:performance.now()+650,ms:1300+Math.min(6,up.length)*260};setTimeout(()=>here=='g1'&&ten&&burst(to.tops[t.i].hub,2000,.7),900)}else if(S)A.p=to}
/* any day since they started, on the topic, the subject or the whole brain */
function past(u,v){const now=plan.now(),a=grow.first(),z=grow.last(now),one=v=='g1'?cur:null,lines=c=>[`<b>${c.ideas}</b> ${c.ideas==1?'idea':'ideas'} growing`,`<b>${c.links}</b> ${c.links==1?'link':'links'}`,v=='g3'?`<b>${c.subs}</b> ${c.subs==1?'subject':'subjects'}`:`<b>${c.deep}</b> used in exam questions`].map(x=>`<span>${x}</span>`).join('');
 const bk=$('button','back','‹&nbsp; Brain');bk.onclick=()=>{if(busy)return;go('home');quit()};u.append($('div','hd','Your brain'),bk);
 const sw=$('div','gsw');sw.setAttribute('role','group');sw.setAttribute('aria-label','Look at');for(const[k,n]of S||!still?SEE:SEE.slice(0,2)){const b=$('button','',n());b.setAttribute('aria-pressed',k==v);b.onclick=()=>{if(busy||k==v)return;film=null;go(k).then(()=>ui.querySelector('.gsw [aria-pressed=true]')?.focus({preventScroll:true}))};sw.append(b)}u.append(sw);
 if(v=='g2'&&(S||!still)){const pos=place('subject'),k=K(),h=hs.subject();TOP.forEach((t,i)=>hangs(u,lab(t[0],'','nm'),pos.tops[i].hub.clone().addScaledVector(U1,-(k?.017:.034)*h),'top'))}
 if(v=='g3')mine.forEach((n,g)=>n&&hangs(u,lab(n,'','pc'),HOT[g],'mid'));
 const box=$('div','ac gw'),cn=$('p','cn'),wh=$('p','wh');box.append(wh,cn);
 const say2=()=>{const e=yr>now;wh.innerHTML=`<b>${yr==now?'Tonight':plan.date(yr-now)}</b>${e?'<i>Example, if you keep going</i>':yr==a&&a<now?'<i>Day one</i>':''}`;const c=grow.count(yr,now,one);if(v=='g3'){const f=seen01(),n=day0?0:homeRank.filter(x=>x[0]<=f+.001);c.subs=(c.ideas?1:0)+(n?new Set(n.map(x=>x[1])).size:0);c.ideas+=n?n.length:0}cn.innerHTML=lines(c);if(sl){sl.value=yr;sl.setAttribute('aria-valuetext',wh.textContent);sl.style.setProperty('--f',(yr-a)/(z-a)*100+'%')}};
 let sl=null;const show=()=>{if(S){A.p=place(v);swell=null;if(!busy)netBuild(A.p)}else stills(v);say2()};
 if(z>a){const w=$('div','gsl',`<u style="left:${(now-a)/(z-a)*100}%"></u>`);sl=$('input');sl.type='range';sl.min=a;sl.max=z;sl.step=1;sl.setAttribute('aria-label','Day');sl.oninput=()=>{film=null;yr=+sl.value;if(yr>a)seen=1;show();pb.textContent=PB()};w.append(sl,$('span','l',grow.first()<0?'Day one':'Start'),$('span','r',z>now?'Exam week':'Tonight'));box.append(w)}
 const PB=()=>yr==now&&seen&&z>now?'Keep going to exam week':'Watch it grow';let seen=0;const pb=$('button','go',PB());
 if(z>a){pb.onclick=()=>{if(film){film=null;pb.textContent=PB();return}const on=yr==now&&seen&&z>now||yr>now&&yr<z,from=on||yr<now&&yr>a?yr:a,to=on?z:now;seen=1;if(quiet.matches||!S){yr=to;show();pb.textContent=PB();return}yr=from;pb.textContent='Pause';film={t0:performance.now(),from,to,ms:Math.max(1500,(to-from)*(on?48:150)),show,end(){pb.textContent=PB()}}};box.append(pb)}else{cn.hidden=true;wh.innerHTML=grow.count(now,now).ideas?'<b>Tonight</b>':'<b>Your first right answer grows the first branch.</b>';pb.textContent='Start '+nextName();pb.onclick=()=>{if(busy)return;quit();start()};if(next()>-1)box.append(pb)}
 u.append(box);if(z>a)say2()}
const roll=t=>{const q=Math.min(1,(t-film.t0)/film.ms),f=film;yr=q<1?f.from+(f.to-f.from)*q:f.to;f.show();if(q==1){film=null;f.end()}};

/* everything the study table needs to know about this topic, and what it hands back */
const sat={},born={},ties={};let spreadDone=0,save=()=>{},me=null;
/* one finished session, put into the plan and the brain. Tonight's and every earlier one go through here */
function sessionEnd(e){const i=TOPIC.indexOf(e.topic),by={},off=plan.now()-e.night;if(i<0)return 0;for(const t in e.r){const x=TOPIC.indexOf(t);if(x>-1)by[x]=unpack(x,e.r[t])}
 for(const[t,j]of e.lit){const x=TOPIC.indexOf(t),y=codesOf(x).indexOf(j);if(y<0)continue;got.set(x+'.'+y,'!');grow.right(x,y,plan.now(),e.way=='test')}
 for(const[t,a,b]of e.links||[]){const x=TOPIC.indexOf(t),C=codesOf(x),p=C.indexOf(a),q=C.indexOf(b);if(p>-1&&q>-1)grow.link(x,p,q,plan.now())}
 const T=unpack(i,e.tools||{}),st=unpack(i,e.stages||{});if(off)for(const j in st){st[j]={...st[j]};for(const k of['up','missed'])if(st[j][k]!=null)st[j][k]+=off}
 for(const t in by)plan.record(t,e.way,by[t],e.mix?{}:T);if(e.level)table.level(i,e.level);if(e.way=='learn')firstUp[i]=Object.keys(by[i]||{}).filter(j=>!by[i][j]);start0='learn';return plan.finish(by,e.mix||0,Object.keys(st).length?{[i]:st}:{})}
function session(){const i=cur,way=mode,c=mixing,mix=c?.mix&&c,only=c?.catch,M=!c&&mineOf(i),key=(mix?'mix':only?'catch':M?i+'n':i)+'.'+way;
 /* a mixed night takes its ideas from every topic in the SAC, turn about; at[] says where each one lives */
 const at=[];if(mix){const Q=mix.topics.map(t=>topic(t).ideas.map((_,j)=>[t,j]).filter(([t,j])=>kinds(t)[j]!='n'));for(let k=0;at.length<(way=='test'?6:6)&&Q.some(q=>q[k]);k++)for(const q of Q)if(q[k]&&at.length<6)at.push(q[k])}else topic(i).ideas.forEach((_,j)=>at.push([i,j]));
 const q=mix?{ideas:at.map(([t,j])=>topic(t).ideas[j]),big:'',link:topic(i).link}:topic(i),met={},st=k=>kinds(at[k][0])[at[k][1]],s=plan.sacs()[0],mine=()=>mix?at.filter((_,k)=>'g!'.includes(st(k))).length:tally(i,M).ok;
 at.forEach((_,k)=>{if(st(k)!='n')met[k]=1});if(!table.inProgress(key)){delete sat[key];delete born[key]}const before=sat[key]??=mine(),was0=born[key]??=grow.snap(i),name=mix?mix.name:TOP[i][0],CL=!mix&&climbs(i),then=!mix&&!CL&&card(i)?.then;let full=0;
 const leave=to=>async()=>{if(busy)return;await table.close();main.inert=false;mixing=null;await go(to);ui.querySelector('.hot,.ac .go,.back')?.focus({preventScroll:true})};
 return{id:i,key,way,mine:M,climb:CL&&{opts:plan.opts(i,card(i)),stage:j=>plan.stage(i,j)},name,only,label:M?'Your notes, '+table.NAME[way].toLowerCase():mix?mix.why=='look'?'Last look':'Test it':only?'Quick one first':'',rank:Math.min(5,q.ideas.length),...q,stage,before,first:()=>!spreadDone&&(spreadDone=1),why:c?.catch?'A quick one first.':card(i)||mix?plan.reason(mix||card(i)):'Your pick.',
  unit:r=>{if(mix)return;const u=TOP[i][1],T=TOP.map((t,j)=>j).filter(j=>TOP[j][1]==u);return T.every(j=>j==i?kinds(i).every((k,n)=>r[n]>0||k=='g'||k=='!'):tally(j).ok==TOP[j][3].length)&&{name:'Unit '+(u+1),n:T.length}},
  ok:mine,state:()=>met,order:()=>({slipped:only||(way=='learn'?firstUp[i]||[]:[]).filter(k=>!M||M.includes(k)),due:at.map((_,k)=>st(k)=='d'?String(k):0).filter(k=>k&&(!M||M.includes(k)))}),
  get dates(){return plan.path(i)},get next(){return plan.next(i)},get full(){return full},tool:p=>plan.tool(p),plan,road,times:mix||only?null:k=>plan.times(at[k][0],at[k][1]),another:()=>table.again(session()),then:then&&{label:'Now meet something new',go(){mode='learn';mixing=null;table.again(session())}},
  flag:d=>{const a=at[d.idea]||[i];save('flag',{...d,topic:TOPIC[a[0]],idea:a.length>1?codesOf(a[0])[a[1]]:d.idea,way})},
  light:k=>{const[t,j]=at[k];glow(null,j,t);save('lit',{topic:TOPIC[t],idea:codesOf(t)[j],test:way=='test'})},pt:k=>{const r=stage.getBoundingClientRect(),o=S&&A.p||place('topic'),[t,j]=at[k],[x,y]=px(t==i?o.tops[i].ids[j]:o.tops[i].hub);return[r.left+x,r.top+y]},
  done(r,tools,stages,won){const by={},lit=[],T={},A2=n=>Object.fromEntries(Object.entries(n).map(([j,v])=>[codesOf(i)[j],v]));for(const k in r){const[t,j]=at[k];(by[t]||={})[j]=r[k];if(won?won.has(k):r[k]>0)lit.push([t,+j]);else if(met[k])got.set(t+'.'+j,'d')}
   if(!mix)for(const k in tools)T[at[k][1]]=tools[k];const e={topic:TOPIC[i],way,r:Object.fromEntries(Object.entries(by).map(([t,o])=>[TOPIC[t],pack(t,o)])),lit:lit.map(([t,j])=>[TOPIC[t],codesOf(t)[j]]),tools:A2(T),stages:A2(stages||{}),links:(ties[key]||[]).map(([t,a,b])=>[TOPIC[t],codesOf(t)[a],codesOf(t)[b]]),level:table.level(i),night:plan.now(),...(mix?{mix:mix.why=='look'?'look':'mock'}:{})};
   delete ties[key];full=sessionEnd(e);save('session',e);delete sat[key];last={way,n:lit.length};if(S)netBuild(A.p=place('topic'))},
  linked:(a,b)=>{const x=at[a],y=at[b];if(x&&y&&x[0]==y[0]){(ties[key]||=[]).push([x[0],+x[1],+y[1]]);if(grow.link(x[0],x[1],y[1],plan.now())&&S)stretch(1400)}},
  /* what tonight added, shown once on the neuron itself, then home */
  finish:()=>{const g=!mix&&S&&grow.gained(i,was0);if(g&&g.any){ten={i,was:was0,hold:1,...g};return leave('g1')()}return leave('home')()},leave:()=>leave(mix||only?'home':'choose')()}}
const main=document.querySelector('main');
let firstUp={},fresh='';/* the student's own subjects, one for each part of the brain */let mine=regionsFor();const wear=(names,slots)=>{mine=regionsFor(names);tintsFor(names,slots).forEach((c,g)=>U.tint.value[g].set(...c))};
/* a new night: what was right last night turns gold and the schedule carries on */
const newNight=()=>{plan.sleep();got.clear();last={};spreadDone=0;base=TOP.map((_,i)=>plan.kinds(i))};
/* start from nothing and play the student's whole history back, one night at a time, up to today */
function replay(rows,start,today){got.clear();last={};mixing=null;firstUp={};start0=null;yr=null;ten=null;film=null;wear();
 base=TOP.map(t=>t[3]);plan.init(TOP,names,start,isOpen);grow.init(TOP,plan.times,true);const to=n=>{while(plan.now()<n)newNight()};
 for(const e of rows){to(e.night);try{if(e.kind=='session')sessionEnd(e.data);else if(e.kind=='lit'){const i=TOPIC.indexOf(e.data.topic),j=codesOf(i).indexOf(e.data.idea);if(j>-1){got.set(i+'.'+j,'!');grow.right(i,j,plan.now(),e.data.test)}}else if(e.kind=='night')plan.setNight(e.data.weekday,e.data.on);else if(e.kind=='date'){const i=TOPIC.indexOf(e.data.topic),d=e.data.night-plan.now();if(i>-1&&d>0)plan.moveTo(i,d)}else if(e.kind=='setup'){if(e.data.mins)plan.setMins(e.data.mins);wear(e.data.subjects,e.data.slots)}else if(e.kind=='sac')plan.setSac(e.data.name,e.data.night-plan.now());else if(e.kind=='tool')plan.useMore(e.data.place,e.data.tool)}catch(x){console.warn('Skipped one saved item',e.kind,x)}}
 to(today);/* straight from the first visit: they can carry on tonight, whichever nights they chose */fresh=today==0&&rows.length&&!rows.some(e=>e.kind=='session')?rows.some(e=>e.kind=='lit')?'Your first light is on. Got a few more minutes?':'Your first idea is waiting. Got a few more minutes?':'';if(fresh)plan.openTonight();last={};spreadDone=0;if(S&&A.p)A.p=place(here)}
plan.heard((kind,data)=>save(kind,kind=='date'?{topic:TOPIC[data.i],night:data.night}:data));
/* title, a way back that keeps the place, and how far through */
const header=(u,t,b,f,bare)=>{const h=$('div','hd run',t+(bare?'':'<i class="pg"><u></u></i>')),k=$('button','back',(b=='Skip'?'':'‹&nbsp; ')+b);k.onclick=f;u.append(h,k);return x=>h.querySelector('u').style.transform=`scaleX(${Math.max(.03,x)})`};
/* an idea answered right lights up where it sits, before the session is over */
/* the drawn neuron stretches from what it was to what it is now */
let swell=null;/* after a session the branches grow one after another, each starting before the last has finished */
const inTurn=(w,q)=>{const o=mix(w.from,w.to,q),h=o.tops[w.i],a=w.from.tops[w.i],b=w.to.tops[w.i],span=.5,gap=w.n>1?(1-span)/(w.n-1):0;w.turn.forEach((n,j)=>{const e=1-(1-ramp(n*gap,n*gap+span,q))**3;h.s[j]=lerp(a.s[j],b.s[j],e);h.ids[j]=a.ids[j].clone().lerp(b.ids[j],e)});return o};const stretch=(ms=1100)=>{const to=place(here);if(!S||quiet.matches||!A.p||A.t<1){A.p=to;if(S)netBuild(to);return}swell={from:swell?mix(swell.from,swell.to,ease(Math.min(1,(performance.now()-swell.t0)/swell.ms))):A.p,to,t0:performance.now(),ms};A.p=to};
function glow(u,j,i){got.set(i+'.'+j,'!');grow.right(i,j,plan.now(),mode=='test');if(!S&&here=='topic')sketch();if(S){stretch();burst(A.p.tops[i].ids[j],1200,here=='check'?.6:.16)}}
/* measure a new set of words against where the camera will stop */
function settle(){svg.innerHTML='';svg.setAttribute('viewBox',`0 0 ${W} ${H}`);const s=stage.getBoundingClientRect();for(const t of tags){const b=t.e.getBoundingClientRect();if(t.ln){const cx=W*t.pct[0]/100,cy=H*t.pct[1]/100,to=P()?[cx,cy+(t.pct[1]<50?1:-1)*(b.height/2-3)]:t.pct[0]<30&&t.pct[1]>30?[cx+b.width/2+2,cy]:t.pct[0]>70&&t.pct[1]>30?[cx-b.width/2-2,cy]:[cx+(t.pct[0]<50?1:-1)*(b.width/2+2),cy+4];t.x=to[0];t.y=to[1];const N='http://www.w3.org/2000/svg';t.line=document.createElementNS(N,'path');t.dot=document.createElementNS(N,'circle');t.dot.setAttribute('r',2.5);svg.append(t.line,t.dot)}else{t.w2=b.width/2;t.dy=t.off=='mid'?-b.height/2:0}}}
/* ---- moving between levels ---- */
const depth={g3:0,g2:1,g1:3,check:1,home:0,subject:1,unit:2,choose:3,topic:4};
const wait=t=>new Promise(r=>setTimeout(r,t));
const seat=()=>{const r=stage.getBoundingClientRect(),o=table.hole(stage);if(r.top<0||o.y+o.R*1.6>innerHeight)scrollTo({top:scrollY+r.top-8,behavior:'instant'});};
async function go(n){if(busy)return;busy=true;const from=here,first=!ui;say('');const study=n=='topic';if(study){seat();main.inert=true;table.open(session())}hov.k=-1;hovT=-1;const old=ui;if(old){old.inert=true;old.classList.add('out');svg.classList.add('out')}
 const u=$('div','ui out');here=n;const newTags=()=>{tags=[];svg.innerHTML='';old&&old.remove();ui=u;V[n](u);stage.append(u)};
 const b={...camOf(n),s:want[n]};if(want[n].sel>-1)st.sel=want[n].sel;
 if(!S){cam.at.copy(b.at);cam.d.copy(b.d);cam.h=b.h;st.open=0;setCam();newTags();settle();stills(n);follow()}
 else if(first||quiet.matches){if(!first){canvas.style.opacity=0;await wait(170)}jump(b,n);newTags();settle();frame(performance.now(),0);canvas.style.opacity=1}
 else{if(study)setTimeout(table.close_in,540);const d=Math.abs(depth[n]-depth[from]),big=from=='home'||n=='home';await wait(90);swell=null;const pb=place(n);const p=new Promise(r=>A={a:{at:cam.at.clone(),d:cam.d.clone(),h:cam.h,s:{...st}},b,pa:A.p||place(from),pb,t:0,t0:performance.now(),ms:n==from?1:!d?700:n=='home'?1500:big?1250+d*90:900,done:r});
  await p;A.p=pb;A.pa=null;if(n=='home'&&from=='topic')burst(pb.tops[cur].hub,2200,3.2);newTags();settle();follow()}
 void u.offsetWidth;u.classList.remove('out');svg.classList.remove('out');busy=false;if(study){if(!S||quiet.matches)table.close_in();table.deal(session())}}
function jump(b,n){cam.at.copy(b.at);cam.d.copy(b.d);cam.h=b.h;Object.assign(st,b.s);if(b.s.sel<0)st.sel=2;A={t:1,p:place(n)};netBuild(A.p)}
/* ---- pointer: look around, touch a part ---- */
/* the topic whose neuron is under the pointer: its body, its branches or its lights */
let hovT=-1;const near=(x,y)=>{if(here!='subject'&&here!='unit')return-1;const o=S&&A.p||place(here);let b=-1,bd=P()?24:20;o.tops.forEach((t,i)=>{if(t.a<.5)return;const[hx,hy]=px(t.hub),e=px(t.hub.clone().addScaledVector(R1,t.r));let d=Math.hypot(hx-x,hy-y)-Math.abs(e[0]-hx)*.4;for(const p of t.ids){const[tx,ty]=px(p),u=tx-hx,v=ty-hy,k=Math.max(0,Math.min(1,((x-hx)*u+(y-hy)*v)/(u*u+v*v||1)));d=Math.min(d,Math.hypot(hx+u*k-x,hy+v*k-y))}if(d<bd){bd=d;b=i}});return b};
const lift=i=>{if(i==hovT)return;hovT=i;ui&&ui.querySelectorAll('[data-t]').forEach(e=>e.classList.toggle('on',e.dataset.t==i));if(S&&A.p&&!busy)netBuild(A.p)};
/* what a tap or the mouse means here: words win where the words are, then the nearest neuron, even under the empty edge of a name's button */
const aim=e=>{const u=e.target.closest&&e.target.closest('.un1,[data-t]'),own=u&&u.dataset.t?+u.dataset.t:-1;if(!u&&e.target!=canvas&&e.target.tagName!='IMG')return-1;if(u&&(()=>{const g=document.createRange();g.selectNodeContents(u);const r=g.getBoundingClientRect();return e.clientX>r.left-3&&e.clientX<r.right+3&&e.clientY>r.top&&e.clientY<r.bottom})())return own;const r=stage.getBoundingClientRect(),t=near(e.clientX-r.left,e.clientY-r.top);return t>-1?t:own};
stage.addEventListener('click',e=>{if(busy||ptr.mv||!e.detail)return;const t=aim(e);if(t>-1){e.stopPropagation();lift(t);open(t)()}},true);
let front=null;const inCell=(x,y)=>{const X=(x-W/2)/H,Y=(H/2-y)/H;return CELL.findIndex(c0=>{const c=c0[K()];return Math.abs(X-c[0])<c[2]&&Math.abs(Y-c[1])<c[3]})};const hit=(x,y)=>{if(!front){front=[];const p=G.attributes.position,i=G.attributes.inf,N=G.attributes.normal;for(let k=0;k<81924;k+=9)if(p.getZ(k)>.05&&N.getZ(k)>.1&&i.getY(k)<4.5)front.push([V3(p.getX(k),p.getY(k),p.getZ(k)),i.getY(k)])}let b=-1,bd=(W*.022)**2;for(const[q,g]of front){const[X,Y]=px(q),d=(X-x)**2+(Y-y)**2;if(d<bd){bd=d;b=g}}return b};
stage.addEventListener('pointermove',e=>{const r=stage.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;if(e.pointerType=='mouse'){ptr.x=x/W*2-1;ptr.y=y/H*2-1}if(ptr.dn!=null){const d=x-ptr.dn;if(Math.abs(d)>7&&here=='home'){ptr.drag=1;ptr.mv=1}if(ptr.drag)ptr.yaw=Math.max(-.9,Math.min(.9,ptr.y0+d/W*2.4))}else if(e.pointerType=='mouse'&&S&&!busy&&e.target==canvas){if(here=='home'){const g=hit(x,y);hov.k=g;canvas.style.cursor=g>-1?'pointer':'grab'}else{const t=aim(e);lift(t);if(here=='subject')hov.k=inCell(x,y);canvas.style.cursor=t>-1||(here=='subject'&&hov.k>-1)?'pointer':''}}else if(e.pointerType=='mouse'&&!busy)lift(aim(e))});
stage.addEventListener('pointerleave',()=>{ptr.x=ptr.y=0;hov.k=-1;lift(-1);ptr.drag=0;ptr.dn=null});
canvas.addEventListener('pointerdown',e=>{const r=stage.getBoundingClientRect();ptr.dn=e.clientX-r.left;ptr.y0=ptr.yaw;ptr.mv=0});addEventListener('pointerup',()=>{ptr.drag=0;ptr.dn=null});addEventListener('pointercancel',()=>{ptr.drag=0;ptr.dn=null});
canvas.addEventListener('click',e=>{if(ptr.mv||busy||!S)return;const r=stage.getBoundingClientRect();if(here=='subject'){const c=inCell(e.clientX-r.left,e.clientY-r.top);return void(c>-1&&into(c)())}if(here!='home')return;const g=hit(e.clientX-r.left,e.clientY-r.top);if(g==2)go('subject');else if(g>-1){hov.k=g;setTimeout(()=>hov.k==g&&(hov.k=-1),900);mine[g]&&only(mine[g])()}});
/* ---- size, start, and a still picture where 3D is off ---- */
let still=false;
/* the same neuron, drawn flat, for screens without 3D */
const sketch=()=>{const q=place('topic').tops[cur],[x,y]=px(q.hub),c={g:'#FFB43C',d:'#A8742A','!':'#86E04C'};svg.innerHTML=kinds(cur).map((k,j)=>{const[a,b]=px(q.ids[j]);return`<path d="M${x} ${y}Q${(x+a)/2+(b-y)*.14} ${(y+b)/2-(a-x)*.14} ${a} ${b}" fill="none" stroke="${c[k]||'#4FA88C'}" stroke-width="3" opacity=".7"/><circle cx="${a}" cy="${b}" r="7" fill="${c[k]||'#0E2A20'}" stroke="${c[k]||'#6FD0AE'}" stroke-width="2"/>`}).join('')+`<circle cx="${x}" cy="${y}" r="13" fill="#5FD8B4"/>`};
/* Your brain, drawn flat: one neuron for a topic, all twelve for the subject */
const flat=n=>{const one=n=='g1',wide=W>H*1.2,top=one?130:H<480?112:150,bot=H-(H<480?172:P()?265:235),cols=wide?6:3,rows=12/cols,draw=(i,x,y,r)=>{const st=[...TOP[i][3]].map((_,j)=>gs(i,j)),at=st.map((s,j)=>{const t=Math.PI*(1.12+(st.length>1?j/(st.length-1):.5)*-1.24),l=r*(.42+.58*at5(LEN,s))*(j%2?1:.88);return[x+Math.cos(t)*l,y-Math.sin(t)*l]}),mid=j=>[x+(at[j][0]-x)*.7,y+(at[j][1]-y)*.7],live=s=>s>.5,due=yr==null||yr==plan.now()?kinds(i):'',room=one?Math.min(3,Math.floor(grow.TWIGS/st.length)):0;
 return st.map((s,j)=>{const[a,b]=at[j];return s<.05&&!one?'':`<g${live(s)&&due[j]=='d'?' opacity=".5"':''}><path d="M${x} ${y}L${a} ${b}" style="stroke:${live(s)?'#E9A53A':'#4FA88C'};stroke-width:${live(s)?Math.max(1.5,Math.min(6,r*.03*at5(WID,s))):1.5};stroke-linecap:round;opacity:${live(s)?.85:.5}"/><circle cx="${a}" cy="${b}" r="${Math.max(2.2,r*.045)}" style="fill:${live(s)?'#FFE7B8':'#0E2A20'};stroke:${live(s)?'#FFB43C':'#6FD0AE'};stroke-width:1.5"/>`+(s>=grow.EXAM?[.42,.58,.78].slice(0,room).map((u,e)=>{const z=(e%2?1:-1)*(j%2?1:-1),X=a-x,Y=b-y,c=x+X*u,d=y+Y*u;return`<path d="M${c} ${d}L${c+X*.12-Y*.09*z} ${d+Y*.12+X*.09*z}" style="stroke:#E9A53A;stroke-width:1.6;stroke-linecap:round;opacity:.8"/>`}).join(''):'')+'</g>'}).join('')+gl(i).map(l=>{const p=mid(l.a),q=mid(l.b);return`<path d="M${p}Q${(p[0]+q[0])/2+((p[0]+q[0])/2-x)*.5} ${(p[1]+q[1])/2+((p[1]+q[1])/2-y)*.5} ${q}" style="fill:none;stroke:#BFF5E4;stroke-width:${one?1.8:1};opacity:.75"/>`}).join('')+`<circle cx="${x}" cy="${y}" r="${r*.13}" style="fill:#5FD8B4;stroke:none"/>`+(one?'':`<text x="${x}" y="${y+r*.36+13}" text-anchor="middle" style="fill:#E9F5EF;font:600 ${W<360?12:13}px Inter,sans-serif">${TOP[i][0]}</text>`)};
 svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
 if(one)return svg.innerHTML=draw(cur,W/2,top+(bot-top)*.8,Math.min(W*.4,(bot-top)*.72,240));
 const cw=Math.min(W-32,760)/cols,ch=(bot-top)/rows;svg.innerHTML=TOP.map((_,i)=>draw(i,(W-cw*cols)/2+cw*(i%cols+.5),top+ch*(Math.floor(i/cols)+.62),Math.min(cw*.4,ch*.44))).join('')};
const stills=n=>{let i=stage.querySelector('img');if(!i){i=$('img');i.alt='';stage.prepend(i)}i.style.opacity=n=='topic'||/^g\d/.test(n)?0:1;if(/^g\d/.test(n))return flat(n);if(n=='topic')return sketch();i.src=`img/${P()?'p-':''}${n=='check'?'subject':n}0.jpg`};
function fit(){const w=stage.clientWidth,h=stage.clientHeight;if(w==W&&h==H)return false;W=w;H=h;C.aspect=W/H;C.updateProjectionMatrix();if(S){S.size(W,H,Math.min(devicePixelRatio||1,P()?1.75:2))}return true}
let wasP=P();const redo=()=>{if(!fit()||!ui)return;const p=P()!=wasP;wasP=P();if(busy)return void setTimeout(()=>{W=0;redo()},400);if(here=='topic'){seat();const b=camOf(here);cam.at.copy(b.at);cam.h=b.h;if(S)netBuild(A.p=place(here));else{setCam();svg.setAttribute('viewBox',`0 0 ${W} ${H}`);sketch()}return}if(p){const n=here;ui.remove();ui=null;if(!S){go(n);return}go(n);return}if(S){const b=camOf(here);cam.at.copy(b.at);cam.d.copy(b.d);cam.h=b.h;frame(performance.now(),0)}settle();S&&follow()};
new ResizeObserver(redo).observe(stage);new IntersectionObserver(e=>seen=e[0].isIntersecting).observe(stage);
/* everything a caller needs. rows: the student's history, oldest first, each with the night it happened on (0 is their first) */
export const quietNow=()=>!busy&&!table.isOpen()&&!nights.isOpen()&&here!='topic';
export async function begin({rows,start,today,onSave,avatar,mark}){save=onSave;marker.connect(mark||null);me=avatar;replay(rows,start,today);fit();
 try{if(/still/.test(location.hash))throw 0;G=await load();S=build(canvas,G,{keep:false,pts:P()?16000:30000});canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();S=null;still=true;stills(here)})}catch(e){S=null;still=true;canvas.remove()}
 if(S){W=0;fit();S.cam=C;bioAt=spots(G,2,20,{z:.2,edge:7}).filter(q=>px0(q,HOT[2])).slice(0,TOP.length).map(q=>q.addScaledVector(q.nrm,-.02));home=homeLights();U.mode.value=2}
 await go('home');if(S&&!quiet.matches)intro=performance.now();requestAnimationFrame(tick);if(S)setTimeout(show.warm,1900)}
/* the date changed, or another device saved something */
export async function refresh({rows,start,today,newDay}){if(!quietNow())return false;replay(rows,start,today);await go('home');if(newDay&&start0){if(S)burst(pl(0,0),1800,3);say(`${plan.date(0)}. What you got right before is gold now.`)}return true}
export const tell=say;
/* the first visit plays over the real brain. It only needs to choose the view, light one idea, and hold the picture still while the student writes */
let frozen=false;const idle=async()=>{while(busy)await wait(50)},bare=i=>{cur=i;cu=TOP[i][1];ten={i,was:grow.snap(i),hold:1,lines:[]}};
export const behind={plan,
 hold:x=>{frozen=x},
 home:async()=>{await idle();quit();await go('home')},
 neuron:async topic=>{await idle();bare(TOPIC.indexOf(topic));await go('g1')},
 light:async(topic,idea)=>{await idle();const i=TOPIC.indexOf(topic);bare(i);const j=codesOf(i).indexOf(idea);got.set(i+'.'+j,'!');grow.right(i,j,plan.now(),false);await go('g1')},
 nights:on=>{for(let w=0;w<7;w++)plan.setNight(w,on.includes(w))},
 sac:(name,days)=>plan.setSac(name,days),
 mins:m=>plan.setMins(m)};
if(import.meta.env?.DEV)window.__a={go,start,open:(t,w)=>{cu=TOP[t][1];cur=t;mode=w;mixing=null;return go('topic')},plan,grow,table,TOP,get got(){return got},get here(){return here},get busy(){return busy},get ui(){return ui},get S(){return S}};
