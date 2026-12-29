import * as T from 'three';
// One real brain shape, one shader, four finishes: 0 natural, 1 pearl, 2 glass, 3 points
const NOISE=`float h1(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55);}`;
const ENV=`vec3 env(vec3 r){vec3 c=mix(vec3(.010,.05,.045),vec3(.05,.20,.17),smoothstep(-.7,.9,r.y));
 float k=smoothstep(.55,.9,dot(r,normalize(vec3(-.55,.75,.55))));c+=k*vec3(.95,1.05,1.0);
 float s=smoothstep(.10,.0,abs(r.x*.8+r.z*.2-.62))*smoothstep(-.3,.6,r.y);c+=s*vec3(.35,.75,.70);
 c+=smoothstep(.75,1.,dot(r,normalize(vec3(.8,.1,-.5))))*vec3(.2,.8,.62);return c;}`;
export async function load(){const B=window.BRAIN,u=Uint8Array.from(atob(B.b),c=>c.charCodeAt(0));
 const buf=await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();const g=new T.BufferGeometry,n=B.nv;
 g.setAttribute('position',new T.BufferAttribute(Float32Array.from(new Int16Array(buf,0,n*4),v=>v/16000),4));
 g.setAttribute('normal',new T.BufferAttribute(new Int8Array(buf,n*8,n*4),4,true));g.setAttribute('inf',new T.BufferAttribute(new Uint8Array(buf,n*12,n*4),4,false));
 g.setIndex(new T.BufferAttribute(new Uint32Array(buf,n*16,B.nf*3),1));soften(g);return g}
// How much each point belongs to each subject, spread across the surface so a border is a smooth curve instead of a row of triangle edges
function soften(g,turns=46){const M=81924,I=g.attributes.inf,F=g.index.array,deg=new Uint32Array(M+1),reach=22;
 for(let i=0;i<F.length;i++)if(F[i-i%3]<M)deg[F[i]+1]+=2;for(let i=0;i<M;i++)deg[i+1]+=deg[i];const at=deg.slice(),nb=new Uint32Array(deg[M]);
 for(let i=0;i<F.length;i+=3){const a=F[i],b=F[i+1],c=F[i+2];if(a>=M)continue;nb[at[a]++]=b;nb[at[a]++]=c;nb[at[b]++]=a;nb[at[b]++]=c;nb[at[c]++]=a;nb[at[c]++]=b}
 let w=new Float32Array(g.attributes.position.count*6);for(let i=0;i<M;i++)w[i*6+Math.min(5,I.getY(i))]=1;
 let on=new Uint8Array(M),list=[];for(let i=0;i<M;i++)for(let k=deg[i];k<deg[i+1];k++)if(I.getY(nb[k])!=I.getY(i)){on[i]=1;list.push(i);break}
 for(let r=0,a=0;r<reach;r++){const e=list.length;for(;a<e;a++)for(let k=deg[list[a]];k<deg[list[a]+1];k++){const j=nb[k];if(!on[j]){on[j]=1;list.push(j)}}}
 const v=w.slice();for(let t=0;t<turns;t++){const s=t%2?v:w,d=t%2?w:v;for(const i of list){const a=deg[i],b=deg[i+1],q=.72/(b-a);for(let c=0;c<6;c++){let m=0;for(let k=a;k<b;k++)m+=s[nb[k]*6+c];d[i*6+c]=s[i*6+c]*.28+m*q}}}
 const o=new T.InterleavedBuffer(turns%2?v:w,6);g.setAttribute('wa',new T.InterleavedBufferAttribute(o,3,0));g.setAttribute('wb',new T.InterleavedBufferAttribute(o,3,3))}
const inf=(n)=>n; 
// English, Methods, Biology, History, Chemistry, and the free part
export const TINT=[[1.,.30,.52],[.26,.50,1.],[.10,.95,.70],[.62,.38,1.],[1.,.46,.20],[.30,.42,.40]];
const AWAY=[[-1,-.1,.3],[-.35,.9,.2],[.55,.8,.2],[1,-.1,.2],[0,-.75,.5],[0,0,0]];
export const U={mode:{value:2},sel:{value:-1},selA:{value:0},time:{value:0},hov:{value:-1},hovA:{value:0},open:{value:0},px:{value:1},show:{value:1},rt:{value:0},rw:{value:9},rc:{value:new T.Vector3},rcol:{value:new T.Vector3(.35,1.,.25)},bw:{value:1},hc:{value:-1},hcA:{value:0},tint:{value:TINT.map(c=>new T.Vector3(...c))},away:{value:AWAY.map(c=>new T.Vector3(...c))}};
const VS=`attribute vec4 inf;attribute vec3 wa,wb;varying vec3 vN,vP,vW,vA,vB;varying float vS,vG,vD;uniform float open,hov,hovA;uniform vec3 away[6];void main(){vec3 p=position.xyz;vA=wa;vB=wb;if(inf.y<4.5){int h=int(hov+.5);float k=h==0?wa.x:h==1?wa.y:h==2?wa.z:h==3?wb.x:wb.y;vec3 aw=h==0?away[0]:h==1?away[1]:h==2?away[2]:h==3?away[3]:away[4];p+=aw*k*k*.03*hovA*step(-.5,hov)*(1.-smoothstep(.2,.6,open));}vS=(inf.x-128.)/85.;vG=inf.y;vD=inf.z/12.;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vP=p;gl_Position=projectionMatrix*viewMatrix*w;}`;
const FS=`precision highp float;varying vec3 vN,vP,vW,vA,vB;varying float vS,vG,vD;uniform float mode,sel,selA,hov,hovA,open,time,show,rt,rw,bw;uniform vec3 rc,rcol,tint[6];${NOISE}${ENV}
void main(){float G=vG,ed=99.;if(vG<5.5){float w[6];w[0]=vA.x;w[1]=vA.y;w[2]=vA.z;w[3]=vB.x;w[4]=vB.y;w[5]=vB.z;vec3 xa=dFdx(vA),ya=dFdy(vA),xb=dFdx(vB),yb=dFdy(vB);vec2 s[6];s[0]=vec2(xa.x,ya.x);s[1]=vec2(xa.y,ya.y);s[2]=vec2(xa.z,ya.z);s[3]=vec2(xb.x,yb.x);s[4]=vec2(xb.y,yb.y);s[5]=vec2(xb.z,yb.z);int m=0;for(int i=1;i<6;i++)if(w[i]>w[m])m=i;G=float(m);for(int i=0;i<6;i++)if(i!=m)ed=min(ed,(w[m]-w[i])/max(length(s[m]-s[i]),1e-4)/bw);}
 vec3 N=normalize(vN),V=normalize(cameraPosition-vW);if(dot(N,V)<0.)N=-N;float nv=clamp(dot(N,V),0.,1.),fr=pow(1.-nv,3.);vec3 R=reflect(-V,N);
 float g=smoothstep(-.9,1.0,vS);/*1 in the grooves*/float seam=G<4.5?smoothstep(16.,1.,ed):0.;float me=1.-step(.5,abs(G-sel)),mh=1.-step(.5,abs(G-hov));
 vec3 L=normalize(vec3(-.5,.85,.75));float di=clamp(dot(N,L)*.55+.45,0.,1.);vec3 c;float a=1.;
 if(mode<.5){vec3 b=mix(vec3(.80,.52,.47),vec3(.42,.16,.15),g);float v=h1(floor(vP*90.));b*=.97+.05*v;c=b*di*di*1.25;c+=pow(clamp(dot(R,L),0.,1.),38.)*.55+fr*vec3(.30,.16,.15);c*=mix(1.,.55,g);}
 else if(mode<1.5){vec3 b=mix(vec3(.93,.93,.90),vec3(.52,.60,.58),g);c=b*(di*di*.95+.12);c*=mix(1.,.62,g);c+=pow(clamp(dot(R,L),0.,1.),22.)*.22+fr*vec3(.25,.42,.38);c=mix(c,vec3(.10,.30,.24),seam*.75);}
 else{vec3 e=env(R);float ridge=1.-g;int gi=int(G+.5);vec3 tc=gi==0?tint[0]:gi==1?tint[1]:gi==2?tint[2]:gi==3?tint[3]:gi==4?tint[4]:tint[5];float sec=G<4.5?1.:0.;c=vec3(.004,.030,.025)+vec3(.012,.085,.068)*di*di*ridge;c+=e*(.045+.85*fr)*mix(.25,1.,ridge);c+=vec3(.12,.66,.52)*fr*.62;c+=vec3(.03,.17,.135)*pow(ridge,2.5)*di*di;
  a=mix(.66,.97,clamp(fr*1.5+g*.38,0.,1.));
  float hm=max(0.,1.-open*2.);float lum=dot(c,vec3(.25,.5,.25));c=mix(c,tc*lum*2.1+tc*(.030+.10*di*di*ridge+.30*fr),sec*(.86*hm+.6*(1.-hm)));c*=1.-.45*seam*hm;c+=vec3(.55,.95,.82)*smoothstep(2.4,.2,ed)*hm*(.36+.4*mh*hovA);c+=tc*.24*(me*selA*.4)*(.4+.6*ridge);
  c*=mix(1.,mix(.55,1.35,mh),hovA*hm);c*=mix(1.,mix(.22,.9,me),selA);
  if(rt>0.){float q=distance(vP,rc);c+=rcol*exp(-pow((q-rt)*rw,2.))*(.12+.75*ridge)*exp(-rt*rw*.085);}
  /*going in: the shell of the chosen part thins so the lights inside read*/a*=mix(1.,mix(.95,.55,me),open);c*=mix(1.,.62,min(1.,open*1.6));
 }
 if(vG>6.5&&mode<2.5)a*=smoothstep(19.5,8.,vD);a*=show;
 gl_FragColor=vec4(pow(clamp(c,0.,4.)/(1.+.18*c),vec3(1./2.2)),a);}`;
const BG=`precision highp float;varying vec2 v;uniform float asp,open;void main(){vec2 p=(v-.5)*vec2(asp,1.);float d=length(p-vec2(-.02,.06));vec3 c=mix(vec3(.055,.205,.150),vec3(.012,.062,.047),smoothstep(.0,1.05,d));c=mix(c,vec3(.008,.045,.037),open*.75);c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)/255.;gl_FragColor=vec4(c,1.);}`;
export function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
// spread-out points on a region, facing the student, tucked under the surface
export function spots(g,grp,n,o={}){const P=g.attributes.position,N=g.attributes.normal,I=g.attributes.inf,c=[];for(let i=0;i<P.count;i++)if(I.getY(i)==grp&&P.getZ(i)>(o.z??.35)&&N.getZ(i)>.35&&I.getX(i)<118&&I.getZ(i)>(o.edge??6)*12)c.push(i);
 const at=i=>new T.Vector3(P.getX(i),P.getY(i),P.getZ(i)),pts=c.map(at),out=[];if(!pts.length)return out;let best=pts.map(()=>1e9),k=pts.reduce((b,p,i)=>p.z>pts[b].z?i:b,0);for(let j=0;j<n;j++){out.push(pts[k].clone());out[j].nrm=new T.Vector3(N.getX(c[k]),N.getY(c[k]),N.getZ(c[k])).normalize();best=best.map((b,i)=>Math.min(b,pts[i].distanceTo(pts[k])));k=best.indexOf(Math.max(...best))}return out}
const DOT=`attribute vec4 col;attribute float size,ph;varying vec4 vC;varying float vR;uniform float px,time,scat;void main(){vC=col;vR=step(9.,ph);vec3 q=position*(1.+scat*(.25+1.1*ph));vec4 m=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*m;float b=1.+.10*sin(time*1.4+ph*6.3);gl_PointSize=size*px*b/pow(-m.z,PW);}`;
const DF=`precision highp float;varying vec4 vC;varying float vR;uniform float al;void main(){float d=length(gl_PointCoord-.5)*2.;if(vR>.5){float w=smoothstep(.055,.02,abs(d-.20))+pow(max(0.,1.-d),3.)*.18;gl_FragColor=vec4(vC.rgb*w*vC.a*al,1.);return;}float core=smoothstep(.20,.10,d),gl=pow(max(0.,1.-d),2.6);gl_FragColor=vec4(mix(vC.rgb,vec3(1.,.98,.9),core*.75*step(.6,vC.a+step(vC.a,.2)*0.))*(core*1.1+gl*.75)*vC.a*al,1.);}`;
const LV=`attribute vec4 col;attribute float t;varying vec4 vC;varying float vT;void main(){vC=col;vT=t;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const LF=`precision highp float;varying vec4 vC;varying float vT;uniform float time,al;void main(){float p=exp(-pow((fract(vT+vC.a*17.-time*.16)-.5)*16.,2.));gl_FragColor=vec4((vC.rgb*(.55+.45*vT)+vC.rgb*p*1.2*step(.2,vC.g))*al,1.);}`;
const RV=`attribute vec4 col;attribute vec2 st;varying vec4 vC;varying vec2 vT;void main(){vC=col;vT=st;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const RF=`precision highp float;varying vec4 vC;varying vec2 vT;uniform float time,al;void main(){float s=abs(vT.x),b=smoothstep(1.,.55,s),e=smoothstep(.25,.7,s)*smoothstep(1.,.72,s);float p=exp(-pow((fract(vT.y*.8+vC.a*17.-time*.22)-.5)*13.,2.));float k=(b*.42+e*.75+p*b*1.3)*al;gl_FragColor=vec4(vC.rgb*k,b*.35*al*min(1.,dot(vC.rgb,vec3(1.))*2.));}`;
const QV=`attribute vec4 info;attribute vec3 col;attribute vec2 loc,dim;varying vec4 vI;varying vec3 vC;varying vec2 vL,vR;void main(){vI=info;vC=col;vL=loc;vR=dim;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
/* kind 0 unit cell, 1 the chamber a SAC sits in, 2 the body of a neuron */
const QF=`precision highp float;varying vec4 vI;varying vec3 vC;varying vec2 vL,vR;uniform float time,al,hc,hcA;
float n2(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(n2(i),n2(i+vec2(1,0)),f.x),mix(n2(i+vec2(0,1)),n2(i+vec2(1,1)),f.x),f.y);}
void main(){float m=min(vR.x,vR.y),sd=vI.y*7.3;vec2 p=vL;float th=atan(p.y/vR.y,p.x/vR.x);vec3 c=vec3(0.);float a=0.;
 if(vI.x<1.5){float big=1.-step(.5,vI.x);float w=(sin(th*2.+sd+time*.35)*.5+sin(th*3.-sd*1.7-time*.27)*.35+sin(th*5.+sd*.6+time*.2)*.16)*m*(big>.5?.075:.035);
  vec2 q=abs(p)/vR;float ex=big>.5?mix(2.5,3.1,smoothstep(1.4,2.4,vR.x/vR.y))+vI.w*1.9:3.4;float d=(pow(pow(q.x,ex)+pow(q.y,ex),1./ex)-1.)*mix(1.,1.15,big)+w/m+.05;float hv=hcA*(1.-step(.5,abs(vI.y-hc)))*big;
  float in_=smoothstep(.012,-.012,d);if(big>.5){float rim=exp(-pow(d/.020,2.)),r2=exp(-pow((d+.075)/.022,2.)),body=exp(d*4.2)*in_;vec2 nn=normalize(p/vR+1e-4);float key=pow(max(0.,dot(nn,normalize(vec2(-.6,.8)))),3.),bk=pow(max(0.,dot(nn,normalize(vec2(.7,-.7)))),5.);
   vec2 gp=p/m*5.+sd+vec2(sin(time*.11+sd),cos(time*.09))*.35,ci=floor(gp),cf=fract(gp)-.5;float rn=n2(ci),vr=.05+.13*n2(ci+7.),vd=length(cf-(vec2(n2(ci+3.),n2(ci+5.))-.5)*.5);float ves=step(.55,rn)*(smoothstep(.035,.0,abs(vd-vr))*.55+smoothstep(vr,0.,vd)*.25);
   c=vC*(rim*(.16+.55*key+.22*bk+.5*hv)+r2*(.05+.16*key)+body*(.34+.20*hv+.34*key+.10*bk)+in_*(.035+.06*hv+.085*ves*smoothstep(0.,-.25,d)))+vec3(.75,1.,.92)*rim*key*.35;c+=vC*exp(-max(d,0.)*7.)*(1.-in_)*(.05+.12*hv);a=in_*.62;}
  else{float rim=exp(-pow(d/.014,2.));c=vC*(rim*.34+exp(d*7.)*in_*.10+in_*.02);a=in_*.10;}}
 else{float R=length(p)/m,wob=.72+.10*sin(th*3.+sd)+.07*sin(th*5.-sd*2.)+.02*sin(time*.9+sd);float d=R/wob,z=sqrt(max(0.,1.-d*d)),in_=smoothstep(1.02,.94,d);vec3 N=vec3(p/m/wob,z);float li=max(0.,dot(N,normalize(vec3(-.5,.65,.6))));
  c=vC*in_*(.10+.42*li*li+.75*pow(1.-z,2.2))+vec3(.9,1.,.96)*in_*pow(li,16.)*.45;float nu=length(p/m-vec2(.07,-.05));c+=vC*(smoothstep(.27,.22,nu)*.30+exp(-nu*nu*26.)*.55)*in_*(.5+.5*vI.w);c+=vC*exp(-pow(max(0.,R-.45)*2.7,2.))*.16*(1.-in_);a=in_*.9;}
 gl_FragColor=vec4(pow(clamp(c,0.,3.),vec3(.80))*vI.z*al,a*vI.z*al);}`;
export function build(canvas,g,o={}){const r=new T.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:!!o.keep});r.outputColorSpace=T.LinearSRGBColorSpace;r.autoClear=false;const s=new T.Scene,cam=new T.PerspectiveCamera(26,1,.02,60),root=new T.Group;s.add(root);
 const bgU={asp:{value:1},open:U.open},bgS=new T.Scene,bgC=new T.OrthographicCamera(-1,1,1,-1,0,1);bgS.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:bgU,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:BG,depthTest:false,depthWrite:false})));
 const pre=new T.Mesh(g,new T.ShaderMaterial({uniforms:U,vertexShader:VS,fragmentShader:'void main(){gl_FragColor=vec4(0.);}',colorWrite:false}));pre.renderOrder=5;
 const skin=new T.Mesh(g,new T.ShaderMaterial({uniforms:U,vertexShader:VS,fragmentShader:FS,transparent:true,depthFunc:T.LessEqualDepth}));skin.renderOrder=6;root.add(pre,skin);
 const cloud=()=>{const N=o.pts||42000,R=rng(7),P=g.attributes.position,I=g.attributes.inf,p=[],c=[],z=[],h=[];for(let i=0;i<N;i++){const kk=R()<.88?R()*81924|0:81924+R()*(P.count-81924)|0,gr=(I.getX(kk)-128)/85,l=Math.max(.05,.55-gr*.5);p.push(P.getX(kk),P.getY(kk),P.getZ(kk));c.push(.22*l,.95*l,.72*l,P.getZ(kk)>0?.62:.22);z.push(.020+.012*R());h.push(R())}const q=dots(p,c,z,h);q.visible=false;return q};
 const add=T.CustomBlending,mat=(v,f,pw=1)=>new T.ShaderMaterial({uniforms:{...U,al:{value:1},scat:{value:0}},vertexShader:v.replace('PW',pw.toFixed(2)),fragmentShader:f,transparent:true,blending:add,blendSrc:T.OneFactor,blendDst:T.OneFactor,depthWrite:false,depthTest:false});
 const dots=(p,c,z,h,pw=1,ord=8)=>{const q=new T.BufferGeometry;q.setAttribute('position',new T.Float32BufferAttribute(p,3));q.setAttribute('col',new T.Float32BufferAttribute(c,4));q.setAttribute('size',new T.Float32BufferAttribute(z,1));q.setAttribute('ph',new T.Float32BufferAttribute(h,1));const m=new T.Points(q,mat(DOT,DF,pw));m.renderOrder=ord;m.frustumCulled=false;return m};
 const lines=(cs,ord=3)=>{const p=[],c=[],t=[];for(const{a,b,m,n,col}of cs){const K=26;let l=null;for(let i=0;i<=K;i++){const u=i/K,v=1-u,q=a.clone().multiplyScalar(v*v*v).addScaledVector(m,3*v*v*u).addScaledVector(n,3*v*u*u).addScaledVector(b,u*u*u);if(l){p.push(l.x,l.y,l.z,q.x,q.y,q.z);c.push(...col,...col);t.push(1-(i-1)/K,1-u)}l=q}}const q=new T.BufferGeometry;q.setAttribute('position',new T.Float32BufferAttribute(p,3));q.setAttribute('col',new T.Float32BufferAttribute(c,4));q.setAttribute('t',new T.Float32BufferAttribute(t,1));const m=new T.LineSegments(q,mat(LV,LF));m.renderOrder=ord;m.frustumCulled=false;return m};
 const over=(v,f)=>{const q=mat(v,f);q.blendDst=T.OneMinusSrcAlphaFactor;q.side=T.DoubleSide;return q};
 const geo=(at,ix)=>{const q=new T.BufferGeometry;for(const k in at)q.setAttribute(k,new T.Float32BufferAttribute(at[k][0],at[k][1]));q.setIndex(ix);return q};
 /* tapering branches lying in the plane whose normal is nz */
 const ribs=(L,nz,ord)=>{const p=[],c=[],t=[],ix=[],K=14,q=new T.Vector3,tg=new T.Vector3,sd=new T.Vector3;for(const{a,b,m,n,col,w0,w1}of L){const o0=p.length/3;for(let i=0;i<=K;i++){const u=i/K,v=1-u;q.copy(a).multiplyScalar(v*v*v).addScaledVector(m,3*v*v*u).addScaledVector(n,3*v*u*u).addScaledVector(b,u*u*u);tg.copy(m).sub(a).multiplyScalar(v*v).addScaledVector(n,2*v*u).addScaledVector(m,-2*v*u).addScaledVector(b,u*u).addScaledVector(n,-u*u);sd.crossVectors(nz,tg).normalize();const w=w0+(w1-w0)*Math.pow(u,.55);for(const e of[-1,1]){p.push(q.x+sd.x*w*e,q.y+sd.y*w*e,q.z+sd.z*w*e);c.push(...col);t.push(e,u)}if(i){const k=o0+i*2;ix.push(k-2,k-1,k,k-1,k+1,k)}}}const x=new T.Mesh(geo({position:[p,3],col:[c,4],st:[t,2]},ix),over(RV,RF));x.renderOrder=ord;x.frustumCulled=false;return x};
 const quads=(Q,X,Y,ord)=>{const p=[],l=[],d=[],f=[],c=[],ix=[];for(const{at,rx,ry,kind,seed,a,g=0,col}of Q){if(a<.004)continue;const k=p.length/3,mx=kind==2?rx*2.2:rx*1.12+Math.min(rx,ry)*.3,my=kind==2?ry*2.2:ry*1.12+Math.min(rx,ry)*.3;for(const[x,y]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const w=at.clone().addScaledVector(X,x*mx).addScaledVector(Y,y*my);p.push(w.x,w.y,w.z);l.push(x*mx,y*my);d.push(rx,ry);f.push(kind,seed,a,g);c.push(...col)}ix.push(k,k+1,k+2,k,k+2,k+3)}const x=new T.Mesh(geo({position:[p,3],loc:[l,2],dim:[d,2],info:[f,4],col:[c,3]},ix),over(QV,QF));x.renderOrder=ord;x.frustumCulled=false;return x};
 const pc=cloud();root.add(pc);pc.material.uniforms.al.value=1;
 return{r,s,cam,root,skin,pre,dots,lines,ribs,quads,cloud:pc,size(w,h,d){const cam=this.cam;cam.aspect=w/h;cam.updateProjectionMatrix();r.setPixelRatio(d);r.setSize(w,h,false);bgU.asp.value=w/h;U.px.value=h*d/(2*Math.tan(cam.fov*Math.PI/360));U.bw.value=d*(w<700?.8:1)},draw(){const cam=this.cam;const m=U.mode.value;pre.visible=skin.visible=m<2.5&&U.show.value>.01;pc.visible=m>2.5||pc.material.uniforms.al.value<.999&&pc.material.uniforms.al.value>.01;r.clear();r.render(bgS,bgC);r.render(s,cam)}}}
// fibres: from just under the surface, down into the middle
export function fibre(a,nrm,col,R,k=.5){const e=new T.Vector3(.12+(R()-.5)*.34,-.46+(R()-.5)*.26,(a.z>0?1:-1)*.12),st=a.clone().addScaledVector(nrm,-.05);return{a:st,b:e,m:st.clone().addScaledVector(nrm,-k),n:e.clone().add(new T.Vector3((a.x-.1)*.35,.42,a.z*.25)),col}}
export{T};
