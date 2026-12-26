/* One continuous camera: a centre and a radius. The radius changes in log space, and the thing being
   entered keeps its place on screen as it grows. A new move starts from wherever the last one had got to. */
export const EASE = t => 1 - (1 - t) ** 3.4;
export const MS = { in: 720, out: 560, far: 1500, still: 160 };
export function between(a, b, e) {
  if (e <= 0) return a; if (e >= 1) return { ...b };
  const r = Math.exp(Math.log(a.r) + (Math.log(b.r) - Math.log(a.r)) * e), k = Math.abs(a.r - b.r) < 1e-9 * Math.max(a.r, b.r) || Math.abs(Math.log(a.r / b.r)) < .02 ? 1 - e : (r - b.r) / (a.r - b.r);
  return { c: b.c.map((v, i) => v + (a.c[i] - v) * k), r };
}
export function msFor(a, b) { const levels = Math.abs(Math.log(a.r / b.r)) / Math.log(4); return levels > 1.6 ? Math.min(MS.far, 560 + levels * 320) : b.r < a.r ? MS.in : MS.out; }
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/* 0 seen from outside, 1 when you are in it */
export const depth = (cam, r) => sm(2.4, 1.25, cam.r / r);
export const openness = (cam, c, r) => depth(cam, r) * sm(1.5, .7, Math.hypot(cam.c[0] - c[0], cam.c[1] - c[1]) / Math.max(cam.r, r));

/* Turns a place in the brain into a place on the screen. `mid` is the middle of the free part, `px` how many pixels one camera radius takes there.
   yaw and pitch are the small turn from dragging, plus a slow drift. */
export function viewFrom(cam, { w, h, mid, px }, yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), R = [cy, 0, sy, sp * sy, cp, -sp * cy, -cp * sy, sp, cp * cy];
  const F = 2.6, D = F * cam.r / (px / (h / 2)), O = [(mid[0] - w / 2) / (w / 2), -(mid[1] - h / 2) / (h / 2)];
  const at = p => { const q = p.map((v, i) => v - cam.c[i]), dot = i => R[i] * q[0] + R[i + 1] * q[1] + R[i + 2] * q[2], depth = D - dot(6), k = F / depth * h / 2; return { x: mid[0] + dot(0) * k, y: mid[1] - dot(3) * k, k, w: depth }; };
  return { R, F, D, O, at };
}
