/* A stand-in for signIn(account, { heading, line }) in the clickable sample. Nothing typed here is sent or kept. */
export const signInSample = (box, { heading, line }) => new Promise(done => {
  const put = h => { box.innerHTML = `<section class="osi">${h}<p class="err" role="alert"></p></section>`; const t = box.querySelector('h1'); t.tabIndex = -1; t.focus({ preventScroll: true }) }, $ = q => box.querySelector(q);
  const first = () => { put(`<h1>${heading}</h1><p>${line}</p><button type="button" class="gg">Continue with Google</button><p class="or">or</p><form novalidate><label class="vh" for="em">Email</label><input id="em" type="email" autocomplete="off" placeholder="you@example.com"><button class="go">Email me a code</button></form><p class="sm">Sample only. Nothing you type here is sent.</p>`);
    $('.gg').onclick = () => done(true); $('form').onsubmit = e => { e.preventDefault(); /^\S+@\S+\.\S+$/.test($('#em').value.trim()) ? code() : $('.err').textContent = 'Type an email address to carry on. Any will do in this sample.' } };
  const code = () => { put('<h1>Check your email</h1><p>Type the 6-digit code we sent you. No password to remember.</p><form novalidate><label class="vh" for="cd">Code</label><input id="cd" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="123456"><button class="go">Sign in</button></form><button type="button" class="alt">Use a different email</button><p class="sm">Sample only. Any six digits work.</p>');
    $('.alt').onclick = first; $('form').onsubmit = e => { e.preventDefault(); /^\d{6}$/.test($('#cd').value.trim()) ? done(true) : $('.err').textContent = 'That needs six digits.' } };
  first();
});
