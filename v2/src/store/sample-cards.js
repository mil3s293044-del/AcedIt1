/* Ready-made ideas for the made-up student: each brings its own questions and what a full answer says.
   Our own wording, for showing the four ways. A teacher has not checked it yet. */
export const BIO = {
  enzymes: [
    ['What an active site is', 'The part of an enzyme where its substrate fits.', { ask: 'What is an active site?', points: ['It’s part of the enzyme', 'The substrate fits into it'],
      why: { q: 'Why does each enzyme work on only one kind of substrate?', points: ['The active site has its own shape', 'Only a matching substrate fits'] },
      fresh: [{ q: 'Lactase breaks down lactose but does nothing to sucrose. Explain why.', points: ['Lactose fits lactase’s active site', 'Sucrose is a different shape, so it doesn’t fit'] }, { q: 'A change in its DNA alters the shape of an enzyme’s active site. What happens to the reaction, and why?', points: ['The substrate no longer fits', 'The reaction slows or stops'] }] }],
    ['Why high heat stops an enzyme', 'The enzyme changes shape, so the substrate no longer fits.', { ask: 'What does too much heat do to an enzyme?', points: ['The enzyme changes shape (it denatures)', 'The substrate no longer fits the active site'], eg: 'An egg white sets as it cooks because its proteins change shape.',
      why: { q: 'Why does the shape matter so much?', points: ['The substrate has to fit the active site', 'If it can’t fit, there is no reaction'] },
      fresh: [{ q: 'Explain why a washing powder made for 30 °C cleans badly at 80 °C.', points: ['Its enzymes denature at 80 °C', 'The stains no longer fit their active sites'] }, { q: 'An enzyme is heated to 90 °C, then cooled to 37 °C. It still doesn’t work. Explain why.', points: ['Heat changed its shape', 'Cooling doesn’t bring the shape back'] }] }],
    ['What limits the rate', 'Once every active site is busy, more substrate makes no difference.', { ask: 'Why does adding more substrate stop helping?', points: ['Every active site is already busy', 'So the rate levels off'],
      why: { q: 'Why does adding more enzyme get the rate going up again?', points: ['It adds more active sites', 'More substrate can react at once'] },
      fresh: [{ q: 'A graph of rate against substrate goes up, then flattens. Explain both parts.', points: ['At first there are spare active sites', 'Later they are all in use'] }, { q: 'Twice the substrate is added but the rate stays the same. What is limiting it?', points: ['The amount of enzyme', 'All its active sites are full'] }] }],
    ['What a cofactor does', 'It helps the enzyme work, often by sitting in the active site.', { ask: 'What does a cofactor do?', points: ['It helps an enzyme work', 'It often sits in the active site'],
      why: { q: 'Why would an enzyme stop working without its cofactor?', points: ['The active site isn’t complete', 'The substrate can’t bind or react properly'] },
      fresh: [{ q: 'A plant is short of magnesium and one of its enzymes slows down. Suggest why.', points: ['Magnesium is that enzyme’s cofactor', 'Without it the enzyme works poorly'] }, { q: 'How is a cofactor different from a substrate?', points: ['A cofactor helps and isn’t used up', 'A substrate is changed into product'] }] }],
  ],
  photosynthesis: [
    ['Where the light stage happens', 'In the thylakoid membranes.', { ask: 'Where does the light stage of photosynthesis happen?', points: ['In the thylakoid membranes'],
      why: { q: 'Why does it have to happen there?', points: ['That’s where the chlorophyll is', 'Chlorophyll takes in the light'] },
      fresh: [{ q: 'A chemical damages the thylakoid membranes. Which stage stops first, and why?', points: ['The light stage', 'Its chlorophyll sits in those membranes'] }, { q: 'Why does having many stacked thylakoids help a leaf?', points: ['There’s more membrane', 'So more chlorophyll to catch light'] }] }],
    ['What the light stage makes', 'ATP, NADPH and oxygen.', { ask: 'What does the light stage make?', points: ['ATP', 'NADPH', 'Oxygen'],
      why: { q: 'Why does the dark stage depend on the light stage?', points: ['It needs the ATP', 'It needs the NADPH'] },
      fresh: [{ q: 'A pond plant bubbles faster under a bright lamp. What are the bubbles, and which stage made them?', points: ['Oxygen', 'The light stage'] }, { q: 'The lights go off. Explain why sugar soon stops being made.', points: ['No more ATP and NADPH is made', 'The dark stage runs out of them'] }] }],
    ['What the dark stage uses', 'Carbon dioxide, ATP and NADPH.', { ask: 'What does the dark stage use?', points: ['Carbon dioxide', 'ATP', 'NADPH'],
      why: { q: 'Why does it need ATP and NADPH as well as carbon dioxide?', points: ['ATP gives the energy', 'NADPH gives the hydrogen to build sugar'] },
      fresh: [{ q: 'A grower pumps carbon dioxide into a glasshouse and the plants grow faster. Explain why.', points: ['The dark stage uses carbon dioxide', 'So more sugar is made'] }, { q: 'Does the dark stage need darkness? Explain.', points: ['No, it can run in the light', 'It just doesn’t use light directly'] }] }],
  ],
  respiration: [
    ['Where glycolysis happens', 'In the cytosol, outside the mitochondria.', { ask: 'Where does glycolysis happen?', points: ['In the cytosol'],
      why: { q: 'Why can cells with no mitochondria still make some ATP?', points: ['Glycolysis happens in the cytosol', 'Glycolysis makes a little ATP'] },
      fresh: [{ q: 'Red blood cells have no mitochondria. How do they get ATP?', points: ['From glycolysis', 'It happens in the cytosol'] }, { q: 'A poison stops the mitochondria working. Does glycolysis stop straight away? Explain.', points: ['No', 'It happens in the cytosol'] }] }],
    ['What is made without oxygen', 'Animals make lactic acid. Yeast and plants make ethanol and carbon dioxide.', { ask: 'What is made when there’s no oxygen?', points: ['Lactic acid in animals', 'Ethanol and carbon dioxide in yeast and plants'],
      why: { q: 'Why does a sprinter’s muscle switch to this?', points: ['Oxygen can’t arrive fast enough', 'It still makes some ATP quickly'] },
      fresh: [{ q: 'Explain what makes bread dough rise.', points: ['Yeast respires without oxygen', 'It gives off carbon dioxide'] }, { q: 'Compare what a muscle and a yeast cell make without oxygen.', points: ['Muscle makes lactic acid', 'Yeast makes ethanol and carbon dioxide'] }] }],
  ],
};
