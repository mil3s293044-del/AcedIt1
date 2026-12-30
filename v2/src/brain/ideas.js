/* Sample questions for Enzymes, and the starter cards. Our own words, not checked by a teacher.
   A question is { q, m: [[what counts, the point, the nudge when it's missing], ...] }. All points = right, some = part, none = no.
   The matching is by words. The real app would use AI here. */
export const IDEAS = [
  { id: '0', name: 'One enzyme, one job', pic: 'fit',
    ask: { q: 'Why does an enzyme work on only one kind of molecule?', m: [[/shape|fit|active site|specific|lock|complement/i, 'Its active site fits only one shape.', 'Think about the shape of the active site.']] },
    guess: { q: 'Your stomach enzyme breaks down protein but leaves starch alone. Why might that be?', m: [[/shape|fit|active site|specific|lock/i, 'Only protein fits it.', '']] },
    see: ['Every enzyme has an active site with its own shape. Only a molecule that fits can react there.', 'The molecule that fits is called the substrate.'],
    explain: { q: 'In your own words: why won’t a different molecule react with this enzyme?', m: [[/shape|differ/i, 'It has a different shape.', 'What’s different about the other molecule?'], [/fit|bind|active site|enter|get in|attach/i, 'So it can’t fit the active site.', 'Say what happens at the active site.']] },
    use: { q: 'Lactase breaks down lactose, the sugar in milk. Would it break down table sugar? Say why.', m: [[/\bno\b|not|n[’']t/i, 'No, it wouldn’t.', 'Start with yes or no.'], [/shape|fit|active site|specific|bind/i, 'Table sugar doesn’t fit lactase’s active site.', 'Say why, using the active site.']] },
    test: { q: 'Amylase breaks down starch but has no effect on protein. Explain why.', m: [[/shape|complement|specific/i, 'Amylase’s active site has a shape that matches starch.', 'What’s special about amylase’s active site?'], [/(protein|not|n[’']t|only).{0,50}(fit|bind|enter|match)|(fit|bind|match).{0,40}only/i, 'Protein can’t bind there, so nothing happens to it.', 'Say what protein can’t do.']] },
    said: /fits?\b|lock|specific|(only|one).{0,30}(substrate|molecule|shape|job)/i, named: /active site|substrate/i, nudge: 'You mentioned the active site. Why does it take only one kind of molecule?' },
  { id: '1', name: 'Speeding things up', pic: 'hill',
    ask: { q: 'How does an enzyme speed up a reaction?', m: [[/activation|energy/i, 'It lowers the energy needed to get started.', 'Think about what a reaction needs to get started.']] },
    guess: { q: 'Sugar can sit in a jar for years, yet your cells break it down in seconds. What might enzymes change?', m: [[/activation|energy/i, 'The energy it takes to start.', '']] },
    see: ['Every reaction needs a push to get started. An enzyme makes that push smaller.', 'The push is called activation energy. The enzyme isn’t used up.'],
    explain: { q: 'In your own words: why does a smaller push make the reaction faster?', m: [[/more|easier|many/i, 'More molecules have enough energy.', 'How many molecules can get over a smaller push?'], [/react|second|time|start|happen/i, 'So more of them react each second.', 'Say what that does to the number reacting.']] },
    use: { q: 'Washing powder with enzymes works in cold water. Use activation energy to explain how.', m: [[/lower|less|reduc|small|decreas/i, 'The enzymes lower the activation energy.', 'What do the enzymes do to the activation energy?'], [/cold|heat|warm|hot|temperature|without/i, 'So the stain breaks down without heat.', 'Say why hot water isn’t needed.']] },
    test: { q: 'Hydrogen peroxide breaks down slowly alone, but quickly with catalase. Explain what catalase does.', m: [[/(lower|less|reduc|decreas).{0,40}energy/i, 'It lowers the activation energy.', 'Name what catalase lowers.'], [/more|faster|rate|second|quick/i, 'So more molecules react each second.', 'Link it to how fast the reaction goes.']] },
    said: /(speed|fast|cataly|lower).{0,40}(reaction|energy)/i, named: /energy|catalyst|faster/i, nudge: 'You mentioned speed. How does an enzyme make a reaction faster?' },
  { id: '2', name: 'Too much heat', pic: 'heat',
    ask: { q: 'What does too much heat do to an enzyme?', m: [[/shape|denatur|unfold/i, 'It loses its shape, so the substrate no longer fits.', 'What happens to its shape?']] },
    guess: { q: 'Why would too much heat stop an enzyme? Have a guess, even a wild one helps.', m: [[/shape|denatur|unfold/i, 'It changes shape.', '']] },
    see: ['Heat shakes the enzyme until its shape changes. Its active site no longer fits.', 'This is called denaturing. Cooling it down usually won’t undo it.'],
    explain: { q: 'In your own words: why does the shape matter?', m: [[/active site|shape|denatur/i, 'The active site changes shape.', 'Say it again with the active site in it.'], [/fit|bind|substrate|enter|attach|react/i, 'So the substrate no longer fits.', 'What can’t the substrate do any more?']] },
    use: { q: 'An egg white goes solid in the pan and stays solid when it cools. Use what you know about proteins to explain why.', m: [[/shape|denatur|unfold/i, 'Heat changes the shape of its proteins.', 'What does heat do to the proteins?'], [/not|n[’']t|stay|perman|cannot|never|back/i, 'Cooling doesn’t bring the old shape back.', 'Say why it stays solid once it’s cool.']] },
    test: { q: 'At 80 °C this enzyme stops working. Explain why.', m: [[/shape|denatur|unfold/i, 'Heat changes the shape of its active site.', 'Name what the heat changes.'], [/(substrate|molecule).{0,40}(fit|bind|enter)|(fit|bind).{0,40}(substrate|molecule|site)/i, 'So the substrate no longer fits.', 'Say what happens to the substrate.']] },
    said: /denatur|(heat|hot|temperature).{0,60}(shape|unfold)/i, named: /heat|hot|temperature/i, nudge: 'You mentioned heat. What does too much of it do to an enzyme?' },
  { id: '3', name: 'Inhibitors', pic: 'block',
    ask: { q: 'What does an inhibitor do to an enzyme?', m: [[/block|stop|slow|active site|bind|shape|fit|way/i, 'It blocks the active site or changes its shape, so the enzyme slows down.', 'Think about the active site.']] },
    guess: { q: 'A poison can stop an enzyme without heating it. How might that work?', m: [[/block|active site|in the way|shape|bind/i, 'It blocks the active site.', '']] },
    see: ['An inhibitor can sit in the active site, so the right molecule can’t get in.', 'Picture a broken key stuck in a lock. Some inhibitors attach elsewhere and change the shape instead.'],
    explain: { q: 'In your own words: why does the enzyme slow down?', m: [[/block|sit|active site|in the way|taken|stuck/i, 'The inhibitor takes up the active site.', 'Say where the inhibitor goes.'], [/substrate|molecule|can.?t|cannot|get in|enter|fit/i, 'So the substrate can’t get in.', 'What does that stop the substrate doing?']] },
    use: { q: 'Adding lots more substrate makes this kind of inhibitor matter less. Why?', m: [[/more|compet|chance|likely|first|outnumber/i, 'The substrate is more likely to reach the active site first.', 'Think about which one gets to the active site first.'], [/block|inhibitor|active site|less/i, 'So the inhibitor blocks fewer active sites.', 'Say what that means for the inhibitor.']] },
    test: { q: 'A drug has a similar shape to an enzyme’s substrate. Explain how it slows the reaction.', m: [[/active site|bind|block|fit/i, 'The drug fits into the active site.', 'Where does the drug go?'], [/(substrate|molecule).{0,40}(can|not|block|bind|less|fewer)|(block|stop|prevent).{0,40}substrate/i, 'So the substrate can’t bind and fewer reactions happen.', 'Say what that does to the substrate.']] },
    said: /inhibit.{0,60}(block|stop|slow|bind|sit|fit|site)|block.{0,30}(site|enzyme)/i, named: /inhibit/i, nudge: 'You mentioned inhibitors. What do they do?' }
];
export const BIG = { q: 'Everything you know about enzymes. Messy is fine.' };
export const LINK = (a, b) => ({ q: `What links “${a.name}” and “${b.name}”?`, m: [[/active site|shape|fit|substrate|bind/i, 'It comes down to the active site. The substrate has to fit there for the enzyme to work.', 'Think about the active site.']] });
/* starter cards: [topic, idea, question, what counts, what's close, answer] */
export const CARDS = [
  [5, 0, 'What makes an enzyme work on only one molecule?', /shape|fit|specific|lock|complement/i, /active site/i, 'Its active site fits only one shape.'],
  [6, 0, 'What does photosynthesis make?', /(glucose|sugar).*oxygen|oxygen.*(glucose|sugar)/i, /glucose|sugar|oxygen|food/i, 'Glucose and oxygen.'],
  [7, 0, 'Where does most of a cell’s ATP get made when there’s oxygen?', /mitochond/i, /cytoplasm|membrane/i, 'In the mitochondria.'],
  [8, 0, 'Which bases pair up in DNA?', /a.*t.*(c.*g|g.*c)|(c.*g|g.*c).*(a.*t|t.*a)|t.*a.*(c.*g|g.*c)/i, /\b(at|a|t|c|g|cg)\b|aden|guan/i, 'A with T, and C with G.'],
  [9, 0, 'What are proteins built from?', /amino/i, /acid|polypep/i, 'Amino acids.'],
  [5, 3, 'An enzyme is boiled, then cooled. Does it work again? Why?', /(no|not|n[’']t).*(shape|denatur)|(shape|denatur).*(no|not|n[’']t|perman)|denatured/i, /\bno\b|n[’']t|shape/i, 'Usually not. Its shape has changed for good, so the substrate no longer fits.'],
  [10, 0, 'What do antibodies do?', /(bind|attach|stick|lock|mark|neutral).*|antigen/i, /fight|kill|immun|protect/i, 'They attach to one matching antigen, so the body can clear it.'],
  [11, 0, 'Why does a vaccine protect you months later?', /memory/i, /immun|antibod|recogn|remember/i, 'It leaves memory cells, so the next response is faster.']
];
/* a small moving picture for each idea */
const enz = 'M20 96C6 60 26 22 66 20c8 0 14 4 16 10l0 14 30 0 0-14c2-6 8-10 16-10 40 2 60 40 46 76-12 26-142 26-154 0z', un = 'M14 92C10 66 40 74 44 50 48 26 70 30 72 50c2 18 26 22 32 4 6-20 28-18 30 2 2 22 34 8 46 32 6 22-160 30-166 4z';
const pic = (l, s) => `<svg class="pic" viewBox="0 0 194 122" role="img" aria-label="${l}">${s}</svg>`;
export const PIC = {
  fit: pic('A molecule that fits drops into the enzyme. Another shape can’t.', `<path class="e" d="${enz}"/><rect class="s in" x="84" y="14" width="26" height="28" rx="4"/><circle class="x off" cx="158" cy="14" r="12"/>`),
  hill: pic('The push needed is smaller with an enzyme.', '<path class="h1" d="M8 96C50 96 58 8 88 8s40 100 98 100"/><path class="h2" d="M8 96C50 96 60 58 88 58s40 50 98 50"/><circle class="s roll" r="8"/><text x="112" y="20">Without</text><text x="6" y="70" class="w">With an enzyme</text>'),
  heat: pic('The enzyme loses its shape and the molecule no longer fits.', `<path class="e a" d="${enz}"/><path class="e b" d="${un}"/><rect class="s bounce" x="84" y="4" width="26" height="28" rx="4"/>`),
  block: pic('An inhibitor sits in the active site, so the right molecule can’t get in.', `<path class="e" d="${enz}"/><rect class="x plug" x="84" y="16" width="26" height="27" rx="9"/><rect class="s wait" x="84" y="0" width="26" height="28" rx="4"/>`)
};
