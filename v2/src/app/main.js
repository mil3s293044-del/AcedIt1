/* Acedit v2. Sign in, load the student's history, then hand over to the brain. */
import '../brain/board.css'; import '../brain/table.css'; import '../brain/nights.css'; import '../brain/flowing.css'; import '../brain/grow.css'; import './app.css';
import * as account from './account.js'; import { createHistory } from './history.js'; import { signIn, sheet, blocked } from './screens.js'; import { dateOf, todayIso } from '../core/days.js';
const script = src => new Promise(r => { const s = document.createElement('script'); s.src = src; s.onload = s.onerror = r; document.head.append(s) });

async function start() {
  if (!account.isSetUp && !import.meta.env.DEV) return blocked('Acedit isn’t connected yet', 'The sign-in settings are missing from this copy of the site.');
  let user = null;
  if (account.isSetUp) { user = await account.current(); if (!user) user = await signIn(account) }
  const h = createHistory({ who: user ? user.id : 'this-browser', remote: user ? account.remote : null, onState: s => { if (s == 'waiting') brain?.tell('No connection. Your work is kept on this device and will save when you’re back.'); if (s == 'signedout') brain?.tell('Sign in again so your work can save.') } });
  let brain = null, today = todayIso(), late = false; const args = () => { const { start, rows, today: now } = h.replay(today); return { start: dateOf(start), rows, today: now } };
  const load = Promise.all([import('../brain/app.js'), script('/brain-shape.js')]);
  /* what's on this device is enough to open. The account gets a moment to answer first, and catches up after if it's slow */
  const pulled = h.pull().catch(() => { late = true; return false });
  await Promise.race([pulled, new Promise(r => setTimeout(() => { late = true; r() }, 6000))]);
  h.sync(); const [B] = await load; brain = B; const name = user && (user.user_metadata?.full_name || user.email) || '';
  const me = () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'me'; b.setAttribute('aria-label', 'Your account'); b.textContent = (name[0] || '•').toUpperCase(); b.onclick = () => sheet({ name, email: user?.email, h, account: user && account }); return b };
  /* the day a night belongs to is the day it began, so a session finished after midnight still counts for that night */
  const first = args(); await B.begin({ ...first, avatar: me, onSave: (kind, data) => h.add(kind, data, today), mark: user && account.mark });
  document.getElementById('boot')?.remove(); if (late) pulled.then(any => any && look(true));

  /* a new day, or something saved on another device. It waits until nobody is in the middle of anything */
  let owed = false, looking = false; async function look(fresh) { owed ||= !!fresh; const day = todayIso(), newDay = day > today; if (looking || !(newDay || owed) || !B.quietNow()) return; looking = true; const was = today; if (newDay) today = day; try { if (await B.refresh({ ...args(), newDay })) owed = false; else today = was } finally { looking = false } }
  const back = async () => { if (document.hidden) return; look(); h.sync(); try { if (await h.pull()) look(true) } catch { /* it tries again next time */ } };
  document.addEventListener('visibilitychange', back); addEventListener('online', back); setInterval(() => { look(); if (h.waiting) h.sync() }, 30000);
  if (user) account.onSignedOut(() => location.reload());
}
start().catch(e => { console.error(e); blocked('That didn’t load', 'Check your connection, then try again.', true) });
