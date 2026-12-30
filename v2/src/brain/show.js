/* The big card moments, played inside a session. They began on the showpieces page; this is the version to change.
   Cards must never pass through each other: checks/hit.mjs finds any that do, at any moment of any scene.
   Each scene is a function of time. A tap skips any of them, and none play with reduced motion or without 3D graphics. */

import { back } from './cardback.js';
/* ---------- small maths ---------- */
const {sin,cos,PI,min,max,abs,sqrt,atan2,floor,exp}=Math;
const cl=(x,a=0,b=1)=>min(b,max(a,x)),seg=(t,a,b)=>cl((t-a)/(b-a)),mix=(a,b,k)=>a+(b-a)*k;
const eo=x=>1-(1-x)**3,eo5=x=>1-(1-x)**5,ei=x=>x*x*x,io=x=>x<.5?4*x*x*x:1-(-2*x+2)**3/2,sm=x=>x*x*(3-2*x);
const bump=(t,a,w)=>{const x=(t-a)/w;return x<0||x>1?0:sin(x*PI)*(1-x)};
const V=(a,b,f)=>[f(a[0],b[0]),f(a[1],b[1]),f(a[2],b[2])],add=(a,b)=>V(a,b,(x,y)=>x+y),sub=(a,b)=>V(a,b,(x,y)=>x-y),mul=(a,s)=>a.map(x=>x*s),lerp=(a,b,k)=>V(a,b,(x,y)=>mix(x,y,k));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>mul(a,1/(Math.hypot(...a)||1));
const rot=(v,u,a)=>{const c=cos(a),s=sin(a),d=dot(u,v)*(1-c),k=cross(u,v);return[0,1,2].map(i=>v[i]*c+k[i]*s+u[i]*d)};
const rb=(B,u,a)=>B.map(v=>rot(v,u,a));
const EX=[1,0,0],EY=[0,1,0],EZ=[0,0,1];
const UP=[[1,0,0],[0,0,-1],[0,1,0]];          // card lying face up: right, top edge, normal
const DOWN=rb(UP,EZ,PI);
const mm=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o};
const look=(e,t,u)=>{const z=norm(sub(e,t)),x=norm(cross(u,z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])};

/* ---------- set-up ---------- */
const RM=matchMedia('(prefers-reduced-motion:reduce)');let cv,gl,box,cap;
/* what the scenes print: filled in from the session before each play */
const D={cards:1,pens:2,bow:0};
const S={name:'',t:0,end:1,rate:1,W:1,H:1,portrait:false,px:0,py:0,tx:0,ty:0,peek:-1};
const HR=1.4,CR=.062;                        // card height and corner, in card widths

const vs=`#version 300 es
layout(location=0) in vec2 a;
uniform mat4 VP,LP;uniform vec3 P,X,Y,N;uniform vec4 B;uniform float sc;
out vec3 w,n,tx;out vec2 uv;out vec4 lp;
void main(){vec2 d=B.yz;float k=B.x,s0=B.w,s=dot(a,d)-s0,sp=s,z=0.;vec2 t=vec2(1.,0.);
 if(abs(k)>1e-4){sp=sin(k*s)/k;z=(1.-cos(k*s))/k;t=vec2(cos(k*s),sin(k*s));}
 vec2 q=a-d*dot(a,d)+d*(s0+sp);
 w=P+sc*(X*q.x+Y*q.y+N*z);n=normalize(-t.y*(X*d.x+Y*d.y)+t.x*N);tx=X;
 uv=vec2(a.x+.5,.5-a.y/1.4);lp=LP*vec4(w+n*0.,1.);gl_Position=VP*vec4(w,1.);}`;
const common=`#version 300 es
precision highp float;precision highp sampler2DArray;precision highp sampler2DShadow;
uniform sampler2DShadow sh;uniform vec3 eye,light,spotAt;uniform vec4 spot;uniform float soft,texel,envT,dim;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float shade(vec4 lp,float bias){vec3 c=lp.xyz*.5+.5;if(any(lessThan(c.xy,vec2(0.)))||any(greaterThan(c.xy,vec2(1.))))return 1.;
 float r=h(gl_FragCoord.xy)*6.2831,s=0.;for(int i=0;i<16;i++){float a=float(i)*2.39996+r,q=sqrt((float(i)+.5)/16.)*soft;s+=texture(sh,vec3(c.xy+vec2(cos(a),sin(a))*q,c.z-bias-q*.09));}return s/16.;}
float cone(vec3 w){vec3 l=normalize(light-spotAt),d=normalize(light-w);return smoothstep(spot.x,spot.y,dot(l,d));}
vec3 fin(vec3 c){c=c/(1.+max(vec3(0.),c-.75)*.6);c=pow(max(c,0.),vec3(1./2.2));return c+(h(gl_FragCoord.xy+.5)-.5)/255.;}
`;
const fsCard=common+`
in vec3 w,n,tx;in vec2 uv;in vec4 lp;out vec4 o;
uniform sampler2DArray small,big;uniform vec4 face;uniform float inkAt,foilAmt;
vec3 env(vec3 r){float a=r.x*5.5+r.z*3.2-r.y*1.2+envT;float b=pow(.5+.5*sin(a),7.),c=pow(.5+.5*sin(a*2.3+1.7),16.);
 float top=smoothstep(.5,1.,r.y);return vec3(.16)+b*vec3(1.55,1.5,1.35)+c*vec3(1.2,1.25,1.3)+top*.22;}
void main(){bool f=gl_FrontFacing;vec3 N=normalize(f?n:-n),E=normalize(eye-w),L=normalize(light-w);
 vec2 u=f?uv:vec2(1.-uv.x,uv.y);vec4 t=f?(face.y>.5?texture(big,vec3(u,face.x)):texture(small,vec3(u,face.x))):texture(big,vec3(u,0.));
 float foil=t.a*foilAmt;vec3 c=t.rgb;vec3 metal=vec3(1.,.62,.23);
 if(f&&inkAt>=0.){vec4 k=texture(big,vec3(u,2.));float on=k.g*step(k.r+.004,inkAt);c=mix(c,vec3(.06,.36,.045),on);foil=max(foil,on*.4);metal=mix(metal,vec3(.2,.9,.14),step(.01,on));}
 float gr=vn(u*vec2(900.,1260.));N=normalize(N+(gr-.5)*foil*.13*tx+(vn(u.yx*700.)-.5)*foil*.1);
 float s=shade(lp,.0011+.0016*(1.-max(dot(N,L),0.)));float nl=max(dot(N,L),0.),co=cone(w);
 vec3 amb=mix(vec3(.17,.215,.2),vec3(.3,.31,.3),N.y*.5+.5)*mix(1.,.55,dim);
 vec3 key=vec3(1.12,1.05,.94)*co*s*nl;
 vec3 col=c*(amb+key*.92);
 vec3 H=normalize(L+E);float sp=pow(max(dot(N,H),0.),90.);col+=sp*.05*s*co;
 vec3 R=reflect(-E,N);float fr=pow(1.-max(dot(N,E),0.),4.);
 vec3 ir=.5+.5*cos(6.2831*(dot(N,E)*1.7+u.y*.55+envT*.12)+vec3(0.,2.1,4.2));
 vec3 mt=metal*env(R)*mix(vec3(1.),.72+.56*ir,.45)*(.38+.72*s*co);mt+=metal*pow(max(dot(N,H),0.),24.)*1.7*s*co;
 col=mix(col,mt,foil);col+=fr*.1*env(R)*(1.-foil);
 vec2 e=min(uv,1.-uv)*vec2(1.,1.4);float ed=min(e.x,e.y);col*=mix(.86,1.,smoothstep(0.,.006,ed));
 o=vec4(fin(col),1.);}`;
const vsT=`#version 300 es
layout(location=0) in vec2 a;uniform mat4 VP,LP;out vec3 w;out vec4 lp;void main(){w=vec3(a.x*40.,0.,a.y*40.);lp=LP*vec4(w,1.);gl_Position=VP*vec4(w,1.);}`;
const fsT=common+`
in vec3 w;in vec4 lp;out vec4 o;uniform vec3 felt;uniform vec4 glow,ring;
void main(){vec2 p=w.xz;float fw=length(fwidth(p));float f=smoothstep(.05,.004,fw);
 float a=vn(p*95.),b=vn(vec2(p.x*34.+p.y*120.,p.y*30.-p.x*90.)),c=vn(p*2.1);
 float fib=1.+f*((a-.5)*.05+(b-.5)*.04)+(c-.5)*.07;
 vec3 N=normalize(vec3((a-.5)*.08*f,1.,(b-.5)*.08*f)),L=normalize(light-w);
 float s=shade(lp,.0006),co=cone(w);
 vec3 col=felt*fib*(vec3(.27,.31,.3)*mix(1.,.42,dim)+vec3(1.02,1.14,1.1)*co*s*max(dot(N,L),0.)*1.05);
 float d=length((p-glow.xy)*vec2(1.,1.15));vec2 cp=p*2.3+vec2(vn(p*1.7+envT*.3),vn(p.yx*1.7-envT*.25))*1.8;float st=.45+1.1*pow(1.-abs(vn(cp)*2.-1.),3.);
 col+=vec3(.42,1.,.74)*glow.z*exp(-d*d*.8)*st*(.4+.6*fib)*.36;
 float rd=length((p-ring.xy)*vec2(1.,.72));col*=1.+ring.w*.5*exp(-pow((rd-ring.z)*7.,2.));
 col=mix(col,felt*.12,smoothstep(7.,17.,length(p)));o=vec4(fin(col),1.);}`;
const vsS=`#version 300 es
layout(location=0) in vec2 a;uniform mat4 LP;uniform vec3 P,X,Y,N;uniform vec4 B;uniform float sc;
void main(){vec2 d=B.yz;float k=B.x,s0=B.w,s=dot(a,d)-s0,sp=s,z=0.;if(abs(k)>1e-4){sp=sin(k*s)/k;z=(1.-cos(k*s))/k;}
 vec2 q=a-d*dot(a,d)+d*(s0+sp);gl_Position=LP*vec4(P+sc*(X*q.x+Y*q.y+N*z),1.);}`;
const vsM=`#version 300 es
layout(location=0) in vec4 a;uniform mat4 VP;uniform float T,px;uniform vec3 at;out float v;
void main(){vec3 p=at+vec3(a.x*3.2+sin(T*.25+a.w*40.)*.25,mod(a.y*3.+T*(.05+a.w*.07),3.)-.6,a.z*2.4);gl_Position=VP*vec4(p,1.);gl_PointSize=px*(.5+a.w)*.028/gl_Position.w;v=.35+.65*sin(T*(.6+a.w)+a.w*50.);}`;
const fsM=`#version 300 es
precision highp float;in float v;out vec4 o;uniform float amt;void main(){float d=length(gl_PointCoord-.5)*2.;o=vec4(vec3(1.,.82,.52)*amt*max(v,0.)*pow(max(1.-d,0.),2.),1.);}`;
function prog(v,f){const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));gl.attachShader(p,x)}
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));const u={p};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const k=gl.getActiveUniform(p,i).name;u[k]=gl.getUniformLocation(p,k)}return u}
let pC,pT,pS,pM,mesh,quad,motes,SM,sfb,texS,texB;
const SZ=2048;
function cardMesh(){const ys=[],c=6,m=26,H=HR/2;for(let i=0;i<=c;i++)ys.push(-H+CR*(1-cos(i/c*PI/2)));for(let i=1;i<m;i++)ys.push(mix(-H+CR,H-CR,i/m));for(let i=c;i>=0;i--)ys.push(H-CR*(1-cos(i/c*PI/2)));
 const nx=20,v=[],ix=[];for(const y of ys){const q=max(0,abs(y)-(H-CR)),hw=.5-CR+sqrt(max(0,CR*CR-q*q));for(let i=0;i<=nx;i++)v.push(mix(-hw,hw,i/nx),y)}
 for(let j=0;j<ys.length-1;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+nx+1;ix.push(a,a+1,b+1,a,b+1,b)}
 return{v:new Float32Array(v),i:new Uint16Array(ix)}}
function vao(data,size,idx){const a=gl.createVertexArray();gl.bindVertexArray(a);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,size,gl.FLOAT,false,0,0);if(idx){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW)}gl.bindVertexArray(null);return{a,n:idx?idx.length:data.length/size}}

/* ---------- printing the cards ---------- */
const SUIT={s:'M32 6C32 6 5 26 5 37C5 45 11 50.5 18 50.5C23.5 50.5 28 47.5 30 43.5C29.5 50 26 55.5 19.5 60L44.5 60C38 55.5 34.5 50 34 43.5C36 47.5 40.5 50.5 46 50.5C53 50.5 59 45 59 37C59 26 32 6 32 6Z',
 d:'M32 4C38 15 46 24 55 32C46 40 38 49 32 60C26 49 18 40 9 32C18 24 26 15 32 4Z',
 h:'M32 58C32 58 5 39 5 22C5 12 12 6 19.5 6C25.500 6 30 9.500 32 14.500C34 9.500 38.500 6 44.500 6C52 6 59 12 59 22C59 39 32 58 32 58Z',
 c:'M32 5A12.500 12.500 0 0 1 42.500 24.200A12.800 12.800 0 1 1 35 43C36 50 39 56 44 60L20 60C25 56 28 50 29 43A12.800 12.800 0 1 1 21.500 24.200A12.500 12.500 0 0 1 32 5Z'};
const INK='#14201A',RED='#C8262E',STOCK='#FBFCFA';
const PIPS={2:[[1,0],[1,6]],3:[[1,0],[1,3],[1,6]],4:[[0,0],[2,0],[0,6],[2,6]],5:[[0,0],[2,0],[1,3],[0,6],[2,6]],6:[[0,0],[2,0],[0,3],[2,3],[0,6],[2,6]],7:[[0,0],[2,0],[1,1.5],[0,3],[2,3],[0,6],[2,6]],8:[[0,0],[2,0],[1,1.5],[0,3],[2,3],[1,4.5],[0,6],[2,6]],9:[[0,0],[2,0],[0,2],[2,2],[1,3],[0,4],[2,4],[0,6],[2,6]],10:[[0,0],[2,0],[1,1],[0,2],[2,2],[0,4],[2,4],[1,5],[0,6],[2,6]]};
/* every texture is drawn twice: ink, then a mask saying which marks are foil */
function sheet(w){const h=Math.round(w*HR),mk=()=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.scale(w/1000,w/1000);return x};
 const a=mk(),b=mk();b.fillStyle='#000';b.fillRect(0,0,1000,1400);return{w,h,a,b,both(fn){fn(a);const f=b;fn(f,1)}}}
function pack(s){const A=s.a.getImageData(0,0,s.w,s.h),M=s.b.getImageData(0,0,s.w,s.h);for(let i=0;i<A.data.length;i+=4)A.data[i+3]=M.data[i];return A.data}
const suit=(x,s,cx,cy,z,fill,o={})=>{x.save();x.translate(cx,cy);if(o.r)x.rotate(o.r);x.scale(z/64,z/64);x.translate(-32,-32);const p=new Path2D(SUIT[s]);if(fill){x.fillStyle=fill;x.fill(p)}if(o.stroke){x.strokeStyle=o.stroke;x.lineWidth=(o.lw||6)*64/z;x.stroke(p)}x.restore()};
const rr=(x,a,b,w,h,r)=>{x.beginPath();x.roundRect(a,b,w,h,r)};
function corners(x,k,s,col){for(const r of[0,PI]){x.save();x.translate(500,700);x.rotate(r);x.translate(-500,-700);x.fillStyle=col;x.textAlign='center';x.textBaseline='alphabetic';x.font=`700 ${k==='10'?136:158}px Gabarito,system-ui,sans-serif`;x.fillText(k,112,178);suit(x,s,112,246,100,col);x.restore()}}
function faceTex(w,k,s,nm){const q=sheet(w),x=q.a,col=s==='h'||s==='d'?RED:INK;x.fillStyle=STOCK;x.fillRect(0,0,1000,1400);corners(x,k,s,col);
 if(PIPS[k]){for(const[c,r]of PIPS[k])suit(x,s,[310,500,690][c],mix(220,1130,r/6),k<4?230:190,col,{r:r>3?PI:0})}
 else{const foil=c=>(y,m)=>{y.strokeStyle=m?'#fff':'#B8862F';y.lineWidth=c;rr(y,222,180,556,1040,28);y.stroke()};q.both(foil(7));q.both((y,m)=>{y.strokeStyle=m?'#fff':'#B8862F';y.lineWidth=3;y.beginPath();
   for(let i=0;i<=36;i++){const a=i/36*PI*2;y.moveTo(500+cos(a)*180,700+sin(a)*180);y.lineTo(500+cos(a)*270,700+sin(a)*(i%2?470:400))}y.stroke();y.lineWidth=6;y.beginPath();y.arc(500,700,172,0,7);y.stroke()});
  x.fillStyle=STOCK;x.beginPath();x.arc(500,700,166,0,7);x.fill();q.b.fillStyle='#000';q.b.beginPath();q.b.arc(500,700,166,0,7);q.b.fill();suit(x,s,500,705,220,col)}
 if(nm)name(q,nm);return q}
function name(q,nm){const x=q.a;x.fillStyle=INK;x.textAlign='center';x.textBaseline='middle';fitName(x,nm,84,860);x.fillText(nm,500,1300)}
function wreath(x,cx,cy,r0,r1,n,laps,loops){x.beginPath();for(let l=0;l<loops;l++)for(let i=0;i<=360*laps;i++){const a=i/360*PI*2,r=mix(r0,r1,.5+.5*sin(a*n/laps+l/loops*PI*2)),px=cx+cos(a)*r,py=cy+sin(a)*r;i?x.lineTo(px,py):x.moveTo(px,py)}x.stroke()}
function backTex(w,seed=0){const q=sheet(w);back(q.a,seed);back(q.b,seed,1);return q}
function aceTex(w,nm){const q=sheet(w),x=q.a;x.fillStyle=STOCK;x.fillRect(0,0,1000,1400);corners(x,'A','s',INK);
 suit(x,'s',500,640,640,'#0F1A15');
 q.both((y,m)=>{const g=m?'#fff':'#B8862F';y.strokeStyle=g;y.lineWidth=5;rr(y,44,44,912,1312,44);y.stroke();y.lineWidth=2.500;rr(y,58,58,884,1284,34);y.stroke();
  suit(y,'s',500,640,640,null,{stroke:g,lw:11});y.save();y.translate(180,320);y.scale(10,10);y.clip(new Path2D(SUIT.s));y.scale(.1,.1);y.translate(-180,-320);y.strokeStyle=g;y.lineWidth=3;
  wreath(y,500,690,150,232,30,7,2);y.lineWidth=2.500;for(let i=0;i<60;i++){const a=i/60*PI*2;y.beginPath();y.moveTo(500+cos(a)*250,690+sin(a)*250);y.lineTo(500+cos(a)*430,690+sin(a)*430);y.stroke()}y.lineWidth=5;for(const r of[140,242]){y.beginPath();y.arc(500,690,r,0,7);y.stroke()}y.restore();suit(y,'s',500,694,180,g)});
 x.fillStyle=INK;x.textAlign='center';x.textBaseline='middle';fitName(x,nm,88,840);x.fillText(nm,500,1110);return q}
function wrap(x,t,w){const o=[];let l='';for(const q of t.split(/\s+/)){const n=l?l+' '+q:q;if(l&&x.measureText(n).width>w){o.push(l);l=q}else l=n}l&&o.push(l);return o}
function fitName(x,t,px,w,wt=700){do x.font=`${wt} ${px}px Gabarito,system-ui,sans-serif`;while(x.measureText(t).width>w&&(px-=3)>30)}
function pageTex(w,P){const q=sheet(w),x=q.a;x.fillStyle='#FCFDFB';x.fillRect(0,0,1000,1400);x.fillStyle='#5B675F';x.textBaseline='alphabetic';x.font='500 36px Inter,system-ui,sans-serif';x.fillText(P.tag,80,130);
 x.fillStyle=INK;x.font='700 60px Gabarito,system-ui,sans-serif';const H=wrap(x,P.q,840).slice(0,4);H.forEach((l,i)=>x.fillText(l,80,226+i*70));const y0=226+H.length*70;x.fillStyle='#DDE6E0';x.fillRect(80,y0-22,840,4);
 const f='500 46px Inter,system-ui,sans-serif',room=floor((1330-y0-70)/104)+1,ly=i=>y0+70+i*104;x.font=f;x.fillStyle='#1B2A22';let L=wrap(x,P.text,840),at=0;L=L.map(t=>{const a=P.text.indexOf(t.split(' ')[0],at);at=a+t.length;return[t,a]});
 const need=P.marks.map(m=>L.findIndex(([t,a])=>m[0]>=a&&m[0]<a+t.length+1)),lo=max(0,min(max(0,L.length-room),max(...need,0)-room+1));L=L.slice(lo,lo+room);L.forEach(([t],i)=>x.fillText(t,80,ly(i)));
 const k=sheet(w),y=k.a;y.fillStyle='#000';y.fillRect(0,0,1000,1400);x.font=f;const M=P.marks.length;
 P.marks.forEach(([A,B],m)=>{const parts=[];L.forEach(([t,a],i)=>{const s=max(A,a),e=min(B,a+t.length);if(e>s)parts.push([i,x.measureText(t.slice(0,s-a)).width,x.measureText(t.slice(s-a,e-a)).width])});
  parts.forEach(([i,l,r],p)=>{const n=60;for(let j=0;j<n;j++){const u=j/n,c=Math.round((m+(p+u)/parts.length)/M*250);y.fillStyle=`rgb(${c},255,0)`;y.fillRect(mix(76+l,84+l+r,u),ly(i)+13+sin(u*5+m)*3.5,(r+8)/n+1.5,13+4*sin(u*PI))}})});return[q,k]}
/* an idea's own card, as it looks on the table: its drawing, its name and what it says */
const CSS='.mn text{display:none}.bd{fill:#CDE9BE;stroke:#1D4A31;stroke-width:3;stroke-linejoin:round}.sb{fill:#1E7A3C}.dk{fill:#14201A}.gd{fill:#E9B949}.iv{fill:none;stroke:#14201A;stroke-width:3;stroke-linejoin:round;stroke-linecap:round}.ln{fill:none;stroke:#1E7A3C;stroke-width:4.5;stroke-linecap:round;stroke-linejoin:round}.rd{fill:none;stroke:#C8262E;stroke-width:4;stroke-linecap:round}.gh{fill:none;stroke:#93A79B;stroke-width:3;stroke-dasharray:3 7;stroke-linecap:round}.cv{fill:none;stroke:#1E7A3C;stroke-width:5;stroke-linecap:round}.cv.b{stroke:#C98A16}.ax2,.ln2{fill:none;stroke:#7C9085;stroke-width:3;stroke-linecap:round}.xx{fill:none;stroke:#fff;stroke-width:5}.cz{fill:#fff;stroke:#2B62C9;stroke-width:3}.cz.f{fill:#DCE7FB}.fade{opacity:.42}.pt{fill:none;stroke:#1E7A3C;stroke-width:2.5;stroke-dasharray:5 5}.bnd{fill:#E3F0E2}.ax{fill:none;stroke:#B9C8BF;stroke-width:2.5;stroke-linecap:round}text{font:600 14px Inter,sans-serif;fill:#44554B}.t{text-anchor:middle}.wt{fill:#fff}';
const art=a=>new Promise(r=>{const i=new Image;i.onload=()=>r(i);i.onerror=()=>r(null);i.src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="624" viewBox="0 0 240 156"><style>${CSS}</style>${a}</svg>`)});
async function ideaTex(w,I){const q=sheet(w),x=q.a;x.fillStyle=STOCK;x.fillRect(0,0,1000,1400);suit(x,'s',120,112,80,INK);suit(x,'s',880,112,80,INK);const im=await art(I.art);if(im)x.drawImage(im,55,80,890,578);
 x.fillStyle=INK;x.textBaseline='alphabetic';x.font='700 86px Gabarito,system-ui,sans-serif';const N=wrap(x,I.name,840).slice(0,3);N.forEach((l,i)=>x.fillText(l,80,790+i*94));x.fillStyle='#2B3A32';x.font='400 58px Inter,system-ui,sans-serif';const y=790+N.length*94+6;wrap(x,I.see[0],840).slice(0,floor((1340-y)/82)+1).forEach((l,i)=>x.fillText(l,80,y+i*82));return q}
function texArray(n,w){const h=Math.round(w*HR),t=gl.createTexture(),A=gl.TEXTURE_2D_ARRAY;gl.bindTexture(A,t);gl.texStorage3D(A,floor(Math.log2(max(w,h)))+1,gl.SRGB8_ALPHA8,w,h,n);
 gl.texParameteri(A,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(A,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(A,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);const e=gl.getExtension('EXT_texture_filter_anisotropic');e&&gl.texParameterf(A,e.TEXTURE_MAX_ANISOTROPY_EXT,min(8,gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));return t}
const layer=(t,i,q)=>{gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,q.w,q.h,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(pack(q).buffer))},mips=t=>{gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);gl.generateMipmap(gl.TEXTURE_2D_ARRAY)};
const KS=['2','3','4','5','6','7','8','9','10','J','Q','K','A'],SS=['s','h','c','d'];
const SPN=()=>S.portrait?17:35,NMAX=41;
/* small array: 41 deck faces, weakest first */
const deckFace=(j,n)=>{if(!j)return['2','s'];const r=min(12,floor(j*13/n)),b=j-Math.ceil(r*n/13);return[KS[r],SS[(b+r)%4]]};
/* big array: 0 back, 1 page, 2 its ink, 3 ace, 4 king, 5 to 7 tonight's ideas, 8 tonight's topic */

/* ---------- scenes: pure functions of time ---------- */
const E=.0085;
/* The turning ribbon. Card i+1 leans on card i's edge, so its angle follows from card i's. push(a) finds it by contact:
   the lowest angle where the two bent cards stay a card's thickness apart. wave(k) is the angle k cards ahead of the crest. */
/* SD: how far apart the cards lie. SI: the closest they get, on the inside of the curve */
const SD=.17,SI=.15,REST=Math.asin(E/SI),curl=a=>-.30*sin(a)**2;
const wave=(()=>{let T;const line=(x0,a)=>{const k=curl(a),o=[];for(let i=0;i<=18;i++){const s=i/18,u=abs(k)>1e-4?sin(k*s)/k:s,z=abs(k)>1e-4?(1-cos(k*s))/k:0;o.push([x0+cos(a)*u+sin(a)*z,sin(a)*u-cos(a)*z])}return o};
 /* how far point p sits to the right of a line, measured square to it. null when it's beyond the ends */
 const side=(L,p)=>{let m=null,b=1e9;for(let i=0;i<18;i++){const[x,y]=L[i],dx=L[i+1][0]-x,dy=L[i+1][1]-y,l=dx*dx+dy*dy,q=((p[0]-x)*dx+(p[1]-y)*dy)/l;if(q<-.02||q>1.02)continue;const g=((p[0]-x)*dy-(p[1]-y)*dx)/sqrt(l);if(abs(g)<b){b=abs(g);m=g}}return m};
 const free=(a0,a1)=>{const A=line(0,a0),B=line(-SI,a1);return A.every(p=>{const g=side(B,p);return g==null||g>=E*.98})&&B.every(p=>{const g=side(A,p);return g==null||g<=-E*.98})};
 const push=a=>{let lo=0,hi=a;for(let i=0;i<22;i++){const m=(lo+hi)/2;free(a,m)?hi=m:lo=m}return max(REST,hi)};
 const build=()=>{const N=240,g=i=>mix(REST,PI-REST,i/N),F=[];for(let i=0;i<=N;i++)F.push(push(g(i)));const f=a=>{const q=cl((a-REST)/(PI-2*REST))*N,i=min(N-1,floor(q));return mix(F[i],F[i+1],q-i)},inv=v=>{let lo=REST,hi=PI-REST;for(let i=0;i<30;i++){const m=(lo+hi)/2;f(m)<v?lo=m:hi=m}return hi};
  const M=24,K=30,h=PI/2,h1=f(h);T=[];for(let j=0;j<=M;j++){let a=mix(h,h1,j/M);const r=[a];for(let i=1;i<=K;i++)r.push(f(r[i-1]));const l=[a];for(let i=1;i<=K;i++)l.push(inv(l[i-1]));T.push([r,l])}return{M,K}};let I;
 return k=>{I||=build();const n=floor(k),u=(k-n)*I.M,j=min(I.M-1,floor(u)),at=q=>n>=0?T[q][0][min(I.K,n)]:T[q][1][min(I.K,-n)];return mix(at(j),at(j+1),u-j)}})();
const domino=(()=>{const d=.38/1.4,a=[85.5*PI/180];while(a[a.length-1]>0&&a.length<40){const q=a[a.length-1];a.push(max(0,atan2(sin(q)-d,cos(q))))}const m=a.length-1;   // how far card i leans when the falling front is k cards past it
 return k=>{const j=m-k*1;if(j<=0)return a[0];const i=min(m-1,floor(j)),f=j-i;return mix(a[i],a[i+1],f)}})();
const spT=m=>.5+m*.072,hsT=i=>.25+i*.265-(i%2?.12:0);
let hp;function housePlan(){if(hp)return hp;const o=[],an=.31,H=1.4,hw=H*sin(an),lv=H*cos(an)+.02,sp=hw*2+.05;for(let l=0;l<3;l++){const n=3-l,y=l*lv+.004;
  for(let i=0;i<n;i++){const cx=(i-(n-1)/2)*sp;for(const s of[-1,1]){const Y=[-s*sin(an),cos(an),0],N=[s*cos(an),sin(an),0];o.push({p:[cx+s*hw/2,y+H*cos(an)/2,0],b:[cross(Y,N),Y,N],s})}}
  if(l<2)for(let i=0;i<n-1;i++){const Y=[1,0,0],N=[0,-1,0];o.push({p:[(i-(n-2)/2)*sp,y+H*cos(an)+.006+i*.006,0],b:[cross(Y,N),Y,N],s:0})}}
 return hp=o}
const PEN=[.85,1.5,2.1];
const scenes={
domino:{light:[-3.4,7.4,4.2],end:5.6,
 cam(t){const p=S.portrait,k=sm(seg(t,0,4.6));return{at:[0,.25*(1-k),p?.1:.15],el:mix(.5,.98,sm(seg(t,1.2,4.4))),az:mix(-.5,0,k),w:p?4.600:8.800,h:p?5.6:4.6,ext:5.2,soft:.012}},
 draw(t){const p=S.portrait,n=p?17:22,d=.38,H=1.4,out=[],A=p?1.02:.16,path=Array.from({length:n},(_,i)=>{const s=(i-(n-1)/2)*d-.55;return{x:cos(A)*s,z:sin(A)*s,a:A}});
  const c=mix(-10,n+9,io(seg(t,1.35,4.25))*.35+seg(t,1.35,4.25)*.65);
  for(let i=0;i<n;i++){const q=path[i],T=[cos(q.a),0,sin(q.a)],a0=.18+i*.75/n,inn=eo5(seg(t,a0,a0+.3)),k=c-i;let th=k<=0||t<1.35?0:domino(k);
   
   const Y=add([0,cos(th),0],mul(T,sin(th))),Nn=add([0,sin(th),0],mul(T,-cos(th)));
   if(!inn)continue;out.push({p:add([q.x,.004+(1-inn)*2.2,q.z],mul(Y,H/2)),b:[cross(Y,Nn),Y,Nn],k:0,d:[0,1],s0:-.7,f:i%SPN(),big:0})}
  const L=path[n-1];return{cards:out,env:t*.6,dim:.12,ring:[L.x+cos(L.a)*.7,L.z+sin(L.a)*.7,seg(t,4.02,4.8)*1.700,(1-seg(t,4.02,4.8))*(t>4.02?.9:0)]}}},
bloom:{end:6.4,
 cam(t){const p=S.portrait,o=io(seg(t,.4,1.7));return{at:[0,0,0],el:mix(.85,1.16,o),az:mix(-.3,0,o),w:mix(2.6,p?3.750:4.1,o),h:mix(2.5,3.750,o),ext:3.200,soft:.013}},
 /* a full circle fan, face up. Every card lies flat a little above the last, and only ever turns or slides in its own layer */
 draw(t){const n=36,out=[],op=io(seg(t,.45,1.85)),spin=eo(seg(t,.45,6.4))*1.7;
  for(let i=0;i<n;i++){const u=i/n,a=u*PI*2*op*.985+spin-1.2,rd=[sin(a),0,-cos(a)],out1=sin(PI*cl((t-1.95-u*1.05)/.75))*.34+sin(PI*cl((t-3.35-(1-u)*.8)/.7))*.24,ro=op*.98+out1;
   out.push({p:[rd[0]*ro,.006+i*mix(.0125,.0075,op),rd[2]*ro],b:rb(UP,EY,-a),k:0,d:[1,0],s0:0,f:i%SPN(),big:0})}
  const g=sm(seg(t,4.3,5.2));return{cards:out,env:t*.55+spin,dim:.45*op,glow:[0,0,g*.9,0],mote:g*.8}}},
spring:{light:[-2.6,8,3.6],end:5.2,
 cam(t){const p=S.portrait,k=io(seg(t,3.5,4.4));return{at:[0,mix(p?1.15:1.1,.1,k),0],el:mix(.36,.8,k),az:mix(.12,-.08,sm(seg(t,0,4.4))),w:p?3.500:mix(6.2,5,k),h:mix(p?3.900:3.450,2.500,k),ext:3.800,soft:.014}},
 draw(t){const p=S.portrait,n=40,X=p?1.080:1.850,out=[],e=.0115;let landed=0;
  for(let i=0;i<n;i++){const m=n-1-i;                 // the top card goes first
   if(m>30){out.push({p:[X,.006+i*e,0],b:rb(DOWN,EY,sin(i*5.1)*.03),k:0,d:[1,0],s0:0,f:0,big:0});continue}
   const q=seg(t,spT(m),spT(m)+.78),h=p?2.55:2.150,ap=4*q*(1-q),y0=.006+i*e,y1=.006+m*e;
   const x=mix(X,-X,q),ang=q*PI;let b=rb(DOWN,EY,sin(i*5.1)*.03*(1-q)+sin(m*3.3)*.03*q);b=rb(b,EZ,ang);
   out.push({p:[x,mix(y0,y1,q)+h*ap+(q>0&&q<1?.02:0),sin(q*PI)*.12],b,k:.75*sin(q*PI),d:[1,0],s0:0,f:(m*7+3)%SPN(),big:0})}
  return{cards:out,env:t*.9,dim:.18,ring:[-X,0,seg(t,3.62,4.4)*1.600,(1-seg(t,3.62,4.4))*(t>3.62?.8:0)]}}},
deal:{end:4.1,
 cam(t){const p=S.portrait,k=io(seg(t,.3,1.8));return{at:[0,0,mix(-.9,p?.05:.25,k)],el:mix(.62,1.02,k),az:mix(.22,0,k),w:mix(3,p?3.500:6.300,k),h:mix(2.4,p?5:3.450,k),ext:4.200,soft:.012}},
 draw(t){const p=S.portrait,out=[],n=5,dk=[0,0,p?-1.72:-.95];for(let i=0;i<16;i++)out.push({p:[0,.006+i*.0125,dk[2]],b:DOWN,k:0,d:[1,0],s0:0,f:0,big:0});
  const spot=i=>p?[[-.62,-.12],[.62,-.12],[-1.08,1.42],[0,1.48],[1.08,1.42]].map((q,j)=>[...q,[-.05,.05,-.07,0,.07][j]])[i]:[(i-2)*1.140,.85+(i-2)**2*.055,(i-2)*.055];
  for(let i=0;i<n;i++){const [x,z,yw]=spot(i),t0=.35+i*.18,q=seg(t,t0,t0+.95),s=eo5(q),u=1.93+i*.085,fl=io(seg(t,u,u+.46)),up=sin(fl*PI);
   if(q===0){continue}
   let b=rb(DOWN,EY,-yw+(1-s)*(i%2?-1:1)*(PI*2+.4));b=rb(b,rot(EZ,EY,-yw),fl*PI);
   out.push({p:[mix(0,x,s),mix(.22,.010,eo(q))+.1*sin(PI*min(1,q*2.2))*(1-q)+up*.62,mix(dk[2],z,s)],b,k:-.5*up,d:[1,0],s0:0,f:[8,5,6,7,4][i],big:1})}
  return{cards:out,env:t*.8,dim:0}}},
gather:{end:5,
 cam(t){const p=S.portrait,k=io(seg(t,1.6,3.1));return{at:[0,mix(.1,0,k),mix(0,p?.5:.0,k)],el:mix(1.0,.92,k),az:mix(-.12,.0,k),w:mix(p?4:7,p?2.700:3.900,k),h:mix(p?5.600:4.100,p?3.300:2.500,k),ext:4.800,soft:.013}},
 draw(t){const p=S.portrait,n=p?28:38,out=[];
  const Q=io(seg(t,.6,1.05)),dn=io(seg(t,1.95,2.5)),lay=i=>.004+i*mix(.0022,mix(.036,.0125,dn),Q)+Q*(1-dn)*.05;
  for(let i=0;i<n;i++){const g=i*2.39996,rr=sqrt((i+.5)/n),x0=cos(g)*rr*(p?1.2:3.2),z0=sin(g)*rr*(p?2.350:1.650),yw=sin(i*12.9)*2.2;
   const t0=.7+(1-rr)*.35+(i%5)*.03,q=io(seg(t,t0,t0+.95)),w=q*2.9,s=1-q,cx=x0*s,cz=z0*s,x=cx*cos(w)-cz*sin(w),z=cx*sin(w)+cz*cos(w),last=i===n-1;
   let b=rb(DOWN,EY,yw*s-w*2*s),P=[x,lay(i),z],k=0,f=0,big=0,sc=1;
   P=add(P,[0,bump(t,2.5,.28)*.03*i/n,0]);
   const home=[p?0:-.62,0,p?-.45:0],mv=io(seg(t,2.85,3.4));P=add(P,mul(home,mv));
   if(last&&t>2.6){const v=io(seg(t,3.0,3.6)),to=p?[0,.012,1.2]:[.75,.012,.0];P=add(lerp(P,to,v),[0,sin(v*PI)*(p?1.05:.8),0]);b=rb(DOWN,p?EX:EZ,(p?1:-1)*v*PI);if(p&&v>0)b=rb(rb(DOWN,EZ,v*PI),EX,0);k=-.5*sin(v*PI);f=6;big=v>0?1:0}
   out.push({p:P,b,k,d:[1,0],s0:0,f,big,sc})}
  return{cards:out,env:t*.7,dim:.1}}},
house:{light:[4.6,6.2,6.2],rad:.4,sy:1.5,end:6.6,
 cam(t){const p=S.portrait,k=sm(seg(t,.2,6.2)),g=io(seg(t,.3,4.2));return{at:[0,mix(.75,1.86,g),0],el:mix(.42,.2,k),az:mix(-1.15,.62,eo(k)),w:mix(3.4,p?3.250:4.200,g),h:mix(2.500,4.450,g),ext:4.300,soft:.017}},
 draw(t){const out=[],P=housePlan();P.forEach((c,i)=>{const q=seg(t,hsT(i),hsT(i)+.5);if(!q)return;const e=eo(q),side=c.s||(i%2?1:-1),a=1-eo(cl(q/.62)),zz=mix(2.6,1.06,eo(cl(q/.62)))*(1-sm(seg(q,.5,1)));
   let b=c.b;b=rb(b,EY,a*a*4*side);b=rb(b,EZ,-a*1.3*side);out.push({p:add(c.p,[side*a*2.2,a*1.5,zz]),b,k:-.5*a,d:[0,1],s0:0,f:(i*5+2)%SPN(),big:0})});
  const g=sm(seg(t,4.3,5.2));return{cards:out,env:t*.45,dim:.62,glow:[0,.3,g*.75,0],mote:sm(seg(t,2,4.6))*.9}}},
spread:{end:5.6,
 cam(t){const p=S.portrait,n=SPN(),tot=(n-1)*.17,a=io(seg(t,.5,1.8)),f=sm(seg(t,1.95,3.3)),g=io(seg(t,3.7,4.7));return{at:[mix(tot/2+1,1,a)*(1-f),0,mix(p?.1:0,p?.75:.62,g)+mix(p?.6:.5,0,a)],el:mix(mix(.8,.86,a),p?1.05:.98,g),az:mix(.16,0,a),w:mix(p?3:5,tot+(p?1.5:1.9),a),h:mix(2.6,p?4.3:3.65,g),ext:p?4.200:6,soft:.011}},
 draw(t){const n=SPN(),d=SD,R=S.portrait?7.5:11,tot=(n-1)*d,out=[];
  const H=io(seg(t,.45,1.55))*tot,ih=H/d,drop=eo(seg(t,0,.42)),c=mix(-22,n+22,seg(t,1.85,3.35)),ring=[0,S.portrait?1.62:1.5,seg(t,4.68,5.4)*1.500,(1-seg(t,4.68,5.4))*(t>4.68?.7:0)];
  for(let i=0;i<n;i++){const u=min(i*d,H),y0=.004+(1-drop)*1.5+max(0,i-ih)*(E-0)/cos(REST);   // still in the deck: same tilt as the cards already laid, one thickness up
   const k=i-c,th=t<1.85?REST:cl(wave(k),REST,PI-REST);
   const s=-(u-tot/2+(-.5)),al=s/R,T=[cos(al),0,sin(al)*1],piv=[R*sin(al),y0,R-R*cos(al)-.35];
   const dir=add(mul(T,cos(th)),[0,sin(th),0]);const Y=[sin(al),0,-cos(al)],Nn=add(mul(T,sin(th)),[0,-cos(th),0]),X=cross(Y,Nn);
   let p=add(piv,mul(dir,.5)),lift=0;if(S.peek>=0&&t>4.8)lift=.3*exp(-(((n-1-i)-S.peek)**2)/3.500)*S.pk;
   if(i===n-1&&t>3.7){const q1=io(seg(t,3.7,4.25)),q2=io(seg(t,4.05,4.72));p=sub(p,mul(Y,q1*1.5));
    const to=[0,.012,S.portrait?1.62:1.5],B=[X,Y,Nn].map((v,j)=>norm(lerp(v,UP[j],q2)));p=add(lerp(p,to,q2),[0,sin(q2*PI)*.7,0]);const nn=B[2],xx=norm(sub(B[0],mul(nn,dot(B[0],nn))));
    out.push({p,b:[xx,cross(nn,xx),nn],k:-.4*sin(q2*PI),d:[1,0],s0:0,f:8,big:1,sc:1+.12*q2});continue}
   p=add(p,mul(Y,lift));
   out.push({p,b:[X,Y,Nn],k:curl(th),d:[1,0],s0:.5,f:n-1-i,big:0})}
  return{cards:out,env:t*.5,dim:0,ring}}},
page:{end:5.5,
 cam(t){const k=io(seg(t,2.9,4.3)),p=S.portrait;return{at:[0,mix(0,.15,k),0],el:mix(1.25,1.02,k),az:0,w:mix(p?2.300:3,p?2.300:3,k),h:mix(3.200,2.500,k),ext:3.500,soft:.012}},
 draw(t){const a=eo5(seg(t,0,.75)),g=seg(t,2.85,4.3),fl=io(g),sc=mix(2.15,1.35,io(seg(t,2.95,3.75))),air=sin(PI*cl(g*1.02))**.9*1.15*(g<1?1:0);
  let ink=0;PEN.slice(0,D.pens).forEach(q=>ink+=io(seg(t,q,q+.46))/D.pens);
  let B=rb(UP,EY,mix(.5,0,a)*(1-fl)-fl*.04);const cam=fl*PI*2;B=rb(B,EX,-cam);B=rb(B,EY,sin(fl*PI)*.5);
  const dip=0;
  const swap=fl>.5;return{cards:[{p:[mix(.9,0,a),.012+air-dip*0+bump(t,4.3,.3)*.02,mix(4.2,0,a)],b:B,k:mix(-.55,0,a)+sin(g*PI)*-.95,d:[0,1],s0:0,f:swap?5:1,big:1,ink:swap?-1:ink*.985,sc}],
   env:t*.7+ink*2,dim:0,ring:[0,0,seg(t,4.28,5)*1.900,(1-seg(t,4.28,5))*(t>4.28?1:0)]}}},
shuffle:{end:6.8,
 cam(t){const k=io(seg(t,1.3,2.1)),e=io(seg(t,4.9,5.7)),p=S.portrait;return{at:[0,.1,mix(p?.5:.35,0,k)],el:mix(mix(1.08,.66,k),.95,e),az:mix(0,.0,k),w:mix(mix(p?3.700:5,p?3.150:4.700,k),p?3:4.200,e),h:mix(mix(3.900,2.400,k),2.900,e),ext:3.400,soft:.012}},
 /* Cards never pass through each other. Every layer o is one of a family of curves that are stacked in height at every x, and
    cards only ever slide along their own curve, bend together, or fall in turn from the bottom up. */
 draw(t){const n=26,hf=13,out=[],e=.0125,C=min(3,D.cards),mid=(C-1)/2,GO=2.48,DT=.051,FALL=.05;
  const cut=seg(t,1.4,2),turnc=io(seg(cut,.12,.84)),lift=sm(seg(cut,0,.2))-sm(seg(cut,.86,1)),bend=io(seg(t,2,2.35)),slide=io(seg(t,2.12,2.46));
  const ka1=.92,arch=io(seg(t,3.86,4.2)),ov=mix(.26,.62,arch)+.78*io(seg(t,4.2,5.05)),X=1.4-ov/2,turn=io(seg(t,5.05,5.55)),tap=bump(t,5.55,.25);
  const lay=[];if(t>3.86){const c0=e/(1.27*1.27);let q=null;for(let o=0;o<n;o++){const gone=io(seg(t,4.2+o*.022,4.2+o*.022+.27)),k=max(1e-4,ka1*arch*(1-gone)+o*c0*(1-arch)),x=sin(k*X)/k;let E=o*e*mix(.5,1,arch);
   // a card's ends rest on whatever has already landed below it
   if(q){const y=u=>q.E+(sqrt(max(0,1/q.k/q.k-u*u))-cos(q.k*X)/q.k);E=max(E,y(min(x,q.x))+e*.8)}lay.push(q={k,E,x})}}
  for(let i=0;i<n;i++){const L=i<hf,j=L?i:i-hf,sg=L?-1:1,o=t<2?i:2*j+(L?0:1);
   if(t<1.4){const cin=i>=n-C?i-(n-C):-1;let p=[0,.006+i*e,-.55],b=DOWN,k=0,f=0,big=0;       // tonight's cards go back on top, one after another, in an arc that clears the deck
    if(cin>=0){const T0=.36+cin*.27,q=io(seg(t,T0,T0+.46)),x=(cin-mid)*(S.portrait?1.060:1.180),up=sin(q*PI);p=[mix(x,0,sm(seg(q,.15,.9))),mix(.008,.006+i*e,q)+up*1.02,mix(1.05,-.55,sm(seg(q,.15,.9)))];b=rb(UP,EY,mix(-(cin-mid)*.06,0,q));b=rb(b,EZ,(cin-mid<=0?1:-1)*io(seg(q,.12,.88))*PI);k=-.5*up;f=5+cin;big=1}
    out.push({p,b,k,d:[1,0],s0:0,f,big});continue}
   const out0=sg*(1.4-(.7-.7*turnc)*0),base=rb(DOWN,EY,-PI/2*turnc),ye=(j+(L?0:.5))*e;                 // ye: how high this card's outer end sits in its own half
   let w,phi,k;
   if(t<2){w=[sg*1.43*turnc,0,-.55*(1-turnc)];const y=.006+mix(i*e,j*e,turnc)*(L?1:0)+(L?0:mix(i*e,lift>0?0:0,0));const yy=L?i*e:mix(i*e,j*e,sm(seg(cut,.86,1)))+.62*(sm(seg(cut,0,.2))-sm(seg(cut,.86,1)))*1;
    // the top half lifts clear, both halves turn, then it comes down beside the other
    const cx=sg*.74*turnc;out.push({p:[cx,.006+yy+0*y,-.55*(1-turnc)],b:base,k:0,d:[0,1],s0:0,f:0,big:0});continue}
   const kc=(.60+j*.014)*bend,rel=GO+o*DT,r=seg(t,rel,rel+FALL)**2,c0=e/(1.27*1.27),kr=o*c0,rest=t>3.86;
   if(!rest){const x0=mix(1.44,1.27,slide);k=mix(-kc,kr,r);phi=min(o,max(0,(t-GO)/DT))*c0*1.27;w=[sg*x0,.006+mix(j*e,ye,seg(t,2,2.3)),0]}
   else{k=lay[o].k;phi=k*X;w=[sg*lay[o].x,.006+lay[o].E,0]}
   /* hold the card by its outer end, which rises towards the middle by phi */
   let b=rb(base,EZ,-sg*phi),s0=sg*.7;const Y=b[1];let p=sub(w,mul(Y,s0));
   if(turn){p=rot(p,EY,PI/2*turn);b=rb(b,EY,PI/2*turn)}p=add(p,[0,tap*.05*(o/n),0]);
   out.push({p,b,k,d:[0,1],s0,f:0,big:0})}
  return{cards:out,env:t*.8,dim:0,ring:[0,0,seg(t,5.6,6.25)*1.500,(1-seg(t,5.6,6.25))*(t>5.6?.7:0)]}}},
ace:{light:[-2.6,6.4,6],end:8,
 cam(t){const k=io(seg(t,.3,1.5)),p=S.portrait;return{at:[0,mix(0,1.02,k),0],el:mix(.95,.42,k),az:mix(.0,-.1,k)+eo(seg(t,1,6))*.1,w:mix(3.4,p?1.950:3,k),h:mix(3,2.250,k),ext:3,soft:.02}},
 draw(t,cam){const up=io(seg(t,.35,1.25)),x=seg(t,1,3.35),sp=mix(sm(x),1-(1-x)**3.2,.72)*PI*6;
  const N=norm(sub(cam.eye,cam.at)),X=norm(cross(EY,N)),Y=cross(N,X);let F=[X,Y,N];
  F=rb(F,Y,sp+S.px*.42*up);F=rb(F,X,S.py*.34*up+sin(cl(t-3.3,0,4.7)*1.35)*.045*(1-seg(t,6.5,8)));
  const q=eo(up),b0=UP.map((v,i)=>norm(lerp(v,F[i],q)));const n=norm(b0[2]),xx=norm(sub(b0[0],mul(n,dot(b0[0],n)))),B=[xx,cross(n,xx),n];
  const lit=eo(seg(t,2.7,3.6)),pop=bump(t,3.05,.7)*.1;
  return{cards:[{p:[0,mix(.01,1.1,up),0],b:B,k:-.5*sin(up*PI)-.12*sin(x*PI),d:[0,1],s0:0,f:sp>PI*5?3:4,big:1,sc:1.2+pop}],
   env:t*.35+lit*3.2+S.px*2.4+S.py*1.5,dim:sm(seg(t,.2,1.3)),glow:[0,.15,lit*(.8+.2*sin(cl(t,3.3,8)*1.35)),0],mote:sm(seg(t,1.2,3.4))}}}
};

/* ---------- drawing ---------- */
const feltC=[12,46,38].map(v=>(v/255)**2.2);let dpr=1;
function size(){dpr=min(devicePixelRatio||1,2)*S.q;S.W=innerWidth;S.H=innerHeight;S.portrait=S.W/S.H<.9;cv.width=Math.round(S.W*dpr);cv.height=Math.round(S.H*dpr);S.top=56;S.bot=S.H<560?90:190}
S.q=1;
function render(){const sc=scenes[S.name],t=S.t,c=sc.cam(t),W=S.W,H=S.H,free=max(.35,(H-S.top-S.bot)/H),fov=.5,tn=Math.tan(fov/2);
 const dist=max(c.h/2/tn/free,c.w/2/(tn*W/H)*1.02),dirv=[sin(c.az)*cos(c.el),sin(c.el),cos(c.az)*cos(c.el)];c.eye=add(c.at,mul(dirv,dist));
 const nr=max(.1,dist-6),fr=dist+30,P=new Float32Array(16);P[0]=1/(tn*W/H);P[5]=1/tn;P[9]=-(S.bot-S.top)/H;P[10]=(fr+nr)/(nr-fr);P[11]=-1;P[14]=2*fr*nr/(nr-fr);
 const VP=mm(P,look(c.eye,c.at,EY));S.VP=VP;
 const d=sc.draw(t,c),lt=sc.light||[-3.2,8.2,-1.8],tg=[0,0,0],x=c.ext,LV=look(lt,tg,EZ),O=new Float32Array([1/x,0,0,0,0,1/x,0,0,0,0,-2/16,0,0,0,-1,1]);O[14]=-1.05;const LP=mm(O,LV);
 const put=(p,k)=>{gl.uniform3fv(p.P,k.p);gl.uniform3fv(p.X,k.b[0]);gl.uniform3fv(p.Y,k.b[1]);gl.uniform3fv(p.N,k.b[2]);gl.uniform4f(p.B,k.k||0,k.d[0],k.d[1],k.s0||0);gl.uniform1f(p.sc,k.sc||1)};
 gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
 gl.bindFramebuffer(gl.FRAMEBUFFER,sfb);gl.viewport(0,0,SZ,SZ);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(pS.p);gl.uniformMatrix4fv(pS.LP,false,LP);gl.bindVertexArray(mesh.a);for(const k of d.cards){put(pS,k);gl.drawElements(gl.TRIANGLES,mesh.n,gl.UNSIGNED_SHORT,0)}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height);gl.clearColor(...feltC.map(v=>(v*.12)**(1/2.2)),1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,SM);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,texS);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D_ARRAY,texB);
 const dim=d.dim||0,rad=sc.rad||mix(S.name==='spread'?.62:.44,.2,dim),com=p=>{gl.useProgram(p.p);gl.uniformMatrix4fv(p.VP,false,VP);gl.uniformMatrix4fv(p.LP,false,LP);gl.uniform1i(p.sh,0);gl.uniform3fv(p.eye,c.eye);gl.uniform3fv(p.light,lt);gl.uniform3f(p.spotAt,0,sc.sy??dim*.5,0);gl.uniform4f(p.spot,cos(rad*1.5),cos(rad*.35),0,0);gl.uniform1f(p.soft,c.soft*3/x);gl.uniform1f(p.envT,d.env);gl.uniform1f(p.dim,dim)};
 com(pC);gl.uniform1i(pC.small,1);gl.uniform1i(pC.big,2);for(const k of d.cards){put(pC,k);gl.uniform4f(pC.face,k.f,k.big,0,0);gl.uniform1f(pC.inkAt,k.ink??-1);gl.uniform1f(pC.foilAmt,1);gl.drawElements(gl.TRIANGLES,mesh.n,gl.UNSIGNED_SHORT,0)}
 com(pT);gl.uniform3fv(pT.felt,feltC);gl.uniform4fv(pT.glow,d.glow||[0,0,0,0]);gl.uniform4fv(pT.ring,d.ring||[0,0,0,0]);gl.bindVertexArray(quad.a);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 if(d.mote>0){gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);gl.useProgram(pM.p);gl.uniformMatrix4fv(pM.VP,false,VP);gl.uniform1f(pM.T,t);gl.uniform1f(pM.px,cv.height/tn);gl.uniform3f(pM.at,0,.6,0);gl.uniform1f(pM.amt,d.mote*.5);gl.bindVertexArray(motes.a);gl.drawArrays(gl.POINTS,0,motes.n);gl.depthMask(true)}
 gl.bindVertexArray(null)}


/* ---------- playing ---------- */
let raf=0,last=0,slowN=0,seen=0,done=null,hold=0,state='',caps=[],capAt=-1;
const el=(c,h='')=>{const e=document.createElement('div');e.className=c;e.innerHTML=h;return e},nap=()=>new Promise(r=>setTimeout(r,16));
export const busy=()=>!!done;export const ready=()=>state=='ready'&&!RM.matches;
/* built a little at a time while the student is looking at the brain */
export async function warm(){if(state||RM.matches)return;state='warming';try{
 box=el('show','<canvas aria-hidden="true"></canvas><div class="cap" aria-live="polite"></div><button type="button">Skip</button>');box.hidden=true;document.body.append(box);cv=box.firstChild;cap=box.children[1];gl=cv.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});if(!gl)return state='off';
 box.onclick=()=>end();cv.addEventListener('webglcontextlost',e=>{e.preventDefault();state='off';end()});
 await Promise.race([Promise.all(['700 80px Gabarito','500 40px Inter'].map(f=>document.fonts.load(f,'Aa5'))),new Promise(r=>setTimeout(r,2500))]).catch(()=>{});
 pC=prog(vs,fsCard);await nap();pT=prog(vsT,fsT);pS=prog(vsS,'#version 300 es\nprecision mediump float;void main(){}');pM=prog(vsM,fsM);await nap();
 const m=cardMesh();mesh=vao(m.v,2,m.i);quad=vao(new Float32Array([-1,-1,1,-1,-1,1,1,1]),2);const mo=new Float32Array(360);for(let i=0;i<360;i++)mo[i]=i%4%2?Math.random():Math.random()*2-1;motes=vao(mo,4);
 SM=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,SM);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,SZ,SZ);for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 sfb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,sfb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,SM,0);gl.drawBuffers([gl.NONE]);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 texB=texArray(9,BW);layer(texB,0,backTex(BW));await nap();S.portrait=innerWidth/innerHeight<.9;texS=texArray(35,320);for(const p of[S.portrait]){for(let j=0;j<SPN();j++){layer(texS,j,faceTex(320,...deckFace(j,SPN())));await nap()}S.sn=SPN()}mips(texS);
 for(let i=1;i<9;i++)layer(texB,i,{w:BW,h:Math.round(BW*HR),a:blank(),b:blank()});mips(texB);state='ready'}catch(e){console.warn(e);state='off'}}
const BW=896,blank=()=>({getImageData:(a,b,w,h)=>({data:new Uint8ClampedArray(w*h*4)})});
/* print what this moment needs: {cards:[idea], topic:'name', rank, page:{tag,q,text,marks}} */
async function print(n,o){let any=0;const L=(i,q)=>{layer(texB,i,q);any=1};if((o.seed||0)!==(S.seed||0)){S.seed=o.seed||0;L(0,backTex(BW,S.seed))}
 if(o.cards&&/shuffle|gather|page/.test(n)){D.cards=min(3,o.cards.length);for(let i=0;i<D.cards;i++){L((n=='gather'?6:5)+i,await ideaTex(BW,o.cards[i]));await nap()}}
 if(o.topic){if(n=='spread')L(8,faceTex(BW,String(o.rank||2),'s',o.topic));if(n=='ace'){L(3,aceTex(BW,o.topic));L(4,faceTex(BW,'K','s',o.topic))}}
 if(o.page&&n=='page'){D.pens=o.page.marks.length;const[p,k]=pageTex(BW,o.page);L(1,p);L(2,k)}
 if(S.sn!=SPN()){for(let j=0;j<SPN();j++){layer(texS,j,faceTex(320,...deckFace(j,SPN())));if(j%6==5)await nap()}S.sn=SPN();mips(texS)}
 if(any)mips(texB)}
function caption(){let i=-1;caps.forEach((q,j)=>{if(S.t>=q[0])i=j});if(i==capAt)return;capAt=i;cap.innerHTML='';if(i<0)return;const h=document.createElement('h2');h.textContent=caps[i][1];cap.append(h);if(caps[i][2]){const p=document.createElement('p');p.textContent=caps[i][2];cap.append(p)}}
const go=()=>{if(!raf)raf=requestAnimationFrame(frame)};
function frame(now){raf=0;if(!done)return;const dt=min(.05,(now-last)/1000||.016);last=now;S.t=min(S.end,S.t+dt*S.rate);caption();render();
 if(seen++>4&&S.q>.6){slowN=dt>.03?slowN+1:max(0,slowN-1);if(slowN>10){S.q*=.75;slowN=0;size()}}
 if(S.t>=S.end){hold+=dt;if(hold>.55)return end()}go()}
function end(){if(!done)return;const r=done;done=null;cancelAnimationFrame(raf);raf=0;box.classList.remove('on');r();setTimeout(()=>{if(!done)box.hidden=true},460)}
/* plays one and resolves when it has finished or been skipped; the page below should be ready by then */
export async function play(n,o={}){if(!ready())return false;S.portrait=innerWidth/innerHeight<.9;try{await print(n,o)}catch(e){console.warn(e);return false}
 Object.assign(S,{name:n,t:0,end:scenes[n].end,rate:o.rate||1.3,px:0,py:0,q:S.q<1?S.q:1,peek:-1});caps=o.caps||[];capAt=-2;cap.innerHTML='';seen=slowN=hold=0;box.hidden=false;size();render();void box.offsetWidth;box.classList.add('on');last=performance.now();
 return new Promise(r=>{done=()=>r(true);go()})}
addEventListener('resize',()=>{if(done){size();go()}});addEventListener('keydown',e=>{if(!done)return;if(['Escape','Enter',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();end()}},true);
export const seek=async(n,t,o={})=>{S.portrait=innerWidth/innerHeight<.9;await print(n,o);S.name=n;S.end=scenes[n].end;S.q=1;box.hidden=false;box.classList.add('on');caps=o.caps||[];capAt=-2;S.t=t;size();caption();render();return cv.toDataURL('image/jpeg',.9)};
