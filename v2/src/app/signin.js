/* Signing in: one white card in front of the brain. It turns over to open, and goes home into the brain once you're in.
   signIn(account, { heading, line }) finishes with the student. Onboarding calls it with its own words. */
import { back } from '../brain/cardback.js';
import { typo, inbox, inAppBrowser } from './email.js';

const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const SPADE = '<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" d="M32 6C32 6 5 26 5 37C5 45 11 50.5 18 50.5C23.5 50.5 28 47.5 30 43.5C29.5 50 26 55.5 19.5 60L44.5 60C38 55.5 34.5 50 34 43.5C36 47.5 40.5 50.5 46 50.5C53 50.5 59 45 59 37C59 26 32 6 32 6Z"/></svg>';
/* Google's own mark, in Google's own colours, as their button rules ask */
const G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
const WAIT = 60;                                   // Supabase sends one address one email a minute
const WAY = 'acedit2:way', still = () => matchMedia('(prefers-reduced-motion:reduce)').matches, pause = ms => new Promise(r => setTimeout(r, ms));
const store = { get(k) { try { return localStorage.getItem(k) } catch { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch { /* storage is off */ } } };

/* the brain, and one card in front of it */
function table() {
  document.getElementById('boot')?.remove(); document.querySelector('.door')?.remove();
  const d = document.createElement('div'); d.className = 'door in';
  d.innerHTML = `<div class="scene" aria-hidden="true"><i class="home"></i></div><span class="wm">${SPADE}Acedit</span><main class="deal"><div class="turn"><div class="face"></div><canvas class="bk" width="500" height="700" aria-hidden="true"></canvas></div></main>`;
  document.body.append(d); const x = d.querySelector('canvas').getContext('2d'); x.beginPath(); x.roundRect(0, 0, 500, 700, 32); x.clip(); x.scale(.5, .5); back(x, 3);
  const face = d.querySelector('.face'), $ = s => face.querySelector(s);
  return { d, $, up: () => d.classList.add('up'),
    fill(html, first) { face.innerHTML = html + '<p class="err" role="alert"></p>'; if (!first && !still()) face.animate([{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.22,1,.36,1)' }) },
    err(t) { $('.err').textContent = t; if (t && !still()) face.animate([{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], 260) },
    async busy(f) { const b = [...face.querySelectorAll('button,input')]; b.forEach(e => { e.disabled = true }); $('.err').textContent = ''; try { return await f() } finally { b.forEach(e => { if (e.isConnected) e.disabled = false }) } },
    /* face down, then into the brain, which answers with a light */
    async home() { const c = d.querySelector('.turn').getBoundingClientRect(), h = d.querySelector('.home').getBoundingClientRect(); d.style.setProperty('--dx', h.x + h.width / 2 - c.x - c.width / 2 + 'px'); d.style.setProperty('--dy', h.y + h.height / 2 - c.y - c.height / 2 + 'px'); d.classList.add('gone'); await pause(still() ? 150 : 900) },
    shut() { d.classList.add('bye'); setTimeout(() => d.remove(), 400) } } }

const why = e => /captcha/i.test(e.message + e.code) ? 'We couldn’t check you’re a person. Refresh the page and try again.' : /rate|limit|seconds/i.test(e.message) || e.status == 429 ? 'Too many tries just now. Wait a minute, then try again.' : /not authorized/i.test(e.message) ? 'Sign-in emails aren’t open to everyone yet, so this address can’t get one.' : /fetch|network/i.test(e.message) ? 'No connection. Check it, then try again.' : null;

export async function signIn(account, { heading, line } = {}) {
  const t = table(), { $ } = t, was = store.get(WAY);
  /* an old, used or stopped sign-in brings you back here with this in the address */
  const stale = /[?&#](code|error)=/.test(location.search + location.hash); if (stale) history.replaceState(null, '', location.pathname);
  const google = !inAppBrowser(navigator.userAgent) && await (account.hasGoogle?.() ?? true);
  let email = '', sentTo = '', sentAt = 0, clock; heading ||= was ? 'Welcome back' : 'Watch what you know light up'; line ||= was ? 'Sign in and your brain is as you left it.' : 'Sign in and it’s saved to you, on any device.';

  return new Promise(done => {
    const finish = async (u, how) => { clearInterval(clock); store.set(WAY, how); await t.home(); t.shut(); done(u) };
    const send = async () => { await account.sendCode(email, $('.cap')); sentAt = Date.now(); sentTo = email };

    const first = opening => { clearInterval(clock);
      t.fill(`<h1>${esc(heading)}</h1><p>${esc(line)}</p>${google ? `<button type="button" class="ggl">${G}<span>Continue with Google</span>${was == 'google' ? '<small>Last used</small>' : ''}</button><div class="or"><span>or</span></div>` : ''}
        <form novalidate><label for="em">Email</label><input id="em" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="you@example.com"><button type="button" class="fixit" hidden></button><div class="cap"></div><button class="go">Email me a code</button></form><p class="tiny">No password to remember. New here? This makes your account.</p>`, opening);
      const em = $('#em'), fix = $('.fixit'); em.value = email;
      const check = () => { const better = typo(em.value); fix.hidden = !better; if (better) { fix.textContent = `Did you mean ${better}?`; fix.onclick = () => { em.value = better; fix.hidden = true; em.focus() } } }; em.onblur = check; em.oninput = () => { if (!fix.hidden) check() };
      if (google) $('.ggl').onclick = () => t.busy(async () => { try { store.set(WAY, 'google'); await account.google(); await pause(4000) } catch (x) { t.err(why(x) || 'Google didn’t open. Try again, or use your email.') } });
      $('form').onsubmit = e => { e.preventDefault(); email = em.value.trim(); if (!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)) { t.err('That doesn’t look like a full email address yet.'); return em.focus() }
        if (email == sentTo && Date.now() - sentAt < WAIT * 1000) return code();   // theirs is already on its way
        t.busy(async () => { try { await send() } catch (x) { return t.err(why(x) || 'That email didn’t work. Check it and try again.') } code() }) } };

    const code = () => { const box = inbox(email);
      t.fill(`<h1>Check your email</h1><p>We sent it to <b>${esc(email)}</b>. Type the code from it here. If it only has a link, open that in this browser.</p>
        <form novalidate><label for="cd">Code</label><input id="cd" class="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10"><div class="cap"></div><button class="go">Sign in</button></form>
        ${box ? `<a class="alt" href="${box.url}" target="_blank" rel="noopener noreferrer">Open ${box.name}</a>` : ''}<div class="two"><button type="button" class="alt again"></button><button type="button" class="alt other">Change email</button></div><p class="tiny">Nothing yet? Look in spam or junk.</p>`);
      const cd = $('#cd'), again = $('.again'); cd.focus(); $('.other').onclick = () => { first(); $('#em').focus() };
      const tick = () => { const left = Math.ceil(WAIT - (Date.now() - sentAt) / 1000), on = left <= 0; again.classList.toggle('off', !on); again.setAttribute('aria-disabled', !on); again.textContent = on ? 'Send a new one' : `New one in ${left}s` }; clearInterval(clock); clock = setInterval(tick, 1000); tick();
      again.onclick = () => { if (again.classList.contains('off')) return; t.busy(async () => { try { await send(); cd.value = ''; t.err('Sent. Use the newest one.') } catch (x) { t.err(why(x) || 'That didn’t send. Try again in a minute.') } }).then(() => { tick(); cd.focus() }) };
      let len = 0; cd.oninput = () => { const v = cd.value = cd.value.replace(/\D/g, ''), whole = v.length - len >= 6; len = v.length; if (whole) $('form').requestSubmit() };   // pasted or filled in by the phone
      $('form').onsubmit = e => { e.preventDefault(); if (cd.value.length < 6) return t.err('The code is at least 6 numbers long.');
        t.busy(async () => { try { return await account.useCode(email, cd.value) } catch (x) { t.err(why(x) || 'That code didn’t work, or it’s too old. Check it, or send a new one.') } }).then(u => u ? finish(u, 'email') : cd.select()) } };

    first(true); if (stale) t.err('That sign-in didn’t finish. An email link works once, in the browser you asked from. Try again here.'); requestAnimationFrame(t.up);
  }) }

/* Only for an account with no age on it, when onboarding didn't ask. 12 means 12 or under, 18 means 18 or over. */
export function askAge(save) {
  const t = table(), { $ } = t;
  return new Promise(done => { t.fill(`<h1>How old are you?</h1><p>We ask everyone once, before anything is saved.</p><div class="ages">${[12, 13, 14, 15, 16, 17, 18].map(a => `<button type="button" value="${a}">${a == 12 ? '12 or under' : a == 18 ? '18 or over' : a}</button>`).join('')}</div>`, true);
    $('.ages').onclick = e => { const a = +e.target.value; if (!a) return; t.busy(async () => { try { return await save(a) } catch (x) { t.err(why(x) || 'That didn’t save. Try again.') } }).then(async r => { if (!r) return; if (r == 'ok') await t.home(); t.shut(); done(r) }) };
    requestAnimationFrame(t.up) }) }
