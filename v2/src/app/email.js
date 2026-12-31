/* Small helps with an email address. Nothing here is sent anywhere. */
const KNOWN = ['gmail.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'yahoo.com', 'yahoo.com.au', 'live.com.au', 'outlook.com.au', 'bigpond.com'];
/* one slip apart: a letter added, dropped, changed, or two swapped */
function near(a, b) { if (a == b || Math.abs(a.length - b.length) > 1) return false; let i = 0; while (a[i] == b[i]) i++; const A = a.slice(i), B = b.slice(i); return A.slice(1) == B.slice(1) || A == B.slice(1) || A.slice(1) == B || (A[0] == B[1] && A[1] == B[0] && A.slice(2) == B.slice(2)) }
/* "sam@gmial.com" gives "sam@gmail.com". School addresses, and real domains one letter from a big one, are left alone */
const REAL = ['mail.com', 'gmx.com', 'ymail.com', 'email.com', 'live.com'];
export function typo(v) { const m = /^(\S+)@([^\s@]+)$/.exec(String(v).trim()); if (!m) return null; const dom = m[2].toLowerCase(); if (KNOWN.includes(dom) || REAL.includes(dom) || dom.endsWith('.edu.au')) return null; const k = KNOWN.find(x => near(dom, x)); return k ? `${m[1]}@${k}` : null }
export function inbox(v) { const d = String(v).split('@').pop().toLowerCase(); return d == 'gmail.com' ? { name: 'Gmail', url: 'https://mail.google.com/' } : /^(outlook|hotmail|live)\./.test(d) ? { name: 'Outlook', url: 'https://outlook.live.com/mail/' } : null }
/* Google refuses to sign anyone in inside another app's built-in browser, so there we go straight to email */
export const inAppBrowser = ua => /FBAN|FBAV|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|Line\/|; wv\)/i.test(ua);
