/* Runs the camera and keeps the names (real buttons) sitting on what the canvas draws. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { aims, boxFor, place } from './layout.js';
import { between, EASE, msFor, MS, openness, viewFrom } from './camera.js';
import { burstColour, createLook } from './look.js';

const calmQ = matchMedia('(prefers-reduced-motion: reduce)');
const PAD = 1.06, unitNo = v => +v.split(':')[1] || 0;
/* insets: the part of the screen covered by the top bar and the dock, so things sit in the free part */
export function Scene({ tree, focus, insets, covered, onOpen, onOut, onMore, onArrive, skip, shown }) {
  const wrap = useRef(), canvas = useRef(), live = useRef({ cam: null, move: null, light: new Map(), bursts: [], hot: null, yaw: -.4, pitch: 0, drag: null, look: undefined }), [size, setSize] = useState(null);
  const box = useMemo(() => size && boxFor(size.w - insets.right - 24, size.h - insets.top - insets.bottom), [size, insets.top, insets.bottom, insets.right]);
  const world = useMemo(() => { if (!box) return null; const root = place(tree, box); return { root, aim: aims(root) }; }, [tree, box]);
  const here = world?.aim.get(focus) || world?.aim.get('brain');
  const [leaving, setLeaving] = useState(null), last = useRef(null);

  useLayoutEffect(() => { const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height })); ro.observe(wrap.current); return () => ro.disconnect(); }, []);

  // aim the camera. Only a new level is a journey; a new size or a new item just settles
  useLayoutEffect(() => {
    if (!here) return; const L = live.current, to = { c: here.c, r: here.r * PAD }, moved = last.current && last.current !== here.node.key;
    if (moved) { setLeaving(last.current); wrap.current.dataset.moving = '1'; } last.current = here.node.key;
    if (!L.cam) { L.cam = to; return; }
    if (calmQ.matches) { L.cam = to; L.move = null; if (moved) canvas.current.animate([{ opacity: 0 }, { opacity: 1 }], MS.still); L.arrive = moved; }
    else L.move = { from: L.cam, to, at: null, ms: moved ? msFor(L.cam, to) : 300, moved };
  }, [here?.c.join(), here?.r, here?.node.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (skip && live.current.move) live.current.move.ms = 1; }, [skip]);
  // showing another unit changes what is here without going anywhere
  const was = useRef(shown); useEffect(() => { const w = was.current; was.current = shown; if (w && shown && w !== shown && w.split(':')[0] === shown.split(':')[0]) wrap.current.animate(calmQ.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: `translateX(${unitNo(shown) > unitNo(w) ? 34 : -34}px)` }, { opacity: 1, transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.22,1,.36,1)' }); }, [shown]);
  const arrive = useRef(onArrive); arrive.current = onArrive;

  // the shape takes a moment to make, so the names are up first and the brain fades in behind them
  useEffect(() => {
    if (!world) return; const L = live.current; if (L.look !== undefined) { L.look?.setTree(world.root); return; }
    const t = setTimeout(() => { L.look = createLook(canvas.current, Math.min(innerWidth, innerHeight) < 700); L.look?.setTree(world.root); }, 30); return () => clearTimeout(t);
  }, [world]);

  useEffect(() => {
    if (!world || covered) return; let id, prev = performance.now(), drawn = 0, slow = 0; const L = live.current, { w, h } = size;
    const mid = [(w - insets.right) / 2, insets.top + (h - insets.top - insets.bottom) / 2]; L.dpr ??= Math.min(devicePixelRatio || 1, 2);
    const spread = 1 / Math.max(box.hx, box.hy, 1.15) * .72, seen = new Map(), path = new Set(); for (const k of [focus, leaving]) for (let a = world.aim.get(k); a; a = world.aim.get(a.parent)) path.add(a.node.key);
    const frame = now => {
      id = requestAnimationFrame(frame); if (document.hidden) { prev = now; return; }
      // full speed while something travels, half speed while it only breathes
      const busy = L.move || L.drag || L.bursts.length || L.easing || Math.abs(L.yaw) > .01; if (!busy && now - drawn < 30) return; drawn = now;
      const gap = now - prev, dt = Math.min(60, gap); prev = now; let done = L.arrive; L.arrive = false; L.easing = false;
      if (busy && gap > 34) slow++; else slow = Math.max(0, slow - .5); if (slow > 50 && L.dpr > 1) { L.dpr = 1; slow = 0; }
      if (L.move) { const m = L.move; m.at ??= now; const t = Math.min(1, (now - m.at) / m.ms); L.cam = between(m.from, m.to, EASE(t)); if (t >= 1) { L.move = null; done = m.moved; } }
      if (!L.drag) { L.yaw *= Math.exp(-dt / 900); L.pitch *= Math.exp(-dt / 900); }
      const calm = calmQ.matches, s = calm ? 0 : now / 1000, cam = L.cam, view = viewFrom(cam, { w, h, mid, px: box.px }, (calm ? 0 : L.yaw) + .09 * Math.sin(s * .31), (calm ? 0 : L.pitch) + .05 * Math.sin(s * .23 + 1)), at = new Map();
      // something out of sight is not new when it comes into view
      const glow = n => { const l = n.light ** .8; return n.tone === 'gold' ? [l, 0] : [0, l]; }, know = n => { if (!L.light.has(n.key)) L.light.set(n.key, glow(n)); n.kids.forEach(know); };
      const walk = (n, c, r, alpha) => {
        const open = n.kind === 'brain' ? 1 : openness(cam, c, r), goal = glow(n), had = L.light.get(n.key), was = had || (L.settled ? [0, 0] : goal);
        const lit = calm ? goal : was.map((v, i) => Math.abs(goal[i] - v) < .004 ? goal[i] : v + (goal[i] - v) * (1 - Math.exp(-dt / 280))); if (lit[0] !== goal[0] || lit[1] !== goal[1]) L.easing = true; L.light.set(n.key, lit);
        if (!calm && L.settled && (!had || (goal[0] + goal[1] > was[0] + was[1] + .3 && seen.get(n.key) !== n.light))) { seen.set(n.key, n.light); L.bursts.push({ c, r: r * (n.kind === 'idea' ? 1.3 : .45), k: burstColour(goal), t: now + (n.kind === 'idea' ? L.bursts.length * 180 : 60) }); }
        const it = { node: n, c, r, open, alpha, lit, hot: L.hot === n.key, k: spread + (1 - spread) * open, kids: [] }; let most = 0;
        const raw = n.kids.filter(k => !k.tucked || n.kind === 'brain' || path.has(k.key) || know(k)).map(k => { const p = [k.lx, k.ly, k.lz].map((v, i) => c[i] + v * r * it.k), o = openness(cam, p, k.lr * r); most = Math.max(most, o); return [k, p, o]; });
        // seen from outside, a SAC shows its topics as small lights; a subject or topic keeps its contents to itself
        for (const [k, p, o] of raw) it.kids.push(walk(k, p, k.lr * r * (.62 + .38 * open), alpha * (n.kind === 'sac' ? Math.max(open, .85) : open) * (1 - (most - o))));
        it.shell = alpha * (1 - most); at.set(n.key, it); return it;
      };
      const root = walk(world.root, [0, 0, 0], 1, 1); L.settled = true; L.bursts = L.bursts.filter(b => now - b.t < 900);
      L.look?.draw({ w, h, dpr: L.dpr, view, cam, t: now, calm, root, bursts: L.bursts, moving: !!L.move });
      for (const el of wrap.current.querySelectorAll('[data-key]')) {
        const it = at.get(el.dataset.key), p = at.get(el.dataset.in); let q, r, a = 0;
        if (it) { q = view.at(it.c); r = Math.max(22, it.r * q.k * (it.node.kind === 'subject' ? .8 : it.node.kind === 'topic' ? .7 : 1)); a = p ? it.alpha * p.open * (1 - it.open) : 0; }
        else if (p && el.classList.contains('more')) { const m = world.aim.get(el.dataset.in).node.moreAt; if (!m) continue; q = view.at([p.c[0] + m[0] * p.r, p.c[1] + m[1] * p.r, p.c[2] + (m[2] || 0) * p.r]); r = 30; a = p.open; } else continue;
        el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; el.style.setProperty('--r', `${r.toFixed(1)}px`); el.style.opacity = a.toFixed(3);
        const text = el.firstElementChild, half = text.offsetWidth / 2; text.style.marginLeft = `${(Math.min(Math.max(q.x, half + 10), Math.max(half + 10, w - insets.right - half - 10)) - q.x).toFixed(1)}px`;
      }
      if (done) { delete wrap.current.dataset.moving; setLeaving(null); arrive.current?.(); }
    };
    id = requestAnimationFrame(frame); return () => cancelAnimationFrame(id);
  }, [world, covered, focus, leaving, size, box, insets.top, insets.bottom, insets.right]);

  // pinch in on a phone, or on a trackpad, is one step back out
  useEffect(() => {
    const el = wrap.current, pts = new Map(); let start = 0, spent = false, idle;
    const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const down = e => { if (e.isPrimary && !e.target.closest('button')) { live.current.drag = { x: e.clientX, y: e.clientY, yaw: live.current.yaw, pitch: live.current.pitch }; live.current.dragged = false; } if (pts.size) live.current.drag = null; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { start = dist(); spent = false; } };
    const move = e => { if (!pts.has(e.pointerId)) return; const L = live.current, d = L.drag; if (d) { const x = e.clientX - d.x, y = e.clientY - d.y; if (Math.hypot(x, y) > 6) L.dragged = true; if (L.dragged) { L.yaw = Math.max(-.9, Math.min(.9, d.yaw + x * .005)); L.pitch = Math.max(-.5, Math.min(.5, d.pitch + y * .004)); } } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2 && !spent && dist() < start * .72) { spent = true; out.current?.(); } };
    const lift = e => { pts.delete(e.pointerId); live.current.drag = null; };
    const wheel = e => { if (!e.ctrlKey) return; e.preventDefault(); clearTimeout(idle); idle = setTimeout(() => { spent = false; }, 220); if (!spent && e.deltaY > 0) { spent = true; out.current?.(); } };
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', lift); addEventListener('pointercancel', lift); el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', lift); removeEventListener('pointercancel', lift); el.removeEventListener('wheel', wheel); clearTimeout(idle); };
  }, []);
  const out = useRef(onOut); out.current = onOut;

  const names = (at, gone) => at && <>
    {at.node.kids.filter(k => !k.tucked).map(k => <button key={k.key} type="button" className={`node ${k.kind} ${k.kind === 'idea' && k.ly > .1 ? 'up' : ''}`} data-key={k.key} data-in={at.node.key} style={{ '--w': `${Math.max(96, Math.min(k.kind === 'idea' ? 190 : 150, k.cw * box.px - 8))}px`, opacity: 0 }}
      disabled={gone} aria-hidden={gone || undefined} onPointerEnter={() => { live.current.hot = k.key; }} onPointerLeave={() => { live.current.hot = null; }} onClick={() => onOpen(k)}>
      <span className="node-text"><b>{k.name}</b>{k.detail && <small className={k.fading && (k.kind === 'topic' || k.kind === 'idea') ? 'fading' : ''}>{k.detail}</small>}{k.next && <small className="sr">Up next</small>}</span></button>)}
    {at.node.moreAt && !gone && <button type="button" className="node more" data-key={`more:${at.node.key}`} data-in={at.node.key} style={{ '--w': '110px', opacity: 0 }} onClick={onMore}><span className="node-text"><b>{at.node.hidden} more</b></span></button>}
  </>;
  const prevAt = leaving && leaving !== here?.node.key ? world?.aim.get(leaving) : null;
  return <div className={`scene ${tree.kids.length > 4 && box?.px < 190 ? 'tight' : ''}`} ref={wrap} onClick={e => { if (live.current.dragged) { live.current.dragged = false; return; } if (e.target === wrap.current || e.target === canvas.current) onOut?.(); }}>
    <canvas ref={canvas} aria-hidden="true" />{names(prevAt, true)}{names(here, false)}
  </div>;
}
