/* Names for topics and ideas inside saved history. They never change, even if the words on screen or their order do.
   Add new ones at the end of a list; retire one by keeping its place here. */
export const TOPIC = ['cells', 'cell-cycle', 'homeostasis', 'inheritance', 'adaptations', 'enzymes', 'photosynthesis', 'respiration', 'dna', 'proteins', 'immunity', 'vaccines'];
/* topics a student can study today. The rest show as coming later */
export const OPEN = ['enzymes'];
export const IDEAS = {
  cells: ['membrane', 'staying-small', 'parts'], 'cell-cycle': ['matching-cells', 'stopping-mistakes'], homeostasis: ['bringing-back', 'glucose'],
  inheritance: ['dominant', 'half-each'], adaptations: ['suited', 'three-kinds'],
  enzymes: ['active-site', 'activation-energy', 'coenzymes', 'temperature', 'ph', 'concentration', 'competitive', 'non-competitive'],
  photosynthesis: ['food-from-light', 'catching-light', 'building-sugar'], respiration: ['usable-energy', 'splitting-glucose', 'no-oxygen'],
  dna: ['pairs', 'copy-out', 'threes'], proteins: ['chain', 'folding', 'packed'], immunity: ['antibodies', 'keeping-out', 'eating'], vaccines: ['memory', 'everyone'],
};
export const codesOf = i => IDEAS[TOPIC[i]] || [];
/* {position: value} to {code: value} and back. Anything the app no longer knows is left out */
export const pack = (i, o) => Object.fromEntries(Object.entries(o || {}).flatMap(([j, v]) => codesOf(i)[j] ? [[codesOf(i)[j], v]] : []));
export const unpack = (i, o) => Object.fromEntries(Object.entries(o || {}).flatMap(([c, v]) => { const j = codesOf(i).indexOf(c); return j < 0 ? [] : [[j, v]] }));
