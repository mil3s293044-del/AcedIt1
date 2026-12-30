/* Pictures for the lessons, all in the idea cards' line style. viewBox 0 0 480 320. Each one is a function so a step can change one thing at a time. */
const g = (x, y, s, i, r = 0, c = '') => `<g class="${c}" transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${i}</g>`;
const BODY = 'M-92 10C-104 -30 -70 -48 -44 -48L-30 -48L-30 -14L0 4L30 -14L30 -48L44 -48C70 -48 104 -30 92 10C82 54 -82 54 -92 10Z', WARP = 'M-92 14C-112 -22 -74 -52 -50 -38C-34 -28 -42 -10 -24 -6C-6 -2 2 -24 20 -22C40 -20 38 -46 60 -42C94 -36 106 -12 92 14C80 54 -80 54 -92 14Z', SIDE = 'M-92 10C-104 -30 -70 -48 -44 -48L-30 -48L-30 -14L0 4L30 -14L30 -48L44 -48C70 -48 104 -30 92 10C88 30 66 38 44 41L30 24L14 43C-40 47 -84 40 -92 10Z', SHUT = 'M-92 10C-104 -30 -70 -48 -44 -48L-14 -46L-12 -18L4 -6L16 -20L16 -46L44 -48C70 -48 104 -30 92 10C88 30 66 38 44 41L30 24L14 43C-40 47 -84 40 -92 10Z';
export const SUBP = 'M-28 -50L28 -50L28 -15L0 2L-28 -15Z';
const enz = (x, y, s = 1, p = BODY) => g(x, y, s, `<path class="bd" d="${p}"/>`), sub = (x, y, s = 1, c = 'sb', r = 0) => g(x, y, s, `<path class="${c}" d="${SUBP}"/>`, r), ball = (x, y, r = 24, c = 'gd') => `<circle class="${c}" cx="${x}" cy="${y}" r="${r}"/>`;
const tx = (t, x, y, c = '') => `<text class="t ${c}" x="${x}" y="${y}">${t}</text>`, tl = (t, x, y, c = '') => `<text class="${c}" x="${x}" y="${y}">${t}</text>`, ptr = (x, y, a, b) => `<path class="pt" d="M${x} ${y}L${a} ${b}"/><circle class="pd" cx="${a}" cy="${b}" r="4"/>`, arr = (x, y, a, b, c = 'ln') => { const t = Math.atan2(b - y, a - x), q = (d) => `${(a - 13 * Math.cos(t + d)).toFixed(1)} ${(b - 13 * Math.sin(t + d)).toFixed(1)}`; return `<path class="${c}" d="M${x} ${y}L${a} ${b}M${q(.5)}L${a} ${b}L${q(-.5)}"/>` };
const halfL = 'M-28 -50L-3 -50L-3 0L-28 -15Z', halfR = 'M28 -50L3 -50L3 0L28 -15Z', prod = (x, y, s = 1, d = 16) => g(x - d, y, s, `<path class="sb" d="${halfL}"/>`, -8) + g(x + d, y, s, `<path class="sb" d="${halfR}"/>`, 8);
/* inhibitors: comp has the substrate's shape, other has its own shape and its own spot */
const comp = (x, y, s = 1, r = 0) => g(x, y, s, `<path class="dk" d="${SUBP}"/><path class="xx" d="M-11 -40L11 -18M11 -40L-11 -18"/>`, r), other = (x, y, s = 1, r = 0) => g(x, y, s, '<path class="dk" d="M-15 18L0 -2L15 18Z"/>', r);
/* graphs. f: x 0..1 to y 0..1 */
const X0 = 74, Y0 = 256, GW = 372, GH = 206, gx = u => X0 + u * GW, gy = v => Y0 - v * GH;
const line = (f, a = 0, b = 1) => { let d = ''; for (let i = 0; i <= 70; i++) { const u = a + (b - a) * i / 70; d += (i ? 'L' : 'M') + gx(u).toFixed(1) + ' ' + gy(f(u)).toFixed(1) } return d };
const axes = (x, y, ticks = []) => `<path class="ax2" d="M${X0} 34V${Y0}H${X0 + GW}"/><text class="t" x="${X0 + GW / 2}" y="306">${x}</text><text class="t" transform="translate(24 ${Y0 - GH / 2}) rotate(-90)">${y}</text>${ticks.map(([u, t]) => `<path class="ax2" d="M${gx(u)} ${Y0}v6"/><text class="t sm" x="${gx(u)}" y="${Y0 + 24}">${t}</text>`).join('')}`;
const cv = (f, c = 'cv', a, b) => `<path class="${c}" pathLength="1" d="${line(f, a, b)}"/>`, dot = (f, u, c = 'gd') => `<circle class="${c} pop" cx="${gx(u)}" cy="${gy(f(u))}" r="8"/>`, band = (a, b) => `<rect class="bnd" x="${gx(a)}" y="34" width="${(b - a) * GW}" height="${Y0 - 34}"/>`;
const temp = u => u < .5 ? .06 + .84 * Math.sin(u / .5 * Math.PI / 2) ** 2.1 : Math.max(.02, .90 * Math.cos(Math.min(1, (u - .5) / .23) * Math.PI / 2) ** 1.1), bell = (c, w) => u => .9 * Math.exp(-(((u - c) / w) ** 2)), sat = (m, k) => u => m * (1 - Math.exp(-u / k));
const hill = h => u => u < .2 ? .34 : u > .82 ? .14 : u < .5 ? .34 + (h - .34) * (.5 - .5 * Math.cos((u - .2) / .3 * Math.PI)) : .14 + (h - .14) * (.5 + .5 * Math.cos((u - .5) / .32 * Math.PI));
const wig = (x, y) => `<path class="ht" d="M${x} ${y}q9-9 0-18t0-18"/>`;
/* a coenzyme: a carrier with a cup that's empty or full */
const carr = (x, y, full, t, s = 1) => g(x, y, s, `<path class="cz${full ? ' f' : ''}" d="M-40 -14H40V10A22 22 0 0 1 18 32H-18A22 22 0 0 1 -40 10Z"/>${full ? '<circle class="gd" cy="-20" r="13"/><circle class="gd" cx="-22" cy="-20" r="9"/><circle class="gd" cx="22" cy="-20" r="9"/>' : ''}<text class="t" y="17">${t}</text>`);
const T4 = [[0, '0'], [.25, '20'], [.5, '40'], [.75, '60'], [1, '80']], TPH = [[0, '0'], [.143, '2'], [.286, '4'], [.429, '6'], [.571, '8'], [.714, '10'], [.857, '12'], [1, '14']];
export const A = {
  meet: () => enz(240, 210, 1.5) + `<g class="drop">${sub(240, 210, 1.5)}</g>`,
  parts: () => enz(240, 214, 1.4) + sub(240, 112, 1.4) + tl('substrate', 330, 66) + ptr(324, 62, 276, 74) + tl('active site', 330, 128) + ptr(324, 126, 252, 190) + tl('enzyme', 24, 300) + ptr(76, 280, 126, 238),
  fits: () => enz(122, 214, 1.05) + `<g class="drop">${sub(122, 214, 1.05)}</g>` + enz(356, 214, 1.05).replace('bd', 'bd fade') + `<g class="bounce">${ball(356, 150, 34)}</g>` + tx('fits', 122, 304, 'ok') + tx('doesn’t fit', 356, 304, 'no'),
  complex: () => enz(240, 200, 1.45) + sub(240, 200, 1.45) + tx('enzyme–substrate complex', 240, 304),
  cycle: () => enz(96, 170, .72) + sub(96, 122, .72) + arr(170, 150, 204, 150) + enz(270, 170, .72) + sub(270, 170, .72) + arr(338, 150, 366, 150) + enz(420, 190, .55) + prod(420, 132, .6, 10) + tx('binds', 96, 250) + tx('reacts', 270, 250) + tx('products leave', 398, 262) + '<path class="gh" d="M418 280C330 312 160 312 98 268"/>' + tx('enzyme is free again', 250, 310, 'sm'),
  hillA: () => axes('reaction over time', 'energy') + cv(hill(.92), 'cv') + tl('substrate', gx(.01), gy(.41)) + tl('product', gx(.82), gy(.21)),
  hillEa: () => axes('reaction over time', 'energy') + cv(hill(.92), 'cv st') + `<path class="pt" d="M${gx(.5)} ${gy(.34)}V${gy(.90)}"/><path class="pt" d="M${gx(.2)} ${gy(.34)}H${gx(.56)}"/>` + tl('activation', gx(.72), gy(.72), 'ok') + tl('energy', gx(.72), gy(.61), 'ok') + ptr(gx(.71), gy(.68), gx(.505), gy(.62)),
  hillE: () => axes('reaction over time', 'energy') + cv(hill(.92), 'cv gh') + cv(hill(.58), 'cv') + tl('without enzyme', gx(.60), gy(.80), 'sm') + tl('with enzyme', gx(.02), gy(.62), 'ok'),
  czOne: () => carr(130, 130, 1, 'NADH', 1.3) + carr(350, 130, 0, 'NAD⁺', 1.3) + tx('loaded', 130, 222) + tx('unloaded', 350, 222) + arr(196, 112, 284, 112) + arr(284, 146, 196, 146, 'ln2') + tx('drops off', 240, 98, 'sm') + tx('picks up', 240, 174, 'sm'),
  czEnz: () => enz(200, 230, 1.35) + sub(200, 230, 1.35) + `<g class="slideL">${carr(382, 190, 1, 'NADH')}</g>` + arr(332, 158, 254, 158) + tx('electrons and hydrogen', 330, 118, 'sm') + tx('enzyme does the reaction, coenzyme brings what it needs', 240, 312, 'sm'),
  czTwo: () => `<rect class="bnd" x="16" y="40" width="190" height="200" rx="18"/><rect class="bnd" x="274" y="40" width="190" height="200" rx="18"/>` + tx('glycolysis,', 111, 78) + tx('Krebs cycle', 111, 102) + tx('electron', 369, 78) + tx('transport chain', 369, 102) + `<g class="slideR">${carr(240, 150, 1, 'NADH')}</g>` + carr(240, 222, 0, 'NAD⁺') + arr(62, 158, 176, 158) + arr(304, 158, 418, 158) + arr(418, 226, 304, 226, 'ln2') + arr(176, 226, 62, 226, 'ln2') + tx('the same coenzyme goes round and round', 240, 300, 'sm'),
  cold: () => enz(170, 220, 1.1) + sub(330, 110, 1.1, 'sb', 24) + sub(80, 90, 1.1, 'sb', -30) + arr(330, 150, 350, 172, 'gh') + tx('cold: slow, and they rarely meet', 240, 306),
  warm: () => enz(170, 220, 1.1) + `<g class="drop">${sub(170, 220, 1.1)}</g>` + sub(330, 110, 1.1, 'sb', 24) + arr(370, 150, 430, 210) + arr(80, 70, 130, 130) + tx('warm: fast, and they meet often', 240, 306),
  hot: () => enz(240, 214, 1.4, WARP) + `<g class="bounce">${sub(240, 160, 1.4, 'sb', 14)}</g>` + wig(64, 90) + wig(94, 90) + wig(400, 90) + wig(430, 90) + tx('too hot: the active site has changed shape', 240, 306),
  gTemp: () => axes('temperature (°C)', 'rate of reaction', T4) + cv(temp),
  gTempA: () => axes('temperature (°C)', 'rate of reaction', T4) + band(0, .5) + cv(temp, 'cv st'),
  gTempO: () => axes('temperature (°C)', 'rate of reaction', T4) + cv(temp, 'cv st') + dot(temp, .5) + tx('optimum', gx(.5), gy(.99), 'ok'),
  gTempB: () => axes('temperature (°C)', 'rate of reaction', T4) + band(.5, .73) + cv(temp, 'cv st'),
  phOk: () => enz(240, 210, 1.4) + sub(240, 210, 1.4) + tx('right pH: the shape holds', 240, 304),
  phOff: () => enz(240, 214, 1.4, WARP) + `<g class="bounce">${sub(240, 160, 1.4, 'sb', 14)}</g>` + ['70 80', '110 50', '400 70', '430 110', '50 130'].map(q => { const [x, y] = q.split(' ').map(Number); return `<circle class="rdD" cx="${x}" cy="${y}" r="15"/><text class="t w" x="${x}" y="${y + 6}">H⁺</text>` }).join('') + tx('wrong pH: bonds break and the shape goes', 240, 304),
  gPh: () => axes('pH', 'rate of reaction', TPH) + cv(bell(.571, .12)) + dot(bell(.571, .12), .571) + tx('optimum', gx(.571), gy(.98), 'ok'),
  gPh2: () => axes('pH', 'rate of reaction', TPH) + cv(bell(.143, .10), 'cv b') + cv(bell(.571, .12)) + tl('pepsin', gx(.20), gy(.80)) + tl('Rubisco', gx(.66), gy(.80), 'ok'),
  cLow: () => [90, 240, 390].map(x => enz(x, 230, .72)).join('') + sub(240, 230, .72) + tx('few substrates: two active sites are empty', 240, 304),
  cHigh: () => [90, 240, 390].map(x => enz(x, 230, .72) + sub(x, 230, .72)).join('') + [60, 150, 230, 330, 420].map((x, i) => sub(x, 126 + i % 2 * 18, .5, 'sb fade', i * 23 - 40)).join('') + tx('lots of substrate: every active site is full', 240, 304),
  gSat: () => axes('substrate concentration', 'rate of reaction') + cv(sat(.78, .14)),
  gSatA: () => axes('substrate concentration', 'rate of reaction') + band(0, .26) + cv(sat(.78, .14), 'cv st'),
  gSatB: () => axes('substrate concentration', 'rate of reaction') + band(.6, 1) + cv(sat(.78, .14), 'cv st') + tx('plateau', gx(.8), gy(.90), 'ok'),
  gSatE: () => axes('substrate concentration', 'rate of reaction') + cv(sat(.52, .14), 'cv b') + cv(sat(.9, .14)) + tl('more enzyme', gx(.62), gy(.96), 'ok') + tl('less enzyme', gx(.62), gy(.40)),
  ciShape: () => sub(140, 180, 1.5) + comp(340, 180, 1.5) + tx('substrate', 140, 226) + tx('competitive inhibitor', 340, 226) + tx('close enough in shape to fit the same place', 240, 296, 'sm'),
  ciIn: () => enz(240, 220, 1.4) + comp(240, 220, 1.4) + `<g class="bounce">${sub(240, 118, 1.4)}</g>` + tx('active site taken', 240, 306),
  ciMore: () => [110, 250, 390].map((x, i) => enz(x, 236, .7) + (i == 1 ? comp(x, 236, .7) : sub(x, 236, .7))).join('') + [50, 130, 190, 290, 350, 430].map((x, i) => sub(x, 120 + i % 2 * 22, .5, 'sb', i * 31 - 60)).join('') + comp(236, 98, .5, 20) + tx('more substrate wins most of the races', 240, 306),
  gCi: () => axes('substrate concentration', 'rate of reaction') + cv(sat(.86, .10)) + cv(u => sat(.85, .30)(u) * 1.02, 'cv b') + tl('no inhibitor', gx(.10), gy(.95), 'ok') + tl('competitive', gx(.40), gy(.42)),
  niSpot: () => enz(240, 176, 1.4, SIDE) + sub(240, 176, 1.4) + other(252, 272, 1.5) + tl('another site', 352, 268) + ptr(348, 262, 290, 218) + tl('not the active site', 330, 292, 'sm'),
  niBent: () => enz(240, 176, 1.4, SHUT) + other(282, 211, 1.4) + `<g class="bounce">${sub(240, 84, 1.4)}</g>` + tx('active site has changed shape', 240, 304),
  gNi: () => axes('substrate concentration', 'rate of reaction') + cv(sat(.86, .10)) + cv(sat(.44, .10), 'cv b') + tl('no inhibitor', gx(.10), gy(.95), 'ok') + tl('non-competitive', gx(.52), gy(.52)),
  gBoth: () => axes('substrate concentration', 'rate of reaction') + cv(sat(.9, .09)) + cv(u => sat(.9, .30)(u), 'cv b') + cv(sat(.44, .10), 'cv r') + tl('A', gx(.30), gy(.95), 'ok') + tl('B', gx(.52), gy(.60)) + tl('C', gx(.94), gy(.34), 'no') };
export const pic = (k, l = '') => `<svg class="lp" viewBox="0 0 480 320" role="img" aria-label="${l}">${A[k]()}</svg>`;
/* the small drawing on each idea's card, 240 by 156 */
export const mini = k => `<g class="mn" transform="scale(.5)">${A[k]()}</g>`;
