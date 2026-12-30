# Acedit v2

The new app, built beside the live one. Nothing here is served to students, and nothing in `../src` or `../server.mjs` changes because of it.

    npm run dev:v2      http://localhost:5180 (add #still for the version without 3D)
    npm run test:v2
    npm run build:v2

With no settings, `dev:v2` skips sign-in and saves in this browser only. A built copy with no settings says it isn't connected. Only Enzymes can be studied so far.

## Setting it up

1. Make a **new** Supabase project for v2, separate from the live one.
2. SQL Editor: paste all of `db/0002_history.sql` and run it once.
3. Authentication, URL Configuration: set the Site URL to the site's address and add that address followed by `/**` under Redirect URLs (and `http://localhost:5180/**` for running it here). Email sign-in works from here, but Supabase's own sender only writes to members of your Supabase team.
4. Before anyone else signs in, Authentication, Emails, SMTP Settings: add an email sender such as Resend. That opens it to every address and unlocks the templates, so put `{{ .Token }}` in "Confirm sign up" and "Magic link" to send a code as well as a link. New free projects can't change the templates without a sender.
5. Authentication, Sign In / Providers: turn on Google (it needs a client ID and secret from Google Cloud; Supabase shows the callback address to paste there). The Google button appears by itself once it's on.

To host it: a Render static site from this branch, build command `npm install && npm run build:v2`, publish directory `v2/dist`, and the two `VITE_V2_` variables from step 6.
6. Copy `env.example` to `.env.local` in this folder and fill in the project address and its **publishable** key. Never the secret key.

### AI marking

Until this is done, answers are marked by matching words and the student's own ticks, and everything else works.

1. SQL Editor: paste all of `db/0003_marking.sql` and run it once. It holds the daily limits.
2. Edge Functions: make a function named exactly `mark`, and paste in all of `supabase/functions/mark/index.ts`.
3. In that function's settings, turn the JWT check off. The function checks who is signed in itself.
4. Edge Functions, Secrets: add `ANTHROPIC_API_KEY`, made in the Claude Console with a monthly spend limit. It stays on the server, never in this folder.
5. Measure it before students use it: `npm run check:mark` marks the 25 answers in `server/cases.js` and prints how often it agrees with us and what it cost. Word matching gets 19 of 25.

After changing anything in `server/` or a question, run `npm run build:mark` and paste the new file in again.

## What is where

| Where | What |
|---|---|
| `src/app/` | The page itself: `main.js` starts it, `account.js` is sign-in, `history.js` saves, `screens.js` is the sign-in and account screens, `codes.js` the names used in saved history |
| `src/brain/` | The brain and the study flow, brought over from the clickable sample. `app.js` is the zoom and the 3D, `table.js` a session, `enzymes.js` the lessons and questions, `marker.js` the marking, `plan.js` and `nights.js` what comes back when, `grow.js` how the brain grows |
| `server/` | The AI marker: `rules.js` is what it is told, `mark.js` the marking, `build.mjs` packs it for Supabase, `check.mjs` measures it |
| `src/core/days.js` | Dates, always the student's own |
| `db/0002_history.sql` | The database this version uses. `test/history.sql` checks that students can't reach each other's work |
| `db/0001_brain.sql` | A later plan, not applied and not needed |
| `src/main.jsx`, `src/core`, `src/store`, `src/scene`, `src/screens` | The first framework. No longer loaded, kept with its tests until its session rules are brought over or dropped |

## Rules

- Everything a student has is worked out by replaying their history, which only ever grows. Nothing else is stored, so nothing can disagree with it. Renaming a code in `codes.js` would lose old work: add, never rename.
- A student's work is kept on their device first, then sent. The browser can read its own student's rows and can only add through `add_history`, which takes the student from who is signed in.
- Only a right answer from memory lights or grows anything.
- A mark from the AI has to quote the student's own words, or it isn't given. When the AI is unsure the student decides, and when it's slow, over its limit or down, matching words takes over. It is always called practice marking based on VCAA exam reports, never official.
- A session left half way isn't kept after a refresh, though right answers already given are.
