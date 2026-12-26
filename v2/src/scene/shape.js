/* The shape of the brain and the bits of maths the picture needs. No drawing in here.
   By the Design thread: change the look here and in look.js, and nothing else has to move. */
export const {sin,cos,PI,min,max,abs,sqrt,hypot,round,floor,exp,log,pow}=Math;
export const cl=(x,a=0,b=1)=>min(b,max(a,x)),sm=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)},mix=(a,b,k)=>a+(b-a)*k;
export const V=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sc=(a,k)=>a.map(x=>x*k),len=a=>hypot(...a),nm=a=>sc(a,1/(len(a)||1));
export const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
export const seedOf=t=>[...t].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619),2166136261);
export const PM=(()=>{const r=rng(7),p=[...Array(256).keys()];for(let i=255;i;i--){const j=floor(r()*(i+1));[p[i],p[j]]=[p[j],p[i]]}return new Uint8Array([...p,...p])})();
export function noise(x,y,z){const X=floor(x),Y=floor(y),Z=floor(z);x-=X;y-=Y;z-=Z;const a=X&255,b=Y&255,c=Z&255,f=t=>t*t*t*(t*(t*6-15)+10),u=f(x),v=f(y),w=f(z);
 const g=(i,j,k)=>{const h=PM[PM[PM[a+i&255]+(b+j&255)]+(c+k&255)]&15,p=x-i,q=y-j,r=z-k,s=h<8?p:q,t=h<4?q:h==12||h==14?p:r;return(h&1?-s:s)+(h&2?-t:t)};
 return mix(mix(mix(g(0,0,0),g(1,0,0),u),mix(g(0,1,0),g(1,1,0),u),v),mix(mix(g(0,0,1),g(1,0,1),u),mix(g(0,1,1),g(1,1,1),u),v),w)}
/* ---------- the brain. Baked turned, so its side faces the viewer: front to the left */
export const TURN=.36,TILT=.2;
export function bake([x,y,z]){let a=-z,c=x,b=y;[a,c]=[a*cos(TURN)+c*sin(TURN),-a*sin(TURN)+c*cos(TURN)];return[a,b*cos(TILT)-c*sin(TILT),b*sin(TILT)+c*cos(TILT)]}
/* seven places a subject can live. Not real brain areas */
export const DIR=[[.62,.02,.86],[.62,.6,.62],[.55,.92,.02],[.8,.42,-.42],[.55,.12,-1],[.9,-.42,.3],[.86,-.42,-.42]].map(nm);
export const regionAt=n=>{const p=[abs(n[0]),n[1],n[2]];const w=.1*noise(p[0]*4+9,p[1]*4,p[2]*4);let a=9,b=9,k=0;DIR.forEach((d,i)=>{const q=len(V(p,d,-1))+w*(i%2?1:-1);if(q<a){b=a;a=q;k=i}else if(q<b)b=q});return[k,b-a]};
export const gauss=(n,c,s)=>exp(-(((n[0]-c[0])**2+(n[1]-c[1])**2+(n[2]-c[2])**2)/s));
export function surf(n){const ax=abs(n[0]),m=[ax,n[1],n[2]];let p=[n[0]*.7,n[1]*.7,n[2]*.98];if(p[1]<0)p[1]*=.78;
 let k=1+.09*gauss(m,nm([.8,-.55,.35]),.16)-.07*gauss(m,nm([.7,-.62,.86]),.05)-.05*gauss(m,nm([.5,-.6,-.9]),.1);
 /* the long groove on the side */
 const sy=m[1]+.16-.42*(.42-m[2]);k-=.085*exp(-(sy*sy)/.0035)*sm(.35,.7,ax)*sm(-.35,0,m[2])*sm(.95,.7,m[2]);
 k-=.16*exp(-(ax*ax)/.0035)*sm(-.35,.15,n[1]+abs(n[2])*.3);
 const q=[ax*3.4,n[1]*3.4+3,n[2]*3.4+(n[0]<0?20:0)],wx=noise(q[0]+5,q[1],q[2]),wy=noise(q[0],q[1]+7,q[2]),wz=noise(q[0],q[1],q[2]+11);
 const v=min(abs(noise(q[0]*1.55+wx*1.3,q[1]*1.55+wy*1.3,q[2]*1.55+wz*1.3)),abs(noise(q[0]*1.3+wy*1.2+31,q[1]*1.3+wz*1.2,q[2]*1.3+wx*1.2))*1.15+.015),h=sm(0,.17,v);k+=.085*(h-.75)+.018*noise(q[0]*3,q[1]*3,q[2]*3);return[sc(p,k),h]}
/* a sphere from a cube, so there are no pinched poles */
export function ball(N,f){const P=[],I=[],X=[];const F=[[0,1,2,1],[0,1,2,-1],[1,2,0,1],[1,2,0,-1],[2,0,1,1],[2,0,1,-1]];for(const[a,b,c,s]of F){const o=P.length/3;for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const v=[0,0,0];v[a]=Math.tan((i/N*2-1)*PI/4);v[b]=Math.tan((j/N*2-1)*PI/4)*s;v[c]=s;const r=f(nm(v));P.push(...r[0]);X.push(r[1],r[2]??0,r[3]??0);if(i<N&&j<N){const q=o+j*(N+1)+i;I.push(q,q+1,q+N+1,q+1,q+N+2,q+N+1)}}}return{P,I,X}}
export function join(...L){const P=[],I=[],X=[];for(const m of L){const o=P.length/3;for(const x of m.P)P.push(x);for(const x of m.X)X.push(x);for(const x of m.I)I.push(x+o)}const M=new Float32Array(P.length);for(let i=0;i<I.length;i+=3){const[a,b,c]=[I[i]*3,I[i+1]*3,I[i+2]*3],u=[P[b]-P[a],P[b+1]-P[a+1],P[b+2]-P[a+2]],v=[P[c]-P[a],P[c+1]-P[a+1],P[c+2]-P[a+2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(const q of[a,b,c]){M[q]+=n[0];M[q+1]+=n[1];M[q+2]+=n[2]}}
 /* the six faces share an edge, so their normals are joined there */
 const at=new Map;for(let i=0;i<P.length;i+=3){const k=P[i].toFixed(5)+P[i+1].toFixed(5)+P[i+2].toFixed(5),j=at.get(k);if(j==null)at.set(k,[i]);else j.push(i)}for(const j of at.values())if(j.length>1){const n=[0,0,0];for(const i of j)for(let q=0;q<3;q++)n[q]+=M[i+q];for(const i of j)M.set(n,i)}
 return{P:new Float32Array(P),N:M,X:new Float32Array(X),I:new Uint32Array(I)}}
/* a soft bent line between two places */
export const curve=(a,b,c,d,n=20)=>Array.from({length:n+1},(_,i)=>{const t=i/n,u=1-t;return[0,1,2].map(k=>u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k])});
export const out3 = t => 1 - pow(1 - t, 3);
/* where each of the seven places sits on the surface, in the brain's own unit */
export const SPOTS = DIR.map(d => bake(surf(d)[0]));
