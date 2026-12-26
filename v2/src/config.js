/* The choices Miles has not settled yet, in one place so each is a one-line change. */
export const CONFIG = {
  // Start goes straight into the first question. false: it stops at the topic instead.
  startOpensStudy: true,
  // Studying happens on the green card table. false: it stays on the dark brain background.
  studyOnTable: true,
  // Links shown beside the student's picture. The brain is the only menu until something is added here,
  // for example { label: 'Compete', to: '/compete' } once Compete is built.
  extraLinks: [],
  // Ideas in one session, so a night stays short.
  ideasPerSession: 5,
  // How long a finished topic is watched lighting up before the way back out, in ms. Any tap stays there instead.
  watchLight: 1900,
};
