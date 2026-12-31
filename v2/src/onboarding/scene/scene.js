/* The picture behind the onboarding: one living cell that grows with every answer, and becomes the student's own brain at the end.
   createScene(host,{reduced}) -> { to(beat,data) -> promise, answer(el), type(n), skip(), still(on), stop() }
   Set-up answers add shape only. Gold is kept for 'light', the first right answer from memory. */
import{regionsFor}from'../../brain/regions.js';import * as T from 'three';

/* the same five colours the brain uses, then spares for subjects that aren't built yet */
const KNOWN={english:0,methods:1,'mathematical methods':1,biology:2,history:3,chemistry:4};
const HUES=[[1,.34,.55],[.32,.55,1],[.10,.95,.70],[.66,.44,1],[1,.50,.24],[.36,.82,1],[.80,.92,.42],[1,.56,.86]];
const FREE=[5,6,7];
const slotOf=(name,i=0)=>KNOWN[String(name).toLowerCase()]??FREE[[...String(name)].reduce((a,c)=>a+c.charCodeAt(0),i)%3];
/* so the choices on screen can wear the same colour as their strand */
export const colorOf=name=>{const c=HUES[slotOf(name)];return`rgb(${c.map(v=>Math.round(v*255)).join(' ')})`};
/* where each colour lands on the brain */
const LAND=[[-1.02,.12,.70],[-.44,.70,.74],[.62,.62,.80],[1.38,-.08,.42],[.12,-.46,1.02],[-.72,-.42,.86],[.98,.30,.74],[-.10,.98,.46]];
const S0=[.10,.14,1.02],MAX=8;

const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
const io=t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2,out=t=>1-(1-t)**4,line=t=>t,back=t=>1+2.2*(t-1)**3+1.2*(t-1)**2;

/* ---- shaders ---- */
const NOI=`float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.55+vn(p*2.1+3.)*.3+vn(p*4.3+7.)*.15;}`;
const BGF=`precision highp float;varying vec2 v;uniform vec2 foc;uniform float asp,time,dawn;uniform vec3 sky;${NOI}
void main(){vec2 p=(v*2.-1.-foc)*vec2(asp,1.);float d=length(p);vec3 c=mix(vec3(.016,.072,.054),vec3(.005,.022,.018),smoothstep(0.,1.7,d));
 c=mix(vec3(.004,.014,.012),c,dawn);float f=fb(p*1.3+vec2(time*.012,-time*.008));vec2 wq=p*1.7+vec2(f*1.6,-f*1.2)+vec2(time*.006,0.);float fl=pow(1.-abs(vn(wq)*2.-1.),14.)*.55+pow(1.-abs(vn(wq*1.9+9.)*2.-1.),16.)*.3;c+=sky*fl*.24*dawn*exp(-d*.55)*smoothstep(.12,.9,d);c+=sky*(.16+.9*exp(-d*d*.8))*.24*dawn*(.55+.9*f);c*=.86+.3*f;
 c+=(h2(gl_FragCoord.xy+fract(time))-.5)/170.;gl_FragColor=vec4(c,1.);}`;
/* the body of the cell. L is measured in cell bodies */
const CELLF=`precision highp float;varying vec2 v;uniform float time,birth,spark,lit,nuc,ring,ringA,span,spanA,kick,al,close,m;uniform vec3 skin;${NOI}
void main(){vec2 p=v;float r=length(p),th=atan(p.y,p.x);vec3 c=vec3(0.);
 float wob=(fb(vec2(cos(th),sin(th))*1.5+time*.10)-.5)*.42+(vn(vec2(cos(th),sin(th))*3.4-time*.07)-.5)*.10;float R=birth*(1.+wob+.025*sin(time*1.3)+.10*kick);float q=r/max(R,.001);
 vec3 gold=vec3(1.,.70,.22);vec3 sk=mix(skin,gold,lit*.72);
 if(birth>.01){float in_=smoothstep(1.02,.90,q);float sh=pow(clamp(q,0.,1.),4.);
  vec2 lp=p/max(R,.001);float lum=clamp(dot(normalize(vec3(lp,sqrt(max(0.,1.-dot(lp,lp))))),normalize(vec3(-.5,.75,.5))),0.,1.);
  c+=sk*in_*(.05+.42*sh+.10*lum);float g=fb(lp*3.2+vec2(time*.05,3.));c+=sk*in_*smoothstep(.42,.8,g)*.16;
  c+=mix(sk,vec3(.85,1.,.95),.55)*exp(-pow((q-.955)*24.,2.))*(.55+.55*lum);                       /* membrane */
  c+=vec3(.8,1.,.95)*in_*pow(lum,26.)*.45;                                                          /* soft highlight */
  vec2 n=lp-vec2(.10,-.06);float nr=length(n)*(1.+.12*sin(atan(n.y,n.x)*3.+time*.4));
  vec3 nk=mix(sk,gold,nuc);c+=nk*smoothstep(.40,.30,nr)*(.26+.22*nuc)+mix(nk,vec3(1.),.35)*exp(-pow((nr-.36)*30.,2.))*(.34+.2*nuc)+nk*nuc*exp(-dot(n,n)*7.)*.28;              /* nucleus */
  c+=mix(nk,vec3(1.),.6)*exp(-dot(n-vec2(.06,.05),n-vec2(.06,.05))*90.)*.7;
  c+=sk*exp(-max(0.,q-1.)*2.6)*(1.-in_)*.20*birth;}
 float hot=exp(-r*r*70.)*1.5+exp(-r*8.)*.55+exp(-r*2.4)*.10;c+=mix(vec3(.62,1.,.88),gold,nuc)*hot*spark;
 c+=gold*lit*(exp(-r*r*2.2)*.55+exp(-r*.95)*.16);
 c+=mix(sk,vec3(1.),.3)*kick*exp(-r*r*1.8)*.25;
 c+=mix(gold,vec3(1.,.95,.8),.35)*exp(-pow((r-ring)*(3.4/(1.+ring*.25)),2.))*ringA*1.15*(.35+.65/(1.+ring*.5));                /* the wave from a right answer */
 float a=mod(1.5708-th+6.28318,6.28318)/6.28318;float tr=exp(-pow((r-1.72)*50.,2.));c+=vec3(.7,1.,.9)*tr*spanA*(.10+.75*smoothstep(span+.004,span-.004,a)); /* how long a night is */
 c+=vec3(.75,1.,.92)*(exp(-pow((r-1.55)*46.,2.))+.22*exp(-pow((r-1.55)*7.,2.)))*close*.6*smoothstep(0.,1.,close*1.4-fract(a+.25));     /* saving: held inside one line */
 float e=smoothstep(8.,5.,r);gl_FragColor=vec4(c*al*e,1.);}`;
const RIBV=`attribute vec3 p1,n1,p2,n2;attribute vec4 a;attribute vec4 b;varying vec4 A,B;varying float G;varying vec3 E;uniform float g,tw,ang,m,time,px,sx,shake,len;uniform vec3 s0;
vec3 at(vec3 q,vec3 r,float u){float c=cos(ang),s=sin(ang);q=vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z);q.x*=sx;q*=len;float o=b.w*6.28;q+=vec3(sin(time*.55+u*2.6+o),cos(time*.47+u*2.2+o*1.7),0.)*.030*u;
 q+=vec3(sin(time*31.+u*9.+o),cos(time*27.+u*11.),0.)*.035*shake*u;vec3 w=r;float e=smoothstep(0.,1.,clamp(m*1.35-u*.25,0.,1.));return mix(s0+q,w,e);}
void main(){A=a;B=b;G=b.x<.5?g:clamp(tw-(b.x-1.),0.,1.)*step(.6,g);vec3 P=at(p1,p2,b.y),N=at(n1,n2,b.y+.01);E=vec3(a.x*a.w,a.w,mix(length(p1.xy)/.27,2.,m));vec4 v=viewMatrix*vec4(P,1.),w=viewMatrix*vec4(N,1.);vec2 d=w.xy-v.xy;d=length(d)>1e-6?normalize(d):vec2(1.,0.);
 float k=mix(1.,b.z>.5?.45:.20,m);if(b.z>.5){float s=clamp((G-.72)*3.6,0.,1.);v.xy+=a.xy*a.w*s*k;}else v.xy+=vec2(-d.y,d.x)*a.x*a.w*k*4.;gl_Position=projectionMatrix*v;}`;
const RIBF=`precision highp float;varying vec4 A,B;varying float G;varying vec3 E;uniform float time,br,dn,trip,lit,m,typ,al;uniform vec3 col;uniform float on[8];uniform float path,nw;
void main(){vec3 gold=vec3(1.,.70,.22);vec3 c;float first=step(abs(B.x-1.),.1);
 if(B.z>.5){float r=length(A.xy);float id=B.x-1.;float done=path>.5?0.:step(id+.5,dn);vec3 k=col;float w;
  if(path>.5){int i=int(id+.5);float o=0.;for(int j=0;j<8;j++)if(j==i)o=on[j];float star=step(6.5,id);
   if(star>.5){float s=exp(-abs(A.x)*9.)*exp(-abs(A.y)*2.6)+exp(-abs(A.y)*9.)*exp(-abs(A.x)*2.6);w=s*.8*o+exp(-r*r*26.)*o+exp(-pow((r-.62)*22.,2.))*nw*.8;k=vec3(.86,1.,.95);}
   else{w=exp(-pow((r-.34)*mix(26.,15.,o),2.))*mix(.30,1.15,o)+o*exp(-r*r*9.)*.34;k=mix(col,vec3(.80,1.,.94),o*.7);}}
  else{w=exp(-pow((r-.42)*13.,2.))*mix(.45,.95,done)+smoothstep(.42,.25,r)*mix(.05,.20,done)+exp(-r*r*70.)*mix(.25,.9,done)+exp(-pow(max(r-.42,0.)*6.,2.))*step(.42,r)*mix(.05,.22,done);k=mix(col,vec3(1.),done*.25);if(first>.5){k=mix(k,gold,lit);w+=lit*(exp(-r*r*16.)*1.2+exp(-r*3.4)*.75);k=mix(k,vec3(1.,.93,.72),lit*exp(-r*r*22.));w+=typ*exp(-r*r*5.)*.6;}}
  c=k*w*smoothstep(1.,.8,r);}
 else{float u=A.y;if(u>G)discard;float s=abs(E.x/max(E.y,1e-5))*4.,root=smoothstep(.80,1.22,E.z);float core=smoothstep(1.,.35,s),edge=exp(-pow((s-.80)*3.2,2.)),halo=exp(-s*1.25)*smoothstep(4.,2.,s);
  float tip=exp(-(G-u)*(G-u)*420.)*step(.02,G)*(1.-smoothstep(.96,1.,G));float done=step(B.x-.5,dn)*step(.5,B.x);
  float w=(core*.42+edge*.46+halo*.26)*root*1.25;w*=mix(1.05,.50,u);if(B.x>.5&&path<.5)w*=mix(.42,.95,done);
  float pu=exp(-pow((fract(u*.7+B.w*3.1-time*.13)-.5)*11.,2.));w*=1.+pu*.7;vec3 k=mix(col,vec3(1.),edge*.18+tip*.7);
  if(path>.5)w*=.55+.45*step(.5,fract(u*26.-time*.25));
  c=k*w+k*tip*(core+halo)*1.6;
  float hit=0.;if(first>.5){hit=exp(-pow((u-(1.-trip))*7.,2.))*step(.001,trip)*step(trip,1.15);c=mix(c,gold*w*1.7,lit);}
  else if(B.x<.5){hit=exp(-pow((u-A.z*(2.-trip))*7.,2.))*step(1.,trip)*step(trip,2.02);c=mix(c,gold*w*1.4,lit*step(u,A.z));c+=k*typ*exp(-pow((fract(u*1.2+time*1.1)-.5)*7.,2.))*(core+halo)*.8;}
  c+=mix(gold,vec3(1.),.5)*hit*(core*1.6+halo*1.3);}
 gl_FragColor=vec4(c*br*al,1.);}`;
const PTV=`attribute vec3 b,n;attribute vec4 k;varying vec3 C;varying float D;uniform float m,px,time,dust,burst,glow,pulse;uniform vec3 s0,eye,tint[8];uniform float use[8];
void main(){float s=k.x,dl=distance(b,s0)/2.9,t=clamp(m*1.62-dl*.62-s*.10+.02,0.,1.);t=t*t*(3.-2.*t);vec3 a=position;float isd=step(k.w,.5);
 vec3 dr=s0+a*(1.+burst*.35)+vec3(sin(time*.10+s*60.),cos(time*.085+s*40.),sin(time*.07+s*90.))*.12;vec3 st=mix(s0+normalize(a+.001)*(.10+.42*s),dr,isd);
 vec3 p=mix(st,b,t);vec3 q=p-s0;p+=vec3(-q.y,q.x,0.)*sin(t*3.1416)*.55*(.4+s);p+=normalize(n)*.012*pulse;vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
 float f=dot(normalize(n),normalize(eye-p));float rim=pow(1.-clamp(f,0.,1.),2.2),ri=k.z;float body=(.05+.95*ri*ri*ri)*smoothstep(-.02,.45,f)+rim*(.35+.75*ri)*smoothstep(-.12,.06,f);
 int g=int(k.y+.5);vec3 tc=vec3(.20,.80,.64);float on=0.;for(int i=0;i<8;i++)if(i==g){on=use[i];tc=mix(tc,tint[i],.28+.62*on);}
 if(g==6)body*=.38;vec3 bc=tc*body*(.62+.95*on)*(1.+.25*sin(time*.9+s*40.))*glow;float fl=sin(clamp(t,0.,1.)*3.1416);
 vec3 dc=mix(vec3(.30,.85,.70),vec3(1.,.72,.3),burst)*(.10+.5*fract(s*37.))*dust*(1.+burst*1.5);
 C=mix(isd>.5?dc:tc*.9*smoothstep(.0,.05,t),bc,smoothstep(.55,1.,t))+tc*fl*.55;D=isd*(1.-t);
 float sz=mix(mix(.010,.034*(.4+fract(s*91.)*1.5),isd),.0125+.013*ri*ri,t)+.012*fl;gl_PointSize=max(1.2,sz*px/-v.z);}`;
const PTF=`precision highp float;varying vec3 C;varying float D;uniform float al;void main(){float d=length(gl_PointCoord-.5)*2.;float w=mix(smoothstep(1.,.25,d),pow(max(0.,1.-d),2.2),D);gl_FragColor=vec4(C*w*al,1.);}`;

/* ---- shapes ---- */
const V=(x,y,z=0)=>new T.Vector3(x,y,z);
const bez=(a,b,c,d,t)=>{const s=1-t;return a.clone().multiplyScalar(s*s*s).addScaledVector(b,3*s*s*t).addScaledVector(c,3*s*t*t).addScaledVector(d,t*t*t)};
/* curves: {f(t) in cell space, h(t) on the brain, w0, w1, id, bud, seg, at} */
function ribbon(curves,seed){const A={p1:[],n1:[],p2:[],n2:[],a:[],b:[]},idx=[];let n=0;
 const put=(q,q2,r,r2,a,b)=>{A.p1.push(q.x,q.y,q.z);A.n1.push(q2.x,q2.y,q2.z);A.p2.push(r.x,r.y,r.z);A.n2.push(r2.x,r2.y,r2.z);A.a.push(...a);A.b.push(...b);n++};
 for(const c of curves){const N=c.seg||20;if(!c.only)for(let i=0;i<=N;i++){const u=i/N,e=.004,q=c.f(u),q2=c.f(u+e),r=c.h(u),r2=c.h(u+e),w=lerp(c.w0,c.w1,1-(1-u)**1.7)*(c.u0?Math.min(1,.15+u*7):1);for(const s of[-1,1])put(q,q2,r,r2,[s,u,c.at||0,w],[c.id,lerp(c.u0||0,c.u1??1,u),0,seed]);if(i<N){const k=n-2;idx.push(k,k+1,k+2,k+1,k+3,k+2)}}
  if(c.bud){const q=c.f(c.bu??1),q2=c.f((c.bu??1)+.004),r=c.h(c.bu??1);const k=n;for(const[x,y]of[[-1,-1],[1,-1],[-1,1],[1,1]])put(q,q2,r,r,[x,y,0,c.bud],[c.bid??c.id,c.u1??1,1,seed]);idx.push(k,k+1,k+2,k+1,k+3,k+2)}}
 const g=new T.BufferGeometry;for(const k in A)g.setAttribute(k,new T.BufferAttribute(new Float32Array(A[k]),A[k].length/n));g.setAttribute('position',g.attributes.p1);g.setIndex(idx);return g}
const R0=.27; /* the body, in cell space; a strand reaches about 1 */
const AT=[.60,.74,.46,.86,.33,.68];
/* one subject: a main strand with six side threads waiting on it */
function strand(slot,seed){const R=rng(seed*97+5),land=V(...LAND[slot]),s0=V(...S0),bow=(R()-.5)*.34,z=(R()-.5)*.5;
 const a=V(R0*.80,0),b=V(.52,bow*.6,z*.3),c=V(.78,-bow,z*.8),d=V(1.10,bow*.5,z);const f=t=>bez(a,b,c,d,t);
 const mid=s0.clone().lerp(land,.5),dd=land.clone().sub(s0);mid.add(V(-dd.y,dd.x,0).multiplyScalar(R()<.5?.26:-.26));mid.z+=.16;const q1=s0.clone().lerp(mid,.7),q2=land.clone().lerp(mid,.6);const h=t=>bez(s0,q1,q2,land,t);
 const L=[{f,h,w0:.052,w1:.007,id:0,seg:46,at:AT[0]}];
 for(let i=0;i<6;i++){const u0=AT[i],o=f(u0),t=f(u0+.02).sub(o).normalize(),s=i%2?1:-1,l=.36+R()*.12-(u0-.5)*.18,nn=V(-t.y*s,t.x*s),e=o.clone().addScaledVector(t,l*.74).addScaledVector(nn,l*.72);e.z+=(R()-.5)*.3;const m1=o.clone().addScaledVector(t,l*.36).addScaledVector(nn,l*.10),m2=o.clone().addScaledVector(t,l*.52).addScaledVector(nn,l*.46);
  const O=h(u0),w=R()*6.28,E=O.clone().add(V(Math.cos(w)*.17,Math.sin(w)*.14,-.02));L.push({f:x=>bez(o,m1,m2,e,x),h:x=>O.clone().lerp(E,x),w0:.019,w1:.004,id:i+1,seg:14,u0,u1:1.05,bud:.092})}
 return ribbon(L,R())}
/* the cell's own short arms, there from the start */
function arms(){const R=rng(41),L=[],s0=V(...S0);for(let i=0;i<9;i++){const w=i/9*6.283+.3+(R()-.5)*.34,l=.30+R()*.24,d=V(Math.cos(w),Math.sin(w)),n=V(-d.y,d.x),b=(R()-.5)*.24,z=(R()-.5)*.4,a=d.clone().multiplyScalar(R0*.82),e=d.clone().multiplyScalar(R0+l).addScaledVector(n,b);e.z=z;const f=t=>bez(a,d.clone().multiplyScalar(R0+l*.35).addScaledVector(n,-b*.4),d.clone().multiplyScalar(R0+l*.7).addScaledVector(n,b*.2),e,t),h=t=>s0.clone().addScaledVector(d,.02+t*l*.42).setZ(s0.z-.02);
  L.push({f,h,w0:.030,w1:.004,id:0,seg:18,u1:.5});if(i%2){const o=f(.62);L.push({f:t=>o.clone().addScaledVector(d,t*l*.42).addScaledVector(n,(b>0?-1:1)*t*l*.34),h,w0:.011,w1:.003,id:0,seg:8,u0:.4,u1:.6})}}return ribbon(L,.3)}
/* the way to the SAC: seven nights on it and a star where it ends. Drawn in cell space, so it leaves from the body */
function road(){const s0=V(...S0),a=V(R0*.9,-.02),b=V(.62,-.34),c=V(1.02,.36),d=V(1.72,.30),f=t=>bez(a,b,c,d,t),h=t=>s0.clone().add(f(t).multiplyScalar(.2)),L=[{f,h,w0:.007,w1:.006,id:0,seg:70}];for(let i=0;i<7;i++)L.push({f,h,only:1,bud:.105,bu:.20+i*.105,id:0,bid:i+1});L.push({f,h,only:1,bud:.34,bu:1,id:0,bid:8});return ribbon(L,.62)}

const SKY={school:[1,.62,.28],dinner:[.62,.36,1],bed:[.20,.42,1]};
const skyOf=id=>{id=String(id||'').toLowerCase();return/school|after-?school|arvo/.test(id)?SKY.school:/dinner|even/.test(id)?SKY.dinner:/bed|night|late/.test(id)?SKY.bed:null};
const BEATS=['open','subjects','units','topics','block','learn','write','light','sac','finish','nights','when','length','plan','save','reveal','week','home'];

export function createScene(host,{reduced=false}={}){
 const cv=document.createElement('canvas');cv.className='sc-cv';cv.setAttribute('aria-hidden','true');host.append(cv);
 let gl=null;try{gl=new T.WebGLRenderer({canvas:cv,antialias:false,alpha:false,powerPreference:'high-performance'})}catch{}
 if(!gl){cv.remove();return flat(host)}
 gl.outputColorSpace=T.LinearSRGBColorSpace;gl.autoClear=false;
 let W=1,H=1,dpr=Math.min(devicePixelRatio||1,2),raf=0,t0=performance.now(),last=0,clock=0,held=false,dead=false,slow=0,frames=0;
 const world=new T.Scene,bg=new T.Scene,cam=new T.PerspectiveCamera(26,1,.05,40),TAN=Math.tan(13*Math.PI/180),s0=V(...S0),time={value:0},px={value:1},al={value:1},M={value:0};
 const add=(o)=>({transparent:true,depthTest:false,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,side:T.DoubleSide,...o});
 const sky=new T.Vector3(.06,.30,.24),skyTo=sky.clone(),foc=new T.Vector2;
 const plate=new T.PlaneGeometry(2,2),bgm=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{foc:{value:foc},asp:{value:1},time,dawn:{value:0},sky:{value:sky}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:BGF});
 bg.add(Object.assign(new T.Mesh(plate,bgm),{frustumCulled:false}));
 /* the cell */
 const cu={time,al,m:M,birth:{value:0},spark:{value:0},lit:{value:0},nuc:{value:0},ring:{value:0},ringA:{value:0},span:{value:0},spanA:{value:0},kick:{value:0},close:{value:0},skin:{value:new T.Vector3(.12,.92,.70)},s0:{value:s0},size:{value:1}};
 const cell=new T.Mesh(plate,new T.ShaderMaterial(add({uniforms:cu,vertexShader:'varying vec2 v;uniform vec3 s0;uniform float size;void main(){v=position.xy*8.;vec4 q=viewMatrix*vec4(s0,1.);q.xy+=position.xy*8.*size;gl_Position=projectionMatrix*q;}',fragmentShader:CELLF})));cell.frustumCulled=false;cell.renderOrder=3;
 const rib=(g,o={})=>{const u={time,px,m:M,al,s0:{value:s0},sx:SX,len:{value:1},g:{value:0},tw:{value:0},ang:{value:0},shake,br:{value:1},dn:{value:0},trip:{value:0},lit:{value:0},typ:{value:0},path:{value:0},nw:{value:0},on:{value:new Array(8).fill(0)},col:{value:new T.Vector3(.12,.80,.62)}};for(const k in o)u[k].value=o[k];const q=new T.Mesh(g,new T.ShaderMaterial(add({uniforms:u,vertexShader:RIBV,fragmentShader:RIBF})));q.frustumCulled=false;world.add(q);return{q,u}};
 const SX={value:1},shake={value:0};
 const arm=rib(arms()),way=rib(road(),{path:1,col:new T.Vector3(.40,.86,.74)});world.add(cell);way.q.visible=false;
 const strands=new Map; /* name -> {u,q,on,slot} */
 /* points: a little dust now, the brain later */
 const tint=HUES.map(c=>new T.Vector3(...c)),use=new Array(8).fill(0),part=HUES.map(c=>new T.Vector3(...c));const pu={time,px,al,m:M,dust:{value:0},burst:{value:0},glow:{value:1},pulse:{value:0},s0:{value:s0},eye:{value:V(0,0,8)},tint:{value:part},use:{value:use}};let pts=null;
 const DUST=240;const makePts=B=>{const n=B?B.length/12:DUST,R=rng(5),p=new Float32Array(n*3),b=new Float32Array(n*3),nn=new Float32Array(n*3),k=new Float32Array(n*4),D=B&&new DataView(B.buffer,B.byteOffset,B.length);
  for(let i=0;i<n;i++){const w=R()*6.283,z=R()*2-1,r=.4+R()*2.1,s=Math.sqrt(1-z*z);p[i*3]=Math.cos(w)*s*r*1.5;p[i*3+1]=Math.sin(w)*s*r;p[i*3+2]=z*r*.9;for(let a=0;a<3;a++){b[i*3+a]=D?D.getInt16(i*12+a*2,true)/16000:p[i*3+a];nn[i*3+a]=D?D.getInt8(i*12+6+a)/127:0}k[i*4]=(i*.61803)%1;k[i*4+1]=D?Math.min(7,B[i*12+9]):7;k[i*4+2]=D?B[i*12+10]/255:0;k[i*4+3]=i<DUST?0:1}
  const g=new T.BufferGeometry;[['position',p,3],['b',b,3],['n',nn,3],['k',k,4]].forEach(([q,v,s])=>g.setAttribute(q,new T.BufferAttribute(v,s)));if(pts){world.remove(pts);pts.geometry.dispose()}pts=new T.Points(g,pts?pts.material:new T.ShaderMaterial(add({uniforms:pu,vertexShader:PTV,fragmentShader:PTF})));pts.frustumCulled=false;pts.renderOrder=-1;pts.geometry.setDrawRange(0,DUST);world.add(pts)};
 makePts(null);
 const ready=import('./points.js').then(m=>{if(dead)return;const u=Uint8Array.from(atob(m.default),c=>c.charCodeAt(0));makePts(u);if(reduced||held)draw()}).catch(()=>{});

 /* ---- values that move ---- */
 const val={},tw=new Map;const get=k=>val[k]??0;
 const go=(k,to,d=.7,o={})=>{if(reduced)d=0;if(!d){tw.delete(k);val[k]=to;return}const c=tw.get(k);if(c&&c.to===to)return;if(!c&&get(k)===to)return;tw.set(k,{a:get(k),to,s:clock+(o.wait||0),d,e:o.e||io})};
 Object.assign(val,{h:3.1,fx:.34,fy:0,z:0,yaw:0,pit:0,birth:0,spark:0,arm:0,dust:0,dawn:0,m:0,al:1,glow:1,way:0,len:1,ringA:0});
 const phone=()=>W/H<.95,HEAD=58;let topAt=0;const top=()=>topAt=parseFloat(host.style.getPropertyValue('--t'))||0;
 /* view: how much of the picture is seen, and where its middle sits */
 const VIEW={open:[3.0,.40,.0,4.9,0,.40],cell:[2.65,.40,-.02,5.0,0,.40],near:[2.6,.40,-.10,4.6,0,.34],path:[3.4,.16,-.12,5.6,-.44,.54],brain:[4.35,0,0,0,0,0],side:[5.0,.42,.03,0,0,.50]};
 const look=(v,d=.9,o)=>{const q=VIEW[v],p=phone(),a=W/H;let h=p?q[3]:q[0];if(v=='brain')h=p?Math.max(3.72/a,3.6):Math.max(3.85,5.4/a);if(v=='side')h=p?Math.max(8.6,4.5/a):Math.max(5.1,7.6/a);if(!p&&v!='brain'&&v!='side')h*=Math.max(1,1.45/a);if(p&&v!='brain'&&v!='side')h=Math.max(h,(v=='path'?3.0:2.35)/a);let fy=p?q[5]:q[2];
  /* on a phone the picture fits the space above the words */
  if(p&&v!='brain'){const t=top();if(t){const f=Math.max(90,t-HEAD);fy=Math.max(fy,1-(HEAD+t)/H);h=v=='side'?Math.max(4.15/a,2.95*H/f):Math.max(h,(v=='path'?1.5:1.95)*H/f);if(v=='side')fy=1-(HEAD+t)/H}}
  go('h',h,d,o);go('fx',p?q[4]:q[1],d,o);go('fy',fy,d,o);cur.v=v};
 const cur={v:'open',names:[],first:null,beat:null,mode:null};let opened=false,wait=null;
 const spread=()=>{const L=[...strands.values()].filter(s=>s.on),n=L.length;if(!n)return;const f=L.findIndex(s=>s.name===cur.first),p=phone();
  /* the chosen subject reaches up and across; the rest share what's left */
  L.forEach((s,i)=>{const k=(i-Math.max(0,f)+n)%n;let a=(p?1.0:.92)+k/n*6.2832;if(n==2&&k)a=3.9;const cr=get('a'+s.id);while(a-cr>Math.PI)a-=6.2832;while(cr-a>Math.PI)a+=6.2832;if(get('g'+s.id)<.02)val['a'+s.id]=a;go('a'+s.id,a,.8,{e:io})})};
 let ids=0;
 const full=s=>{const c=tint[s.slot],l=.3*c.x+.59*c.y+.11*c.z;return clamp(.62/l,1,1.75)};
 const shine=all=>strands.forEach(s=>go('b'+s.id,(all||!cur.first||s.name===cur.first?1:.5)*full(s),.6));
 const setSubjects=(names=[],first,slots)=>{const pick=new Map;if(slots)names.forEach((n,i)=>{const k=slots[i];if(k>=0&&k<8)pick.set(typeof n=='string'?n:n.name,k|0)});names=names.map(n=>typeof n=='string'?n:n.name).slice(0,MAX);cur.names=names;if(first!==undefined)cur.first=first&&(first.name||first);if(cur.first&&!names.includes(cur.first))cur.first=null;const taken=new Set;
  strands.forEach(s=>{if(!names.includes(s.name)&&s.on){s.on=false;go('g'+s.id,0,.45);go('t'+s.id,0,.25)}else if(s.on)taken.add(s.slot)});let i=0;
  for(const n of names){let s=strands.get(n);const want=pick.get(n);if(s&&want!=null&&s.slot!==want){taken.delete(s.slot);s.slot=want;s.u.col.value.copy(tint[want])}if(!s){let k=want??slotOf(n);if(want==null&&taken.has(k))k=[5,6,7,0,1,2,3,4].find(x=>!taken.has(x))??k;const id=ids++,r=rib(strand(k,id+k*7+1),{col:tint[k].clone()});r.q.renderOrder=1;s={...r,name:n,id,slot:k,land:k,seed:id+k*7+1,on:false};strands.set(n,s);val['g'+id]=0}taken.add(s.slot);if(!s.on){s.on=true;go('g'+s.id,1,1.0,{wait:.08*i++,e:out});kick(.8)}}
  shine(true);seat();spread()};
 /* each subject lands on, and colours, the same part of the brain the app gives it */
 const seat=()=>{use.fill(0);const on=[...strands.values()].filter(s=>s.on);if(!on.length)return;const R=regionsFor(cur.names),more=R.findIndex(n=>/ and \d+ more$/.test(n||''));
  part.forEach((c,g)=>c.set(...HUES[g]));on.forEach(s=>{let g=R.findIndex(n=>n&&(n===s.name||n.startsWith(s.name+' and ')));const own=g>-1;if(!own)g=more>-1?more:s.slot;if(own){use[g]=1;part[g].copy(tint[s.slot])}
   if(s.land!==g){s.land=g;const o=s.q.geometry;s.q.geometry=strand(g,s.seed);o.dispose()}})};
 const main=()=>strands.get(cur.first)||[...strands.values()].find(s=>s.on);
 const twigs=(n,done=0,d=.9)=>{const m=main();strands.forEach(s=>{const me=s===m;go('t'+s.id,me?Math.min(6,n):0,me?d:.3,{e:out});s.u.dn.value=me?done:0})};
 const kick=(a=1)=>{if(reduced)return;tw.delete('kick');val.kick=a;go('kick',0,.9,{e:out})};
 const tone=c=>{skyTo.set(...(c||[.06,.30,.24]));if(reduced)sky.copy(skyTo)};
 const showWay=(g,star,ring)=>{go('way',g,1.0,{e:io});go('star',star,.5,{wait:g?.55:0});go('nw',ring,.5)};
 const clearLit=()=>{go('lit',0,.3);go('trip',0,0)};
 const start=(d=0)=>{opened=true;go('dawn',1,d);go('birth',1,d);go('spark',.35,d);go('arm',1,d);go('dust',1,d)};
 const back_=()=>{if(get('m')>0||tw.has('m')){go('m',0,.9);seat()}go('al',1,.4);go('glow',1,.4)};
 const later=s=>new Promise(r=>{if(reduced||s<=0)return r();wait={at:clock+s,r}});
 let topicData={names:[],done:0},nightsOn=[];
 /* what is on the picture by the time each beat has played, so any beat can be reached from any other */
 const stage=b=>{const i=BEATS.indexOf(b),has=x=>i>=BEATS.indexOf(x);if(!opened&&b!='open')start(.7);if(i<BEATS.indexOf('reveal'))back_();if(b!='home')go('veil',0,.3);
  if(b!='open'&&!has('light'))clearLit();if(!has('sac')||has('save'))showWay(0,0,0);if(!has('nights'))for(let k=0;k<7;k++)go('n'+k,0,.3);if(!has('when'))tone();if(b!='length'&&b!='plan')go('spanA',0,.4);if(b!='save')go('close',0,.4);if(b=='open'||b=='subjects')twigs(0);if(has('units'))shine(false);if(b!='block'){tw.delete('shake');val.shake=0}go('len',1,.6);go('typ',0,.3)};
 const play={
  open(){setSubjects([],null);cur.v='open';look('open',0);if(opened){look('open',.8);return.6}opened=true;val.h*=.46;const fx=val.fx,fy=val.fy,H=val.h/.46;if(!reduced){val.fx=val.fy=0}go('fx',fx,2.3,{wait:.7});go('fy',fy,2.3,{wait:.7});go('h',H,3.2,{e:t=>1-(1-t)**3});go('spark',1,.9,{e:out});go('dawn',1,2.6,{wait:.5});go('birth',1,1.7,{wait:1.0,e:back});go('spark2',0,0);go('arm',1,1.8,{wait:1.7,e:out});go('dust',1,1.6,{wait:.9});setTimeout(()=>dead||(go('spark',.35,1.2)),reduced?0:1700);return 3.2},
  subjects(d){setSubjects(Array.isArray(d)?d:d.names||cur.names,d.first??null,d.slots);look('cell',.8);return.8},
  units(){look('near',.8);twigs(2,0);kick(.6);return.7},
  topics(d){topicData={names:d.names||[],done:d.done|0};look('near',.8);twigs(Math.max(2,Math.min(6,topicData.names.length||4)),topicData.done);kick(.5);return.8},
  block(){val.shake=reduced?0:.55;go('shake',0,1.3,{e:out});look('cell',.8);return.8},
  learn(){look('near',.9);kick(.4);return.6},
  write(){look('near',.8);return.4},
  light(){if(!main())setSubjects(cur.names.length?cur.names:['Biology'],cur.first);const m=main();if(get('t'+m.id)<1&&!(tw.get('t'+m.id)?.to>=1))twigs(3,1,.3);look('near',.6);if(reduced){val.lit=.5;return 0}val.trip=0;val.lit=0;val.ring=0;go('trip',2.05,.95,{wait:.12,e:t=>t*t*(3-2*t)});go('lit',1,.5,{wait:.55});setTimeout(()=>{if(!dead&&cur.beat=='light')go('lit',.5,1.6)},2100);go('ring',7,1.7,{wait:.98,e:out});val.ringA=0;go('ringA',0,.01);setTimeout(()=>{if(dead)return;val.ringA=1;tw.delete('ringA');go('ringA',0,1.6,{e:line});kick(1.6);val.burst=1;go('burst',0,2.2,{e:out})},990);return 1.7},
  sac(d){look('path',.95);showWay(1,d&&d.days!=null?1:.35,0);return.95},
  finish(){look('path',.7);showWay(1,1,1);return.6},
  nights(d){nightsOn=d.on||d||[];look('path',.7);showWay(1,1,get('nw')||1);for(let k=0;k<7;k++)go('n'+k,nightsOn.includes(k)?1:0,.35,{e:out});return.4},
  when(d){look('path',.7);showWay(1,1,1);tone(skyOf(d&&d.id));return.7},
  length(d){look('path',.7);showWay(1,1,1);go('spanA',1,.4);go('span',clamp((d&&d.mins||25)/60),.7,{e:out});return.7},
  plan(){look('path',.8);showWay(1,1,1);kick(1);return.8},
  save(){look('cell',.9);go('len',.80,.9);go('close',1,1.1);tone();return.9},
  reveal(d){go('spanA',0,.3);go('close',0,.3);look(d&&d.under?'brain':'side',2.7,{e:t=>t<.5?2*t*t:1-(-2*t+2)**2/2});go('m',1,3.0,{e:line});go('lit',Math.max(get('lit'),0),0);go('dust',.6,1);kick(1.4);val.yaw=reduced?0:-.35;go('yaw',0,4.2,{e:out});val.pulse=0;if(!reduced)setTimeout(()=>{if(dead||cur.beat!='reveal')return;val.pulse=1;go('pulse',0,1.2,{e:out})},2900);if(d&&d.under){go('veil',1,1.1,{wait:3.0});return 4.1}return 4.0},
  week(){look('side',1.1);go('m',1,.6);return 1.0},
  home(){look('brain',.9);go('m',1,.6);go('veil',1,.9,{wait:reduced?0:.25});return 1.15}};
 play.first=d=>{setSubjects(cur.names,d&&d.name);look('cell',.8);return.6};play.write.quiet=1;
 let turn=0;async function to(beat,d={}){if(dead||!play[beat])return;const me=++turn;finish();d=d??{};if(BEATS.indexOf(beat)>=BEATS.indexOf('reveal'))await Promise.race([ready,new Promise(r=>setTimeout(r,1500))]);if(dead||me!=turn)return;cur.beat=beat;stage(beat=='first'?'subjects':beat);held=false;const s=play[beat](d);if(reduced){tw.clear();draw();return}run();await later(s)}
 const finish=()=>{if(wait){const w=wait;wait=null;w.r()}};
 /* jump to the end of whatever is playing */
 const skip=()=>{tw.forEach((t,k)=>val[k]=t.to);tw.clear();val.burst=0;val.ringA=0;val.pulse=0;finish()};

 /* ---- drawing ---- */
 const ptr={x:0,y:0,sx:0,sy:0},onPtr=e=>{if(e.pointerType=='touch')return;ptr.x=e.clientX/innerWidth*2-1;ptr.y=e.clientY/innerHeight*2-1};addEventListener('pointermove',onPtr,{passive:true});
 const size=()=>{const r=host.getBoundingClientRect();if(!r.width||!r.height)return;W=r.width;H=r.height;gl.setPixelRatio(dpr);gl.setSize(W,H,false);cam.aspect=W/H;look(cur.v,0);spread();if(reduced||held)draw()};
 const mid=V(),at=V(),D=V(-.107,.089,1).normalize();
 function draw(){if(dead)return;const m=val.m,e=clamp(io(clamp(m*1.25)));time.value=clock;M.value=m;al.value=val.al;SX.value=phone()?1.06:1.04;
  bgm.uniforms.dawn.value=get('dawn');bgm.uniforms.asp.value=W/H;foc.set(val.fx,val.fy);
  mid.set(0,phone()?-.10:-.30,0);at.copy(s0).lerp(mid,e);const d=val.h/(2*TAN),yaw=val.yaw+ptr.sx*.07+Math.sin(clock*.11)*.035*(1+m),pit=-ptr.sy*.05+Math.cos(clock*.09)*.02;
  const base=V(0,0,1).lerp(D,e).normalize();base.applyAxisAngle(V(0,1,0),yaw).applyAxisAngle(V(1,0,0),pit);cam.position.copy(at).addScaledVector(base,d);cam.lookAt(at);cam.updateMatrixWorld();cam.updateProjectionMatrix();cam.projectionMatrix.elements[8]=-val.fx;cam.projectionMatrix.elements[9]=-val.fy;cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  px.value=H*dpr/(2*TAN);pu.eye.value.copy(cam.position);pu.dust.value=get('dust');pu.burst.value=get('burst');pu.pulse.value=get('pulse');if(pts)pts.geometry.setDrawRange(0,m>.001?pts.geometry.attributes.position.count:DUST);
  cu.birth.value=Math.max(0,get('birth'));cu.spark.value=get('spark')*(1-e*.4);{const l=get('lit');cu.lit.value=clamp((l-.5)*2);cu.nuc.value=clamp(l*2)}cu.ring.value=get('ring');cu.ringA.value=get('ringA');cu.span.value=get('span');cu.spanA.value=get('spanA');cu.kick.value=get('kick');cu.close.value=get('close');cu.size.value=R0*lerp(1,.26,e);
  arm.u.g.value=get('arm');arm.u.len.value=get('len');arm.u.br.value=lerp(.8,.45,e);arm.u.lit.value=clamp((get('lit')-.5)*2)*.6;shake.value=get('shake');
  const mn=main();strands.forEach(s=>{const u=s.u,g=get('g'+s.id);s.q.visible=g>.003;u.g.value=g;u.tw.value=get('t'+s.id);u.ang.value=get('a'+s.id);u.br.value=lerp(get('b'+s.id),.62,e);u.len.value=get('len');const me=s===mn;u.trip.value=me?get('trip'):0;u.lit.value=me?clamp(get('lit')*2):0;u.typ.value=me?get('typ'):0});
  way.q.visible=get('way')>.003&&m<.5;way.u.g.value=get('way');way.u.tw.value=get('way')*8;way.u.nw.value=get('nw');for(let i=0;i<7;i++)way.u.on.value[i]=get('n'+i);way.u.on.value[7]=get('star');
  const op=1-get('veil');if(cv._o!==op){cv._o=op;cv.style.opacity=op}if(op<=0)return;gl.clear();gl.render(bg,cam);gl.render(world,cam)}
 function tick(now){raf=0;if(dead||held)return;const dt=Math.min(.05,(now-last)/1000||.016);last=now;clock+=dt;
  tw.forEach((t,k)=>{const u=clamp((clock-t.s)/t.d);if(clock>=t.s)val[k]=t.a+(t.to-t.a)*t.e(u);if(u>=1){val[k]=t.to;tw.delete(k)}});const f=1-Math.exp(-dt*3);ptr.sx+=(ptr.x-ptr.sx)*f;ptr.sy+=(ptr.y-ptr.sy)*f;sky.lerp(skyTo,1-Math.exp(-dt*2.4));
  /* a phone that can't keep up gets fewer pixels, never fewer frames */
  if(++frames>20){slow=slow*.94+dt*.06;if(slow>.024&&dpr>1&&frames>50){dpr=Math.max(1,dpr-.35);frames=0;slow=0;gl.setPixelRatio(dpr);gl.setSize(W,H,false)}}
  draw();if(wait&&clock>=wait.at)finish();raf=requestAnimationFrame(tick)}
 const run=()=>{if(!raf&&!dead&&!held&&!reduced){last=performance.now();raf=requestAnimationFrame(tick)}};
 const ro=new ResizeObserver(size);ro.observe(host);size();
 const mo=new MutationObserver(()=>{if(!phone()||cur.v=='brain'||cur.beat=='open'||Math.abs((parseFloat(host.style.getPropertyValue('--t'))||0)-topAt)<6)return;look(cur.v,cur.beat=='reveal'?2.4:.7);if(reduced)draw();else run()});mo.observe(host,{attributes:true,attributeFilter:['style']});
 const vis=()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0}else run()};document.addEventListener('visibilitychange',vis);
 cv.addEventListener('webglcontextlost',e=>e.preventDefault());

 /* where the cell is on the screen right now */
 const where=()=>{const r=host.getBoundingClientRect();return[r.left+W*(.5+val.fx/2),r.top+H*(.5-val.fy/2)]};
 /* a small light leaves a tapped choice and joins the picture */
 function answer(el,color){if(reduced||dead||!el)return Promise.resolve();const r=el.getBoundingClientRect(),[x,y]=where(),a=[r.left+Math.min(r.width-18,r.width*.86),r.top+r.height/2],n=[a[0]+(x-a[0])*.35,Math.min(a[1],y)-60];const all=[];
  for(let i=0;i<4;i++){const s=document.createElement('i');s.className='sc-fly';s.style.setProperty('--c',color||'#9FF5DA');s.style.setProperty('--s',(1-i*.2).toFixed(2));document.body.append(s);const K=[];for(let j=0;j<=12;j++){const t=j/12,q=1-t;K.push({transform:`translate(${q*q*a[0]+2*q*t*n[0]+t*t*x}px,${q*q*a[1]+2*q*t*n[1]+t*t*y}px) scale(${1-t*.45})`,opacity:t>.92?0:t<.06?0:1})}const m=s.animate(K,{duration:560,delay:i*26,easing:'cubic-bezier(.5,.05,.35,1)',fill:'both'});all.push(m.finished.catch(()=>{}).then(()=>s.remove()))}
  return all[0].then(()=>kick(1))}
 let typed=0;
 return{to,answer,skip,colorOf,ready,
  /* n: characters so far. The thread they're working on stirs while they write */
  type(n){if(reduced||dead)return;if(n>typed){tw.delete('typ');val.typ=Math.min(1,get('typ')+.35);go('typ',0,1.4,{e:out});run()}typed=n},
  still(on){held=!!on;if(held){cancelAnimationFrame(raf);raf=0;draw()}else run()},
  stop(){dead=true;finish();cancelAnimationFrame(raf);ro.disconnect();mo.disconnect();removeEventListener('pointermove',onPtr);document.removeEventListener('visibilitychange',vis);world.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});bgm.dispose();gl.dispose();cv.remove()},
  _draw:draw,_val:val,get frames(){return slow}}}

/* no 3D on this device: one quiet drawing that never changes */
function flat(host){const d=document.createElement('div');d.className='sc-flat';d.setAttribute('aria-hidden','true');d.innerHTML='<svg viewBox="-120 -120 240 240"><g fill="none" stroke="#2BD9A6" stroke-linecap="round">'+[...Array(9)].map((_,i)=>{const a=i*.698+.3,x=Math.cos(a),y=Math.sin(a),l=62+i*7%34;return`<path stroke-width="${i%2?2:3}" opacity=".6" d="M${x*24} ${y*24}Q${x*44-y*12} ${y*44+x*12} ${x*l} ${y*l}"/>`}).join('')+'</g><circle r="27" fill="#0B3B2E" stroke="#8FF3D3" stroke-width="2"/><circle cx="3" cy="2" r="9" fill="#2BD9A6" opacity=".55"/></svg>';host.append(d);
 const no=async()=>{};return{to:no,answer:no,skip(){},type(){},still(){},colorOf,ready:Promise.resolve(),stop(){d.remove()}}}
