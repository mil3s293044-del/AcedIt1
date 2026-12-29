/* The back of a card: the branches of the topic it belongs to. Every topic grows its own pattern from its number, so a card looks like it came from that neuron.
   Like any real card back it reads the same either way up, and either way round. Used by the table and by the big card moments. */
const { PI, sin, cos, min } = Math;
const rnd = s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9E3779B9 | 0, (s ^ (s >>> 13)) >>> 0) / 4294967296);
const cache = {};
/* one neuron in a 1000 by 1400 card: a list of [x0,y0,cx,cy,x1,y1,width] and where the branches end */
function grow(seed) { if (cache[seed]) return cache[seed]; const R = rnd(seed * 7919 + 101), L = [], ends = [], ok = (x, y) => x > 524 && x < 878 && y > 122 && y < 684;
  const go = (x, y, a, len, w, d) => { const b = a + (R() - .5) * .7, x1 = x + cos(b) * len, y1 = y + sin(b) * len; if (!ok(x1, y1)) { ends.push([x, y, w]); return } L.push([x, y, x + cos(a) * len * .5, y + sin(a) * len * .5, x1, y1, w]); if (d > 5 || w < 1.6) { ends.push([x1, y1, w]); return } const k = d < 1 || R() < .78 ? 2 : 1; for (let i = 0; i < k; i++) go(x1, y1, b + (k == 1 ? (R() - .5) * .5 : (i ? 1 : -1) * (.3 + R() * .4)), len * (.74 + R() * .2), w * (k == 1 ? .86 : .7), d + 1) };
  const lean = R() * .22; for (const [a, l, w] of [[-1.36 + lean * .6, 176, 17], [-.74 + lean, 142, 13], [-.2 + lean * .5, 112, 14]]) go(500 + cos(a) * 58, 700 + sin(a) * 58, a, l, w, 0);
  return cache[seed] = { L, ends } }
/* x is a 2D context already scaled so the card is 1000 by 1400. m draws the shine mask instead of the colours */
export function back(x, seed = 0, m) { const { L, ends } = grow(seed + 1), rr = (a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r) };
  if (!m) { x.fillStyle = '#FBFCFA'; x.fillRect(0, 0, 1000, 1400); const G = x.createRadialGradient(500, 700, 60, 500, 700, 820); G.addColorStop(0, '#12473F'); G.addColorStop(.45, '#0A2B28'); G.addColorStop(1, '#05161A'); x.fillStyle = G; rr(46, 46, 908, 1308, 44); x.fill() }
  x.save(); x.lineCap = 'round'; x.lineJoin = 'round'; rr(78, 78, 844, 1244, 26); x.strokeStyle = m ? '#6a6a6a' : 'rgba(150,232,210,.55)'; x.lineWidth = 5; x.stroke(); x.clip();
  for (let f = 0; f < 4; f++) { x.save(); x.translate(500, 700); x.scale(f & 1 ? -1 : 1, f & 2 ? -1 : 1); x.translate(-500, -700);
    const pass = (w, c) => { x.strokeStyle = c; for (const [a, b, c1, d, e, g, k] of L) { x.lineWidth = k * w[0] + w[1]; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(c1, d, e, g); x.stroke() } };
    if (!m) { pass([2.6, 14], 'rgba(70,214,180,.075)'); pass([1.5, 4], 'rgba(70,214,180,.13)') } pass([1, 0], m ? '#5a5a5a' : '#6FD9BF'); if (!m) pass([.34, 0], '#D9FFF3');
    for (const [a, b, k] of ends) { x.fillStyle = m ? '#8a8a8a' : '#C9FBEB'; x.beginPath(); x.arc(a, b, 5 + min(4, k), 0, 7); x.fill() } x.restore() }
  if (!m) { const G = x.createRadialGradient(500, 700, 0, 500, 700, 190); G.addColorStop(0, 'rgba(190,255,236,.75)'); G.addColorStop(.36, 'rgba(90,220,188,.4)'); G.addColorStop(1, 'rgba(60,200,170,0)'); x.fillStyle = G; x.fillRect(280, 480, 440, 440) }
  const C = x.createRadialGradient(500, 690, 0, 500, 700, 86); if (m) x.fillStyle = '#7a7a7a'; else { C.addColorStop(0, '#FFFFFF'); C.addColorStop(.42, '#CFFBEC'); C.addColorStop(1, '#6FD9BF'); x.fillStyle = C } x.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * 2 * PI, r = 58 + 10 * cos(a * 6 + PI); x.lineTo(500 + cos(a) * r, 700 + sin(a) * r) } x.fill(); x.restore() }
