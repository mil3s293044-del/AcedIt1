/* What the brain and everything inside it look like, drawn with WebGL. The drawing is the Design thread's.
   The only contract with the app:
     const look = createLook(canvas, small)      null when the browser has no WebGL2; names still work without it
     look.setTree(root)                          root from layout.js; builds the fibres
     look.draw({ w, h, dpr, view, cam, t, calm, root, bursts, moving })
   root in draw is the same tree with { c, r, k, open, alpha, shell, lit: [gold, green], hot } on each item. */
import { cos, curve, floor, log, max, min, mix, nm, out3, PI, pow, rng, sc, seedOf, sin, V } from './shape.js';
import { createGL, MAX } from './gl.js';

const DARK = [.30, .48, .42], GOLD = [1, .68, .24], GREEN = [.42, 1, .3], PALE = [.62, .9, .78];
const tint = ([a, b], k = 1) => { const t = min(1, a + b); return [0, 1, 2].map(i => (DARK[i] * (1 - t) + (GOLD[i] * a + GREEN[i] * b) * 1.15) * k); };
export const burstColour = ([a, b]) => a + b < .02 ? [.7, 1, .8] : a > b ? GOLD : GREEN;

/* fibres, in the unit of the thing they are inside. The number at the end of each says whose light it carries */
function fibres(n) {
  const g = rng(seedOf(n.key)), wob = k => [(g() - .5) * k, (g() - .5) * k, (g() - .5) * k], L = [], ks = n.kids.filter(k => !k.tucked).map(k => [k.lx, k.ly, k.lz]);
  if (n.kind === 'topic') {
    ks.forEach((d, j) => L.push([curve([0, 0, 0], V(sc(d, .3), wob(.35)), V(sc(d, .68), wob(.35)), d), t => mix(.15, .014, pow(t, .4)), min(j, 10)]));
    for (let j = 0; j < 9; j++) {
      const a = g() * 2 * PI, R = .55 + g() * .75, d = [cos(a) * R, sin(a) * R * .85, (g() - .5) * .9], e = curve([0, 0, 0], V(sc(d, .3), wob(.3)), V(sc(d, .7), wob(.4)), d);
      L.push([e, t => .13 * pow(1 - t, 3) + .02 * (1 - t) + .003, 11]);
      for (let q = 0; q < 2; q++) { const s = e[9 + q * 5], z = V(s, V(sc(nm(d), .22 + g() * .2), wob(.4))); L.push([curve(s, V(s, sc(d, .1)), V(z, wob(.1)), z, 10), t => .014 * (1 - t) + .003, 11]); }
    }
    return L;
  }
  // each one joins the nearest before it, so a line never crosses the whole screen
  for (let i = 1; i < ks.length; i++) {
    const b = ks[i], a = ks.slice(0, i).reduce((m, p) => Math.hypot(p[0] - b[0], p[1] - b[1]) < Math.hypot(m[0] - b[0], m[1] - b[1]) ? p : m), m = wob(.5);
    for (let q = 0; q < (n.kind === 'sac' ? 3 : 2); q++) L.push([curve(a, V(V(a, V(b, a, -1), .33), V(m, wob(.3))), V(V(a, V(b, a, -1), .66), V(m, wob(.3))), b, 26), .009, min(i, 10)]);
  }
  for (let j = 0; j < 16; j++) { const s = ks[j % ks.length] || [0, 0, 0], a = g() * 2 * PI, R = 2.4 + g(), e = [cos(a) * R * 1.3, sin(a) * R, -.8 - g() * 1.5]; L.push([curve(s, V(s, wob(1.4)), V(e, wob(2)), e, 24), .007, 11]); }
  return L;
}
const dust = (() => { const g = rng(3); return Array.from({ length: 150 }, () => [(g() - .5) * 5, (g() - .5) * 3.4, (g() - .5) * 3, g(), g()]); })();

export function createLook(canvas, small) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true }); if (!gl) return null;
  let G = createGL(gl, small), ribs = new Map(), born = null, tree = null;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); G = null; });
  canvas.addEventListener('webglcontextrestored', () => { G = createGL(gl, small); ribs = new Map(); if (tree) setTree(tree); });
  function setTree(root) {
    tree = root; if (!G) return; const next = new Map();
    // only what changed shape is built again
    (function go(n) { n.kids.forEach(go); if (n.kind === 'brain' || n.kind === 'idea') return; const sig = n.kind + n.kids.map(k => `${k.key}${k.lx.toFixed(3)},${k.ly.toFixed(3)}`).join('|'), had = ribs.get(n.key); if (had?.sig === sig) { next.set(n.key, had); ribs.delete(n.key); } else next.set(n.key, { sig, ...G.ribbon(fibres(n)) }); })(root);
    ribs.forEach(r => r.free()); ribs = next;
  }
  function draw({ w, h, dpr, view, cam, t: ms, calm, root, bursts, moving }) {
    const W = Math.round(w * dpr), H = Math.round(h * dpr); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } if (!G) return;
    const { PB, PS, PR, PQ, BR, SO, SM, QD } = G, t = calm ? 0 : ms / 1000; born ??= ms; const wake = min(1, (ms - born) / 700), Q = [];
    const dot = (p, r, c, a) => { if (Q.length < MAX * 8) Q.push(...p, r, ...c, a); };
    const use = P => { gl.useProgram(P.p); const u = P.u; gl.uniformMatrix3fv(u.uR, true, view.R); gl.uniform3fv(u.uT, cam.c); gl.uniform4f(u.uC, view.D, view.F, w / h, 0); gl.uniform2fv(u.uO, view.O); return u; };
    canvas.style.opacity = calm ? 1 : wake;
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const inside = root.kids.reduce((m, k) => max(m, k.open), 0);
    if (inside < .995) {
      const u = use(PB), gold = Array(8).fill(0), green = gold.slice(), hot = gold.slice(), on = gold.slice(); on[7] = .45;
      for (const s of root.kids) { const i = s.node.spot; gold[i] = max(gold[i], s.lit[0]); green[i] = max(green[i], s.lit[1]); on[i] = 1; if (s.hot) hot[i] = 1; if (s.node.next && !moving) hot[i] += .28 + .22 * sin(t * 2.2); }
      if (!root.kids.length) hot[1] = .5 + .3 * sin(t * 2);
      gl.uniform4f(u.uM, ...root.c, root.r); gl.uniform1fv(u.uL, gold); gl.uniform1fv(u.uG, green); gl.uniform1fv(u.uHv, hot); gl.uniform1fv(u.uOn, on); gl.uniform1f(u.uA, 1 - inside); gl.uniform1f(u.uTm, t); gl.uniform1f(u.uWake, 1); gl.bindVertexArray(BR.a); gl.drawElements(gl.TRIANGLES, BR.n, gl.UNSIGNED_INT, 0);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const rib = [], ball = [], glass = [];
    (function go(it) {
      const n = it.node, a = it.alpha, s = max(...it.lit); if (a < .01) return;
      const q = view.at(it.c); if (n.kind !== 'brain' && (q.w <= 0 || q.x + it.r * q.k * 3 < 0 || q.x - it.r * q.k * 3 > w || q.y + it.r * q.k * 3 < 0 || q.y - it.r * q.k * 3 > h)) return;
      if (ribs.has(n.key)) rib.push([it, it.shell * (n.kind === 'topic' ? 1 : n.kind === 'sac' ? .25 + .75 * it.open : it.open)]);
      if (n.kind === 'topic') { ball.push(it); dot(it.c, it.r * (.85 + .1 * sin(t * 1.3 + seedOf(n.key) % 7)), tint(it.lit), a * (.1 + .55 * s) * (it.hot ? 1.6 : 1)); if (n.next && !moving && it.open < .5) dot(it.c, it.r * (.55 + .04 * sin(t * 2.2)), PALE, -a * .7 * (1 - it.open)); }
      if (n.kind === 'sac') glass.push([it, it.shell * (1 - .35 * it.open)]);
      if (n.kind === 'idea') { dot(it.c, it.r * (.9 + 1.6 * s) * (1 + .06 * sin(t * 1.7 + seedOf(n.key) % 7)), tint(it.lit), a * (.35 + .9 * s)); if (s < .05) dot(it.c, it.r * .55, [.6, .85, .75], -a * .55); }
      it.kids.forEach(go);
    })(root);
    const back = (a, b) => view.at(b.c).w - view.at(a.c).w;
    gl.depthMask(false);
    { const u = use(PR); gl.uniform1f(u.uTm, t);
      for (const [it, a] of rib) {
        const k = [], topic = it.node.kind === 'topic'; for (let i = 0; i < 12; i++) { const v = it.kids[i]?.lit || [0, 0], s = max(...v); k.push(...tint(v, it.kids[i] ? .75 + .7 * s : topic ? .85 : .36), s); }
        gl.uniform4fv(u.uK, k); gl.uniform1f(u.uA, a); gl.uniform1f(u.uPu, calm ? 0 : it.node.next ? 1 : .35); gl.uniform4f(u.uM, ...it.c, it.r * it.k); const r = ribs.get(it.node.key); gl.bindVertexArray(r.a); gl.drawElements(gl.TRIANGLES, r.n, gl.UNSIGNED_INT, 0);
      } }
    { const u = use(PS); gl.enable(gl.CULL_FACE); gl.bindVertexArray(SM.a); gl.depthMask(true); gl.uniform1f(u.uGl, 0);
      for (const it of ball.sort(back)) { gl.uniform4f(u.uK, ...tint(it.lit, it.hot ? 1.25 : 1), max(...it.lit)); gl.uniform1f(u.uA, it.alpha); gl.uniform4f(u.uM, ...it.c, it.r * mix(.27, .2, it.open)); gl.drawElements(gl.TRIANGLES, SM.n, gl.UNSIGNED_INT, 0); }
      gl.depthMask(false); gl.bindVertexArray(SO.a); gl.uniform1f(u.uGl, 1);
      for (const [it, a] of glass.sort((x, y) => back(x[0], y[0]))) { gl.uniform4f(u.uK, ...tint(it.lit, it.hot ? 2 : it.node.next ? 1.7 : it.node.past ? .8 : 1.35), 0); gl.uniform1f(u.uA, a); gl.uniform4f(u.uM, ...it.c, it.r); gl.drawElements(gl.TRIANGLES, SO.n, gl.UNSIGNED_INT, 0); } }
    gl.disable(gl.CULL_FACE);
    // dust that streams past while the camera goes in or out
    const z = log(cam.r) / log(4); for (const [x, y, d, ph, s] of dust) { const f = ((ph - z) % 1 + 1) % 1, k = pow(4, f) * .62; dot([cam.c[0] + x * k * cam.r, cam.c[1] + y * k * cam.r, cam.c[2] + d * k * cam.r], cam.r * (.008 + .016 * s) * k, [.5, .85, .7], sin(f * PI) * .55 * (.35 + .65 * inside + (moving ? .3 : 0))); }
    for (const b of bursts) { const k = (ms - b.t) / 900; if (k < 0 || k >= 1) continue; dot(b.c, b.r * (.4 + 2.4 * out3(k)), b.k, -(1 - k)); dot(b.c, b.r * (1.6 + 2 * out3(k)), b.k, (1 - k) * 1.3); }
    const u = use(PQ); gl.uniform4f(u.uM, 0, 0, 0, 1); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(QD); gl.bindBuffer(gl.ARRAY_BUFFER, QD.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(Q)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, floor(Q.length / 8)); gl.depthMask(true); gl.bindVertexArray(null);
  }
  return { setTree, draw };
}
