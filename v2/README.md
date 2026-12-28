# Acedit v2

The new app, built beside the live one. Nothing here is served to students, and nothing in `../src` or `../server.mjs` changes because of it.

    npm run dev:v2      http://localhost:5180 (add ?sample for a made-up student)
    npm run test:v2
    npm run build:v2

You open on your brain and zoom in: brain, subject, unit, topic. A unit is a cell with its topics inside; a SAC is a labelled group within it, not a level. A topic then opens into four ways to study it (`src/core/ways.js`). The steps inside each are in `src/core/modes.js`, and `src/core/session.js` runs them on the student's own ideas. Every level opens even when it is empty. The address holds where you are, so the browser's back button zooms out.

| Where | What |
|---|---|
| `src/config.js` | The choices still open, one line each |
| `src/core/` | What a student has, what Start picks, and the study steps. No screen code. `tonight.js` and `modes.js` are the study flow's own rules files; change them there first |
| `src/store/` | Saving. This browser only for now; accounts replace this one file |
| `src/scene/` | The look and the zoom. `tree.js` says what is drawn, `layout.js` where it sits, `camera.js` how it moves, `shape.js`, `gl.js` and `look.js` draw it. The names are real buttons on top, so it still works with no 3D |
| `src/screens/` | The words, the one main button, the sheets, and studying |
| `db/` | The database plan. Not applied anywhere |

Rules that hold everywhere: light only comes from an answer the student recalled, and is worked out from visits, never stored. The student marks their own answers by ticking what they said; AI marking is not built. Say dates, never days left. One main button on a screen.
