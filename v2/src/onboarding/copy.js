/* What a new student reads, and the one idea they learn before anything is asked of them. */
/* Only Biology is built. A picked subject takes the colour of its place in the brain (brain/regions.js) */
export const SUBJECTS = ['Biology', 'Chemistry', 'Physics', 'Psychology', 'Methods', 'General Maths', 'English', 'History', 'Legal Studies', 'Something else'];
/* Biology's topics in the order most classes meet them, as in the study design */
export const UNITS = [['Unit 1', 'How cells work', ['Cells', 'Cell cycle', 'Homeostasis']], ['Unit 2', 'Inheritance and adaptation', ['Inheritance', 'Adaptations']], ['Unit 3', 'DNA, enzymes and energy', ['DNA', 'Proteins', 'Enzymes', 'Photosynthesis', 'Respiration']], ['Unit 4', 'Immunity and change', ['Immunity', 'Vaccines']]];
/* what gets in the way: [id, the choice, what Acedit does about it, the night length it starts from] */
export const BLOCKS = [
  ['forget', 'I read it, then it’s gone', 'Every session here starts with a question, before any notes. Pulling an answer out is what makes it stay.', 25],
  ['start', 'I never know where to start', 'Tonight’s pick is waiting each time you open Acedit. One button, and you can swap it.', 25],
  ['later', 'I keep putting it off', 'Your nights start at 15 minutes, and the first step is always one small question.', 15],
  ['time', 'I run out of time', 'Your nights start at 15 minutes, with what matters most for your SAC at the front.', 15]];
export const FINISH = [['explain', 'Explain any idea without my notes'], ['unseen', 'Handle a question I haven’t seen before'], ['calm', 'Sit down feeling like I’ve done this before']];
export const WHEN = [['school', 'Straight after school', 'after school'], ['dinner', 'After dinner', 'after dinner'], ['bed', 'Later in the evening', 'in the evening'], ['varies', 'It changes', '']];
export const LENGTHS = [[15, 'One idea, done properly'], [25, 'Bring some back, add one'], [40, 'Room for exam questions']];
export const FIRST = {
  topic: 'enzymes', idea: 'active-site', name: 'The active site', of: 8, topicName: 'Enzymes', subject: 'Biology',
  guess: { q: 'Your stomach has an enzyme that breaks down protein but leaves starch alone. Why might that be?',
    a: [['Only protein fits it', 1], ['Starch is too tough to break'], ['It only works on one food at a time']] },
  lesson: { pic: 'fits', label: 'One molecule fits the pocket in an enzyme. A rounder one doesn’t.', h: 'It has to fit',
    p: ['An enzyme has a pocket called its <b>active site</b>. The molecule it works on has a matching shape, so it can bind there.', 'We call matching shapes <b>complementary</b>. Anything else can’t bind.'] },
  ask: { q: 'Amylase breaks down starch but has no effect on protein. Explain why.',
    points: [
      { is: /active site|shape|complement/i, full: 'Amylase’s active site is complementary in shape to starch.', nudge: 'What’s special about amylase’s active site?' },
      { is: /protein.{0,60}(not|n[’']t|differ)|(not|n[’']t|only).{0,60}(protein|bind|fit)/is, full: 'Protein isn’t complementary, so it can’t bind.', nudge: 'Say what protein can’t do, and why.' }] } };
export const mark = text => FIRST.ask.points.map(p => p.is.test(text));
