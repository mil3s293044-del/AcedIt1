/* Ink: the writing sheet fills from the bottom as the words come. It's a real surface: a row of springs that ripple where a drop lands and settle flat when nobody's typing.
   It shows effort and nothing else. It's the same blue whether the answer turns out right or wrong. */
const calm = matchMedia('(prefers-reduced-motion:reduce)'), { min, max, abs, sin, PI, round } = Math;
export function tide(host, { foot = () => 90, level = 0 } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.className = 'tide'; c.setAttribute('aria-hidden', 'true'); host.prepend(c);
  const T = { k: 0, to: 0, drops: [] }; let W, H, D, n, h, v, lv = 0, lvv = 0, want = 0, raf = 0, last = 0, mode = '', ph = 0, done = null, K = 60, Q = 15;
  const size = () => { const w = host.clientWidth, x = host.clientHeight; if (w == W && x == H) return; if (H && mode == 'full') { lv += x - H } W = w; H = x; D = min(2, devicePixelRatio || 1); c.width = round(W * D); c.height = round(H * D); const m = max(8, round(W / 7)) + 1; if (m != n) { n = m; h = new Float32Array(n); v = new Float32Array(n) } };
  const push = (x, f, w = 3) => { const i = x / W * (n - 1); for (let k = max(0, round(i) - w * 3); k <= min(n - 1, round(i) + w * 3); k++) v[k] += f * Math.exp(-((k - i) ** 2) / (2 * w * w)) };
  const sim = dt => { const a = K * (want - lv) - Q * lvv; lvv += a * dt; lv += lvv * dt; for (let r = 0; r < 2; r++) { for (let i = 0; i < n; i++) { const l = h[max(0, i - 1)], q = h[min(n - 1, i + 1)]; v[i] += ((l + q - 2 * h[i]) * 900 - h[i] * 26 - v[i] * 2.1) * dt / 2 } for (let i = 0; i < n; i++) h[i] = max(-26, min(26, h[i] + v[i] * dt / 2)) } };
  const surf = (i, b) => H - lv - (h[i] + (b ? sin(i * .16 + ph) * min(4, lv * .06) + 3 : 0)) * min(1, lv / 14);
  const draw = () => { g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); if (lv > .4) { const path = b => { g.beginPath(); g.moveTo(0, H); for (let i = 0; i < n; i++) g.lineTo(i / (n - 1) * W, surf(i, b)); g.lineTo(W, H); g.closePath() };
      path(1); g.fillStyle = 'rgba(43,98,201,.22)'; g.fill(); path(0); const G = g.createLinearGradient(0, H - lv, 0, H); G.addColorStop(0, '#2F6BDB'); G.addColorStop(1, '#1C459A'); g.fillStyle = G; g.fill(); g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(i / (n - 1) * W, surf(i, 0) + 1.2); g.strokeStyle = 'rgba(190,214,255,.75)'; g.lineWidth = 2; g.stroke() }
    for (const d of T.drops) { const s = 5 * d.s, st = min(9, abs(d.v) * .012); g.fillStyle = '#2B62C9'; g.beginPath(); g.moveTo(d.x, d.y - s - st * 1.6); g.quadraticCurveTo(d.x + s * 1.1, d.y - s * .2, d.x + s, d.y + s * .3); g.arc(d.x, d.y + s * .3, s, 0, PI); g.quadraticCurveTo(d.x - s * 1.1, d.y - s * .2, d.x, d.y - s - st * 1.6); g.fill() }
    host.style.setProperty('--tide', lv.toFixed(1) + 'px') };
  const tick = t => { raf = 0; if (!c.isConnected) return; const dt = min(.034, max(.001, (t - last) / 1000)); last = t; size(); sim(dt / 2); sim(dt / 2); ph += dt * 2.4; let e = abs(want - lv) * .2 + abs(lvv) * .05;
    for (const d of [...T.drops]) { d.s = min(1, d.s + dt * 9); if (d.s < 1) continue; d.v += 2600 * dt; d.y += d.v * dt; if (d.y >= H - max(lv, 2)) { T.drops.splice(T.drops.indexOf(d), 1); push(d.x, -170, 2); d.hit && d.hit() } } for (let i = 0; i < n; i += 3) e = max(e, abs(h[i]) * .4, abs(v[i]) * .02);
    draw(); if (done && (want >= H ? lv >= H - 4 : lv <= 3)) { const f = done; done = null; f() } if (e > .08 || T.drops.length || done || mode == 'swell') { if (mode == 'swell' && Math.random() < dt * 3) push(Math.random() * W, 60, 6); raf = requestAnimationFrame(tick) } else { lv = want; lvv = 0; h.fill(0); v.fill(0); draw() } };
  const run = () => { if (calm.matches) { size(); lv = want; h.fill(0); draw(); if (done) { const f = done; done = null; f() } return } if (!raf && c.isConnected) { last = performance.now(); raf = requestAnimationFrame(tick) } };
  size(); if (level) { lv = want = H * 1.04; mode = 'full'; draw() }
  /* how full it is, 0 to 1. It never goes back down while someone is writing */
  T.set = k => { if (mode) return; if (k > T.to || !k) { T.to = k; want = k ? foot() * (.16 + .84 * k) : 0; run() } };
  T.tap = x => { if (calm.matches || mode) return; push(x, 26, 2); run() };
  T.drop = (x, y) => { if (calm.matches || mode || T.drops.length > 5) return; T.drops.push({ x, y, v: 0, s: 0, hit: 0 }); run() };
  T.surge = () => { if (calm.matches || mode) return; for (let i = 0; i < 5; i++) push(W * (i + .5) / 5, 90 + 40 * (i % 2), 4); run() };
  T.flood = () => new Promise(r => { mode = 'full'; size(); want = H * 1.06; K = 95; Q = 15; push(W * .15, 420, 7); push(W * .7, 300, 9); done = r; run() });
  T.swell = on => { mode = on ? 'swell' : 'full'; run() };
  T.ebb = () => new Promise(r => { mode = ''; size(); want = -8; K = 30; Q = 9.5; push(W * .2, 260, 8); push(W * .8, -200, 8); done = () => { c.remove(); r() }; run() });
  T.back = () => { mode = ''; K = 60; Q = 15; want = foot() * T.to; run() };
  return T }

/* where the last typed word sits, so its drop falls from the right place */
export function caret(t) { const m = document.createElement('div'), s = getComputedStyle(t); for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'paddingLeft', 'paddingRight', 'paddingTop', 'boxSizing']) m.style[p] = s[p]; m.style.cssText += `;position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;width:${t.clientWidth}px`; m.textContent = t.value.slice(0, t.selectionEnd); const e = document.createElement('span'); e.textContent = '\u200b'; m.append(e); t.parentNode.append(m); const x = e.offsetLeft, y = e.offsetTop + e.offsetHeight - t.scrollTop; m.remove(); return [t.offsetLeft + x, t.offsetTop + min(y, t.clientHeight)] }
