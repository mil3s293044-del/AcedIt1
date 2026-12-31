/* The first-visit video.

     import { playHook } from './hook/hook.js'      // and hook.css
     await playHook({ signedIn })                   // then show the first screen

   Resolves with 'ended', 'skipped' or 'none' (nothing was shown). It resolves as the video
   starts to fade, so whatever is behind it should already be drawn: the last picture is one
   pale spark in the exact centre on #010403.

   It never shows to someone signed in, twice on one device, with reduced motion on, with
   data saver on, or when the video is too slow to start.                                   */
const KEY = 'acedit2:hook'
const ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.3a8 8 0 0 1 0 11.4"/></svg>'
const OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>'
const WORDS = 'You read the page. Then again. And again. By morning, it’s gone. So close the page. Remember. Again. Again. Again. It starts to stay. You were never bad at this. Nobody showed you how. Night after night, until it’s yours. It starts with one.'
const DROP = 4.8, CUT = 17.6   // seconds: the first big hit, and the cut to one light

const seen = () => { try { return !!localStorage.getItem(KEY) } catch { return false } }
const mark = () => { try { localStorage.setItem(KEY, new Date().toISOString()) } catch { /* private window: it may play again */ } }
const mq = q => { try { return matchMedia(q).matches } catch { return false } }

export const shouldPlay = ({ signedIn = false } = {}) => !signedIn && !seen() && !mq('(prefers-reduced-motion: reduce)') && !navigator.connection?.saveData

export function playHook({ signedIn = false, force = false, host = document.body, base = new URL('./', import.meta.url).href, wait = 5000 } = {}) {
  if (!force && !shouldPlay({ signedIn })) return Promise.resolve('none')
  return new Promise(resolve => {
    const size = () => host === document.body ? [innerWidth, innerHeight] : [host.clientWidth, host.clientHeight]
    const tall = () => { const [w, h] = size(); return w / h < .86 }
    const el = document.createElement('div'), v = document.createElement('video'), skip = document.createElement('button'), snd = document.createElement('button'), words = document.createElement('p')
    el.className = 'hook'; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Welcome video, 22 seconds')
    if (host !== document.body) el.style.position = 'absolute'
    words.className = 'hook-words'; words.textContent = WORDS
    skip.className = 'hook-skip'; skip.type = 'button'; skip.textContent = 'Skip'
    snd.className = 'hook-sound'; snd.type = 'button'
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.disablePictureInPicture = true; v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1
    v.src = base + (tall() ? 'hook-phone.mp4' : 'hook-laptop.mp4')
    el.append(v, words, snd, skip)
    const back = document.activeElement
    let over = false, started = false, timer = 0

    /* Fill the screen, but never crop more than 4% off either side: words live there. */
    const fit = () => { const [w, h] = size(), a = v.videoWidth ? v.videoWidth / v.videoHeight : tall() ? .5 : 16 / 9, vw = Math.min(Math.max(w, h * a), w / .92); v.style.width = vw + 'px'; v.style.height = vw / a + 'px' }
    const label = () => { const on = !v.muted; snd.classList.toggle('on', on); snd.innerHTML = on ? ON : OFF + '<span></span>'; if (!on) snd.lastChild.textContent = el.classList.contains('big') ? 'Play with sound' : 'Tap for sound'; snd.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on') }

    const done = how => {
      if (over) return; over = true; clearTimeout(timer)
      removeEventListener('resize', fit); document.removeEventListener('keydown', keys, true); document.removeEventListener('visibilitychange', hide)
      if (how !== 'none') mark()
      const from = v.volume, t0 = performance.now(), quiet = () => { const k = Math.min(1, (performance.now() - t0) / 350); try { v.volume = from * (1 - k) } catch { /* iOS */ } if (k < 1) setTimeout(quiet, 30); else v.pause() }
      quiet(); el.classList.add('out')
      setTimeout(() => { el.remove(); v.removeAttribute('src'); v.load() }, 750)
      if (back && back !== document.body && back.isConnected) back.focus({ preventScroll: true })
      resolve(how)
    }
    const keys = e => {
      if (e.key === 'Escape') { e.preventDefault(); done('skipped') }
      if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === skip && !el.classList.contains('end') ? snd : skip).focus() }
    }
    const hide = () => { if (!started) return; document.hidden ? v.pause() : v.play().catch(() => {}) }
    const loud = () => {
      const big = el.classList.contains('big'); if (!v.muted && !big) { v.muted = true; return label() }
      v.muted = false; v.volume = 1; el.classList.remove('big')
      if (v.currentTime < DROP) v.currentTime = 0   // early enough to hear the whole thing
      v.play().then(label, () => { v.muted = true; label() }); label()
    }

    skip.onclick = () => done('skipped'); snd.onclick = loud
    v.onloadedmetadata = fit; v.onended = () => done('ended'); v.onerror = () => done('none')
    v.onplaying = () => { started = true; clearTimeout(timer); mark() }
    v.ontimeupdate = () => el.classList.toggle('end', v.currentTime > CUT && !el.classList.contains('big'))
    addEventListener('resize', fit); document.addEventListener('keydown', keys, true); document.addEventListener('visibilitychange', hide)
    timer = setTimeout(() => { if (!started && !el.classList.contains('big')) done('none') }, wait)
    label(); fit(); host.append(el); el.focus({ preventScroll: true })
    v.play().catch(e => { if (over || e?.name !== 'NotAllowedError') return; clearTimeout(timer); el.classList.add('big'); label() })   // low power mode: ask for a tap
  })
}
