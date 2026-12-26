/* The WebGL half of the look: programs and shapes on the graphics card. By the Design thread.
   look.js decides what to draw; nothing else in the app touches this. */
import { ball, bake, join, max, min, nm, noise, regionAt, sc, sin, sm, surf, V } from './shape.js';
export const MAX = 700; // most glowing dots in one frame
export function createGL(gl, small) {

const VIEW=`uniform mat3 uR;uniform vec3 uT;uniform vec4 uM;uniform vec4 uC;uniform vec2 uO;
vec3 eye(vec3 p){vec3 v=uR*(uM.xyz+uM.w*p-uT);v.z-=uC.x;return v;}
vec4 clip(vec3 v){float w=-v.z,n=uC.x*.02,f=uC.x*40.;return vec4(v.x*uC.y/uC.z+uO.x*w,v.y*uC.y+uO.y*w,(v.z*(f+n)+2.*f*n)/(n-f),w);}
`;
const sh=(vs,fs)=>{const p=gl.createProgram();[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]].forEach(([t,s])=>{const o=gl.createShader(t);gl.shaderSource(o,'#version 300 es\nprecision highp float;\n'+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(o));gl.attachShader(p,o)});gl.linkProgram(p);const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const k=gl.getActiveUniform(p,i).name.replace('[0]','');u[k]=gl.getUniformLocation(p,k)}return{p,u}};
const buf=(d,t=gl.ARRAY_BUFFER,m=gl.STATIC_DRAW)=>{const b=gl.createBuffer();gl.bindBuffer(t,b);gl.bufferData(t,d,m);return b};
const att=(i,n,st=0,o=0)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,st*4,o*4)};
const vao=m=>{const a=gl.createVertexArray();gl.bindVertexArray(a);buf(m.P);att(0,3);buf(m.N);att(1,3);buf(m.X);att(2,3);buf(m.I,gl.ELEMENT_ARRAY_BUFFER);gl.bindVertexArray(null);return{a,n:m.I.length}};
const PB=sh(VIEW+`layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 x;out vec3 vN,vV,vP;out float vH,vE;flat out int vR;void main(){vec3 v=eye(p);vV=v;vN=uR*n;vH=x.x;vE=x.z;vR=int(x.y+.5);vP=p;gl_Position=clip(v);}`,
 `in vec3 vN,vV,vP;in float vH,vE;flat in int vR;uniform float uL[8],uG[8],uHv[8],uOn[8];uniform float uA,uTm,uWake;out vec4 o;
 uniform mat3 uR;
 void main(){float cut=clamp(vH*.8+.1+.09*sin(vP.x*13.+sin(vP.y*11.)*2.)*sin(vP.z*12.+vP.y*9.),0.,1.);if(uA<cut*1.02-.02)discard;vec3 N=normalize(vN),E=normalize(-vV);
 float k=max(dot(N,normalize(vec3(-.45,.75,.55))),0.),k2=max(dot(N,normalize(vec3(.9,-.1,.25))),0.),f=mix(pow(1.-max(dot(normalize(uR*vP),E),0.),3.8),pow(1.-max(dot(N,E),0.),2.6),.36),cav=smoothstep(0.,1.,vH);
 bool rg=vR<7;float on=rg?uOn[vR]:.5,L=rg?uL[vR]:0.,G=rg?uG[vR]:0.,H=rg?uHv[vR]:0.;
 vec3 base=mix(vec3(.055,.125,.10),vec3(.19,.37,.30),on*.8+H*.25);
 vec3 c=base*(.07+k*.95+k2*.16)*mix(.12,1.,cav);vec3 hv=normalize(normalize(vec3(-.45,.75,.55))+E);c+=vec3(.75,.95,.85)*pow(max(dot(N,hv),0.),46.)*.2*cav;
 c+=vec3(.42,.85,.66)*f*(.27+.12*uWake*sin(uTm*1.1+vP.x*3.));
 float brt=.86+.14*sin(uTm*.9+float(vR)*1.7);
 vec3 gold=vec3(1.,.70,.24),gr=vec3(.42,1.,.30);
 float fold=pow(1.-cav,1.3),ly=L*brt,gy=G*brt;c=mix(c,c*vec3(1.25,1.02,.72),L);c+=gold*ly*(.05+.30*k*k+1.9*fold+.5*f);c+=gr*gy*(.05+.30*k*k+1.7*fold+.5*f);
 c+=vec3(.8,1.,.9)*H*(.05+.12*k+.5*f);
 float ed=rg?1.-smoothstep(.0,.035,vE):0.;c*=1.-.72*ed;c+=vec3(.55,1.,.8)*ed*(H*.5+.05);
 float rim=smoothstep(.0,.06,uA-cut);c+=(1.-rim)*step(uA,.98)*vec3(.9,.95,.6)*.8;c=c/(1.+.32*c);o=vec4(pow(c,vec3(.86)),1.);}`);
const PS=sh(VIEW+`layout(location=0)in vec3 p;layout(location=1)in vec3 n;out vec3 vN,vV;void main(){vec3 v=eye(p);vV=v;vN=uR*n;gl_Position=clip(v);}`,
 `in vec3 vN,vV;uniform vec4 uK;uniform float uA,uGl;out vec4 o;void main(){vec3 N=normalize(vN),E=normalize(-vV);float d=max(dot(N,E),0.),f=pow(1.-d,uGl>.5?3.2:1.5);float s=pow(max(dot(N,normalize(normalize(vec3(-.5,.8,.6))+E)),0.),60.);
 vec3 c;float a;if(uGl>.5){float up=.55+.45*N.y;c=uK.rgb*(f*1.15*up+.035)+vec3(.9,1.,.95)*pow(s,3.)*.4;a=f*.35+.03;}else{float k=max(dot(N,normalize(vec3(-.45,.75,.55))),0.);c=uK.rgb*(.10+.42*k+.9*f+uK.a*(.35+.5*d))+vec3(1.)*s*.3;a=.94;}c=c/(1.+.3*c);o=vec4(c*uA,a*uA);}`);
const PR=sh(VIEW+`layout(location=0)in vec3 p;layout(location=1)in vec3 t;layout(location=2)in vec4 x;out float vS,vT,vI;out vec3 vV;void main(){vec3 v=eye(p),g=normalize(uR*t),q=normalize(cross(g,normalize(v)));float w=max(x.y*uM.w,-v.z*.0011);v+=q*w*x.x;vS=x.x;vT=x.z;vI=x.w;vV=v;gl_Position=clip(v);}`,
 `in float vS,vT,vI;uniform vec4 uK[12];uniform float uA,uTm,uPu;out vec4 o;void main(){int i=int(vI+.5);vec4 k=uK[i];float n=sqrt(max(0.,1.-vS*vS));float l=.34+.66*n;vec3 c=k.rgb*l*(.55+.45*vT*k.a+.25*(1.-vT));float ph=fract(uTm*.22+vI*.37)*1.5-.25;c+=k.rgb*k.a*uPu*exp(-pow((vT-ph)*13.,2.))*2.2;float a=smoothstep(1.,.55,abs(vS));c*=a*uA;o=vec4(c,a*uA*.55);}`);
const PQ=sh(VIEW+`layout(location=0)in vec2 q;layout(location=1)in vec4 p;layout(location=2)in vec4 k;out vec2 vq;out vec4 vk;void main(){vec3 v=eye(p.xyz);v.xy+=q*p.w*uM.w;vq=q;vk=k;gl_Position=clip(v);}`,
 `in vec2 vq;in vec4 vk;out vec4 o;void main(){float d=length(vq);if(d>1.)discard;float g=vk.a<0.?smoothstep(1.,.95,d)*smoothstep(.84,.9,d):(exp(-d*d*7.)*.75+exp(-d*d*60.)*.9)*(1.-d);o=vec4(vk.rgb*g*abs(vk.a),0.);}`);
 const cer=ball(small?84:132,n=>{const[p,h]=surf(n),[r,e]=regionAt(n);return[bake(p),h,r,e]});
 const lil=ball(small?34:54,n=>{const s=sin(n[1]*34+3*noise(n[0]*2,n[1]*2,n[2]*2)),h=sm(-1,.1,s);const p=[n[0]*.46,n[1]*.25-.47,n[2]*.3-.56];return[bake(V(p,n,.018*h)),h,7,1]});
 const stem=ball(16,n=>[bake([n[0]*.12,n[1]*.27-.6,n[2]*.125-.26-n[1]*.14]),.8,7,1]);
const BR=vao(join(cer,lil,stem)),SO=vao(join(ball(20,n=>[sc(n,1),1]))),SM=vao(join(ball(26,n=>[sc(n,1+.16*noise(n[0]*1.7+4,n[1]*1.7,n[2]*1.7)+.02*noise(n[0]*5,n[1]*5,n[2]*5)),1])));
const QD=gl.createVertexArray();gl.bindVertexArray(QD);buf(new Float32Array([-1,-1,1,-1,-1,1,1,1]));att(0,2);QD.b=buf(new Float32Array(8*MAX),gl.ARRAY_BUFFER,gl.DYNAMIC_DRAW);att(1,4,8,0);att(2,4,8,4);gl.vertexAttribDivisor(1,1);gl.vertexAttribDivisor(2,1);gl.bindVertexArray(null)
function ribbon(L){const D=[],I=[];for(const[p,w,ix]of L){const o=D.length/10,n=p.length;p.forEach((q,i)=>{const a=p[max(0,i-1)],b=p[min(n-1,i+1)],t=nm(V(b,a,-1)),k=i/(n-1);for(const s of[-1,1])D.push(...q,...t,s,typeof w=='function'?w(k):w,k,ix);if(i<n-1){const j=o+i*2;I.push(j,j+1,j+2,j+1,j+3,j+2)}})}const a=gl.createVertexArray();gl.bindVertexArray(a);const b=buf(new Float32Array(D));att(0,3,10,0);att(1,3,10,3);att(2,4,10,6);const e=buf(new Uint32Array(I),gl.ELEMENT_ARRAY_BUFFER);gl.bindVertexArray(null);return{a,n:I.length,free(){gl.deleteVertexArray(a);gl.deleteBuffer(b);gl.deleteBuffer(e)}}}
return { PB, PS, PR, PQ, BR, SO, SM, QD, ribbon };
}
