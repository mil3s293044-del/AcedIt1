# Acedit v2

The new app, built beside the live one. Nothing here is served to students, and nothing in `../src` or `../server.mjs` changes because of it.

    npm run dev:v2      http://localhost:5180 (add #still for the version without 3D)
    npm run test:v2
    npm run build:v2

With no settings, `dev:v2` skips sign-in and saves in this browser only. A built copy with no settings says it isn't connected. Only Enzymes can be studied so far.

## Setting it up

1. Make a **new** Supabase project for v2, separate from the live one.
2. SQL Editor: paste all of `db/0002_history.sql` and run it once.
3. Authentication, URL Configuration: set the Site URL to the site's exact address and add that address followed by `/` under Redirect URLs (and `http://localhost:5180/` for running it here). Exact addresses, never `**` on a shared domain.
4. Copy `env.example` to `.env.local` in this folder and fill in the project address and its **publishable** key. Never the secret key.
5. Email, before anyone outside your Supabase team signs in. Authentication, Emails, SMTP Settings: add a sender such as Resend. That also unlocks the templates: in both "Confirm sign up" and "Magic link", send `{{ .Token }}` and leave the link out. A code can't be used up by a school's link scanner, and it works in whichever browser they started in. Then in the Email provider set the code to 6 numbers and 600 seconds.
6. Google. In Google Cloud make a Web application OAuth client: the site's address as the JavaScript origin, and `https://<project>.supabase.co/auth/v1/callback` as the redirect address. Paste its ID and secret into Supabase under Sign In / Providers, Google. Only ask for the basic scopes. The button appears by itself once it's on.
7. Once the site with the age question is live, SQL Editor: run `db/0004_age.sql` once. From then on the database refuses to save anything for an account with no age. Not before, or signed-in students of the older site can't save.
8. Before opening it to everyone: a Cloudflare Turnstile widget stops people using the form to flood an inbox. Put its site key in `VITE_V2_TURNSTILE_KEY` and rebuild **first**, then its secret key in Supabase, Authentication, Attack Protection. The other way round, no email can be sent.

To host it: a Render static site from this branch, build command `npm install && npm run build:v2`, publish directory `v2/dist`, and the `VITE_V2_` variables from step 4. Under Headers add `X-Frame-Options: DENY` for `/*`.

### How sign-in is kept safe

There are no passwords to steal. Google or a one-time emailed code proves who it is, through Supabase Auth. The built page may only run our own code and talk to our own project (the policy in `vite.config.js`), so a new outside service has to be added there. It won't run inside another site. Every rule that matters is in the database, not the page. A student can sign out on every device from their account.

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
| `src/app/` | The page itself: `main.js` starts it, `account.js` is sign-in, `history.js` saves, `signin.js` the sign-in card and the age question, `email.js` its small helps, `guest.js` takes in what onboarding left on the device, `screens.js` is the account screens, `codes.js` the names used in saved history |
| `src/brain/` | The brain and the study flow, brought over from the clickable sample. `app.js` is the zoom and the 3D, `table.js` a session, `enzymes.js` the lessons and questions, `marker.js` the marking, `plan.js` and `nights.js` what comes back when, `grow.js` how the brain grows |
| `server/` | The AI marker: `rules.js` is what it is told, `mark.js` the marking, `build.mjs` packs it for Supabase, `check.mjs` measures it |
| `src/core/days.js` | Dates, always the student's own |
| `db/0002_history.sql` | The database this version uses. `test/history.sql` checks that students can't reach each other's work |
| `db/0004_age.sql` | No age, no saving. `test/age.sql` checks it |
| `db/0001_brain.sql` | A later plan, not applied and not needed |
| `src/main.jsx`, `src/core`, `src/store`, `src/scene`, `src/screens` | The first framework. No longer loaded, kept with its tests until its session rules are brought over or dropped |

## Rules

- Everything a student has is worked out by replaying their history, which only ever grows. Nothing else is stored, so nothing can disagree with it. Renaming a code in `codes.js` would lose old work: add, never rename.
- A student's work is kept on their device first, then sent. The browser can read its own student's rows and can only add through `add_history`, which takes the student from who is signed in.
- Only a right answer from memory lights or grows anything.
- A mark from the AI has to quote the student's own words, or it isn't given. When the AI is unsure the student decides, and when it's slow, over its limit or down, matching words takes over. It is always called practice marking based on VCAA exam reports, never official.
- A session left half way isn't kept after a refresh, though right answers already given are.
