/* The clickable sample: the real brain, the new onboarding, and a stand-in for signing in. Nothing is kept between visits. */
import '../brain/board.css'; import '../brain/table.css'; import '../brain/nights.css'; import '../brain/flowing.css'; import '../brain/grow.css'; import '../app/app.css';
import { start as onboard } from './onboarding.js'; import { createScene } from './scene/scene.js'; import { signInSample } from './signin-sample.js'; import { playHook } from './hook/hook.js'; import './hook/hook.css'; import { dateOf, todayIso } from '../core/days.js';
const script = src => new Promise(r => { const s = document.createElement('script'); s.src = src; s.onload = s.onerror = r; document.head.append(s) });
const again = document.createElement('button'); again.type = 'button'; again.className = 'smp'; again.textContent = 'Start again'; again.onclick = () => location.reload();
again.style.cssText = 'position:fixed;z-index:45;left:clamp(48px,11vw,130px);top:14px;min-height:40px;padding:0 14px;border-radius:99px;background:rgba(9,46,35,.9);color:#F2FAF5;font:600 14px Inter,sans-serif;box-shadow:inset 0 0 0 1px rgba(226,245,235,.3)';
(async () => {
  document.body.classList.add('onb-on'); const today = todayIso(), rows = []; let B;
  const ready = (async () => { [B] = await Promise.all([import('../brain/app.js'), script('./brain-shape.js')]);
    const me = () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'me'; b.setAttribute('aria-label', 'Your account'); b.textContent = '•'; b.onclick = () => B.tell('Your account opens here in the real app.'); return b };
    await B.begin({ rows: [], start: dateOf(today), today: 0, avatar: me, onSave: (kind, data) => rows.push({ kind, data, night: 0 }), mark: null }); return B.behind })();
  const saved = async out => { rows.push(...out.history.map(r => ({ kind: r.kind, data: r.data, night: 0 }))); B.behind.hold(false); await B.refresh({ rows, start: dateOf(today), today: 0 }) };
  /* the sample plays the video every time, so it can be watched again. The real app calls playHook({ signedIn }) and shows it once */
  const hook = location.hash == '#no-video' || matchMedia('(prefers-reduced-motion:reduce)').matches ? null : () => playHook({ force: true, base: './hook/' });
  document.getElementById('ld')?.remove(); const out = await onboard({ createScene, ready, today, signIn: signInSample, saved, hook }); window.__out = out;
  if (out.account == 'back') B.tell('A returning student’s own brain opens here. This sample has an empty one.');
  document.body.append(again);
})();
