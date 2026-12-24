# AcedIt — Claude Code briefing

This file is auto-loaded by any Claude Code session opened in this directory. It is the canonical handoff for the in-progress migration of the AcedIt app off Base44.

## What is AcedIt

AcedIt (acedit.au) is a gamified VCE study app for Australian high schoolers. It bundles AI study tools (essay planner, math tutor, note summariser, concept explainer, English mentor, exam simulator, etc.), quizzes, flashcards, leaderboards, goals, streaks, and XP. ~30 active / ~130 signed-up users on the live site.

## Stack

- **Frontend**: React 18, Vite 6, Tailwind 3.4, shadcn/Radix, framer-motion, react-router 6. JavaScript only (no TS).
- **Local server**: `server.mjs` (Express 5) on port 3001 — proxies Anthropic Claude and hosts ported Base44 functions.
- **Vite dev server**: port 5173. `npm run dev` runs both via `concurrently`.
- **Backend (target)**: Supabase (Postgres + Auth + Storage). Project: `qhwyjycihgtxpzkitmpt.supabase.co`.
- **Auth**: Google OAuth (set up in Supabase, app code still uses Base44 — not yet swapped).
- **AI**: Anthropic Claude (default `claude-sonnet-5-5`, `MODEL` in `server.mjs`). Replaces Base44's metered LLM. **It thinks by default**, and the thinking counts against `max_tokens` — see "The English Mentor answered a long essay with …" below before setting any cap.

## Migration plan (the "1% diff dual-run" strategy — already chosen)

The app reads/writes through shims that route to either Base44 or Supabase based on a runtime flag, so we cut over per-entity rather than big-bang.

- `src/api/runtimeConfig.js` — toggle (`VITE_USE_SUPABASE` env or `window.__forceSupabase(true)` in console).
- `src/api/entitiesShim.js`, `src/api/functionsShim.js` — route reads/writes/calls.
- `src/api/supabaseClient.js` — Supabase client + `PORTED_FUNCTIONS` list.
- `src/api/_dualRunDevTools.js` — diff helpers.

## Phase status

| Phase | What | Status |
|---|---|---|
| 1 | Local replication of Base44 export | done |
| 2 | UI uplift (Duolingo/Cal-AI vibe, design tokens, page-by-page restyle, LaTeX, streaming) | done |
| 3a | Supabase schema + migrations 0001–0006 | done (applied) |
| 3b | Port Base44 serverless functions into `server.mjs` | **18 of 18 done** (3 challenge + 2 past papers deprecated; admin 3 deferred post-cutover; Stripe 4 ported 2026-05-05 — needs ngrok for webhook testing in dev) |
| 3c | Data migration script + cutover for ~130 users | **done** (132 user_profiles + 42 leaderboards migrated 2026-05-08; smaller entities skipped — users re-select subjects post-cutover) |
| 3d | Swap `AuthContext.jsx` from Base44 to Supabase Google OAuth | **done** (2026-05-08; dual-run via `shouldUseSupabase()` toggle, Base44 path preserved for rollback) |
| 4 | Capacitor wrap → iOS app via Xcode | future |

## The AcedIt ATAR

The flagship score everything else is standardised around. 0–99.95, trailing 28
days, **not** a VCAA prediction and the UI says so wherever it appears. Computed
in `computeAcedItATAR` (`server.mjs`), stored on `user_profiles.acedit_atar` +
`atar_components`, mirrored to `leaderboards`.

Mastery 28% · consistency 27% · effort 22% · breadth 13% · planning 10%.
Unranked under 3 study days. Planning is goals set-and-met, planned blocks kept,
prep started before an assessment, and declared study intents actually followed
— its weights live in `computePlanning`.

Every component reports the evidence behind it in `atar_components`, and Ranked
renders it under each bar. If you add a component, add its counts too — a bare
percentage tells a student nothing they can act on. `planningEvidence` in
`src/lib/atarBands.js` is the one wording, shared by Ranked and AtarPanel.

Two traps this component has fallen into already, both fixed 2026-08-28:

- **Read every table the behaviour lands in.** Pomodoro, active recall,
  blurting and spaced repetition write to `study_techniques`; only quizzes and
  the activity tracker write to `study_sessions`. Planning read just the latter,
  so kept blocks, prep and kept intents all scored near zero for students who
  used the Study page — the exact "planning is 22" the Ranked comment cites.
- **Never score a student on a signal they can't reach.** Prep is only
  applicable once an assessment is on the calendar and its lead-up has begun;
  its weight is redistributed when there isn't one, rather than banked as a
  zero. Same rule for grading an assessment that's still two weeks out.

- **`xp_awarded > 0` is not "did they study".** All five components read one
  predicate now: an event counts if it paid XP *or* was capped. The caps govern
  the XP economy, not the study log — `awardXPIncremental` says as much where it
  writes the row ("capping the payout must not stop the counting") — so gating
  on payout quietly deleted a student's *best* days from consistency, effort,
  mastery and breadth. A zero-content session (raw XP zero, uncapped) still
  doesn't count; there's no work in it to measure. Velocity-capped rows count
  too: 600 XP/hour is reachable honestly with a 2× streak on a long session.

Effort totals minutes per day and clamps each day at `EFFORT_DAILY_MINUTE_CAP`,
because `duration_minutes` comes from the client. The daily XP cap used to bound
this incidentally, and badly — where it landed moved with the student's streak
multiplier. And every window query pages (`fetchAllRows`): an unordered
`.limit(n)` on `xp_events` handed heavy users an arbitrary prefix of their own
log, which cost them breadth, effort and mastery at once.

**IT GOES STALE ON THE CLOCK ALONE, and for a long time nothing noticed.**
A trailing-28-day score changes for two reasons: new work, and old work ageing
OUT of the window. `refreshAcedItATAR` only ever ran on the student's own
activity — fired from `awardXP`, or forced when they opened Ranked — so the
second reason had no trigger at all. A student who stopped logging in kept the
score they had the day they left, forever. Not merely stale: WRONG, and wrong
in a direction that cost everybody else, because their window was emptying
while the board still ranked them on a full one.

`sweepStaleATARs` fixes it. `getRankedBoards` fires it FIRE-AND-FORGET once the
payload has gone out, refreshing the few stalest rows on the board — recomputing
all 300 is hundreds of round trips with a student waiting on them, so the viewer
waits for nothing and the board converges over the next few loads. Serial, not
`Promise.all`: six concurrent recomputes each paging `xp_events` is a spike on a
database nobody is waiting on. `ATAR_STALE_HOURS` is under 24 so a student does
not drift later each day and skip one, and a profile never computed sorts first.

Lazy, like the league's settlement and the market sweep: it needs somebody to
open Ranked. Several visits a day converges within one; a week with nobody on
the board and nothing moves. That is the trade this codebase takes everywhere
rather than introduce a scheduler.

Client mirror of the band thresholds is `src/lib/atarBands.js`. Server is the
source of truth; keep them in sync.

## Quizzes: parts, ink, and itemised marking

**`quizSchema.js` is an adapter, not a format.** VCAA questions come in parts —
a stem, then (a), (b), (c) worth different marks. 76 places across thirteen
files read `.questions` and QuizPlayer alone branches on `type === 'mcq'` 41
times, so nothing branches on "is this the new shape": `normaliseQuestion`
turns BOTH into a stem plus one or more parts, and a legacy question becomes a
stem with a single unlabelled part.

**Answer keys are load-bearing.** Every attempt ever saved keys answers by
question index (`user_answers[3]`). A single-part question therefore keeps the
bare index — "3", not "3a" — or every existing attempt reads back as
unanswered. Only genuinely multi-part questions suffix.

Marks are the currency: score is a percentage of marks available, not of
questions answered, so a four-mark part b counts double a two-mark part a.
Three places used to compute a question's allocation by hand as
`q.type === 'mcq' ? 1 : (q.marks || 5)` and all three read 5 for a multipart
question worth nine — they go through `normaliseQuestion(q, i).marks` now,
which returns exactly the old value for a legacy question.

**The player branches ONCE.** `MultipartQuestion` owns the whole part-shaped
screen — stem in a quieter box, parts stacked below with the allocation
right-aligned the way a paper prints it, textarea rows scaling with the marks.
Everything else stays on the path it always took, which is why this cannot
reach the quizzes that already exist. Marking stays ONE entry per question with
the parts laid out inside the prompt, because the score, the feedback array and
the attempt row are all indexed by question.

Only the main generator (`handleGenerateQuiz`) emits parts. Reshuffle still
produces flat questions.

**Annotations point at characters, and an unquotable one is dropped.** The
marker returns a verbatim `quote` from the student's answer; `annotate.js`
finds it by EXACT string match and underlines only those characters, in place,
in their own paragraph. No fuzzy matching — underlining the wrong six words and
saying they cost a mark sends a student to rewrite a sentence that was fine and
costs the next annotation its credibility. Overlaps are dropped for the same
reason.

**An annotation POINTS. It does not hold the feedback.** It used to: what the
assessor wanted, the rewrites, and the save button all lived in a note that
opened on hover. Two failures came out of that and neither was tunable. The
note is portalled to the body, so reaching toward the button left the phrase
and closed it — you could see the save button and not get to it. And a mark
with no quotable phrase had nowhere to put its explanation at all, which is
backwards: "does not name the transfer" is unquotable precisely because the
words are absent, so the marks that most needed explaining were the ones with
a single line and no button.

All of it lives in `MarkModule` now, which is simply on the screen. The
underline opens a small label — which mark this belongs to, what it cost — and
tapping it scrolls to that module; pointing at a module's quote scrolls the
other way. The label is `pointer-events-none` and holds no action, so there is
nothing to catch. Content you need is never behind something that disappears
when you reach for it.

Still PORTALLED and positioned `fixed` from a measured rect, because
`position: fixed` resolves against a transformed ancestor and framer-motion
leaves an inline transform on every animated section here. AceRoam's header
records the same lesson. The old note's three-case viewport clamping went with
the note — a label two lines tall only needs below-else-above.

`wanted` is what the assessor was looking for, and it is ONLY ever a real
statement of what would have scored. It used to fall back to the criterion's
note, which is the examiner's remark on what went wrong, so a block headed "the
assessor wanted" printed a criticism — telling the student to write the
diagnosis. The criterion text is itself the statement of what was wanted and it
is already the heading.

The marker writes like a VCAA examiner's report: it addresses the RESPONSE and
not the student, names the command term when the answer misread it, gives no
praise, and says what a full-mark response would have contained.

An annotation was a strikethrough over the whole phrase, off in its own card.
Both were wrong: a strikethrough means DELETE THIS when the point is LOOK HERE,
and lifting the phrase out of the paragraph loses the thing that makes it land.

**The Quizzes hero and the shelf under it share one calculation**
(`quizzingSummary`, beside `quizDeckStats`). The hero computed its own inline
and disagreed with the deck faces three ways, all of them visible to a student:

- **The adjusted score.** The faces read `effectiveScore`; the hero read the
  raw `score`. A student who marked their own written work saw the results
  screen say 78%, the deck face say 78%, and the panel above both say 60% —
  the exact failure quizDeck.js's own header describes, on the one surface
  that had never been fixed.
- **An unscored attempt is not a zero.** `sum + (a.score || 0)` counted an
  attempt whose marking never came back as nought and divided by it anyway.
- **"Last 5" has to mean the last 5.** Attempts were ordered on `date`, which
  is written as a DAY, so every sit in one afternoon tied and the winner was
  whatever order PostgREST returned. Ordered on `created_date` now, and the
  label says what it actually averaged rather than promising five.

The second tile is TREND, not "best score all time". A personal record only
changes when you beat it, so it sat unmoved for weeks, and it is set on your
easiest quiz by construction — a trophy, not a measurement. `trend` differences
the last five against the five before, needs `TREND_MIN` on BOTH sides (one sit
either way is the difference between two papers, printed as a direction), and
is null rather than 0 when there is not enough — 0 means "holding steady" and
must not double as "I don't know yet". The tile says how many more sits unlock
it rather than printing a dash forever.

Attempts on a DELETED quiz still count: deleting a quiz does not delete its
attempts, so "all time" spans quizzes no longer on the shelf. That is the
intended reading — losing your best score because you tidied your library is
the worse failure — but it is why the hero's best can exceed every face below.

**A "wrong only" retry is not a sit, and four readers treated it as one.**
The retry button plays the questions you missed as a quiz of their own, so its
score is on a different scale (it is made of your hardest questions by
construction) and its answers are keyed by their positions IN THE RETRY. Every
consumer that read it as a normal attempt got something visibly wrong:

- `retrievalStrength` took it as the quiz's latest result, so the fading list
  read "Mathematical Methods — wrong only · 0%" — a student who had just done
  the right thing, told their retention had collapsed, under a renamed quiz.
- `quizDeckStats` read `user_answers` against the PARENT question array, so one
  press of retry made every number on that deck face arbitrary from then on,
  and pressing it again served a set chosen at random.
- The Quizzes greeting and the "run it back" strip averaged it in: "You scored
  0% last time" printed directly above a card reading 60% BEST.
- `weakSpots` attributed the miss to whatever question held that index in the
  parent, and `buildDrillQuestions` then drilled it.

New attempts carry `extra.is_retry` and record the PARENT index (`_sourceIndex`
rides on the question). `isRetryAttempt` also matches the title suffix, which is
the only trace older retries left; `isLegacyRetry` is the ones whose indices
cannot be trusted and are skipped rather than half-believed. The split rule
everywhere: a retry COUNTS as activity ("3 tries") and never as a MEASUREMENT
(best, average, last score, what is left to fix).

**One page, one next move — and eventually NONE.** Quizzes carried five: a
mistake-bank panel, a "next quiz" strip, and a three-panel rail (losing marks /
command terms / fading fastest). That collapsed to one rail (`workQueue`), and
the rail is now gone too: /MistakeBank answers the same question properly —
questions missed more than once are its "Sit again" tab, individual dropped
marks are its whole reason to exist — so the rail was a second, smaller answer
to a question another screen owns, taking 380px off the shelf beside it.
`workQueue` is deleted; `weakSpots`, `retrievalStrength` and
`buildDrillQuestions` are what it was built from and are KEPT, with a note
where it stood, because twice now an "unused" symbol here has marked a
half-wired feature rather than dead code.

The single-tab `Tabs` went with it. **A tab bar with exactly one tab is chrome
pretending to be navigation**: nothing can be switched to, and the only thing
it carried that was not decoration was the count, which belongs beside a
heading.

**A PACK IS A FIXED WIDTH, so a wider container does not make the shelf
better.** `PACK_W` has to stay fixed — the same pack is dealt on the flashcard
shelf and one per row on a phone is the right call there — so taking the rail's
380px just moved the dead space from beside the list to the right of it.

The first answer was CSS `columns-2` at xl, and against REAL DATA it was
worse. Most students have one or two quizzes per subject, so the columns filled
with single cards at unequal heights and the page became a zigzag of headings
starting at four different vertical positions. Balancing a masonry needs
sections of comparable size and these are not — which a fixture of three
quizzes per subject hid completely, and one screenshot of a real account made
obvious. **Check a layout against the shape of the data somebody actually has.**

It is stacked bands — one subject, one row, scrolled through. **The rhythm is
what makes it read:** every heading starts at the same x, so the eye runs
straight down the subjects instead of hunting for the next one. And each header
ends in A RULE TO THE END OF THE ROW, which is what turns a left-aligned row of
fixed-width cards from a hole into a shelf: the rule terminates the band, so
the space beside two packs is margin somebody chose rather than somewhere
content failed to reach. Free, and it does the job the columns were attempting.
The colour is a SPINE rather than a dot, because Subjects already identifies a
subject that way and the two shelves listing a student's own work should not
label them differently.

**With no quizzes the whole section is not rendered.** The featured strip above
already makes the one ask, so a heading, a toolbar and a large dashed empty box
would be three more things saying "you have none" — and the toolbar's own
generate button made THREE buttons for one dialog on a single screen, which is
the exact paper-cut this page had already been through once.

**A MISTAKE AND A QUESTION ARE DIFFERENT SIZES, and they get different
treatment.** The bank is for small specific errors — a criterion the assessor
wanted, a phrase that cost a mark, a wording the marker flagged. Those you can
drill in thirty seconds and rehearse on a schedule. A whole exam question is
not that; it is a SIT.

They were briefly the same thing. `autoBankRows` wrote a repeatedly-missed
question into the bank as a card, which gave a phrase-sized ladder to an
exam-sized thing, wrote rows on page load, and stored a clipped copy of the
stem as the card's criterion — which the runner prints as its heading, so a
long question arrived on screen cut off mid-word. It is deleted.

`redoQueue` replaces it and stores NOTHING. Which questions need re-sitting is
a fact about the attempt history, which is already loaded: questions missed
more than once, and questions carrying banked mistakes that have never been sat
clean. Derived, so it cannot go stale, double up, or disagree with the marks it
came from. /MistakeBank is two tabs — Fix is the drilling, Sit again is the
proving — and a re-sit plays through the existing retry path, so its results
land with parent-relative indices like any other attempt.

**A BANKED MISTAKE IS A FLASHCARDS ROW AND IS NOT A FLASHCARD**, and nothing
enforced that until it had leaked everywhere. `deckCards` (mistakeBank.js) is
the filter every DECK surface reads through — the shelf, /Review, Study, the
dashboard's due counts and retention, the exam/blurting/recall builders,
Analytics, sharing. Without it a "Mistake bank" deck sat on the flashcard shelf
beside Chemistry, its cards counted toward due totals and the forgetting curve,
and the exam builder was willing to ask a question made of one marker's note
about a phrase.

Applied at the READ, per surface, rather than inside the shim: /MistakeBank and
the Quizzes hero genuinely want those rows, and a global exclusion with an
opt-out is the kind of magic that silently empties a screen a year later. Two
reads are deliberately NOT filtered — the data export and account deletion,
which are about everything the student owns rather than about decks.

**A QUIZ MISS WENT TO THE FLASHCARD SHELF, and the filter was never wrong.**
`makeCardsFromMisses` was a button on the results screen that wrote every
missed question straight into `flashcards` with `topic: quiz.title` — the very
field `deckCards` filters on — so those rows were INDISTINGUISHABLE from real
cards. They sat on the shelf, in the due counts, in the forgetting curve and in
the exam builder. Nineteen files read through the filter correctly; this writer
simply went around it, which is why the reader-side audit above found nothing.

It is deleted, and nothing is lost, because both halves already exist and
neither stores anything: a dropped MARK banks from its own criterion through
`cardFromModule`, and a missed QUESTION is a SIT, which /MistakeBank's "Sit
again" tab derives from the attempt history. `autoBankRows` was deleted for
exactly this reason once already — a mistake and a question are different
sizes. The guard is on the WRITER rather than the reader now: the quiz surface
may only ever create a flashcard that `cardFromModule` built.

Rows already written cannot be told from real cards — that is what made them a
leak — so nothing is retagged; they simply stop accumulating.

**THE QUESTION IS KEPT WHOLE, AND RENDERED AS MATHS.** Every rung drills a
FRAGMENT — a criterion, a phrase, a model wording — and the question those
fragments came from was never stored. The only trace was `question_title`, a
sixty-character clip for a pill, which on a maths question is a formula cut off
mid-expression. `extra.mistake.question` holds it verbatim now and the drill
screen prints it through `MarkdownMath` like every other surface that prints a
question, as a quieter inset above the exercise: it is the CONTEXT for the
drill and never the drill itself. A card banked before it existed falls back to
its label rather than rendering an empty panel.

**The mistake bank is flashcards with a marker** (`topic: "Mistake bank"`), so a
banked mistake comes back through the SM-2 engine that already exists rather
than sitting in a list nobody opens — same move blurting's `makeCardsFromMisses`
already makes. The card asks for the FIX, never for the mistake; a card that
rehearses the error is the opposite of the point.

**Every mark a student can see, they can save.** One builder, `cardFromModule`,
over a mark rather than over a quote. There were two — one for a quoted phrase,
one for a missed criterion — and only the phrase one was ever wired up, so the
unquotable mistakes had no button. A lost mark NEVER fails to make a card: with
no fix and no `wanted`, the criterion text is a legitimate back, because it is
already phrased as what the assessor was looking for. A surviving imprecision
still needs a fix, or the card has no back at all.

Banking is keyed `q{index}:{criterion}` and guarded by a ref, not by state. Two
questions on one paper can genuinely drop the same criterion and both are worth
rehearsing, which the old bare-quote key made look already-saved; and a second
click landing in the same tick as the first read `banked` before React had
updated it and wrote a duplicate. The button also says *saving* until the row
exists — it used to claim saved before the write and roll back on failure.

**`/MistakeBank` answers "am I actually fixing these?"** — not "what did I get
wrong", which is a guilt list and a screen nobody opens twice. The headline is
a fraction of what is FIXED, the bar shows the pile shrinking, and repeats are
called out because a student told they have dropped one criterion four times
has one thing to fix instead of four.

**REHEARSAL IS NOT PROOF, so "fixed" has two levels.** The SM-2 counters
measure whether a student can recall what the assessor wanted, on a card, in
isolation, after being reminded four times. That is worth measuring and it is
not what a SAC asks — so clearing the ladder makes a card `drilled`, not fixed.

`ladderDone` reads `repetitions`, and both halves of that matter. It asked for
two consecutive good recalls, which did not mean what it said: SM-2 keeps
`consecutive_good` and `consecutive_easy` as SEPARATE streaks and each rating
resets the other, so a student who rated a card Good then Easy — two clean
recalls, the second better — sat on a maximum streak of one and could never
finish. And two recalls only puts a card on the SECOND rung, so a mistake could
be called rehearsed having never been asked to spot the error in its own
sentence or rewrite it. `LADDER_COMPLETE_AT` comes from drill.js, so "passed
every module" and "which rung am I on" cannot disagree.

A MISTAKE is fixed when it has cleared the ladder AND a later sit of its own
question recorded its criterion as earned. A CASE — one question and every
mistake on it — is closed only when all of them are fixed AND a later sit
scored FULL MARKS, because a student can earn the criterion they drilled while
dropping a different one in the same answer, and calling that finished is the
trade the screen refuses.

The evidence comes from `extra.question_results[].criteria`, which the player
now records: the marking already produced the per-criterion verdicts and was
throwing them away. `clearedBy` matches criterion text exactly, then by
containment of at least twelve characters — the same refuse-rather-than-guess
rule `criterionIndexFor` uses, because crediting a student with a fix they did
not make is the one error this screen exists to prevent. A card with no source
question (every card banked before the gate existed) reports on the ladder
alone rather than being held one rung short forever.

Slipping is their LAST answer, not their history, so a card with four early
lapses since recalled twice reads as going the right way.

**A fixed mistake can be cleared out, and is asked about ONCE.** `start`
snapshots which cards were already fixed, so the prompt at the end of a run
names only what that run finished — a prompt on every visit is nagging, and a
pile that never empties makes the headline fraction meaningless.

Clearing writes `retired_at`, the field /Review already uses for "I know this",
and its reasoning holds exactly: the only other exit from a review queue is
`is_active: false`, which destroys the card, so a student who had genuinely
fixed something had to choose between being asked forever and losing it before
revision week. The card survives, leaves every queue in the app (due.js reports
`known` before it checks anything else), and comes back with one tap — which is
the only reason this is safe to offer on a routine screen. `clearedCount` is
lifetime, so an emptied bank still says what it was.

**The bank is a shelf: subject, then topic.** A flat list has one order, worst
first, which is right for "what next" and wrong for the other thing a student
does here — sit down before a SAC and work on ONE subject. Every level plays
what its own count says, and that count is READY rather than total: "Review 6"
that turns out to be one card due and five scheduled next week is the small lie
that costs this screen its credibility. Topic comes from `extra.mistake.topic`,
never the card's `topic` field, which is the constant "Mistake bank" and has to
stay that way or the review shelf splits the bank into a deck per quiz.

**The ladder is visible now** (`LadderTrack`). It was the most useful thing
about the bank and completely hidden: a student saw one exercise, rated it, and
had no way to know whether that was the first of two or the fourth of five. A
rung this card can never build — no quote means no spot — is struck through
rather than left pending, and struck-through steps come out of the denominator,
or a card with two reachable rungs caps at 40% and reads as permanently
unfinished.

READY IS NOT DUE. `due.js` counts a never-reviewed card as *new* on purpose —
a fresh sixty-card deck must not report sixty overdue. But a mistake banked an
hour ago is not unopened material; the student got it wrong this morning. The
page passes "due or new", so a bank with five mistakes never opens on "nothing
due today", which is the dead end the screen exists to avoid.

**The bank DRILLS, it does not show you the answer.** A two-sided card is
RECOGNITION, and recognition feels like learning because the answer looks
familiar when you see it — the exact illusion the landing page calls out by
name. So a mistake gets harder as the student gets it right (`drill.js`):

  RECOGNISE  first time. What they wrote, what would have scored. There is
             nothing to retrieve yet; asking somebody to produce a wording
             nobody has shown them is a test, not a drill.
  SPOT       their own sentence, with the words that cost the mark to be found
             in it. The first rung asking for a JUDGEMENT rather than a memory,
             and the only one that works on their words rather than a model
             answer — which is what makes it transfer, because in a SAC nobody
             has underlined anything.
  CLOZE      the model wording with the load-bearing terms removed, and those
             same terms as the word bank. No invented distractors — every word
             belongs in a gap, so there is nothing to eliminate by feel.
  REPAIR     their sentence, editable, rewritten so it would score, marked by
             the model against that one criterion. Production anchored to what
             they actually wrote: a smaller and fairer ask than a blank box,
             and it teaches the edit rather than a replacement text.
  REDO       the whole question again, marked. NOT a rung — it is the gate past
             the ladder, and it lives in `clearedBy` because it is evidence
             rather than rehearsal.

The rung is read off `repetitions`, so nothing new is stored and a lapse drops
the card back down the ladder WITH the scheduler rather than leaving it hard
while its interval collapses. `keyTerms` blanks what the CRITERION turns on —
words in both the criterion and the answer — never a stopword, never the
opening word (a passage that starts with a hole has no context before it), and
three gaps at most.

`buildSpot` is a word diff between the quote and what would have scored: the
words in one and not the other are exactly what the mark turned on, so nothing
is generated and nothing is guessed. Two limits, both learned from the render:
the FOUR most load-bearing differences only (longest-first, the same proxy
`keyTerms` uses), because a casual sentence against a tight model phrase
differs almost everywhere and flagging six of eight words is not a drill; and
never more than half the sentence, because "most of this" is a rewrite, which
is the rung above. `gradeSpot` counts a wrong tap against a right one, or
tapping everything wins.

**A rung that cannot be built falls back rather than degrading, and the
fallback CASCADES** — no quote means no spot, and if the wording also has
nothing blankable it keeps falling to recognise. Checking one level down and
stopping renders an empty exercise.

The model SUGGESTS a rating and highlights that button; the student still
presses one. An app that schedules a card off its own verdict has taken the one
judgement only they can make — whether they knew it or guessed. A failed
marking call is not a dead end either: the model wording appears and they rate
themselves, which is the rung below.

The review runs ON the page. A review screen that sends you elsewhere to review
is not one. It grades through `sm2.js` — `calculateNextReview`, the rating
scale and `reviewPatch`, moved out of SpacedRepetition.jsx unchanged for
exactly this, the same move `mastery.js` already made. Two schedulers for one
card is how an app starts disagreeing with itself. `reviewPatch` names the
columns so the derived `_mastery_score` cannot reach a table with no column for
it — PostgREST rejects the whole row and the student loses the rating.

Provenance rides in `extra.mistake` (criterion, quote, question, cost), because
grouping by criterion cannot parse it back out of question prose that will be
reworded. Cards banked before it exists still count, still review and still
show their state; they just cannot be grouped. And `unit` is CONSTANT — the
shelf keys decks on subject|topic|unit, so putting "Lost mark" there split one
student's bank into two decks per subject.

**Handwriting goes to `VISION_MODEL`**, not the prose default — Saver included.
A downgraded model produces a wrong transcript and the transcript is what gets
MARKED, so the saving comes out of the student's marks. Mathpix's `v3/strokes`
endpoint takes the exact shape `ink.js` already produces and is purpose-built
for this; it is not wired up, and doing so needs an account and a key.

**Marking is itemised, and the itemisation is the truth.** `quizMarking.js`
returns criteria (what the assessor wanted, each got or missed, each worth n
marks) and edits (word-level swaps in the student's own words). If the model
states a total that contradicts its own criteria, THE CRITERIA WIN and the
number is recomputed — a total that visibly disagrees with the list under it
costs the marking all its credibility. The denominator always comes from the
question, never from the model, or a marker can silently rescale a score.
`MarkPanel` renders it with the landing page's own pen strokes (`PenMarks`,
extracted from `MarkedWord` and put on design tokens). It REPLACES the prose
panels rather than joining them — the same finding stated twice is worse.

**THE CRITERIA ARE THE LEDGER. Annotations are evidence for it, never a second
verdict.** They used to be two independent judgements and they contradicted
each other in front of the student: the criteria said which marks were dropped,
and the annotations, chosen separately by the model, put "Cost a mark −1" on a
phrase with nothing forcing agreement. A clean 3/3 could sit directly above a
sentence underlined in red and told it cost a mark. So `linkAnnotations` binds
every annotation to a criterion, and the link decides what it may claim —
missed criterion → it cost exactly that criterion's marks; earned criterion →
imprecise, cost nothing; linked to nothing → it may not bill a mark it is not
attached to. Marks lost is the sum of the missed criteria and nothing else,
which is `outOf - marks` by construction, and every "costing you" figure on the
screen comes off that one subtraction (`markLedger`).

`criterionIndexFor` REFUSES rather than guesses — index, then exact match on
normalised text, then containment of at least 8 characters. Unlinked is safe
and visible; mislinked blames the wrong mark, which is what the join exists to
prevent. Watch `Number(null) === 0`: coercing the index attached every unlinked
annotation to the first criterion on the page, silently and plausibly.

**ONE MARK PER QUESTION, AND `quizScore.js` IS IT.** A student photographed a
header pill reading **3/5** sitting eight inches above a red **0/5** on the same
card, over an answer box that said "No answer written". Eight readers worked the
mark out for themselves and disagreed about both halves of the fraction:

- **The reconciliation existed and nothing read it.** `normaliseMark` has always
  recomputed the total from the criteria when the model's stated figure
  contradicts them — that is the rule the whole panel rests on — but the
  reconciled number lives on `fb.mark.marks` and every other reader took
  `fb.marks`, the raw claim. So the small panel was right and the big number,
  the score, the saved attempt **and the XP payout** were all wrong.
- **The denominator was hand-rolled** as `q.type === "mcq" ? 1 : (q.marks || 5)`
  in four more places, which reads 5 for a multipart question worth nine. It is
  the same expression this file already records being fixed three times.
  `quizScore.test.mjs` scans the tree for it now, and for `fb.marks` inside
  QuizPlayer, because both render perfectly and are simply a different number
  from the one beside them.
- **A BLANK ANSWER SCORES ZERO, whatever the marker says.** That 3/5 was awarded
  to text that does not exist, and no amount of reconciliation catches it when
  the criteria come back equally invented. The only legitimate way a blank
  answer scores is the student's own "I answered this on paper" box.
  `blank` is false for anything answered by SELECTION — a legacy MCQ, and a
  multipart question whose parts are all MCQs, whose joined answer is correctly
  the empty string however well it went.

`questionMark` returns BOTH `auto` (what pays XP and what is persisted) and
`awarded` (`auto` + self-marked, what the student sees). Anything printing a
number reads `markFor(i)`; anything paying out reads `.auto`.

**And where the fraction legitimately differs from the list under it, the panel
SAYS SO** — one sentence, because said separately "nothing scored" appeared
directly under a 4/5 on a question marked from paper.

**The review card is part-aware too, and was not.** `userAnswers[index]` is
empty for a multipart question (its parts are keyed "3a", "3b") and
`q.model_answer` is undefined (the model answers live on the parts), so every
multipart question reviewed after marking printed "No answer written" above "No
model answer provided" and offered the self-mark box for a question that had
been answered in full. The answer comes through `answerTextFor`, the model
answer through `modelAnswerFor`, and the self-mark box is gated on
`currentMark.blank` — the SAME test the zero it explains was computed from. A
model answer that genuinely does not exist renders no panel at all rather than a
box headed "Model Answer" containing "No model answer provided".

**The ink pad holds one line.** Write a step, it is recognised, it lifts off
the pad into the typeset stack above, the pad clears. That is the whole
anti-crowding design: nothing accumulates on the writing surface. Recognition
is Claude vision over the upload path that already exists — no new dependency,
nothing new on the server. A small in-browser digit model was the alternative
and it handles isolated digits and nothing else: no fractions, roots, integrals
or superscripts, which is to say it fails on exactly the maths this is for.

Every recognised line stays editable before submission. A student marked down
for the transcriber's mistake would be invisible to us and infuriating to them.
The transcript is what gets marked; the strokes are session-only, because the
saved answer is a plain string like every other answer.

## Quizzes: one sit, from the shelf to the scored hand

**"The core loop — make a quiz, sit it, get marked, see results — had never
had one end-to-end design pass."** It had four screens and each one worked its
own numbers out. `src/lib/quizSit.js` is the arithmetic for the whole journey
now, pure, and `quizSit.test.mjs` holds it (36 checks, 35 injections, all
biting against a green baseline).

**THE SHELF'S HEADER WENT BACK TO HOW IT WAS, by request.** "Bring back the
old header for the quizzes." This release had replaced the coach strip, the
"Your quizzing" hero, the mistake-bank panel and the "Next quiz" strip with one
`ShelfHead` card, on a measured argument (70% printed three times, the quiz
count twice). The argument was true and the student liked the old look better,
which is the Study revert's lesson a second time: **a page somebody likes is
changed by fixing its fault, not by replacing its look.** `ShelfHead.jsx`,
`nextSitLine` and the `?v=shelfhead` probe are deleted, and the header,
including Saved answers above the hero, is the pre-release one.

**ONE FIX SURVIVED, AND IT CHANGES NO PIXEL:** which quiz the "Next quiz" strip
names. It was a RANDOM quiz for a library never sat (a different one every
visit) and otherwise `quizzes[0]`, whichever row came back first, empty quizzes
included. `nextSit` picks it now, in this order, and the strip's wording is
exactly what it was:

- **low** — the last sit was under `LOW_SCORE`, **at least a day ago**. Not
  the same day: running a paper straight back is rehearsing answers you just
  saw, and the results already offered the questions missed.
- **new** — never sat, newest first.
- **stale** — last sat `STALE_DAYS` or more ago, longest first.
- **lowest** — otherwise the lowest last sit.

**THE TABLE BEFORE A SIT** (`PreSit`) replaced a two-step mode pop-up that
asked "how do you want to take this quiz?" with nothing on screen about the
quiz. One sheet: the card, questions · MARKS · about how long, best and last
sit, then Practice or Timed SAC with the clock set right there.

- **The SAC clock hand-rolled its marks** as `Number(q.marks) || 1`, which
  reads a nine-mark multipart question as one mark — the `q.marks || 5` bug in
  its fifth place. `paperFacts` goes through `normaliseQuestion`; the test
  scans the tree for the hand-rolled form.
- **THE SAC PROMISED WHAT THE PLAYER DID NOT DO.** "Per-question feedback is
  turned off until you finish" — and nothing in the player checked for a SAC,
  so options went green and Ace ate cards in exam mode. `handleSubmitAnswer`
  holds every verdict in a SAC now, and the table's pile reads "answered"
  rather than a "0 won" that sat there for the whole paper. The sheet's line
  and the player's hold are asserted together.

**THE SIT IS FULL SCREEN IN BOTH MODES, WITH ONE EXIT.** Practice sat in the
page frame under a "Back to Quizzes" pill ABOVE the player's own ✕, and only a
SAC went full screen — so the journey changed shape halfway. The player's ✕ is
the exit (`leave`): practice offers to save your place, a SAC asks once.
`QuizTable` claims the Ace stage as `"quiz"` (ranked under the reaction that
plays when the marks land): the corner launcher stood under him, and on a
phone it stood on Next.

**THE RESULTS ARE THE HAND, IN MARKS** (`ScoredHand`). They opened on a star in
a tinted tile, "71%", and under it "2 RIGHT · 4 TOTAL" — a percentage of MARKS
over a count of QUESTIONS, so a four-mark answer that earned three read as
wrong directly under a figure that counted the three. Now every question comes
back as the card it was dealt as, face down on the felt, turned one at a time:

- **The count is the cards** (`marksShown`): only a card that has finished
  turning adds, so "5 of 7 marks" is the cards being added, not a number
  animating on its own. The percentage appears once they are all in.
- **A written answer the marker has not returned STAYS FACE DOWN** and adds
  nothing. It is not a zero (`cardState` → `pending`), and when the marks land
  those cards turn. If the marking failed, the hand's percentage IS the
  MCQ-only fallback that gets saved — asserted, along with the full case
  equalling `attemptScore(...).autoPct`.
- **Full, part, missed, and MISSED IS `needsDrill`.** "You lost marks on 2"
  sat beside "Redo the 1 you missed" with nothing saying which was which. The
  red cards are exactly what Redo re-asks and amber is dropped a mark, so both
  sentences can be checked against the cards they counted. Shape carries it
  too (tick, dash, cross), the CVD rule.
- **THE DECK CARD TURNS** (`rankTurn`) when a sit beats the best and the new
  best is a different rank — "First sit. This quiz's card is a Jack now." A
  retry never turns it; `Number(null)` is guarded so a null best reads as a
  first sit.
- The reveal is CAPPED (`handTiming`) so a thirty-question paper does not hold
  anybody through six seconds of turns; under reduced motion it is simply up.
- The question list in the sidebar shows only on the question-by-question
  view: on the verdict the hand IS the list, and every card is a button.
- **The time stopped counting at hand-in** (`finishedAt`). It printed
  `Date.now() - start`, which kept ticking while a student read their marks.

**ACE REACTED TO THE WRONG NUMBER, OFF-CENTRE, OFFERING A DELETED BUTTON.**
Three bugs in one six-second appearance:

- He fired on finish with MCQs right over ALL questions, so every written
  answer counted as wrong and a 71% paper got "Rough one". He reacts to the
  SAVED score now, after the marker (or the fallback).
- `AceReacts` was centred with `left-1/2 -translate-x-1/2` on the moving
  element, and **framer-motion writes its own inline `transform`**, which
  replaced Tailwind's translate outright — so he started at mid-screen and the
  bubble ran off a phone. A full-width row centres him now. Any `motion.*`
  that animates x/y/scale must not be positioned with a Tailwind translate.
- One of his lines offered to "turn the misses into cards" — the button the
  mistake-bank section records deleting. A mascot advertising a removed
  feature is "retire something, grep the copy", in his voice.

The "Quiz marked!" success toast went too: on a phone it sat over the top bar,
and the hand turning over already says so.

Draw it with `scripts/_floorProbe.jsx?v=hand` (a paper still marking, a
finished one that turned the deck card, and thirty questions), and the real
page through the network harness — both themes, 390, reduced motion,
and judged on the clock: the count must only rise as cards land.

## A dropped mark is saved where it is shown

**"Make it easier to select a mistake to send to the mistake bank when marking
a quiz. This UI and UX must be more seamless."** Banking a mistake took a tour.
The verdict said "save the ones worth rehearsing from the marks below" and
offered one button, which LEFT for /MistakeBank before anything from this quiz
had been saved there. To save one, a student went through the questions one at
a time, opened each mark and pressed a button at the bottom of its body, under
the wording and the fixes, which on a long mark was below the fold. Four
dropped marks was four trips, and "Save all" fired one toast per card.

**THE VERDICT CARRIES THE TRAY** (`BankTray`). Every bankable mark on the paper,
grouped by question, with the marks that COST something already ticked, and one
button: "Save 3 to my mistake bank". The whole row is the checkbox, because a
ten-pixel box to aim at on a phone is a control nobody uses twice. The bank is
offered as a destination only once nothing is left to save. What starts ticked
is `bankTray.js`, and it is three rules:

- **a mark that cost something is ticked**, which is why the student is here;
- **a note on the wording that cost nothing is listed and NOT ticked**, or the
  bank fills with things that never cost a point;
- **a question LEFT BLANK is listed and NOT ticked.** Every criterion on it is
  "lost", so ticking them would turn one unanswered question into four drill
  cards, and an unanswered question is a SIT, which "Sit again" already derives.
  The mistake/question split `autoBankRows` was deleted over, kept.

**THE SAVE IS ON THE MARK'S HEADER**, so keeping one is a tap whether or not the
mark is open. On a phone it drops to its own line under the words; beside them
it squeezed the criterion into a column one word wide. It says **"Save
mistake"**, never a bare "Save", because the card it sits on already has a Save
(for the whole answer) with the same bookmark beside it.

**ONE SAVE PATH.** `bankMarks` takes one mark or a batch, claims every key in the
ref before the write (the double-click guard), writes them with
`Promise.allSettled` so one failure does not discard the cards that landed, and
releases only what failed. **One toast a sit**: the first save names the place
and links to it; after that the row says "in bank" itself, because six toasts
for one decision is six interruptions.

**AND A MISTAKE BANKED ON AN EARLIER SIT READS AS BANKED.** The saved keys lived
in the player's state, so they lasted one sit. A re-sit from /MistakeBank is
made of questions already in the bank, so dropping the same criterion again
offered it as new, and every attempt would have banked another copy.
`alreadyBanked` matches a live bank card on quiz, the question's index IN THAT
QUIZ (`_sourceIndex` on a re-sit) and the criterion text. A CLEARED card does
not count: clearing is "I have fixed this", and dropping it again is the one
piece of evidence that says otherwise. The tray, every mark's button and "Save
all" read the same set (`inBank`), so they cannot disagree about what is saved.

`bankRun.test.mjs` holds the rules and the wiring. Draw it through the network
harness: sit `?play=q1` to the verdict, at 1280 and 390, in both themes, and a
re-sit from /MistakeBank for the already-banked case.

## The Mistake Bank: one pile, worked from the top

The page organised the same mistakes three ways (a subject accordion with a
Review button per subject AND per topic, six state filter chips, and the full
list), drew each one's state four ways (a dot, a border, a bar segment, a chip),
and offered four buttons that each started a review. A drill run then ended on
"3 of 4 recalled", when what a run changes is where each mistake sits on its
ladder. `src/lib/bankRun.js` is the model, pure.

- **ONE PILE.** The headline is the fraction fixed, over one slot per mistake in
  ONE colour (`pileOf`), fixed at the end. Five colours needed a five-entry
  legend, and the rows already say each one's state. Past `PILE_SLOTS_MAX` it is
  a bar, because a slot a pixel wide is not a slot.
- **ONE ORGANISATION: subject bands** (`bankBands`), the Quizzes shelf's idiom of
  a colour spine and a rule to the end of the row. Subject is the unit a student
  sits down with before a SAC. The topic rides on each row, and a repeated
  criterion carries its count there (`2×`) rather than in a panel above the list.
- **ONE PRIMARY BUTTON** plays what is ready; each band drills its own. The
  ladder is on every row at every width (it was `hidden sm:block`, so on a phone
  the most useful thing about the bank disappeared).
- **THE ROW'S LADDER IS `stepsFor`, NOT THE COUNTER.** `ladderFor` reads the rung
  off `repetitions`, and when that rung cannot be built for this mistake it marks
  it skipped and lights NOTHING, while the drill serves the rung below. Found by
  driving a real run: the tracker lit no step, the drill served See it again, and
  the run reported the card as done.
- **THE RUN REPORTS THE LADDER** (`DrillRun`, full screen on `SitScreen`). Each
  rating says what it did, read off the card before and after through the real
  scheduler (`moveOf`): climbed, CLOSER (Good inside a rung's range, "one more
  good to reach Fill it"), held, slipped back to the start, rehearsed to the end
  and waiting on the question, or fixed. The end groups the run that way, offers
  to clear what it fixed (asked once, at the moment it became true), and sends a
  rehearsed mistake to Sit again. **Every key in both animate targets**, or a
  quick rating freezes the card mid-deal, tilted.
- **A RE-SIT IS A SIT**: the pre-sit table, then the real player full screen,
  scored as a retry so it moves no average and no deck card, with answers keyed
  to the parent's indices.
- **THE FOOTER SAID BANK CARDS "ALSO SHOW UP IN SPACED REPETITION".** They do
  not: `deckCards` takes the bank out of every deck surface, on purpose. And an
  empty command-term panel no longer draws a card apologising for itself.

`bankRun.test.mjs`: 27 checks. The sweep put 27 bugs back across the tray, the
page and the restored header, and every one was caught against a green
baseline.

## Revision: one folder per SAC, and everything in it

**"Make revision its own tab. It should hold every mistake, weak point and strong
answer for each topic or SAC, so they can drill all of it in one place and see
how they are tracking on the key knowledge."** The pieces existed on four
screens: dropped marks on /MistakeBank, the mock exam inside Study's Revision
Mode, weak cards on the flashcard shelf, and saved answers in a panel on
Quizzes that nothing drilled. What a student actually asks the week before a
SAC is "am I ready for THIS one", and no screen answered it. `/Revision` is that
screen. The student chose all four directions: SAC folders, an outline plus AI
suggestions, an answer bank with a ladder, and Revision absorbing both the
Mistake Bank and Revision Mode. `src/lib/revision.js` and
`src/lib/answerBank.js` are the models; `revision.test.mjs` (22 checks) and
`answerBank.test.mjs` (18) hold them.

### A folder is a row that already exists

Every planner SAC is a folder (`subject_assessments`), and every subject taken
has an exam folder (`user_subjects`). What a folder adds lives on that row's
`extra.revision = { topics, points }`, so there is **no new table and no
migration**. `revisionPatch` merges into `extra` and the test asserts it keeps
everything else on the row.

- **SCOPE IS TOPICS, MATCHED EXACTLY** (`inFolder`, on normalised text). Fuzzy
  matching would put a deck called "Redox" in a folder about "Redox and
  galvanic cells" and claim the student had covered it. A folder with no topics
  covers the whole subject, and the card SAYS so until they pick.
- **A topic the SAC's title names is SUGGESTED, never applied.** The scope sheet
  flags it ("named in the SAC") and leaves it unticked: a title is a hint, and
  ticking for them would scope a folder off a guess.
- Past SACs sit under a fold, most recent first; a finished SAC is not what to
  revise for.

### Key knowledge: what they SAID, and what they PROVED

The folder's checklist is dot points, entered four ways: **paste** (free),
**photo** (transcribed word for word), **suggest** (drafted from the study
design), or **type**. Photo and suggest are one call each at `revision_points`,
8 chips, premium. A drafted point says *suggested — check it against your
outline* until it is edited, because an AI's guess at a teacher's outline is
not the outline.

`splitOutline` strips bullets and numbering, drops headings, and glues a line
onto the one before ONLY when that line is unfinished (it ends in a comma or a
joining word, or runs 60+ characters without a full stop). The first version
glued every line that started lowercase, which merged half of a real outline
into run-ons.

**SAID IS NOT PROVED, and the bar draws both.** A point rated *Got it* is a
claim. A point that scored full marks on a check is evidence. `readiness`
counts each item as proved, said or open:

| | proved | said |
|---|---|---|
| a point | full marks on its latest check | rated Got it |
| a mistake | fixed | drilled |
| an answer | learned | four good recalls |

The proved part is solid green and the said part is hatched (`.ready-said`),
with a legend. "Ready" is their sum and the lead says how many of them are
proved. A deck card is never counted, because nobody banked it for this SAC.

**TEST ME IS A REAL QUIZ, not a fourth marker.** It builds one question per
point (up to `CHECK_MAX`), through the job tray (kind `check`, the quiz lane),
and sits it in the real QuizPlayer through PreSit and SitScreen. The quiz
records which point each question tests (`extra.revision_check.points`), and
`alignCheck` pairs them by the model's own numbering and drops a question it
cannot place rather than guessing.

Proof is DERIVED from attempts, so it cannot go stale:

- the LATEST marked check counts, and only full marks proves;
- **an unmarked answer is no evidence either way** (`Number(null)` is 0, which
  would file every unmarked check as a fail);
- the newer of the rating and the check decides the state, so somebody who
  failed a check, studied, and rated it Got it is not held at "missed" forever.

The calibration line only speaks about points that were checked: "You rated 2
Got it. Of the 2 checked, 1 held up and 1 didn't."

### The answer bank: a strong answer is drilled until it can be written cold

Flashcard rows with `topic: "Answer bank"`, a constant `unit` and
`extra.exemplar`. `deckCards` takes them off every deck surface, the same rule
the mistake bank keeps and for the same reason.

- **YOUR OWN ANSWER IS SAVED ONLY WHEN IT SCORED EVERY MARK.** Otherwise the
  button saves the MODEL answer. Learning an answer that lost marks rehearses
  the loss; its dropped marks belong in the mistake bank.
- It is saved from the question's header ("Save answer" or "Save model
  answer"), or from the verdict's **Worth learning word for word** tray, which
  lists every written answer at full marks with one button.
- **Old saved answers move in with a TAP, never on page load.** "Start learning
  it" makes the card. The guard walks every effect body on the page by paren
  depth; its first draft only caught `cardFromSaved` written literally inside
  an effect, so an effect calling `moveLegacy` would have passed.

**The ladder** (`answerDrillFor`), read off `repetitions` like the mistake
bank's:

- **READ.** The answer, and what earned its marks.
- **FILL.** The words the criteria turned on, blanked.
- **REBUILD.** Every word reduced to its first letter. Graded IN ORDER, as the
  longest common run of words, with spelling ignored. A paraphrase or the same
  words shuffled is the gist, which is the rung above.
- **WRITE.** The question alone, checked for the load-bearing terms. A maths
  answer has none (`keyTerms` wants words of four letters), so it shows the two
  answers side by side and the student rates themselves, the failed-marking
  rule.

Learned needs the whole ladder AND a seven-day interval. A rung that cannot be
built cascades to the one below (`answerSteps` strikes it through), and
`DrillRun` runs answers and mistakes in one run, reporting "learned" beside
"fixed".

**`buildCloze` HAD BEEN DROPPING GAPS ON EVERY LONG ANSWER.** It placed gaps by
scanning the text in order for terms that were sorted LONGEST first, so a term
appearing before the longest one was never found. On a short mistake wording it
rarely showed. On a full answer the fill rung was struck off as unbuildable,
and only a screenshot showed it. Terms are placed in reading order now, and the
test runs a long answer.

### What Revision absorbed

- **`/MistakeBank` redirects** to `/Revision?view=mistakes`, keeping its tab
  (`fix` / `redo`). The page itself is `MistakeBankView`, exported and drawn
  inside Revision with its look unchanged; its actions moved into
  `useBankActions`.
- **The mock exam is a folder's Mock tab.** ExamMode takes a `scope` and draws
  ONLY that folder's questions. Its source tiles had been counting the whole
  subject under a header counting the folder ("0 Flashcards" over a tile
  reading 6), so the test now requires every count over the pool to start with
  `inScope`.
- **Study has five techniques.** `/Study?tab=exam` forwards to Revision, to the
  named subject's exam folder when the link carries one.
- **Every link was repointed**: Ranked's mastery move, the queue's resit and
  mistakes rows, the subject hub's lead, Progress's door and its Revision Mode
  row, the runway's "Revise for it", the planner's mock session and the
  weak-topics panel. Ace's map says so too.
- **Revision is a primary nav tab** in both navs. On a phone that makes six
  bottom cells, 60px each at 360, and none clips.

### On a phone

Six folder tabs do not fit 390px at a readable size, so the strip SCROLLS. A
cut label at the edge reads as a fault, so the edge that has more FADES, and the
selected tab is scrolled into view by hand (not `scrollIntoView`, which also
moves the page). A `?tab=mock` link lands with Mock visible and selected. The
date in a folder's eyebrow is one unit (`whitespace-nowrap`), because "Thu, Oct"
and "29" wrapped onto two lines. A folder with nothing in it draws no drill
button: a disabled one above the three ways to start is a dead control.

**THE REPAIR RUNG WAS LABELLED "FIX IT"**, a banned word, on the drill every
mistake runs through. It reads "Rewrite it" now, and `revision.test.mjs` scans
everything Revision prints (comments stripped) for the banned list.

The sweep: 33 injections against a green baseline, exit code and `FAIL` both
observed. Four were silent at first and all four were missing test cases, not
weak guards: the write-to-rebuild cascade, `allRight` with one term missing,
the order of past SACs, and the exact `?tab=exam` condition (`&& false` still
matched a span scan).

**What could not be verified here:** the photo, suggest and Test me paths were
driven against stubbed model responses. The real model's numbering in
`alignCheck` is the part most worth watching on the first real check. Draw the
page through the network harness. `scripts/_floorProbe.jsx` has no Revision
view, because the page is all data and the harness is the honest drawing.

## Anything can be tagged for a SAC, and the folder counts it

**"Make it so you can tag any resource for a certain SAC, and then it's all
attributed and can be sorted for revision, and analytics."** A folder held what
matched its TOPICS, which is a guess about what a student was revising for; a
deck called "Electrolysis" for a SAC on "Redox" was invisible to it. The student
chose all four options: every kind is taggable (decks, quizzes, mistakes,
answers, mind maps, AI chats, study time, planner sessions), tags ADD to topics,
tagging is a chip on each item plus an Add sheet in the folder plus auto-tagging
from inside it, and the analytics are a folder panel and a Progress filter.
`src/lib/sacTags.js` is the writing and the analytics; `folderMember` in
`revision.js` is the one reading; `sacTags.test.mjs` holds both (24 checks, 43
injections, every one biting).

### A tag is a claim the SAC makes, on the SAC's own row

`extra.revision.claims = { decks, quizzes, mistakes, answers, maps, chats }` on
the `subject_assessments` row. **No migration, and nothing is written to the
thing tagged.** Three reasons, and the first is not a preference:

- **A DECK IS NOT A ROW.** It is every card sharing a subject and a topic
  (`deckKeyOf`, normalised), so the only place its tag can live without writing
  to sixty cards is somewhere that names the pair — and a card added to the deck
  later is tagged with it, which a per-card tag never would be.
- **Every resource's `extra` belongs to another feature** (`extra.mistake`,
  `extra.exemplar`, `extra.revision_check`), and a tag spread over a stale copy
  of it would undo their work.
- **One SAC, one row**, so a folder, a chip and the Progress filter read one set.

**STUDY TIME IS STAMPED INSTEAD** (`extra.revision_for` on the session row, at
the moment it is saved), because a session is an event that already happened FOR
something and a deck is a resource whose purpose can change. The Study page has a
"Studying for" chip (`FocusChip`, `studyFocus.js`: this tab, today only) and
every session saved while it is set is stamped through `withStamp` — the shared
`handleSessionComplete` AND the flashcard review, which writes its own row. A
quiz's session carries `extra.quiz_id`, so its time follows its quiz; older rows
are matched by the title in their notes. Planner sessions are stamped from a "For
a SAC" field and by Strategise, and the folder counts them kept.

**AN EXAM FOLDER IS NEVER OFFERED AS A TAG.** It already holds the whole subject,
so a tag on it could only say nothing.

### Membership: tags add, and things follow what they came from

`folderMember` is ONE set of predicates read by the folder's contents, its
run-up and the Progress filter — three readers that each worked it out would be
three answers to "what is in this SAC". In a folder: its topics, OR tagged, OR
— for a mistake or a saved answer — the quiz it came from is in the folder; and
attempts follow their quizzes. A tag can only ADD, so nothing a student sees in a
folder today disappears because they tagged something else.

**A planned session is the SAC's when stamped or built for it, never by subject
alone** — the runway's rule: a Chemistry session on Tuesday is not prep for every
Chemistry SAC on the calendar.

### ONE QUEUE PER SAC, AND IT RE-READS THE ROW

Tags and the folder's own points, topics and history share ONE `extra.revision`,
so a points edit built off a copy read before a tag landed would write the old
claims straight back — silently. `patchSac` (useSacTags.js) queues writes per
SAC, re-reads the row before building each patch, and broadcasts the saved row
so every chip on the page (and Revision's own copy) takes it. Revision writes a
SAC only through it; the test refuses a direct `SubjectAssessment.update` there.

### The chip, and where its list goes

`ForChip` is on every deck and quiz pack (compact, a fourth 28px gutter button),
every banked mistake and saved answer, the open mind map, and the chat's header.
It is not drawn when there is no SAC to tag for. **Its list is PORTALLED and
fixed to the chip's rect**, because the mistake and answer rows clip their
overflow and cut it off — and it FOLLOWS the chip on scroll rather than closing,
because the tap that opens a chip near the fold also scrolls it into view, and
the first version closed the instant it opened. **Except in the console**: the
chat's palette is scoped to `.console`, so its list stays in place, and
`consoleInk.test.mjs` now allows ForChip's console preset while refusing
`ink="console"` from outside the room and refusing to portal it.

### Made from inside a folder, tagged for it — and said first

The Material tab's "Or make one for it" links carry `?for=sac:<id>`: a quiz, a
deck, a mind map, an AI chat, or study time. Each landing page reads it
(`parseFor`, which refuses anything but a SAC key), opens what the link promised,
shows `ForNote` ("Tagged for Chem · SAC 2 — Remove") BEFORE anything is made, and
claims what it makes. A map is claimed when MADE, never when opened: opening a
subject's map to look at it is not a claim that the subject is on the SAC. The
guards pin each claim's CONDITION with its call, because `if (false) setClaim(…)`
still contains the call — the `&& false` lesson, met again in this sweep.

### The folder: Material and the run-up

- **Material** is what the folder revises FROM — decks, quizzes, maps, chats —
  and every row says WHY it is there: "Tagged" (with the tap that removes it) or
  the topic that matched (with no Remove, because removing a topic match from
  here would be a button that did nothing). "Add to this SAC" is one sheet over
  everything the student owns, this subject first; a topic match shows ticked and
  locked. `?chat=<id>` and `?map=<id>` are the deep links its Open buttons use.
- **The run-up** (`RunupPanel`, a ruled section, not a card): minutes, sits and
  their average, cards reviewed, planned sessions kept — over RUNUP_WEEKS whole
  Monday weeks ending today or on the SAC. **Whole weeks, so the four bars ARE
  the total**: a 28-day window starting mid-week put days into the figure no bar
  drew. Minutes go through `countableByDay`, retries are never sits, and every
  figure is null rather than 0.
- **Readiness over time is the one thing nothing recorded**, so it is written: a
  snapshot a day on the folder's row when it is opened (`historyPatch`, null when
  today already reads the same, never for an empty folder). It is what the folder
  showed that day and never reconstructed — the bank already says nothing records
  when a mistake was fixed.

### Progress narrows to a SAC

The subject filter gained a SACs group (coming, or finished inside the run-up
window) in the SAME control, because two filters could be set to "Chemistry" and
"a Methods SAC" at once, which is no question. `sliceByFolder` slices the inputs
through `folderMember`, so the report and the folder cannot disagree.
`studyEvents` now carries topic, notes and extra so it can.

**What could not be verified here:** none of it ran against the real database.
The harness's PATCH handler now writes to the fixture row it names, so a tag is
read back by the next GET — the way the real one would — and every surface was
driven that way at 1280 and 390, in both themes and with reduced motion.

## The marker was told to be an examiner and shown none of the rules

**`subjectExaminerPrompts.js` carries 35 subjects of real study-design detail**
— the mark allocation conventions (M/A/C, "exact form or the answer mark only",
"show every step"), the key VCAA terminology, a per-subject list of how
candidates actually lose marks, and the full command-term table. Six surfaces
import it. **The one that MARKS did not.** QuizPlayer took `getLatexRules()`
and nothing else, so the prompt instructed the model to "WRITE LIKE A VCAA
EXAMINER'S REPORT" and to "use the command term" with the command-term table
sitting unused two imports away. The app's own "collect nothing you don't use"
rule, inverted, on the highest-stakes call it makes — the one whose errors come
out of a student's marks.

**And the prompt argued with itself.** It said *"Be lenient on phrasing"* above
conventions stating that a decimal cannot earn a mark the question asked for
exactly. Both instructions are defensible; together they are a coin toss the
student pays for. The line is gone, and the leniency that was actually meant —
spelling, notation written legibly another way, word order, none of which VCAA
penalises either — is stated in the rubric, so removing it did not simply make
the marker harsher.

**`markingSystem(subject)` is the one composition**, and it is a SYSTEM BLOCK
rather than more prompt. Everything in it is identical for every mark in a
subject; only the questions and the student's answers change. Left inline it
was re-billed at full rate on every marking call, which is why the profile
"could not be afforded" without anyone ever deciding that. Hoisted, it bills at
~0.1x after the first hit, and that is what pays for the worked marks too.

**A BLOCK UNDER THE MODEL'S MINIMUM CACHEABLE PREFIX DOES NOT CACHE, and
nothing says so** — it is sent in full, billed in full, and reports
`cache_creation_input_tokens: 0`. The minimum is per-model and is NOT monotonic
across generations, so `MIN_CACHEABLE_PREFIX` is a table: 512 tokens on current
Sonnet and Opus, 1024 on Sonnet 4.6, 4096 on Haiku 4.5. A bare examiner profile
is ~865–1170 tokens and would have been UNDER the floor on Sonnet 4.6; profile
plus worked marks plus rubric is ~2000–3000 and clears every model marking runs
on **except Haiku 4.5**. That exception is real: `SAVER_EXCLUDES` is empty on
purpose, so a Saver student's marking runs on Haiku and this block is not cached
for them. `cachesFor(subject, model)` answers that per model instead of
pretending one number covers it, and an unrecognised id gets the STRICTEST
floor, because guessing generously is the silent direction.

**`getLatexRules()` IS the block the profile already appends for a math-heavy
subject.** Sending both prints the delimiter rules twice, which is duplicated
instruction and duplicated cached tokens, so they are added only when the
profile did not carry them.

**WORKED MARKS BEAT MORE ADJECTIVES.** The prompt already told the model to
write like an examiner, at length and accurately. Instructions DESCRIBE a
standard; they do not SET one. Where the line sits between 2 and 3 marks on a
three-mark "explain" is a calibration, and a calibration transfers by showing a
marked response. `examinerReports.js` holds them, each a complete mark in
exactly the shape the marker must return — so the output schema is demonstrated
rather than described.

**`source` IS PART OF THE DATA.** "A VCAA assessor awarded this 1 of 3" and
"these are the published conventions applied to a written answer" are different
claims, and a model told the second is the first has been miscalibrated on
purpose. Every exemplar declares which it is and the prompt PRINTS it.
Everything shipped is `study-design`; `examiner-report` requires a `cite` and
the test enforces it.

**DISTRIBUTIONS SHIP EMPTY, DELIBERATELY.** VCAA publishes the percentage of the
state at each mark per question — the most examiner-like datum there is, and
the app has never had it. What exists is the CARRIER: the shape, the reader, the
prompt section, and the absent case. No figures, because there is no honest way
to produce "31% of students earned this mark" from anything in this repo, and an
invented percentage attributed to VCAA is the failure `closingFacts` refuses on
the first-run screen, one screen further in and much harder to catch. Paste real
figures into `DISTRIBUTIONS` and every reader starts using them; the test
exercises that path against a fixture so it cannot rot unused, and separately
asserts the shipped store is empty.

**`params.system` is how anything else gets a cached prefix.** The server's
`splitSystemAndUser` used to recognise exactly ONE prompt — it sniffed for
`VCE_EXPERT_SYSTEM_PROMPT` at position 0 — so any other stable preamble could
not be expressed and rode in the user message, re-billed in full however
unchanging it was. A caller declares one now; the old sniff stays as the
fallback. The field is scanned by `detectThreat` along with the prompt, or it
would be the one way past a check the single-field shape could not be got past.

**Both model calls in QuizPlayer send the identical block.** `askWhyRight` is
not marking, but it is the same subject and the same register, so sharing the
block means it reads the cache entry the marking call warmed rather than paying
for a preamble of its own — and "what the question was testing" is a command
term and a key skill, which is what the profile knows. The test scans BOTH
calls: a profile that reaches one and not its neighbour is the half-wired state
this replaced.

**There is no fine-tuning for Claude.** "Train it on examiner reports" cannot
mean weights. It means the profile, the worked marks, the distributions, and an
eval built from the sample responses the reports publish WITH their awarded
marks — which is also the only way to know whether any of this helped, and the
thing that would settle whether `SAVER_EXCLUDES` should finally gain
`quiz_ai_mark`.

## READY is the count. `isDue` alone was the wrong number everywhere.

**"50 flashcards, 10 have been done, it says 10 are due, even though it would
be 40."** Two separate bugs on one number, and the second had been on the deck
face for as long as the face has existed.

**NEW IS NOT NOTHING.** Splitting `new` off from `due` was right and stays
right — a freshly generated sixty-card deck is not a backlog, which is the
whole of `due.js` above. But `isDue` alone as a COUNT quietly deletes the new
pile: a deck of fifty cards a student had just made printed **"All caught
up"**, and their example printed **10**. `isReady` is due + overdue + new, and
every count of "what can I sit right now" reads it. The distinction survives
where it is USEFUL — /Review and AuditPile, which exist to take a pile apart,
and the per-card pill inside a deck, which has room to say which one it is.

**The word moves with the number.** "50 due" would be the phantom pile this
file was written to kill; "50 ready" claims nothing about being behind. Every
label went with the sum — the deck face, the deck screen's tile and button,
Dashboard, Study, Analytics, FlashcardPerformance. Under the button the deck
screen says the split once ("10 came up for review · 40 you have never
opened"), because a number has to be the whole pile and a sentence has room to
say what is in it.

**`.filter(isDue)` PASSES THE ARRAY INDEX IN AS `today`**, and it renders
perfectly. `Array.prototype.filter` calls back with `(element, index, array)`,
so `cards.filter(isDue)` is `isDue(card, 0)`, `isDue(card, 1)` … and a number
where an ISO date belongs does not throw: `from > today` compares a string
against a number and is false, so nothing is ever SCHEDULED, and `daysBetween`
parses NaN to 0, so nothing is ever OVERDUE. Every learned card came back
"due", **including cards scheduled next week.** That is the point-free form
anybody writes, so it is not banned — every entry point runs its `today`
through `dayOf`, which takes an ISO day and otherwise falls back to now.

Only a SCREENSHOT caught it. The sweep passed its own tests, and the fixture
deck of cards scheduled a week out rendered "12 READY" in the probe. A test
that calls `isReady(c, today)` explicitly can never see this — which is why
`scripts/_floorProbe.jsx?v=decks` draws the three deck states against real card
rows, and why `due.test.mjs` now asserts the POINT-FREE form specifically.

The other guard is a scan for `.filter(isDue)` used as a count, exempting the
audit surfaces BY NAME — and asserting those files still exist, because an
exemption pointing at a moved file silently covers nothing and the scan passes
either way.

`previewFor` moved with them, and the reason is worth keeping: the dashboard
card turns over on a promise ("here is the first one"), and Study plays
`isReady`, so on a deck of fresh cards the panel showed nothing while the
session behind it had sixty questions waiting. **A preview reads the same
predicate as the session it is previewing** or it is lying about the one
interaction the panel asks for.

## A question may only refer to material it carries

VCAA examines from stimulus — an extract, a data table, a case study — and the
generator, reading a textbook, writes like VCAA: *"Using Source B, explain…"*,
*"Refer to the case study on p.14"*. **Nothing in the saved quiz held Source
B.** So the question was unanswerable, the student wrote what they could, and
THE MARKER THEN MARKED THEM DOWN FOR IT — the app asking about something it
never showed them and then docking marks for the gap. Twice for one missing
artefact, the second time in writing.

`stimulus` is that material, reproduced in full on the question
(`normaliseStimulus`). It belongs to the QUESTION and never to a part, which is
what a real paper does: one source, then (a), (b), (c) about it. A bare string
is accepted — a generator will sometimes return one, and a source with no
caption is still a source; losing the material over a missing label is the
exact failure this exists to stop. A quiz generated before this has `null` and
every renderer draws nothing.

**It goes to THREE places and the third is the one that gets forgotten.**
`SourcePanel` draws it above the stem in the player and on the review card
after marking — feedback that says "you did not cite the 1962 figure" is not
checkable without the thing they were reading from — and `stimulusText` puts it
in the MARKING prompt, because an examiner asked to judge an answer to a
question they cannot read will mark it as recall failure.

It is drawn as a DOCUMENT and not as another of the app's panels: an inset
well, a rule down the left the way a block quote is set, the label as a caption
above. Half the skill being tested is reading the source, so a student has to
be able to tell at a glance which words are the examiner's. Selectable, and it
scrolls at a height rather than clamping behind a "show more" — a source you
cannot read all of is the same failure as no source.

**ONE RULE, FOUR GENERATORS, IMPORTED NEVER MIRRORED.** `STIMULUS_RULE` is a
long prompt string and pasting it into four files is the copy that rots: three
get a fix and the fourth quietly keeps shipping unanswerable questions.
`quizSchema.test.mjs` scans for it, the same guard `megaUpload.test.mjs` keeps
over the page price.

- The **main quiz generator** and **reshuffle** take `STIMULUS_RULE` and
  `STIMULUS_SCHEMA`. Reshuffle gets one extra line: it works from the QUESTIONS
  rather than the original file, so it cannot point back at anything.
- **Active Recall** takes `STIMULUS_RULE_INLINE`, because `session.questions`
  is a string array and there is no field to put a source in. Inlining it as a
  quoted preamble is correct there rather than a compromise — the question
  renders as one block of text, so it reads exactly like a paper.
- **ExamMode generates nothing.** It assembles questions out of quizzes the
  student already has, so its fix is to CARRY the source through
  (`normaliseStimulus` at the point of assembly) and draw it. Without that, a
  stimulus question arrives on the mock exam stripped of its extract, still
  saying "Using Source A".

**BOTH FORMATTERS REBUILD A FIELD WHITELIST**, which is exactly where a newly
added field is silently dropped — the question would still say "Using Source A"
and the source would be gone. Carried explicitly in both, and the test
round-trips it.

`referencesMissingSource` catches a dangling reference and is **deliberately
narrow**: it matches phrasings that point at a NAMED ARTEFACT the model was
reading and did not reproduce, never "the following", "below" or "above", which
refer to the question's own text, and never a bare "the graph", because a
question can legitimately describe one in words. Guessing wide throws away good
questions, which is the worse error. Nothing is stripped — a paper two
questions short is worse than one odd question — but the generate toast SAYS
how many, because the student is the only one who can press generate again.

## A question is repaired once and printed through maths, everywhere

**"These weird lines of symbols came up."** A Chemistry question reached a
student as `…$4.18\ \text{J g}^{-1}\ ^{\circ}\text{C}^{-1}$…(1 mark)\n(b)
Calculate…`. Two faults, neither the student's:

- **THE TWO CHARACTERS `\` `n` WHERE A LINE BREAK BELONGED.** A model writing
  JSON doubles every LaTeX backslash, and while doing that it doubles the
  newline escape too, so `\\n` parses to a backslash and an `n`. Every part of
  the question ran together with a literal "\n" between them, on every surface,
  including the ones that render maths.
- **SURFACES THAT PRINT THE TEXT RAW.** Revision Mode, Active Recall, the
  flashcard faces and lists, the audit pile, the AI history, the quiz editor
  preview and the mind-map gap prompts put question strings straight into a
  `<p>`, so `$\text{kJ mol}^{-1}$` arrived as exactly that.

**`cleanText` (`src/lib/questionText.js`) IS THE REPAIR, AND IT RUNS AT THE
RENDERER.** MarkdownMath and MathText both call it, and so does
`normaliseQuestion`, so no printer has to remember. A `\n` whose letter run is
a real command (`\neq`, `\nabla`, `\nu`, `\not`) stays a command; TeX's own
`\\` is left alone; code is never touched, because an Algorithmics question can
be ABOUT `\n`. The other direction of the same confusion is repaired too: a
model that did NOT double a backslash produces valid JSON that parses `\text`
to a tab then "ext", `\frac` to a form feed, `\beta` to a backspace. Inside
maths a control character followed by the rest of a WHOLE command name is
restored — whole, because command names are maximal letter runs. A line break
is restored only in INLINE maths: display maths is written on its own lines,
and `$$` then a break then `u = v_0 + at` is a physics student's initial
velocity, not `\nu`. Idempotent, which is what lets three layers run it.

**MARKDOWNMATH DRAWS A SINGLE LINE BREAK AS A BREAK** (`remarkSoftBreaks`, a
few lines rather than a dependency). CommonMark folds a lone line ending into a
space, so a repaired five-part question still read as one paragraph. Every
MarkdownMath call site renders model text, none renders hard-wrapped app copy,
which is what makes it safe to turn on everywhere.

**A FULL STOP AFTER A SHORT FORMULA STAYS WITH IT** (`rehypeGluePunctuation`).
KaTeX draws inline-blocks, a line may break after one, and Chrome takes that
break even past a word joiner (tried first), so a stem ended with a lone "." on
the next line. The pair goes in a `nowrap` span ONLY under `GLUE_MAX` visible
characters, because a long equation that cannot wrap overflows a phone.

**PARTS WRITTEN INTO THE STEM ARE LIFTED AT GENERATION, NEVER AT READ.**
`liftInlineParts` turns "(a) … (1 mark)\n(b) … (2 marks)" into a real
multipart question in both quiz generators, before anything is saved. It
REFUSES rather than guesses: every part must end with its own allocation,
labels must run a, b, c in order (so a chemistry answer's "(g)" state symbol
cannot become part g), there must be a stem, and a model answer must split into
the same labels or be empty. Never at read: a stored question's answer is keyed
by its bare index, and splitting it would read every attempt back unanswered.
Old questions get the line breaks and keep their shape.

**REVISION MODE SAT A MULTIPART QUESTION AS ITS STEM ALONE**, "answer the
following" with nothing following and a model answer of "". `questionAsText`
(quizSchema.js) is one question as one block: stem, then each part with its
allocation, an MCQ part with its options. **AND IT MARKED ACTIVE RECALL AGAINST
THE STUDENT'S OWN ANSWER**: `session.answers` is what the student wrote, and it
was printed under "Model Answer" and handed to the marker as the key. The
marker's real model answers are in `ai_feedback`; without one the marker judges
on accuracy.

`questionText.test.mjs` holds the repair, the lift, the renderers' wiring and a
scan of every `.jsx` for a model-written field printed as a bare child, with
two named exemptions asserted to still exist. 31 injections, every one biting
against a green baseline; the one that was silent at first was the guard's
fault (the quote repair had two copies and the fixture only reached one), and
the copies are one helper now. Draw it with `scripts/_floorProbe.jsx?v=qtext`,
and the real Revision Mode, quiz player and flashcard faces through the network
harness with the complaint's string as a fixture.

## Where numbers disagreed, and the five places they still did

**"Can you check the whole site for other places where numbers disagree."** The
answer was five, all visible to a student, plus two mirrors with nothing
guarding them. The shape is always the same and it is worth naming once: **two
surfaces answer one question, each is internally consistent, and nothing on
screen says which is right.** It never throws, lint and the build pass, and the
student is left to decide which of the app's own numbers to believe.

**THE QUIZ AVERAGE HAD FOUR DIFFERENT ANSWERS ACROSS SEVEN SURFACES.** Three
corrections, each invisible on its own, and every reader had applied a
different subset:

| | adjusted score | unscored dropped | retries excluded |
|---|---|---|---|
| Quizzes hero, deck faces, SubjectHub | yes | yes | yes |
| Analytics — headline, per-subject, AND the improvement delta | inline copy | **no** | no |
| AI performance analyser | no, raw `.score` | no, `\|\| 0` | no |
| The student's own DATA EXPORT, twice | no, raw `.score` | **no, and no coercion** | no |

That last row is the worst of them: `sum + r.score` over an attempt whose
marking never came back is NaN, so the export printed **"Average Score: NaN%"**
in a file the student downloads. `sitScores` / `averageScore` (quizDeck.js) are
the one answer now, and `quizDeck.test.mjs` scans for a reduce over `.score`
that is then divided — **which is how the fourth Analytics average was found at
all.** `quizDelta` was not in the manual sweep; the scan caught it, along with
the fact that it sorted on `date`, a DAY, so sits in one afternoon fell into
whichever half the rows happened to come back in.

**"THIS WEEK" MEANT TWO DIFFERENT WEEKS.** `date-fns` defaults `startOfWeek` to
SUNDAY. Nine surfaces passed `{ weekStartsOn: 1 }` or used `studyLog`'s own
`weekStart`; five took the default — Study (twice), Analytics (twice) and
StudyGoalsProgress. **On a Sunday those two groups are a FULL WEEK apart**, so
the dashboard and the Study page reported different totals for "this week" and
neither was wrong about its own arithmetic. Monday everywhere now, and
`studyLog.test.mjs` scans for the bare call — reading to the matching paren, so
a multi-argument call is judged on its own arguments rather than on the rest of
the line. It diverges one day in seven, which is exactly why a comment would
not have held.

**THE EXAM SIMULATOR PRINTED THREE SCORES FOR ONE PAPER.** A written answer the
student has not self-marked is PENDING — neither right nor wrong. The headline
divided by `total - pending`; the By Subject bars and the weak-topic list
divided by `total`, counting every unmarked answer as a miss. So one screen
showed 80% at the top and 40% underneath, and **told a student Chemistry was a
weak topic when all that had happened was they had not marked it.** `markedPct`
(quizScore.js) is the one denominator, `bySubject` tracks `pending` so it CAN
be applied, and it returns NULL rather than 0 when nothing is marked — grading
a submitted paper at the bottom band for work nobody has read is the same
mistake in a different direction.

**ANALYTICS' SUBJECT ROWS NEVER SUMMED TO ITS OWN HEADLINE.** The headline was
techniques + recall + blurting + QUIZZES; each subject row was the first three.
A student who mostly sits quizzes watched most of their term go missing from
the breakdown directly below the total that included it.

**AND THE TWO-TABLE TRAP HAPPENED A THIRD AND FOURTH TIME.** The study-log
section above says anything asking "did they study" goes through `studyEvents`
"or it will happen a third time". `StudyGoalsProgress` and the data export both
read `study_techniques` alone, so a week spent on quizzes and the activity
tracker was worth nothing on the dashboard's goal bar and missing from the
export's "Total Study Time".

**THE MIRRORS WERE FINE AND NOTHING WAS CHECKING THEM**, which is a different
risk and not a smaller one. `uploadPrep`, `megaUpload`, `storageBudget` and
`holdings` all pin their client/server copies. Two did not:

- **The level curve.** `xpSystem.jsx` opens with "Mirrors functions/awardXP.js
  — keep in sync" and nothing ever did. The server writes `current_level` off
  ITS copy while every screen draws the ring off the CLIENT's, so a changed
  exponent would put the stored level and the drawn one on different curves,
  permanently.
- **The ATAR bands.** Eight thresholds written out THREE times — `atarBands.js`
  (whose header says "KEEP THE THRESHOLDS IN SYNC"), `ranked.js`'s own `BANDS`
  with a tone on each row, and `atarBand()` in server.mjs. `ranked.js` derives
  from `atarBands.js` now and writes down only the TONE, which is the part it
  actually owns.

`mirrors.test.mjs` pins both. It parses BOTH sides as text and runs them —
server.mjs boots Express on load and `xpSystem.jsx` is a .jsx the test loader
will not resolve — which compares BEHAVIOUR rather than source, so a reformat
passes and a changed exponent fails. Verified by breaking each side in turn.

Two smaller ones fixed alongside: the data export read the STORED
`current_level` while every other screen derives it from `total_xp`, so it was
the one place able to print a stale level; and `bestScore` there was
`Math.max(...quizzes.map(q => q.score))`, which is NaN the moment one attempt
is unscored.

**Not fixed, recorded:** the server's week is **UTC** Monday
(`currentWeekStartUTC`) and the client's is **local** Monday, so the weekly AI
budget resets about ten hours late for a Melbourne student. Closing it needs a
timezone per account, which the server does not have, and it is a fixed offset
rather than two screens disagreeing. And four components are mounted NOWHERE —
`QuizStats`, `StudyStats`, `StudyAnalytics`, `WeeklyProgress`. Each carries its
own copy of a number computed elsewhere (QuizStats has its own inline
`effectiveScore`), so they are four future disagreements; they are left alone
under this file's own rule that twice an "unused" symbol here marked a
half-wired feature rather than dead code. Do not re-audit them — decide.

## Sharing: a column name nobody checked broke six features silently

**"Can you make sure flashcards can be shared between friends."** They could be
sent. They could not be ACCEPTED, and had never once been — and the audit that
established it turned up five more features failing the same way, all of them
invisible for the same reason.

**THE WHOLE CLASS IS ONE MISTAKE: a column the app names and the database does
not have.** PostgREST answers 400, the promise rejects, the `catch` prints a
generic toast or nothing at all, and lint, the build and every test pass —
because nothing in any of them touches a database. There is no runtime signal, so
these sit for months. `dbColumns.test.mjs` reads `supabase/schema.json` and now
scans the CLIENT half too (`entityTables()` + a brace-depth walker over the first
object literal of every `.filter` / `.create` / `.update`), which is what
surfaced all six at once:

- **`subject_code` is not a flashcards column.** Both share writers put it in
  the payload and `handleAcceptFlashcards` SPREAD that payload into
  `Flashcard.create` — so every accept 400'd. The knowledge was already in the
  repo: SpacedRepetition.jsx carries the comment *"schema has no subject_code
  column on flashcards — keeping the field would 400 the insert"* seventy lines
  above the share path that keeps it.
- **`shared_flashcards` / `shared_ai_results` name the receiver
  `shared_with_email`**, not `recipient_email` — only `friendships` has that.
  Account deletion read both with the wrong name, which rejected the whole
  `Promise.all`, so **"delete my account" failed for every student, always.**
- **`study_groups` has no `is_active`**, and `member_emails` is a `text[]` that
  a scalar `eq` can never match. Two separate reasons the group list came back
  empty on /StudyGroups and in the share dialog.
- **`group_flashcard_decks` has no `deck_name`, `created_by_email` or
  `contributors`** (they are `name`, `created_by` and `extra`), so a group deck
  has never been created.
- **`group_shared_resources` has no `imports_count` or `imported_by_emails`** —
  also `extra` — so sharing to a group failed and "already imported" could
  never be true.
- **`$or` is a Base44 / Mongo-ism.** `applyWhere` turns every key into an `eq`,
  so AIToolsHistory asked PostgREST for a column called "or": nobody on that
  page could see a friend to share with.

**A DECK CROSSES A BOUNDARY TWICE, and each crossing had its own answer.** Out
of the sharer's rows into a JSON blob, and out of that blob into the
recipient's rows. Three call sites, three different answers.
`src/lib/sharedDeck.js` is the one crossing now and it is two pure functions:
`outgoingCard` is what may LEAVE, `importedCard` is what may ARRIVE. Nothing is
spread in either direction.

- **A spread carries whatever the blob holds.** Today's writers whitelist six
  fields so nothing leaks; an older row, or the next writer somebody adds,
  carries the SHARER'S SM-2 state — and `retired_at` above all, which takes a
  card out of every queue in the app (`due.js` reports `known` before it checks
  anything else). Carried across, a friend would accept sixty cards and open an
  empty deck. The test asserts against the sharer's FULL row rather than the
  whitelisted blob, because that is the shape the leak actually arrives in.
- **`unit` survives.** The group importer dropped it, and the review shelf keys
  decks on subject|topic|unit — so an imported deck split away from its subject
  under a blank unit. The same constant-`unit` lesson the mistake bank records.
- **An imported card is NEW, not scheduled.** The group importer dated every
  card to tomorrow; `due.js` counts a never-reviewed card as new, which is the
  honest reading, and dating it hid a deck for a day on the screen the student
  imported it to use.
- **A card with no question or answer is DROPPED.** Both columns are `not null`,
  so one empty card would reject the insert and lose the other fifty-nine.

The test reads the flashcards column list out of `schema.json` rather than
restating it — a column list written down twice is what went wrong — and scans
the tree for the two shapes that render perfectly and are simply wrong: a
card-shaped literal naming `subject_code`, and a shared card spread into
`create()`. The scan matches on the literal's SHAPE (it carries `question` and
`answer`) rather than on what is near it: the window-based first draft missed
SpacedRepetition.jsx, where the literal and the `flashcard_data:` consuming it
are three hundred characters apart.

**`Promise.all` IS THE WRONG PRIMITIVE FOR A LIST OF INDEPENDENT WRITES**, and
account deletion was the worst case of it in the app. One unreadable table
discarded the other twenty-one reads; one rejected delete discarded every delete
that had already landed. Both phases are `allSettled` now, the tables are a
NAMED list (`accountTables`), and a partial failure says which part is still on
file — and **does not log the student out**, because signing somebody out of a
half-deleted account leaves them no way back in to see what is left or to ask us
to finish it. Same rule `uploadAll` already keeps.

## A blank page is a missing error boundary

**"I click a page and it's just a blank screen; refreshing loads it."** That is
a dynamic import that REJECTED. The 24 pages are code-split, so a navigation
fetches a chunk; when the fetch fails the lazy promise rejects, and with NO
ERROR BOUNDARY ANYWHERE IN THE APP React unmounted the whole tree — nav, rail,
theme — leaving white. The refresh works because it re-fetches `index.html` and
gets the current chunk names.

Which is usually the cause: a DEPLOY. A student holding an open tab has an
`index.html` naming `Dashboard-a1b2c3.js`; a deploy replaces it and deletes the
old file; their next navigation asks for a file that no longer exists. On a
site that ships often, every open tab is one navigation from a white screen.

`lazyPage` (`src/lib/lazyPage.js`) retries once after 400ms — which alone fixes
the transient case invisibly — then reloads, ONCE, guarded by `sessionStorage`.
The guard is not optional: an unguarded `location.reload()` on a chunk that is
missing for any reason a reload cannot cure spins forever, and the app goes
from broken to unusable and unreportable.

`PageErrorBoundary` catches everything else. `resetKey` is the current page
name, and that matters more than it looks: without it a boundary that has
caught once keeps rendering its fallback, so one bad page makes every OTHER
page look broken until a refresh — turning one failure into a broken app.

**Keep the `import()` a literal.** Rollup only splits on a static
`import('./pages/X')` it can see; a variable or template path silently
collapses all 24 pages into the main bundle, the build still succeeds, and
nothing notices. `routes.test.mjs` asserts it, along with the `lazyPage` name
argument matching its file — a wrong name there is invisible until the failure
path lies about which page failed.

## Compete is ONE object: a market

**Seven nouns all meant "a thing you can win"** — battles (`goal_competitions`),
duels (`study_duels`), call-outs, forecasts, progress bets, back-yourself bets
and the weekly league. Seven mental models, seven card shapes, 6,700 lines
across 24 components and a 1,087-line page. A student had to learn all seven
before they could do anything, which is why the page read as confusing however
it was styled. **Restyling seven objects gives you seven prettier objects.**

Polymarket's real lesson is not the look. It is that there is exactly ONE
object: a question, a price, a side, a resolution. You learn it once and
everything else is a variant. So a battle is a market on who wins it, a duel is
a two-outcome market, a call-out is a market with a clock, a SAC is a market on
a number, and hours and streaks are markets on a study log. `MarketCard` is the
only card; `src/lib/market.js` is the only model.

**THE PRICE IS THE CROWD, AND BEATING IT IS THE GAME.** `forecast.js` scored a
student against the HOUSE's base rate, which was right maths and the wrong
shape — a house number is not a market. The base rate is now only the PRIOR,
and you are scored against the price the crowd had reached when you took your
side. That one change is what makes it a market: the price means something,
early information is what pays, agreeing with it pays EXACTLY ZERO so nothing
is farmable by repetition, and no counterparty is needed — which matters
enormously at thirty active students, where a real order book would sit empty
and every market would read as broken.

The rule stays proper and `market.test.mjs` sweeps it to prove so. **K is 1 and
there is no clamp**, carried over from forecast.js where it was learned the hard
way: with the loss floored, extra confidence past the floor is free and the rule
goes improper in the tails.

**THE FIRST POSITION IS NOT THE PRICE.** `PRIOR_WEIGHT` is a pseudo-stake, so
one student putting 10 on 95% cannot move a market to 95¢ and have the next
person read one teenager's guess as a consensus — then be scored against it.

**YOU MAY NEVER HOLD A PAYING POSITION ON A MARKET YOU RESOLVE.** One rule,
stated about WHO rather than about which feature, and it closes the whole class
the old wagering layer died of:

- A **SAC mark** is reported by the student, so the student cannot back it.
  Their line is public and everybody else trades it — which is a better game
  anyway: being read by twelve people is more motivating than being paid for a
  number you typed. This is what makes real marks bettable at all.
- A **call-out's** caller and target decide its outcome, so neither may hold.
- A **battle's** competitors decide the standings.
- But a market on your own **study log** IS allowed, deliberately: the app
  measures that itself under the service role with the integrity caps on top.
  Betting you will study five days and then doing it is the product working.

**Cred, not XP and not chips.** XP drives level, rank and the ATAR, so staking
it makes the rational play "never bet" — a market where abstaining is optimal
is not a market. `chips.js` is already the weekly AI budget, so that word was
taken. Cred is granted weekly (`CRED_WEEKLY_GRANT`) and capped
(`CRED_BALANCE_CAP`); the Monday grant is a reason to come back that is not a
streak, and the cap stops a student who ignored Compete for a term arriving
with an unanswerable stack. It is TOPPED UP to the grant rather than added to.

**THE MULTIPLIER IS WHAT COMES BACK. It was 1/price, and that was WRONG BY UP
TO TEN TIMES.** The reasoning that shipped it sounded fine — a multiplier is how
a market prints what it believes, "1.61× yes" says *the favourite* to somebody
who has never met a probability, and the real cred sat in the tiles beside it.
All true and all beside the point: the largest figure on the card had no
relationship to money, on a screen where everything else is money. A longshot
card printed **7.24×** when the most that position could ever return was 1.8×.

The honest multiple is simple and it exists. A position returns `stake +
payout` and `payout = stake · K · skill`, so `back / staked = 1 + K · skill`.
The stake cancels. `returnMultiple` is that, `bestReturn` is the ceiling per
side at `CONVICTION_MAX`, and every figure a card prints is now a call a
student can actually place by dragging the slider to the end.

**THE 2× CEILING IS STRUCTURAL, not a setting.** `skill` is bounded in [-1, 1],
so at K = 1 the return is bounded in [0, 2] — and raising `PAYOUT_K` does not
lift it, because the escrow has to cover K · stake and the ratio against what
you put up is unchanged. A proper scoring rule whose downside is bounded by the
stake CANNOT pay more than double. Returns genuinely live in a narrow 1.0–2.0×
band; printing that narrowly is the price of printing something true, and
`market.test.mjs` sweeps the whole (p, price, outcome) space to prove nothing
escapes it and that the multiple equals the cred to within one rounded unit.

The ordering survived, which is what made the old number plausible: the
underdog still pays more than the favourite. Only the magnitudes were fiction.

Switching to real bookmaker payouts was considered and refused. It reopens the
farm the who-may-resolve rule closed — a market on your own study log is
allowed deliberately, and under a scoring rule backing a near-certainty you
control pays ~nothing while under a multiplier it prints cred — and a
pari-mutuel needs two sides this board will not have: four people all on YES
with YES landing is an empty loser pool and a market that pays nothing when you
were right.

**THE CONVICTION TRACK BEGINS AT THE ROOM'S PRICE, AND THAT DELETED A
PARAGRAPH.** A side and a strength are two controls over one number, so the two
could disagree and did: pick YES at 55% into a market already pricing yes at
80¢ and you are FURTHER from yes than the price is, so the rule pays you when
NO lands. Correct arithmetic, printed as a contradiction, under the side the
student had just chosen — and the panel answered it with a warning naming the
side they were really on, the line, and what to drag.

A warning that explains a control is a control that wants replacing. The RANGE
was the wrong thing: conviction ran from the coin flip whatever the price was,
so half the track was, for that side, a position on the other one.
`convictionRange` anchors the floor at what the room already pays for the side
picked, and the inversion is not warned about — IT CANNOT BE EXPRESSED.
`market.test.mjs` walks every price and every reachable conviction to hold
that, because the warning it replaced is gone and nothing on screen would say
so if it came back.

What is left is the reading that was buried in the sentence: HOW FAR PAST THE
ROOM YOU HAVE DRAGGED is the gap you are paid on, as a distance rather than a
subtraction of two printed numbers. Three things fall out of it:

- **The floor is the room's line OR the coin flip, whichever is HIGHER**, and
  the label says which. Under 50¢ a side already beats even money, so the coin
  flip is the real anchor there and "past the room" would simply be false.
- **A side the room has run past `CONVICTION_MAX` has no call left on it.**
  That is a fact about the market rather than an error, so it is REPORTED — the
  button is disabled and says "already priced in" — and the panel opens on the
  side that can still be backed rather than greeting somebody with a dead one.
- **Conviction is CLAMPED ON READ, not only where it is set.** The price is a
  prop and it moves: somebody else takes a side while the sheet is open and the
  floor slides out from under a handle nobody touched. That is the inversion
  arriving without anybody dragging anything.

**"If you're right" was a lie under a scoring rule, and it printed one.** A side
is not a position here; a DISTANCE FROM THE PRICE is. Take NO at 55% into a
market already pricing NO at 80¢ and you are further from NO than the price is,
so the rule pays you when YES lands — which the old panel drew as "If you're
right: −16", a negative number under the winning label in the winning colour.
The tiles name the two OUTCOMES now, the colour follows the sign of the money,
and when the two disagree the panel says so and names the conviction that would
actually back the chosen side.

**THE PRICE HISTORY IS ALREADY RECORDED, so nothing about the chart is stored.**
Every position carries its stake, its probability and its timestamp, and
`priceOf` is a pure function of the positions standing at the time — so
replaying them reproduces the path EXACTLY, including every frozen
`price_at_entry`, with no snapshot table and nothing that can drift from the
board it describes. `priceHistory` does it; the test asserts the reconstruction
rather than approximating it.

**It plots the PRICE and prints the return.** The price is the quantity with a
meaningful scale (0–100); the return is bounded in [0, 2] and is a different
number that must not share an axis with it. One line, never two — NO is
100 − YES, so a second line is the first one's reflection. It is a STEP chart
because it is a step function: at thirty students a market's week is three or
four steps with flat stretches between, and smoothing draws a line through data
that is not there. The y-window is padded but never narrower than `MIN_SPAN`,
since tight auto-scaling draws a two-point wander as a crash and a fixed 0–100
draws every market near even as a flat line.

**SHAPE CARRIES THE SIDE ON THE CHART, NOT JUST COLOUR.** The brand green and
the streak red sit at ΔE 7.0 under deuteranopia — fine everywhere else on the
floor, where the word "yes" or "no" is printed beside them, and NOT fine on the
step dots, where a bare mark was the only thing saying which way somebody
leaned. A circle against a square reads at 8px and needs no colour at all.
Anything on this floor encoding yes/no in those two hues needs a second channel
or a label; run the palette through a CVD check before assuming otherwise.

**A MARKET ABOUT YOU SORTS FIRST, whatever its heat.** "Twelve people are
trading your week" is the single most motivating sentence this app can put on a
screen and it is most of why this can be a retention engine rather than a
leaderboard. Otherwise the board is sorted by heat — conviction on the table
plus a clock running out — never by recency, which would put an untouched
question above one four people are arguing over.

**It is a different ROOM, on purpose — AND THE DARKNESS WAS NEVER WHAT MADE IT
ONE.** This note used to say the floor rendered identically in both themes and
that THAT was the point, on the focus-mode reasoning: a token that flips
underneath a deliberate inversion is the bug rather than the fix. Half of that
holds and half of it does not, and the difference is what the two screens are
FOR. Focus mode is a BLACKOUT — bright is the one thing it must never be, so a
token that could turn it white is a genuine fault and its ink stays literal.
The floor is not a blackout; it is somewhere else. A light floor does that
perfectly well as long as it is COOL SLATE where the app is warm cream, rather
than the dashboard with market cards on it.

So the floor has its OWN palette rather than no palette: `.floor` scopes about
thirty `--floor-*` tokens (index.css) with a light and a dark value each, and
it follows the app theme. A student who set the app light no longer walks into
a near-black page halfway through a navigation, which was the real cost of the
old rule and never something it intended. The class sits on ONE wrapper
(`Room`), which is what lets a `position: fixed` overlay inside the room — the
settlement reveal, the take-side sheet, the line dialog — inherit the palette
without being told which room it is in: custom properties inherit down the DOM
tree, and `fixed` escapes layout rather than the cascade.

**THREE TOKENS PER BRAND HUE, and each has a job.** `--floor-yes` is the FILL
and is the brand green on both floors, because a filled pill is bright either
way and near-black ink reads on it. `--floor-yes-ink` is TEXT and strokes and
is DEEPENED on light: `#58CC02` is about 2:1 on white, so a price printed in it
is a price nobody can read. `--floor-yes-rgb` is the same colour as channels,
for the seventeen places wanting a tint — Tailwind's `/40` modifier cannot
compute alpha from a `var()` holding a whole colour, and a tint of the BRIGHT
hue on white is invisible, so a tint follows the ink rather than the fill. The
two colours a student already reads as good and bad mean the same things on
both floors; only their depth moves. Third place on the league board taught the
matching lesson: `streak` red on a podium read as a warning.

**A DESIGNED ROOM DOES NOT LEAVE A CONTROL TO THE BROWSER.** `accent-color`
paints the filled half of a range track and leaves the rest to the user agent,
which draws it from `color-scheme` rather than from anything on the page — so
the floor's one slider came out as a `#3B3B3B` bar across a white card. The
`.floor-range` rule puts the gradient on the INPUT's own background with the
track made transparent, because a pseudo-element cannot take an inline style
and the fill position has to come from the value: `--range-fill` is that
position and `--range-ink` the hue, both set at the call site.

**EVERY WAY TO BREAK THIS IS SILENT**, which is why `floorInk.test.mjs` exists
rather than a comment. A misspelled token is an invalid declaration, so the
element simply inherits; a floor token used outside `.floor` is blank; the
`floor` class going missing blanks all of them at once. That last one HAPPENED
during the refactor — an earlier pass had already rewritten the string the edit
was looking for, so the replace matched nothing and the page rendered in
inherited ink. And `--floor-solid` is the one pair that swaps outright between
the floors, so sharing `--floor-on-bright` with the brand fills made the
primary button dark-on-dark the moment the floor went light. All four are
assertions now; only a screenshot caught any of them.

**ACE DEALS THE BOARD WHILE IT LOADS** (`AceDeal`). Opening the floor is an
ARRIVAL — a dark room a student has not seen, and the thing they are waiting
for is a table with cards on it — so the wait IS the deal rather than the grey
spinner this was the last screen in the app still showing.

**AND THE MASCOT HAS TO BE THE THING THAT MOVES.** The first version was six
cards springing in past a STILL DRAWING of him: `pose="toss"` set once,
`idle={false}`, `eyes={false}` — three switches that each turn his own motion
off, so the only animation was the cards and the character was a picture beside
them. A mascot who does not move while six cards fly past him is not dealing
them, he is watching.

He deals A ROW AT A TIME, which is what dealing onto a two-column table looks
like and is also what makes the flick legible: three beats with a real pause
rather than six at a speed where the arm never finishes travelling. Each beat
is toss → recover, and the recovery is `stand` because it is the biggest ARM
delta from `toss` in the pose table — `offer` was the first choice and its
hands sit almost where the toss leaves them, so at 56px the throw disappeared.
The cards fly from HIS corner, further for each row and column, so the six fan
out of one point instead of sliding in from the same offset six times.

Then `proud`, so the deal has a finish rather than a stop — and then he is
simply standing with `idle` ON and his own fidget system takes over. A SLOW
LOAD IS THE ONE CASE A LOADER CANNOT DESIGN FOR, and the answer is the
character's own behaviour rather than a loop that gets more annoying the longer
it runs.

**IT IS THE SKELETON, NOT A CURTAIN IN FRONT OF ONE.** The dealt cards are on
the same grid at the same size in the same places, so the content fills in
underneath and nothing jumps. An animation that plays and THEN hands over to a
loading state has made the student wait twice.

It reuses `pose="toss"` — Ace flicking a card out of frame and watching it go,
written for a gag and exactly a deal — so there is no new artwork and he
arrives the way he arrives everywhere else. `tone`/`card` are CLASS NAMES and
not colours, and they are passed the floor's literal inks taken from
`MarketCard`, because the room renders identically in both themes. Under
`prefers-reduced-motion` the cards are simply placed. `AceShuffle` stays right
for the other twenty-five screens: small, beside a line of text, out of the way.

## The deal was a third of a skeleton, and the mascot was a caption

**"Make the load animation look more like the page it loads into, and more
dramatic."** Both halves were real, and the first one was a bug.

**IT IS THE SKELETON, NOT A CURTAIN — AND IT ONLY WAS FOR THE CARDS.** The real
floor is a header strip, three tabs, a chip row, a board and a 300px tape rail;
`AceDeal` drew six card slots and nothing else, so every other region appeared
at once when the data landed. And the slot was `h-[132px]` against a real
`MarketCard` that MEASURES 316 at its shortest — three rows of that is about
550px of jump, on the one screen whose loader exists to stop the page
rearranging itself. Every region is drawn now, at its real size, and `SLOT_H`
is the measured height of the commonest card with MarketCard's own shape inside
it (kind row, title, the price well, the crowd row). Cards whose content runs
longer are taller and nothing can fix that; targeting the common one is what
makes the usual case seamless.

**THE WAIT GOES IN THE HEADLINE SLOT.** "Opening the floor…" used to be its own
line beside him — an element the real page does not have, and therefore one
more thing that vanishes. It sits in the `h1`, exactly where "You're holding 3
positions" is about to be, so the one honest non-skeleton element costs no
layout at all.

**THE DEAL IS FACE DOWN, THEN THE BOARD TURNS OVER.** Cards fly from his hand
as real `CardBack`s and the board turns in a WAVE — a diagonal out of his hand,
each card a beat behind the one before — into the skeleton. Six turning at once
is a transition; six turning in sequence is somebody turning them. The back is
the student's OWN if they have bought one, because the cred store's whole rule
is that owned has to be worn somewhere a person can see it.

`perspective` goes on the PARENT and the rotation on the child — an element
cannot supply its own vanishing point, and a `rotateY` without one reads as a
horizontal squash. MovePreview's card records the same lesson on the dashboard.

**HE IS BIG AND HE STANDS AT THE TABLE.** At 56px in a caption he was labelling
the wait rather than performing it: the arm is the only part of him that reads
as a throw and it had about nine pixels of travel. He overlaps the board's
near-left corner on purpose, and he CANNOT go further out — `Room` pads the page
by 16/24px and `max-w-6xl` leaves nothing at 1152, so a larger negative offset
is a horizontal scrollbar at some width, which is the exact bug `Room`'s own
header records. A halo in the GROUND colour is what separates him from the card
instead: the BrandMark glow idiom, pointed the other way.

### `CardBack` stretched its own lattice, and said in its comment that it did not

The weave is a `userSpaceOnUse` pattern — chosen, in that component's own
words, so the gauge "stays the same whatever size the card is rendered at,
because a CSS gradient lattice scales with the box and goes coarse on a big
card". It was drawn inside `viewBox="0 0 100 140" preserveAspectRatio="none"`,
**which scales user space with the box**, so the pattern scaled with it. On a
normal card that is a 20% error nobody would see. On the floor's 400×304 slots
the 8px weave came out at roughly 32×17 and skewed — the exact failure the
comment describes, produced by the line directly under it.

No viewBox, so user space IS CSS pixels and the gauge is constant at every size
and every aspect, which is what nineteen callers already believed. Two smaller
things fell out alongside, both because a room with its own palette had no way
in: `ink`/`soft` may now be passed directly, since `tone` goes through `alpha()`
which parses six hex digits and cannot read a `var()` — so inking a back in
floor tokens previously meant writing a literal into a floor component, which
the palette guard failed, correctly. And `medallion` is a prop, because 38% of
the WIDTH is right for a card shaped like a card and a dinner plate on a wide
one.

### Two guards learned the same lesson, one of them the hard way

`aceLoading.test.mjs` asserts the deal draws each region by name, that `SLOT_H`
is within the range of a real card, and that the lattice is not back inside a
stretched viewBox. All three verified by putting the bug back.

**A COMMENT NAMING A HEX IS NOT A HEX.** `floorInk.test.mjs` read raw source,
so the moment a floor component EXPLAINED why it does not write a literal — "so
inking it that way meant a literal #FFC800 here" — the scan reported the
explanation as the defect. That is the false positive `fnResult.test.mjs` and
`hookDeps.test.mjs` each had to learn, and the cost of not learning it is worse
than a red suite: the obvious way to make it green again is to delete the
sentence that says why. Comments are stripped before both scans now.

**THE SLOT IS TWO NUMBERS, because the board is one column on a phone.** 316px
is the shortest real card at 384px wide; at a 360px phone the card is 328 wide
and its title takes a third line — 338px, measured the same way. Six of those
stacked is another 130px of jump, which is the bug `SLOT_H` was added to close,
left behind on the half of the traffic that is phones. They live on the grid as
`--slot-h` rather than as two constants and a template string: a class cannot be
assembled, and a second copy of a measured number is the mirror this codebase
keeps deleting.

**AND HE IS NEVER OVER A CARD.** He stood at the board's left edge, on top of
the first one, for the whole wait — and the cards are the thing a student is
there to watch arrive. He deals from ABOVE the grid: his feet sit on the chip
row and he rises into the tab strip, so the only things he overlaps are two
rows of placeholder pills. He cannot be moved further OUT instead — `Room` pads
the page by 16/24px and `max-w-6xl` leaves nothing at 1152, so a larger negative
offset is a horizontal scrollbar at some width. Up is the direction with room in
it, and the lane is MEASURED: about 118px between the headline's baseline and
the grid, so he is sized to fit it rather than sized first and clipped after.

**THE THROW IS ALWAYS INWARD, and that is a constraint rather than a choice.**
The board is ONE full-width column on a phone, so a card starting to the RIGHT
of its slot extends the page and puts a horizontal scrollbar on it; starting to
the left runs into the margin and costs nothing. Measured: +90px of start offset
was 74px of overflow at 390.

Draw it with `scripts/_floorProbe.jsx?v=deal`, and judge it on the CLOCK rather
than on one frame — the deal, the turn and the finish are three different
screens.

**Minting is automatic, because an empty board kills a market site.** The first
person to arrive on Monday must find something to trade, and "create the first
market" is work nobody does. Minted on demand, deduped by a unique index on
(kind, subject, period, ref) so two students opening the board in the same
second cannot post the same question twice with the stakes split between the
copies.

**THE SCARCE RESOURCE IS TRADERS, NOT QUESTIONS, and the first version had it
exactly backwards.** It minted two markets per member per week over the whole
`user_profiles` roster: ~264 questions a week about ~132 accounts, most of whom
had not opened the app since the migration. Against that, ~30 active students
take maybe 110 positions between them in a week — **under half a trader per
market**, so most questions ended the week untouched and the floor read as a
site nobody uses.

The failure was structural rather than cosmetic: supply scaled with SIGNUPS and
demand scaled with ACTIVES, so the board got worse as the app grew. A market
has to do the opposite. The target is roughly fifteen to twenty questions,
which is five to seven traders each and a price that means something.

Three cuts get there, and none of them takes anybody off the board:

- **The activity gate.** Solo markets are minted only about students who have
  studied inside `MARKET_ACTIVE_DAYS`. Nobody can hold a view on a stranger who
  last studied in May — and it closes a live farm: a student under
  `MARKET_MIN_OBS` weeks gets prior 0.5, so "Will <dormant> study 5+ days?"
  opened at even and resolved NO with near-certainty. Taking NO at 97% paid
  **+125 on a 500 stake, risk-free**, across two hundred such markets.
- **One question per person, not two.** Streak and hours about the same student
  correlate so hard that holding both is one position taken twice. They
  alternate on the week and the address, so the board is not thirty streak
  questions one week and thirty hours questions the next.
- **PAIR THE ROOM UP.** `pairUpRoom` sorts by base rate and pairs neighbours
  into head-to-heads, so thirty students become fifteen markets with everybody
  still on the board. Two solo markets about two similar students are two
  private facts; ONE market asking which of them logs more is a question the
  whole room can hold a view on. Matched on the prior because an even question
  is the tradeable one — a mismatch prices at 90¢ and pays nobody. The offset
  alternates weekly so the same two are not rivals all term, and ties break on
  the address or two students swap places between board loads.

**The special lines are four more QUESTIONS, not four more objects.** `kind`
picks a glyph and a sentence and nothing else — same card, same gesture, same
`payoutFor`, same sweep. That is the line between a variant and a feature, and
it is the line this rebuild was about. `versus` is the pairing above; `cohort`
is the whole board's week as one question (best value per row on the floor —
one market, thirty people with a genuine view, and nobody needs to know the
subject); `longshot` is deliberately unlikely, with the threshold ESCALATING
until the base rate is actually long, because a longshot the room clears most
weeks is a question with a bad name; `prep` comes off an assessment already on
somebody's planner.

**A SAC LINE IS OPENED ON AN ASSESSMENT, NOT TYPED.** `openMarkMarket` took a
free-text subject, a slider and a date, none of which the app checked against
anything it already knew — so "Chem" and "Chemistry" were two subjects to every
screen that groups by one, a line could close on a day no SAC was happening,
and nothing connected the market to the SAC. Which made reporting the mark a
SECOND act of typing: `window.prompt`, into a market, out of 100, while
`subject_assessments.score` and `out_of` — columns shipped since migration 0002
— stayed null on every row in the database. An input with no column and a
column with no input, for the same number, on two screens.

It reads the planner now. Everything but the line comes off the row, and THE
ROW IS WHAT SETTLES IT: the mark is entered once on the planner (`MarkEntry`),
and `reportMark` reads it back off `subject_assessments` rather than accepting
a number from the request body — the rule every other settlement here keeps,
reached on the one endpoint that had been ignoring it. The two screens cannot
disagree about one mark because there is only one mark. `markPercent` is the
one conversion, shared with the server, so the percentage under the box is the
percentage the market settles on; a missing half returns NULL and never a zero,
which would resolve a market as a fail for a student who has not typed it in.
The dedupe index does the rest: `ref` is `sac:<assessment id>`, so one line per
SAC, and the dialog hides the ones already called rather than offering a row
that produces a 409.

**AND A LINE IS PRICED AGAINST THEIR OWN RECORD.** Every SAC market opened at
0.5 whatever it said, which is the same hole the activity gate closed on the
weekly lines: "Will they score 95+?" from a student averaging 58 opened at even
money and paid whoever took no, on a fact anybody with a calendar could see.
`priorForLine` is Laplace-smoothed rather than the raw share, so four-from-four
does not open at 100¢ and leave nothing to trade, and clamped either side for
the reason `PRIOR_WEIGHT` exists — an opening price nobody can profitably
disagree with is not a market. Under `MARK_MIN_OBS` past marks IN THAT SUBJECT
it refuses, opens even, and the card says so; a Methods mark tells you nothing
about a Chemistry SAC, so nothing is borrowed across subjects. The dialog
states what the prior will be built from BEFORE the line is set — "off your
last 4 Chemistry marks, averaging 75%" — because the room is about to be handed
their average and that is the most useful thing this screen can tell them.

**THE SUBJECT GETS THE ROOM'S READ, AND NO CRED IN ANY BRANCH.** They cannot
hold a position — they report the result — so the floor used to tell the one
person the whole board was trading absolutely nothing. `selfLine` is what they
get instead: how many people are reading them, which way, and where the price
landed. On settlement `calledOf` puts it in the same `SettlementReveal` as
everybody else's payout, sharing one seen-set, keyed `called:<id>` so a subject
result and a position result on one market cannot swallow each other. `missed`
is drawn in the CAUTION ink and never the loss red — the number on that card is
a real school result, and an app that prints a sixteen-year-old's SAC mark in
the colour it uses for a lost bet has started editorialising about their
schooling. `selfRecord` keeps the running version and REFUSES under
`MARK_MIN_OBS` closed lines, the same floor as the calibration curve; its
`drift` is signed, because a student who clears every line is not
well-calibrated, they are sandbagging.

Nothing in any of it is farmable, because no branch moves cred toward the
subject — which is what lets the mark stay self-reported.

**A mark needs somewhere to be READ, or the input repeats the failure it
closed.** The planner prints "Marks so far" under the upcoming list, derived
from the rows already loaded. Six of them: this is a glance at how the term is
going, not a transcript — a full record belongs on Analytics.

**The planner mints PREP and not a mark market, and that is a deliberate
deviation.** A SAC mark line is the best content this board has and
`openMarkMarket` already builds one — on request, by the student it is about.
Minting those automatically would publish "this person has a Chemistry SAC on
Friday" and put a sixteen-year-old's mark up for the room, for someone who
asked for neither. Streak and hours are already auto-minted about everyone, but
a MARK is a different order of private than an hours total, and consent nobody
sought is not something a settlement can hand back. So the planner mints the
question beside it — whether they START — which resolves off the study log that
is already on the board, publishes no mark, and is the better question anyway.
The mark line stays one tap away, opened by the person whose mark it is.

**FRIENDS MAY NEVER SPLIT A PRICE — BUT THEY MAY NARROW A VIEW**, and the
difference is everything. A friends-only *market pool* is the obvious fix for a
floor full of strangers and it makes the real problem strictly worse: five
friends means five possible traders per question and a price that means
nothing. Thin markets need CONCENTRATION — the same arithmetic that rules out
an order book here. School fragments it harder still at two to five students
each, and is worth having later as a TEAM dimension ("Melbourne High vs
Brighton" is one market both schools trade) rather than as a pool.

So `ROOMS` are a VIEW of one floor. Everybody trades the same market at the
same price; a room only decides which of them are LISTED. The rule was never
about what may be shown — it was about what may be PRICED, and this note used
to conflate the two. Three rooms: **Everyone** (the floor, always offered),
**Friends** (people you know, plus yourself — the most motivating market on the
board is the one about you), and **Whole cohort** (`cohort` and `longshot`, the
questions about nobody in particular).

**A ROOM WITH NOTHING IN IT IS NOT OFFERED.** A student with no friends yet
never sees a Friends tab, rather than meeting an empty one on their first
visit; and the page falls back to Everyone if the room they are in empties
underneath them. Switching rooms resets the kind chips, because a chip from
the old room may not exist in the new one.

`subject_is_friend` and `in_contest` are computed server-side for the same
reason: the subject's email is stripped from the payload for everyone but its
owner, so the client has nothing to match on.

**THE FLOOR HAS A SIZE, AND IT IS ABOUT TRADERS RATHER THAN STUDENTS.**
Minting makes one question per active student, so the board grew with the room:
~18 markets at 30 actives, which is the target, and **~68 at 130**, which is
nearly four times it. That is the "supply scales with the roster" failure this
board was rebuilt to fix, arriving a SECOND time — through growth rather than
through signups — and at ~110 positions a week it puts under two traders on
each question. "Having all users is too much" was that, and a room filter alone
would only have hidden it.

`pickBoard` caps the floor at `BOARD_TARGET` and chooses what makes it:

- **The special lines always make it.** `cohort`, `longshot` and `prep` are few
  and each is the best value per row — one market the whole room can hold a
  view on. Capping those for a head-to-head is backwards.
- **An EVEN question beats a lopsided one**, the same reason `pairUpRoom`
  matches on the base rate: a market priced at 90¢ pays nobody.
- **BUT THE BOARD ROTATES.** Ranking on evenness alone means a student whose
  prior sits at 0.85 never once sees a question about themselves, which is the
  single most motivating thing this board does. The tradeable ones are rotated
  by a stable hash of the WEEK before slicing, so everybody surfaces — just not
  all at once, and the same week always picks the same board, because a floor
  that reshuffles between two page loads is one nobody can come back to.
- **What is already open counts against the target**, or a second visit in one
  week mints another twenty.

`MARKET_MINT_CAP` survives as the outer valve on a single insert. It is not the
board's size and never was.

**Some `meta` keys may never be published.** A head-to-head carries both
addresses and a cohort line carries the roster it was minted against — both
needed to SETTLE, neither publishable. `publicMeta` strips them in `shape()`
rather than at each call site, where the next kind to carry one would quietly
leak it. The roster is FROZEN at mint and never re-derived at settlement:
recomputing who is "active" afterwards would change the denominator after every
position was taken against the old one.

**A MARKET BETWEEN TWO PEOPLE HAS TWO PEOPLE AS ITS SIDES.** "Who logs more
hours this week — Maya or Sam?" was answered with a Yes button and a No button.
Yes to WHAT? The student had to work out that yes meant the first name in the
title, and then put cred on it — the model's storage leaking onto the floor.
`sideLabels` is the one place that decides, and ONLY THE LABEL MOVES: the
outcome stays boolean in `payoutFor`, the settlement, `price_at_entry` and
every position already taken, and renaming that would rewrite history. Yes is
the FIRST name, because that is the order `meta.names` and the title are minted
in. A pair that arrives half-formed falls back to Yes/No rather than printing
one name against "No" — half a rename is worse than none. The settled item
CARRIES its labels, because the reveal is handed the item and never the market,
so a lookup there fell back silently and announced that a head-to-head
"resolved YES".

**A dead heat VOIDS.** "Did A beat B" has no answer when they tied, and
defaulting it to NO would pay everyone who happened to be on the second-named
side for a question that was never settled.

**THE BOOK HAD EVERYTHING EXCEPT A HIERARCHY.** The content was right from the
start — value, calibration, equity, open and settled — and it still read as a
form rather than as a trading screen, because NOTHING LED. Four identically
sized tiles sat in a row with no first number among them; the equity curve,
which is the whole story of somebody's week, was in a 190px box in the second
column; and the positions were plain text lines where the one figure that
matters was a 14px column on the right.

Every broker app opens the same way and it is not decoration: ONE value, large,
with what you made under it, and the chart of that number filling the width
beneath. That ordering IS the argument — this is what you have, this is what
you did to get it, here is the path — and everything else is detail drawn as
detail.

**THE HERO IS A BALANCE AND THE DELTA IS THE PART YOU EARNED**, which is what
finally answers the complaint this section opens with. Value is `cred + at
stake`: what is in hand plus what is escrowed, both real cred. Under it,
`realised` — what the student's own calls have paid, which is exactly what the
curve draws. The big number is allowed to include the Monday grant because it
is a BALANCE; the number attributed to them is the one they earned. **Expected
is NOT in it**: there is no way to close a position early here, so folding the
open book's EV into a headline balance is the same overreach as calling it
unrealised P/L.

**A DRIFT BAR HAS TO BE ON ONE SCALE, or it is not a comparison.** A position
row's question is "has the room come toward me", and the obvious drawing — a
track spanning THIS row's entry and current price — is worse than the text it
replaces: every row gets its own scale, so a 2-point drift and a 30-point drift
render identically and the column becomes actively misleading. It is a signed
bar from a shared centre on a fixed ±`DRIFT_FULL`, with the number still
printed beside it for anything past the end.

**EXPOSURE IS CAPPED AT FOUR NAMED SLICES BECAUSE THE FLOOR HAS FOUR HUES.**
Seven kinds mint on this board, and an uncapped bar needs seven distinguishable
colours; past four it is reaching for greys that read as the same slice twice,
and a legend nobody can map back to the bar has stopped being a legend.
`exposureOf` folds the tail rather than the legend doing it — but never folds a
SINGLE slice, which would just rename it and lose the name. Grouped by `kind`
because that is what a student can act on; grouping by yes/no would only say
which way they lean, which the hit rate already covers.

**THE STANDING IS A BAND, NEVER A POSITION.** "4th of 31" is a leaderboard and
Compete already has one; a second on the page that exists to answer "how am I
doing" turns a private screen public. `standingOf` reports "ahead of 68% of
traders" — the same information about THEM with nobody else identifiable — and
the server sends bare figures with no addresses attached, so there is nothing
in the payload to put a name to. A TIE COUNTS AS HALF, or everybody on a flat
book reads as ahead of everybody else on a flat book. It refuses under
`RANK_MIN_CALLS`, the same floor as the calibration curve and for the same
reason. That constant is restated in `server.mjs` — `holdings.js` resolves
`@/lib/...`, which only the bundler and the test alias loader understand — and
`holdings.test.mjs` asserts the two copies agree.

**`Number(null) === 0` GOT IN AGAIN**, in the peer list: coercing first turned
every missing figure into a trader sitting flat, which drags the band toward
the middle and puts anybody with a positive book ahead of people who do not
exist. Caught by its own test, fixed the way `expiredKeys` and `markPercent`
already do it. That is three separate modules this trap has reached.

**`best` was computed and rendered nowhere**, which this codebase treats as a
bug rather than as spare capacity — and a book that names only your best call
is a highlight reel, so `worst` joins it and they are drawn as a pair. A void
is neither: it tested nothing.

**This week is Monday-anchored off `studyLog`'s own `weekStart`** rather than a
second copy of the Monday maths, and it is NULL rather than a row of zeroes
when nothing has settled — "0 calls, +0 cred" printed every Monday morning is a
strip that says nothing three days out of seven.

**THE BOOK IS THE SECOND TAB, and calibration is the centre of it.** The floor
answers "what can I take a side on" and has no way to answer "how am I doing" —
which is the question that brings somebody back midweek. The cred figure in the
header is not an answer: it moves for two unrelated reasons, the Monday grant
and your own calls, so a number that goes up when you did nothing teaches that
the number means nothing.

`holdings.js` derives all of it from positions that already exist — equity from
settled payouts in order, the record, the expected value of the open book, and
the calibration bands. Nothing is stored, so the curve cannot disagree with the
tape and the record cannot disagree with the reveal.

**Calibration is the one thing a betting app cannot show you.** The model asks
for a BELIEF rather than an accepted price, so the beliefs are on file: when you
said 80%, were you right 80% of the time? It is bucketed on CONVICTION and not
on P(yes) — backing no at 80% is the same claim as backing yes at 80%, and
bucketing on the raw probability would split one skill across two ends of the
axis and report neither. Count is the DOT'S SIZE and never a second y-axis: how
many calls sit in a band and how accurate they were are different scales, and a
second axis would invent a relationship between them.

**And it refuses to score somebody on two calls.** A band under
`CALIBRATION_MIN` is a tick with its count, never a point; under
`CALIBRATION_MIN_TOTAL` settled calls the panel says how many more are needed
and draws nothing. Telling a sixteen-year-old with three resolved calls they are
overconfident is a personality judgement made off a coin flip — the same rule
as TREND_MIN, MARKET_MIN_OBS and MIN_BASELINE_WEEKS, each added after the same
mistake.

**EXPECTED IS NOT UNREALISED.** There is no way to close a position early here,
so there is no exit value; the tile holds the expected payout at today's prices
and says so. Calling it unrealised P/L implies a sell button that does not
exist.

**A LEVEL AND A VOID ARE NEVER LOSSES** — not in the record, not in the hit
rate's denominator, and not in the streak. The whole board rests on "restating
the price pays exactly nothing", and a book that files that under defeats
teaches the opposite of the one property the system has.

**`getPortfolio` is separate from `getMarkets` on purpose.** That endpoint
returns the 30 most recently resolved markets on the whole board, which is the
right payload for a tape and the wrong one for a history: a student's own tenth
call can easily fall outside it, so a book built on it would report a fraction
of somebody's record as all of it. It pages, it mints nothing, it settles
nothing, and it is in `READ_ONLY_FUNCTIONS`.

**`/Market?id=` is one question in full**, because a market is a thing you send
somebody — "twelve people are trading your week" is worth far more with a link
under it, which an in-place expansion cannot give. The id rides in the query
string for the reason SubjectHub's does. The card's TITLE is the way in, not the
whole card: the primary action on a board card is taking a side, and a card-wide
link would swallow the take-side sheet inside it.

**THE TAPE IS THE CONVERSATION, and that is why there are no comments.**
Migration 0034 ruled out free text on Compete in its own words — "16-year-olds
competing with each other and sometimes losing in front of the group; a text box
on that is a moderation problem this app has no way to staff" — and that got
STRONGER, not weaker, once markets were being auto-minted about named students.
A thread under "Will Maya study 5+ days this week?" is an unmoderated public
conversation about a named minor on a page her school can open. What replaces it
is already there: "Maya took no at 71¢ with 300 cred" is a statement with a name
and money behind it and needs no moderation, because the only vocabulary is a
price. Reactions are the rest — `reactToEvent` grew a market branch reusing
0034's glyph set and its `unique (created_by, event_key)`, so **no migration was
needed**; a position gets its own glyphs too. THE EVENT KEY IS DERIVED ON THE
SERVER for the market path, because the contest path's membership check is what
guards its client-supplied keys and a market has no contest to check.

**`Room` had a negative margin cancelling padding that does not exist.** It
carried `-m-4 sm:-m-6 p-4 sm:p-6` to pull the dark ground past the page padding —
except Layout's `<main>` has none, and every other page is a plain
`min-h-screen bg-background` that owns its width and pads inside. So the margin
had nothing to cancel and pushed the floor 24px wider than the viewport, giving
/Competitions a horizontal scrollbar at `sm` and up for as long as it has
existed. Extracted to a component so the market page cannot re-copy the bug.

**Settlement is lazy and recomputed.** No cron here — the sweep runs whenever
somebody opens the board, the same design the weekly league commits to. THE
OUTCOME IS RECOMPUTED FROM THE STUDY TABLES AND NEVER ACCEPTED FROM A REQUEST
BODY. A market past its close with no answer stays OPEN rather than resolving
false by default: resolving a question nobody could answer is worse than
leaving it hanging. A void returns every stake whole.

**The escrow is unwound on failure.** The stake is taken before the row exists
and there are no transactions across PostgREST calls, so a failed insert
refunds — `placeForecast` destroyed real XP for months by not doing exactly
this, and the refund is written DIRECTLY rather than through `awardXP`, which
is cap-bounded and would quietly keep part of it.

**What went, and what was kept.** Deleted: 26 components and `competeFeed.js`,
`forecast.js`, `portfolio.js` with their tests — all superseded, zero importers,
and `market.test.mjs` carries its own properness sweep so nothing was lost.
Kept: `integrity.js` (the server implements the same caps), `StakesPill` /
`useStakes` / `arenaMeta` (Layout and the nav read them; Study stopped when its
duel coach line went), and
`arenaHelpers` (League uses `Countdown`).

**The server endpoints for the seven old objects are deliberately still there.**
There may be battles, duels and call-outs mid-flight with real XP in them, and
deleting a settlement path would strand them. They are simply unreachable from
the UI now, so the old objects drain naturally — and the `callout` and `battle`
market kinds read those same tables to resolve, which is the point: the old
objects became market SUBJECTS rather than separate features.

**THE REVEAL IS THE TWO NUMBERS, NOT THE CRED** (`SettlementReveal`). Every
other thing on the floor pays out visibly — the price moves while you watch,
the payout rolls as you drag — and the one place with a REAL result was a line
on the tape. What makes this different from any other betting screen is that
you were scored against WHAT EVERYONE ELSE BELIEVED, so the centre of the card
is "you said 85, the room said 62" and the cred is the consequence printed
under it. Lead with the payout and it is a slot machine; lead with the
disagreement and it is a read you got right.

`edgePoints` is ABSOLUTE error where the payout is squared, deliberately: a
student can check "23 points closer" by subtracting two numbers both printed on
the card, which they cannot do with a Brier difference. Its sign can never
disagree with the payout — |a| < |b| exactly when a² < b² — and a sweep pins
that, because a screen praising a call that lost cred would be the worst
possible version of this.

FOUR CASES, not two. `level` (you agreed with the price, so it paid exactly
zero) and `void` (nothing was tested) are real outcomes and both would read as
a defeat if collapsed into `lost` — and drawing "restating the price pays
nothing" as a loss teaches the wrong lesson about the one property the whole
system rests on.

**A LOSS DOES NOT PERFORM.** The read STAYS on a loss — it is information, and
the one thing that helps somebody call the next one better, so hiding it would
be less kind rather than more. What goes is the staging: a win reveals in
steps with confetti and a count-up, a loss arrives all at once and waits. Every
delay runs through one `step()` that returns 0 unless it is a win, so a new
element cannot accidentally stage on a defeat.

It fires ONCE and is marked seen ON ARRIVAL rather than on dismissal — a
student who closes the tab has still had the result put in front of them.
`unseenSettlements` owns the seen-set so the rule lives with the model, and
blocked or absent storage counts as already-seen: `recent` re-reports resolved
markets forever, so without the guard opening the floor would replay a
student's whole history of losses at them every time.

## `@/` IS NOT A PATH. It crashed the server and nothing could see it

**Two deploys failed in a row and the build was fine both times.** `credStore.js`
imported `@/lib/chips`; `server.mjs` imports `credStore.js`. Vite resolves the
alias, the test loader resolves the alias, **node does not** — so the bundle
built, lint was clean, all 946 checks passed, and the process threw
`ERR_MODULE_NOT_FOUND` on boot. On Render the only symptom is a health check
that never answers and a deploy marked Failed, and the commit that caused it was
two merges back by the time anybody looked.

There is no runtime signal short of starting the process, which is the same
shape as the missing-column 400s `dbColumns.test.mjs` exists for: it renders
perfectly, it passes everything, and it is simply wrong. `holdings.js` records
the identical trap one file over — `RANK_MIN_CALLS` is restated in `server.mjs`
precisely because `holdings.js` resolves `@/lib/...` — so the knowledge was in
the repo and a comment was all that held it.

`serverBoot.test.mjs` walks the graph now: start at `server.mjs`, follow every
relative import, and assert each one resolves under node's ESM rules. Three ways
to fail, all of them silent:

- **`@/lib/x`** — the alias, vite and the loader only;
- **`./x`** — extensionless, because node's ESM resolver does not guess `.js`;
- **`./x.jsx`** — a file node has no loader for, which is why `XP_RANKS` had to
  move out of `xpSystem.jsx` into `xpRanks.js` in the first place.

It reads files as TEXT and imports nothing — `server.mjs` boots Express and
binds a port on load, so importing it to test it is a side effect in a test run,
the same reason `mirrors.test.mjs` parses both sides rather than loading them.
It also asserts the walk REACHED the shared modules, because a walk that
silently matched nothing passes forever; and that a comment naming an alias is
not read as the defect, which is the false positive `fnResult.test.mjs` and
`hookDeps.test.mjs` each had to learn about. Verified by putting the real bug
back.

**Anything `server.mjs` can reach is written with a relative path and an
extension.** That is the rule; the test is what enforces it.

**AND THE DEPLOY RUNS THE TESTS NOW.** `buildCommand` is
`npm install && npm test && npm run build` — tests BEFORE the bundle, so a
failure costs seconds instead of a full build. The suite is ~35s, needs no
secrets, no network and no `dist`, and is stable across timezones (checked in
both UTC and Melbourne, since `studyLog`'s Monday is the obvious fragility).
That is what turns this class from a deploy that dies at the health check into
a build that fails naming the file.

**`render.yaml` ONLY BINDS IF THE SERVICE IS BLUEPRINT-MANAGED.** A service
created by hand keeps its build command in the dashboard and the committed
blueprint is inert — so a change here can look done and change nothing, which
is this file's own "half-wired feature" shape pointed at the infrastructure.
Check Settings → Build Command on the service and make the two agree.

## `invoke` returns AN ENVELOPE, and reading it as the payload is invisible

`functionsApi._invoke` returns `{ data, error }` — deliberately, to match
Base44's SDK envelope through the dual run. So this is wrong:

```js
const res = await base44.functions.invoke("getMarkets", {});
if (res?.error) throw new Error(res.error);
setData(res);                         // ← the envelope, not the payload
```

Every field the page then reads is `undefined`, so it renders its EMPTY STATE
and looks like a feature nobody is using rather than one that is broken.
`res.error` is `null`, so the guard passes and **nothing anywhere reports a
problem.** That is what makes it dangerous.

It shipped twice in one session without being noticed: the League board read
the envelope, and `WeekStrip` — the only entrance to that page — checked
`res.success`, which lives inside `data`, so the strip never rendered at all. A
feature shipped completely invisible, which is the same failure the league had
before it was rebuilt, reached from a totally different direction.

`src/lib/fnResult.js` is the one unwrap (`takeFn` / `unwrapFn` / `fnError`).
`?? res` is not padding: an unported function still falls through to the real
Base44 SDK, and during the dual run both shapes are live. `fnError` reads BOTH
levels, because a ported function answers 200 with `{ error }` in its body for
a refusal it wants the UI to print.

`fnResult.test.mjs` scans for it. Two false-positive classes had to go first,
the same lesson `hookDeps.test.mjs` learned: `x?.data?.y || x?.y` is the
CORRECT both-shapes idiom (every Stripe page uses it), so a variable read
through `.data` anywhere is exempt; and fnResult.js documents the broken
pattern in its own header. Verified by putting the real WeekStrip bug back.

## Compete: a claim has to survive something

`src/lib/integrity.js`. **Every rule here DISCOUNTS a claim; none of them
accuses a person.** A student who studied honestly never notices any of it, and
a student inflating their hours simply finds the inflation is not worth
anything — which is the only version of this that can be wrong occasionally
without doing harm. An app that calls a sixteen-year-old a cheat on the basis
of a heuristic is a worse outcome than the cheating.

**FABRICATED TIME.** `duration_minutes` and `session_duration` arrive from the
client, and **four** ranking paths summed them raw — `syncCompetitionSlice`
(which writes the `study_minutes` the hours board ranks on), the goal engine's
`study_hours`, the Arena's `study_minutes` metric, and `competitionCompeteScore`.
A single POST of 600 minutes went to the top of a board. The ATAR's effort
component has capped its own days since it was written; the boards had no
equivalent. They all go through `countableStudyMinutes` now:

- one row is at most one sitting (`SESSION_MAX_MINUTES`),
- one day is at most `DAILY_MINUTE_CAP`,
- and **you cannot have studied more minutes today than have passed today** —
  today's ceiling is the minutes since local midnight, which catches the actual
  attack (ten POSTs of four hours inside one second) exactly and is trivially
  explainable to anyone who asks. Past days get the flat cap, because once the
  day is over the app cannot know when a row was earned.

The client mirror is `countableByDay`. Server is the source of truth — and
since the Compete rebuild `integrity.js` has NO client consumer: it is kept
because the server implements the same caps and its test is the guard on them.
Delete it only together with the server's copies.

**IDLE FARMING, which was collected and thrown away.** `awardXP` has accepted
`idle_ratio`, `tab_away_count` and `session_complete` since it was ported;
`calcFocusTimerXP` destructured only `duration_minutes`, and **no client had
ever sent one of them**. So the anti-farming inputs existed on the server, no
producer existed on the client, and a timer left running in a background tab
paid exactly what an hour of work paid — "collect nothing you don't use",
inverted, in the one place built to stop this. PomodoroTimer counts them off
the `visibilitychange` handler that was already mounted, Study.jsx forwards
them, and `calcFocusTimerXP` finally reads them. Away time is measured **only
while the clock is running**: a paused timer is a student on a break, which is
the thing the technique is built around and must never be charged for. A
tab-away costs a flat minute, not a proportion, or a long honest session pays
more for one glance at a message than a short one does.

**TRIVIAL, REPEATED AND RETRY QUIZZES.** `competitionCompeteScore` averaged
every attempt in the window into a 400-point mastery slice, which was farmable
three ways at once: write an eight-second quiz on your easiest topic and score
100; sit the same easy quiz twenty times; or run "wrong only" retries, whose
scores are on a different scale by construction. It reads the FIRST sit of each
quiz clearing `BOARD_MIN_QUESTIONS`/`BOARD_MIN_MARKS` now — first rather than
best, because taking the best rewards grinding a paper until a good roll comes
up, the same "wait for a result you like" shape the forecast settlement
refuses.

**Practice is untouched by ANY of this.** A three-question warm-up still
scores, still feeds the deck, still pays XP. It just does not decide a contest.

**And the gate SAYS WHAT UNLOCKS IT.** A student who only ever sits short
quizzes would otherwise take a silent zero on a 400-point slice — the "never
score a student on a signal they can't reach" rule applies just as hard to one
they CAN reach and were never told about. `board_sits` rides on the participant
and BattleDashboard names the floor, on that student's own row only. It is
deliberately NOT inside `score_breakdown`, which the dashboard renders by
iterating every numeric key, so "sits 0" would read as a fourth component worth
nothing.

**Call-outs: verified hours are drawn differently, never ranked differently.**
The call-out system (migrations 0025/0026, `createCallout`/`submitCallout`)
already existed — one competitor challenges another to a short timed quiz built
from the material that competitor themselves studied. What was missing was any
consequence on the board. `verifiedStudyMinutes` splits a participant's hours
into proven and claimed, and the row draws the proven part in solid ink with
the rest ghosted beside it. Nothing is hidden, flagged, ranked lower or called
suspect — **verifying is a FLEX, not a defence against an accusation the app
made.** A student nobody has ever challenged is not at 0% proven; they have
never been asked, and their row prints the time exactly as it always did.

**A pass proves the window it was BUILT from**, `window_start` → `submitted_at`,
which is a real column and not a heuristic. `VERIFY_COVERS_HOURS` is only the
fallback for a verification that arrived without one.

Two bugs this has already had:

- **A `callouts` row carries `status`, not a boolean.** A check for
  `passed !== false` waved every row through including the failures, because
  their `passed` field is simply absent — a verification system that is a
  rubber stamp at exactly the moment it matters. Status is checked first and an
  unrecognised one verifies nothing.
- **Verified minutes are capped too.** Passing a quiz must not license an
  impossible day, or verification becomes the exploit.

**And when a cap bites, the screen says so.** Silently deleting time would be
worse than the cheating it prevents, so the strip prints what it counted of
what was logged and states the limit. It states a limit; it does not accuse
anybody. An honest student never sees the line.

`Countdown variant="banner"` used to fall back to `text-white` on a 15%-alpha
ground — legible on the dark battle header it was written for, invisible on
every light surface it was later reused on, including this one. A hard-coded
ink was the bug; the token follows the theme. Same lesson as the focus-mode
blackout, arrived at from the other direction.

## Cards are the app's visual language

`PlayingCard` + `cardIdentity` are used on eighteen surfaces — marketing, the
signup wizard, Dashboard, Subjects, Review, the flashcard shelf, and inside the
quiz player. **Rank is how strong the thing is, suit is the family it belongs
to**, and that contract holds everywhere: deck mastery, quiz best score, a
subject in the signup hand. An Ace is always earned, never given.

**The deck is a REAL deck.** Anything printed on a card is checked against
what a printer would actually put there, because the whole theme collapses the
moment one card is obviously invented:

- **Court cards carry a FIGURE** (`CourtFigure`), double-headed about the
  panel's mirror line. They were a framed box with the suit pip in it twice,
  which reads as a domino — a court card is the one card in the deck that is
  not a pip layout, and the mirrored figure is the whole reason a jack is
  recognisable across a table. Drawn as flat shapes rather than a woodcut: this
  card is 55px wide far more often than it is large, and the crown, head, ruff
  and robe are the part that survives being small. The HEADWEAR is the rank
  cue — spikes for a king, domes for a queen, a plumed cap for the jack — with
  the held object (sword, flower, staff) as the second.
  The plate is drawn in a LANDSCAPE box, because each half of the panel is
  about 64 × 39; a square viewBox letterboxed to the height and the figure came
  out a chess pawn with margins either side.
  **WHAT MEETS AT THE FOLD DECIDES WHETHER THIS IS A FIGURE.** Mirror any
  silhouette whose top edge peaks in the middle and you get a lens — so the
  robe's last stretch into the mirror line is VERTICAL, and it stops short of
  the sides. Vertical sides mirror into a rectangle, which is a band of cloth
  at the waist; full width and a curve mirror into a flying saucer with the
  halves' dividing rule running through it like an equator. This note used to
  say the saucer was fixed by squaring the robe's bottom CORNERS. It was not,
  and it never could have been — the corners were never what made the lens.
  Two more rules the redraw is holding:
  **Nothing is drawn outside the viewBox.** Crowns were plotted up to y=-3 in a
  box starting at 0, so every king's and queen's headwear was quietly clipped
  flat by `overflow-hidden`.
  **Head, ruff, robe and the held object INTERLOCK.** With daylight between
  them they read as scattered marks small and as an exploded diagram large. The
  ruff's top curve tucks behind the skull, the robe overlaps the ruff, and the
  object's shaft runs down under the robe — free, because BODY paints last and
  covers it, and the difference between held and laid alongside.
  If the figure looks wrong at one size it is wrong at ALL of them: the SVG
  uses `meet`, so it is scale-invariant. Large is just where you can see it.
- **There is no 1 in a deck**, and no 11, 12 or 17. Two surfaces numbered
  things and printed that number straight onto a card — step 1 of three, and
  the question number in the quiz player, which reaches 17 on a long quiz.
  `rankAt` maps a 1-based position onto a real rank (1 = ace, 11 = jack).
- **The pip field is a panel inset from all four corners**, indices outside it.
  At the old metrics the top-left pip of a four printed straight over its own
  rank, on every numbered card from four up.
- **THE INDEX IS A FRACTION OF THE CARD, not a number of pixels.** Everything
  else on the face already was one — the pip field is inset to 27/50/73 across
  the width, the frame is a percentage, the aspect is fixed — and the index
  alone sat at a flat 8px from the edge at 11px tall. So the two converged as
  the card shrank: a hairline in the corner of a 176px pack, and a third of the
  width on the 62px cards in the onboarding fan, where the index's own suit
  mark had already landed against the top-left pip and a nine read as a card
  with ten marks on it.
  `.card-face` in index.css puts `container-type: inline-size` on the card and
  publishes the metrics as `--idx-*`; `.card-face-lg` is the fuller ramp, which
  is all `smallIndices` now selects between. Containment is INLINE ONLY, so the
  cards whose height comes from their content (the quiz question, the marked
  answer) are untouched — check that before widening it.
  **The `min()` caps are load-bearing.** Past about 160px a real index stops
  growing, and the name bands and body copy these cards print are still in
  pixels, so the caps are what make a large card render exactly as it did — no
  existing clearance had to be re-tuned. There is a px fallback ahead of the
  `@supports` block, so a browser without container queries gets the old
  rendering rather than no index.
- **A face reserves the corner with `--card-index-w` / `--card-index-h`**, never
  by counting pixels. Three places counted: CardPack's `pt-7 pr-5`, the
  onboarding fan's flat 18px (29% of a 62px card), and the subject hub's name
  band. A reserve tuned by hand at one width is wrong at every other one, and
  it is the reason the fan's own comment used to read "the index is drawn at a
  fixed size, so the reserve is a fixed number of pixels".
- **The ace's big centred pip is an early return, and has to stay one**:
  PIP_LAYOUT has an entry for the ace as well, so losing that branch prints an
  ace as a single ordinary pip.

The onboarding hand prints BOTH indices. It printed only the top-left, on the
reasoning that a card in a fan shows one corner — true of the cards that are
overlapped, and the last one is not overlapped by anything, so it sat there
reading as a card with a corner missing. What made the single index look
necessary was the label running under the bottom-right mark, so the LABEL gives
way: on the full-width card its band reserves the corner, and on an overlapped
card the band is only as wide as the visible strip and the index is out under
the next card, where it costs nothing.

**The printed face is INKED PER MODE** (`PIP_INK`). A card being a card prints
at full strength; `compact` (a name band along the bottom) and `faint` (a
paragraph over the top) back off, because the app's own words have to win a
contest against a pattern read peripherally. The court figure is inked lighter
than its own frame on top of that — it is one large filled shape where a
numbered card has six small marks, so matching their alpha makes a court card
the heaviest thing in a hand, and rank means strength here, not weight.

`CardPack` is the shared pack — backs behind, one face on top, thickness = the
count, fan on hover. `DeckStack` (flashcard decks) and `QuizDeck` (quizzes) are
thin faces on it; before the extraction they were two near-identical
two-hundred-line components, which is the copy that rots.

If you are about to render a list of anything deck-shaped, it goes on
`CardPack`. The quiz list was the last holdout — an icon in a rounded square, a
title, two pills and three grey stat tiles reading Attempts / Best / Avg —
and a grid of those is precisely what makes an app look generated. Tapping one
also dropped you straight into a card table, so the seam was in the middle of
the flow the page exists to start.

Three things that took a rebuild to learn:

- **One number on the face.** A card has room for one figure and it should be
  the one that answers "what now" — due, or the score to beat. The rest goes on
  the screen behind it.
- **Actions go in the gutter under the card, not its top-right corner.** That
  corner is where the title starts. They were `opacity-0` until hover, which
  hid the collision and also made delete unreachable on a touch screen.
- **One pack per row on a phone is correct.** Narrowing the card to fit two
  does not fit two and clips the face trying. Two-up arrives at `sm`.

## Study is logged in TWO tables, and both of them count

`study_techniques` takes everything the Study page runs — pomodoro, active
recall, blurting, spaced repetition — with its minutes in `session_duration`.
`study_sessions` takes quizzes and the activity tracker, with its minutes in
`duration_minutes`. Neither is a superset.

The dashboard's week panel read the second one alone, so a student who spent
the week on the Study page was shown their QUIZZES and told that was the week.
That is the identical trap the ATAR's planning component fell into, already
written up above, repeated on the panel beside it. Anything asking "did they
study" goes through `studyEvents` (`src/lib/studyLog.js`) or it will happen a
third time.

**`WeekPace` compares a student to THEMSELVES.** The app has no basis for
saying anybody should do ninety minutes a day, so it does not: the bar is their
own median week, cut at the SAME WEEKDAY (comparing Wednesday's running total
against past full weeks tells everybody they are behind until Sunday). Median,
not mean, or one cram week before a SAC sets the bar for the term — the same
lesson the Ranked board learned about gap scales. A week with nothing in it is
NO HISTORY rather than a zero-minute week, because reading a new account's
empty weeks as zeroes puts their usual at nothing and congratulates any effort
at all. Under `MIN_BASELINE_WEEKS` there is no comparison and the panel says so.

**The subjects hand is gone, and so is the per-subject split that briefly
replaced it.** The hand was a fan of playing cards whose corner had held, in
turn, the deck's card count, the days since it was last opened, and finally the
usual weekly hours — at which point it was answering WeekPace's question, on a
different object, two panels away, with the same number. The breakdown moved
into WeekPace and then came out again: a panel that answers "have I done enough
lately" with a headline, a bar and a sentence does not also need four rows
taking the same total apart, and that list read as an accusation. Where the
hours go belongs on Analytics. `usualWeek.js`, `usualWeeklyMinutes`,
`studyMove.js` and `subjectHand` all went with them.

The panel is STACKED and single-column. It sits in half of a two-column row
inside the page's own two-column grid, so at the viewport where a `lg:` split
would fire the panel itself is about 500px and each column would be 250 — the
same viewport-is-not-element trap the streak panel beside it already records.

## Subjects is a shelf, and each subject has a hub

**Subjects was a catalogue you opened once at signup.** A VCAA overview, a
scaling pill, a difficulty pill and a "Details" link — facts about the
curriculum, nothing about the student. So the question anybody actually opens
that page to ask ("where am I up to in Chemistry, and what do I do about it")
had nowhere to be answered, while the answer sat scattered across six screens:
the decks on Review, the quizzes on Quizzes, the dropped criteria on
/MistakeBank, the hours in two log tables, the SAC on the planner.

`subjectHub.js` gathers it and `/SubjectHub?subject=` is where it lands. The
subject rides in the QUERY STRING because `createPageUrl` builds `/PageName`
and every cross-page link in the app is built with it; a second URL scheme for
one page is how routes start disagreeing with the router.

**The hub and the shelf draw a subject the SAME WAY**, and keeping that true is
the point rather than a tidy-up. The hub led with a `PlayingCard` for exactly
as long as the shelf did; when the shelf became a colour-spine row the hub was
briefly the only screen still calling a subject a card, which is two surfaces
disagreeing about what the object is. It carries the spine, the same
`ScoreCurve` writing the same `goal_study_score`, and `ScalingMark` in its
header — so the wrong-arrow bug fixed on browse cannot come back here.

Dropping the card cost one number: the rank ENCODED mastery and nothing else on
the page printed it. It is a stat in the strip now. Removing a display is fine;
removing the only place a measurement appears, silently, is not.

**Everything is DERIVED from rows the app already loads.** Nothing new is
stored, so nothing here can go stale, double up, or disagree with the screen it
came from — the rule `redoQueue` already follows. Subjects loads the student's
work ONCE and slices it per subject: six subjects querying for themselves would
be thirty-six round trips before the shelf painted.

**Two fields the app has shipped for months and had never once read.**
`assessment_structure` and `key_skills` in `vceSubjects.js` were referenced
nowhere in the codebase, and they are exactly the two things a student cannot
work out from their own data:

- **Where the marks are.** Exam 2 is 44% of Methods, the Unit 4 SAC is 14%. A
  student revising the 14% the week before the 44% is making a bad trade and
  has no way to see it, because the weights live in a study design nobody
  opens. `markSplit` sorts heaviest first, which is the whole point.
  The percentages are VCAA's and are **not renormalised**: a study design whose
  components do not add to 100 is a fact about the data, and scaling them to
  fit would invent numbers. `total` is reported so the panel can say so.
- **What you have never touched.** `coverage` matches the topics a student has
  already written — deck topics, quiz titles — against `key_skills`, on
  normalised containment either way. No tagging, no new field, no backfill.

**Coverage REFUSES rather than guesses, and says what it could not place.** A
topic matching no area comes back as `unmatched` — printed on the panel — not
dropped and not forced onto the nearest skill. Crediting an area the student
has not covered is the one error this cannot make: it would send them into a
SAC believing they had done the work. And "you have never studied Vectors" is
only worth printing by a page that also admits it did not recognise four of
your decks.

**`subjectLead` is the one line, ordered by what it COSTS** — a SAC inside a
fortnight, then marks you are actively dropping, then the review pile, then a
gap in the course, then what the marks are worth. Each branch returns null
rather than a placeholder when its number is not real, the same rule Today's
Play keeps about its rail. The shelf card and the hub print the SAME lead:
two surfaces answering "what next" with different sentences is how a student
stops believing either.

`usualMinutes` is a median of past weeks with the current one EXCLUDED — it is
half-finished, and a Monday morning would drag every subject toward nothing.
Week buckets go through `studyLog`'s own `weekStart` and `dayKey`; rolling the
Monday maths again here would be a second copy of the week, and `dayKey` exists
precisely because `toISOString` is UTC.

**A subject is a ROW with a colour spine, and deliberately NOT a card.**
`PlayingCard` is the app's language on eighteen surfaces and this was briefly
the nineteenth. It is not, because a card's rank is a SUMMARY — one glyph for
how strong a thing is — and the row's job is the opposite: the target you are
chasing, drawn against the state, with the distance to it visible. A rank in
the corner would be a second, coarser answer to the question the curve answers
properly, and the face would take the width the curve needs. What identifies a
subject here is its COLOUR, as a spine down the full height of the row rather
than a dot, because that is the thing the page is sorted by.

**The shelf is in colour-wheel order** (`hueOf`). Greys sort LAST and together:
an unset subject carries the default `#6B7280`, whose hue is an artefact of a
near-neutral mix, so sorting it by that would scatter every uncoloured subject
through the spectrum at a position nobody chose. Saturation under 0.15 is "no
colour"; the check is HSL saturation, so a dark green is still green. Name
breaks ties or two subjects on one palette entry swap places between renders.

## Browse is where subjects get CHOSEN

**It was a catalogue of thirty-three identical cards.** The same book icon on
every one (the "icon that restates the word next to it" rule, thirty-three
times over), a two-line truncated overview cut mid-sentence so the longest
element on the card was the one nobody could finish, and a single text box to
narrow the lot. A student on this page is making one of the larger decisions of
their schooling.

**The scaling factor had the wrong arrow on it.** Every subject printed its
factor in one pill — a `TrendingUp` glyph in `text-primary` green — so Further
Maths at −4 and Specialist at +13 both got a green arrow pointing up, on the
single number VCE students most want off this page. `ScalingMark` drives the
glyph and the colour off the same comparison, so they cannot disagree, and the
catalogue's `+N` placeholder renders as a dash rather than a zero.

**Three fields the catalogue has always carried and browse never showed.**
`career_pathways` (where it leads) is the headline under the name;
`prerequisites` is the one fact that can rule a subject out; both were behind a
"Details" link nobody clicks.

**A PREREQUISITE IS WRITTEN THREE WAYS and only one is a requirement.** Printed
raw with "Needs " in front, two of the three come out as nonsense:
`"None"` → "Needs None", `"Recommended: Year 10 Drama"` → "Needs Recommended:
Year 10 Drama". The third is the dangerous one — `"Year 10 maths recommended"`
→ "Needs Yr 10 maths recommended" reads as a hard gate on a subject the student
could take. `prerequisiteOf` returns `null`, `recommended` or `required`, the
card says *Needs* or *Suits* accordingly, and a requirement carrying advice
after a semicolon keeps only the requirement ("Year 10 Chemistry; concurrent
Methods recommended" → Needs Yr 10 Chemistry). A test parses every prerequisite
in the real catalogue, so a fourth phrasing added later fails the suite instead
of reaching a student.

**Learning areas are HAND-MAPPED, not derived.** Thirty-three is small enough
to be exact, and every heuristic that could produce them ("does the name
contain Mathematics") gets Data Analytics wrong. A test asserts every catalogue
subject has a mapped area — without it a subject added later falls into "Your
own", the heading meant for the student's own custom subjects.

**Sections appear ONLY when sorting by area.** Any other sort is a single
ranking across the whole catalogue, and chopping it into headed sections breaks
the very order the student asked for. Empty areas are dropped: a heading over
nothing is a broken filter, not a section. The area chips are computed off the
SEARCH results rather than the area filter, or picking one chip would hide
every other chip.

**`LoadStrip` checks RULES and reports the rest.** An ATAR needs a completed
Unit 3–4 English sequence and study scores in at least four studies — things a
student can fail to satisfy without knowing, so they get a tick or a warning.
The scaling average is reported and NOT judged: scaling reflects the strength
of the cohort that sat a subject, not a discount available to whoever picks it,
so a strip grading a load as "scaling badly" would push a student to drop
subjects on a misreading of the number. Subjects whose scaling the catalogue
does not know are excluded from that average rather than counted as zero, and
the strip says what it averaged over. An account with nothing picked is not
failing two requirements — it is a student who has not started, and gets one
neutral line instead of two warnings.

## A subject's own page is where the choice gets made

**"Rework the actual subject information pages to feel far more aesthetic, high
utility and with friendly UI and UX, with cool animations that are also very
useful."** The page was eight bordered boxes in a stack, and three of them said
nothing about the subject in front of it:

- **"Popular choice" and "2 year program" were printed beside EVERY subject**
  in the catalogue, so neither sentence said anything about any of them.
- **The scaling pill was coloured by reputation**, not by direction: the
  wrong-arrow bug `ScalingMark` was written to fix on Browse, still alive one
  click further in.
- **Prerequisites were printed raw**, so "Year 10 maths recommended" read as a
  gate. They go through `prerequisiteOf`, as on Browse, with the catalogue's
  full sentence kept, since this is the page where nothing is trimmed.

`src/lib/subjectInfo.js` is the model and every figure on the page comes off a
catalogue field. `SubjectDetail.jsx` lays it out in the order a choice gets
made: the subject, how it is marked, what a score is worth, what you will
study, how students do well, the rest of its learning area, and where it leads.
**The hero and the alternatives are bordered because you act on them;
everything else is a ruled section**, the Progress page's rule.

### The year as one bar

Four grey boxes with a percentage each made "how much of this is decided in
the exam" an addition the student had to do. That is the question somebody
choosing a subject actually has, so it is the sentence over the bar
(`barLead`), and the bar answers it at a glance (`YearBar`).

- **IN THE ORDER OF THE YEAR**: assessed at school first, then the exams, which
  come at the end. Music Repertoire lists its performance exam FIRST in the
  catalogue, which drew an exam before the SACs it follows. No dates are
  claimed, because the catalogue has none.
- **THE KIND IS READ OFF THE COMPONENT'S OWN NAME, AND A GUESS IS `other`.**
  "Solo performance" is neither exam nor SAC by name, and putting it on either
  side would move a third of Music's score across the headline. It is hatched
  and labelled "Assessed tasks". Lightness AND hatching carry the kind, so it
  survives greyscale.
- **NOT RENORMALISED**, `markSplit`'s rule. The width is drawn against the
  larger of 100 and the total, so a study design that overshoots cannot push
  the bar past its own edge, and the rows say when the parts do not add to 100.
- **The segments grow left to right in turn**, because that is the year's order,
  and the brackets arrive once the bar is full: the parts first, then what they
  add up to. A figure fades in AFTER its segment has grown, never squashed by
  the scale it rides on. Pointing at a segment lifts its row and pointing at a
  row lifts its segment; a tap does it on a phone.
- **HALF THE PALETTE IS LIGHT.** White on amber is about 2:1, so a figure on a
  solid segment is inked by contrast (`inkOn`), not white by default.

### What a score is worth

`ScoreCurve`, the same one the shelf and the hub draw. **For a subject you take
it IS your target**: same column, same handlers. **For one you are only looking
at it is a what-if**, held on the page, written nowhere, and reset on every
subject. A target you never chose is the app inventing an answer to the
question it is asking. `emptyHint` is what lets the curve say "try a score"
rather than "set a target" when nothing will be set.

### The rest of the area, and side by side

`alternativesFor` is the rest of the learning area, the current subject
INCLUDED and flagged, sorted by scaling, so General, Methods and Specialist
read as the ladder they are. Unknown scaling sorts last, never as a zero; a
private subject never joins a strip. Tapping one SLIDES the page in the
direction of the ladder and jumps to the top FIRST. Scrolling smoothly while the
old page faded out left a frame of empty ground where the strip had been, and
only a timed screenshot said so.

**COMPARE NAMES NO WINNER** (`SubjectCompare`, `compareRows`). A higher scaling
number is not a better subject and a smaller exam share is not an easier one,
so a row carries a label and two values and NO verdict field, and every cell is
drawn from the row's own value. The two year bars STACK rather than sit side by
side, so they line up segment for segment. A fact one side lacks is a dash,
never a zero. There is no scaling mark in the column headers, because the first
row is scaling and the duplicate squeezed the right-hand picker to "Mathematic"
on a phone.

### The page is an address

**`?view=vce-maths-methods` is the open subject**, read through
`subjectForView`. Held in state it could not be sent to anyone, and the
browser's back button left the app. The catalogue answers first, so a shared
link does not flash Browse while custom subjects load.

- **From the list it is a push, and between subjects it is a REPLACE**, so back
  means "the list" rather than walking every subject flicked through.
- **A REPLACE KEEPS THE ENTRY'S OWN STATE.** The first wiring stamped
  `fromSubjects` on every navigation, so a page opened from a link and then
  switched once made the page's own back button `navigate(-1)` straight out of
  the app. Found by driving it, as a white screen.
- **Back returns to where you were in the list**, not to its top.
- **Share** is the share sheet on a phone and the clipboard elsewhere. A
  failed copy SAYS so, and a private subject has no share button, because a
  link to it opens nothing for anyone else.
- **A link opened signed out survives the sign-in** (`pendingSubject.js`), the
  reason `pendingFriend` and `pendingGroup` exist, and only for a catalogue id.

**Coverage is ONE composition now** (`coverageFor` in subjectHub.js): deck
topics plus that subject's quiz titles. The hub and this page both read it, and
it is only claimed for a subject the student takes.

`subjectInfo.test.mjs` holds 25 checks against the real catalogue as well as
fixtures, and all 35 injections bite against a green baseline. One was silent
on the first pass and it was the guard's fault: an exemption matched
quote-to-quote swallowed the JSX text around the sentence it meant to exempt,
which is exactly where the injected verdict landed.

## The study-score curve

**`goal_study_score` has been on `user_subjects` since migration 0002, and
until now nothing in the app ever set it.** Analytics reads it and the AI
performance analyser reads it — two consumers, no input, null for every
student on the site. It is the "collect nothing you don't use" rule inverted
and it is worse: a screen was drawing conclusions from a column nobody could
fill in.

**The curve IS the input.** Drag the handle; there is no separate control,
because a slider under a picture of a slider is two things doing one job. The
write happens once on pointer-up, never per move — and the pending value lives
in a ref, because the commit fires in the same tick as the last move and a
closure read would save the second-to-last value (the trap `startFromSuggestion`
already records). A failed write ROLLS BACK, since a handle resting where the
student left it while the database says otherwise is the screen lying.

**What is drawn is a construction, not an estimate.** VCAA builds every study's
RAW score to mean 30, SD 7 on a 0–50 scale — the same curve for every subject
in the state, which is exactly why it can be drawn without inventing anything.

**`mean_study_score` in the catalogue is NOT that mean, and must never be
plotted on this curve.** It ranges 26.4–41.5 across the 33 subjects carrying
it, because it is the SCALED mean — what VTAC turns the raw score into. The
catalogue says so in its own words two fields away: "A raw 30 scales to 35."
Plotting Methods' 34.4 on a raw curve would put its average student at the 73rd
percentile of their own cohort. So the per-subject fact is reported beside the
curve as scaling, which is what it is.

**Scaling is tapered, and labelled `≈`.** The catalogue gives ONE point on the
scaling curve, and real scaling compresses toward the top because 50 is the
ceiling on both sides. Applied flat, a raw 48 in Methods would print as 53. The
offset is exact at 30, where the catalogue's number actually applies, and
closes to nothing at 50.

**The shaded regions are the whole reason to draw a curve.** Area under a
distribution is a COUNT of people: left of the marker is everyone you would
finish ahead of, right is everyone still ahead of you. The right tail is inked
harder despite being smaller, because it is what the number refers to — a
student dragging 30 → 45 watches that sliver close, which is what "top 2%" is
trying to say and cannot. NOTHING is shaded until a target exists: with no
target there is no "you", and shading around the ghost handle would claim they
are aiming at 30 — the question the strip is asking.

Two rendering notes. The regions are ONE static area path behind two animated
clip rectangles, never a tweened `d`: an interpolator can only walk between
paths with equal point counts, and a region 0–12 has a different sample count
from 0–44, so it would snap. And the ticks are centred on their own score, so
the drawing is inset horizontally — without it a "50" at `x = W` has half of
itself outside the viewBox and renders as a lone "5".

The shelf card sits at **92px** as a legibility call rather than a constraint:
the index scales with the card now (see the cards section above), so it clears
the pip field at any width, and 92 is simply where nine marks still read as
nine across a two-column row.

## Progress is a REPORT in five tabs, one per feature

**"The notion of progress is good but it needs a rework. Don't just blurt all
the info out onto a page — it needs tabs for each feature so every user can
understand it far easier instead of being met with a wave of info. The report
needs to feel much more statistical and evaluative rather than just a coloured
box."**

**ONE RELEASE EARLIER THIS PAGE'S TABS WERE DELETED, and both calls were
right about different things.** Queue and Insights were two tabs and that WAS
wrong: "Insights" is not a thing a student does, so nothing on the bar said
what was behind it, which is the "a screen nobody presses into is a screen
nobody has" failure /League and /Review were each rebuilt out of. Stacking them
fixed the invisibility and bought the other failure — one column carrying every
number the app knows, with nothing saying which feature each was about.

**A TAB BAR WHOSE LABELS ARE THE THINGS YOU DO IS NAVIGATION.** Today · Cards ·
Quizzes · Mistakes · Hours. A student who has just spent twenty minutes on
flashcards can see which tab is about to tell them something, which is the
thing "Queue / Insights" could never do.

### EVERY TAB IS THE SAME FOUR THINGS

One headline figure · how it moved against the student's OWN previous period ·
one sentence saying what that means · then the breakdown. Learned once on the
first tab and read at a glance on the other three, which is most of why a
report reads faster than a dashboard carrying identical data.

That shape is also what "evaluative" turned out to mean. **There is
deliberately NO progress score out of 100**: the app already has one number
everything is standardised around, and a second invented scale on the page
beside it would be a figure nobody can argue with competing with the one they
can — the refusal `closingFacts` makes on the first-run screen and the console
makes about its own lattice. `progressReport.test.mjs` asserts the absence.

### THE COMPUTATION WAS ALREADY THERE AND NOBODY HAD DRAWN IT

Nothing new is tracked. `commandTermStats`, `retentionOutlook`, `cardMastery`,
`repeatOffenders`, `fixState`, `countableByDay` and `bankSummary` were all
written, all derived, and most of them read by nothing. **The command-term
table is the clearest case**: which command terms a student loses marks on is
the most examiner-like statistic this app can produce, QuizPlayer has been
writing `command_term` onto every question result, and only the MARKER had ever
been shown them. "Collect nothing you don't use", inverted, for the seventh
recorded time.

### A COMPARISON NEEDS LIKE FOR LIKE, AND THE WEEK IS THE TRAP

Trailing-28 against the 28 before it is fair by construction. "This week" is
NOT: it is Monday-to-now, so comparing it against a WHOLE previous week tells
every student they are behind until Sunday — the trap `weekPace` was written to
close, met again one module over and with every opportunity to reopen it. The
previous window is cut to the SAME NUMBER OF DAYS, so Wednesday is measured
against Wednesday.

**AND IT REFUSES RATHER THAN SCORING SOMEBODY ON TWO DATA POINTS.** Every delta
has a floor on BOTH sides and is NULL under it — never 0, which means "holding
steady" and must not double as "I do not know yet" — with a note saying how
many more are needed. "All" has no predecessor at all, so every delta on it is
absent and the note says why. The rule `TREND_MIN`, `CALIBRATION_MIN`,
`MARK_MIN_OBS` and `MIN_BASELINE_WEEKS` each already keep.

**A VERDICT IS ALLOWED TO SAY NOTHING.** Padding it to always produce a
sentence is how a page teaches a student its words are decoration, which is the
same rule the dashboard rail keeps about its own figures.

### FOUR SHAPE ASSUMPTIONS, ALL FOUND BY READING THE HELPER

Each of these renders perfectly and is simply a different number, or nothing:

- **`cardMastery` ALREADY RETURNS 0–100.** The obvious normalise
  (`m <= 1 ? m * 100 : m`) reads a card sitting at a mastery of 1 as a card at
  100% — the worst card in the deck drawn as the best.
- **`countableByDay` yields `{ claimed, counted, capped }` per day, not a
  number.** Read as a scalar every day is NaN and the report prints zero
  minutes at somebody who studied all week.
- **`retentionOutlook().slipping` is a COUNT, not an array.** `?.length` on it
  is undefined, coerces to 0, and reports every deck as holding.
- **`commandTermStats` returns `{ rows, weakest, strongest }`, not an array**,
  and a row is keyed `id`/`label`, never `term`. Read as a list it is empty
  every time and the panel silently never draws.

### AND `isDay` ACCEPTED ANYTHING TEN CHARACTERS LONG

The obvious implementation takes the first ten characters of a value and
accepts it if that is ten long. `String({})` slices to `"[object Ob"`, which is
ten characters, passes, and then compares as a string against every real day —
it sorts ABOVE "2026-…", so on an unbounded window (which is what "All" passes)
a junk value counts as a row that happened. **The shape is checked now, not the
length.** Its own test found it; nothing on screen would have.

### WHAT THE SCREENSHOTS AND THE MEASUREMENTS CAUGHT

- **Six headings read "CARDS REVIEWED UNDEFINED".** `periodRange` returned the
  bounds and not the WORDS, so every `{range.blurb}` interpolated the literal
  string. It throws nothing and passes every test that does not look at the
  screen. The range carries its own label now.
- **"MISTAKES CLIPPED INSIDE ITS OWN PILL AT 360."** The identical fault the
  Ranked bar hit, found the identical way — comparing each button's
  `scrollWidth` against its `clientWidth` rather than by looking. `text-xs
  px-0.5` below `sm` clears it; renaming the tab was the other option and is not
  available, because "Mistakes" is what /MistakeBank is called everywhere else.
- **A "+3" chip sat beside "0/9 mistakes fixed".** Nothing records WHEN a
  mistake became fixed — the state is derived from the ladder and a later sit —
  so the only period figure available was how many were DRILLED, and a movement
  chip that describes a different number from the one it sits on is worse than
  no chip. Drilled is a stat, where it is labelled.
- **"3h 10m" with "+125 min" beside it** is two units for one quantity.
- **"Methods is the one pulling hardest"** reads as the subject carrying you.
  `subjects` is sorted WEAKEST FIRST, so that sentence sent a student to revise
  the thing they were already best at.
- **Four green blocks are not a week.** The day strip grew weekday initials,
  and only while there are few enough to read.

### THE AUDIT MOVED, AND `InsightsTab` IS DELETED

The pile audit — the honest split into due, never-opened and put-away — is
about FLASHCARDS, so it lives on the Cards tab rather than under a queue that
ranks all seven kinds. `InsightsTab` had one job, which was to be the other
half of a two-tab page; its five panels are distributed to the tabs they are
about and the wrapper has no importers left.

### THE PROBE DRAWS THE REAL BAR, AND TWO FIXTURES WERE WRONG

`ProgressTabs` is a component so `scripts/_floorProbe.jsx?v=report` can measure
the REAL bar at 360 — a stand-in would have been measuring itself, which is the
mirror this codebase keeps deleting. Two fixture faults had to be fixed before
anything could be judged, and both are the lesson about checking a layout
against the shape of real data: the attempts carried no `command_term`, so the
command-term panel was absent rather than empty; and the bank cards carried
`repetitions` but no review counts, and **`fixState` keys on the review counts
and `interval_days`**, so every mistake sat in "Not started" and the ladder
panel drew one grey bar.

### THE SWEEP RAN AGAINST A RED BASELINE, WHICH PROVES NOTHING

Twenty injections reported BIT on the first pass and the suite was already
failing one check, so every one of them "bit" trivially. **Check the baseline is
green before sweeping.** That is the injection-harness twin of the exit-code
lesson one release ago, and it fails in the same direction: it tells you the
guards are fine when nothing has been tested.

Of the three that were genuinely silent once the baseline was green, two were
weak GUARDS rather than weak injections:

- **`measurable` was only asserted through the report.** `sitScores` already
  drops retries, so the headline average is right either way — but the
  per-subject table and the command terms walk the predicate DIRECTLY, so
  dropping its filter feeds a retry into both of those silently.
- **`/^\s*\["today"/m` passes with "today" ANYWHERE in the list**, because `m`
  makes `^` match at every line start. The queue could be moved to the end and
  the guard said nothing. It reads the first entry now.

Draw it with `scripts/_floorProbe.jsx?v=report`, which deals all four feature
tabs one under the other with a previous period behind them — a fixture with
rows on only one side makes every delta correctly absent, and the one state the
layout has to survive is the one with a movement chip in it. Both themes, and
at 390.

## Four more dead links, three of them on the event bus

**"Check the whole site for other dead deep links."** The `?tab=spaced` class
generalises two ways — any param a link emits that the destination never
reads, and any *event* fired that nothing listens for — so both were swept
tree-wide rather than by reading the files that looked likely.

**THE QUERY SWEEP CAME BACK ALMOST CLEAN**, which is worth recording because
it is the answer. All eight `?tool=` ids `aceKnowledge` links to are real;
`Study?subject=` and `?topic=` are read by `SpacedRepetition` and `ExamMode`,
which are the components the page renders; every `createPageUrl` names a real
page; `/forgot-password` is routed. One genuine hit — `Goals?tab=planner`,
where Goals reads `?plan=` and has never read `?tab=` — and it is in
`TodaysTimetable`, which **has no importers**. Repointed anyway, and the file
now says at the top that nothing mounts it, so the next session decides rather
than re-auditing.

**THE EVENT BUS IS WHERE THEY WERE.** A `dispatchEvent` with no listener is
the same failure reached through a different mechanism, and it is quieter:
there is no URL to look at, no page to land on wrong, and nothing to notice.

- **`startFlashcardReview` → `triggerDeckReview` WAS A RELAY WITH NOTHING ON
  THE FAR END.** The dashboard's deck reminders navigated to /Study, waited
  **500ms** and fired the first; Study heard it, switched tab, waited another
  **300ms** and fired the second — which no component in the tree has ever
  listened for. So "review this deck" opened the Study page and the deck never
  opened. Three hops, two timer races, and the last link unconnected.
- **`studyTechniqueChanged`** fired on every Study tab change. No listener.
- **`studySessionSaved`** fired on every saved pomodoro, with a comment saying
  the Goals page would "pick up new study time instantly". Goals never
  listened, and neither did anything else.

The relay is replaced by a LINK: `?tab=spaced_repetition&subject=`, which
`SpacedRepetition` has read the whole time and whose own comment states the
rule the events broke — *"a deep link that filters invisibly is a page that
looks like it has lost half your decks."* One navigation, no timers, and it
lands in the control the student can see and clear. The other two are deleted.

`reachable.test.mjs` scans for the shape now: every `CustomEvent` dispatched
must be one something listens for. Verified by putting one back.

## Progress: a trajectory, a subject, and cards only where you press

**"Make Progress more aesthetic and feel more high utility."** Four changes,
and the first two are the ones that matter.

### A PAGE ABOUT MOVEMENT HAD NO TRAJECTORY

Every figure was a point reading with one movement chip beside it. `Spark`
draws the headline's own quantity across the window, from `dailySeries` over
rows the report already holds — no query, nothing stored, and it cannot
disagree with the number beside it because it is built from the same array.

**IT SITS BESIDE THE FIGURE, NOT UNDER IT**, in the air the strip already had
to the right of a four-character number, so it costs no height. `self-start`
and not `self-center`: the column beside it is the figure, the verdict AND the
stats run, so centring put the line **seventy measured pixels** below the
number it belongs to — level with the sentence, reading as a chart of the
prose.

**A COUNT HAS REAL ZEROES. AN AVERAGE HAS GAPS.** Cards reviewed and minutes
studied have a meaningful zero: a day with nothing in it is a day you did
nothing. A quiz average does NOT — a day with no sit is a day with no
information, and plotting it at the floor draws a rest day as having scored
nothing. That is `Number(null) === 0` pointed at a chart, so `dailySeries`
takes an `aggregate` argument and emits `null` for an empty day when there is
one, and `Spark` BREAKS the path there rather than joining across it.

**MISTAKES CARRIES NO LINE, AND THAT IS THE REFUSAL.** Nothing records WHEN a
mistake became fixed — the state is derived from the ladder and a later sit —
which is already why that headline carries no delta. A rising line under "3/9
fixed" would be the same invented claim drawn larger. Asserted as an absence,
because the obvious improvement is to give every tab one.

It is a sparkline and must not become a chart: no axes, no gridlines, no
tooltip, no legend. recharts is already in the bundle and is the wrong tool at
28px — it mounts a ResizeObserver and a component tree to draw one polyline.

### CARDS ARE FOR ACTIONS. EVERYTHING ELSE IS A RULED SECTION

Measured on the render: **six `card-soft` boxes per tab** — the outstanding-work
rows, the figure strip and every panel, all the same object at the same weight.
So nothing on screen said which of them could be PRESSED, which is the
"nineteen identical boxes" failure the console section records, on the page
whose own rework had just established that the action outranks the analytics.

One rule now carries the hierarchy: **a bordered, elevated box is something
you do; a heading with a rule under it is something you read.** The queue rows
keep `card-soft on-table` and are the only thing on a tab that has it, so they
lead by construction rather than by being bigger. The rule does the job the
border was doing — it TERMINATES the band, so the space beside a two-row list
is margin somebody chose, which is the Quizzes-shelf idiom.

### A BAND, NOT A THIRD ROOM

`.floor` and `.console` scope their own palettes, and Progress deliberately
does not get one: it is a core screen a student passes through rather than a
destination, and a third palette is a third set of silent failures to guard —
a misspelled token inherits, a token used outside its class is blank, the
class going missing blanks all of them. What it gets is a GROUND. The eyebrow,
the tab bar and the controls sit on `--secondary` with a rule under them, so
the chrome is visibly chrome and the report starts on the page's own surface.
Identity for one token and nothing to keep in sync.

### ONE SUBJECT, ACROSS EVERY TAB

Every figure was whole-account, and the question a student has in the week
before a SAC is about ONE subject. All four reports already group by subject
internally; `sliceBySubject` is what exposes it.

**IT SLICES THE INPUTS, NOT THE REPORTS**, and that is what keeps a tab
coherent. The action rows come out of `studyQueue`, which takes the same
arrays — so filtering once means the work, the figure, the line and every
panel are about the same subject and cannot disagree. A subject threaded into
the four builders alone would leave the rows at the top talking about the
whole account three inches above a figure that is not: the "two surfaces
answer one question" failure, built in on purpose.

- **An ATTEMPT carries no subject of its own.** It is reached through its quiz,
  so the quizzes are sliced first and the attempts matched against what
  survives. An attempt whose quiz was DELETED is dropped from a subject view
  and kept by "All subjects" — the account-wide average still counts it, which
  is the rule `quizDeck` keeps, and there is no honest way to say which
  subject it was.
- **The list is off the ROWS, not off `user_subjects`.** A student who dropped
  a subject still has its cards and its marks, and a filter that cannot reach
  them hides their own work. Sorted by NAME rather than volume: a control
  whose options move between visits is one nobody can learn.
- **TODAY IS NEVER FILTERED.** It ranks all seven kinds against each other, so
  narrowing it would hide a SAC on Friday because somebody was looking at
  Legal. The control is not drawn there at all.
- **Nor for one subject.** A filter with a single option is the single-tab
  `Tabs` rule: nothing can be switched to.

### THE SWEEP, AND WHAT IT SAID ABOUT THE GUARDS

6000 → 3556 → **3297px** at 1100, and 3 sparklines where Mistakes correctly
draws none. 22 injections against a green baseline, both `^FAIL` and the exit
code observed.

**THREE GUARDS PASSED WITH THE BUG IN, AND ALL THREE WERE PINNED TO SOURCE.**
`if (false) { … MIN_SPAN … }` still contains the name; `runs.push(run)`
survives after the loop with the gap-break deleted; and `workFor(tabQueue,`
was found on one tab while another had reverted. That is mechanism-pinning
again, so **the sparkline's two decisions are pure functions now**
(`src/lib/spark.js`) and the test reads what they RETURN. In a `.js` and not
inside `Spark.jsx`, because the test loader will not resolve a `.jsx` — the
trap `xpRanks.js` was extracted out of `xpSystem.jsx` for, met again.

**AND ONE GUARD REPORTED A DEFECT ON CORRECT CODE.** The "Today is never
filtered" check sliced from `tab === "today"` to the next `</div>`, which runs
straight past the ternary's `:` into the branch that SHOULD carry the filter.
A false positive is the direction that gets a good guard deleted; it walks the
ternary's own parens now. Sixth recorded time for *a span match is not a
scan*.

Two injections stayed silent and both were the test's fault, not the guard's:
a COUNT window dropping its zero is masked by the `MIN_SPAN` branch unless the
fixture is wide enough, and `dailySeries` skipping out-of-range rows is
genuinely unobservable because the emit loop only walks `from…to` anyway —
defence in depth, where an injection cannot change behaviour and therefore
tests nothing.

## Progress: the action outranks the analytics, and two doors were dead

**"In the progress there is a bunch of dead space, useless info and I still
feel like it takes the user too much effort to find the cards to sift through
and to find info. The analytics should be more aesthetic and more interactive.
The page needs to feel more integrated rather than isolated stats. Also the
action items like to check off flashcards are more important than the random
analytics."**

Every claim was measurable and every one of them was true. Measured rather
than eyeballed, which is what turned "dead space" into a list:

| | before | after |
|---|---|---|
| the page, at 1100 | **6,000px** | 3,556 |
| the page, at 390 | **7,408px** | 5,011 |
| `ReportHead`, per tab, ×4 | **252px** | 131 |
| the Cards tab | **1,491px** | ~650 |
| the Hours tab | **1,962px** | ~730 |
| panels saying nothing | three, 560px | none |
| pressable rows | **zero** | every row with an exact destination |

### THE BUTTON WORKED AND THE DESTINATION DID NOT

Found while mapping which rows could honestly become doors, and it is the
headline of this release rather than a side-effect of it.

**`?tab=spaced` IS NOT A TECHNIQUE ID.** Study's deep link is
`TECHNIQUES.some(x => x.id === t)` and the id is `spaced_repetition`, so that
value matched nothing and `activeTab` stayed at its `"pomodoro"` default.
**FIVE call sites sent it**: the queue's two card rows, `startReview` (which
is the pile audit's own Review button AND the "N cards for today → Start"
panel), and both doors on the Cards tab. So **every single way into the
flashcard review from the Progress page landed a student on a Pomodoro
timer** — which is literally "it takes too much effort to find the cards",
arrived at from the one direction nobody would look: the entrance was there,
it was labelled correctly, and it went somewhere else.

**AND `?tab=resit` WAS WORSE, because MistakeBank did not read the query at
all.** A bare `useState("fix")`, and its ids are `fix`/`redo` — so the
"questions to sit again" row, which exists to open the Sit again tab, opened
Fix. Both halves wrong, independently.

Nothing throws, nothing renders wrong, and the destination looks exactly as it
does when somebody navigates there by hand. This is the same silent class as
the missing columns `dbColumns.test.mjs` exists for and the `@/` alias
`serverBoot.test.mjs` exists for: it builds, it lints, it passes every check,
and it is simply a different screen from the one the link promised.

`reachable.test.mjs` now asserts the property `rankedMove.test.mjs` already
keeps about the ATAR component moves, generalised: **every `?tab=` a link
emits must be a value the destination page honours**, with the honoured list
read OFF each page rather than restated here. Plus the other half the scan
cannot see — that each page still READS the query and applies it, because
with the effect deleted rather than wrong every link in the tree stays valid
and every one of them silently stops working.

**ITS FIRST DRAFT PRODUCED A FALSE POSITIVE ON THE FIRST RUN.** The builder
pass took "the first `query:` within 400 characters of a `page:`", and
`COMPONENT_MOVE` lists MistakeBank with no query and Study with
`?tab=pomodoro` on the next line — so the scan reported MistakeBank as linking
to a technique. That is "a scan that matches somewhere in a large span is not
a scan" for the fifth recorded time, in the direction that gets a good guard
DELETED rather than merely ignored. The window is the enclosing object
literal, found by brace depth.

### ACT, THEN READ

Every feature tab opened with a 252px figure and carried its one action in the
top-right corner as a small outlined button. So the thing a student can DO was
the smallest element on a screen of numbers about what they had already done.

**Each tab now leads with ITS OWN outstanding rows**, out of the one queue the
Today tab draws, with the button on the row — `workFor(queue, tab)` over
`TAB_KINDS`, drawn with the same `QueueRow`. Nothing is stored and nothing is
recomputed, so a count here cannot disagree with the same row one tab over,
which is why the filter is one exported map rather than a list of kinds
written out at each call site.

- **`TAB_KINDS.hours` IS DELIBERATELY EMPTY, and the test asserts it.** There
  is no such thing as an overdue hour — nothing in `studyQueue` is about time
  — so that tab leads with its figure and a door. Inventing a row to make the
  four tabs symmetrical is the padding every builder in `studyQueue.js`
  refuses, and an empty constant is exactly the thing a later session
  "fixes".
- **`assessment` belongs to no feature.** A SAC is the whole term, not a
  flashcard or a quiz, so it stays on Today, which is the tab that ranks all
  seven kinds against each other.
- **NO KIND REACHES TWO TABS**, or the same work is offered twice.
- **The strip's corner door is drawn ONLY when there is no work to lead
  with.** Two ways to the same place, one above the other, is the duplication
  this codebase keeps deleting — and the corner button is the weaker of the
  two.

`ReportStrip` replaces `ReportHead` and the height was the point: the figure,
the movement chip and the label share a baseline instead of stacking, and the
supporting figures are an inline run rather than a bordered four-column grid
that went 2-up and grew on a phone. 252 → 131, four times over.

### EVERY BAR IS A DOOR — WHERE THE DESTINATION IS EXACT

A bar with no way through is a diagnosis, which is Ranked's own lesson about
its ATAR components, met on the page that carries more bars than any other.
Not one row was pressable, so a student reading "Evaluate 71%" had to work out
for themselves which of twenty-four screens moves it.

A subject row opens that subject's hub. A command-term row seeds THAT term's
tool through `toolQuery`, the builder every other screen hands a problem over
with — it used to be flat text beside one shared "Work on these" link, which
is a door to the tool and not to the problem. A technique row opens THAT
technique on /Study, checked against Study's own ids by the scan above.
Stability-by-subject opens that subject's review session.

**AND THE ROWS WITH NO EXACT DESTINATION STAY FLAT.** There is no review
session filtered to one strength band, so "Shaky · 7 cards" is not a link —
sending somebody to the whole deck under that row is the half-wired shape this
app keeps meeting, and the refusal is what keeps the other doors worth
pressing. The test asserts the absence, because the obvious "improvement" is
to give every row something.

The reasoning lives in a comment and NOT in the panel's note. The first draft
printed "so these rows do not pretend to be links" on screen — a student does
not need to be told what a panel decided not to do.

### WHAT WAS CUT, AND THE RULE THAT REPLACED THE REST

- **`CognitiveProfilePanel`, 599px** — the single biggest block on the page, a
  radar over five axes of which three read "not measured yet" on a real
  account. Deleted. `cognitiveProfile.js` stays: `aceTerms.js` reads `AXES`.
- **"Retrieval vs review", 334px** — a percentage, a two-colour bar, a legend,
  a technique list and a paragraph, printing **0%** on a real account because
  the figure is a share of LOGGED technique minutes and most students log
  against quizzes. The techniques breakdown it was built on survives on the
  HOURS tab where the hours live, with every row a door.
- **"How long it holds up", 205px** — its own copy called it "the only
  subjective signal in here". That was the argument FOR it and it is the
  argument against: both axes come from the same self-report, so it cannot
  tell a student anything they did not type in. `lengthCurve` is kept with a
  note at its definition — decide, do not re-audit.
- **A PANEL WITH NOTHING TO SAY IS NOT DRAWN.** `WeakTopicsPanel` (94px of
  "nothing is standing out yet"), `AttentionPanel` (132px of "no timed
  sessions") and `MemoryPanel` (two boxes explaining what would fill them) all
  return null now. On a first-week account that was ~560px of apology, stacked.

**The empty-panel guard's first draft matched ANY `return null` in the file
and MemoryPanel has one inside `ForecastChart`** — so the thing being checked
was a helper forty lines above the component that matters, and the injection
passed. It reads the default export's own head now.

### DENSITY, AND THE VIEWPORT-IS-NOT-ELEMENT TRAP AGAIN

The two-column split was `xl:grid-cols-2`. Tailwind breakpoints are
VIEWPORT-based and the page is `max-w-5xl`, so a 1100px laptop fell to one
column inside a 1024px container — **a bar a thousand pixels wide to say "7
cards"**. At `lg` the container is already at its measure, so the split fires
exactly when there is room for it. Same trap the streak panel and `WeekPace`
each record.

**THE PILE SPLIT CAME OUT OF THE FOLD AND FILLS THE SECOND COLUMN.** This page
was built around one sentence — "the website always thinks a bunch of
flashcards are due" — and the answer to it is the three figures saying most of
the pile is material nobody has opened. Folding THAT away would hide the
page's own reason for existing, so it sits beside the strength bands as the
complementary cut of one deck: how strong the cards are, against how many are
asking. What stays folded is the per-subject list under it, which is long, has
three buttons a row, and is what somebody opens once a fortnight.

**The audit lost its own fold at the same time.** Two chevrons, one inside the
other, is the nested-control failure `BoardSwitch` and `PeriodSwitch` each
record about tab bars.

`MoreDetail` is the one fold, keyed `acedit.progress.detail` across every tab
— a student who folded the methodology away on Cards has said what they think
of a methodology rail, and asking again on Hours is the app not listening. It
**NAMES what is behind it** ("How it is holding, and every pile"), because a
chevron on nothing is a control nobody presses, which is the call the science
rail already makes. It defaults CLOSED, since this is the half that was making
the page long. The test refuses a fold labelled "More detail".

### The sweep: 27 injections, three silent, and two of those were the guard

Baseline green first, both `^FAIL` and the exit code observed — the two
lessons the last two releases each cost one sweep to learn.

Of the three that did not bite, only one was a weak injection. The
command-term guard asserted that `toolQuery` is CALLED, not that its result is
a row's `to`, so renaming the key passed; the empty-panel guard is the
`ForecastChart` false match above. The third — making Study's deep link
permissive rather than deleting it — correctly does not bite: a page honouring
MORE values does not break "every link names a value the page honours", and
the deletion case, which is the real risk, bites.

Draw it with `scripts/_floorProbe.jsx?v=report`, which now builds the REAL
`studyQueue` behind the fixture and slices it per tab — a fixture handing the
tabs an empty `work` array would draw the one thing this release moved to the
top as nothing at all, which is the lesson the Quizzes shelf learned about
checking a layout against the shape of the data somebody actually has. It
carries an unmarked answer for the same reason: without one the Quizzes tab's
lead is invisible. Both themes, and at 390.

## Three figures about other people, and a to-do list with no done pile

**"Get rid of this off of the dashboard. Also let's keep improving yet making
progress even more user friendly. Also I feel like the top bar attached can be
more aesthetic."** Three surfaces, and all three were the same fault in
different clothes: **weight going to the thing that was not the point.**

### THE DASHBOARD STRIP WAS THREE NUMBERS ABOUT OTHER PEOPLE

`🎓 91.20 ATAR · 🏆 #2 · 6,998 XP off Michael Zander`, in 11px type, directly
above a hero whose whole design is that it **makes ONE case**. That page's own
section above says it: progress belongs on Ranked and Analytics, the
distance-to-target block was removed for exactly this reason, and Today's Play
lost its footer strip for it too. The strip was the fourth attempt at the same
thing, and the worst of the four, because it was not even about the student —
two of its three figures are a comparison with somebody else, which is the
BOARD's job and sits on a page one tap away that draws all of it properly.

**AND IT WAS THE ONLY READER OF A 200-ROW QUERY.** `rankInfo` existed for the
strip, `rankGap` existed for `rankInfo`, and both existed for a
`Leaderboard.list('-total_xp', 200)` fired on every paint of the app's busiest
screen. Deleting the strip deleted the query, which is the better half of the
change and was invisible from the screenshot.

### THE TOP BAR WAS FIVE FILLED CHIPS ON ONE LINE

A theme toggle, a grey AI pill, a RED streak pill, an ORANGE XP pill and a
GREEN "Premium" pill. Nothing led, because everything was tinted at the same
strength — the "six bordered chips on one line is a toolbar" shape the Ranked
header was rebuilt out of, in the one strip that is on EVERY screen.

- **ONE STAT GROUP, AND THE HUES SURVIVE ONLY ON THE GLYPHS.** Streak and XP
  are two readings of one question and **already pointed at the same
  destination**, so two pills were one control drawn twice. They are one quiet
  pill with a hairline between the halves; the flame stays streak-red and the
  bolt stays XP-amber, because those are what a student reads them BY. What
  goes is the tinted ground behind each, which is what made them shout. A half
  with nothing in it is not drawn, the divider exists only BETWEEN two present
  halves (a leading rule with nothing to its left reads as a clipped element),
  and with neither there is no pill at all.
- **THE CHROME IS CHROME.** The theme toggle and the AI meter are plain icon
  buttons with no fill, which is what they always were underneath. The meter
  KEEPS its figure — "the number IS the label" is its own rule and still right
  — and loses its ground.
- **PREMIUM IS STATUS, SO IT IS NOT DRAWN AS A COUNTER.** A filled green pill
  reading "Premium" sat beside two numbers that move every session, spending a
  figure's worth of weight on the one fact that never changes. It is a bare
  crown. **Drawn in the brand green it was still the brightest thing in the
  group** — only the screenshot said so — so it is MUTED, with the colour on
  the hover, which is also what says it opens something.

**THE PROFILE IS HANDED DOWN NOW, NOT FETCHED AGAIN.** TopNav ran its own
`auth.me()` + `UserProfile.filter()` on mount while Layout, which renders it,
already held that row and already passed it to five other components. It is
also strictly MORE correct: Layout downgrades an expired premium and a lapsed
trial BEFORE it publishes the profile, so the raw read meant a subscription
that ran out last week still drew the crown. That is also what made the bar
drawable in the probe at all — `scripts/_floorProbe.jsx?v=topnav` deals a full
account, a first-week one, and a streak with no XP, which is the only way to
see that the divider rule holds.

### /REVIEW: A TO-DO LIST WITH NO DONE PILE IS A LIST OF FAILINGS

The page answered what a student OWES and nothing else — and **that list gets
SHORTER the better they do**, so its reward for a week of real work was a
shorter list of things they had not done. Somebody who cleared eighty cards and
sat three quizzes arrived at the same screen as somebody who opened nothing.

**`clearedThisWeek` is the other half, and it is counted off the SAME ROWS.**
Cards and mistakes with a review inside this week, attempts sat inside it, and
the minutes `studyEvents` already reports. Nothing is stored — the rule
`studyQueue` and `redoQueue` already keep — so there is no "completed" table,
nothing to backfill, and "12 cards ready" shrinking by eight cannot contradict
"8 cards reviewed" appearing, because they are one array read twice.

- **THE WEEK IS `studyLog`'s MONDAY.** `date-fns` defaults `startOfWeek` to
  SUNDAY, which put five surfaces a full week out of step with nine others one
  day in seven. Rolling the Monday maths again here would be the tenth copy.
- **A ROW WITH NO DATE IS NEVER COUNTED.** `Number(null)` is 0 and an empty
  date slices to `""`, which compares LOW against any real day — so a coerced
  comparison files every undated row OUTSIDE the window and the obvious "fix",
  defaulting it to today, files every one of them INSIDE it. Both are wrong and
  only one is visible. **That trap is now in its tenth module.**
- **NO ZERO ROWS, and a quiet week draws nothing at all.** `any` is what the
  strip renders on, so "0 cards reviewed this week" cannot be printed at
  somebody on a Monday morning — the padding every builder in `studyQueue.js`
  refuses, pointed at the half that congratulates.
- **THE TIER RIDES ON EACH CLEARED ITEM**, so a figure and the queue row it
  came off share an ink. Without it the strip needs its own kind→tier table,
  and the copy that drifted would print "quizzes sat" in a colour the queue
  uses for something else.
- **A strip, not a row of tiles.** Four bordered stat tiles is the shape this
  codebase keeps deleting. These are three or four small figures read together
  as one sentence, so they are set as one.

**THERE IS NO CHECKBOX, AND THERE CANNOT BE ONE.** The obvious build for
"check items off" needs a `dismissed` flag — the one thing `studyQueue.js`'s
own header rules out, and a flag would let a student tick away a SAC that is
still on Friday. **THE WORK ticks the row.** What was actually missing is that
every row leaves to another page and **nothing re-read the data when the
student came back**, so the list they returned to was the list they left, with
the thing they had just done still on it. The page refetches on becoming
visible — not on a timer, which would be a query per student per interval to
answer a question that only changes when they go and do something — and holds
while `globalBusy` says anything in the app is mid-flight, which is
`liveRefresh`'s own registry rather than a second opinion.

Anything that was on the list and is not any more is held for seven seconds
with a line through it and a tick, above the rest, then goes. Two guards, both
verified by putting the bug back:

- **THE FIRST SETTLE ANNOUNCES NOTHING**, or opening the page ticks off
  everything the student ever cleared.
- **A FAILED READ IS NOT FINISHING.** The catch hands back six empty arrays, so
  without `loadOk` an outage empties the queue and every item on it is
  announced as done — congratulating somebody for a 500.

**THE CHARTS CAME OUT FROM BEHIND A TAB.** Queue and Insights were two tabs, so
the half of the page answering "is any of this working" sat behind a control a
student had to know to press — and a screen nobody presses into is a screen
nobody has, which is what **/League and /Review were BOTH rebuilt out of one
release ago**. They stack now, in the order the questions get asked.
`?tab=insights` still exists and SCROLLS rather than selects, because
`/Analytics` redirects to it and dropping somebody at the top of a long page is
the half-wired shape this app keeps meeting: the right page, and the thing it
promised to open does not open.

**AND THE EMPTY QUEUE IS A RESULT RATHER THAN A VOID.** It was a grey tick over
"nothing is asking for you" — the same card an account that has never done
anything would get, which made the page's one moment of success an absence. It
says WHY the list is empty, and the why is their own week. **With a quiet week
behind it the claim is DROPPED rather than invented**: an empty queue on a
Monday morning is a real caught-up and is not an achievement.

`ClearedStrip` and `ClearedRow` are in `components/study/` rather than inside
the page, because /Review is auth-gated and the one thing that settles a layout
is opening it. Draw the lot with `scripts/_floorProbe.jsx?v=queue`, which deals
the strip, a ticking row, **both** caught-up states and the charts under them —
a loaded account can only ever show one of the three at a time.

## The dashboard answers one question

**THE TABLE IS GONE, AND THE GROUND IS FLAT.** `TableGround` painted two radial
washes, a vignette and a woven texture behind the dashboard, lit by the hour —
warm from the top-left corner, falling away at the edges. It was the only page
in the app whose ground was not flat `--background`, so the top of the page read
as a tinted band that stopped partway down and lined up with nothing above or
below it: the header strip, every other route and the dashboard's own lower half
were all one colour and the hero was not.

What it was FOR survives. The panels are objects on a surface because `.on-table`
gives them elevation, and that is unchanged — the shadow was always doing that
work; the paint underneath was only ever colour. `tableHour()` went with it, so
`theme.js`'s two references to it were repointed rather than left naming a
function nothing exports. The content wrapper's `relative z-10` went too: it
existed solely to lift the page over an absolutely positioned ground, and a
stacking context whose reason has been deleted is the drift this file keeps
recording.

**"What do I do right now."** Today's Play is the page; everything else is
context around it. Progress belongs on Ranked and Analytics, which exist to
show it properly — the distance-to-target block was removed for that reason,
and it was the third progress readout on one screen.

The table stays. `TableGround`, `Placed` and the fanned `HandRail` are the only
place in the app with that vocabulary and they are what stop a page full of
cards reading as a document. Concordance means the panels obey the same tokens
and card shapes as the rest, not that the felt goes.

Nothing is printed twice. The streak had its number in the header strip AND a
panel below with the run of seven in it; the panel says it properly, so the
strip stopped saying it at all. Today's Play carried a footer strip too —
today's minutes, the week against a 20h goal, the average quiz — and all three
went the same way: the week's time is a panel of its own that compares it to
the student's own usual rather than to a number nobody chose, and the quiz
average is on Quizzes beside the trend that gives it meaning. A hero that makes
ONE case does not close with a row of context that is the third thing on screen
answering "how am I doing".

**The hero MAKES A CASE, it does not assert one.** Three columns: the card,
the move and one button, and the rail — what fired it, what skipping it costs,
and what it is worth in ATAR points (`todaysCase.js`).

EVERY RAIL ROW IS DROPPED WHEN ITS NUMBER IS NOT REAL, and the rail disappears
when none survive. A first-week account has no components and no cards below
recall; printing "+0.00 ATAR" at them teaches a student that the numbers on
this page are decoration, after which the real ones do not land either.

The payoff is ATAR points and never XP. `liftFor` differences two runs of the
same model Ranked uses, so it is checkable; XP is a number the app invented.

**The card turns over to the actual work.** This column has been a dealt
playing card, then a 3D brain, and is a card again — but not the same card.
The first turned over to an icon and the move's LABEL, which is the headline
beside it restated in the largest element on the page. The brain carried real
information and none of it was about the work; interesting once, then never
again on a screen opened every morning.

It now turns over to the real question off their own deck, the real assessment
title, or the clock counting the block. `previewFor` NEVER invents a face —
every branch returns null rather than a placeholder, because the card turns on
a promise ("here is the first one") and a face reading "your question will
appear here" breaks it on the one interaction the panel asks for. With nothing
real, it keeps the old icon-and-label face, which promises nothing.

The rank still carries urgency (Ace = deadline, Jack = not started). It could
never justify the space alone; the face is what pays for it.

Two things the brain took with it when it went. The rail's "4 regions your
recent work hasn't touched" row — evidence that only reads next to a graphic
goes when the graphic does, or it is jargon a student cannot check. And
`CommitmentRun`'s ghost pack, which existed to give the empty state an object:
with a real card two inches away, a second row of card shapes reads as a
loading skeleton. The sentence asking for a commitment stays either way.

A move needs `technique` (which regions) and `component` (which ATAR slice) to
have a case at all, and `why` for its trigger row. Add a move without them and
it silently renders bare.

**A flip is a tween; a deal is a spring.** MovePreview's card wobbled on its
way over because both animations shared one `animate` on one spring — hovering
re-entered it with velocity still on `rotate` and `scale`. They are nested now:
outer does the deal once, inner does `rotateY` alone on a fixed 0.42s tween, so
a fast hover-out-hover-in cannot stutter. `perspective` goes on the PARENT; an
element cannot supply its own vanishing point, and on the child a rotateY reads
as a horizontal squash.

**And hover detection NEVER goes on the element that rotates.** That was the
real cause and the tween alone did not fix it. As the card turns through 90°
its projected width collapses to nothing, so the stationary pointer falls
outside its own hit box — `pointerleave` fires, it turns back, the box widens,
`pointerenter` fires, forever. Holding the mouse still made it oscillate, which
is why it looked like an animation bug and was not. `onPointerEnter`/`Leave`
sit on the static wrapper now; only the inner element rotates. Anything that
scales, rotates or flips on hover has this bug waiting in it.

**Clearing the pile is an event, and the dashboard says so.** A student who
worked through their cards — or cleared them on /Review by marking them known —
came back to a hero that behaved as though nothing had happened. There is an
"all caught up" move now, and it is only claimed by somebody who HAS a deck to
be caught up on; congratulating an empty account on owning nothing is worse
than silence. A pile under ten also no longer falls through the cracks: the
high-priority branch needs ten to beat a streak on the line, the low-priority
one only has to beat a generic Pomodoro.

## NOTHING EVER INSERTED A LEADERBOARD ROW

**"Some users earned XP, doesn't sync up with Ranked or the ATAR."** One cause,
eleven call sites, and it had been there since the migration.

Every mirror into `leaderboards` — XP, streak, study time, the ATAR, on seven
server paths and four client ones — was shaped `select id where user_email → if
(row) update`. **There was no `else` anywhere in the tree.** The only rows in
the table are the 42 that phase 3c migrated against 132 profiles, so roughly
ninety accounts plus every account created since earned XP into `user_profiles`
and were simply ABSENT from the board.

**It reports nothing.** PostgREST answers 200 for an update that matched no
rows, so all eleven sites looked like they worked, logged nothing, and passed
lint, the build and every test — the same silent class as the missing columns
`dbColumns.test.mjs` exists for.

**What the student saw is why this reads as a sync bug rather than a missing
row.** The Ranked hero prints `my_atar` off `user_profiles`, so they have a
score; the board below is built from `leaderboards` and does not contain them;
and `MyProfile` reads XP off that same board row, so the profile tab printed
`totalXP={0}` — Level 1, tier 1, an empty ladder, on an account with 18,439 XP.
One screen, two tables, and only one of them had ever been written.

`syncBoardRow` is the one writer now, and `boardSync.test.mjs` scans for a write
that goes around it — exempting the two writers BY NAME and asserting both still
exist, because an exemption pointing at something that has moved covers nothing
and the scan passes anyway.

**UPDATE-THEN-INSERT, NOT UPSERT, AND THE REASON IS PRIVACY.** `is_anonymous` is
the student's own setting, written from Settings, and `user_name` is theirs too.
A blanket upsert sets every column it carries on conflict, so mirroring XP would
quietly clear the anonymity of anybody who had turned it on. The common path is
a plain UPDATE of the columns that caller owns; the INSERT runs once per account
ever and is the only thing that seeds identity, from
`is_anonymous_on_leaderboard` on the profile. Of everything in this fix, that is
the one part that could not be repaired afterwards — a student outed on a public
board cannot be un-outed.

**The seed is a FLOOR, and the order of the spread decides it.** The `Math.max`
against the profile's figures sits AFTER `...fields`, or a first mirror carrying
only a streak creates a row reporting zero XP for an account that has eighteen
thousand. Asserted, because it reads as a formatting preference and is not.

**`sweepBoardRows` is the backfill**, lazy and budgeted off whoever opens
Ranked, like the ATAR sweep beside it and the league's settlement — because
"the next time they earn XP" never comes for the dormant accounts, which are
exactly the ones missing. The viewer's OWN row is ensured BEFORE the board is
read, since a student who just earned XP and opened Ranked to see it must not be
told they are nowhere.

Three smaller things fell out of the same audit:

- **A THIRD LEVEL CURVE.** `awardGoalXP` computed `Math.floor(currentXP / 100) +
  1` and wrote it to `current_level` and the board's `level` — so finishing a
  goal overwrote the real level with a number off a different curve (level 181
  against a true 15 at 18,000 XP) until the next ordinary award put it back.
  `mirrors.test.mjs` exists because two copies of this curve drift; this was a
  third that never agreed with either. The scan now refuses the hand-rolled form.
- **The board read was an unordered `.limit(300)`**, which hands back whichever
  300 PostgREST feels like — the same arbitrary-prefix bug the ATAR window
  queries had. Moot under 300 students, wrong above it.
- **QuizPlayer is the ONLY writer of `total_study_time`** and stopped at the
  same `if (entries.length > 0)`, so the hours board stayed at zero for anyone
  without a row. It creates one now: `recordStudyAndGetStreak()` above it is
  fire-and-forget, so a student's very first quiz can still land before the row
  that call would have made exists.

### And the lazy sweeps were too slow to be the whole answer

`sweepBoardRows` and `sweepStaleATARs` are budgeted — 25 rows and 6 scores per
Ranked visit — which converges, and "converges" is a poor answer to ~130
students who have never had an ATAR computed at all. It needs twenty-odd page
loads, and a quiet week moves nothing. `catchUpEveryone` walks the whole roster
ONCE at boot instead: board rows, then XP, then every missing score.

**IT IS NOT A SCHEDULER**, which is the distinction this file keeps making. It
runs once per process, finds what is missing, fixes it and stops — so a second
boot costs two counting queries and exits, and a crash loop cannot turn it into
load. It fires behind a timer AFTER `listen` and is `unref`'d: Render marks a
deploy failed on a health check that does not answer, and this reads every
profile on the site. `ACEDIT_SKIP_CATCHUP=1` stops it without a deploy.

**THE XP PASS ONLY EVER RAISES, and that is not caution — it is correctness.**
The log is INCOMPLETE: `awardGoalXP` writes `total_xp` directly and records no
`xp_events` row at all, and the achievement reward does the same. So a profile
is routinely and legitimately AHEAD of its own log, and setting the column from
the log would DELETE real XP from real students, silently, across the whole
roster, in one pass. `max(stored, logged)` is the only safe shape, and it is
the same one `awardXP`'s own integrity restore already takes —
that restore only ever fired on a stored total of exactly ZERO, so a profile
that lost a single write stayed wrong forever.

**THE RECONSTRUCTION IS THE RUNNING SUM OF `xp_awarded`, NEVER
`max(total_xp_after)`.** The second looks tighter — it is the running total the
server itself recorded, so it survives the unlogged bumps — and it is wrong,
because XP legitimately goes DOWN: `deductXPWithAudit` takes escrow for a
progress bet and writes a negative row, so an earlier row's running total sits
above the real balance. Taking the max of it hands every student back what they
staked. The sum includes the negatives, which is why `deductXPWithAudit`'s own
comment says the audit log "stays the source of truth for integrity restores".

It PAGES, with an ORDER. An unbounded read of `xp_events` stops at PostgREST's
1000 rows, which would undercount exactly the heaviest users — the ones a
reconcile is for — and `fetchAllRows` walks with `.range()`, so without an
order the database may reorder between pages and rows are double-counted or
missed.

Both of the destructive shapes are asserted and both were verified by putting
the bug back, because neither throws and neither shows up in a render: the
first quietly lowers a number, the second quietly raises one.

**What could not be verified here:** the container's `.env.local` points at
`stub.supabase.co` and carries no service-role key, so none of this was run
against the real database. Every column it names is checked against
`supabase/schema.json` by `dbColumns.test.mjs` — confirmed non-vacuous by
breaking one and watching it name the line — but the first real pass happens on
deploy. The log line it prints says exactly what it did.

## A NEW BUILD IS ANNOUNCED, NOT WALKED INTO

`lazyPage.js` already records the failure: the 24 pages are code-split, a deploy
replaces `index.html` and DELETES the old chunks, and a student holding an open
tab is one navigation from a white screen. `lazyPage` is the safety net — retry,
then one guarded reload. `UpdatePrompt` is the other half: telling them first,
so the reload is something they chose.

**THE VERSION IS WHATEVER THE SERVER IS SERVING.** No constant to bump, nothing
stamped at build time: `/local-ai/version` is the sha1 of the built
`index.html`, the one file that names every chunk. Two properties fall out and
both were verified by rebuilding: a code change moves the id, and **a restart
with no deploy does not**, so a crash loop cannot nag anybody. Null in dev,
where there is no `dist/` and hot reload makes the whole idea pointless. It is
registered BEFORE the SPA fallback, which otherwise answers it with
`index.html`, and `no-store` on both ends — the one request whose job is to
notice a change must not be answered from a cache written before it.

**IT NEVER ARRIVES OVER REAL WORK, and that is the only reason a blocking
prompt is safe.** A reload is strictly larger than the refetch `liveRefresh.js`
was written to schedule: it destroys typed answers, a marking call in flight and
a running focus block. So the hold list is not a second opinion — `holdReasons`
was extracted from `decideRefresh` and BOTH import it, which is what makes
QuizPlayer, ExamMode, the pomodoro, blurting, the floating timer and every AI
stream hold the reload automatically, having only ever declared themselves once.
Written twice, the two would disagree within a release, and the half that
drifted would be the one that reloads a quiz away.

**DEFER, NEVER DROP**, the same rule that file keeps: an update noticed mid-quiz
waits in a ref and is shown the moment the registry clears — not at the next
poll, which is three minutes away. The poll is deliberately slow; being late
costs a few minutes on an old bundle, which `lazyPage` covers anyway, and being
fast costs a request per tab forever to answer a question that changes a few
times a week.

**THE SCRIM IS LITERAL.** `bg-foreground/60` inverts with the theme —
`--foreground` is near-white in the dark — so the overlay came out a pale wash
that BRIGHTENED the page it was meant to push back. Only a screenshot caught it.
A scrim is SHADOW, not ink: `bg-black/60`, in both themes, for the same reason
focus mode's ground is a literal `#0A121F`.

It draws the brand MARK rather than a body, so it claims nobody in `ACE_ORDER`
and cannot become a second Ace talking over the first. Draw it with
`scripts/_floorProbe.jsx?v=update`, which stubs the endpoint and waits out the
focus gap — judge it in both themes and at 390.

## TWO INTEGRAL SCREENS NOBODY COULD FIND

**"The check pile in flashcards and the leagues in Ranked are kinda hidden,
despite being an integral part of the website."** Both were worse than hidden,
and in the same way: a page that exists, renders perfectly, and has no entrance
worth the name. This codebase has shipped that failure three times and written
it down twice — `League`'s own header ("the league endpoint existed, worked, and
nothing ever called it"), `WeekStrip`'s ("a page with no entrance is the shape
this whole feature already had"), and `fnResult.js` on the strip then reading
the wrong field so the one entrance rendered nothing.

**`/Review` WAS IN NEITHER NAV.** Not the side rail, not the bottom sheet. Its
main entrance was an **11px muted underlined link in the corner of one dashboard
panel** — and that panel only draws the link when it has blips to plot, so on a
quiet week the page had one entrance left, buried inside Spaced Repetition.

**`/League` HAD ONE ENTRANCE, IN THE SECOND COLUMN.** `WeekStrip` sat in
Ranked's `xl:sticky` rail, and that rail is the second cell of
`xl:grid-cols-[1fr_320px]` — so **below xl, which is every phone, it stacks
UNDER the whole thirty-row board.** The way into a weekly competition sat below
everything on the page for most of the traffic. And the strip returns `null` on
any failure or missing membership, so a student with no league row got no
entrance at all and the page became unreachable rather than merely buried.

### The league is a TAB, because a tab reads the same at every width

Ranked is already the page about where you stand — the ATAR over 28 days, the
league over the week — so the third tab belongs there rather than as a sixth nav
item, which is the trade `WeekStrip`'s header argues and is still right. What
changed is that a tab puts the word "league" on screen **before anybody clicks**,
and cannot stack under anything.

**IT RENDERS THE REAL PAGE.** `League` takes an `embedded` prop rather than
Ranked building its own view: `/League` is still a route that links already point
at, and two renderings of one board is the mirror this codebase keeps deleting.
Embedded drops only the page shell — the back link (a link to Ranked, on Ranked),
the min-height and the width, which Ranked's grid owns.

**AND THE STRIP LEADS THE BOARD.** It is out of the rail and full width at the
top of the Leaderboard tab, so it is read on the way past rather than found. It
opens the TAB rather than the route, because the route is the thing beside it —
`onOpen` is a prop, so without a parent it stays a real link and the component
does not require Ranked to be useful.

### The queue is in the nav, and everything calls it the same thing

"Check the pile" is a phrase nobody uses, on a page whose own h1 reads **"Your
review queue"**. Four surfaces, three names, and the one a student had never
heard was the one doing the navigating. It is **Review queue** everywhere now —
a real nav item in both navs, the shelf button, and the dashboard link — and
`reachable.test.mjs` asserts the entrances match the page's own h1, so a rename
on either side fails the suite rather than quietly splitting the screen in two.

### THE ENTRANCE STATES THE STAKE

Neither was only hard to find; neither said why it mattered. A label is not a
reason to tap.

- **The queue's entrances carry a number.** A shelf with four cards ready and one
  with two hundred read identically before. Counted off the UNFILTERED decks —
  a button reporting "3" because somebody typed "chem" in the search box would be
  lying about the queue it opens.
- **The league's entrance says what a finish pays**, from `grantForLeague`, the
  function the server actually grants with, never a figure typed into a
  component. Only on a board big enough to HAVE a podium: "top 3 take" on a board
  of two is everybody, the refusal `podiumGap` and `leagueLead` already make.

### Three tabs did not fit, and only a screenshot said so

At 360 the bar is a full-width `grid-cols-3`, so each cell is about 105px.
`px-6` made "My profile" **wrap to two lines**, doubling the bar's height;
`whitespace-nowrap` turned that into "Leaderboard" **clipped inside its own
pill**. Both render, neither throws, and the measurement that found them is the
tab's own height against its height at 1280 — 60 against 40.

The fix is three things, each the smallest one that works: `px-3 sm:px-6`,
"My profile" → **"Profile"** (unambiguous on a page about you), and the icons
**hidden below `sm`**. That last one is this file's own rule applied rather than
bent: a trophy beside "Leaderboard" and a cap beside "Profile" restate the word
next to them, so they are decoration exactly where width is the binding
constraint — and they stay at `sm` and up, where a repeated set legitimately
keeps its glyphs.

**What the probe cannot draw, and why it is worth knowing.** `WeekStrip` fetches
its own standing through `base44`, which is a **Proxy over an axios SDK**:
assigning `.functions.invoke`, `Object.defineProperty` and a patched
`window.fetch` ALL fail to intercept it, and each failure silently lets the real
call 404 so the strip renders nothing — the exact shape this feature already had
in production. `SideRail` reads Layout's context and renders blank alone. So
`?v=reach` draws the tab bar and the shelf control, which are what changed shape;
the strip's payout block is `hidden sm:flex` and cannot move the phone layout at
all.

## The review queue claimed everything and showed flashcards

**"It claims to show everything measured and tracked."** Its own subtitle read
*"Everything the app is keeping track of, and what it is actually asking of
you."* It showed FLASHCARDS. Six other things the app genuinely tracks, already
computes and already has a real action for were on other screens or surfaced
nowhere — and one of them, the mistake bank, is EXCLUDED from that page by
`deckCards`, so the screen claiming to show everything was the one screen
hiding it.

`studyQueue.js` is the model and it carries all seven:

| kind | tier | where it already came from |
|---|---|---|
| assessment with no prep started | deadline | `subject_assessments` × the study log |
| answers nobody marked | dropped | `question_results` with a null mark |
| questions to sit again | dropped | `redoQueue` |
| mistakes ready to drill | dropped | `bankSummary(...).ready` |
| cards slipping | decaying | `retentionOutlook` |
| cards ready | routine | `tally(...).ready` |

**NOTHING IS STORED.** Every item is derived from rows the page already loads —
the rule `redoQueue` and `subjectHub` already follow — so there is no queue
table, no dismissed flag and no backfill. An item disappears because the fact
behind it stopped being true.

**THE ORDER IS FOUR TIERS AND IT CAN BE STATED IN ONE SENTENCE.** A table of
invented weights is the "numbers for the sake of numbers" this rebuild is
against: a student cannot check it and neither can we. So: **deadline** (a date
cannot be moved, so anything that can wait, waits), **dropped** (marks already
lost — the only items where the damage is done and the question is whether it
happens again), **decaying** (marks about to be lost), **routine** (the ordinary
pile, last because everything above it is more expensive to skip, not because it
matters least). A tier the list does not know sorts LAST, never first.

**THE DEADLINE TIER COUNTS DOWN AND EVERY OTHER TIER COUNTS UP.** One `if`, and
the obvious thing to get backwards — a SAC a fortnight out above one tomorrow
renders perfectly and is simply the wrong advice. The first draft of the test
had ONE assessment in its whole-queue fixture, so the flipped comparator passed;
it takes two to catch.

**AND NO BUILDER RETURNS A ZERO ROW.** A list that reaches a respectable length
by printing "0 cards due" teaches a student that the numbers here are
decoration, after which the real ones do not land either. An empty queue is a
real answer and it is the one the page prints.

Three traps the builders had to close, each already recorded elsewhere in this
file and each met again here:

- **`!r.marks` IS NOT "UNMARKED".** A question the marker gave 0 earned that
  zero. Only an ABSENT figure is outstanding — the `Number(null)` family, now in
  its eighth module.
- **NEVER SCORE A STUDENT ON A SIGNAL THEY CANNOT REACH.** An assessment with no
  subject name cannot be matched against the study log at all, so it is skipped
  rather than reported as unprepared. And "no prep started" is the subject going
  untouched for `PREP_STALE_DAYS`, never the absence of a session tagged to the
  assessment — there is no such tag, and inventing one would tell a student who
  revised all week that they had not begun.
- **READY, NOT TOTAL.** The mistake row counts what can be drilled now.
  "Review 6" that turns out to be one card due and five scheduled next week is
  the small lie that costs a screen its credibility.

**THE LEAD NAMES THE FIRST ITEM rather than summing the queue.** "You have 6
things outstanding" is a number; "Unit 4 AOS 1 SAC — and 6 other things waiting"
is a reason to do something.

### The spine is the TIER, not the kind

Six kinds against a five-hue palette means two share a colour whatever you do,
and the first version picked the pairing by accident: Mistakes and Sit again
both came out purple, two rows apart, for no reason a student could read.

Colouring by TIER makes the accident the point — four tiers, four hues, so the
RANKING is visible as bands down the left edge before a word is read, and three
purple rows together is a statement: those have all already cost you marks. The
kind is carried by the glyph and the word above the title.

### Analytics merged in, and most of it did not survive

Five tabs, about twenty charts, 1,271 lines. The test a panel had to pass is one
question: **can a student do something different because of it?** That is not a
style preference — a page of true numbers that change nothing is read once, and
then the numbers that DO matter are read with the same attention, which is none.

Gone: Daily Study Time (the dashboard compares a week to the student's own
usual, which is the only comparison that means anything), Technique Breakdown (a
share of five techniques with no claim about which share is right — breadth is
the one component with an opinion and it has a door on it), Rating Distribution
(a histogram of your own button presses), Mastery by Subject (a second, coarser
answer to what the subject hub answers properly), Flashcard Recommendations (the
queue is that, with the action on the row), and **AtarPanel — Ranked owns the
ATAR now, and the whole point of that split was that it lives in ONE place.**

Kept, in the order the questions get asked: **is it sticking** (the cognition
panels, which were behind a tab nobody opened and are the only thing here that
predicts a result), **where the marks are going** (weak topics), **where the
hours went** (`SubjectSplit`), and **the coach**.

`SubjectSplit` replaced four charts with one row per subject, because the
question a student actually has is comparative — "am I neglecting Legal?" — and
that needs the subjects beside each other with what the time BOUGHT next to it.
The scale is the BIGGEST subject rather than the total, or six subjects all draw
as slivers and the comparison the panel exists for is invisible. The average
comes from `quizzingSummary`, never a fifth hand-rolled mean. And it REPORTS
rather than grading: time split across six subjects is a choice made with
information this app does not have.

**ONE NAME, AND THE TEST READS IT OFF THE PAGE.** It is **Progress** in both
navs, on the shelf button, on the dashboard link and in Ace's own map.
`reachable.test.mjs` now parses the page's own eyebrow instead of restating the
string — a name written down in the test is a fifth copy, and the first rename
would make the suite red for being out of date rather than for a real split.
`/Analytics` redirects to `/Review?tab=insights` so every bookmark still lands
on the charts, and the live in-app links were repointed rather than left to
bounce through it. The one-item "Progress" nav group folded into Social, since
Ranked belongs with the other screens about other people and a group label
duplicating an item name one group up is a nav arguing with itself.

Draw the queue with `scripts/_floorProbe.jsx?v=queue`, which deals an account
carrying **all seven kinds at once** — the layout's worst case and the only way
to judge the tier bands against each other. Its first draft wrote `correct:`
where `question_results` carries `is_correct`, which renders identically in a
fixture and made `weakSpots` skip the row, so the resit kind was silently
missing from the first draw.

## Ranked is FOUR tabs now, and the XP table was lying

**"My rank feels cramped — the ATAR and ranks might need their own pages."** It
held three complete screens on one scroll: the dial with its five components,
the whole ATAR leaderboard, and the ten-tier ladder with achievements. On a
phone that is a page nobody reaches the bottom of.

**IT SPLITS FLAT, NOT NESTED.** The obvious fix is a second tab bar inside My
rank, and that is the control this page already refused once — two tab bars
drawn alike, one inside the other, is how a student loses track of which one
they are using. So: **Score** (everything about you — the dial, the components
with their doors, the ladder, the badges), **Board** (everyone else on the same
28 days), **League**, **All time**. Four one-word labels, measured at 360 where
the bar is `grid-cols-4` and each cell is about 90px: 56px tall at every width,
nothing wrapped, nothing clipped.

**AND THE RANK TILE BECAME THE DOOR.** The board moved a tab away, so the stat
that states your standing is what opens it — a bar with no way through is a
diagnosis, which is the rule the five components under it already keep.

### The board opens at ten, and the collapse may not hide you

**TEN PEOPLE, PODIUM INCLUDED.** It is the podium's three plus seven, so the
count means ten PEOPLE rather than "ten rows after the three at the top", which
is thirteen and a different promise from the one the button makes.

**YOUR OWN ROW SURVIVES IT.** A student outside the ten gets their row appended
under the seven with its REAL place number and its real gap, behind a "⋯ N
more" rule so 10th and 24th cannot sit flush and read as adjacent. The one row
somebody came to find is exactly the row a cut-off takes, and nothing on screen
would say so — the board would simply stop above them. Same rule the pinned bar
keeps, reached from the other direction. The toggle says **"Show all 14"**
rather than "Show all", because a number is what a student can decide about.

### `WeekStrip` is deleted

It existed because the league had one entrance and that entrance was in a
sticky rail which, below xl, stacked under thirty rows. A TAB cannot stack
under anything, so once League became one the strip was a second entrance to a
screen one tap away — sitting at the top of a tab about the ATAR, saying
nothing about the ATAR. The property it carried survives where it belongs:
`Podium` prints what each place pays, on the step, from `grantForLeague`.

### The AI coach went, and took three queries with it

"Ask the coach" read everything on Insights and said what it would change. It
failed the same test the charts did, one level up: every panel there names one
thing and points at the screen that moves it, so a paragraph of generated
advice on top of them is a SECOND answer to a question four panels have already
answered properly — and the one answer nobody can check, on a page whose whole
rebuild was about printing only things a student can act on and verify.
`UserSubject`, `ActiveRecallSession` and `BlurtingSession` were loaded for it
alone, so the tab now costs nothing beyond what the page already had.

### "Where XP comes from" was wrong in four places

And it was wrong in the most embarrassing way available: the component carried
a comment congratulating itself for having dropped an "AI Challenges" row
because the feature was never wired up — *"retire something, grep the copy"* —
directly above a **Score wagers** row and a **Competitions** row, both of which
the Compete rebuild replaced with markets that pay CREDITS and no XP at all.

| printed | actually pays |
|---|---|
| Flashcards "0.6–1.5 XP/card" | 2 for a card you got right, 1 for one you did not |
| Focus "1.6–96 XP/hr" | 4 XP a minute — 240 an hour |
| Quizzes "8–50 XP" | 2 XP a mark |
| Wagers "up to 3.5× bet" | ×3 exact, ×1.5 close — and unreachable |

**A RULE, NOT A RANGE.** Every row states the arithmetic where there is any:
"4 XP a minute", "2 XP a card", "2 XP a mark". A student can multiply that by
what they just did and check the number that landed, which is the entire point
of publishing it. A range is unfalsifiable, and an unfalsifiable number on a
page about your own progress is decoration.

**AND IT IS PINNED TO THE SERVER.** `xpRates.js` holds the figures;
`xpRates.test.mjs` PARSES the calculators out of `server.mjs` — which boots
Express on load and cannot be imported — and RUNS them against every published
one. The `mirrors.test.mjs` idiom: behaviour rather than source, so a reformat
passes and a changed constant fails naming the row. Verified by moving
`STUDY_SESSION_XP_PER_MIN` and the flashcard drip and watching each fail.

Two things the lift had to get right, both of which silently returned half a
function: the constants carry trailing comments, so an anchored `;$` match
reports them as deleted; and several calculators DESTRUCTURE their argument, so
a brace-depth walk from the `function` keyword closes the "body" at the end of
the parameter list. It counts from after the signature's closing paren.

**THE LEAGUE BONUS IS DELIBERATELY NOT A FIGURE.** It is small on purpose
because it feeds level, rank AND the ATAR, and printing it invites exactly the
grinding it is sized to avoid. The test asserts the row carries no digit.

`RETIRED_SOURCES` is written down rather than simply absent, and the test
refuses any row mentioning a wager, a bet, a competition, a challenge or a
duel — otherwise the obvious "restore the old table" fixes nothing and nobody
notices.

**One thing the build could not catch:** `scripts/_floorProbe.jsx` still
imported the deleted `WeekStrip`, and `npm run build` was green because the
probe is not an entry point. Only loading the dev server surfaced it.

## Ranked is THREE ERAS, and the ATAR was on all of them

**"Only one page having all the ATAR and ranks."** The page carried an
always-on hero — the dial, the five components, the rank tiles — ABOVE the tab
bar, so a student heading for the weekly league scrolled past a 230px gauge of
a trailing-28-day score to get there, and the profile tab opened under the same
gauge. One number owning the top of every tab, including the two it has nothing
to do with.

Everything here answers "where do I stand", and the only real difference
between the answers is the WINDOW:

| tab | window | what is on it |
|---|---|---|
| **My rank** | trailing 28 days | the ATAR dial, the five components with their doors, the ATAR board, and the ten-tier ladder + achievements |
| **League** | this week | the real `/League`, embedded |
| **All time** | lifetime | XP and study time |

**`era` IS A FIELD ON THE BOARD, not two hard-coded arrays.** `BOARDS` moved
out of `Ranked.jsx` into `ranked.js` and each descriptor declares `month` or
`alltime`; `boardsFor(era)` is what fills a tab. Two lists instead would be the
mirror this codebase keeps deleting, and the failure is silent — the ATAR
quietly appearing under a heading reading "everything you have ever earned".
Each one also states its `window`, printed under the board's own heading: a
leaderboard whose span is not stated is one a student cannot argue with, and
three different spans sharing one chip row is most of what made the old header
confusing.

`useBoardView` is the scoped, sorted field plus everything derived from it —
the rows, the titles, the standing, the movement — so the two board tabs cannot
arrive at a rank differently from the list they drew it on.

**SIX BORDERED CHIPS ON ONE LINE IS A TOOLBAR.** Three board chips beside three
scope chips, at 360px, is what the header was. The board question is answered by
the TABS now, so each tab needs one control and it is a real segmented switch —
inset on the secondary ground with the live segment lifted onto the surface,
deliberately QUIETER than the tab bar above it. Two controls drawn identically,
one inside the other, is how a student loses track of which one they are using.
`BoardSwitch` draws nothing when handed fewer than two boards, which is the
single-tab `Tabs` rule and is what lets the ATAR tab pass none at all.

### The board moves now, and nothing about that may be invented

**AN ORDER THAT LOOKS IDENTICAL EVERY TIME YOU OPEN IT READS AS A FIXTURE.**
One arrow per row is the cheapest thing that turns a ranking into a race, and
`boardMovement.js` is the whole model.

**ONE SNAPSHOT PER BOARD PER WEEK** (migration 0039, `board_snapshots`). Written
per student — `leaderboards.extra` — it would be 300 rows to write and read, and
PostgREST has no bulk update with per-row values except an upsert, which
`syncBoardRow` already records being unable to use here: an upsert sets every
column it carries on conflict, so it would quietly clear `is_anonymous` for
anybody who had turned it on. One row holding `{ email: rank }` is one read, one
insert, three rows a week for the whole site — and it is the stronger design as
well as the cheaper one, because every row's movement is measured against the
SAME instant.

Written LAZILY by whoever opens Ranked first in a given week, the posture the
league's settlement, the market sweep and `sweepStaleATARs` all take. The unique
index on `(week_start, board)` is what makes that safe: two students opening the
board in the same second cannot split one week's snapshot across two rows, and
the 23505 is the correct outcome rather than an error to log.

**A SNAPSHOT WRITTEN BY THIS REQUEST IS NOT RETURNED.** It describes right now,
so every movement against it is zero — and leaving it out means the board draws
NOTHING rather than telling the whole field it is holding position.

**A LOWER RANK NUMBER IS BETTER**, so the delta is `was - now`. One character
the other way renders perfectly and draws every climb as a fall, on the student
who had the best week.

**AND IT NEVER INVENTS A POSITION.** Four ways a previous rank can be absent and
not one of them may print a number of places: no snapshot (null for the whole
board), a student not in it (`new`, a badge — they did not climb from last
place, they were not there), a junk value (treated as absent, or a corrupt row
becomes last week's leader and shifts everybody), and a real zero, which is
`level` and draws a dash. **`Number(null) === 0`** is the live trap: coerced, 0
beats every real rank, so every new student reads as having FALLEN — a
plausible, wrong, red arrow on exactly the rows that should be celebrating.
That trap has now reached `criterionIndexFor`, `expiredKeys`, `markPercent`,
`standingOf`, `closingFacts`, `weakTopicsFrom` and this.

**THE SNAPSHOT IS RE-RANKED WITHIN THE ROWS ON SCREEN.** The stored map is the
whole field; the board may be a SCOPE of it. In a scope of five, being 2nd now
against a stored 7th is two numbers from two different boards subtracted, so
last week's placing is recomputed as the row's position among these rows sorted
by its stored rank. Subsetting cannot reorder anybody, so that is exactly their
scope placing at snapshot time, and on the global board it is the stored number
back again.

**AN ARRIVAL DOES PUSH EVERYBODY DOWN**, and the test was written expecting the
opposite. The tempting rule is that being overtaken by somebody who was not on
the board last week should not count as slipping. It is wrong and visibly so:
the place numeral beside the arrow SAYS 2, so a chip reading "holding" sits
directly next to the evidence that they are not. A board that contradicts its
own rank column has spent the credibility that column had.

**SHAPE CARRIES THE DIRECTION.** The brand green and the streak red sit at ΔE
7.0 under deuteranopia — the floor's step-dot lesson — so an up arrow against a
down arrow is what makes this readable, with the number as the third channel.
The lane is a FIXED WIDTH even with no snapshot, or every other column shifts
sideways the moment arrows appear.

### What makes the rows read as premium

**THE COLUMNS ARE FIXED WIDTHS, and that is most of it.** Every figure shares a
right edge, every place numeral a lane, every arrow a third. Before this the
score sat at the end of a flex row, so its left edge moved with the length of
the name beside it and a column of numbers came out ragged — the difference
between a table somebody designed and a list of divs. The place numeral went
from a 7px muted digit to display type with real weight, because on a
leaderboard the rank IS the content.

**THE PODIUM IS AN OBJECT**, capped at `max-w-2xl` and centred. Stretched to a
1100px board column each card was ~360px holding a 56px avatar and one number,
so the ceremony at the top of the board was the emptiest part of the page. The
medal rides ON the avatar ring and the place is a numeral on a plinth — the
first version had a "1st" pill, a medal glyph AND the number in one card, which
is this file's own icon rule broken three times in one place. The title is
`hidden sm:` there: at 360 a podium card is a third of the screen and
"Metronome" beside a movement chip is wider than that, so the pill was clipped
by the card's own `overflow-hidden` and bled off the side as a cut-off word.

**YOUR ROW IS NEVER LOST.** Scroll past yourself and a compact bar pins your
place, your figure and your reach to the bottom; tap it to go back. It appears
only when the real row is off screen — a permanent bar would be a second,
smaller copy of a row already in front of them — and it sits at
`bottom-[5.25rem] md:bottom-5` with `z-30`, ABOVE a bottom nav that is
`fixed bottom-0 z-40` and about 72px tall. Under it, it is a control nobody can
tap on a phone, and only a screenshot would say so.

`rankedBoards.test.mjs` holds all of it — the movement rules, the era split, the
ATAR panel being inside the first tab, the server's snapshot ids matching the
client's `BOARDS`, and the pinned bar's clearance against the nav's real
classes. Draw the board with `scripts/_floorProbe.jsx?v=board`, against
**fourteen rows with climbers, fallers, a holder and two arrivals** — a two-row
fixture hides the podium, the median gap scale, the movement column and the
pinned bar at once, which is the lesson the Quizzes shelf learned about checking
a layout against the shape of the data somebody actually has.

### `hookDeps.test.mjs` could not see a function parameter

Its TDZ check states the intent in its own words — "anything declared above,
imported, OR A PARAMETER is fine" — and `declarationLines` sees `const` and
`let` only. So `function useBoardView(data, meta, scope)`, sitting above the
component's own `const [data, setData] = useState(null)`, was reported as a
crash on code that is correct: inside that helper `data` is the parameter, bound
before the first line of the body runs.

`paramScopes` is a brace-depth walk — `dbColumns.test.mjs`'s idiom — and the
span has to be the OWNING BODY rather than the whole file, or a parameter named
`data` in one helper would exempt a genuine TDZ hazard in the component beside
it. That would be a hole rather than a fix, so it is asserted both ways, and
the real crash shape was put back to confirm it still bites. This is the
false-positive class `fnResult.test.mjs` and this file's own comment scan each
had to learn, and the cost of not learning it is worse than a red suite: the
obvious way to make it green is to rename a perfectly good parameter, or to
delete the check.

## Ranked: the board is the race, the profile is the climb

The page is two tabs and the split between them is the whole design. The BOARD
tab is everyone else — where you sit, who is next, what it costs. The PROFILE
tab is only you — how far up the ladder you have come and what you have
unlocked. Anything that needs a rival on screen belongs on the board side.

Getting that wrong is easy and was done once: the profile briefly carried a
player card and a three-row ladder of the students either side of you, which
the board was already drawing larger, two feet to the left — and it put the
competitive half of a page called Ranked behind a tab you have to go and
choose.

**`StandingRail` is the contest.** Where you are, the person above with the gap
to them, the person behind with what dropping it costs, and then WHAT CLOSES IT
— `bestLever` naming the component with the most ATAR sitting on it and what a
ten-point nudge is worth, checked against the gap so it only claims to overtake
somebody when the arithmetic says it would. That figure comes from `atarLift`,
the same differenced model Today's Play uses, so it is checkable. It is offered
ONLY on the ATAR board: `atarLift` models the ATAR composite and nothing else,
and "sit two quizzes to close it" under an XP gap would be a guess dressed as
arithmetic.

**Every row on the board shows its own gap, drawn to one scale.** That is what
makes a position look takeable — before it, the only gap anybody could see was
their own. The scale is the MEDIAN gap doubled, not the largest: one student
sitting 27 points clear set the scale for the whole board and every gap people
could actually close drew as two invisible pixels. Past twice the median the
bar fills and the row is simply "far"; the number is printed beside it.

Your row and the two either side carry a left rail, because those three rows
are the race you are in. **Side-specific colour utilities, and the list
separates with `border-t` rather than `divide-y`** — Tailwind's `divide-*`
writes `border-color` through a combinator that outranks a plain `border-primary`
on the child, so the first rail came out the same grey as the dividers.

**`MyProfile` is XP, the ladder, and achievements.** It was `GamifiedMyRank` —
an XP card, five stat tiles, twelve hand-written achievements, daily missions, a
streak explainer and a rate table — with `AchievementsGallery` rendering a
SECOND achievements grid from the server underneath. The server catalogue
stayed; it grants the XP. XP and streak come off the board row the page already
fetched, so the tab makes no query of its own.

**A rank is a badge, not a string.** `RankCrest` — a hexagon in the rank's own
colour with its tier numeral, and the ring around it is progress to the next
one. Ten tiers all drawn as the same amber trophy meant arriving at tier 9
changed a string and nothing else.

**And the ladder runs ALONG the page** (`RankLadder`). Ten tiers is the only
thing on this tab that is inherently long, and it was the one thing squeezed
into a three-row window with the rest behind a toggle — while a third of a wide
screen sat empty beside it. Horizontal, all ten visible, passed tiers ticked
and the rest padlocked.

The rail's fill runs to your crest PLUS how far through that tier you are, so
it moves whenever XP lands rather than once every few months when a tier flips.
The `+0.5` in `railEnd` is not decoration: crest *i* sits at `(i + 0.5)/n`
across the track, so without it the bar stops a half-cell short and visibly
fails to reach the crest the number above it says you are on. It SCROLLS on a
phone rather than shrinking — the alternatives are unreadable numerals or
dropping the names, which is what the ladder is for — and the current tier is
scrolled into view on mount.

Level folded into the rank hero at the same time. Rank and level are drawn
differently on purpose (a ring against a bar, because one moves every few
sessions and the other a few times a year) but they answer the same question,
and the level card on its own was a heading and a number at opposite ends of a
wide strip.

No state or curriculum in a rank name. Two of them were "VCE Demigod" and
"Legend of the HSC" — two different states' exam systems, in consecutive tiers,
in a ladder every student on the app climbs. They are Syllabus Slayer and Final
Boss.

`DailyMissions` came off the profile and is NOT deleted: it calls `awardXP`, so
it is the only surface where mission XP can be claimed, and removing a payout is
a product call. It is mounted nowhere — read the note at the top of the file
before rehoming it.

## Ranked named the weakest component and gave nobody a door

**A BAR WITH NO WAY THROUGH IS A DIAGNOSIS.** The panel drew the five ATAR
components with their evidence, named the weakest in a sentence, and left every
one of them to the student to work out which screen moves it. That is the same
failure as a percentage with no evidence under it, one step further along — on
the number the whole app is standardised around.

`COMPONENT_MOVE` (`ranked.js`) is the door, and it is a DEEP LINK where one
exists rather than a page: `/Study?tab=pomodoro` lands on the timer and not on
the technique grid, `/Goals?plan=week` opens the plan dialog. That is
`startFromSuggestion`'s rule — a suggestion that says it will build the thing
has to build it.

**TWO DELIBERATELY DO NOT DEEP-LINK**, and saying so is the honest answer rather
than a shortfall. *Breadth*'s action IS choosing a technique you have not used,
and Study's landing screen is that chooser — picking one FOR them would need the
technique families the component only stores a COUNT of, so naming one would be
a guess. *Consistency* counts DAYS: there is no screen that adds one, so it goes
to today's move rather than pretending otherwise.

**EACH LINK STATES WHAT TEN POINTS IS WORTH**, from `liftFor` — the same
differenced model Today's Play and `StandingRail` already use, so it is
checkable rather than a number the page invented. A gain that rounds to +0.00
prints no figure and a component with no headroom is offered no action at all:
a row whose number is not real teaches a student that none of the numbers here
are, which is the rule the dashboard rail keeps.

**FIVE QUIET LINKS AND ONE LOUD BUTTON.** Five filled buttons in a panel that
already carries a primary one below reads as a toolbar; the loud one stays where
it belongs, on the component that is actually costing them.

`COMPONENT_PAGE` used to live inside `StandingRail` as its own object — the
second copy this codebase keeps deleting, and Ranked needed the same mapping.
`rankedMove.test.mjs` holds all of it: every ATAR component has a move, every
page is a real route, the map is not restated, and **every query it emits is
read by the page that has to honour it** — a link that lands on the right page
while the thing it promised to open does not is the half-wired shape this app
has met over and over. Verified by breaking the reader and by pointing one move
at a page that does not exist.

## The first session DOES ONE REAL THING

**"A starter tutorial... effective, educational but also engaging so the user
doesn't get bored or tabs out."** A new account already met four surfaces — the
signup wizard, `AceTour`, the dashboard setup nudge and the Help
manual — so the ask was not for more onboarding. It was that the onboarding
there is PASSIVE.

**A TOUR IS A NARRATED SLIDESHOW.** Ace walks to a page, says what it is for,
you press Next. Six times. Nothing happens and nothing is yours at the end, so
you read the first two leads and press Next through the rest. That is the
SHAPE, not the copy, and no rewrite of the leads fixes it.

**The apparatus was the problem, not the idea.** A richer version existed and
was reverted (`be14756`): it gated each step on evidence and paid XP per step,
across a client library, a component, a SERVER PAYOUT SOURCE and six
`data-run-target` anchors scattered through the pages. Every one of those rots.
So the constraint on this one was to earn its engagement without rebuilding
any of it.

**So the student PRODUCES something.** Pick a subject, say what is going wrong
with it, and the app writes three real exam questions, marks the answers, and
says what that did. The quiz row, the attempt and any banked mistake are REAL
and they stay — which is the whole difference between a tutorial and a first
win. `src/lib/firstWin.js` is the model; `FirstWin.jsx` conducts.

**IT IS A CONDUCTOR, NOT A SECOND QUIZ PLAYER.** The sitting and the marking
happen in the real `QuizPlayer`, reached by a real route (`/Quizzes?play=<id>`,
added for this and useful on its own). That is the point rather than a
shortcut: the marking panel already itemises criteria and already carries the
save-to-your-mistake-bank button, so **the two least discoverable things in the
app get taught by being USED.** A bespoke three-question player would have been
a second copy of the surface `quizScore.js` has had to fix four times. The cost
is that the run must survive a navigation, so the beat is written to the
profile before leaving rather than held in memory.

**THE GENERATE NEEDS NO UPLOAD.** The main quiz generator requires a file —
reasonable on the Quizzes page, impossible on minute one. The questions come
from the subject's VCAA examiner prompt instead, which is the same move
blurting makes when it marks against the Study Design with no notes.

**Four concepts, each taught AT THE MOMENT IT BECOMES TRUE** rather than
delivered as a lesson:

- **Which technique** — at the "what is going wrong" beat. The options are the
  student's own words ("I read it, then it's gone"), never ours; the TECHNIQUE
  is the answer, and putting it in the question would teach nothing. The test
  reads Study.jsx's own `TECHNIQUES` list to check each one exists, because
  recommending a technique and then opening somewhere else is the app arguing
  with itself one screen later — studyIntent's rule.
- **Chips** — at the moment one is spent, with the price on screen BEFORE the
  button. That is megaUpload's rule, and it is why the first refusal a student
  meets later reads as a budget rather than as the app being broken.
- **The marking** — by being marked, in the real panel.
- **The ATAR** — at the close, and see below.

**THE CLOSE MAY NOT INVENT.** The tempting ending is "that's +0.4 ATAR". It
would be fiction: the AcedIt ATAR is a trailing-28-day composite that is
UNRANKED under three study days, so a brand-new account does not have one and
nothing they just did produced that figure. Printing it teaches a student on
their VERY FIRST SCREEN that the numbers here are decoration, after which the
real ones do not land either — the same refusal the dashboard rail makes.
`closingFacts` reports only what happened (their real score, the real XP,
whether a mark was dropped) and explains the ATAR as a thing that starts from
here. `firstWin.test.mjs` asserts the line quotes no figure, and scans the
module for a hard-coded one.

**A CLEAN SWEEP IS NEVER OFFERED A MISTAKE TO BANK.** `droppedFrom` counts off
`extra.question_results`, the per-criterion verdicts the marking already
produced. Without them the honest answer is that we cannot tell — except a
score under 100, which is arithmetic rather than inference.

**`Number(null) === 0` GOT IN AGAIN**, in `closingFacts`' own default argument,
and this time it would have printed **0%** at a student about work nobody had
marked, on their first screen. Caught by the test that was written for it. That
is now five modules — `criterionIndexFor`, `expiredKeys`, `markPercent`,
`standingOf` and this.

**NO SUBJECTS, NO FIRST WIN.** Inventing a subject to demo on would make the
quiz fake, and the whole premise is that what this produces is real. With an
empty list it stands down and the tour takes it.

**THE RUN LEADS, THE TOUR IS THE MAP BEHIND IT.** Both fire on a fresh account
and both are Ace in the same corner; two of him talking over each other on
somebody's first screen is worse than either alone. `tourShouldWait` holds the
tour until the run is done or skipped. Eligibility for both is derived from the
profile's own age, never a flag needing a backfill — an unknown age counts as
OLD, because getting it wrong generously ambushes all ~130 existing accounts
with a tutorial for an app they already use, and getting it wrong the other way
costs one student a first run.

**`onFinished` is not decoration.** FirstWin patches its OWN copy of the
profile, so Layout's stays stale for the rest of the session — and Layout is
what decides whether the tour may start. Without the callback, the close
button's "Show me around" would hand over to nothing until the next reload.

**Every failure stands down honestly.** Out of chips, a generate that does not
come back, or a response with no usable questions: it says so and offers the
tour. It never fabricates a question to keep the flow moving, and an empty
shell is not a quiz — sending somebody into the player to look at a blank page
is a worse first impression than admitting the build failed.

`scripts/_floorProbe.jsx?v=firstwin` draws all four talking beats at the
bubble's TRUE width, which is the only way to judge them: at full width the
copy looked fine and at 21rem the third beat was 420px of theory on a phone,
read before anything had happened. Both themes, and check the phone.

## The signup tour

`AceTour` — six stops and a sign-off, fired once for accounts that are hours
old. Ace walks in on Dashboard, Subjects, Study, Quizzes, Planner and Help,
says what each is for, and hands them back to the Dashboard. Copy and
eligibility live in `src/lib/aceTour.js`; the component navigates, speaks and
remembers the stop index so a refresh resumes rather than restarts.

It is a tour, not an onboarding run. Nothing is gated on the student having
done something, nothing pays XP, no step can be failed. The version that did
all of that was a client library, a component, a server payout source and six
anchor attributes scattered through the pages — reverted in `be14756`, and
worth reading that commit before proposing it again.

Two rules it exists to keep:

- **It can only ever fire for genuinely new accounts.** Eligibility is derived
  from `user_profiles.created_date`, not from a flag needing a backfill: older
  than `TOUR_WINDOW_HOURS` and nothing starts, nothing is written. An unknown
  age counts as old. Getting this wrong the generous way ambushes all ~130
  existing accounts at once; getting it wrong the other way costs one student a
  tour.
- **He is drawn with `AceWalker` + `AceBubble`**, the pair AceBuddy uses, so he
  arrives the way he arrives everywhere else. The first version pointed him at
  each page's `<h1>` through AceRoam and he clipped under the nav — headings
  are near the top, that is what headings are.

**ONE ACE ON SCREEN, AND `ACE_ORDER` IS WHICH ONE.** Six surfaces draw him and
they were only ever suppressed in pairs, by whoever remembered. On an ordinary
page you got the AceCompanion launcher AND AceBuddy's walker; earn some XP and
AceReacts made a third. During the first run two were suppressed and the
launcher was not, so the student sat their first quiz with one Ace talking and
a second standing under him.

The registry in `useAceYield.js` already existed and had two holes. It was
UNORDERED — "is anyone OTHER than me holding him" — so two surfaces that both
claim both stand down, or neither does, depending on which effect ran first: a
coin toss deciding which Ace a student sees. And `FirstWin` and `AceTour` walk
a full body onto the page and never claimed at all. `ACE_ORDER` ranks them, by
how much the moment belongs to the student — a celebration is never talked
over, the run leads the tour, and the launcher always loses because it is what
is there when nothing is happening. An unranked id loses rather than winning by
accident. NOBODY IS DELETED, only deferred: the tour keeps its stop, the run
keeps its beat.

**AND `showing` IS NOT `running`.** FirstWin told Layout it was not live the
moment it handed off to the quiz player — true of the BUBBLE and false of the
RUN — so on the single most important screen of the first session Layout
un-suppressed the study-intent modal and AceBuddy over the top of the three
questions it had just built. The two are separate now; the claim above stays on
`showing`, because while it is handed off it draws nobody and holding him there
would leave the corner empty on the one screen being worked on.

`AceIntro` draws the MARK rather than a body, so it never claims and the
launcher may stand beneath it — which its class list is arranged for. What it
must not do is share the lane: it sits at `sm:bottom-[5.5rem]`, the exact
coordinates of the walker's bubble, so it now defers to anything speaking
there.

`aceStage.test.mjs` pins both halves — the ordering is arithmetic over the
list, and a SCAN checks that every component drawing a body claims one, because
a surface that forgets renders perfectly and is simply a second Ace. Verified
by removing FirstWin's claim.

**Two illustrations are not a third Ace.** The dashboard draws him inside the
streak card's empty state, and there is another on a page card — those are
CONTENT: they do not talk, do not follow you between pages and do not compete
for the corner. The rule is about the floating one.

Layout stands AceIntro and AceBuddy down while it runs; they share the corner
and the mascot. It goes quiet on the payment flow, because the wizard sends
premium-intent signups straight to /Subscription.

**IT NO LONGER LEADS.** The first run (above) goes first, because it is the one
that produces something; `tourShouldWait` holds the tour until that is done or
skipped. The tour then answers the other question — where everything lives —
which is a real question and not one the first run tries to cover.

## Three panels asked one question, so they read as patched on

**"The preset topics feel like a blob patched on top of the page."** Both study
setup screens were THREE cards stacked — Ace's picks, "Session Setup", and an
upload panel — and every one of them was answering *what am I about to study*.
Picking a row in the first quietly changed two fields in the second, which a
student has no reason to be looking at. So the most useful thing on the screen
read as an advert for the form underneath it.

**ONE CARD.** The picks lead it, a rule hands over to the manual fields, and
the sources sit with the thing they are a source FOR. The same move the Quizzes
page made when it carried five next-moves, on the screen a session starts from.

- **A ROW IS A SPINE, NOT A BOX.** Each pick was a `rounded-2xl border-2` inside
  a bordered card — box in a box, four times down the screen, which is most of
  what made it read as pasted on. The kind's colour is a spine down a flush row
  now, the idiom Subjects and the Quizzes shelf already use to identify a thing.
  The pill stays: "costing you marks" is a CLAIM and a bare colour cannot make
  one.
- **THE HANDOVER IS ONLY DRAWN WHEN THERE IS SOMETHING TO HAND OVER FROM.**
  `suggestTopics` returns [] on a new account, so the rule reading "or set it up
  yourself" would be handing over from nothing. The parent computes the picks
  and passes them down for exactly this — the card has to know before it draws.
- **THE ROW STARTS THE SESSION ON BOTH PAGES.** Blurting's used to fill two
  fields and stop, so one affordance meant two different things on two sibling
  screens, and on one of them it left the student scrolling to find a button —
  the failure `startFromSuggestion` was written to end. It sets `showFocusPrompt`
  directly, because the subject is set in the same tick and `startSession`'s
  guard would read the state before it updates.
- **`SourceRow` is the other half.** "Turn your notes into questions" and "Your
  notes (optional)" were panels of their own, which made an upload look like the
  real way in — when the student's own cards and mind map are better material
  and need no upload at all. That is the mega-picker's own rule (a second picker
  would be "two answers to 'what am I working from'") one level up. The row
  states what it ALREADY has for the chosen topic before it offers an upload.
- Blurting's "How Blurting Works" list is four lines under the button rather
  than a third of the screen beside it. It is read once, by somebody who has not
  done this before, and it was taking that space from everybody who had.

### Two sentences under those rows were false, and only a screenshot caught it

Both render perfectly, pass lint and the build, and are simply wrong about the
student they describe. `recallSuggest.test.mjs` asserts them; verified by
putting each bug back.

- **A 0% MISS RATE IS NOT EVIDENCE OF COSTING MARKS.** `weakTopicsFrom` keeps a
  topic on `weakCards > 0` ALONE, so a deck whose every review landed still
  arrives with a real `missRate` of 0 — and `missRate != null` is TRUE of 0. The
  row printed **"0% of your reviews on this missed"** under a pill reading
  *Costing you marks*: the app telling a student their clean record is the
  problem. Another `Number`/falsy-zero, in a module the list did not yet have.
- **A SUBJECT TOTAL IS NOT A TOPIC'S NUMBER.** `s.slipping` counts the whole
  subject and was printed on every TOPIC row, two topics per subject — so both
  rows read **"138 cards already past reliable recall"**, identically, and that
  138 sat on the same line as "20 of your cards" for a topic that has twenty.
  Two numbers disagreeing on one row, about one topic. `retentionOutlook` now
  carries `topicCounts` — the same walk, kept per topic, free where the card is
  already in hand.

## The planner: a form you use monthly took the top of a section every visit

**Re-sequenced rather than restyled.** The page opened with a coach line, the
SAC hero, then an always-on five-field add-SAC form, then the week board — so
the first thing under "Upcoming SACs" was permanently a thing to fill in rather
than the assessments somebody came to look at, and planning the week, which is
why the page is called the Planner, was third.

- **The week board moves up**, directly under the hero.
- **The form is a dialog behind one button.** Tracking a SAC is a
  handful-of-times-a-term action; the same call the Quizzes page made about
  three buttons for one dialog. Stacked and labelled in the dialog, rather than
  a five-column grid that collapsed to five unlabelled rows on a phone. It
  closes ONLY on a success — closing regardless throws away what they typed on a
  failed write and leaves nothing on screen explaining why nothing appeared.
- **Upcoming and Marks are separate sections.** "What is coming" and "what
  already happened" were one block with the past tucked under the future, which
  is two questions sharing a heading.
- **THE ASK CARRIES THE ACTION.** The hero's empty state read "add it below",
  pointing at a form further down — and then the form moved, so the sentence was
  directing a student at a section that no longer holds one. It opens the dialog
  itself now. The list's own empty state is one line, because the hero above
  already makes that ask and two empty states saying the same thing on one
  screen is a paper-cut this app has had before.

Draw both with `scripts/_floorProbe.jsx?v=study` (the setup card against picks
of every kind), `?v=setup` (the REAL components, which is the only way to see
the no-picks path a fixture cannot reach) and `?v=planner`.

## The Study page went back to how it was

**"I still feel like you killed the aesthetics of it — revert it to the original
version of Study before we began fiddling with it."** Two releases reworked
Study: one made the heading a single next step, the six tiles a tab strip and
the science rail a fold under the tool; the next set that step in a card with a
figure and a ring, gave the switcher a sliding pill, pinned a start bar under
every setup and banded the deck shelf. Both were reverted in full, on purpose:
every Study screen is the version from before them — the coach strip, the
"Suggested today" panel, the six technique tiles, each technique's own header,
the science rail beside the tool (open by default), Revision Mode's hero, and
Mind Maps' "One map per subject" card. `TechniqueTabs`, `NextStepCard`,
`SetupShell` and `studyPage.js` went with them, and `SetupControls`/`slider`
lost the `streak` tone and the label-length wrap rule that only the polish used.

**THE LESSON IS ABOUT THE ASK, NOT THE CODE.** Every change in those two
releases was argued from a measured fault — the technique named three times,
the tool ~730px down, a start button below the fold — and the page still read
as worse to the person it is for. A student-facing screen's LOOK is the
product's call, and a measurement that the old page was inefficient is not a
mandate to replace what it looked like. Before reworking a page that already
has a look somebody likes, change the fault and leave the look.

**THREE FIXES SURVIVED, because none of them changes a pixel**, and
`study.test.mjs` holds all three (each verified by putting the bug back):

- **`todaysIntent` reads today as a LOCAL day** (`studyIntent.js`). It used
  `toISOString`, which is UTC, so in Melbourne before 10 or 11am an intent set
  at breakfast read as yesterday's and the page ignored it.
- **Days to a SAC are CALENDAR days** (`differenceInCalendarDays` in
  Study.jsx). `differenceInDays` counts 24-hour spans, so at 3pm a SAC due
  tomorrow floored to 0 and the panel said "Exam today".
- **The deck shelf's pill says READY**, the word on the deck face beside it,
  rather than "6 due" next to "6 READY" — due.js's rule.

And one word: the no-subjects screen said "Five evidence-based techniques" on a
page with six.

## The science card: three beats, footnoted, and live

**"I love the brain and the aesthetics of it, but the whole thing needs to be
far more aesthetic, less wordy, more high utility — not a slab of text but an
intuitive, entwined neuroscience part of the study."** The rail beside each
technique was five stacked boxes: a pale brain, a paragraph, a five-row region
list, a chart with a paragraph under it, two more boxes of prose, and a source
list nothing pointed at. All of it true, and the brain was the only part
anybody looked at.

`NeuroPanel` is ONE card in three beats, each one line: **the brain** (on the
landing page's dark glow plate, in both themes, because additive light only
reads on dark), **the evidence** (the headline, then the chart), and **the
catch**. The long versions are not deleted. Each one sits behind a tap: a
region chip, a footnote, or "Worth knowing". This card exists to earn trust,
and the long version is where the trust is. `neuroPanel.js` is the model, and
the copy lives in `neuro.js` beside what it summarises (`brief`, `catch`, a
`gist` per region).

**EVERY LINE POINTS AT A PAPER.** `cites` maps each beat to numbers in that
technique's own `sources`, and tapping a number opens the paper and what it
found under the line it backs. `citesFor` drops a number that resolves to
nothing, and the test requires every source to be cited by something, so a
reference list can no longer hold a paper the card never uses.

**WOVEN INTO THE SESSION.** The card reacts to the work while it happens. It
never measures anything: it shows, at the moment of doing it, which systems
the evidence says that work uses.

- **Pomodoro.** `timerStateChanged` now carries the block's `total`; without
  it there was nothing honest to place. A running block sits on the attention
  curve as "You · 12 min". Minutes are FLOORED, and a block past the chart's
  fifty minutes sits at its end as "50+". A break lights the daydreaming
  network and draws no marker.
- **Everything else** fires `signalBrain(technique)` (window event
  `acedit:brain`) at the moment of work:
  - rating a flashcard;
  - moving past an Active Recall answer you actually WROTE (a blank one pulses
    nothing);
  - finishing a word while blurting;
  - picking or self-marking a mock exam answer;
  - any edit to a mind map.

  The named regions flare and a ring ripples out. The line reads e.g.
  "Recall · Hippocampus + vlPFC", built only from regions that technique's own
  card already names. Pulses are throttled (`PULSE_GAP_MS`), so a burst of
  edits is one pulse.
- **The line's order:** a fresh pulse, then a region the student picked (they
  asked, so the timer does not talk over it), then the timer, then the brief.
  Each line carries the beat whose paper backs it. The minute line cites the
  ATTENTION study, not the network paper.

**THE BRAIN IS DRIVEN THROUGH REFS.** `focus`, `pulse` and `labelId` are read
by the draw loop through refs, so a tap, or a timer ticking every second,
never tears the canvas loop down. The region's name tag follows it as the
brain turns by writing its transform each frame; through React state that
would be sixty renders a second. Under reduced motion a pulse is not drawn,
and the chart is simply placed.

**THE CHART'S ANIMATION IS THE FINDING.** Bars grow GROUP BY GROUP, so on a
crossover chart the day-one result lands before the week-later one, and the
reversal happens in front of the student. A line draws itself by revealing a
clip, never by tweening `pathLength`. The provenance badge is still required
on every chart.

**Mind Maps lost its "Moderate utility" badge.** The badge reads as Dunlosky's
verdict, and concept mapping is not one of Dunlosky's ten techniques; the card
did not even list his review as a source. A utility badge now needs a Dunlosky
source behind it, and the test holds that.

`neuroPanel.test.mjs`: 14 checks, and all 38 injections bite against a green
baseline. Two were silent on the first pass, and both were the guard's fault:
- every real pulse config is already well formed, so the region filter needed
  a fixture table to be tested at all;
- the exam signals from two places, and a scan that finds one good call passes
  with the other naming nobody.

The first run also caught a real bug: `timeLeft: null` placed a block at its
end, because `Number(null)` is 0 — the same trap, in one more module.

`hookDeps.test.mjs` reported a false positive on the way: a local
`const pulse` inside the draw loop shares its name with the new prop. It was
renamed rather than argued with, because shadowing a prop is confusing anyway.

## Study intent

The Dashboard modal asks what today is for (homework / cramming / free study)
and how long. The answer lives on `user_profiles.extra.daily_intent`, with a
capped `intent_log` for history. `src/lib/studyIntent.js` is the shared read and
owns the mode→technique→tool mapping.

It threads: Today's move leads with it, Study opens on the matching technique,
AI Tools on the matching persona, the greeting closes the loop once minutes are
logged, and kept intents feed the ATAR's planning component. The mapping matches
the advice the modal itself gives — change one, change both, or the app argues
with itself one screen later.

### Functions ported (in `server.mjs`)
- **XP/Streak (4)**: `updateStreak`, `awardXP`, `awardXPIncremental`, `awardGoalXP`. JWT auth helper + `supabaseAdmin` (service_role) live at `server.mjs:28-60`.
- **Goal AI (2)**: `updateGoalProgress`, `generateGoalWithAI`. Helpers `callLocalFn` / `callInvokeAI` near top of `server.mjs` let one ported function call another.
- **Competitions + Wagers (5)**: `createGoalCompetition`, `joinGoalCompetition`, `updateCompetitionProgress`, `settleHoursCompetition`, `resolveScoreWager`. Migration `0008_competitions_wagers_schema.sql` realigned `goal_competitions` (drop+recreate) and `score_wagers` (rename `wager_xp` → `wagered_xp`, add accuracy/xp_outcome/actual_score/assessment_id, status enum changed to active/resolved/cancelled).

### Functions deprecated (won't migrate)
- **Challenges (3)**: `saveChallengeProgress`, `completeGoalChallenge`, `generateGoalChallenge` — never wired into live UI. `ChallengeEngine.jsx` deleted. Migration 0007 columns are orphan but harmless.
- **Past papers (2)**: `fetchVCAAPaper`, `renderPdfPages` — VCAAExamSimulator/PastPapersSection/PastPaperPlayer/AITestMarkerSection were all dead code, deleted 2026-05-05.

### Functions ported (continued)
- **Support (1)**: `sendSupportTicket` — ticket saves to DB AND sends two Resend emails (admin notification to `ADMIN_EMAIL`, confirmation to user). Sender domain `acedit.au` is DNS-verified in Resend. Wired 2026-05-19.

### Functions remaining
- **Admin (3)**: `resetAllCredits`, `migrateStudyHoursToXP`, `banAbusiveAccounts` — admin-only, can defer post-cutover. Genuinely unported: no handler exists in `server.mjs` for any of them.

Stripe is **not** remaining. All four (`stripeCheckout`, `stripePortal`,
`verifySubscription`, `stripe-webhook`) are live in `server.mjs` and wired in
`supabaseClient.js` — this section listed them as outstanding for months while
the phase table above said they were ported, and every session that read it was
sent to write code that already existed.

Still worth confirming rather than assuming: the webhook path needs a public
URL, so it may never have run against a real Stripe event. If subscriptions are
not activating after payment, start there, not at the port.

Recommended next: nothing in the migration is blocking. Product work is the
better use of a session — see below.

## Run / develop

```bash
npm run dev    # vite :5173 + server.mjs :3001 concurrently
```

`.env.local` (gitignored) holds `ANTHROPIC_API_KEY`, `VITE_BASE44_APP_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_USE_SUPABASE`.

## Reads are cached, and pages are split

Two things every session should know before adding a query or a page.

**Every entity read goes through one cache** (`src/api/readCache.js`, wired in
`supabaseClient.js`). Its real job is DEDUPE, not memory: six components mount
on first paint and five of them ask for the same `user_profiles` row, so they
share one promise. The 8s TTL only absorbs remount storms. react-query is
installed and configured and still nothing uses it — caching at the shim was
one file against migrating 159 call sites, and that trade has not changed.

Invalidation is eager and coarse on purpose: any write drops every cached read
of that table, any non-read server function drops everything (`awardXP` alone
touches xp_events, user_profiles and leaderboards), and any auth event drops
the lot plus the memoised email and `auth.me()`. If you add a ported function
that only reads, put it in `READ_ONLY_FUNCTIONS`; if you are not sure what it
writes, leave it out. Getting that wrong shows a student a stale XP total the
moment after they earned it.

**Reads page.** PostgREST caps a response at 1000 rows and says nothing about
it, so every unbounded `.filter({...})` was silently truncating for anyone past
that many flashcards or xp_events. `fetchPaged` walks 1000 at a time with `id`
as a tiebreak so a row cannot land on two pages, up to a 20000 ceiling that
WARNS when it bites rather than handing back a prefix — the same failure the
ATAR window queries hit.

**Pages are lazy** (`pages.config.js`, `Suspense` in `App.jsx`). Statically
imported, the 24 pages plus recharts, KaTeX and html2canvas built one 4MB
bundle that every student parsed before the dashboard painted; it is 1.4MB now
and the dashboard adds 61KB. Landing, Login and Layout stay in the first chunk
because they are what an unauthenticated visitor and every route respectively
need immediately. The Suspense boundary sits INSIDE the layout so a navigation
reads as the page filling in, not the app blinking out. `routes.test.mjs`
accepts either binding form — a route registered against an undeclared name is
the 404 it exists to catch, and that looks the same either way.

Write loops are gone from the paths that had them (Goals, Strategise,
StrategyCheckIn, MindMaps, BlurtingMethod, Review): same-payload rows go
through `bulkCreate`/`bulkUpdate`, and independent ones through `Promise.all`.
A rebuilt fortnight was thirty sequential round trips with the button spinning
through all of them.

## Known issues / paper-cuts

- Console 400s on `/study_plans` and `/flashcards` — missing-column patches. Non-blocking.
- **MIND MAPS PAID NOTHING FOR MONTHS AND A COMMENT SAID SO.** `MindMaps` was
  the one technique never handed `onSessionComplete`, so it wrote no
  `study_techniques` row — which is not "no XP": `studyEvents` reads that table,
  so an hour on the canvas was missing from the dashboard's week panel, the
  ATAR's effort and consistency, the league's hours, AND the breadth component,
  whose own comment in `server.mjs` recorded the fact and was never acted on.
  Writing a defect down is not fixing it. What it is worth is a separate
  question and has its own section below — the first wiring paid by the WALL
  CLOCK, which on a canvas is not a measurement of anything. **The breadth
  target stayed at 5**: raising it because a family became reachable would
  retroactively lower every student's score. `xpRates.test.mjs` pins Study.jsx's
  `sourceMap` against the server's own `awardXP` switch, because an unknown
  source is a 400 the catch swallows — the student earns nothing and nothing
  anywhere says so.
- Supabase is on the FREE plan and the app now self-limits to stay inside it
  (see the storage section). If you raise any upload cap, re-read the
  arithmetic there first — the failure mode is the whole project 402ing, not a
  failed upload.
- Lint is at 3 warnings, down from 190. What's left is unread state; the
  genuinely dead things have been removed. Worth reading a warning before deleting
  it — twice now an "unused" symbol turned out to mark a half-wired feature, not
  dead code (the shared-quiz handlers, Layout's unreachable UpgradeModal).
- No test runner is configured — there is no vitest or jest. What exists is a
  set of plain-node assertion files (`src/lib/*.test.mjs`, run through
  `_aliasLoader.mjs`) wired into `npm test`. Adding a real runner is still a
  decision, not a freebie.
- **A feature gated behind an optional-looking step is a feature nobody has.**
  Blurting's AI marking rendered only when source notes had been uploaded — an
  upload sitting in a side panel on the setup screen, next to a "How Blurting
  Works" list that promised "AI checks what you missed" unconditionally. The
  marking worked; almost nobody ever saw it, which is the likeliest reason
  blurting reads as zero in the usage audit. It marks either way now, against
  the Study Design when there are no notes, and says which of the two it did.
  Worth checking the same shape elsewhere before blaming a technique for being
  unpopular.
- **An icon that restates the word next to it is decoration.** A clock in a
  tile beside the heading "Pomodoro", a sparkle before "Good for:", a brain
  before "Your brain on X" — and behind all of it a 128px ghosted clock at 10%
  opacity. Three clocks in one panel. That stacking is most of what reads as
  vibe-coded, and it is the same instinct as the emoji sweep: decoration added
  because the space looked empty.
  The rule is whether the glyph carries something the text does not. **Keep**
  logo lockups, status (check, warning, spinner), empty-state anchors, icons
  that differentiate items in a repeated set, and the wand/sparkle ON an AI
  generate button — there it is the affordance. **Cut** ghosted watermarks,
  icon tiles in front of a heading that names the same thing, and generic
  Sparkles/Star/Crown/Zap on a standalone label.
  Sets are kept whole: pulling one icon out of five sibling category headings
  looks like a bug rather than a decision.
- Copy drifts away from the product. Retired features kept being advertised
  (weekly leagues on the paid tier, a Study Roadmap page that redirects, past
  papers in Revision Mode) and the AI tool count was hand-written as three
  different numbers across five screens. Tool count now derives from
  `TOOL_COUNT` in `chatTools.js`. When you retire something, grep the copy.
- Long subagent runs in this codebase have repeatedly hit 600s stream-idle timeouts. Avoid long-running subagents — do work in the main conversation or split into smaller agent tasks.
- `package.json` `name` is still `base44-app` and `@base44/sdk` + `@base44/vite-plugin` are still listed (kept for dual-run; remove after cutover).

**A button names the JOB, not the technology.** "AI Generate" told a student
which technology was involved and nothing about what would happen — on the
Study page it could plausibly have made cards, marked something, or written an
answer. They say the work now: *Make cards from notes*, *Make a quiz from
notes*, *Make questions from my notes*, *Mark my answers*, *Mark what I
missed*. The wand stays; on a generate button the icon IS the affordance.

And a disabled button says WHY. Active Recall's needed both a subject and a
file and sat greyed out saying neither.

One dialog, one button per surface. Making a quiz had three buttons on the
Quizzes page; the one in the side panel only existed because that panel used to
be about quizzing, and three buttons for one dialog is how a student stops
believing they do different things.

## The opening is a deal, and it lands in the logo

**"Rework the opening animation, more aesthetic, better UI and UX."** It was
`CardStorm`: six hundred grey rectangles swarming into a brain over five
seconds, absorbed into a green fog, then a fade to cream. The student chose
the deal, about 2.5 seconds, on navy opening onto the cream page, and kept
"The new age of studying". `src/components/marketing/OpeningDeal.jsx` draws
it; `src/lib/openingDeal.js` is the arithmetic and `openingDeal.test.mjs`
holds it (19 checks, 30 injections, every one biting).

Three faults in the old one, and none of them was code:

- **THE BRAIN READ AS AN EGG.** A point cloud held in profile is a brain to
  whoever built it. To a visitor it was an oval of confetti.
- **IT WAS NOT THE APP'S VOCABULARY.** The brain had already left the
  dashboard. The app is cards, the ace of spades and Ace, and the logo IS the
  ace.
- **IT ENDED ON A FLASH**: navy, green fog, then cream. Going from dark to
  light was the last thing it did and the one thing it did not design.

**The sequence.** Ace (in light ink, as he is drawn in dark mode) riffles a
deck, fans it, and the middle card turns over to the ace of spades. The card
then flies into the logo in the header while the navy opens around it like an
iris, and the hero hand deals straight on. A riffle is a CUT: the first draft
interleaved the even cards with the odd ones, which puts every card back
where it was. The test asserts the deck actually changes order.

**THE PIP THAT TURNS OVER IS THE LOGO.** `flightTo` solves for the wrapper
transform that puts the ace's centre on the logo glyph's centre, with the pip
(PipFace's `w-[34%]` box, inside the card's 1px border) exactly the glyph's
width. The real glyph is hidden for the flight and shown after landing
(`LOGO_SWAP_MS`), so the swap is invisible. A frame crop confirms it. The ace
carries its own pip drawn over the printed one, so fading the card stock
leaves the mark rather than a smear. **The stock fades LATE** (from 40% of the
flight on): faded from the first frame, it went grey over the navy and then
ghostly over the page opening behind it. `data-brand-spade` on `BrandSpade` is
the target, and only one on screen counts, so the footer logo never is. With
no target, the ace goes out where it is.

**IT NEVER OPENS ONTO A LOADER.** After the turn it holds on the ace, with the
glow breathing, until the app's own loaders are gone. Every full loader in
App.jsx carries `data-app-waiting`, and the test requires it.
`HOLD_MAX_MS` is the ceiling, and it sits under the hero hand's
`OPENING_MAX_MS` so the hand cannot deal behind the curtain. **The hold
polled once and stopped**: its first check ran in the same tick as
`setPhase("hold")`, while the state still read "turn". `holdStep` treats
"turn" as holding, and the test runs it.

**THE BOOT LAYER AND THE OPENING SHARE ONE CLASS.** `.acedit-open-line` and
`.acedit-open-deck` live in index.html's `<style>`, because the boot paints
before index.css arrives and the head outlives `#boot`. Before this they were
written separately: the boot centred the line and the canvas put it at the
bottom, so the handover jumped. The line's fade is phased off the boot's own
animation clock (`getAnimations`), not off navigation start, which is earlier
by the server's response time.

**Everything is literal ink**: the navy, the house back (a white border round
a deep green field, deliberately not the Felt skin on sale, because the
default back washes out to a pale smear on navy), and white card stock under
`theme-locked-light`. A dark-OS visitor sees the same opening. It claims the
Ace stage as `"opening"`, second only to the XP celebration. The rules it
keeps: the marketing entry only, once a session, never under reduced motion
(`opensOn`, the boot script's own three tests), skippable on any input, and
the page underneath hidden from paint but never from layout. The event is
`OPENING_DONE` now; `STORM_DONE` is gone with the storm.

Judge it on the clock, not on one frame: record it with Playwright's
`recordVideo` and pull frames with ffmpeg. A screenshot stalls the page long
enough to land on the wrong beat. Check 1280 and 390, a dark OS, a skip, and
a loader held up (append a `data-app-waiting` element to `#root`; delaying the
sign-in request does not gate a signed-out visitor).

## The logo, and the signup email

**One mark, one component** (`BrandMark`). It was a green rounded square with a
lucide `GraduationCap` in it, hand-rolled at EIGHT call sites — side rail,
landing header and footer, login, forgot-password, reset-password, the legal
shell and the suspended screen — which had already drifted to three corner
radii, two icon colours and one hard-coded `#534AB7` that appears nowhere else
in the app.

In the app it is the brand green (`fill-primary`), lit with a two-stop
`drop-shadow` glow, and drawn larger than the
other call sites (`rail`, a 28px pip in its 40px box): the bare spade at 20px
was visibly smaller than the 40px green tile it replaced, because the tile's
colour was doing work the glyph now has to do alone. It cannot grow past the
box — the collapsed rail is 64px wide with 12px of padding either side. The
glow is a drop-shadow on the GLYPH, never a box-shadow on its span: the span is
a rectangle, and a halo around a rectangle behind a spade is a green square.

It is the ace of spades now. The whole visual language is playing cards and the
mascot is a spade already; a mortarboard belongs to every education app. Drawn
with `fill-foreground`, so one asset is near-black on light and near-white on
dark with no second file and no runtime swap — the same trick `SpadeFace` uses
for the knocked-out eyes. The Landing page passes a FIXED ink instead, because
it paints its own cream palette and does not follow the theme.

**The favicon is ours and local.** It pointed at `https://base44.com/logo_v2.svg`
— a third party's logo, fetched from their domain, on every page load. It is
now `public/favicon.svg`: the same spade path, black on a white card, IDENTICAL
in both themes on purpose. A favicon has no theme to follow; it sits on a tab
strip whose colour neither the app nor the student chose, and a bare black pip
disappears on a dark one. `index.html` also linked a `manifest.json` that has
never existed in this repo; that line is gone.

**Swapping that tag fixed the tab and did NOT fix Google**, which went on
printing Base44's orange mark beside acedit.au — a crawler does not look the
way a browser does. It wants a real `/favicon.ico` at the root (the path that
is checked without parsing the page), square and a multiple of 48px, which is
the size a search result renders. And `apple-touch-icon` cannot be an SVG at
all: iOS ignores it, so "add to home screen" fell back to a screenshot. So
SAFARI wants two more on top of that. PNG favicons at 16 and 32, because its
tab strip, bookmarks bar and Start Page do not all read the same asset and a
PNG at the size being drawn is the one every version of it has taken; and
`rel="mask-icon"` for a pinned tab, which is a MASK — Safari throws away its
colours and fills whatever is opaque with the `color` on the link, so
`mask-icon.svg` holds the bare spade and no white card. Ship the card there and
a pinned tab comes back as a solid square with a spade-shaped hole in it.

So `favicon.ico` (16/32/48), `icon-16/32.png`, `mask-icon.svg`,
`apple-touch-icon.png` (180) and `icon-192/512.png` all ship, ALL GENERATED
FROM `favicon.svg` — regenerate them together or the tab, the pinned tab, the
home screen and the search result become four different marks. Neither Safari
nor Google updates on deploy: Safari caches favicons in its own icon database,
Google re-crawls on its own schedule. Nothing in the page can force either.

**The signup email is sent by US, through Resend** (`sendSignupEmail` in
`server.mjs`). `supabase.auth.signUp()` asks Supabase to send it over the
built-in SMTP relay — three emails an hour for the whole project, not meant for
production, and it drops mail. The onboarding page already had a branch for the
resulting error whose comment read "Once we wire Resend SMTP this should never
fire in practice", so this was diagnosed long ago and never done; students were
being shown "have Miles set up Resend SMTP".

`admin.generateLink({ type: "signup" })` creates the account and returns the
confirmation link WITHOUT sending anything, and Resend delivers it from the
DNS-verified `acedit.au` sender that already carries support mail.

Three rules it keeps:

- **It creates nothing it cannot deliver.** With no `RESEND_API_KEY` it returns
  `fallback: true` before touching Supabase and the client uses the old path.
  An account whose verification email was never sent is one nobody can get into
  and nobody can re-register.
- **An internal failure is never shown to a student.** A bad service key
  surfaced on the signup form as the literal string "fetch failed". Unknown
  errors log the real message and answer `fallback: true` — the anon key may
  well work when the service key does not.
- **It is rate limited, because it has to be unauthenticated.** Five per email
  and twenty per IP an hour, in memory. Enough for someone holding down the
  button or mail-bombing one address, and honest about being per-process.

`generateLink` regenerates the link for an account that exists but is
unconfirmed, which is what makes "Send it again" on the check-your-inbox screen
the identical call rather than a second code path. There was no way to ask for
another email before this.

## Uploads: where files live, and why they kept failing

**"Uploading and generating is broken all over the site, especially flashcards,
and even smaller files get rejected."** Four separate causes, none of them the
one it looked like.

**THE FILE STORE WAS NINE TIMES LARGER THAN THE SERVER.** Uploads lived in a
plain `Map` in `server.mjs`, capped at 150 files × 30 MB — up to **4.5 GB** on a
Render `starter` instance with **512 MB of RAM**. One 30 MB PDF costs ~70 MB
transient on its own (the buffer, plus the base64 string built from it), so a
couple of ordinary uploads OOM'd the box; Render restarted it, and every stored
file went with it. `render.yaml` also sets `autoDeploy: true`, so **every push
to main wiped it too**. Upload and generate are two separate HTTP calls, and
anything in between — a deploy, a restart, or 150 other students' uploads — left
the model holding an `[ATTACHMENT PROBLEM]` block and telling the student it
could not see their file. That is the whole of "sometimes it just doesn't
generate", and it was worst exactly when the app was being worked on.

Files go to **Supabase Storage** now (`ai-uploads`, bucket created on first use
so there is no setup step), with memory kept only as a **write-through read
cache bounded in BYTES** — 48 MB, a number that means something on a 512 MB box,
where "150 files" did not. With no service-role key it degrades to memory-only
and logs that ONCE, so a misconfigured deploy is visible without spamming.

**THE SIZE LIMIT WAS A NUMBER FROM NOWHERE.** multer allowed 30 MB. The real
ceilings, which everything now derives from rather than restates:

- an image may be **10 MB of BASE64**, and base64 inflates by 4/3 — so the
  number a file picker must enforce is **≈7.5 MB of actual file**;
- the whole request may be **32 MB**, which is what bounds a PDF (16 MB raw
  leaves real headroom once encoded);
- images must be JPEG/PNG/GIF/WebP; both models the app uses have 1M context, so
  the PDF page ceiling is 600, not 100 — a long PDF is a cost and quality
  problem, not an API one, which is why the page count is a WARNING.

`IMAGE_RAW_CAP` is written as `IMAGE_BASE64_CAP / BASE64_INFLATION` so the step
that was got wrong stays visible, and `uploadPrep.test.mjs` asserts the server's
copies match — the "change one, change both" guard this codebase keeps needing.

**THE FIX FOR PHOTOS IS A RESIZE, NOT A LIMIT.** Claude downsamples every image
to 1568 px (2576 px on newer models) on its long edge before reading anything,
so the megapixels in a phone photo are thrown away on arrival — they only ever
cost upload time on school wifi, tokens, and the chance of being refused.
`prepareFiles` resizes to 2000 px in the browser first: **11.8 MB → 1.6 MB**
measured, and nothing the model reads is lost. An image already small enough is
returned UNTOUCHED, or a clean PNG diagram would collect JPEG artefacts for
nothing, and the canvas is filled white first, or a transparent PNG flattens to
black. HEIC cannot be decoded by a browser, so it travels whole and the server
converts it.

**A FILE IS NEVER REFUSED OVER A HEADER.** The same JPEG arrives as
`image/jpeg`, `image/jpg`, or `application/octet-stream` depending on the
browser, the OS and whether it was dragged or picked. The server matched on the
MIME type alone and CheatSheetMaker had its own `allowed.includes(f.type)`
whitelist, so two of those three were dropped as "unsupported file type" — a
small, valid, readable file refused over a string the student never chose. That
is most of what "even smaller ones get rejected" was. `resolveMime` (server) and
`kindOf` (client) fall back to the extension whenever the type is missing or
unrecognised.

**AND THE PICKERS DID NOT ACCEPT IMAGES AT ALL.** Flashcards took
`.pdf,.txt,.docx,.pptx`; Active Recall took `.pdf,.docx,.pptx` and not even
plain text. Four surfaces, four different answers, none of them a photo — on an
app for sixteen-year-olds, whose server has read images the whole time.
Photographing your notes is the most natural way a student has of getting
material in, and it was the one thing they could not do. `STUDY_ACCEPT` and
`STUDY_ACCEPT_LABEL` in `pickFiles.js` are now the single answer, and the label
is derived from the same constant so the copy under the button cannot drift from
what the button takes.

**`Promise.all` IS THE WRONG PRIMITIVE FOR A LIST OF UPLOADS.** It rejects on the
first failure and discards every result that succeeded, so one unreadable file
turned a five-file generate into nothing at all with no clue which file was the
problem. `uploadAll` is `allSettled`: what landed goes, what did not is named.
Quizzes already did this; the three study tools did not.

**Every refusal names the file, the size and the limit** — including multer's
own. `LIMIT_FILE_SIZE` went to Express's default handler as a **500 with a
stack**, so the largest files failed in the most opaque way available. Both
numbers print to one decimal: rounding the cap told a student with a 7.8 MB
photo that "the limit is 8 MB" and then refused it, which makes the app look
broken rather than the file.

## Mega uploads: a textbook, stored whole, read a chapter at a time

**A BIG UPLOAD IS NOT JUST A BIGGER UPLOAD.** The ordinary path caps a PDF at
16 MB because a request may be 32 MB. Raising that is the easy half and it is
not the problem. The problem is that **a document costs input tokens for every
page, every time it is read**, and the docs are explicit: 1,500–3,000 tokens of
text per page PLUS the image tokens, because each page is rendered and read as
a picture as well. About 4,600 tokens a page all in.

So 600 pages is ~2.8M input tokens — **about $8.30 on Sonnet, against a $1.95
weekly budget for the entire student**. One press of "make flashcards from my
textbook" would cost four weeks of everything else they do. Anything that
sends a whole book is unshippable at any price the chip stack can express.

**UPLOAD WHOLE, GENERATE FROM A RANGE.** The book is stored once; each generate
names its pages and only those are sent and only those are charged. Three
things fall out and all three are improvements: a 40-page chapter is a normal
action (95 chips of reading); "make cards from chapter 7" is a better ask than
"from these 600 pages", which returns mush; and a textbook never sits in the
512 MB box, because only the slice is ever encoded.

`src/lib/megaUpload.js` is the model — caps, ranges and the price — and the
server IMPORTS it rather than mirroring it, so the number under the range
picker is the number on the bill. `megaUpload.test.mjs` scans the tree to keep
it that way; a second copy of the page price is the one thing this must never
grow.

**THE PRICE IS ON SCREEN BEFORE IT IS SPENT.** This is the only action in the
app whose price is not fixed — every other button costs what `chips.js`
published, and a mega read costs its PAGES. The surcharge threads through
`canAfford` → `canUseFeature` on the client and `checkTierAccess` →
`recordTierUsage` on the server, so the button cannot say yes to something the
server is about to refuse.

**IT READS ON HAIKU AND THE PANEL SAYS SO.** Input tokens are the whole cost
here and Haiku is 3× cheaper on them — the same chapter is 95 chips rather than
283 — and pulling facts out of a textbook is bulk comprehension rather than the
judgement marking needs. `megaPages > 0` forces the model past the student's
own tier. An app that quietly downgrades the model and lets a student conclude
it is just bad has spent their trust to save its own money.

**A MISSING RANGE MEANS ONE PAGE, NEVER THE WHOLE BOOK.** Every clamp points
the same way, because the failure modes are wildly asymmetric: reading too few
pages wastes one press, reading 600 spends a term's chips. The picker opens on
30 pages — a typical chapter — rather than on `RANGE_PAGE_CAP`, which would
greet somebody with a third of their weekly stack and a slider already pinned
to the right.

**PAGE NUMBERS ARE 1-BASED EVERYWHERE, and `pageIndices` is the one
conversion.** An off-by-one here is invisible: page 214 looks exactly like page
215 unless something checks the number printed on it. The round-trip is
asserted against a book whose every page carries its own number.

**A HANDLE IS SCOPED TO ITS OWNER.** `local-file://` ids are unguessable UUIDs
and that is all that protects them; a stored textbook is far larger and more
personal, so the owner is hashed INTO the bucket key and checked on every read.
The client only ever holds `mega-file://<uuid>` — `megaFiles` strips the
storage key before answering, and a test asserts it does.

**ONE SLICE AT A TIME, server-wide** (`megaGate`). MEASURED, not assumed: a
74.8 MB book loads in 93 ms for ~7 MB above the buffer (pdf-lib's `load` is
lazy) and slicing 40 pages costs another 7 MB. So one slice of a 100 MB book is
~115 MB transient and two at once is not something a 512 MB instance should be
asked to survive — this file has OOM'd that box once already.

**STORAGE IS THE CONSTRAINT, NOT COST**: 60 MB a book, two active books, a
72-hour TTL and a 450 MB share of the bucket, all bounded by EVICTION rather
than by a clock — see the storage section below. A book is cached on local
disk for an hour after it is fetched, so a student working four chapters in
one sitting costs one download of egress rather than four.

**It is wired into Flashcards, Quizzes and Active Recall**, one `<MegaPicker>`
each, and each one prices the pages against that feature's own chip price. A
chapter is SOURCE MATERIAL, so every one of them starts a generate on its own —
requiring an upload beside it would make the picker a control that cannot be
used, which is the "feature gated behind an optional-looking step" shape this
file already records. Active Recall shares ONE pick across both of its generate
paths: it is one setup screen with one source list, and a second picker would
be two answers to "what am I working from".

`pdf-lib` is the one new dependency and it is load-bearing — nothing else in
the tree can count a PDF's pages or cut a range out of one.

## The free tier is a CLIFF, and a full bucket breaks the whole app

`src/lib/storageBudget.js`. Supabase's free plan is 1 GB of file storage and
5 GB of egress a month, and exceeding it does NOT degrade storage and leave the
rest running: the organisation gets a grace period, and after it **every
service returns 402** — database, auth, the lot. A second grace period is not
granted. So a bucket quietly filling up does not break uploads, it breaks the
app for every student including the ones who never uploaded anything.

**`ai-uploads` had NO SWEEP. Ever.** Every file any student had uploaded was
kept forever. At 230 accounts (130 live plus a 100-student trial) three files
each at 3 MB is 2.0 GB; five at 4 MB is 4.5 GB. There is no plausible usage
pattern where that bucket stays under 1 GB, and it was already on that path
before mega uploads existed and whether or not anybody ever used one. That —
not books — was the thing about to take the site down.

**THE ORDER OF YIELDING IS THE DESIGN**, and `storageBudget.test.mjs` asserts
it rather than trusting the comments:

1. **Sweep.** An ordinary upload is read ONCE, by the generate seconds later.
   Keeping it for a week bought nothing, so a day's TTL reclaims essentially
   the whole bucket, tightening to four hours at `SWEEP_HARDER_AT`.
2. **Books EVICT, and only then refuse.** Reclaiming beats refusing every
   time, and there is almost always something to reclaim: somebody's book from
   two days ago that nobody has opened. `sweepMegaGlobal` drops what has aged
   out across every student, then evicts least-recently-read until the bucket
   fits — including making room for the upload arriving, so a book is never
   refused by a bucket that was one file over. A student meets the refusal
   only when every book on the shelf is being actively read, which is the one
   case where refusing is correct. The picker asks the server first, so nobody
   pushes 60 MB up school wifi to be told no at the far end, and **books
   already stored keep working**.
3. **Ordinary uploads stop being PERSISTED and keep working.** `storeFile`
   already had this path for a deploy with no service key, and it serves a
   generate perfectly — upload and generate are seconds apart and the bytes are
   in the memory cache. What is given up is surviving a restart, which is
   strictly better than a 402 across the whole project.
4. There is no step four. **A GENERATE NEVER FAILS BECAUSE OF STORAGE.**

Usage is TRACKED, not measured per call: listing a bucket to answer "how full"
on every upload would be the slowest thing in the path. Seeded from one
listing, moved by every write and delete, re-seeded on a timer — eventually
consistent, which is why every threshold sits well short of the cliff.

**EVICTION IS WHAT LETS THE CAPS BE GENEROUS.** Once the bucket is bounded by
reclaiming rather than by a TTL, the TTL stops being a storage control at all
and becomes a UX one — so it is as long as is useful (a book survives a
weekend) rather than as short as is safe. The same reasoning raised the file
cap: 60 MB rather than 40 because THAT is the limit a student actually
collides with, and collides with hardest — a real VCE textbook PDF is commonly
30–60 MB and "yours is 55 and the limit is 40" is a flat refusal with nothing
to do about it. Shared pressure is absorbed invisibly; a per-file ceiling is
not, so the ceiling goes as high as the share allows.

**AND THE SWEEP WALKS EVERY STUDENT.** `sweepMegaFiles` only ever touched the
prefix of whoever was uploading, so a student who stored a book and never came
back kept it forever — their own sweep can never run again, by construction.
`megaInventory` walks the whole bucket, and `maybeSweep` is fired from every
path that touches storage (both uploads, the book list, and any generate
carrying a file) rather than from uploads alone, which is the RAREST thing the
app does. Firing only there meant a quiet week reclaimed nothing.

**`expiredKeys` and `evictionPlan` are pure functions because they DELETE** —
`evictionPlan` deletes OTHER PEOPLE'S files, which is a higher bar again. Same reasoning as
`pageIndices`: a deletion decision inside a loop in a handler cannot be checked
until it has already removed the wrong thing. Two rules, both asserted:
**a file with no timestamp is NEVER swept** — and watch `Number(null) === 0`,
which turns "no timestamp" into 1970 and deletes exactly the file the rule
protects, the identical trap `criterionIndexFor` records, caught here by one
fixture row with a null date; and **`keepNewest` protects the book a sitting is
using**, so a sweep firing mid-session cannot pull it out from under them.

Eviction adds three of its own, each asserted: **a book being READ is never
evicted** (storage records writes and never reads, so the oldest by timestamp
may be the one somebody is three chapters into — `megaTouched` is the missing
half, kept in process); **each owner keeps their newest through the age pass**,
so ageing alone cannot take somebody's only book; and **it stops the moment the
budget is met**, because evicting past that destroys an upload to buy space
nobody asked for. The comparator is explicit about ties: `(b.at ?? Infinity) -
(a.at ?? Infinity)` is NaN when BOTH are unknown, and a comparator returning
NaN orders arbitrarily — for a function deciding what to delete, the answer
would change between engines.

**Do we need the paid plan?** Not for this. Ordinary uploads hold about a
day's worth (~370 MB at 230 accounts uploading normally, against 450 budgeted),
headroom takes 120, and books are hard-bounded at 450 MB by eviction — roughly
fifteen typical 30 MB textbooks resident, fewer if everybody uploads at the
ceiling, and the shortfall is absorbed by evicting rather than refusing. What a
paid plan buys is a bigger resident set and a higher per-file cap;
`MEGA_FILE_CAP`, `MEGA_ACTIVE_MAX`, `MEGA_TTL_HOURS` and `MEGA_BUCKET_BYTES`
are in one place precisely so raising them is one line each.

**AN EPHEMERAL REFERENCE ON A PERMANENT ROW IS A LIE ON A TIMER**, and
`source_file_url` was one. A Quiz row kept a `local-file://` handle and two
things re-read it long after the sweep had taken the file:

- **Reshuffle** sent it and told the model to "base ALL questions on the
  uploaded document content". With the file gone the server answers with an
  `[ATTACHMENT PROBLEM]` block and the generate RUNS ANYWAY — so the student
  got a quiz titled "(Reshuffled)" that was not from their material at all,
  silently. Not a degradation: a wrong answer wearing the right label.
- **Marking** attached it too, which is worse, because the block tells the
  model to tell the student their file could not be read — inside a MARKING
  prompt, weeks after they made the quiz.

Both now work from THE QUIZ ITSELF, which is permanent and is the better
source anyway: it holds the subject, the difficulty, the shape and every
question with its model answer, which is a fuller account of what was covered
than the PDF was. It also makes reshuffle's core instruction satisfiable for
the first time — "generate DIFFERENT questions from what was asked before" was
being given to a model that could not see what was asked before — and it means
reshuffle works on EVERY quiz now, including hand-written ones and ones built
from a chapter of a book. Marking loses nothing: every question and model
answer was already in that prompt.

Nothing reads the column, so nothing writes it (collect nothing you don't use);
old rows keep theirs harmlessly.

**A DECK IS A ROW AND IS NOT A FILE**, which is the distinction every TTL here
depends on. Cards, quizzes, mistakes and attempts are database rows and are
permanent — the sweep only ever touches the uploaded SOURCE in Storage, which
exists for the seconds between an upload and the generate that reads it. A
student who makes a deck from a textbook keeps that deck forever; what expires
is the textbook, and only as something to generate MORE from.

## Cred had no sink, and XP must never be one

**A currency with nowhere to go stops meaning anything.** The grant was a flat
1000 a week, the cap 3000, and the only exit was a bet — so a student who trades
well saturates in a fortnight and every Monday after that is a number going up
because a clock ticked. That is the failure `PortfolioPanel`'s own header names
about the cred figure: "it moves for two unrelated reasons… a number that goes
up when you did nothing teaches that the number means nothing."

**XP SETS THE RATE, NEVER THE BALANCE.** The obvious wiring is XP → cred and it
breaks the property `market.js` is built on: "XP drives level, rank and the
ATAR, so staking it makes the rational play 'never bet'." A conversion makes
spending cred cost rank and cost the ATAR, so the rational play for anyone who
cares about Ranked is never to convert — and it puts a sixteen-year-old's
flagship study score up for spending on bets. So **rank moves the GRANT**
(`grantForTier`, 700 at tier 1 to 1800 at tier 10). Nothing is deducted,
abstaining stays never-optimal, and climbing Ranked visibly pays off on the
floor. `credStore.test.mjs` scans the module for any reach toward XP.

Tier 1 gets LESS than the old flat 1000 deliberately: a raise that costs nobody
anything is inflation, and a floor equal to the ceiling cannot express a rank.

**THE THRESHOLDS MOVED OUT OF A `.jsx`.** `XP_RANKS` lived in `xpSystem.jsx`,
which `server.mjs` cannot import and the test loader cannot resolve — so the
grant had two options, restate ten thresholds or go without. `src/lib/xpRanks.js`
is the one copy now and `xpSystem.jsx` re-exports it, so every existing import
is untouched. The same move `sm2.js` and `mastery.js` already made.

**PRICES ARE MULTIPLES OF A MID-TIER GRANT, ROUNDED TO 50.** A multiple keeps
"how long does this take to afford" readable when a grant moves; the rounding is
because the first draft priced things at 713, 951, 1427 and 2378 — arithmetic
showing its working on a shelf. Nobody weighs 713 against 951.

**NOTHING ON THIS SHELF COSTS REAL MONEY, and that is now a PROPERTY rather
than a ceiling.** There was one exception and it has been removed: a door
converting cred into AI chips. `chips.js` prices a week's stack at $1.95 of
actual Anthropic spend, so that row was a path from "won a market" to "the bill
goes up" — and a market on your own study log is allowed DELIBERATELY, so there
was a farm at the end of it. It was bounded, by the scoring rule (which pays
~nothing for backing a near-certainty you control) and by a weekly micro-dollar
ceiling, and bounded is not zero. It was the only thing here that could be wrong
in DOLLARS rather than in pixels.

What replaces the ceiling is an ABSENCE, which is a stronger guarantee and the
same shape the refund rule takes: no catalogue entry is per-unit, and nothing in
the module reaches toward `chips.js` in either direction. `credStore.test.mjs`
asserts both, so the day somebody adds a door back is the day the suite says so
rather than the day it turns up on an invoice. Verified by putting each back.

Three things fell out with it, and each was load-bearing ONLY for that row:
`priceOf` lost its `units` multiplier, the store lost its quantity slider, and
the server's `buyWithCred` lost the "charged but not granted" branch — because
every remaining effect is recorded by the patch itself, so the write that
charges is the write that grants and the two cannot come apart. It leaves
`extra.cred_chips_week` on any row that ever bought one; nothing reads it, and
it is not cleaned up for the reason the leaked flashcard rows were not retagged.

**THE WHOLE SHELF WAS AN INVENTORY WITH NO CONSUMERS.** `cred_owned`,
`cred_equipped` and `cred_held` were written by the store and read by NOTHING —
a student could spend 2,400 credits, most of a fortnight's earning, on a gilt
card back that rendered nowhere, and the only evidence it existed was the word
"Owned" on the shelf they bought it from. That is "collect nothing you don't
use" inverted for the fifth recorded time and the worst version of it: the
others asked a student something and ignored the answer; this took their money.

- **A back is drawn from CONTEXT, never threaded.** `CardBack` is on nineteen
  surfaces, so passing an equipped skin to each is nineteen chances to forget,
  and a half-worn cosmetic is worse than an unworn one — the gilt back on the
  flashcard shelf and the default in the quiz player reads as a broken app.
  `CosmeticsProvider` reads the profile once and `CardBack` consumes it;
  `skin={null}` is how a surface opts out explicitly rather than by omission.
- **A skin is LITERAL ink, like the floor.** A gilt back is gilt in both
  themes: it is a physical object somebody paid for, not a semantic colour, and
  a token that flipped would mean the thing they bought looks like a different
  thing after dark. `SpadePip` grew a `fill` for the same reason —
  `fill-foreground` is near-white on dark and near-black on light, so the
  medallion pip vanished on whichever theme matched the skin.
- **With nothing equipped NOTHING CHANGES**, so this cannot move a pixel for
  the ~130 students who have bought nothing.
- **OWNED IS NOT WORN**, and the shelf now has the control. Buying used to end
  the interaction, because `cred_equipped` had no writer either.

**THE STREAK FREEZE WAS A SECOND FREEZE BESIDE A WORKING ONE.**
`user_profiles.streak_shields` has existed since migration 0020, `updateStreak`
already spends one to cover a slipped day, and the Dashboard already draws how
many you hold. The store wrote its own into `extra.cred_held`, where nothing
would ever look. The item declares its `column` now and the purchase increments
the real one — one mechanism, which is the rule everywhere else here.

**THE LEAGUE PAYS THE GRANT.** It used to read the all-time rank tier, which
made Monday's credits a STATUS — a number following from lifetime XP, moving a
few times a year — while `settleLeagueGroup` computed a `final_position` every
week and granted nothing with it. `grantForLeague` splits the range so FINISH
OUTWEIGHS TIER: a bronze student who wins their group (1400) out-earns a master
who came last (1100). If the tier dominated, the grant would still be a status,
just a slower one, and the league would still not be worth playing on a week you
were already safe. The two weights SUM to the range, so the floor and ceiling
are `GRANT_BASE`/`GRANT_TOP` by construction rather than by a clamp — the first
draft multiplied a band by a spread and paid 1983 against a ceiling of 1800.

`tierIndex` is a NUMBER, not a tier name: `server.mjs` owns `LEAGUE_TIERS` and
a second copy of that list is the mirror this codebase keeps deleting. An
unplaced finish takes the FLOOR of its band, never the middle. A student the
league has not placed falls back to the rank grant, because granting the floor
on somebody's first week leaves them unable to take a side at all.

**AND THE SENTENCE FOLLOWS THE NUMBER.** The panel said "Rank 6 of 10 sets
that" for exactly as long as rank did set it. Copy explaining a reason that
stopped being true is worse than no copy: a student checks it against their rank,
finds it does not move, and stops believing the panel. `grant_from` says which
of the two paid, and the panel reads the league's own `ordinal` rather than a
second copy of it.

**XP CONVERTS, AND `total_xp` IS NEVER WRITTEN.** The ATAR is computed from the
`xp_events` LOG, not from the column, so a debit would not move it — but it
WOULD move level and rank, which is the failure `market.js` refuses about
staking XP, and server.mjs already guards the column in its own words
("total_xp is STRICTLY ADDITIVE"). So conversion spends from a BUDGET:
`extra.xp_converted` records what has gone and the remainder is what is left.
Each point of XP converts once, ever. Nothing a student does on the floor can
cost them a mark, a level or a place on the ladder — the property the whole
board rests on, extended to the one place it had not reached.

`credStore.test.mjs` used to assert the module never MENTIONED XP, which was
right while nothing converted and is too blunt now: conversion legitimately
reads `total_xp`. It asserts the narrower true thing — nothing here assigns it,
and no patch carries the key.

**THE WEEKLY CAP IS WHAT STOPS THIS EATING THE LEAGUE.** Without it a student
with a term of XP banked arrives on Monday with more credits than winning a
group could pay, and `grantForLeague` stops mattering the day it ships.
`WEEKLY_CONVERT_MAX` is well under the league's own spread, and the test asserts
that relationship rather than the number.

**TWO CEILINGS, AND THE ANSWER IS THE TIGHTER ONE.** There is a weekly cap and
a balance cap, and checking them in sequence reports whichever is tested first
rather than whichever binds — a student with 10 credits of room was told "you
can convert 500 more this week", dragged the slider to 500, and was refused by a
limit nobody had mentioned. One ceiling, and the message NAMES the binding half,
because "wait until Monday" and "spend something" are different fixes. An
overflow REFUSES rather than clamping: a clamp spends XP out of a budget that
only spends once and hands back credits the cap discarded.

**NOTHING IS REFUNDABLE, and that is what closes the arbitrage.** With no
sell-back there is no path from an owned object to a balance, so a cosmetic
cannot be laundered back into a balance. Asserted as an ABSENCE — the day
somebody adds a refund is the day this stops being true.

**A consumable cannot be stockpiled.** One streak freeze is insurance; five is
an exemption, and a streak that can be bought out of stops measuring anything.

**THE PURCHASE IS A COMPARE-AND-SET.** Two taps on a slow connection are two
requests that both read 900 cred and both spend it, and PostgREST has no
transaction across calls. The update matches on the balance the check was made
against, so the second touches no rows. The effect is applied AFTER the charge
lands: granting first and failing to charge is a free purchase with no refund
path to unwind it, and a charge that lands with a failed effect is the
recoverable direction. Since the money door went, every effect is recorded by
the patch itself, so there is one write and nothing left to come apart.

**`weekly_chips_bonus` WAS NOT A COLUMN**, and the first draft wrote one —
the silent 400 class `dbColumns.test.mjs` exists for. Moot now that the door is
gone, and kept because the lesson is not: a second column holding a number that
already lives in `extra` is the mirror this codebase keeps deleting, and naming
a column the database does not have fails at runtime and nowhere else.

**THE PRICE WAS THE SMALLEST FIGURE ON A CARD MADE OF PRICES.** The board card
led with two payout ceilings at 20px and put 42¢ in a 62px gutter beside them.
That is a CONDITIONAL — what the strongest call the slider allows returns if it
lands, on a call nobody has made — outranking the market's actual state: the
number every position was scored against, the one the tape moves, and the only
thing on the card that changes while a student is reading it.

`PriceBar` is one object where there were three. The figure leads, the split is
drawn under it, and what each side pays sits under its own end of the bar. A
split four-tenths along is "42¢" with nothing to convert, read peripherally down
a column of cards, which is what a board is for — and POSITION is the second
channel the floor's CVD rule asks for, so the bar survives greyscale. The labels
go UNDER the bar, never inside: a longshot at 5¢ has a sliver with nowhere to put
the word "Yes", and `MIN_SHARE` keeps that sliver visible, because a side the
room has abandoned is still a side you can take.

**A MARKET WITH NO TRADES HAS NO TAPE.** The compact chart drew a dashed rule
edge to edge for one, which reads as a divider. The full chart carries a sentence
saying what the dashes are and the card has no room for it, so the card draws
nothing and lets the crowd row say it.

**`sideLabels` EXISTED AND THE CARD READ IT IN TWO PLACES OUT OF FOUR.** A
head-to-head printed "2 yes · 0 no" and "You: YES" — the model's boolean storage
on the floor, on the one kind the function was written for, two lines below a
call to it. Names are not shouted either: "YES" is a label and "PRIYANKA" is a
fifteen-year-old in caps. And the names of who is holding trail the YES count
they belong to rather than the end of both, or "1 yes · 2 no — Ava" reads as Ava
being one of the two on no.

**"+N if right" WAS THE SAME LIE TakeSide WAS REBUILT TO END**, on the board card
that kept the hard-coded green. A side is not a position here; a distance from
the price is. The row printed "−2 if right" — a negative number under a positive
claim in the colour of money coming in. The colour follows the SIGN, and the
label names the outcome rather than promising the student is right.

**THREE GOLDS WERE TWO TOO MANY.** A market about you carried a gold ring, a gold
sentence and a full-strength gold slab, and the slab was the loudest thing on a
board whose primary gesture is taking a side — which the subject is the one
person who may not do. It is an outline now. The sentence keeps its weight; it is
the whole payoff they get in place of a stake.

**A `kind`'s `resolves` is written as a CONTINUATION** ("from their study log,
both tables") and the footer printed it bare, so it read as a lowercase fragment
somebody had left behind. Prefixed "Settles" — but only on the fallback, since a
`resolves_note` is already a whole sentence.

**AND THE FIXTURE HAD TO CARRY THE SHAPE OF REAL DATA TO SHOW ANY OF IT.** The
probe's positions had no `created_date`, so `priceHistory` collapsed every step
onto x=0 and the sparkline rendered as one stroke against the left edge — which
looks like a broken chart and hid the whole price block from judgement. The same
lesson the Quizzes shelf learned when three-quizzes-per-subject hid a layout that
fell apart on a real account. `?v=card` now deals all four shapes the board can
produce: about you, a head-to-head, a longshot at 5¢, and one nobody has touched.

**THE PRICE MOVES WHERE YOU CAN SEE IT** (`PriceTick`). `Competitions.jsx`
already held a `useLiveTick`, so a card whose room has traded re-rendered at the
new price on its own — SILENTLY. 71¢ became 68¢ between two paints and nothing
said a person had done that, which is the single most important fact a market
board carries, thrown away by a component that already had it. The number counts
and the delta ghosts off above it.

Two rules it keeps. **It never animates on arrival** — the first price a card
shows has not moved, and counting on mount would announce every market as
swinging on every page load. And **the printed figure is always the TRUE
price**: only weight and colour move, so a student who taps mid-animation never
stakes against a number the card was still travelling toward.

The tape follows the same rule — new rows arrive with `layout` and read "just
now", and the first paint flags nothing, or the whole week is breaking news on
every load.

## The weekly league: what it measures, and what it finally pays

**The league has been computing a winner every week and paying them nothing.**
`settleLeagueGroup` wrote `final_position`, the board ranked on a compete score,
and the end of a week produced a number nobody saw and no consequence. A
competition with no prize is a leaderboard with a clock on it.

### THREE SLICES, AND TWO OF THEM MEASURED THE WRONG THING

`computeCompeteScore` moved out of `server.mjs` into `league.js` and the server
IMPORTS it — the mirror this codebase keeps deleting, on the ONE number a
student is ranked on, which is a worse thing to keep two copies of than a page
price. `league.test.mjs` asserts the import and asserts no second definition.

- **Effort** (400) — a countable study minute is a point, through
  `countableStudyMinutes`, so the integrity caps apply.
- **Mastery** (400) — **AN AVERAGE ALONE PUNISHED DOING MORE WORK.** It was the
  bare average of your first sit of each eligible quiz, so ONE easy quiz at 95%
  scored 380 and TWELVE at 78% scored 312: the student who did twelve times the
  work came second, every week, by construction, and the fastest way up the
  board was to sit one quiz on your best topic and stop. The average still sets
  the HEIGHT and the count sets how much of it you get, ramping to full at
  `MASTERY_SITS_FULL` = four. Four because it is a real week of quizzing rather
  than a grind — at twelve the ramp would reward volume over accuracy, the same
  inversion pointed the other way. `BOARD_MIN_QUESTIONS`/`BOARD_MIN_MARKS`
  already stop an eight-second quiz counting at all, so the ramp never has to be
  the thing defending against that.
- **Consistency** (200) — **EVERY SLICE MEASURES THIS WEEK, and one of them did
  not.** It was `days/7 × 150 + streak/14 × 50`, and a streak is a LIFETIME
  number sitting inside a weekly competition: a 60-day run banked 50 points
  every Monday for nothing done that week, and a first-week student could not
  close it however hard they worked. "Never score a student on a signal they
  can't reach", on the one board whose whole promise is that it resets. Days
  active takes the full 200 now; the streak still pays everywhere else it
  always did.

### THE PODIUM IS WHAT A WEEK IS FOR

Three places pay, and three deliberately different KINDS of thing:

- **credits**, the Monday grant, set by where you finished (`grantForLeague`);
- **a crest**, worn beside your name for the week AFTER, on every board the app
  draws — the only reward here other students can SEE, which is what makes a
  league competitive rather than a private score;
- **XP**, small, top three only (`LEAGUE_XP`).

**THE XP IS SMALL ON PURPOSE.** XP feeds level, rank AND the ATAR. A payout big
enough to move somebody's ATAR would mean a quiet week costs them twice — once
on the board and once on the number the whole app is standardised around — and
would make the flagship study score partly a measure of how competitive somebody
is. These are worth about one good session: a nod, not a lever.

**A PODIUM CREST IS EARNED AND IS NOT BOUGHT**, so it is stored apart from
`cred_equipped` (`extra.league_award`, keyed on the week). One slot for both
would mean winning the league silently took off a crest somebody paid 2,850
credits for, or that buying one erased the proof they came first. Where both
exist the EARNED one draws: it is the one with information in it.
`podiumIsCurrent` is what makes it a claim about NOW — a permanent badge for one
good week in March is a statement that stopped being true in March.

**THE PODIUM IS PAID IN BOTH MODES.** Promotion and demotion are a TIERED idea
and are skipped in global mode, where there is nowhere to go — but a finish is a
finish, and the payout block sits deliberately ABOVE that `if (!tiered)
continue`. `grantForLeague` grew a `tiered` flag for the same reason: scoring the
grant on a tier that is a fixed placeholder handed every student the identical
tier weight, so winning the only board there is could never pay the ceiling.
A reward nobody can reach is the "signal they can't reach" rule pointed at the
payout.

### THE CREST RENDERER DID NOT EXIST

`CRESTS` and `crestOf` shipped with the cred store, `useCosmetics` has exposed an
equipped crest since Layout mounted the provider, and **nothing in the tree ever
drew one** — so a student could buy a crest and the only evidence it existed was
the word "Owned" on the shelf they bought it from. That is precisely the bug the
store release was written to end, one file short of the finish.
`components/shared/Crest.jsx` is the renderer, shared by both sources, and the
board SENDS the bought one (`crest_skin`) because a cosmetic only its owner can
see is not worn. `league.test.mjs` asserts the component is reached rather than
merely present.

**SHAPE CARRIES THE PLACE, NOT JUST COLOUR.** There is no bronze token and
inventing one for a single mark is not worth a colour in the palette —
WeeklyBoard's medal note already refused that. First is a filled medal in the XP
amber, second filled in the muted ink, third the OUTLINE: three readings from two
tokens, and it survives greyscale the way the floor's step dots have to.

### PAYING ANOTHER STUDENT NEEDS A TOKEN, AND THE WRITE THAT RECORDS IT CAN LOCK IT OUT

`awardXP` authenticates the requester, so a podium bonus needs `target_email`
AND the caller's header — without it every finisher's XP lands on whoever
happened to open the page, which is the bug `settleHoursCompetition` records in
its own comment. `authHeader` is threaded through `checkAndGrantAchievements` →
`addLeagueXP` → `ensureCurrentLeagueMembership` → `settleLeagueGroup`.

**AND NEVER SETTLE WITHOUT A TOKEN TO PAY WITH.** A settlement writes
`final_position` on every row and `league_award` on every podium profile, and
BOTH are one-shot guards: the group returns early once any position exists, and
the award is keyed on the week. So a settle that could not pay would write the
crest and lock the bonus out FOREVER — worse than settling late. It defers
instead, which costs a tiered student one week at their current tier, and the
next read of the league page carries a token and settles it properly. The lazy
pattern the whole feature already uses.

### THE PAGE HAD THE RACE AND NOT THE REASON

The board drew every gap to one scale and answered "where am I". It could not
answer "what am I racing FOR", because in a ranked list the three paid places
are the first three of thirty rows.

- **`Podium`** is above the standings, and **the reward is printed on the step**
  — a student deciding whether a quiet Thursday is worth one more session is
  weighing exactly that, and a podium that draws three heights is decoration.
  The credits come from `grantForLeague`, the same function the server grants
  with. It is 2-1-3 at `sm` and a plain stacked list on a phone, because three
  stepped columns at phone width are three unreadable slivers.
- **The payline** is a rule across the board after third with what is on the
  other side named. It is the only edge the board has, and it is drawn only when
  somebody is below it — a line under the last row claims a cut-off that does
  not exist.
- **`podiumGap`** is the sentence. Out, it is the gap to THIRD, from wherever
  you are. In, it is the margin over FOURTH rather than over the row below —
  fourth is the only person who can take the crest, so for anyone in first or
  second "8 ahead of 3rd" is a number about nothing at stake. It returns null on
  a board of three or fewer: three paid places out of three students is
  everybody, the same refusal `leagueLead` makes about "1st of 1". It also
  carries `WeekStrip`, which is the entrance students actually land on.
- **`ScoreGuide`** replaced one sentence naming the three slices in passing. A
  student 40 points off third had no way to find out whether 40 points was forty
  minutes, one quiz or a day — which is the difference between a board you can
  play and a number that happens to you. Each slice states its rule and its
  PRICE, and the price comes from `nextPoint`, which is the same arithmetic the
  score is computed with rather than a second description of it. A FULL slice is
  never priced; "study more" to somebody who has maxed effort is the app not
  reading its own screen.

**THE INPUTS TRAVEL WITH THE SCORE.** `nextPoint` cannot price a quiz from three
slice totals — the mastery ramp needs the sit COUNT and the average behind it —
so `leagueStandingRows` returns them and the payload carries `active_days` and
`avg_accuracy` on the student's own row. Computing a number and throwing it away
is this codebase's own recurring bug, pointed at its own board.

Draw the whole page with `scripts/_floorProbe.jsx?v=league`, against a nine-row
board with a crest on it: a two-row fixture hides the payline, the gap scale and
the 2-1-3 step entirely, which is the lesson the Quizzes shelf learned about
checking a layout against the shape of the data somebody actually has.

## Pranks: student-to-student, and every bound is asserted

**This is the only feature where one student does something TO another**, on a
product whose users are mostly fifteen to eighteen and which is being sold to
schools. Migration 0034 ruled out free text on Compete in its own words —
"a text box on that is a moderation problem this app has no way to staff" — so
this ships only because every one of those words can be made false about it.

**FOUR BOUNDS, and the first two are what make it safe:**

- **A FIXED VOCABULARY.** `KINDS` is the whole language. There is no free text
  anywhere in a prank, in the table or on the screen, so nobody can say anything
  to anybody: the most hostile thing that can arrive is a wobble.
- **A RECEIVE CAP, which is the one that matters.** A send cap bounds each
  sender and says nothing about a class of thirty deciding on one person — five
  each is a hundred and fifty, which is a campaign. `WEEKLY_RECEIVE_MAX` makes
  a pile-on structurally impossible, and is TIGHTER than the send cap: better to
  hold one you cannot deliver than to receive one you did not want.
- **FRIENDS ONLY**, mutual and accepted — the difference between a classmate you
  know and a stranger on a public board picking a target.
- **THE SENDER IS NAMED**, always, on the card itself. A row whose sender cannot
  be resolved is DROPPED rather than delivered anonymously.

**THE TWO RECIPIENT-SIDE REFUSALS ARE INDISTINGUISHABLE**, and the test asserts
it. "They can't receive one right now" covers an opt-out AND a full week,
because a refusal that said which would turn the shelf into a way of finding out
who has opted out — and that person is exactly who a determined sender would
then work around. Your OWN limit names itself, because a cap on your own
behaviour is something you can act on, and it is checked first: a sender told
"they can't receive one" when they had also run out would fix the wrong thing.
The picker greys nobody out for the same reason.

**NOTHING A PRANK DOES CAN REACH ANYTHING A STUDENT IS MEASURED ON** — not XP,
a streak, the ATAR, a mark, a deck or a position. Asserted as an ABSENCE over
the module, the shape the refund rule takes: the day somebody adds an effect
that touches a mark is the day this stops being a prank and becomes a penalty
that was bought. The two page-level kinds are pure transform and change no
layout, so nothing moves out from under a finger mid-quiz.

**A PRANK IS NOT IN THE CATALOGUE, and that was a real mistake caught mid-build.**
Everything on the shelf is bought through `purchasePatch`, which charges and
records ownership in ONE write — and a prank is not owned, it is SENT, so it
needs a recipient before it means anything. Listed as a buyable item it would be
charged, written into `cred_owned`, and delivered to nobody: precisely the bug
the rest of this release exists to fix, reintroduced one file over. `sendPrank`
is the only thing that may charge for one, and it refunds directly if the insert
fails — the escrow rule `takePosition` already keeps.

**IT IS NOT A MARKET COMPONENT.** `PrankOverlay` lives in `components/pranks/`
because a prank is BOUGHT on the floor and PLAYS anywhere — over a quiz, the
dashboard, the planner — so it follows the app's own tokens, not the floor's
`--floor-*` palette, which is blank outside `.floor` and would have rendered an
invisible prank on every screen except the one it was bought on.
`floorInk.test.mjs` caught it sitting in `components/market/` with literal hex
in it, which was two mistakes that looked like one.

**REDUCED MOTION STILL DELIVERS.** The animation is suppressed and the CARD
still plays, or a student with motion sensitivity silently receives nothing
while their friend is charged for something that did not happen.

**`getPranks` marks seen ON ARRIVAL**, the rule `SettlementReveal` keeps: a
student who closes the tab has still had it put in front of them, and the
alternative is a prank replaying on every load — the pile-on arriving by another
route. It is in `READ_ONLY_FUNCTIONS` despite writing, because nothing reads
`pranks` through the entity cache, so there is no cached value to invalidate;
left off, it would flush the whole cache on every page mount.

**Migration 0038 must be applied before any of this works.** Writes go through
the service role only — every bound is checked in `sendPrank`, and a client that
could insert directly would walk past all four.

**AND `dbColumns.test.mjs` NOW HONOURS A COMMITTED MIGRATION.** Its message said
"no migration" while only ever checking `schema.json`, which is a dump of what
is DEPLOYED — so a table whose migration is written but not yet applied failed
the check correctly and uselessly, and the suite would stay red through every
release that adds one. A `create table` in `supabase/migrations/` now counts,
with the columns it declares; the dump still WINS wherever both describe a
table, because a migration can be superseded (0008's drop-and-recreate) and a
parsed guess beating a measurement is the inversion that file's header warns
about. Verified it still catches a genuinely imaginary table.

## A prank needed a refresh, and one of them hid its own name

**"Make sure when a prank is sent it appears without the receiver having to
refresh, and make sure for all pranks it displays who pranked the receiver."**
Both were real, and the second was not the bug it looked like.

**THE ONE-SHOT FETCH WAS A DECISION, AND IT WAS THE WRONG WAY ROUND.** Layout
fetched `getPranks` once, keyed on the account — and Layout does not unmount
between navigations, so it ran once per PAGE LOAD. A prank sent while somebody
had the app open sat in the table until they reloaded the tab. The comment
beside it argued the case in its own words: *"a prank is not urgent, the receive
cap means there are never more than a few, and a timer asking the server every
thirty seconds whether somebody has been pranked is a query per student per
interval for a joke."* Every clause of that is true and the conclusion is still
wrong, because the whole point of a prank is that it lands WHILE THEY ARE THERE.
A joke that arrives next Tuesday is not one, and the sender paid credits for it.

`PrankWatcher` owns arriving now, on THREE TRIGGERS:

- **a push** — `subscribePranks`, a realtime INSERT filtered to this student;
- **the tick** — `useLiveTick`, the poll LiveContext was ALREADY running for
  Compete, so this costs one more request per existing tick rather than a timer
  of its own. That is the objection above answered rather than ignored;
- **on mount**, which is the old behaviour kept.

**THE SLOWEST TRIGGER IS THE FLOOR, and that is what makes this shippable.** A
table outside the `supabase_realtime` publication is SILENT — the channel
subscribes, reports SUBSCRIBED, and never fires, and there is no status that
says so. So without the tick, migration 0040 would be a dependency rather than
an improvement, and the feature would deliver nothing at all until somebody ran
it.

**THE PUSH IS A DOORBELL, NEVER A DELIVERY** — `realtime.js`'s own rule, and it
matters more here than on Compete. `getPranks` is what resolves the sender's
NAME, drops a row it cannot attribute rather than delivering it anonymously, and
stamps `seen_at`. A client that drew the broadcast row would have an anonymous
prank, which is the one thing migration 0038 says this may never be, and nothing
would ever mark it seen, so it would replay on every load forever. The filter is
not what makes it safe — RLS already does that — it is what stops every open tab
in the school waking up for somebody else's prank.

It plays IMMEDIATELY, including over a quiz, and that is a deliberate call:
`holdReasons` exists for a REFETCH, which can change numbers under somebody
mid-answer, and a prank changes no layout, takes no tap and touches nothing a
student is measured on. Interrupting is the joke.

### The name WAS drawn on all five. One of them drew it upside down

**`PrankOverlay` rendered INSIDE the element carrying `prank-upside`**, so
during a flip the card naming the sender turned over with the page and could not
be read — on the one kind where the attribution matters most, because the
student cannot otherwise tell what is happening to their screen. And a
transformed ancestor is the **containing block for `position: fixed`**, the trap
MarkModule and AceRoam each record, so the overlay's `fixed inset-0` was not the
viewport at all.

It is a SIBLING of that element now. The page turns over and a plate stays
upright telling you who did it, which is a better joke than the bug was. It also
means the glitch's CSS `filter` — which creates a containing block exactly as a
transform does — cannot reach the plate either.

**And it is a PLATE rather than a pill now**: the name at display size with what
they sent under it, springing in and holding for the whole prank, so arriving
halfway through still answers the question. Drawn in LITERAL ink, because it
plays over the lights-out blackout and a `bg-foreground` plate would go
white-on-white in one theme — the focus-mode rule, met again.

### The animations were gentler than their names

Shake was ±8px over nine tenths of a second, which on a phone is a scroll
jitter. Confetti was 28 pieces released from the top edge falling straight down,
which is the shape of a LOADING STATE rather than of a celebration. "Ace attack"
was one 64px pip sliding across at constant speed.

- **The quake DECAYS.** An even-amplitude shake reads as a loop; a decaying one
  reads as an impact.
- **The confetti is a CANNON.** Two emitters in the bottom corners, each piece
  thrown out and up before gravity takes it, with three shapes — a field of
  identical rectangles reads as a texture and a mixed one reads as paper.
- **The flip OVERSHOOTS and dips in scale**, which is what makes it read as
  something somebody DID rather than as a CSS rotation. The dip is also what
  stops the corners clipping the viewport on a wide screen.
- **The blizzard has DEPTH and WEATHER.** Three layers of size, opacity and
  speed is what makes it read as space rather than as a sprite sheet, and the
  gust is shared so the field moves TOGETHER — which is the part that says wind
  rather than noise. Frost creeps in as an inset shadow, so it needs no
  assumption about the colour of the page under it.
- **Ace actually runs** — squash and stretch on the stride, dust at his heels to
  give a symmetrical shape a direction, and he KNOCKS the screen as he passes,
  so the run has a consequence instead of playing over a still page.

**Two new kinds.** `glitch` is a chromatic fringe on the page (`drop-shadow` in
two complementary hues fringes every element for the cost of one filter, where a
real RGB split needs the content drawn three times) with tear bands over it;
`lights` drops the room to near-black and sweeps a beam across. The tears
CORRUPT what is behind them via `backdrop-filter: invert()` rather than being
laid over it — the first version used `mix-blend-mode: difference` with a brand
hue, which against the app's cream page resolves to a PASTEL, and a band of pale
pink across a study screen reads as a rendering fault in the gentlest possible
way.

**`ease: "steps(1, end)"` THROWS, AND IT KILLED THE NAME PLATE.** A tear jumps
rather than sliding, so a stepped easing is the obvious way to say it — and
framer-motion rejects a CSS easing string at runtime with `Invalid easing type`,
which **aborts the whole animation batch for that render.** The plate sat at its
initial `opacity: 0` for the entire glitch. Lint passed, the build passed, every
test passed, and the only trace was one line in the console. Held keyframes do
the same job with nothing to get wrong, and the scan refuses any `ease:` string
outside framer's own set.

### Three of the new guards were vacuous, and the injections are what said so

Every assertion here was verified by putting the bug back, and three of them
passed with the bug in place on the first attempt:

- **The overlay-placement check looked for a `</div>` between the prank class
  and the overlay.** The entire page tree sits between those two points, so it
  passed whether the overlay was inside or out. It is a DIV-DEPTH WALK now —
  the `dbColumns` idiom — which finds where the wrapper actually closes.
- **The plate check compared indices**, and passed when the plate was wrapped in
  a branch on its own line, because `spec.id === "` then sits at a LOWER index
  than `<NamePlate` on that same line. It reads the LINE now.
- **The reduced-motion check sliced from the first `prefers-reduced-motion` to
  the end of the file**, which swept up the prank rules THEMSELVES, so every
  class was "found" whether or not anything suppressed it. It extracts the
  block by brace depth now.

That is the same lesson three times in one sitting: a scan that matches
somewhere in a large span is not a scan, and the only way to know is to break
the thing and watch.

**Migration 0040 adds `pranks` to the publication**, guarded both ways so it is
safe to run twice and does not assume 0038 has run. Worth knowing:
`PENDING_run_me.sql` says it covers 0022–0035 and **has not been extended since**
— 0036 through 0040 are not in it, so the prank feature needs 0038 and 0040
applied by hand.

## The floor speaks forecasting, not betting

**"Because we are selling to schools."** The board was built on Polymarket's
vocabulary and inherited a betting shop's words with it. Every one of them had
a more accurate replacement, which is the useful thing: this was not a
euphemism pass.

**`71¢` BECAME `71%`, AND THE CENT WAS THE WRONG UNIT BEFORE IT WAS THE WRONG
WORD.** The number is a PROBABILITY — the model asks for a belief, scores it
with a proper scoring rule and stores it in [0, 1]. Printing it in cents
borrowed a unit for a quantity forecasting already has a word for, and implied
a share you could buy and sell, which this board cannot do: there is no exit
here, which is the same point `EXPECTED IS NOT UNREALISED` makes elsewhere.
`priceLabel` is one function, so the whole app moved at once; the tests pinned
the old unit and were repointed rather than loosened.

- **"Stake" → "Commit."** A stake is wagered against a house. This is scored
  against the room's own forecast, so the new word is also the true one.
- **"Take a side" → "Take a position"**, the exchange idiom.
- **"Longshot" → "Outside chance."**
- **"cred" → "credits"** everywhere it is PRINTED.

**STORAGE NAMES DID NOT MOVE.** `price_at_entry`, `payoutFor`, `stake`,
`cred_balance` and the payload keys stay exactly as they are — renaming those
rewrites history, which is the rule `sideLabels` already keeps about yes and no:
only the LABEL moves, and every position already taken still reads back.

## Compete: one slate, a season ladder, and no betting against yourself

**"Keep improving Compete — its idea, animations and rewards. A hallmark of the
ultra-competitive, but no insider trading and no extreme gambling
connotations."** The floor was a board of private facts ranked by nothing, so a
week had no ending and a good forecaster had nowhere to be seen being good.
`src/lib/slate.js` is the model, imported by `server.mjs`;
`slate.test.mjs` holds it (51 checks, 42 injections, every one biting).

### The slate: the same questions for everybody

A short card of questions the whole room calls, the way a footy-tipping comp
hands every entrant the same round. Answering the same questions is what makes
it a COMPETITION: two students who called one slate can be compared, so a week
has a podium. Two moves give it more questions without a flood:

- **A CARD CAN HOLD SEVERAL ANSWERS** (`EventCard`). "Who tops this week's
  League?" is one card with three names and "someone else". Each answer is its
  own binary market (`meta.group`), so pricing, payout and settlement are the
  ones every question already uses.
- **TWO DROPS** (`WAVES`): Monday opens the slate, Wednesday adds what only a
  half-played week can ask ("on pace to beat last week?", "Wednesday's League
  leader: still on top Sunday?").

What is on it: the League (front-runners, last week's winner holding on, the
Wednesday leader), cohort pace (hours as four brackets cut at the room's own
quartiles, the most-studied subject, half the board on five days), the two most
even head-to-heads, and SAC season ("4 people have a Methods assessment coming
up. Will 3+ study Methods before Friday?").

**EVERY SLATE ROW IS A `cohort` MARKET UNDERNEATH**, distinguished by
`meta.metric`, so no migration was needed — the kind constraint from 0037
already allows it. The slate never counts against the floor's `BOARD_TARGET`
(`pickBoard` takes it out first), and the featured strip is gone: two answers
to "questions the whole room can argue about" on one screen.

### A card of answers is priced as ONE card

Priced one row at a time, a card read 53% + 27% + 12% + 42% = 134%, which any
student who adds it up reads as broken. `groupPrices` reads every call as a
view of the WHOLE card — its probability for that answer, the rest shared
across the others in proportion to where they opened — and blends those with
the opening prices, so the card always sums to exactly 100% and calling one
name up pulls the others down. **Only the price is pooled**: a call is still
scored on its own row by the same proper rule. The server scores a call against
the pooled price (`takePosition`), the board prices through `withGroupPrices`,
the single-market page is handed `group_price`, and the commit preview moves
the whole card.

### Insider trading: two holes, both closed on the server

- **NO BETTING AGAINST YOURSELF** (`sideBlockReason`). A student could take NO
  on their own study week and then not study — the oldest insider trade there
  is. On any question your own study decides you may only back yourself; on a
  card of names that includes yours, only your own row. `selfRole` reads the
  raw row (with `meta.emails`, the names on the card) and the payload carries
  only `about_me` / `own_outcome`, computed BEFORE `publicMeta` strips the
  names. The commit sheet greys the refused side with the reason.
- **LAST CALL BEFORE THE ANSWER IS VISIBLE** (`lastCallOf`). A weekly question
  traded until Sunday night, by which time the League, Ranked and every group's
  week had published most of its answer — a near-certainty bought at a stale
  price. Weekly questions lock at Friday 08:00 UTC (6pm Melbourne in winter,
  7pm in summer), prep two days short of its due date, a SAC at its own close.
  It derives from `meta.period` when a row has no `meta.last_call`, so it
  reached every open market the day it shipped. The card says "last call 2d 4h"
  and then "Locked", and stays up so the room can watch it resolve.

And **early calls count for more** (`earlyWeight`, 1 at the open down to 0.5 at
last call) — on the LADDER only. The weight is fixed at the moment of the call,
so it changes nothing about which answer is the honest one to give.

### The ladder ranks skill, never credits

A **read point** is the improvement on the room's own forecast at the price you
called it — the payout's own `skill`, before the stake multiplies it — times
the early weight. So committing more cannot buy a division, and agreeing with
the room earns exactly nothing. Seasons are four weeks counted from
`SEASON_EPOCH` (a Monday); a call counts toward its question's own week
(`pointsWeek`), never the week it lazily settled in.

**Five divisions, and each is a card**: Rookie (10), Scout (J), Analyst (Q),
Strategist (K), Oracle (A). An Ace is earned, so nobody starts near it. The
names are a forecaster's; the test refuses shark/whale/roller/punter.
`SeasonStrip` leads the floor with the division — a balance that leads is a
bankroll — and credits come second.

**A season leaves something behind**, written once per season on the student's
own next read (`settleSeasonAward`, keyed on the season index): from Analyst up
the division, and from Oracle the `back-oracle` card back, added to what they
own and shown on the store's **Earned** shelf. Earned only: it is in
`BACK_SKINS` with `earned: true` and the test asserts it is never in the store's
catalogue.

### Sunday: the slate turns over

`SlateResults`, once per device per week (`slateResultsDue`, blocked storage
counts as seen), marked seen on arrival. The cards turn over one at a time with
each answer, your call and its points; then the podium deals through the board
kit's own `CardPodium`; then your line — read points, how many you finished
ahead of (a band, never a position), your division. **The slate's rows are
kept out of the per-market `SettlementReveal`**, or a student sat through eleven
settlement cards and then the results screen saying it again. It claims the Ace
stage as `"results"` and draws no Ace: the launcher stood over its scrim.

### The anti-gambling pass

- **No odds anywhere.** `1.34×` under each side and `0.71× back` under each
  outcome were honest ceilings and still a betting slip. Each end of the bar now
  says who is calling it; what a call is worth in credits is said once, in the
  commit sheet, against a commitment the student chose. The test scans every
  floor file for `multiplierLabel`, `returns(` and a printed `×`.
- **No pool, no amounts.** "300 in" was a pot. The tape, the ticker and the chart
  readout name the CALL ("Ava called yes"), never what it cost.
- **The vocabulary is finished**: Credits, Committed, Make your call, "called",
  targets rather than lines, and a neutral glyph where the coins were.

### The animation is the market

- **The commit moment.** Before the press, the sheet shows where your call
  moves the room ("42% → 45%") and the card's bar draws it as a tick. After it,
  the bar moves there and the call STAMPS onto the card — once, never on a reload
  (`useJustCalled` seeds from the first paint).
- **The live floor.** A ticker of calls runs under the season strip (a CSS
  animation, so no renders; pauses on hover; still under reduced motion), and a
  price bar flares where it landed when somebody else calls (`floor-price-pulse`,
  keyed to a CHANGE, never to arrival).
- **`AceDeal` draws the new regions**: the season strip and the ticker's lane,
  or the board drops when they arrive.

### The card back in the dark

The default `CardBack` drew the deck colour at 16% over `--surface`, which on
dark is navy a few points off the page — the dashboard's face-down card read as
blank. It publishes its colour at several strengths (`--back-*`) and
`.card-back` in index.css switches them by theme: twice the colour on the
ground, weave and rim, a medallion lit from its centre, and a glow in the deck's
own colour, because a black shadow on a near-black page is no shadow. Only the
DERIVED back: a bought skin is literal ink, a caller's own palette (the floor)
has already chosen, and a back inside `.theme-locked-light` keeps white stock.
`scripts/_floorProbe.jsx?v=darkbacks` draws every deck colour, a lying-under
back, a locked-light one and a skin.

### Not verified here, and two things to know

None of this ran against the real database (no service key in the container).
The server boots, every column it names passes `dbColumns.test.mjs`, and the
real page was drawn through the network harness. **The League questions need
`LEAGUES_SCALE_MODE === "global"`** (one table to top); tiered mode mints none.
**And the slate only names and counts students `mayBeMarketSubject` allows**,
which is adults and opted-in students, so on a mostly under-18 roster it will be
thin until the policy on aggregate questions is decided — the same roster rule
every other minted market already follows, left as it was on purpose.

Draw it with `scripts/_floorProbe.jsx?v=slate` (add `&lock=1` for the locked
state) and `?v=slateresults`, both themes, 390 and reduced motion; and the real
`/Competitions` through the network harness, which now stubs `getMarkets`.

## Age, consent, and the policies the product did not implement

**The Privacy Policy and Terms have promised guardian consent for months.**
`Privacy.jsx` said "We only knowingly collect information from a student where
they are capable of giving consent, or where a parent or guardian has
consented"; `Terms.jsx` said a user under 18 may use the Service "only with the
knowledge and consent of a parent or guardian". **The app collected no age and
asked for no consent** — there was no `date_of_birth` anywhere in the tree, so
neither sentence could have been true of anybody.

Whether the Privacy Act binds a sole trader under the $3M small-business
threshold is arguable. Whether a published statement the product does not
implement is a representation is not: that is misleading conduct under the
Australian Consumer Law whatever the Privacy Act says. **The fix was never to
soften the policy. It was to make the product do what the policy claimed.**

**`initAnalytics()` RAN AT MODULE SCOPE IN `main.jsx`** — so the Meta and TikTok
pixels fired on every page load, before React rendered, before login, before
anything could have been agreed to, on an app whose users are mostly fifteen to
eighteen. There was no consent banner anywhere in the tree. It is
`applyConsent()` now, it loads nothing unless a stored choice is GRANTED, and
`compliance.test.mjs` scans `main.jsx` for the module-scope call specifically.

**THREE THRESHOLDS, AND THEY ARE NOT THE SAME NUMBER** (`src/lib/compliance.js`):

- **13** `MIN_AGE` — below this the account is refused. VCE starts around 15, so
  nobody legitimate is excluded. The refusal does NOT delete on the spot: a
  birthday can be a typo, and destroying a child's data before anybody can check
  is the wrong failure.
- **16** `SOCIAL_MIN_AGE` — Australia's social media minimum age. AcedIt's
  primary purpose is education, which the Rules exempt, so this gates the SOCIAL
  surfaces rather than the account. A safety margin, and one line to move.
- **18** `ADULT_AGE` — guardian consent, and where advertising tracking stops.
  **Advertising stops at 18, not 16**, because the children's code means under
  18 — a sixteen-year-old ticking a box is not the consent it asks for, so the
  honest implementation is not to ask them.

**UNKNOWN AGE IS TREATED AS A CHILD, which is the OPPOSITE of the tour's rule.**
`aceTour.js` counts an unknown account age as OLD, because getting that wrong
generously ambushes 130 accounts with a tutorial. Here the asymmetry runs the
other way: wrong-generously means advertising to a fifteen-year-old and putting
a named minor on a public board; wrong-strictly means an adult is asked their
birthday. So UNKNOWN denies every permission.

**THE GATE IS NOT A WIZARD STEP**, and that is the whole reason it works. A step
in signup only ever catches NEW accounts, and the ~130 existing ones are exactly
the people the policies were already making promises about. `AgeGate` renders
whenever the loaded profile's band is UNKNOWN — new and old alike — and blocks,
because the permissions hanging off the answer default to "no" and a dismissable
question would leave a student silently restricted with no idea why.

The guardian step is an **acknowledgement, not verification**. Nothing is
emailed and nothing is checked, and the code says so rather than implying a
rigour it does not have. Verifiable parental consent is a bigger build and a
question for a lawyer; what this closes is the gap between a policy promising
consent was sought and a product that never asked.

**A NAMED MINOR IS NOT A MARKET SUBJECT BY DEFAULT.** Compete auto-minted "Will
<name> study 5+ days this week?" about students who asked for nothing. The
codebase already refused to auto-mint SAC MARK markets for exactly this reason
and says so in its own words — consent nobody sought is not something a
settlement can hand back — and the same argument applies to a study log; it was
simply never applied. `mayBeMarketSubject` opts adults IN and anybody under 18
OUT, because a default is a decision made on somebody's behalf and should only
be made for people who can knowingly undo it. **It filters the ROSTER, before
minting** — filtering at the card would still have created the row, and a market
that exists but is hidden has published the question to the tape, the settlement
and everyone already holding a position.

Consequence worth knowing: the board mints nothing about anyone until they
answer the gate. The gate blocks the app, so active students answer on their
next login and it repopulates within days.

**Consent is opt-in and silence is not consent.** Two buttons of equal weight,
nothing pre-selected, a dismissal is a refusal, and blocked or absent storage is
a refusal — the one direction this can fail is toward not tracking, which costs
a marketing number and nothing else. Withdrawal stops anything further being
sent; a script already in the page cannot be unloaded, and the policy says that
plainly rather than implying otherwise.

**Loading and sending are different acts, and only the second carries data.**
`applyConsent()` does not check the band — at the moment of consent on the
marketing site there is usually no account to have one. The per-event
`allowed()` gate is what stops a known minor's behaviour ever being sent, and it
reads storage on every call rather than caching, so a withdrawal takes effect
immediately.

`setTrackingBand(null)` on sign-out is not decoration: on a school library
machine, leaving the last student's band behind applies their permissions to a
stranger.

## The store sold nine text rows, and AI Tools opened on a blank box

Two screens, one failure: **the app knew the thing and did not show it.**

### Every item on the shelf now draws itself

A gilt card back costs a fortnight of earning and the only thing on screen was
the WORDS "Gilt back". Three backs and three crests were six rows that looked
identical. Nothing had to be built, which is the part worth keeping:
`CardBack`, `Crest` and `PrankOverlay` all already render — the shelf simply
never called them. That is the store release's own rule, *owned has to be worn
somewhere a person can see it*, arriving one step too late; before you buy is
exactly when seeing it matters.

**IT DRAWS THE REAL COMPONENT, NEVER A PICTURE OF ONE.** A back at the gauge a
pack deals it, a crest beside a name on a board row, the shield with how many
you hold, a line with the split a market prints. A still image would be one
more mirror to drift, and it would go stale silently.

**TWO SIZES FOR A CREST, AND BOTH ARE TRUE.** A crest IS 14px beside a username
and nothing changes that, so the row is the honest drawing — but three crests
at 14px are three identical smudges on a shelf whose job is telling them apart,
which the first screenshot showed. The mark is drawn large enough to CHOOSE
between and again at its real size in place.

**A PRANK IS PURE MOTION**, so it is the one thing here no still picture can
sell, and until now the only way to learn what one did to a friend's screen was
to pay for it. Preview plays it on your own screen through the same overlay
Layout plays a real one with — sends nothing, charges nothing, reaches nobody.
It wears the sender name `getPranks` would resolve, so it reads word for word
as the card the friend gets; handed an email it would have printed a
sixteen-year-old's own address back at them.

**The shield preview reads the column the purchase WRITES.** `extra.cred_held`
sits beside it and is the dead half — the freeze was a second freeze beside a
working one and the purchase increments `streak_shields` now — so reading the
old key would print a stale zero at somebody holding two.

**A `className` COLOUR PASSED INTO A COMPONENT THAT SETS ITS OWN DOES NOTHING.**
An early draft inked the crest with `text-[var(--floor-warn-ink)]`; `Crest`
sets `text-muted-foreground` itself, and two utilities for one property are
resolved by STYLESHEET ORDER rather than by the order in the attribute. It
rendered no differently, which is worse than not writing it: the next person
reads it as the decision. Same trap the Ranked board records about `divide-y`.

### `hookDeps.test.mjs` had three holes, and a real crash walked through all of them

Found by writing a TDZ crash into a page and watching the suite stay green.

- **A member expression was DROPPED**, on a comment claiming "`a.b` carries no
  TDZ risk". It carries exactly the risk a bare name does — `[me.email]` is
  evaluated at render like `[me]` is — and it is the commonest shape in this
  codebase, so the filter was discarding most of what the check existed to
  find. The base name is taken now.
- **The deps array was matched on the CLOSING BRACE of a block body**, so a
  concise arrow — `useCallback(() => x, [x])` — had no brace and was invisible
  to the whole check. It walks the call to its matching paren instead and reads
  the last argument, which is indifferent to what shape the body took.
- **A destructured first parameter kept its brace** through the comma split, so
  `function Row({ card })` never exempted `card`, and a `const card` in a
  sibling function reported a crash that was not there. Widening the scanner
  surfaced that live false positive in MistakeBank immediately. This is the
  `xpRates` brace-walk lesson again, and the cost of not fixing it is worse
  than a red suite: the obvious way to green is renaming a good prop or
  deleting the check.

All three verified by putting the bug back, and the parameter exemption
re-checked to confirm it is still scoped to the body that declares it.

### AI Tools: the diagnosis is arithmetic, the agent is what you hand it to

*(The page was rebuilt twice after this and the brief came back unchanged — it
is the LEAD of the dashboard now. See "AI Tools is a DASHBOARD in front of the
chat" below for where it sits; everything here about what it counts and what it
refuses still holds.)*

`/AITools` was a chat with a nine-persona dropdown that opened on an empty
thread. So the first thing it asked for was the two hardest parts of the job —
knowing which tool solves your problem, and stating the problem — while nine
modules already knew exactly what was wrong: `studyQueue`, `bankSummary`,
`weakTopicsFrom`, `retentionOutlook`, `subject_assessments`. **And nothing in
the app deep-linked into a tool.** Not MistakeBank, which knows the exact
criterion. Not SubjectHub, which knows the course gap. The most informed
screens all stopped one link short of the one surface that could act on them.

**THE TEMPTING BUILD IS AN AGENT THAT WRITES THE DIAGNOSIS, and it is what was
deleted from Insights last release.** The reason holds harder here: every panel
there names one thing and points at the screen that moves it, so generated
advice on top is a second answer to an already-answered question — and the one
answer nobody can check. So `toolBrief.js` calls no model and stores nothing.
Every line is counted off rows the page already loaded, which means a student
can CHECK it: "three times" is three, and the three are on /MistakeBank. The
model runs when they press the card, on a problem already established.

**EACH CARD IS A FACT AND AN OFFER, printed separately and in that order.** The
fact is the half they can check us on; the offer is what the button does.
Collapsed into one sentence they read as a single claim and the checkable half
stops being checkable.

**`subjectIsMathHeavy` IS THE WRONG FLAG and it was the obvious one.** It
exists to decide whether a prompt needs the LaTeX rules, so it is TRUE for
Chemistry, Physics, Economics and Psychology — and routed on it, a student with
a Chemistry SAC was sent to the MATH TUTOR, which reads as the app not knowing
what subject they take. Caught by this module's test on its first run. Both
branches are name matches over the studies the catalogue profiles, exact at
this size, the same call `subjectBrowse` makes about hand-mapping areas.

**A MISS RATE IS ALREADY A PERCENTAGE.** `weakTopicsFrom` returns 0–100 and
NULL for a topic with no reviews; multiplying by 100 would have printed 3000%.
Two guards survive it and they are REDUNDANT ON PURPOSE, which is worth
stating: removing either alone is invisible to the test and only removing both
is caught. The filter refuses a null (`Number(null)` is 0, which reads as a
perfect record rather than as no record); the `if (!pct)` refuses a genuine
zero, which is the "0% of your reviews missed" sentence `recallSuggest` records
a screenshot catching under a pill reading *Costing you marks*.

**THERE IS NO `briefLead`, AND THERE WAS.** It returned the first card's fact
on `queueLead`'s rule that naming beats counting — right for a queue, wrong
here for a reason only the screenshot showed: the first CARD prints that same
sentence two inches below in bold. One fact, twice, on a screen claiming every
line is worth reading. The heading frames; the cards lead themselves.

**THE SEED GOES IN THE COMPOSER AND IS NOT SENT.** A card that spent a chip on
one tap would be the only action in the app costing a student something they
had not read — megaUpload's rule that the price is on screen first. They can
edit it and they can delete it.

**`toolById` FALLS BACK TO THE FIRST TOOL rather than returning null**, so
testing its result for truthiness made every visit look like a deep link and
silently killed the intent default. The param is matched against the catalogue
directly.

### The brief is free and the tools are not

The page sat entirely behind `RequirePremium`, so a free student met a locked
door and nothing else. The two halves cost different things: the DIAGNOSIS is
arithmetic over rows they already own — no model call, no chips, no money — and
it is the most convincing argument this app can make for the tools, because it
is about them. The TOOLS are an Anthropic bill. So the page renders for
everybody and the COMPOSER locks, with every card going to /Subscription.

The upgrade strip REPLACES the composer rather than disabling it: a greyed-out
textarea invites somebody to type into a box that will refuse them. The TOOLKIT
locks the same way and is still fully DESCRIBED — a free student reading what
each tool does is the argument for upgrading; a grid of greyed-out rectangles
is not.

This also settled a model that disagreed with the product. `TIER_FREE_CAPS`
granted free accounts 5 `ai_tool` and 5 `ai_chat` uses the page gate made
unspendable — counters that could never move, the previous release's one
recorded open question. Both are gone, so the gate on the page is the only
thing deciding. `RequirePremium` had no other caller and is deleted with it;
three comments naming it were repointed rather than left describing a gate that
no longer exists.

**One copy fix fell out of the same screen:** the composer footer read "daily AI
limits apply per tool", describing the eleven per-feature daily counters
`chips.js` replaced — a line about a limit the student is not subject to.

Draw the brief with `scripts/_floorProbe.jsx?v=tools` (it was `?v=brief` until
the dashboard absorbed it), which renders a loaded account, the LOCKED variant
and an account with nothing measured, because only one of the three can be seen
on a real login at a time. Draw the shelf with
`?v=store`, whose fixture now carries a friend and a shield so the prank
Preview and the held count are drawable at all. **The probe does not follow
`colorScheme`** — the app's theme is a CLASS, so a dark screenshot needs
`documentElement.classList.add("dark")` or it silently renders light twice.

## A CLIPPED QUESTION IS WORSE THAN NO QUESTION

**"In the mistake bank, none of the questions get cut off — it must be fully
displayed. If it's so long, make it collapsible."** The bank already records
this failure once: `question_title` is `clip(question, 60)`, a sixty-character
cut of the question ITSELF, and `extra.mistake.question` was added to hold the
real one for exactly that reason. It then got cut again at every surface that
printed it, in four different ways:

- **The row's label line printed `questionTitle` inside `truncate
  max-w-[16rem]`** — a sixty-character clip, truncated a second time, landing
  mid-word on anything long.
- **The drill header did the same**, beside the subject.
- **The "Sit again" list clamped the question to `line-clamp-2`** — on the one
  list whose whole job is deciding whether to sit a question again, where two
  lines of a four-mark stem is the half that carries no command term.
- **The expanded row did not show the question AT ALL.** It had the criterion,
  the quote and the model answer, and the only trace of what was actually
  asked was the clipped label above it.

`QuestionPanel` is the one printer now and the clips are gone — including both
labels, because `mistakeMeta.question` already falls back to `question_title`,
so the panel always has something and the label was only ever a second, worse
copy.

**IT COLLAPSES, AND EXPANDING GOES TO FULL HEIGHT.** The two failures are
different and both are real: a clipped question cannot be read, and a forty-line
one pushes the exercise it is context FOR off the bottom of the screen — which
is how a question panel ends up clamped and back where it started. A collapse
closes the second without reopening the first. Never an inner scroller: a
scrollbar inside a collapsed box is two cuts where there was one, and the
student still cannot see the whole thing at once.

**That is the opposite call from `SourcePanel`, and the difference is what the
two are FOR.** A stimulus is read WHILE answering, so it has to stay in place
beside the answer box and scrolls at a height. This is context ABOVE a drill, so
it gets out of the way and comes back whole.

**IT MEASURES RATHER THAN COUNTING CHARACTERS.** The obvious threshold is a
character count and it is wrong at both ends, and wrong DIFFERENTLY at each
width: `\frac{\mathrm{d}y}{\mathrm{d}x}` is thirty characters and renders as one
small glyph cluster, and two hundred characters of prose is two lines on a
desktop and five at 390. So the rendered height is compared against the clamp
through a `ResizeObserver` — which also catches KaTeX swapping in its own fonts
after the first paint, and a rotation.

**A QUESTION THAT FITS GROWS NO CONTROL AT ALL** — no button, no fade, no
border change. A toggle over nothing is the single-tab `Tabs` rule, and the
common case is a VCAA stem with its mark allocation, which fits.

**THE FADE IS A MASK, NOT A GRADIENT IN A COLOUR.** The panel is drawn over
`bg-secondary/40` in the drill, a plain card in a list row, and both themes
everywhere, so a gradient with a hard-coded stop is a grey smear on one of them.
A `mask-image` asks nothing about the ground underneath it.

**THE CALLER OWNS THE TYPE** (`textClass`). A list row prints questions small
and bold and the drill's inset prints them at body size; baking one in would
have quietly restyled every row this replaced — a change nobody asked for riding
along with a fix. `COLLAPSED_MAX` is a HEIGHT, so it means the same thing at
either scale.

`mistakeBank.test.mjs` holds three guards, all verified by putting the bug
back: no question or criterion behind a `line-clamp` and no `questionTitle`
printed on the page; the panel does not scroll, does not clamp and does not
threshold on string length; and the question still renders through
`MarkdownMath`. That last one is a REWRITE — it used to scan the 400 characters
around `{meta.question}` and it failed the moment the four printers were unified
behind one component, which is the right failure: a window scan asserts where a
thing is written, and following the component asserts what it does.

Draw it with `scripts/_floorProbe.jsx?v=question`, against the three shapes a
real question comes in — short, LaTeX-heavy, and a multi-part stem — because a
character count would have put the first two in the wrong bucket and a phone
column puts the third one there.

## AI Tools is a DASHBOARD in front of the chat

**"Revert the AI tools to just the chatbot format it was in. But I still think
users need direction."** Both halves, and the second one is why this page has
now been rebuilt three times.

`/AITools` has been a persona dropdown over an empty thread, then a BENCH of
verbs over a "workpiece", then a SCAN that diagnosed a pasted paragraph against
the VCAA conventions and drew the faults on a trace. The last two both replaced
the chat, and **that was the wrong lever every time.** The chat is the right
surface — it streams, it saves, it bills the right feature through
`chatTools.js`, and a conversation is what a student actually wants from an AI
tool. What was wrong was ARRIVING at it, which asks for the two hardest parts of
the job at once: which tool solves this, and what exactly is wrong.

So the chat is back exactly as it was and `ToolsDashboard` is what the page
opens on. **Three blocks, in the order the questions get asked:**

- **WHAT YOUR OWN WORK SAYS** (`ToolBrief`) — counted off rows the page already
  loaded, so every line is checkable, and it LEADS. A dashboard that opens with
  twelve tool cards has put the catalogue first and asked the student to match
  themselves to it, which is the dropdown again with more pixels.
- **YOUR TOOLKIT** — all twelve, grouped by WHEN YOU REACH FOR ONE.
- **PICK UP WHERE YOU LEFT OFF** — the conversations that already save.

**NOTHING HERE CALLS A MODEL AND NOTHING IS STORED.** The cards are arithmetic
(`toolBrief.js`) and the Recent list is a read of rows that exist
(`aiChats.js`). A dashboard that generated its own advice would be a second
answer to a question the cards already answer properly — and the one answer
nobody can check, which is exactly what was deleted from Insights. Asserted as
an absence over all three files.

**ARRIVING COSTS NOTHING, and pressing a tool costs nothing either.** The seed
goes in the COMPOSER rather than being sent — megaUpload's rule that the price
is on screen before it is spent, pointed at the surface that most invites a
second press. Which is also why **the price is NOT on the tool cards**: nothing
on this screen spends a chip, and twelve figures across twelve cards would be
twelve numbers none of which is yet true of anything. The send button already
carries the cost.

### The phase is the map, and it is the only axis a stranger can use

Twelve tools in one grid is the dropdown with more pixels. Sorting them by
relevance would be a ranking nobody can check, on a screen whose other half is
built out of facts they can. Grouping by SUBJECT puts most of the catalogue in
one bucket called "any subject". **When you reach for one** is the only axis a
student can place themselves on without knowing a single tool's name — somebody
with a SAC on Friday knows whether they have written anything yet.

`PHASES` and `TOOL_PHASE` live in `toolLabels.js`, which is the plain-node copy
`chatTools.js` reads back — one list, so a renamed or re-grouped tool moves
everywhere. `toolBrief.test.mjs` asserts every live tool has exactly one phase,
that `TOOL_PHASE` names no tool the catalogue lacks, and that the two lists
describe **the same twelve tools in both directions**: a label with no tool
draws nothing, and a tool with no label reads as the FIRST tool in the list,
because `toolById` falls back rather than returning null. Both render perfectly.

**A band with nothing in it is DROPPED**, and the order is `PHASES`' order
rather than however the catalogue happens to be written — "after you write"
above "before you start" is a map arguing with itself. Each band's heading ends
in **a rule to the end of the row**, the Quizzes-shelf idiom: "After you write"
holds two tools and will never fill three columns, and the rule is what turns
that from a hole into a shelf.

### `study_coach` came back, and the reason it left was about the PAGE

It was cut when the page was rebuilt around faults on one piece of work: there
it was the only tool that did nothing to the thing in front of you. On a
dashboard, "I do not know what to do" is the exact question the first screen is
for. The FEATURE was never touched — that is Ace the companion, a different
surface — so its chip price is still the cheap one, and the test pins that.

`RETIRED_TOOLS` therefore ships EMPTY, and **the mechanism is the point**, the
same posture `DISTRIBUTIONS` takes in examinerReports.js: a conversation saved
against a tool that later leaves the catalogue would reopen quietly labelled
"Math Tutor" — a wrong answer wearing the right label. The test exercises that
path against a fixture so it cannot rot unused, and separately asserts the
shipped map is empty.

### ONE chat-row predicate, and the saved row is MERGED

`chatRows` moved into `aiChats.js` and BOTH the dashboard's Recent list and
`UnifiedChat`'s own sidebar import it. Two copies would let one screen show a
student something the other says they do not have, on two lists of one table.
A row whose `messages` array is empty is not a conversation — a chat opened and
never sent has nothing to reopen — and nor is one with no STUDENT message,
because the preview is their own words.

**A ROW WITH NO TIMESTAMP SORTS LAST AND IS NOT DROPPED.** `Number(null)` is 0,
which is 1970: coerced, an undated local-storage row sinks silently; dropped, a
real conversation is lost over a missing field. The `expiredKeys` rule, pointed
at a list rather than at a delete. Ordering is on `updated_date` first, so a
thread carried on today leads one started last month — which is the whole
promise of the list.

**`onSaved` MERGES, it does not refetch.** `UnifiedChat` persists after every
completed reply, so a save counter in the effect's dependency array would be
five round trips per message to update a list the student cannot currently see.
The row it hands over is the row it just wrote, and `{ ...prev, ...row }` keeps
the stored timestamp an UPDATE does not carry, which is what the list sorts on.

### Two things only the screenshot said

- **A TITLE CUT MID-WORD READS AS A RENDERING FAULT.** The fallback title was
  `ask.slice(0, 70)`, which produced *"…can you walk me t"*. It cuts on a word
  boundary with an ellipsis now — the ellipsis is what says it was cut; without
  one a sentence simply stops. A single unbroken word longer than the limit is
  still cut, or a pasted URL runs the width of the card. Same complaint the
  mistake bank's clipped questions drew, one surface along.
- **"Pick a tool below, or just start typing" POINTED AT A COMPOSER THAT IS NOT
  THERE.** It was written when the brief sat directly above a chat box. On a
  dashboard there is nothing to type into, so the sentence offered a control
  that does not exist — copy cannot be wrong at runtime, so a scan is the only
  thing that catches it. The test refuses the phrase AND asserts the file holds
  no composer to offer.

### What a deep link must still do

`?tool=` goes STRAIGHT to the chat, read in `AITools.jsx` as well as inside
`UnifiedChat` — the page has to know which of two screens to draw and the chat
has to know which tool to open. Every `toolQuery` link in the app builds one
(MistakeBank's repeat rows, SubjectHub's course gap), and landing them on a
dashboard is the half-wired shape this app keeps meeting: the right page, and
the thing it promised to open does not open. Leaving the chat STRIPS the query,
or the way out leads straight back in.

The test checks each chat prop **for a value rather than for its own name** —
its first draft asserted the string was present, and `startConversation={null}`
contains it, so dropping the wiring and keeping the attribute passed. Verified
by putting exactly that back.

### What was deleted

`diagnostic.js`, `diagnosticPrompt.js`, `Readout.jsx`, `ScanIntake.jsx`,
`workpiece.js`, `workpieceSources.js`, `bench.js` and their four tests — with
the `ai_scan` chip price, its `ALREADY_CHEAP` entry and the `SCAN_MODEL` pin in
`server.mjs`, which is the one piece of this that could have been wrong in
DOLLARS rather than in pixels. The test asserts all of it as an absence,
including that nothing on disk imports a module that is gone.

**KEPT: the three tools the scan release added** — `command_term`, `precision`
and `allocation`. They came out of reading `COMMAND_TERMS` and the per-subject
`commonMistakes` list, which had been in the repo for months and only the MARKER
had ever been shown; the revert was of the FORMAT, not of the catalogue.

Draw it with `scripts/_floorProbe.jsx?v=tools`, against the three states a real
login can only show one of at a time: an account with work behind it (cards AND
conversations), a LOCKED free account, and a first-week account with nothing
measured. That last one is the honest common case — every card builder refuses
rather than padding — and a fixture is the only way to see it.

## /AITools is a ROOM, and the page was nineteen identical boxes

**"Make the AI tools dashboard far more aesthetic — I want it to feel high
tech."** The second half was the brief and the first half was a real defect, and
the screenshot is what said so: **every element on the page was the same
object.** The two direction cards, the twelve tools and the three saved
conversations were all one `rounded-2xl border-2 bg-surface` box with a 36px
tinted chip, a bold title, a muted blurb and a chevron. Nineteen of them. So "a
SAC in three days, in your Chemistry" and "Line Memoriser" and "a chat you had
on 1 Oct" carried IDENTICAL weight: nothing led, nothing was told apart, and the
screen read as a list of divs however good the copy on it was.

Two more faults came out of the same render. The brief was capped at
`max-w-2xl` while the toolkit ran full width, so the top of the page was a
narrow column beside a void and then a three-column grid began — **the two
halves never shared a grid.** And the four PHASES, which are the best idea on
the page, were drawn as four identical bold headings with a rule beside each: a
sequence, rendered as a list.

**THREE BLOCKS, THREE SHAPES.** A SIGNAL is a full-measure row leading with the
fact at 15px; an INSTRUMENT is a compact row on fixed columns with its usage
printed on the right; a saved conversation is a row in a divided table. All
three carry a coloured SPINE and that colour is the phase — the idiom Subjects,
the Quizzes shelf and QueueRow already use — and the fixed columns are the
lesson the Ranked board records about what makes a list read as something
somebody designed rather than as a stack of divs.

### It is the SECOND room, and the mechanism is the floor's

`.console` scopes ~12 `--console-*` tokens (index.css) on ONE wrapper
(`Console.jsx`), exactly as `.floor` does for Compete — custom properties
inherit down the tree while `position: fixed` escapes layout rather than the
cascade, so anything opened from inside the room reads the room's ink without
being told which room it is in.

**IT FOLLOWS THE THEME**, which is the floor's own hard-won lesson: a student
who set the app light must not walk into a near-black page halfway through a
navigation. Cool graphite on light, near-black on dark. Focus mode is a
BLACKOUT and stays literal; this is not one.

**THE ACCENT IS THE BRAND GREEN, not a console cyan.** It is already the colour
a student reads as "press this" on every other screen, and a new hue three
degrees from a decision nobody made is the mirror this codebase keeps deleting.
What makes this a different room is the GROUND, the GAUGE and the TYPE. The
floor's three-tokens-per-hue rule applies unchanged: `--console-accent` is the
fill, `--console-accent-ink` is deepened on light because `#58CC02` is about 2:1
on white, and `--console-accent-rgb` is channels, because Tailwind's `/30`
cannot compute alpha from a `var()` holding a whole colour.

**THE TWELVE TOOL GLYPHS KEEP THEIR OWN APP COLOURS**, deliberately. They are a
repeated set and the glyphs are what tell them apart, which is the one case this
app's icon rule keeps them for; re-inking all twelve to one console accent would
delete the differentiation that justifies them existing. What went is the
chevron — the whole card is the button, so an arrow in the corner restated the
affordance twelve times. The lock stays, because a lock is status.

**`--console-rail` EXISTED FOR ONE ELEMENT AND WENT WITH IT.** It was split off
from `--console-line` because a hairline between a white panel and the ground is
read as an EDGE — the fill either side does most of the work, so it can sit at
almost no contrast — while the phase rail was a 1px line ALONE on the ground
with nothing either side, and at the same value it disappeared. That reasoning
was right and the rail is now deleted (below), so the token is too: a scoped
palette carrying a value nothing reads is the same dead weight as a column
nobody writes to.

### ONE LEFT EDGE, and the rail is what cost it

**"Can you make all the lines line up with the box."** Measured rather than
eyeballed, and the number is why the screenshot reads as it does: the heading,
the signal rows and the saved conversations all began at **x = 208**, and the
twelve tool cards began at **244**. Thirty-six pixels, on the one block that
takes two thirds of the page — so the page had two left margins and the bigger
half was the indented one.

The rail is what took them. A 1px line with numbered nodes down the left needs
its own gutter, so every band's content was pushed in to clear it, and nothing
else on the screen was. It was the best idea on the page and it was paying for
itself in the one thing this screen had been rebuilt to get right.

**THE BAND IS ALREADY MARKED BY ITS ROWS.** Every tool in a phase carries that
phase's spine, so a run of four same-coloured spines IS the band — QueueRow's
rule, where the tier is the colour and nothing else has to say so. The rail was
a second, larger statement of a grouping the rows were already making, and the
ordinals were a third. All of it is gone, the heading keeps its rule to the end
of the row, and the content has one left edge: measured at 1280, 1440, 900 and
390, exactly one distinct x per width.

**A COLOUR DASH BEFORE THE HEADING MADE A THIRD EDGE.** The first draft replaced
the rail with a short coloured dash before each band's title, which put the `h3`
at 238 against rows at 208 — reintroducing the fault one element smaller. A
heading that needs a mark to say which band it belongs to is a heading whose
rows are not saying it.

### THE GRID OF CARDS WAS THE GENERATED-APP SHAPE, VERBATIM

**"Think of how to make this seem less AI generated."** This file already names
the shape, about the quiz list: *"an icon in a rounded square, a title, two
pills and three grey stat tiles — and a grid of those is precisely what makes
an app look generated."* The toolkit was that, twelve times, in three columns.

Four things were doing it, and each had a smaller replacement:

- **The twelve tinted glyph plates.** A 28px rounded square behind every icon,
  twelve times in a grid, is the ornament the quiz list was rebuilt to lose. The
  glyph alone, inked in its phase, says the same thing and leaves the row flat.
- **The mono caps.** `WORTH A TOOL TODAY` sat in capitals directly above an `h1`
  reading "Here is what your own work says is worth a tool" — the same words
  twice, the second time shouted, with a count chip over a list two rows long.
  Mono is KEPT where it is doing work (the figures and dates in the tables,
  where `tabular-nums` is the point) and dropped everywhere it was decoration.
- **The uniform blurbs.** Twelve descriptions of 9–11 words each, every one a
  noun phrase, is the fastest tell there is — nothing written by a person comes
  out that even. They are rewritten to the length the thought takes: *"Stuck?
  Start here."* is three words and *"Works it through with you, one hint at a
  time — the answer comes last."* is fifteen. `toolBrief.test.mjs` asserts the
  SPREAD rather than any wording, which is the only part of this a test can
  hold.
- **The three-column grid.** Twelve cards became twelve ROWS — name, blurb and
  usage on fixed columns, the lesson the Ranked board records about what makes a
  list read as designed rather than as a stack of divs.

**COLOUR MEANS PHASE, AND ONLY PHASE.** Each tool used to carry its own accent,
so the brief printed twelve hues while the toolkit organised the same twelve
tools by four others — "Teach It Back" was blue at the top of the page and sat
in a band coloured something else two inches down. `toneForTool` is the one
lookup and the phase owns the colour, so a tool is one colour on the screen.

**AND THE USAGE COLUMN IS COUNTED OFF THEIR OWN CHATS.** A row that says "2
chats · 1 Oct" is the only thing on this screen that could not be printed for
a stranger, which is the same argument the brief makes one block up. `toolUsage`
reads the rows the Recent list already loaded, through the SAME predicate
(`chatRows`), so the tally and the list cannot disagree about what a
conversation is — and it is UNCAPPED, because `RECENT_MAX` is the length of a
list rather than the most anybody has ever used a tool.

**A TOOL NEVER OPENED PRINTS NOTHING, never "0 chats".** A zero row is the
padding every builder in `studyQueue` and `toolBrief` refuses, and on a
first-week account it would be twelve of them. Asserted.

**THE COLUMN IS TWO FIXED CELLS, not a flex row.** With the date dropped when a
row has none, the count slid to the page edge on some rows and sat 50px short on
others — ragged, which is the exact fault the fixed figure columns were adopted
to fix. The date cell is drawn EMPTY instead.

### A CONSOLE IS NARROWER THAN A PAGE

At `max-w-5xl` a signal row was two short sentences and then six hundred pixels
of air before its tool tag, and the instrument grid drew three cards across a
span wide enough for four — a marketing measure on a panel. `max-w-4xl` is where
the rows read as rows and a card still takes a two-line blurb. The HEADING keeps
a measure of its own and the ROWS span the content, so only the prose is narrow,
which reads as typography rather than as somewhere content failed to reach.

**THE LATTICE IS UNIFORM AND COVERS THE ROUTE, which is the whole reason it is
allowed.** `TableGround` was deleted from the dashboard for painting radial
washes and a vignette that stopped partway down and lined up with nothing — a
tinted BAND. This is the opposite: one gauge, edge to edge, on a route that is
entirely the console, so there is no seam for it to fail to line up with. The
gauge is FIXED in px, the lesson `CardBack` records about its own weave: a
lattice in percentages scales with the box, so the same room would be drawn at
two different gauges depending on how much the student had.

**AND IT IS ORIGINATED AT THE CONTENT COLUMN, WHICH IS ARITHMETIC.** Tiled from
the viewport it landed wherever the window happened to be wide — 16px either
side of the content at most widths, which is a grid visibly ignoring the box
drawn on top of it. `--lattice-x: max(16px, calc(50% - 432px))` puts a line on
the content's own left edge at every width, and the right edge comes free:
`max-w-4xl` is 896 and `px-4` is 16, so the content is **864 = 27 × 32**, an
exact number of cells. The padding and the measure therefore cannot be changed
independently of the gauge, and `consoleInk.test.mjs` does that division rather
than trusting it — it reads the three numbers out of the component and the
stylesheet and asserts the offset, the floor and the remainder. The vertical
rhythm follows: `py-8 sm:py-16` is 32 and 64, whole cells both.

**NOTHING HERE INVENTS A NUMBER.** A console is the most tempting place in the
app to print "SYSTEM READY · 94%", and a figure with nothing behind it teaches a
student that none of the numbers here are real — the refusal `closingFacts`
makes on the first-run screen. The one count printed is `cards.length`, which is
the length of the list directly beneath it. Asserted, along with the absence of
any model call: the cards stay arithmetic.

**AND THE CHAT IS UNTOUCHED.** The page has now been rebuilt three times and
twice the lever was wrong — the bench and the scan both REPLACED the chat. The
chat streams, saves and bills the right feature; what was wrong was arriving at
it. The console is the lobby.

### Two guards, and the second one was a rename going red

`consoleInk.test.mjs` is `floorInk`'s sibling and holds the same four silent
failures — a misspelled token resolves to nothing, a token outside `.console` is
blank, the class going missing blanks all of them at once, and a raw hex cannot
follow the theme — plus the one specific to this room: **an app GROUND or INK
token surviving inside it.** `bg-surface`, `bg-background` and
`text-muted-foreground` are the warm-cream tokens, so one left behind is a cream
patch in a graphite room. `AITools.jsx` wrapped the whole dashboard in
`bg-background`, which showed wherever the console was shorter than the
viewport; `Console` owns its ground and the wrapper is gone. All thirteen checks
were verified by putting the bug back.

**`toolBrief.test.mjs` PINNED A COMPONENT'S NAME and went red for it.** It
asserted `<RecentRow`, so turning the saved conversations into a table rather
than three more cards failed the suite — a rename, with the behaviour identical.
That is the `xpRates` mind-map lesson a release later, and the cost of not
fixing it is worse than a red suite: the obvious way to green is to put the old
name back. It asserts the PROPERTY now — the list is iterated, and reopening is
wired — and both halves were verified by breaking each.

### THE SAME LESSON THREE MORE TIMES, AND ONE NEW ONE

Deleting the rail turned the suite red in four places, and **not one of them was
a behaviour that broke.** Each was a guard that had written down a MECHANISM:

- **Three `consoleInk` checks pinned the rail itself** — the connector stopping
  at the last node, the `padStart`ed ordinals, `--console-rail` being distinct
  from `--console-line`. All three described how the bands were grouped. The
  property they were protecting is **one left edge**, which is now what is
  asserted: the scan refuses `pl-`/`px-`/`pr-` on the bands, exempting the row's
  own inner padding by name.
- **The `--console-*` token floor was a second copy of the palette.** It
  asserted `>= 14`, so retiring one token failed a check about counting. A
  number that has to be edited whenever the palette changes is the mirror this
  codebase keeps deleting; it is a floor at 12 with a note saying why it is not
  tighter.
- **`toolBrief.test.mjs` pinned an exact import LINE** — `import { recentChats }
  from "@/lib/aiChats"` — so adding `toolUsage` beside it broke a test about
  nothing. That is the THIRD name-pinned assertion in two releases, after
  `<RecentRow` above and `xpRates`' wall clock. It matches the name inside the
  braces now.

**AND A SINGLE-ITEM INJECTION CANNOT PROVE A SET-LEVEL GUARD.** Two of the
thirteen injections did not bite, and both were the blurb-cadence check: editing
ONE blurb cannot flatten a spread computed over twelve, so the guard was right
not to fire and the injection was testing the wrong thing. Rewriting all twelve
to seven-word fragments bit immediately. Checking a property of a SET means
breaking the set.

Draw it with `scripts/_floorProbe.jsx?v=tools`, in BOTH themes, and at 390. The
probe does not follow `colorScheme`, so a dark screenshot needs
`documentElement.classList.add("dark")` or it silently renders light twice.

## The lobby is deleted. The chat IS /AITools

**"Revert the AI tools back to the chatbot format, but brainstorm how to make
it more aesthetic, more effective and user friendly."**

Five shapes now: a persona dropdown over an empty thread, a BENCH of verbs over
a workpiece, a SCAN that diagnosed a pasted paragraph, a DASHBOARD in front of
the chat, and this. **Four of the five put something in front of the chat or in
place of it, and the chat outlasted all four.** The section above argued the
lever was wrong when the bench and the scan REPLACED it, and then built a lobby
— which is the same lever at lower force: a screen a student has to get through
before reaching the thing that works.

**WHAT THE LOBBY WAS FOR WAS REAL AND IS KEPT.** A blank box does ask for the
two hardest parts of the job at once. The answer is not a screen before the
chat, it is the chat's own EMPTY STATE — which is where every chatbot worth
copying puts it, and which costs no navigation at all because it is already
where the student is typing.

`ChatWelcome` is that empty state and it carries everything the dashboard had:

- **The direction cards became suggestion chips.** `toolBrief.js` is untouched —
  the arithmetic, the refusals and the `Number(null)` guards are all still its
  own. A chip prints the FACT then the OFFER, separately and in that order, for
  the reason the dashboard's rows did: the fact is the half a student checks us
  on, and collapsed into one sentence the checkable half stops being checkable.
  ChatGPT's starter chips are written by its authors and are the same for
  everybody; these are counted off rows this student owns, which is the one
  thing on the screen a generic chatbot cannot print.
- **The twelve tools stayed grouped by WHEN YOU REACH FOR ONE.** `PHASES` is
  still the only axis a student can place themselves on without knowing a
  single tool's name.
- **The room survived.** `.console` scopes the graphite palette and the chat
  renders INSIDE it now rather than beside it.

**THE PAGE COUNTS AND THE CHAT DRAWS.** The page was already reading five
tables for the dashboard; it keeps doing that and hands the result down as
props. A second read inside the chat would be five more round trips before the
composer painted, for rows already in memory.

### Sixty tokens, and every one of them fails quietly

The chat was a themed app screen and is now inside a scoped room, so every
`bg-surface`, `text-muted-foreground` and `border-border` in it had to become a
`--console-*`. Sixty occurrences in one file. **None of them throws and none of
them is blank** — an app ink inside the console is perfectly legible, just
cream, so the failure is a warm patch in a graphite page that renders correctly
and is simply the wrong colour. `consoleInk.test.mjs`'s `ROOM` list is what
makes that a red suite rather than a screenshot somebody eventually takes, and
the list now names the chat.

**THE LATTICE WAS ORIGINED ON THE WRONG BOX, and the division is what said so.**
It is pinned to the column the content is SET IN, and when the dashboard went
that column changed twice in one sitting: from the dashboard's `max-w-4xl`, to
the chat's outer `max-w-7xl` shell (which I pointed it at first, and which
nothing on the page is aligned to — it put a line 16px from the viewport edge
while every heading and row sat in a 768px column centred inside it, half a cell
out), to the welcome's own `max-w-3xl`. **736 = 23 × 32**, so a line lands on
both edges. The measure and its padding are deliberately on ONE element: split
across two, the gutter stops being part of the column and the arithmetic
silently stops being true.

### Four affordances, and the first one simply did not exist

- **Copy on every message.** Zero of them before this — the single most-used
  control in any chat app. `navigator.clipboard` is unavailable on an insecure
  origin and throws when the document is not focused, so a failure is REPORTED;
  a tick that never appears reads as a dead button.
- **Regenerate the last reply**, and **edit and resend** a message. Both are the
  SAME `send()`, which now takes an explicit prompt and history — a second copy
  of that function would carry the artifact branch, the file re-attachment, the
  streaming loop and the save, and is how one path quietly stops attaching
  documents. A regenerate never eats a typed draft (the composer is only cleared
  when the send came from it), and an edit says the replies after it are
  replaced BEFORE the press rather than after.
- **Search the history**, on the title and the tool's name only. The rows are
  loaded so it could search message bodies, and a hit buried in turn nine would
  show a title that does not contain the word — a result nobody can see the
  reason for. (It appeared only past `HISTORY_SEARCH_AT`; since the full-bleed
  rebuild below it shows whenever there is any history, and matches the subject
  too, because the row prints it.) A query that matches nothing SAYS SO: an empty drawer reads as "you have no
  chats", which is a different and much more alarming claim.

**A USER MESSAGE IS NO LONGER A BRAND SLAB.** Every one was `tool.accentSolid`
with a hard-coded `text-white` — a saturated fill per turn, and an ink that
cannot follow a theme. It is the room's quiet panel with ordinary ink now;
alignment and the assistant's glyph are what separate the two speakers, which
is what ChatGPT and Claude both do. **Colour still means the TOOL in the
thread** — there it says who is speaking — and means the PHASE in the welcome,
which lists all twelve at once. One device, one meaning per screen.

### The guards moved with the files, and six "passed" against a broken build

`ToolsDashboard.jsx` and `ToolBrief.jsx` are deleted, so every assertion
pinned to them had to be repointed rather than dropped — a guard deleted with
its subject takes the property with it. Two were narrowed on the way, both
because the old form was a false positive waiting:

- **`pr-` CANNOT MOVE A LEFT EDGE.** The one-left-edge scan matched `p[lxr]`
  and would have reported a row's own right padding as the fault, whose obvious
  fix is deleting good padding.
- **The phase-colour rule is scoped to the WELCOME.** Applied to the whole room
  it would refuse the thread's accent, which is correct there.

**AND SIX INJECTIONS REPORTED "SILENT" AGAINST A GUARD THAT WAS FINE.**
`consoleInk.test.mjs` prints `FAIL` and continues; `toolBrief.test.mjs` uses a
bare `ok()` that THROWS. A sweep grepping for `^FAIL` sees nothing from the
second and calls every assertion in it vacuous. The sweep checks the exit code
as well now. That is the injection-harness twin of the lesson this file keeps
recording about scans: **a sweep that cannot observe the failure proves
nothing**, and it fails in the direction that quietly deletes guards.

## The chat is full-bleed, and a phone can use it

**"Make the AI tools as aesthetic as possible, more user friendly, effective and
premium."** The chat stayed the page — the section above records four shapes
that put something in front of it and lost — and everything else about how it
behaves was rebuilt around it. The decisions that can be wrong without anything
throwing are pure functions in `src/lib/chatModel.js`; `chatModel.test.mjs`
holds them and scans the screen for the rest (34 injections, every one biting).

**IT WAS A PANEL IN A ROOM.** A rounded, bordered card with its own rail, set
inside a padded lattice page, so the grid showed only in the margins and lined
up with nothing. History is the page's left edge now and the conversation fills
the rest. **The lattice moved INTO the welcome** — the box the content column is
centred in, which is the only place `--lattice-x`'s `50%` means the column's
half-width — and it goes when a conversation starts, because a thread is read.
`Console` lost its `isolate` with it: the stacking context existed for the
lattice's `-z-10`, and kept the phone history drawer UNDER the app's own nav.

**THINGS A PHONE COULD NOT DO, OR SAW WRONG:**

- **Copy, Edit and Try again were `opacity-0` until hovered** — never, on touch —
  and so was deleting a chat. `HOVER_REVEAL` scopes every reveal to
  `[@media(hover:hover)]`; a bare `group-hover` cannot tell a phone from a
  laptop. The latest reply's controls are always shown, on every device.
- **Ace's launcher stood on the send button.** The page is itself a chatbot, so
  it claims the stage as `"chat"` and draws no Ace at all — ranked over the buddy
  and the launcher, under a celebration and the first minutes.
- **The option chips ran off the right edge** and the header's three buttons
  wrapped to two lines each, leaving about a third of the screen for the
  conversation. One header row now, and the options live behind one chip.

**ONE TOOL PICKER** (`ToolPalette`). There were three: a dropdown in the
composer (flat, no blurbs, and DISABLED once a chat began — the one moment
somebody notices they picked the wrong tool), the twelve rows, and a big icon at
the top. The tool chip opens a searchable palette grouped by phase, and typing
`/` at the start of a message opens the same panel with the composer as its
search box (`slashQuery`: "1/2" and "and/or" are messages, not commands).
**Picking a tool mid-chat starts a new chat, and the palette says so above the
list before the choice.** It is positioned against the composer, NOT portalled:
the room's tokens are declared on `.console`, and a Radix popover renders under
`<body>` where every `--console-*` is blank — which is why the old dropdown was
cream. `consoleInk.test.mjs` refuses a portalling primitive in the room.

**THE SUBJECT AND THE STRAND WERE TWO CONTROLS FOR ONE FACT** — "No subject"
beside a strand reading "Mathematical Methods", with the prompt letting the
strand win silently. `strandFor` makes a maths subject set the strand, and the
strand row is drawn only when no maths subject decides it. Subject and options
sit behind one setup chip (`ComposerSetup`) whose label is the subject plus only
the settings moved off their default.

**A FRESH CHAT OPENED ON MATH TUTOR FOR EVERYBODY**, because it is
`CHAT_TOOLS[0]`. `openingTool` states the order instead: a reopened
conversation, a link, today's intent, the tool used last, then Study Coach. Every
candidate is checked against the catalogue first — `toolById` falls back to the
first tool, so trusting it makes every stale link look valid. The page computes
it from rows it already loaded so the first paint is right.

**HISTORY IS BY DATE** (`historyGroups`): Today, Yesterday, Last 7 days,
Earlier, on LOCAL days through `dayKey`, newest first on the last touch. "Last 7
days", never "This week" — two weeks on two screens has shipped here once. An
undated row is kept and goes last. Search is shown whenever there is history,
and matches what the row shows: title, tool, subject — never a reply. **Delete
asks once**: the first press arms "Delete?", the second deletes, and it disarms
itself. Titles are cut on a word (`clipTitle`), not sliced at sixty.

**THE PRICE IS ON SCREEN BEFORE IT IS SPENT.** The footer said each send
"spends from this week's chips" and named no number, while the tools cost 8 or
15. The price sits by the send button (in words under the composer on a phone),
and the count left moves with what this session spent. **Follow-up chips**
(`FOLLOW_UPS`) are a fixed list per tool in the STUDENT's voice, because a tap
SENDS — and so the row prints its price first. They are never generated, and
never offered under a failed reply. Every other seed on this page still goes in
the composer unsent.

**SMALLER, AND EACH WAS A REAL FAULT:** the thread used to `scrollIntoView` on
every token, dragging a student who had scrolled up back down twenty times a
second — it follows only at the bottom now, a `ResizeObserver` follows KaTeX and
the follow-up row that land after the last change, and a "Latest" button appears
otherwise. A file DROPPED anywhere is always taken, because a drop the page does
not prevent replaces the app with the file. Photos go through `acceptFiles` like
every other upload surface. A locked tool row goes to /Subscription rather than
changing a composer that is not on screen. And the upgrade panel said "what is
above" about suggestions that are below it.

Draw it with the network-level harness against `/AITools` (welcome, thread,
palette, `/`, setup, locked, empty, the phone drawer), in both themes and at
390 with touch emulation — `isMobile` is what makes `(hover: hover)` false, and
without it the touch fix cannot be seen at all.

## The setup screens asked for one paper and offered one mark

**"Make the quiz set-up more comprehensive, to build quizzes that are more
diverse and more effective. Like when it asks marks per short answer, it should
be flexible, not just one option per quiz. Maybe add some sliders. Also for the
active recall and blurting set-up."**

### ONE FIGURE FOR A WHOLE PAPER IS THE `q.marks || 5` BUG, ASKED FOR

The generator offered **Marks per Short Answer: 3 / 5 / 8** — one allocation for
every written question on the paper. That is the same shape this file already
records fixing three times in the MARKING half, where a hand-rolled
`q.type === "mcq" ? 1 : (q.marks || 5)` read 5 for a question worth nine: a
single number standing in for a paper. It matters more here than there, because
**marks are the currency** — a score is a percentage of marks AVAILABLE — so a
flat 5 made a one-line definition count exactly what a four-mark explain
counted, and no real paper has ever been set that way.

`mark_lo`/`mark_hi` is a RANGE (`src/lib/quizSetup.js`) and the generator is
told to vary inside it. **Nothing downstream had to change**: the player, the
marker, `questionMark` and `normaliseQuestion` have read a per-question
allocation the whole time — the dialog was the one place pretending there was
only one. Both handles on one value still works, because a control that cannot
express the setting it replaced is a downgrade.

**`markRule` asks for a SPREAD and weights it.** A model handed "2 to 6" with no
further instruction returns a uniform scatter, and one told "average 4" writes
twelve four-mark questions. It names both ends, says more questions sit at the
low end than the high, and states the thing that makes an allocation real: the
model answer has to hold exactly that many creditable points, because *a 6-mark
answer is not a 2-mark answer written at greater length*.

### A TOTAL THAT CANNOT BE KNOWN IS NEVER PRINTED AS ONE NUMBER

The old preview was a bullet list that appeared only once a file was attached
AND a subject typed, so **the two figures a student actually sits against — the
total marks and the time — were never on screen while they were choosing.** The
footer prints them now, and the footer never scrolls away.

With allocations varying, the total is a RANGE, and `paperShape` returns both
ends: every written question lands inside [lo, hi], so the paper cannot fall
outside them. Printing a midpoint as "38 marks" over a 44-mark paper is the
invented figure `closingFacts` refuses on the first-run screen and the console
refuses on its own lattice. `varied` is what the strip reads to choose between
"38 marks" and "17–37 marks"; when both handles sit on one value the two ends
are equal and it reads as one number, because then it IS one.

The time is a RULE rather than a range — `MINUTES_PER_MARK` is VCAA's own rough
working rate and the strip PRINTS it ("at 1.5 min a mark"), so a student can
multiply it out and check us. That is the `xpRates` lesson: a published figure
nobody can verify is decoration.

### "MIXED" WAS A HARD-CODED 0.6 IN TWO PLACES AND A QUESTION NOBODY WAS ASKED

`Math.ceil(num_questions * 0.6)` lived inside the prompt string AND was restated
in the preview — two copies of a number the student never chose and could not
move. It is a slider now and `splitFor` is the only place it is applied, so the
counts in the prompt and the counts under the button come off one call. A mixed
paper also always holds at least one of each: 95% of two questions is two, which
is the control saying "mixed" and the paper arriving all multiple choice.

### THE COMMAND TERMS WERE IN THE REPO AND THE GENERATOR HAD NEVER SEEN THEM

`subjectExaminerPrompts.js` carries the VCAA command-term table and six surfaces
import it. The thing that WRITES the questions was not one of them — **the exact
gap that was closed on the MARKER one release ago, still open one file over.**
So a student could not ask for "explain and evaluate" rather than "define and
state", which is most of the difference between a paper that stretches them and
a paper that does not.

The table was PROSE, so offering it as a control meant typing fifteen terms out
a second time. `COMMAND_TERMS` is the data now and `COMMAND_TERMS_BLOCK` is
derived from it: the string every examiner prompt sends is **character-for-
character what it always was**, verified by diffing a built prompt either side
of the change. `commandTermRule` drops an unknown id rather than passing a bare
word through to a model, and it ASKS rather than forces — a paper made only of
"evaluate" is not a paper. Capped at `TERM_MAX`, because leaning on all fifteen
is no emphasis at all.

### THE STIMULUS TOGGLE MAY NEVER TURN THE STIMULUS *RULE* OFF

`STIMULUS_RULE` exists because the app once asked about Source B, never showed
it, and then **marked the student down for the gap**. A checkbox reading
"include source material" is one careless edit from gating that rule behind it
and reopening the whole failure. So `stimulusAsk` only ever ADDS a request, it
repeats the refusal rather than relaxing it ("still never invent a source"), and
the test asserts that EVERY `${STIMULUS_RULE}` in Quizzes.jsx is a bare
interpolation alone on its line — which matters, because the rule is
interpolated into two prompts and the first draft of that check stopped at the
first match and passed with the reshuffle one wrapped in a ternary.

### SIX DROPDOWNS ARE A FORM, AND THE SAME ROW WAS WRITTEN TWICE ELSEWHERE

A dropdown hides its options until you open it, so for a closed set of three or
four it is strictly worse than a row that shows all of them — and six of them
stacked is the "grid of those is precisely what makes an app look generated"
shape this file already names about the old quiz list. Meanwhile Active Recall
had a hand-rolled `[4, 6, 8, 12]` row and Blurting had the same button for
`[5, 10, 15, 20]`: one control, two copies, and the richest setup screen in the
app had neither.

`src/components/shared/SetupControls.jsx` is the one set — `Field`, `Segmented`,
`StepSlider`, `RangeSlider`, `ChipToggle` — and all three screens draw it. The
subject picker keeps its `<Select>`, because that list is long.

- **A SLIDER PRINTS ITS VALUE ON THE LABEL ROW**, never under the track: the
  value is what is being set, so it sits at full weight where the eye already
  is. It is also what makes the two-handle range readable — "2 to 6 marks" is a
  sentence; two numbers floating under two handles is a puzzle.
- **A SEGMENTED ROW PRINTS NOTHING**, because which cell is lit already says it.
  The question-count field briefly carried both and printed "6" beside a row
  with 6 highlighted.
- **`ui/slider.jsx` RENDERED ONE THUMB WHATEVER IT WAS HANDED.** The shadcn
  default has a single `<Thumb>`, so a two-value range drew one handle and the
  second end could never be dragged — it renders perfectly and is simply the
  wrong control. It maps over the value now. It had zero consumers, which is why
  fixing it was safe and why adding a second slider beside it would have been
  the mirror this codebase keeps deleting.
- **`tone` is a NAMED PRESET** (`AceShuffle`'s ink rule): track, fill and thumbs
  are one decision, and splitting them across three props is how half of it gets
  made.

**FOUR CELLS OF WORDS DO NOT FIT A PHONE, and only the screenshot said so.** At
390 a four-option row gives each cell about 75px, and "Written", "Extended",
"Standard" and "Revision" all came back **clipped mid-word** — which reads as a
rendering fault rather than a choice, the same complaint the mistake bank's cut
questions drew. Shortening the labels would make the control cryptic, so the ROW
wraps: two columns below `sm`, one row from `sm` up, and only for four or more
(three in a 2-up grid leaves an orphan). Difficulty and Style also came OUT of a
two-column row for the same reason — side by side, Style's four cells got a
quarter of half a dialog, about 55px of text each, and clipped at `sm` too.

### `QuizSetupFields` EXISTS SO THE CONTROLS CAN BE LOOKED AT

They were 200 lines inline in a 2,200-line auth-gated page, so the one thing
that settles a layout — opening it — needed a login. As a component,
`scripts/_floorProbe.jsx?v=quizsetup` mounts the REAL `PaperFields` /
`EmphasisFields` with the real `paperShape` behind them and the footer strip
drawn underneath, at both themes and at 390. Two exports rather than one,
because the two blocks answer different questions: everything in `PaperFields`
changes the arithmetic under the button, and everything in `EmphasisFields`
changes the PROMPT and nothing else.

`DEFAULT_AI_SETTINGS` is also one literal now. It was written out three times —
initial state, the reset after a generate, the reset on close — so a field added
to one was a field the other two silently dropped, two feet from the control
that sets it.

### Active Recall: a depth the schema had declared and nothing ever set

- **`difficulty: basic|intermediate|advanced` has been in the generation schema
  since this file was written and nothing in the app ever set it.** The model
  picked for itself and a student who wanted stretching had no way to ask —
  "collect nothing you don't use", inverted, for the sixth recorded time. It is
  a control now and reaches the prompt as a BRIEF rather than an adjective:
  "make it harder" moves a model's wording and not its demand, so each level
  names the behaviour the question has to require.
- **THE COUNT NEVER REACHED THE GENERATOR AT ALL.** The prompt asked for "8-12
  active recall questions" whatever the student had picked, and the result was
  sliced afterwards — so choosing 4 paid for twelve and choosing 12 could come
  back with eight.
- **THREE MINUTES A QUESTION WAS WRITTEN DOWN TWICE** — as `* 180` where the
  session clock is set and as `* 3` in the estimate under the buttons. Two
  copies of one number, neither of which anybody could change. `pace` is the one
  number and both read it.

### Blurting: what to write, and how hard it is marked

A blurt was always "everything on the topic, marked one way", and both halves
are real choices the technique is better for making. The marking prompt already
asked "can the student EXPLAIN relationships, not just STATE facts?" without
ever being told which the student was going for.

`focus` picks the lens — everything / the links / key terms / evidence — and it
is what the WRITING screen asks for as well as what the marking weighs, because
a student told to brain-dump everything and then marked on evidence has been
graded on a question nobody asked them.

**STRICTNESS IS RECORDED WITH THE RESULT.** The completeness percentage is the
figure this screen is built around, and a percentage marked three ways that does
not say which is three numbers a student cannot compare — the "two surfaces, one
question" failure, inside a single panel. The feedback carries `marked_at` and
the panel prints it beside the "marked against" line that is already there for
exactly the same reason. **No level goes soft on the gaps**: every one still
names what was missed, or the gentle setting becomes a screen telling a student
they are fine.

One thing fell out by accident: the writing screen said *"Don't stop, don't look
at notes"* — a banned word, twice, on a screen in the product.

### The guards, and the one that passed with the bug in

`quizSetup.test.mjs` is 30 checks and **21 of 22 injections bit on the first
pass.** The one that did not is the one that mattered most: the stimulus check
matched a bare `${STIMULUS_RULE}` anywhere in the file, and the rule is
interpolated TWICE, so wrapping the second one in a ternary left the first to
satisfy the regex. It walks every line carrying the name now and requires each
to be the bare interpolation. That is the "a scan that matches somewhere in a
large span is not a scan" lesson for the fourth time, and the only way to find
it was to break the second site specifically.

**And `git checkout --` is not an undo in a session with new files.** The first
injection sweep restored each file with `git checkout`, which reverted
`Quizzes.jsx` to HEAD and took every edit of this release with it — then crashed
on `quizSetup.js`, which git had never heard of, leaving one injected line
behind in it. Snapshot the files to a scratch copy and restore from that; the
test suite then catches the leftover, which it did.

## Four screens that each asked something twice, or said nothing at all

**"Never have it ask for age twice. Also the subscription animation clashes
with dark mode... make the animation cooler and feel more rewarding. Also when
choosing question types in quizzes have them be able to select multiple and
then the ratio. Also on the onboarding when Ace asks what we are doing, he
talks way too quickly and the bubble disappears and still has no direction."**

Four reports, four different screens, and three of them are the same shape:
**the app had the answer already and asked anyway, or had the thing already and
drew it blank.**

### THE AGE WAS ASKED TWICE BECAUSE THE TWO ASKS WERE BUILT FOR DIFFERENT PEOPLE

`AgeGate`'s own header says why it exists: a step in the signup wizard only
ever catches NEW accounts, and there are ~130 existing ones the published
policies were already making promises about. That reasoning is correct and it
is exactly what produced the bug — the gate was written to cover everybody
INCLUDING the people the wizard had just asked, because nothing connected the
two. A new student answered in the wizard and then met a blocking modal asking
for the same date.

**THE FIX IS ONE CONTROL AND ONE STORED ANSWER, NOT ONE SCREEN.** Both asks
have to stay: delete the wizard step and new accounts meet a modal on their
first screen, delete the gate and the existing ~130 are never asked at all.
What was missing was that **the gate renders on an UNKNOWN band**, so a wizard
that writes `date_of_birth` closes the gate by making the band known. The
wizard was not writing it.

`AgeAnswer` is the shared control — the field, `ageAnswerReady`,
`ageAnswerPatch` and `ageAnswerHint` — and both screens import it. Two copies
of a legal-facing field is the mirror this codebase keeps deleting, and the
copy that drifted would be the one that stops asking for consent. The gate
keeps its own framing and its own refusal; only the question is shared.

**`ageExtra` RETURNS `{}` WITH NO ANSWER, never a patch full of `undefined`.**
Spreading the second into the profile would blank a date already on file and
reopen the gate for somebody who had answered — the ask-twice bug coming back
through the write rather than through the screen.

`compliance.test.mjs` holds all three, and **the first draft of the shared-
control check was vacuous**: it matched the bare name `ageAnswerReady`, which
the `import { ageAnswerReady, … }` line satisfies on its own, so replacing the
call with a hand-rolled test left the guard green. It requires the CALL now.
That is this file's own "a scan that matches somewhere in a large span is not a
scan" rule, met again and found only by injection.

### THE ACE ON THE PAYMENT SCREEN PRINTED BLANK, IN BOTH THEMES

The old screen was a `CheckCircle` scaling in over `from-green-50 via-blue-50
to-purple-50` — three literal light palettes, so in the dark it was bright
slabs on a near-black page, the failure /Paywall already records. It is on
tokens now and `PremiumReveal` makes the moment out of the vocabulary the app
already owns: Ace deals three backs and the middle one turns over as the ace of
spades, which `cardIdentity` has always reserved for something earned.

**AND THE ACE CAME OUT INVISIBLE, which only a screenshot said.** Two causes,
both of them a default:

- **`PlayingCard`'s middle is `watermark` unless you ask for `pips`** — one
  ghost suit at 3.5%. So the one card the headline is about printed as empty
  stock. `pips` is what prints the real centred mark, and it inks
  `fill-foreground`, so it reads near-black on light and near-white on dark
  with nothing to configure.
- **Card stock is `--surface` and so is the panel it was dealt onto.** All
  three cards were drawn in the colour of the thing behind them: white on white
  in the light, a black hole between two bright green backs in the dark. The
  deal sits in a recessed well now, which is the inset-well idiom SourcePanel
  already uses, and it separates them in both themes with one token.

`tone` was the wrong lever and was tried first — it only ever tints the printed
frame, which is why the fix produced a card with a green outline and nothing
inside it.

**AND IT IS NOT SNATCHED AWAY.** The old page hard-redirected after 2,500ms,
which is less than the reveal takes to play — a celebration cut off mid-deal.
Leaving is the student's tap, with a long fallback so an abandoned tab still
lands somewhere. `premiumReveal.test.mjs` pins the fallback at a floor rather
than a number, because the bug is specifically a timer SHORTER than the
animation it interrupts.

### A QUESTION TYPE WAS ONE CHOICE WHERE A PAPER HAS THREE

The generator offered multiple choice OR short answer OR extended response, one
per paper — the same shape as the flat `marks_per_short` the release before
this one deleted, and wrong for the same reason: **no real paper is set that
way.** `kinds` is a multi-select and `counts` is how many of each.

**THE LAST KIND TAKES THE REMAINDER, and that is what makes the control
honest.** `allocate` gives every picked kind its stored count except the last,
which gets whatever is left, so the per-kind numbers ALWAYS add up to the total
the slider above them says. The alternative — three independent steppers and a
total that disagrees with them — is the "two surfaces answer one question" bug
built on purpose. `maxFor` is what stops a stepper pushing the remainder below
one, and the remainder row prints as plain text rather than a disabled stepper,
because a control that cannot be moved is not a control.

The prompt emits **exact counts per kind** (`EXACTLY 6 multiple choice…`) rather
than a ratio, and the footer strip states the same three numbers it was built
from, so what the student read is what the generator was asked for.

### HE TALKED TOO QUICKLY, THE BUBBLE EMPTIED, AND ONE BEAT SAID NOTHING

Three faults with one visible symptom, and none of them throws.

- **`AnimatePresence mode="wait"` FADES THE OLD CHILD FULLY OUT BEFORE THE NEW
  ONE STARTS**, so between two beats the bubble genuinely held nothing — on the
  screen that is in the middle of asking somebody a question. `AceSay` replaces
  it and carries **no exit**, so a beat change swaps the content in place.
- **The lines arrived as one block.** `AceLine` staggers them, slow enough to
  read and short enough that four are on screen inside half a second. A
  typewriter would be worse: a character-by-character reveal of a paragraph on
  a phone is slower than reading it and cannot be skipped. Reduced motion
  arrives WHOLE rather than slowly — somebody who asked for less motion is not
  asking to be made to wait.
- **NOTHING AUTO-DISMISSES A BEAT.** A timer added here later would look like a
  kindness and is not: the student is being asked a question, and a question
  that times out has no answer.

**AND THE "NO DIRECTION" HALF WAS LITERAL.** Every beat has a lead line saying
what to do — except the one that asks what is going wrong, which went from a
heading straight to three buttons. So the single beat whose options are
deliberately vague (they are the STUDENT's words, never ours) was also the only
one with nothing saying how to choose between them or what choosing bought
them. It now says there is no wrong answer and names what the pick decides.
Copy cannot be wrong at runtime, so a scan is the only thing that catches it.

**`aceStage.test.mjs` HIT THE BRACE-WALK TRAP AGAIN.** The no-exit check walked
from the first `{` after `export function AceSay` — which is the DESTRUCTURED
PARAMETER, so it opened and closed on the parameter list and never read the
body at all. The guard passed with an `exit` sitting in it. That is exactly
what `xpRates.test.mjs` records about its own calculators; it counts from after
the signature's closing paren now. Found by injection, which is the only way
any of this is found: **of thirteen new assertions, four passed with the bug in
place on the first attempt**, and two of those four were the guard's fault
rather than the injection's.

## A canvas is not a clock

**The first wiring timed the session from when the map was OPENED**, clamped at
four hours. That is the shape every other technique on the Study page takes and
it is the wrong shape for this one: the other six have a definite START — a
student presses a timer, begins a recall session, submits a blurt — and a canvas
is simply open. So the honest reading of a tab left up overnight was 240 minutes
of study, and the only thing bounding it was that **`mind_map` had no
`DAILY_CAPS` entry at all** and silently inherited the 500 default — five times
blurting's and more than a full day of quizzing, which was an accident rather
than a number anybody chose. It is 120 now, the same as Active Recall: thirty
genuine minutes of mapping, which is what a sitting on this is.

**IT DISCOUNTS THE CLAIM; IT DOES NOT ACCUSE ANYBODY.** `integrity.js`'s rule,
and the only version of this that can be wrong occasionally without doing harm.
A student who maps for twenty minutes notices none of it. A student who leaves
the tab open finds the time was not worth anything — a different statement from
being told they cheated, and the only one of the two this app is entitled to
make.

**TWO RULES, AND THEY CLOSE DIFFERENT HOLES** (`src/lib/mindmapXp.js`):

- **ACTIVE MINUTES.** A minute counts only if an EDIT landed in it, bucketed so
  a burst of six is one minute rather than six. `edit()` in MindMaps.jsx is the
  SINGLE mutation path — every node, rename, link, note and cross-link goes
  through it — so the stamp is one line and cannot be routed around by the next
  feature somebody adds to the canvas.
- **A GROWTH FLOOR.** Active minutes alone still pay a student nudging one node
  once a minute, so a sitting pays nothing unless the map actually GREW.
  `contentWeight` is deliberately broader than the node count — a note and a
  labelled connection each count, because a session spent annotating and
  marking what is shaky is real mapping work and would otherwise score a flat
  zero. **Only MOVING and DELETING fail to move it**, which is exactly the case
  the floor means to refuse: twenty minutes of reorganising a map while adding
  nothing to it.

**NEITHER IS A NEW CURRENCY.** The payout is still `calcStudySessionXP` at the
published 4 XP a minute; these decide how many of the minutes were real, which
is the same job `calcFocusTimerXP`'s idle discount already does for the
pomodoro, reached from the other direction. Nothing had to be published, and
`xpRates.js` names mind maps in the study row rather than growing one.

**THE DECISION IS A PURE FUNCTION BECAUSE IT PAYS.** `expiredKeys` and
`pageIndices` record the same reasoning: a payout taken inside a handler cannot
be checked until it has already paid the wrong number. `sessionPayout` returns a
REASON on every refusal — `idle`, `too_small`, `no_growth` — so the caller can
say which, rather than silently writing nothing, and **every floor is written as
a comparison rather than a truthiness test**, because `Number(null) === 0` would
pay a sitting with nothing in it. That trap is now in its ninth module.

**CLOSING A SITTING RESETS IT, which is what lets there be two boundaries.** A
session banks on the AI gap check AND on leaving the map, because the check is
the natural end of a sitting and plenty of students never press it — and
whatever the first one banks, the second starts from nothing, so one sitting
cannot be paid twice. The wall-clock version restarted a clock for the same
reason and could still pay a minute for a second check landing in the same
breath, because its floor was `Math.max(1, …)`. **And no zero row is ever
written**: a refused session writes no `study_techniques` row at all, rather than
one claiming a minute, which is the rule every builder in `studyQueue` keeps.

The banking goes through a REF to the latest `bank`, and the unmount effect is
keyed on `map?.id` only. Keyed on the callback it would fire on every re-render
of the component and bank a sitting mid-edit; reading `bank` directly from the
cleanup closure it would bank with a stale map and lose the last minute's work.

**AND THE GUARD ASSERTS THE PROPERTY, NOT THE MECHANISM.** `xpRates.test.mjs`
had pinned the exact lines of the wall clock — `sessionStart.current =
Date.now()` and the `Math.min(SESSION_MAX_MINUTES` clamp — so replacing the wall
clock with something strictly better made the suite RED for being out of date.
That is the `reachable.test.mjs` lesson (a name written down in a test is one
more copy) pointed at an algorithm: it now asserts that the sitting is decided
by `closeSession` and clamped by `maxMinutes`, and `mindmapXp.test.mjs` owns the
rules themselves. Every one of its 14 checks was verified by putting the bug
back — including the two that only a scan can see: the stamp living inside
`edit()`, and the wall clock being gone rather than merely unused.

## What the app SAYS it does, and what it does

**"Can you check the whole site again for anything else inaccurate."** Twelve,
and the shape is the one the XP table already recorded: **a figure or a feature
name typed into copy, with nothing checking it.** Lint, the build and 1,082
checks pass on every one of them, because none of them is code — they are
sentences, and a sentence cannot be wrong at runtime.

**THE PRICING PAGE WAS WRONG IN BOTH DIRECTIONS AT ONCE**, which is the part
worth keeping. Free was undersold and premium was oversold, and the two errors
came from the same place: nobody had read the gates since the features moved.

| printed | actually |
|---|---|
| free: "No Spaced Repetition" | `SPACED_REP` is declared in `FEATURES`, labelled in TierUsagePill, and **checked nowhere** — free gets it in full |
| free: "No Advanced Analytics" | `ADVANCED_ANALYTICS`, same: declared, labelled, never checked. /Review is open to everybody |
| premium: "Goal & **Roadmap** AI generation" | /StudyRoadmap redirects to /Goals. The AI feature survived under `Strategise`; the page did not |
| premium: "Advanced Analytics & **Performance Coach**" | the coach was deleted with the Analytics merge |
| Paywall: "Spaced repetition flashcards with SM-2" | free |
| Paywall: "Weak topic detection" | free — it is an Insights panel |
| Paywall: "Pomodoro timer, study planner and SAC calendar" | all free. A paywall listing free things is selling nothing |

**A GATE THAT IS DECLARED AND NEVER CHECKED IS A PROMISE TO MARKETING.** Those
first two lines are the whole mechanism: somebody added `SPACED_REP` to the
`FEATURES` enum intending to gate it, never wrote the `canUseFeature` call, and
five marketing surfaces then sold it. `grep -rn SPACED_REP src/` finds one
label and no check. The enum entries are KEPT — deleting them would just move
the next person's guess — but they now say `NOT GATED` on the line, because the
comment beside them used to say "free: blocked".

**AND THE FREE AI-TOOL ALLOWANCE CANNOT BE SPENT.** `TIER_FREE_CAPS` grants
`ai_tool: 5` and `ai_chat: 5` on the server and the client mirrors it — while
`/AITools` is wrapped in `<RequirePremium>`, which blocks a free account at the
PAGE. So the five uses are unreachable and the counters behind them can never
move: "collect nothing you don't use", inverted, on the two features a free
student is most likely to come for. Two coherent answers — drop the page
wrapper and let the per-action gate do the work, or drop the two caps — and
this is NEITHER. Recorded at the caps, copy written to the page gate because
that is what a student actually meets. **This one is a product decision and is
deliberately not made here.**

**THE RETIRED COMPETE OBJECTS WERE STILL BEING ADVERTISED** on the landing
page, the paywall and inside Ace's own map — battles, wagers, duels, goal
challenges, all replaced by the market rebuild. `aceKnowledge`'s Compete entry
still required friends and answered to `aka: ["duel", "bet", "race"]`, so a
student asking Ace about the floor was told about a feature that no longer
exists. Retire something, grep the copy.

**TWO `Review:` KEYS IN ONE OBJECT LITERAL.** The later one wins silently, so
Ace's map called the page **"Your review queue"** — the exact name
`reachable.test.mjs` exists to stop — and described a flashcard-only screen
that now carries seven kinds, while the "Progress" entry added by the merge sat
dead three lines above it. Its notes promised a daily queue cap, which is real
(`DAILY_CAP`, `dueQueue` in due.js) and **has zero callers outside its own
test** — a half-wired feature being described to students as shipped.

**THE STREAK IS NOT ONE OF THE FIVE ATAR PARTS**, and Ace said it was.
Consistency is `days.size / 20` — DISTINCT STUDY DAYS in the window, not a run
of them. A student who breaks a 40-day streak and keeps studying loses nothing
from the ATAR, which is most of the reason the component is written that way,
and the one sentence explaining it said the opposite.

**`ProtectedRoute.jsx` IS AN UNMOUNTED MODEL OF ACCESS THAT CONTRADICTS THE
REAL ONE.** Zero importers, and every list in it is wrong about the shipped
product: its free list omits Review, MistakeBank, Competitions, League,
SubjectHub, Help, Support, Strategise and Timer, and it marks the PLANNER
premium. Wiring it up as-is would paywall most of the app. Kept under this
file's own rule about unused symbols, with a header saying so and naming the
two real gates (`<RequirePremium>` on /AITools, `canUseFeature` everywhere
else), because the danger here is not the dead code — it is the next session
reading it as the design.

**`#534AB7` SURVIVED THE LOGO SWEEP ON THE ONE PAGE THAT ASKS FOR MONEY.**
BrandMark unified eight call sites; /Paywall was not one of them, so it still
drew the retired purple mortarboard, and /Suspended kept the hex on its button
after its logo was fixed. Two more things fell out of looking at that page in
the dark, and only a screenshot said so: the tutor-pricing well and the
research panel were literal light fills with light-mode ink (`#F0EEFF` +
`text-purple-800`, `bg-green-50` + `text-green-800`), so both came out as
bright slabs on a near-black page — the focus-mode lesson, on a page nobody had
opened in dark mode. And the research panel used **"Don't" twice**, which is on
the banned-words list at the top of this file.

Nothing here needed a test, because a test cannot read. What it needed was
somebody opening the pricing page and the gate in the same sitting.

## Where the numbers disagreed, the second sweep

**"Now check the whole site for other inconsistent numbers."** The first sweep
found five surfaces answering one question differently. This one swept the
other shape — **a quantity written down twice with nothing importing either** —
and the worst thing it found is not a disagreement between two screens. It is a
disagreement between the copy and the CHARGE.

### THE FREE TRIAL IS ADVERTISED EVERYWHERE AND IMPLEMENTED NOWHERE

**`trial_active` and `trial_ends_at` are real columns, READ in four places and
WRITTEN BY NOTHING.** `isPremium` treats a future `trial_ends_at` as premium,
Layout expires it, /Paywall reads it. Nothing in the client or the server ever
sets one. That is the `goal_study_score` shape — a column shipped since
migration 0002 that nothing filled in — and the `SPACED_REP` shape — declared,
labelled, checked nowhere — pointed at a PRICE.

**AND THE ONE SCREEN THAT ASKS STRIPE FOR A TRIAL HAS NO INBOUND LINKS.**
`stripeCheckout` passes `trial_period_days` only when a caller sends
`trial_days`. Exactly one does: `/Paywall`. `grep -rn Paywall src/` finds the
route, the lazy import, a TopNav label and two comments — **no link, no
navigate, no button anywhere in the app.** Every reachable path to paying goes
TopNav / TierUsagePill / UsageMeter / ChatWelcome / UnifiedChat → `/Subscription`
→ `/Checkout`, and `/Premium` → `/Checkout`; `/Checkout` sends no `trial_days`,
so `mode: "subscription"` with `payment_method_types: ["card"]` charges on the
spot.

So the same subscription is sold at two prices for week one — **$0 on a screen
nobody can reach and $5 on the only one they can** — while the marketing site
prints *"7 days free · No card required"*, a *"7-DAY FREE TRIAL"* badge, a
*"Start free week"* button, *"Free — then $5 / week"* and *"Cancel before day 7
and you pay nothing."* `/Checkout` adds *"Cancel anytime within 7 days for a
full refund"*, and there is no refund path in the code at all.

**THIS IS RECORDED AND NOT CLOSED, because which way to close it is a pricing
decision rather than a bug fix.** Two coherent answers — `/Checkout` sends
`trial_days: TRIAL_DAYS` like `/Paywall` does (one line, and what every surface
already promises), or the trial copy comes down. The precedent in this file
points hard at the first: the privacy section's own words are *"The fix was
never to soften the policy. It was to make the product do what the policy
claimed"*, and a published claim the product does not honour is misleading
conduct under the ACL whatever else is true. **`pricing.test.mjs` pins all of
it** — exactly one screen requests a trial and names which, the server still
passes a requested trial through, checkout still collects a card, and
`trial_ends_at` still has no writer. The day somebody closes it the suite says
which half they closed.

### `$5` WAS TYPED IN SEVENTEEN PLACES

Across eleven files, with `TUTOR_HOURLY = 90` and `ACEDIT_WEEKLY = 5` each
DECLARED TWICE at the same value and nothing importing either — CostGap.jsx and
Onboarding.jsx, the two screens that print the comparison side by side. That is
the AI tool count's own shape ("hand-written as three different numbers across
five screens"), on the number a sixteen-year-old is CHARGED.

`src/lib/pricing.js` is the one copy and `priceLabel()` is the one printer,
because the two formats in use are a decision about a RECEIPT versus a HEADLINE
and not something each page should re-make — a total due has to show the cents
or it does not read as a charge. `weeksPerTutorHour()` replaces a division done
inline. **The Stripe price id is deliberately NOT here**: Stripe is what
actually charges, so this module states what the COPY must say and cannot
promise the two agree.

Two false positives the price scan had to learn, both found by running it:

- **`$5$` IS KATEX, NOT MONEY.** LoadingQuiz answers "Solve $2x = 10$" with the
  option `"$5$"`. A trailing `$` is the tell.
- **A SEVEN-DAY STREAK IS NOT A SEVEN-DAY TRIAL.** The first trial scan matched
  `\b7[- ]day` and reported five files, FOUR of them correct code about
  something else — a 7-day streak achievement, a 7-day onboarding staleness
  window, cards falling out of reach within 7 days, the dashboard's run of
  seven. A false positive is the direction that gets a good guard deleted, and
  the noise is exactly what hides the fifth file, which really did still carry
  four trial figures. It matches trial PHRASINGS now, "day 7" among them.

### `atarLift.js` SAID "THE SERVER'S CURVE, EXACTLY" AND WAS NOT

The flagship number, and the drift was one line. The server quantises:

```js
const raw  = 30 + 69.95 * Math.pow(clamp(composite), 0.8);
const atar = Math.min(99.95, Math.round(raw / 0.05) * 0.05);   // ← the step
return { atar: Number(atar.toFixed(2)), … };
```

The client returned the raw curve. **The score moves in steps of 0.05 and the
client's model was continuous**, so every "+0.0x ATAR" the app offers as a
reason to do something — Today's Play's payoff rail, `StandingRail`'s
`bestLever`, Ranked's five component doors — was differenced off a curve the
stored score does not follow. A student told ten points of consistency is worth
+0.03 does the work and watches the score move 0.05 or not at all. **That is
the whole argument for using this differenced model over XP: `liftFor`'s own
note says the payoff is ATAR points "so it is checkable", and it was not.**

Quantising both ends also makes `liftFor`'s existing rule true rather than
aspirational — a gain that cannot move the stored score now returns 0.00, and
the rail already drops a row whose figure is not real.

`mirrors.test.mjs` pinned the level curve and the ATAR BANDS and not the thing
they band. It now lifts the curve out of `computeAcedItATAR` and RUNS it across
a thousand composites plus the out-of-range clamps, asserts every value the
client can return is a multiple of 0.05, and asserts the same of every
published lift.

### THE SCORE'S OWN DENOMINATORS WERE TYPED INTO THE COPY

Breadth already shipped its target in the payload (`technique_target`) and both
panels read it. Consistency and effort did not, so `AtarPanel.jsx` AND
`Ranked.jsx` each printed **"of 20 days"** and **"of ~20h"** — four hard figures
about the one number the whole app is standardised around, against a bare
`/ 20` and a bare `1200` inside the server's arithmetic. They are
`CONSISTENCY_TARGET_DAYS` and `EFFORT_TARGET_MINUTES` now, published as
`consistency_target` / `effort_target`, and `ATAR_TARGETS` in atarLift.js is the
fallback for a components blob written before they existed — a copy, but a
PINNED one, which is the difference.

**AND THE RANKING FLOOR WAS A LITERAL 3, THREE TIMES ON TWO LINES.** The
provisional strip drew `[0, 1, 2]` dots, filled `3 - daysNeeded` of them and
printed `{3 - daysNeeded}/3 days` — reconstructing the days studied from a
constant, while the payload carries `study_days` outright beside
`days_needed`. The target is their sum, so nothing on the client has to know
the server's `ATAR_MIN_STUDY_DAYS` at all.

`scripts/_floorProbe.jsx?v=atar` mounts the REAL panel in both states, because
`?v=ranked` beside it restates the bars rather than drawing them — a stand-in
measuring itself, which is the lesson `ProgressTabs` records. A real account is
only ever in one of the two states at a time.

### TWO MORE MIRRORS, AND THE DRIFT COLUMN WAS ALL FALSE POSITIVES

- **`SOON_DAYS = 14`** in `studyQueue.js` AND `subjectHub.js`. Those are the two
  surfaces this file already requires to print the SAME lead ("two surfaces
  answering 'what next' with different sentences is how a student stops
  believing either"), so a drift would have one calling a SAC soon while the
  other did not. `toolBrief` already read the queue's copy; subjectHub does now.
- **`ITEMS_PER_PAGE = 22`** in CheatSheetMaker (which SIZES THE ASK) and
  CheatSheetArtifact (which PAGINATES THE ANSWER). `src/lib/cheatSheet.js` owns
  it with `fitCount`/`pagesFor`, so the generator cannot ask for a sheet's worth
  of items the renderer then lays out differently.
- **`server.mjs` said free users get "3 lifetime each" and named two of three
  features**, directly above `TIER_FREE_CAPS = { quiz_ai_gen: 5, quiz_ai_mark:
  5, flashcard_ai_gen: 5 }`. A comment, so nothing could catch it.

Nine names came back with DIFFERENT values and **every one is a false
positive** — `STEP`, `DROP`, `LEAN`, `HOLD_MS`, `SETTLE_MS`, `QUIET_MS`,
`BLINK_MIN`, `CONFIDENT`, `MIN_SPAN`: generic local animation timings and
geometry in unrelated components, sharing a name and nothing else. `MIN_SPAN`
is the clearest — a price-probability span in PriceChart and a count span in
spark.js. **The signal was never in the names that disagree. It was in the ones
that AGREE and are written down twice**, because those are the pairs that have
not drifted YET.

### THE ANTI-CHEAT CAPS CLAIMED A GUARD THAT DID NOT EXIST

Swept last, and the worst of the mirrors. `server.mjs` says in its own words
above the caps: *"Mirrors countableByDay() in src/lib/integrity.js — the
client's copy DRAWS the number, this one RANKS on it, and only this one is
trusted. **Change one, change both.**"* `integrity.js`'s header makes the same
claim, and this file says of it: *"the server implements the same caps and its
test is the guard on them."*

**`integrity.test.mjs` never reads `server.mjs`.** It exercises the client copy
and nothing else, so the "guard" is on one half of a pair. Five constants
(`TAB_AWAY_MINUTES`, `SESSION_MAX_MINUTES`, `DAILY_MINUTE_CAP`,
`BOARD_MIN_QUESTIONS`, `BOARD_MIN_MARKS`) and a whole algorithm, deciding the
hours leaderboard, with the Progress Hours tab printing **"Capped the way every
ranked board caps them, so this figure is the one the league counts"** directly
under the result.

**AND FUZZING THEM FOUND THEY HAD ALREADY DRIFTED.** Not in a constant — in the
rounding. The server accumulates unrounded and rounds ONCE at the end;
`countableByDay` rounded EVERY ROW before summing, so the two disagreed by up
to two minutes. Invisible on whole minutes and on every hand-written fixture:
it needs fractional idle ratios spread across several rows, which is why 4000
random cases found it and eight careful ones did not. The client is aligned —
`focusQuality` gained `exact`, `countableByDay` carries both (`counted` to DRAW
a day, `exact` to SUM), and `countableMinutes` is now the server's function to
the digit.

Rounding per DAY instead would have been worse, not better: half a minute a day
over a 28-day window is a quarter of an hour. The server is the source of truth
and the honest arithmetic, so the client moved.

`mirrors.test.mjs` now lifts `countableStudyMinutes` and its two helpers out of
server.mjs and RUNS them against 1,200 random row sets, plus the three caps
stated explicitly.

**AND THE FIXTURE'S CLOCK WAS HIDING A BRANCH.** Today's ceiling is
`min(DAILY_MINUTE_CAP, minutes since midnight)` — so after midday the elapsed
half can NEVER bite: 20:00 is 1200 minutes against a flat cap of 720, and the
whole check collapses to the cap. Deleting the elapsed check entirely passed
silently against an evening-only fixture. It runs at 09:30 as well now, where
570 minutes have passed and the check is the thing deciding. **An injection
that cannot reach the branch tests nothing** — the same lesson as an injection
that cannot change behaviour, arrived at from the clock.

### SEVEN PAYOUT CONSTANTS WITH NO READER

`arenaMeta.js` exports `ANTE_OPTIONS`, `SIDE_BET_OPTIONS`, `STUDY_BET_MULT`,
`SIDE_BET_MULT`, `STUDY_BET_LADDER`, `WINDOW_SCALE` and `STUDY_BET_MIN_TARGET`
— a client copy of the server's stake bounds and payout arithmetic, under a
header reading "keep in sync with the server's ... stake bounds" — and
**nothing in the tree reads one of them.** That is the Compete rebuild working
as designed (the wagering UI is gone, its endpoints deliberately stay so
in-flight battles can settle), but an unread copy of a payout multiplier is the
one shape that drifts invisibly and is then wrong the moment a screen is wired
to it. Kept under this file's unused-symbol rule, with a note saying to import
the server's values or delete them rather than trust a number nothing has
exercised.

### The payout economy itself is clean

Worth recording so it is not re-audited: `league.js`, `credStore.js`,
`cosmetics.js`, `market.js`, `chips.js`, `pranks.js`, `quests.js`,
`compliance.js`, `achievements.js`, `xpRanks.js`, `wagerStatus.js`, `aiCost.js`
and `aiModels.js` are all IMPORTED by `server.mjs` rather than mirrored, so
every figure the floor, the league, the store and the chip meter print is the
one that pays. The mirrors that exist are `uploadPrep`, `megaUpload`,
`storageBudget`, `holdings`, the level curve, the ATAR bands, the ATAR curve,
the ATAR targets and the integrity caps — and all nine are pinned now.

### Checked and clean

Worth recording so the next sweep does not redo it: the trial length is 7
everywhere it is PRINTED (whether a student gets one is the open question
above); the free caps (5/5/5) match `TIER_FREE_CAPS` and the Subscription
page's "5 lifetime" rows; the chip prices quoted in `tierAccess.js`'s header
match `chips.js`; the weekly cost ceiling mirror is already annotated and
correct; `TOOL_COUNT` derives; the catalogue is 33 subjects and the examiner
profiles are 35, which are two different things and both right.

**`git checkout --` IS NOT AN UNDO, FOR THE SECOND SWEEP RUNNING.** One
injection restored a file that way and silently took this release's edits to it
with it — the baseline then reported red and the cause was the harness, not the
code. Snapshot to a scratch copy and restore from that. Sixteen injections, all
of them verified to bite, with the baseline green either side.

## The signup wizard is a deal, hosted

**"A full rework of the onboarding — better formatted, more aesthetic, far
cooler animations, higher converting, full premium and on brand."** It was six
screens of a questionnaire that happened to print cards, and four things about
it were simply wrong before any of it was ugly. The rework is
`src/pages/Onboarding.jsx` (the conductor), `src/components/onboarding/`
(`steps.jsx`, `StepSignin.jsx`, `Table.jsx`, `AceHost.jsx`, `DealFlight.jsx`,
`FanCard.jsx`, `Shell.jsx`) and `src/lib/onboardingFlow.js`, which holds every
figure the wizard prints so a test can hold them to the calendar, the scheduler
and the catalogue.

    Year → Birthday → Subjects → Target → Build → Reveal → Sign in

### Four things that were wrong, not just plain

- **THE CONSENT BANNER SAT ON THE PRIMARY BUTTON** for every first-time
  visitor. Both were pinned to the bottom of the viewport and neither knew the
  other existed, on the one screen whose job is a signup. The banner publishes
  its MEASURED height as `--consent-h` (a ResizeObserver, reset to 0 on hide
  and unmount) and the actions bar sits on it. The guard requires the measured
  value specifically: its first draft matched the two `0px` resets and passed
  with the measurement deleted.
- **THREE PROGRESS COUNTS** — a `1/6` badge, a "Step 2 of 6" eyebrow and the
  pips — which disagreed every time a step moved. The pips are the only count
  now and every eyebrow is a NAME (`STEP_NAME`); the test refuses an eyebrow
  that counts.
- **THE REVIEW LADDER WAS INVENTED.** The brain screen promised reviews at days
  1, 3, 8 and 14. The app's own scheduler walks 1, 4, 11 and 27 for a "good"
  recall. `reviewLadder` RUNS `calculateNextReview` to get it, so the dates the
  build prints are the dates the deck will actually come back, and the test
  refuses the old literal anywhere in the flow.
- **A SECOND SCALING PARSER AND A SECOND YEAR→RANK TABLE.** `ScalingReport`
  parsed `scaling_factor` itself and `HandOfAnswers` kept its own year map, so
  the picker and the hand could disagree about which card a year is. `YEARS` is
  the one table — rank, suit and TONE — and `scalingFor` the one parser, built
  on `scalingOf`.

### A split stage

On a desktop the questions sit on the app's own ground and a dark felt table
(`.onb-felt`, literal ink, the floor's reasoning) sits beside them, sticky at
full height. Every answer leaves the question as a card and lands on the table,
so the thing a student is building is the largest object on the screen rather
than a strip along the bottom. On a phone there is no beside: Ace is a row over
the question, the hand is a rail under the button, and the build and the reveal
put the felt in the content.

**EXACTLY ONE LAYOUT IS MOUNTED, and that is why it is read rather than
CSS-hidden.** A flight lands on whichever `[data-deal-slot]` is visible, so the
table and the rail mounted together would race for every card. `useIsDesktop`
decides, and `visibleSlot` additionally requires an `offsetParent`.

**A FLIGHT IS A CLONE BETWEEN TWO RECTS.** `fly(fromEl, card)` measures the
picked element, waits two frames for the slot to exist, and animates a fixed
clone along an arc to it while the real slot renders invisible. Call `fly`
BEFORE `update`: both batch, so the card's first render on the table already
knows it is airborne — the other order paints it landed, then hides it, then
flies a copy onto itself. The clone is portalled to `document.body`, because
`position: fixed` resolves against a transformed ancestor and framer-motion
leaves an inline transform on every animated section here.

**CARD STOCK IS WHITE IN BOTH THEMES** — the picker, the rail, the table, the
target card and the clone. In the dark the picker's cards followed the theme,
so a dark card left the page and landed white on the felt: a flight that
changes what it is carrying mid-air. `theme-locked-light` on all five, asserted.

**A LABEL TOO WIDE FOR ITS STRIP RUNS UP THE EDGE.** A seven-card hand on a
phone leaves each overlapped card a 34px strip, and "Chemistry" across that was
"Chemi" — the clipped-label fault `FanCard`'s own header records. Up the edge,
the way a spine is printed, the constraint is the card's HEIGHT, which every
`shortSubject` label fits. The last card, which nothing overlaps, keeps its
horizontal band.

### Ace hosts, and says only what is true

`AceHost` draws him on the table (light ink) or as a row over the question (app
ink), from one component so one place claims the stage — `"onboarding"` sits
in `ACE_ORDER` between a celebration and the first run. He TOSSES whenever a
card lands, because a mascot standing still while cards fly past is watching
the deal rather than dealing it. His lines come out of `aceLines` and are
REACTIONS to the last answer — the weeks the year leaves, what VTAC does to the
subjects just picked — never a compliment, and **never a comment on an age**,
which the test refuses by name.

### One decision per screen, and the brain left the funnel

The old year screen grew a birthday form under the cards once one was picked,
half behind the pinned button on a phone; the subjects screen was a 340px
scroll box with its payout BELOW it; the course fields sat under the target
card where nobody scrolled. Seven short screens, each asking one thing, with
the payout where the eye already is — Ace says it, or the felt draws it
(`FeltScaling`, VTAC's figures drawn around zero because scaling goes both
ways).

**THE BRAIN ASKED NOTHING** and sat between the second and third questions,
which made it the likeliest place in the flow to lose somebody. Its argument —
spacing beats rereading — is now one line on the build, under the student's
own review dates, which is the version they can check.

**THE BUILD IS THEATRE AND THE LINES ARE NOT.** About four seconds, skippable,
and every line is something `buildLines` genuinely computed from the answers:
weeks left, their subjects' scaling, their first review dates, their target
band, the level the questions are pitched at. A missing answer DROPS its line
rather than printing a blank. It never claims work that is not happening —
"analysing ten thousand students like you" is the line that makes a wait feel
valuable by lying about it, and the test refuses that family by name. An
existing student retaking the setup skips it entirely: it is theatre for a
first deal. **Back never lands on it** (`prevStep`), because replaying the
shuffle to reach the target you wanted to change is a penalty for changing
your mind.

**THE REVEAL TURNS OVER, then the facts arrive.** The cards are keyed by what
they are and never remounted between the table's three modes (spread, deck,
reveal), so every change is the same cards MOVING. The flip is keyed on the
reveal, which is what lets a retake — spread straight to reveal, no deck in
between — turn the hand over at all; without the key a face-up card simply
stays face up. `scripts/_floorProbe.jsx?v=table` draws exactly that transition,
the one a fresh signup never shows. Nobody is handed an Ace: every subject is a
two and only the target is gold.

### Sign-in: the auth is ported, the button is pinned

Every error branch in `StepSignin` is the old `Step6Signin`'s, verbatim in
behaviour — each was written after something actually went wrong, and sign-up
is where a clever interface costs real money. What changed is the shape:

- **THE GOOGLE BUTTON IS IN THE PINNED BAR**, so it is on screen from the first
  paint. On a phone it used to sit below two plan cards, an anchor panel and a
  label — below the fold on the one screen where a scroll costs a signup.
- **A PLAN CARD SELLS WHAT THE GATE ENFORCES.** The tool count is
  `TOOL_LABELS`' own length (the plain copy `toolBrief.test.mjs` holds to the
  catalogue's twelve, so signup does not pull every examiner prompt into its
  chunk) and the free allowance is `FREE_LIFETIME_CAPS`. The test refuses a
  hand-typed allowance in the plan table.
- **NO TRIAL IS PROMISED.** Whether there is one is the open decision recorded
  in `pricing.js`; this screen says what is true today and the test refuses any
  trial phrasing on it.
- The year of tutoring is on the felt as `CostGap variant="felt"` — two bars
  off the same arrays the chart is drawn from, because the chart needs ~500px
  the table does not have and was cut off below its own totals, which are the
  punchline. A phone has no felt, so the full chart follows the plans.

"Passwords don't match" was a banned word in an error message; it reads "Those
two passwords are different."

Draw every screen at 1280, 1024 and 390, in both themes — the dark theme is the
only place the card-stock fault shows, and 1024 is the narrowest the split
fires at. `scripts/_floorProbe.jsx?v=table` for the retake's reveal.

## Progress and the planner: a drawing per feature, and the term on one track

**"Make the progress page and the planner just as good."** The onboarding
rework had made one screen feel designed end to end; these two still read as
the same object repeated down a page. Both changes are the same move: give each
thing the shape its own data asks for, and say only what was counted.

### Every Progress tab was one shape four times

A figure, a sentence, then rows of horizontal bars — on Cards, Quizzes, Mistakes
and Hours alike. Each was true, and four tabs drawn identically read as one tab
four times. Each now OPENS on the drawing its data asks for
(`src/lib/progressCharts.js`, drawn by `Signature.jsx`):

- **Cards** — the deck as ONE band (`strengthStack`), which answers "what is
  my deck made of" without making anybody add four bars up, and the next seven
  days of reviews (`reviewForecast`). A category with three cards in it is
  floored at `MIN_SHARE` rather than vanishing, and the floor is taken back off
  the widest segment so the band still adds up to exactly the track.
- **Quizzes** — every sit, where it happened (`sitPlot`), with a trend only
  once there are `TREND_MIN` sits on BOTH halves. Below that it says how many
  more sits unlock one, the Quizzes hero's own rule.
- **Mistakes** — banked → started → drilled → fixed as a funnel (`fixFunnel`).
  Each stage counts everything that reached AT LEAST that far, so it can only
  narrow; a card that slipped back was started and has not been drilled.
- **Hours** — four Monday-anchored weeks shaded at fixed steps (`heatCalendar`).
  The steps are printed in the legend rather than rescaled to the month,
  because a scale that rescales draws a quiet month exactly like a busy one. A
  day that has not happened is FUTURE, never an empty day off, and the minutes
  come through `countableMinutesByDay`, so a cell can never read hotter than
  the league counts it.

The sparkline came off Quizzes and Hours, where the chart now plots the same
quantity larger. Cards keeps its line: reviews per day is not what the band or
the forecast draws.

**A CHART THAT IS WRONG RENDERS PERFECTLY**, which is why the derivations are
pure and in a `.js`. `progressCharts.test.mjs` found one on its first run: the
forecast filtered on `cardState === "scheduled"`, so every SNOOZED card fell
off it entirely, and "remind me Friday" drew Friday as empty. It counts snoozed
cards on their snooze day now, through `dueFrom`, which the comment above it
had claimed all along.

Two rendering lessons, both from screenshots:

- **`pathLength` on a `non-scaling-stroke` inside a stretched viewBox draws
  stray dashes.** The dash arithmetic runs in user space and the stroke is
  drawn in screen space, so the two disagree. The trend line is REVEALED by an
  animated `clipPath` rectangle instead, and the average is an animated dashed
  div.
- **`colorFor` hashes, and hashes collide.** Methods and Chemistry both came
  out amber on one chart. The sit chart reassigns a colliding subject to the
  next unused hue for that chart, so two dots that look alike are always the
  same subject.

### The figure counts, and Ace reads the sentence

`CountUp` is a REVEAL and the opposite call from `LiveNumber`, which refuses to
animate on arrival — correctly, for a price that would announce a move nobody
made. Here the student has just asked "how did my week go" by opening a tab,
and the figure counting to its value is the answer arriving. The last frame is
always the exact value through the caller's own formatter.

**`AceVerdict` SAYS WHAT THE PAGE COMPUTED AND NOTHING ELSE.** The line is
`verdictFor`'s, or the strip's note on why there is no comparison yet; a tab
whose verdict says nothing has no Ace at all. A mascot adding his own
commentary to a report is a second answer to a question already answered — and
the one answer nobody can check, the reason the AI coach was deleted from this
page. His pose follows the movement (a cheer when up, thinking it over when
down) and is never disappointment: "Down 6 points" already lands, and a let-down
face beside it turns a fact into a verdict on the student. The bubble is FLAT,
because on this page a bordered, elevated box is something you press.

**He claims the stage as `"report"`**, ranked under the first run and the tour
and above the buddy and the launcher. Two things had to change for that to be
true rather than written down:

- **Claims are COUNTED.** The registry was a Set, so two mounts of one id
  released each other: switching tabs unmounts one verdict while the next
  mounts, the first release cleared the stage for both, and the buddy walked
  back on over a page that was still drawing him.
- **`AceBuddy` never asked.** It hid only for its own hard-coded reasons, so
  `ACE_ORDER` ranked it under the report and nothing made it act on that. It
  asks by name now, the way the launcher does.

`aceStage.test.mjs` holds the ranking, the buddy's ask, the verdict's claim and
the counted release.

### The planner counted down to one date and could not see the second

The hero was a countdown to the NEXT assessment, and good at it — a gradient
that warms as the day closes, a fan that thins, Ace's hold tightening. Nothing
else: a Methods test three weeks out was a row in a list further down, and
whether any prep had been planned before it was on no screen at all. So the
question a student most needs answered in a term — *is anything coming up that
I have done nothing about?* — had nowhere to be answered.

`TermRunway` keeps the countdown as its header and stands it on the term:
eight Monday-anchored weeks, every tracked SAC pinned on its date, and the
sessions planned for its subject drawn as ticks in the run-up (filled when
done, faint when still to come, hollow when the day passed and nothing
happened). Tapping a pin moves the week board to that week, because the runway
shows the term and the board is where you act on it. `SacHero` and the
fourteen day-pips (`runway()` in `sacRunway.js`) are deleted; `sacBand` and
`fanCards` live on in the header.

**"NO PREP PLANNED" IS ONLY SAID WHEN IT IS TRUE AND WORTH SAYING**
(`termRunway.js`, `termRunway.test.mjs`):

- **Inside `SOON_DAYS`**, the queue's own fortnight, imported. Seven weeks out
  with nothing planned is a normal state of affairs, and flagging it teaches a
  student to ignore the flag.
- **Never on SAC day.** There is no session left to plan before it, and a flag
  nobody can act on is a verdict rather than a prompt.
- **A session with no subject is nobody's prep.** Crediting it to the nearest
  SAC would tell a student a SAC was covered by a session planned for
  something else. Matched on the subject field, then the subject's name in the
  title, which is how a hand-typed "Chemistry: redox" carries it.
- **A session is claimed once.** A run-up stops at the previous SAC in the same
  subject, or every session before the first Chemistry SAC would count again
  for the second.
- **A run-up of sessions that came and went undone is still unplanned.**

**THE HEADLINE READS THE TERM, NOT THE COUNTDOWN.** It used to say "6 days
until Chemistry", directly above a header now printing "6 days" at display
size. `runwayLead` names an unplanned SAC first, then offers reassurance only
when it is true ("All 2 SACs inside the next fortnight have prep planned"),
then the long view. With nothing tracked it names the page and leaves the ASK
to the runway's empty header, which carries the button — two asks on one
screen is the paper-cut this page has had before. The test asserts the
headline never contains the countdown's number.

What the screenshots caught, each fixed: a 64px lane under a 76px card stacked
pins on top of each other's countdowns; a stalk from a higher lane drew THROUGH
the card below it (stalks are a first pass now, cards a second); the Today
marker sat on the prep ticks (it is a hairline behind them, with its label in
the week row in place of "This week"); and white on the brand green is about
2:1 and worse in the dark, so the header carries a literal black scrim under
its words.

`shortSubject` moved out of `onboardingFlow.js` into `subjectShort.js` so a pin
can say "Methods" without pulling the onboarding model and the catalogue into
the planner's chunk. `onboardingFlow` re-exports it, so the hand is untouched.

### On a phone the week is a strip and a day

Below `sm` the drag board fell to one column: seven stacked boxes, Thursday a
long scroll down, and moving a chip to Friday meant holding it through that
scroll. `PhoneWeek` is the shape every calendar app on a phone already uses —
seven day pills (a dot per session, filled when done, a diamond on a SAC day)
and the chosen day as an agenda, with a 40px check at the thumb's end of each
row. Rescheduling is the session's own Edit, one tap away.

- **EXACTLY ONE WEEK VIEW IS MOUNTED**, read from the breakpoint (`useMedia`)
  rather than CSS-hidden — both at once is two sets of controls for every
  session and a live drag board under a phone.
- **A swipe is a day, and crossing Sunday moves the week**, inside the bounds
  the board's own chevrons keep. `dayStep` is that rule as a pure function, so
  the phone cannot reach a week the desktop cannot.
- **A drag that ends on a row is still a drag.** The release would otherwise
  fire the row's click and tick a session off on the way past, so every tap in
  the agenda goes through a guard; the test scans for one that does not.
- **The board's columns deal in with `y`, and that is safe only because framer
  writes `transform: none` once it lands at 0.** A transform left on an
  ancestor becomes the containing block for the dragged chip's fixed position
  and throws it across the screen — the trap MarkModule and AceRoam each
  record.

Today's intention sits beside the headline on a wide screen and with the day on
a phone — one card, placed by width rather than drawn twice. "Move them
forward" on the slipped-sessions strip was a banned word on a live screen; it
reads "Bring them forward".

Draw it with `scripts/_floorProbe.jsx?v=runway`, whose fixtures are dated off
TODAY so the track is always populated: a flagged SAC, a covered one, a missed
session, one past the eighth week, and the empty state behind a toggle. Both
themes, and at 390, where the track scrolls rather than squashes.

### The horizon opens the page, and one rhythm runs down it

**"The horizon should be put to the top, and the page feels unevenly spaced —
it looks good, just make it all proportional."** Measured on the real page
rather than eyeballed, and every complaint was a number:

- **THE HEADLINE ROW WAS RAGGED.** The coach line sat beside today's intention
  with `items-end`, and the intention card was taller, so the "PLANNER"
  eyebrow and the help button floated about 115px below the card's top edge.
- **ONE TERM, READ TWICE.** The headline said "none inside a fortnight, which
  is the cheapest time to space the prep out" directly above a countdown whose
  own line said "Plenty of time. Which is exactly when it's easiest to get
  ahead." The eyebrow said "Planner" under a top bar that already does, and
  "1 tracked" above an Upcoming list that prints the count.
- **THE RUNWAY'S TWO HALVES PADDED DIFFERENTLY** — `px-7` on the countdown,
  `px-6` on the track — so the first words of one card started 4px apart.
- **FOUR HAND-WRITTEN SECTION HEADERS** in three bottom margins and two heights.

So the runway is the FIRST thing on the page, and `runwayLead` is the heading
of its TRACK (`lead`), because that is the part of the card about the term.
The page's help sits at the end of that row (`aside`). Today's intention is a
BAND at the top of "This week", because it is about a day on that board, and
that is where the phone already put it, so it has one place at every width.
`SectionHead` is the one header and is as tall as the buttons it may carry, so
Marks so far sits on the same rhythm as a section with two. The page pads by
the unit it separates by, so every gap measures 32px on a laptop and 24px on a
phone, from the top bar to the last section.

**THE LANES ARE AS TALL AS THE CARDS THEY HOLD.** `lanesHeight` (in
`termRunway.js`, so the test runs it) reserves a four-line card only where a
pin carries its prep line; reserving one on every lane left a hole under the
new heading above a row of three-line pins.

**THE TOUR'S HEADING CHECK FOLLOWS ONE LEVEL.** `AceTour` anchors on
`main h1` in the DOM, and the planner's h1 is still in `main`. It is inside the
runway now. `aceTour.test.mjs` read the PAGE FILE alone and reported the planner
as headless, which is exactly the false positive that gets a good guard deleted.
It follows the page's own imports to the components it RENDERS, and a fixture
proves an import that is never drawn does not count.

On a phone the two week buttons take a row EACH at full width rather than
wrapping to two ragged lengths, and the intention's pencil sits outside the
wrapping run so it cannot drop onto a line of its own.

`scripts/_floorProbe.jsx?v=runway` cannot draw the page's rhythm because the
page is auth-gated. What drew it was the REAL `/Goals` against fixture rows,
with Supabase intercepted at the NETWORK layer (Playwright `route` on
`/auth/v1` and `/rest/v1`, a seeded `sb-<ref>-auth-token`, and the dual-run
flag forced on). The `base44` Proxy defeats every in-page patch, as the reach
section records, but it cannot defeat a route below the page. Seed
`acedit.consent.v1`, `acedit_ace_buddy_v1` and `acedit_ace_firstrun_v1` or the
banner, the plan prompt and the first-run card sit on top of the layout being
judged.

## A date is three taps, and a code is a payment

**"Make the calendar selector in the onboarding far more aesthetic, on brand
and easier to use — this is the first impression — and apply it to all other
date pickers. And if a user uses a code, make sure the animation plays once
they are approved for premium."**

### The browser's date input opened on this month

The birthday on the wizard's second screen was `<input type="date">`. On a
desktop that opens on the CURRENT month, so a sixteen-year-old paged back about
two hundred times or typed into a box in an order its placeholder did not
show; on Android it is a month grid with a tiny year menu. It was the one
control in the funnel the app had not designed, at the moment a first
impression is still forming. The planner's SAC date and session day were the
same bare box inside dialogs that were otherwise the app's own.

**TWO PICKERS, BECAUSE THEY ARE TWO QUESTIONS** (`src/lib/datePick.js` is the
arithmetic for both, pure and tested):

- **`BirthdayPicker`** — three slots, Day · Month · Year in the order an
  Australian writes them, each showing its answer at display size, and a grid
  under whichever is open. Picking moves to the next empty slot, so a student
  who just taps is done in three; a filled slot reopens with one tap. **The
  year is the slow one**, so its first page is twelve to twenty-one years back —
  every VCE student, plus the twelve-year-old who has to be able to enter a real
  birthday in order to be refused — and older years are a page away, not a
  scroll through a century. One ring SLIDES between the slots (`layoutId`), the
  Progress tab-pill idiom. It lives inside `AgeAnswer`, so the wizard and
  `AgeGate` changed together and still share one control.
- **`DatePicker`** — for a day near today. `quick` puts the next few days up
  front as chips (the session picker, because a session is nearly always this
  week); the month grid sits behind "Another day" when `collapsible`, and opens
  on its own when the chosen day is not one of the chips. The SAC picker is the
  grid alone, because a SAC is weeks away.

**WHAT IS ALREADY ON A DAY IS DOTTED ON IT.** A student could track a Chemistry
SAC on the same day as a Methods one and only find out from the runway after
saving. The SACs already tracked (and, for a session, how many are already
planned) are marks on the grid and the chips, and picking one of those days
says what is there — a clash shows before it is made.

Rules the model holds, each verified by putting the bug back:

- **A DAY IS LOCAL.** `AgeAnswer` capped its input with
  `new Date().toISOString().slice(0, 10)` — UTC, so before 10 or 11am in
  Melbourne "today" was yesterday. `isoOf` is `studyLog`'s `dayKey`. The test
  sets `TZ=Australia/Melbourne` itself: in a UTC container the UTC and local
  strings are identical, so the injection passed silently until it did.
- **A MISSING PART IS NULL, NEVER ZERO**, and **`pageFor(null)` OPENED THE YEAR
  GRID ON 1920** — `Number(null)` is 0, which IS an integer, so "no year yet" was
  paged for year 0 and clamped to the earliest. Only the screenshot said so.
  `Number(null) === 0` is now in its eleventh module.
- **31 FEBRUARY IS SAID, NOT SWALLOWED.** A day and a month picked separately
  can disagree; the day slot goes red, the sentence names the month's real
  count, and the day grid reopens. `dateOf` refuses any date that does not
  survive a round trip, because `new Date(2009, 1, 31)` quietly becomes 3 March.
- **The picker reports "" until day, month and year make a real date**, so the
  age band downstream is only ever judged on a complete answer.
- **MONDAY FIRST**, like `studyLog.weekStart` and every board above it.
- **No `type="date"` survives anywhere in `src`** — the scan is the property the
  request asked for. Time inputs are not dates and are untouched.

**A SCROLLING ROW STILL HANDS ITS CONTENT WIDTH UP.** The chip row is
`overflow-x-auto`, and at 390 it still widened the grid around it to all seven
chips — a horizontal scrollbar on the page, and the planner's `DialogContent`
is a grid too. `w-0 min-w-full` gives it no intrinsic width and fills the
container. And the way to the month grid is on the label row, not the end of
that row, where it sat past the edge of a strip nobody knows scrolls.

### A promotion code was told its payment failed

`stripeCheckout` sets `allow_promotion_codes`. A code covering the price
completes the checkout as `payment_status: "no_payment_required"`, and
`verifySubscription` accepted exactly one status, `"paid"`. So a student who
had just been given premium read **"That payment did not go through"**, the
reveal never played — and a moment later the webhook, which never looked at the
payment status at all, upgraded them in the background with nothing on screen
saying so.

**`checkoutVerdict` (`src/lib/premiumGrant.js`) is the one rule**, and it is
about the SUBSCRIPTION rather than the money: paid, or no payment required with
an `active` subscription. **A `trialing` one is deliberately NOT accepted** —
whether a trial is offered is the open decision `pricing.js` records, and this
does not make it.

**AND VERIFICATION NEVER CHECKED THE SESSION WAS THE CALLER'S.** It took a
session id from the request and upgraded whoever sent it; the id rides in the
success URL, so anybody handed another student's could have upgraded off their
payment. The session carries the email it was created for, and a mismatch
grants nothing. Found while fixing the code path, and closed because it was
the same function — the wider security sweep is still the one planned before
the trial.

**THE REVEAL FOLLOWS THE GRANT, NOT THE PAGE.** It lived on /PaymentSuccess and
nowhere else, so premium arriving any other way — the webhook first, a tab
closed at Stripe, a success page that errored — was celebrated nowhere. Both
grant paths now write `extra.premium_reveal.pending` with the subscription they
granted; whichever screen shows the reveal first marks it `seen`, on arrival.
Layout plays an owed one once, over any page, lazily loaded:

- **nobody premium before this is ambushed** — they carry no marker;
- **a re-run of a grant never replays it** — the same `pending` is written again
  and `seen` is never touched;
- **never on /PaymentSuccess**, which plays its own and marks it there, and
  **never over the age gate**, which is asked first;
- **a grant since revoked is not celebrated.**

The reveal now claims the Ace stage as `"premium"`, second only to `reacts`,
since Layout can play it over a page where the walker is standing. The verify
response also finally returns `amount_total` and `currency`, which the success
page has been reading for the purchase pixel the whole time — every conversion
arrived as $0, full-price ones included.

### A YEAR 10 CODE IS A GRANT TOO, and it got the lesser moment

The Year 10 codes landed on main beside this, and they are almost certainly the
"code" the request meant. A redemption ended on a static card — a tick and a
sentence — while a paid checkout got Ace dealing the ace: the student handed
Premium by their school was celebrated less than the one who paid. And the
marker could not have helped, because **a code leaves `subscription_tier`
exactly as it was** — the premium lives in `code_premium_until` — so a reveal
keyed on the tier would have been owed and never due.

- `revealDue` asks the question `isPremium` asks: a subscription OR a code
  still running. An expired code is not celebrated, the cancelled-subscription
  rule.
- `redeemPremiumCode` owes the reveal under `codeGrantId(code)`, upper-cased,
  so one code is one reveal however it was typed and a second code is a second
  one. Best-effort: the redemption has already landed, and a missing animation
  is no reason to tell a student it failed.
- `RedeemCode` plays it over the page, PORTALLED (a fixed overlay inside a
  transformed ancestor is not the viewport), with the code's END DATE under the
  headline — a subscription has none and a code always does, and the card it
  replaced printed it. The card stays underneath, so closing the reveal lands
  on the answer rather than on the form. It marks the grant seen on arrival and
  **leaving waits for that write**, or the full load to the dashboard beats it
  and Layout plays the reveal a second time.

**THE FALLBACK HAD NEVER FIRED IN LAYOUT.** `PremiumReveal` keyed its
twenty-second timer on `onContinue`, and every caller passes an inline arrow —
so the timer restarted on every render, and Layout re-renders far more often
than every twenty seconds. The handler rides in a ref now. Harmless on the
success page, which rarely re-renders; on a reveal Layout plays, "an abandoned
tab still lands somewhere" was simply untrue.

Draw it with `scripts/_floorProbe.jsx?v=redeem` and submit `YEAR10ACE` — the
probe injects `markSeen` and `onContinue` so nothing is written and nothing
navigates.

`premiumGrant.test.mjs` and `datePick.test.mjs` hold all of it: 36 injections,
every one biting once the three that could not reach their branch were moved to
the layer that decides, and the one that only checked the overlay was imported
was made to check it is switched on by the redemption. Draw the pickers with `scripts/_floorProbe.jsx?v=dates`
(the real `AgeAnswer`, the SAC grid with two SACs tracked, the session chips
with a day already carrying sessions), in both themes and at 390.

## Strategise opens on what the app knows

**It was a questionnaire about things the app already had on file**, and it was
where the planner sends somebody the moment the runway says "no prep planned".
Four stages: pick the SAC again (the runway's "Plan its prep" carried no id),
then four text boxes — what are you shaky on, which topics, how did the last one
go, what do you want — then one bordered card per day, then the plan. Most
students left the boxes empty, so the prompt read "they didn't name specific
topics" about a student whose weak cards, repeated dropped criteria, untouched
course areas and marks were all one query away.

It is one screen now (`src/pages/Strategise.jsx`), opened ON the SAC by
`?id=`:

- **The chips are the evidence** (`src/lib/strategyEvidence.js`): weak card
  topics, criteria dropped more than once and still open, open mistakes by
  topic, the command-term tier they lose marks on (only past `hasGap`), study-
  design areas with nothing in their decks or quizzes, their last mark in the
  subject, and their target study score. Every chip names its SOURCE and a
  detail they can check on the screen it came from; untick what is wrong, add
  up to four of their own. **Nothing is invented to fill the list** — an
  account with no history in the subject gets the course outline and the copy
  says so rather than claiming "built from your own work".
- **The run-up is one strip** of days. Bar HEIGHT is the minutes, colour AND
  glyph are the aim (CVD), dots are sessions already on the planner, a diamond
  is another assessment (that day seeds as rest). A mouse paints on press and
  drag; a finger paints on TAP, because on a phone a drag is the strip
  scrolling.
- **The prompt is `planBrief`** over the TICKED chips and the PAINTED days, plus
  what is already on the planner that week. The page builds no prompt of its
  own; the test refuses one.
- **The lock and the price are in the footer from the first paint.** A free
  account used to fill all four stages in and THEN read "Couldn't build the
  plan". `pr-24 xl:pr-4` on that footer is the Ace launcher's corner: it sat
  on the Build button at every width below 1280.

Three bugs fixed in the model (`strategise.js`), each verified by putting it
back:

- **The run-up was counted in UTC**, so in Melbourne it began TODAY. `dayKey`
  is `studyLog`'s, and the test pins `TZ=Australia/Melbourne` itself.
- **Every day was capped at the SMALLEST minutes set on any day** — one
  20-minute Wednesday made a 90-minute Saturday a 20-minute one. `applyRules`
  takes `minutesByDay`; the check-in's flat `minutesPerDay` still works.
- **Running it twice stacked a second plan on the first.** A plan's id now
  carries its SAC (`strategyIdFor` — eight characters of the SAC id, a dash, a
  tail; `planTags`' pattern already allowed the dash), and a rebuild replaces
  only that SAC's sessions that are still to come and unticked
  (`sessionsToReplace`). Old eight-character ids match through
  `activeStrategies`' guess, and ONLY old ones: a new-style id handed to the
  guess could be attributed to an earlier SAC in the same subject and deleted.
  The new plan is written BEFORE the old one is removed, with `allSettled`.

Draw it with the network-level harness (`/Strategise?id=`), against a SAC with
a second assessment inside its run-up, an old plan to replace, and a free
account — each changes the footer.

## Friends: the browser could accept its own request

**`friendships_update_either` let EITHER party update a row**, with a check
that only required one of the two emails to be the caller's. So the student
who SENT a request could mark it accepted, and the recipient could rewrite the
requester to anybody. Anybody could be anybody's friend — which is the bound
pranks rest on ("friends only, mutual and accepted"), the condition sharing
rests on, and what two achievements pay XP for. The names on a request were
whatever the sender's browser wrote, so a request could arrive from
"Mr Smith". And the shares had the same shape: insertable by the sender to ANY
email, friend or not, with a free-text message on it.

**Every friendship and share write is the server's now** —
`getFriends` / `lookupFriendCode` / `requestFriend` / `respondFriend` /
`cancelFriend` / `removeFriend` / `shareWithFriends`, reached through
`src/api/friendsApi.js`. Names come off the profiles; only the recipient may
answer; either side may remove (it was requester-only, so a student who had
accepted somebody could not remove them and the button silently did nothing);
a declined request is never re-sent; a request both ways is a yes; requests
are capped per day and while waiting; a share goes only to ACCEPTED friends and
its content is read off the sender's OWN rows. `getFriends` returns no other
student's email — a friend is a name and a friendship id.

**MIGRATION 0042 TAKES THE BROWSER'S WRITE POLICIES AWAY, AND IT GOES ON AFTER
THE DEPLOY**, not before: the client before this release writes these tables
directly, so applying it first switches friend requests and sharing off until
the new client ships. Until it is applied the hole is simply still open.
`PENDING_run_me.sql` still has not been extended past 0035, so everything from
0036 on, 0042 included, is applied by hand.

**A CODE, NOT A SEARCH.** Students mostly do not know each other's email, and a
username search would let anyone find any student by trying names — a directory
is the wrong thing to build for minors. Every account gets `ACE-XXXXX`
(`friends.js`: five characters from an alphabet with no 0/O/1/I/L, minted into
`extra.friend_code` on first ask) and a link, `/Friends?add=`. **Opening the
link ASKS** — it looks the code up and offers "Add <name>?"; it never sends on
arrival, because links get forwarded. Lookups are rate limited because a lookup
names the code's owner. Email still works and answers identically whether or
not the address has an account.

**A link opened while signed out survives the sign-in** (`pendingFriend.js`).
Sign-in always returns to the root, so the one moment the link exists for was
lost; it is kept for a day and the app takes them back to the invite once.

**THE NOTES ARE THE WHOLE VOCABULARY.** A share carried a free-text box, which
made it a direct-message channel between students the app could not moderate —
the reason 0034 refused free text on Compete and pranks shipped without any.
`SHARE_NOTES` is a fixed list; the server accepts a note id or nothing, and
`shownNote` refuses to draw an OLD row's message unless it is one of the notes,
or every share sent before the channel closed would keep it open.

**The page is one page.** A coach line, a crew hero with a giant friend count,
an inbox panel, a featured panel and five tabs announced one pending request
four times, while the friend rows said nothing about the friend (a
`streak_days: 0` placeholder never filled) and Remove sat behind a hover a
phone cannot do. Now: waiting on you (only when there is something), then
your code beside a box for theirs, then your friends with streak and rank and
their actions visible, and requests waiting on them as chips. **The code sits
ABOVE the list** — it is what a student opens this page to find or hand over,
and under a long list of friends it was a scroll away on exactly that visit. **Ladder is gone** —
`FriendsLeaderboard` is deleted and "Where you stand" opens
`/Ranked?tab=board&scope=friends`, which Ranked now honours. **Received AI
results are shown**: they were written and displayed nowhere, a share into a
void. The flashcard shelf's and AI history's share paths go through the server
too; the shelf's read `User.list()` — every account on the site — to name its
friends.

`friends.test.mjs` holds the model, the kept link, and scans for each piece of
the fix (no client writes friendships or shares directly; only the recipient
answers; names never come off the request; notes only; the migration's
policies). 43 injections across both files, every one biting — two only after
their fixtures grew the case (a flagged topic with a 0% miss rate, a repeat
fixed every time).

## Study groups: a class, not a chat room

**Joining by code had never worked, and everything that did work was unsafe.**
The page wrote `study_groups` from the browser under policies written for a
feature that trusted its members:

- **A code could not be looked up by the people it was for.** A group is
  readable only by its members, so a non-member's lookup came back empty —
  "Invalid code" for every code ever shared.
- **Any member could rewrite the group** — rename it, empty the member list,
  set `owner_email` to themselves — because the update policy asked only that
  they still be in it afterwards.
- **Anybody could post as "system"**, so "Sam was removed for cheating" was
  one insert away, in the app's own voice.
- **The chat was free text between minors**, checked for swear words in the
  SENDER'S browser and nowhere else, blind to bullying that swears at nobody,
  and impossible to delete. The exact thing 0034 refused for Compete.
- **An import said "Failed" after it had worked.** The cards were created,
  then the import count was written to a row only its SHARER may update — so
  everybody the share was for was told it failed, tapped again, and got the
  deck twice.
- And every member could read every other member's email off the row.

**Every group read and write is the server's now** (`getGroups`, `getGroup`,
`lookupGroupCode`, `createGroup`, `joinGroup`, `leaveGroup`,
`removeGroupMember`, `resetGroupCode`, `deleteGroup`, `postGroupPhrase`,
`shareToGroup`, `importGroupItem`, `reactToGroupItem`, `removeGroupItem`,
`setGroupSacSharing`), through `groupsApi`. `src/lib/groups.js` is the rules,
imported by the server. **Migration 0043 takes away every browser policy on the
four group tables, reads included** — the reads were what published the
addresses. Apply it AFTER the deploy, like 0042. A member is a name and a
profile id; nothing returns an email.

**THREE DECISIONS, ALL THE STUDENT'S CALL AND ALL MADE:**

- **Set phrases, not a chat.** `GROUP_PHRASES` is the whole vocabulary ("Who's
  studying tonight?", "Phones down, 25 minutes?"), drawn by ID so a row whose
  stored text was edited still prints the phrase, rate limited per student per
  group, named off the profile. Reactions on shared items are four glyphs. The
  one free line in a group is its NAME, which refuses links, handles, emails and
  phone numbers — the ways a group of fifteen-year-olds gets moved somewhere
  nobody can see. Old free-text messages and old client-written "system" lines
  are not drawn at all, `shownNote`'s rule.
- **Code or link, and the owner can remove.** Opening `?join=` ASKS — it never
  joins on arrival, because links get forwarded; a code TYPED into the box is
  that choice and joins. Removed is permanent for that code (`extra.removed`),
  and the owner can mint a new code if one leaks. Nobody is ever added without
  their own tap: the old "invite friends" wrote other students into a group
  directly, which is how a group named after somebody gets them as a member.
  Codes are `GRP-` plus six from the friend-code alphabet; the old
  eight-character codes on existing groups still work. Thirty members, twelve
  groups a student, three new groups a day.
- **The group LEADS with this week.** Counted minutes on the league's own
  Monday (`countableStudyMinutes`, paged and ordered), so it cannot tell a
  student a different week from the board. **Somebody who has not started is
  COUNTED, never NAMED** — "three haven't started" is a fact about the group; a
  list of who is a list of who to have a go at. SAC dates appear only for
  members who switched it on PER GROUP, and as the subject and the day, never
  the planner title, which is free text the student wrote for themselves. The
  page counts the days off its own local today, because the server's is UTC.

**`ownShareContent` is the one reading of "what may be shared"**, used by both
`shareWithFriends` and `shareToGroup`. Two copies of "what leaves" is how one
of them starts leaking; `friends.test.mjs` was repointed at the helper.

**`casUpdate` is a compare-and-set on `updated_date`.** PostgREST has no
transaction across calls, so two students joining in the same second would
each append to the list they read and the second write would drop the first.
The join re-checks the refusal rules against the row it is writing.

**An import creates the rows FIRST, as the importer, then records it** — and a
failure to record is logged, never reported as a failed import, because the
rows exist.

`GroupDecks.jsx` was mounted nowhere and is deleted with `GroupChat` and
`GroupResources`; `group_flashcard_decks` is closed by 0043 rather than left
open. Study groups is in both navs now — its only entrance was a link inside
the flashcard share dialog. Account deletion leaves every group with `purge`
(your calls and shares go too) and deletes the ones you started.

**`GROUPS` IS A BASH BUILTIN.** A fixture switch named `GROUPS=empty` silently
does nothing, because bash owns that variable (the user's group ids) and the
child never sees it. The harness uses `NO_GROUPS=1`.

**Not fixed, recorded:** `compliance.js` says the 13–15 band gets "no social
surfaces", and `maySeeSocial` gates only whether somebody can be a MARKET
subject. Friends, groups, Compete and the boards are all open to that band.
With no free text left on any of them the risk is much smaller than it was,
but the policy line and the product still disagree, and it belongs in the
security sweep before the trial.

**What could not be verified here:** none of the group endpoints ran against
the real database — the container has no service key. The server boots, every
endpoint answers 401 without a token, every column it names passes
`dbColumns.test.mjs`, and `groups.test.mjs` holds 44 checks, every one of the
34 injections biting against a green baseline. Draw it with the network-level
harness against `/StudyGroups` and `/StudyGroups?g=<id>`.

## Guides are retired

**/Guides is gone, by request.** It began as a page of student-written posts,
open to every signed-in student. It was then rebuilt from the examiner
profiles, the mark split and the technique science, with a "How it's marked"
section on each subject hub. Both the page and the hub section are now deleted.
The nav entries and Ace's map entry went with them. Old `/Guides` links
redirect to `/Help`.

Three things outlived it on purpose:

- **The examiner-data corrections stay.** Specialist's and Media's exam
  formats now agree with their own mark splits, and the General Maths
  growth-factor line no longer names the same number twice. The MARKER reads
  this text on every call. `markingPrompt.test.mjs` now holds both checks,
  reading the profile through `getExaminerPrompt`. The student-facing accessor
  `examinerProfile` had no other reader, so it went.
- **Migration 0044 still has to be applied.** It takes away read and write on
  `study_guides` for everyone but each post's author. Until it runs, the old
  posts are readable through the API by any signed-in student.
- **Account deletion still removes those rows** ("Study guides" in
  `accountTables`).

`MarkSplitList` stays, because it is the hub's own mark split.

## A placed Ace arrives, settles and reacts

**"Improve the Ace animations in all the places where he is static, like the
planner — instead of feeling slapped on, make him more dynamic."** AceBody
already breathes, blinks and follows the pointer, so what read as a sticker
was not the drawing. It was three things about how he was placed:

- **He was there on the first frame.** He now ARRIVES (rise, hop or slide) a
  beat after the content he belongs to.
- **He held one pose forever.** AceBody only fidgets from a RESTING pose
  (stand, happy, peek, offer), so every placement handed "point", "think" or
  "wave" never moved again. The pose a placement asks for is now what he DOES
  on arrival (or whenever it changes). After that he settles (`settleFor`)
  into the nearest resting pose, where the fidgets reach him. Sleep stays
  asleep.
- **Nothing beside him changed him.** A page tells him what happened through
  `useAceCue`, named for the EVENT rather than the pose, so one event gets the
  same reaction everywhere: `added` (a SAC tracked, a request sent), `done` (a
  session ticked ON; un-ticking is a correction, not news), `copied`, and the
  held hover reactions `eager` and `point`. A hover reaction ignores touch.

`src/lib/aceSpot.js` holds the rules as pure functions and
`src/components/ace/AceSpot.jsx` is the wrapper. Every placement on the
planner, Dashboard, Friends, Mistake bank, the Pomodoro break, What to test,
Mind maps, the Progress verdict, session complete and the strategy check-in
goes through it.

**CALM, ON PURPOSE.** A fidget every 8–12 seconds (`CALM_IDLE`, passed to
AceBody as `idleEvery`) rather than his corner's 3–7, because these sit on
screens somebody is working on. He holds still while ANY text field has focus,
and while a reaction plays. A mascot that moves while you write is one you
switch off. **Under reduced motion he is exactly what he was before**: the
pose asked for, with no arrival, no settling and no reactions. That is why the
break screen passes `pose="sleep" intro="yawn"` rather than `pose="yawn"`:
reduced motion must show him asleep, not mid-yawn.

**`hold` is for mid-task.** The check-in holds "think" while a plan builds,
because a fidget there reads as not working.

**Deliberately left alone:** the flashcard reviewer's Ace, whose own comment
explains why he does not react per card (it happens dozens of times a
sitting), and the ones that already perform (AceDeal, PremiumReveal,
QuizTable, AceHost, StreakCelebration, the AI loading screen).

The three hover reactions live in small components (`StreakStart`,
`EmptyBank`, the runway's `EmptyHeader`), so a hover re-renders a card rather
than the Dashboard or the planner.

`aceSpot.test.mjs` holds 18 checks, and all 26 injections were caught against
a green baseline. It pins `RESTING` and every pose named here against
AceBody's own tables, refuses an easing framer throws on, and checks that the
keyframes and their `times` agree in length. The typing watch removes exactly
the listeners it adds: the first draft added an anonymous `focusout` listener
that no unmount could remove. To check motion, sample `data-ace-pose` over
time rather than judging one frame. The harness's TIMELINE probe does that,
and found nothing a screenshot could have.

### He blinked faster the longer a tab was open

**"Ace is blinking way too quickly, calm it down."** Two causes, and the first
one was a leak rather than a setting.

- **ORPHAN BLINK CHAINS PILED UP.** AceBody and SpadeFace each scheduled their
  own blinks with two timeouts (close, then open and schedule the next), and the
  cleanup cancelled only the first. AceBody's effect re-ran on every change of
  `p.lids`, which most fidgets make, so a re-run during the 110ms the eyes were
  shut left a chain nothing could stop. Fidgets come every few seconds, so the
  chains accumulated and the blinking sped up for as long as the page was open.
  `startBlinking` (`src/lib/aceBlink.js`) owns both timers and its stop cancels
  both and reopens the eyes; `useBlink` is keyed on a BOOLEAN, so a pose that
  opens his eyes a little wider no longer restarts the clock.
- **A BLINK WAS A FLICKER.** The eyes were UNMOUNTED for the length of a blink
  (`shut` read the blink), so they vanished and popped back. `shut` follows the
  pose now, the lid animates closed and open, and the pupil is CLIPPED to the
  eye so it goes behind the lid instead of popping out first. The clip id comes
  from `useId` with its colons stripped, because they do not belong in a
  `url(#…)` reference and a broken reference is silently ignored.

The rate is calmer too: 5–11 seconds between blinks (a person's rate reads as
nervous on a mascot), still random so it never falls on a beat. Measured on the
real page: 9 blinks in 90 seconds, each lid closing in 60–90ms.
`aceSpot.test.mjs` drives the scheduler on a fake clock: a hundred restarts
mid-blink must not raise the rate, and every guard was checked by putting the
bug back. To measure it in a browser, read the eye ellipse that carries a class
(the clip copy has none). Before this fix, the eye being absent was what a
blink looked like.

## Every leaderboard is one card tournament

**"Rework all the leaderboards. They need to feel calm, aesthetic, with cool
animations, utterly premium."** There were three boards and they disagreed
about nearly everything that is not a number. Ranked's podium was three tinted
cards; the League's was three coloured blocks; the study-group week had none.
Ranked measured gaps against the upper median of every gap, ties included; the
League used the true median of the real gaps, floored at one. That is three
answers to "how far apart are these people" on three screens a student moves
between in one sitting.

There is one kit now. `src/components/boards/` is the drawing and
`src/lib/boardKit.js` is the arithmetic. Ranked (Board and All time, every
scope), the League and the group week all deal the same table.

### The top three are dealt, and the Ace lands last

`CardPodium` is the signup deal's felt, held still (`felt-still`). First holds
the Ace of spades, second the King, third the Queen. They are real
`PlayingCard`s with real faces, on white stock in both themes, because an Ace
is always earned and this is the one place a student sees somebody else
holding it.

On arrival the plinths come up out of the table and each card is dealt face
down. The back is the student's own if they bought one. The cards turn over
third, second, first, then the medallion and the figure arrive and the figure
counts up. After that the table holds still, except for one pass of light
across the Ace every nine seconds. `DEAL` holds the timings and the test holds
their order.

**A CHANGE IS NOT A RE-DEAL.** If a scope switch puts somebody new in second,
their medallion flies up from the row it was on (a shared `layoutId`). That
flight is the change.

**THE MEDALLION SITS ACROSS THE CARD'S EDGE, NOT ON ITS FACE.** There are two
reasons and both are about the flight. A card face is `overflow-hidden`, so it
would clip the medallion landing on it. A face is also hidden while it turns,
so a medallion on it would fly invisibly. For the same reason nothing on the
path clips: not the felt, and not the ledger. The plinths stand on a rail
inside the felt's padding, so its rounded corners cannot cut a step off.

### Rows race, keyed by the person

`LedgerRow` is the shared row. It has fixed lanes for the place, the movement,
the avatar, the name and the figure, and it carries `layout="position"`. It is
keyed by the PERSON, never the place. So when the board under it changes, a
student who was 6th and is now 3rd SLIDES there rather than a different name
appearing in the slot.

Leaving rows use `AnimatePresence mode="popLayout"`, so the rows that stay start
racing at once. In default mode a leaving row held its place through its own
exit and the race started a beat late.

**AND popLayout REPLACES A CHILD'S `ref`.** It clones every child with a ref of
its own. The ref the dock observed your row through was silently swapped out,
so nothing would have followed you. Boards pass `rowRef` instead and
`LedgerRow` merges the two. The test refuses a `ref=` on a `LedgerRow`.

### Gaps, on one scale

The scale is twice the median of the REAL gaps (`gapScale`). Ties are left out,
because the ATAR steps in 0.05s. On a board with a lot of ties, counting them
dragged the median toward nothing and drew every real gap as full. That is the
League's old answer, now Ranked's too.

`gapsOf` and `countFrame` each tripped on `Number(null) === 0` on their first
test run. A missing figure drew as a whole score behind, and a null target
counted to zero. This is the trap's twelfth module.

### Live numbers: count on change, print on a new quantity

`LiveFigure` counts from the old value to the new one when a live refresh
moves somebody's figure. An increase flashes the brand green for a moment. A
decrease is printed and left alone: a board that turns a number red because
somebody else studied is editorialising.

Switching XP to study time is a new QUANTITY, not a change in anybody's figure,
so it is printed rather than counted across. Only the podium counts in on
arrival. Thirty rows all counting from zero is a slot machine.

### Your row follows you

`MyRowDock` covers the case where your row leaves the screen. It holds on at
the edge the row left by: the TOP if you scrolled past it, the BOTTOM if you
opened a long board from the podium. The arrow points at the real row, and a
tap scrolls back and pulses the row.

**THE OBSERVER ONLY REPORTS A CROSSING.** A jump or a fling can carry the row
from below the screen to above it with no frame in which it was visible, so the
dock stayed at the bottom pointing down at a row that was now above. While the
row is off screen, the dock reads its edge on scroll.

**THE BOTTOM DOCK STOPS SHORT OF ACE'S CORNER.** His launcher is
`fixed right-4 bottom-24` on a phone. A full-width dock drew straight over him,
and the old pinned bar had always done so. The test measures the launcher's
footprint against the dock's offsets at each breakpoint. Hiding him while
somebody is scrolled past their own row would switch the mascot off for
reading a leaderboard. On a phone the dock drops its movement chip, which is on
the row anyway, so its label is not truncated.

### Where each board puts it

- **The League** podium carries the payout on each step (crest, credits, XP,
  all from `grantForLeague`). The ledger now starts at fourth
  (`WeeklyBoard from=`), so the top three are no longer drawn twice. The
  payline is the ledger's top edge. One `LayoutGroup` wraps the table and the
  ledger in League.jsx, or the two never share an id.
- **The group week** deals a small table once four people have started. With
  three, three places is everybody. It drops the movement lane, because a
  group has no snapshot.

### What was verified

34 injections were run against a green baseline, checking both the exit code
and the FAIL output, and every one bit. The real /Ranked and /League were drawn
against network fixtures in both themes and at 390. The reveal, the race, the
dock at both edges and the live count were sampled over time.
`scripts/_floorProbe.jsx` has `?v=board` (with a "Simulate a live refresh"
button and a Friends scope that really filters), `?v=league` and
`?v=groupweek`.

## A student's account columns are the server's, and AI needs a sign-in

Two gaps, closed together:

- **`invokeAI` and `invokeAIStream` answered signed-out callers.** A "legacy
  path" for the Base44 login waved a request with no token through with a
  warning and no limits, so anybody on the internet could spend the Anthropic
  budget. Both refuse now, and every route that takes a file runs
  `requireSignIn` BEFORE multer, so an unknown caller cannot fill a 512 MB box.
- **RLS asked whose row, never which columns.** A student could set their own
  tier, XP, credits and board figures from the console. Migration 0045 keeps
  the old value of everything not on an ALLOWLIST (`guard_user_profile`), so a
  new column is protected by default. `extra` is the reverse: the server's keys
  are listed (`server_keys`), and **a new purchase or award stored in `extra`
  must be added there**. `accountLock.test.mjs` reads both lists.

**A refused column does not error.** The write succeeds and the column does not
change, so a page adding one from the browser looks like it works. Go through a
server function. `syncAccount` ends a lapsed plan and `recordQuizTime` counts a
quiz's minutes once; both used to be browser writes. **Apply 0045 AFTER the
deploy**, like 0042 to 0044.

## Premium codes (the Year 10 program)

A student taps "Have a code?" on /Subscription, types their name and a code,
and gets Premium for the code's `days` (21 for `YEAR10ACE`) with no card.
`src/lib/premiumCodes.js` holds the rules and is imported by both sides;
`redeemPremiumCode` in `server.mjs` is the only writer of redemptions.

**`user_profiles.code_premium_until` is DERIVED, never written by the app.** A
trigger in migration 0041 keeps it equal to the latest unrevoked row in
`premium_code_redemptions`, so the Supabase table editor is the admin panel:
set `revoked_at` to block somebody (it ends at once, and a revoked account can
never redeem ANY code again), flip `premium_codes.active` to stop a code.
A second trigger keeps a student's own JWT from writing the column, because
RLS lets students update their own profile row.

**It is not the trial.** `trial_ends_at` stays unwritten (pricing.test pins
that). Every "is this person Premium" check goes through `isPremium` /
`tierIsPremium`, and `premiumCodes.test.mjs` refuses a screen deciding off
`subscription_tier` alone — five of them did, and would have left a code
student looking free in the nav, the planner and the companion.

## A quiz being made follows you to the next page

**"When someone begins creating an AI resource, have there be a progress bar
showing how close it is to being done if they click onto another page while
waiting, and make sure it says."** A generate runs for twenty seconds to a
couple of minutes. Leaving the page never stopped the request, but nothing on
any other screen said it was still going:

- a **quiz** saved itself silently, so a student back on the shelf who did not
  see it yet pressed generate again;
- a **deck** went into a draft that only came back if they happened to reopen
  the flashcard screen;
- **Active Recall's** questions landed in a component that no longer existed,
  and were lost.

A creation is a JOB now (`src/lib/jobStore.js`), owned by no page, and
`JobTray` is a floating card that shows it on every page. It covers the three
the student chose: making a quiz (and reshuffling one), flashcards from notes,
and Active Recall questions. `src/lib/aiJobs.js` is the model and
`aiJobs.test.mjs` holds it: 49 checks, 45 injections, every one caught against
a green baseline.

### The bar is counted, never timed

The tempting bar eases toward 95% on a clock. Every position on it is a guess,
which is the "figure with nothing behind it" this app refuses everywhere else.
The model writes JSON and the server already streamed it, so the server counts
each question or card as it CLOSES (`createItemCounter`). That count fills the
bar: "6 of 10" means six questions exist.

- **`progress: true` turns `invokeAI` into server-sent events**: `progress` as
  items close, `done` with the parsed result, `error` with the message, and a
  heartbeat every eight seconds. Only a schema call is counted, and only when
  the caller asks. Every other call still gets plain JSON, and every tier check
  has already run, so a refusal is still an ordinary status code. The
  schema-fallback retry is counted too, or a retried generate would sit at
  zero.
- **The client times a counted call on SILENCE**, not in total. A thirty-card
  deck can genuinely write for longer than two minutes, and the heartbeat is
  proof it is still going. A connection that closes without `done` is a
  failure, never an empty success.
- **Before anything can be counted, the bar holds still**: files uploading, or
  the model reading them. A sheen passes over it and the line says which wait it
  is. Where the student set no count ("every card it supports") there is no
  denominator, so the line says "14 so far" and the bar does not pretend.
- **The stage bands only stop the bar running backwards.** They are layout, not
  data. The printed count is the measurement.

### Hold for review

Nothing new saves itself. A quiz was already saved by its generator, and Open
lands on its pre-sit table (`/Quizzes?open=`). A deck keeps its Save Deck step,
and Review reopens the preview. An Active Recall set keeps its Start. A held
result is kept in sessionStorage, so a reload does not lose it. A RUNNING job
cannot survive a reload, because it is a request in this tab, so the card asks
before the tab closes. Any running job holds the app still (`BUSY.AI`), because
uploading and saving are longer than the model call that `invokeLLM` already
claims.

### The generator cannot hand back its own result

**It is a closure over the mount that STARTED the job.** A student who leaves
and comes back is looking at a different mount, whose state that closure cannot
reach. Driving it found exactly that: the dialog reopened on the skeleton, the
job finished, and the new mount never heard. So the generator only marks the
job settled. Whichever mount is watching it takes it (`watchStep`,
`useJobView`), toasts, closes the dialog, and opens the preview.

**WATCHING IS NOT DRAWING, and the first version confused them.** The deck
screen's skeleton sat under a warm-up quiz, below the fold at laptop height. It
counted as showing the job, so it hid the card, and the student was left on a
page that looked idle. There are now two counted claims:

- a page that will take a settled job **watches** it, which stops a "Ready"
  card flashing for one frame;
- a bar actually **on screen** (`JobBar claims`, an IntersectionObserver)
  stands the card down while the job runs.

The counted bar now leads the skeleton, above the warm-up quiz. A phone's quiz
dialog also scrolls to the top when a job starts, or the line lands above what
can be seen.

### What driving it found

- **The page crashed the moment a generate started.** `show` read
  `showAIDialog`, which was declared further down, so it hit the temporal dead
  zone on the first running render. Nothing caught it because nothing calls
  `show` until a job exists. The card kept counting over the error screen.
  The test now checks that every name `show` reads is declared before the hook.
- **Study read `?tab=` once, on mount.** Review from a page already on Study
  landed on the timer. Re-keying on the query alone was not enough: picking a
  tile does not rewrite the URL, so the address could already say
  `?tab=spaced_repetition`. It is keyed on `location.key`, which is new on
  every navigation.
- **The warm-up quiz said "while we build your cheat sheet"** in the quiz and
  flashcard generators. The copy was written for one screen and reused on
  three. `LoadingQuiz` takes `making` now.
- **A double press reads the store, not the render.** The second press lands
  before React has re-rendered with the first job.

One job per lane. A reshuffle IS a quiz being made, so it shares the quiz lane.
A finished job in a lane is replaced by a new one; a running one never is.

Draw every card state with `scripts/_floorProbe.jsx?v=jobs`. To drive it for
real, run `server.mjs` with `ANTHROPIC_BASE_URL` pointed at a slow fake that
streams Anthropic's event format. Then generate, leave mid-count, and watch the
card fill, turn Ready and land on Open. Do this in both themes, at 390, and with
reduced motion. The harness's `page.route(...).continue()` is what lets the real
request through.

## The English Mentor answered a long essay with "…"

**"Someone submitted a long essay and it just replied with …"** One cause, and
it is a model fact rather than a chat bug: **the current models THINK BY
DEFAULT, and the thinking counts against `max_tokens`.** The chat's stream
capped a reply at 2048 tokens, written when the default was Sonnet 4.6, which
does not think unless asked. Sonnet 5.5 omits nothing: on a short question it
thinks a little and the cap still fits; on a long essay it thinks a lot, spends
all 2048 thinking, and stops with `stop_reason: "max_tokens"` and not one text
token. The server called that `done`, the client got an empty string as a
success, and the bubble printed "…". The student was billed for the whole cap
and given nothing, and only on the input they most wanted marked.

Reproduced against a fake model that thinks before writing, then fixed in three
places (`src/lib/replyRoom.js`, `replyRoom.test.mjs`, 8 checks, 19 injections
all biting):

- **THE CAP IS THE REPLY PLUS ROOM TO THINK** (`replyCap`). 2048 for a chat
  reply and 8192 for a one-shot tool are still the REPLY sizes; a model that
  thinks by default gets `THINKING_ROOM` on top. A cap is a ceiling, not a
  spend, so a reply that already fitted costs the same; what changes is the
  case that paid for a whole cap and delivered nothing. `thinksByDefault` is
  every Claude 5 model; the 4.x ones (Sonnet 4.6, Opus 4.8, Haiku 4.5) do not.
  **An unknown id gets the room**: unused room costs nothing, and missing room
  is an empty reply.
- **A REPLY WITH NO TEXT IS AN ERROR, NEVER `done`.** The stream tracks whether
  any text arrived and, if none did, sends `error` with `emptyReplyMessage` for
  the stop reason — ran out of room, a refusal, or nothing at all.
- **THE BUBBLE SAYS WHY, IN THE REPLY'S PLACE.** "…" said nothing, and the
  reason (when there was one) went to a toast that disappeared. The failed
  bubble prints the sentence in a muted ink, offers Try again and not Copy, and
  is left OUT of the next prompt's transcript — it is the app's sentence, and it
  went back to the model as something "You" had said.

**The guard scans for the next one.** Every literal `max_tokens` under the room
must sit in a request whose model does not think by default — today only Ace,
on Haiku 4.5. Point Ace at a Claude 5 model and the suite fails naming the
line, which matters twice over: it also sends `temperature`, which the Claude 5
models reject outright.

The non-streaming path was never at risk: it caps at 32000.

### An empty reply is free, and Monday finally refills

**"Make empty replies free."** A reply with no text takes NO chips, no burst
and no free-tier use — nothing a student can see — and the bubble says "It cost
you nothing." Only the SERVER may say that (`emptyReplyMessage(r, { free })`):
a reply stopped from the browser may still have been written and charged on the
far side, so the chat's own fallbacks never claim it.

**FREE TO THE STUDENT, NEVER TO THE BACKSTOP.** The real cost still goes on the
dollar ledgers (`weekly_ai_cost_micros`, and the free tier's lifetime one),
which is what keeps a run of empty replies inside a ceiling rather than spend
with none. `chipCharge` and `weeklyLedgerPatch` in `chips.js` are the decision,
pure, and `recordTierUsage` writes through them. The chip count is written even
when the charge is zero, because the first call of a week is what rolls it over.

**THE METER HAD A DOLLAR FALLBACK THAT TURNED A FREE REPLY INTO CHIPS.**
`chipsSpent` read the dollar ledger whenever the chip count was zero, for rows
written before 0033. Those rows all belong to past weeks, so it had stopped
being dead and become wrong: an empty reply as the week's first call would have
printed its cost as chips spent. It is gone.

**"IT REFILLS MONDAY" WAS UNTRUE FOR THE STUDENTS WHO USED THE MOST.** Found in
the same function. The weekly ledger rolled over only when a call was RECORDED,
which happens after the gate reads it — so a student who emptied their stack
was refused on Monday, nothing was recorded, and the week never turned over.
Anybody at the dollar ceiling could not reach Ace either. `ledgerIsCurrent`
reads a ledger stamped with an earlier Monday as nothing, and every reader goes
through it: the server gate, the client meter, and the write. A row with no
stamp is read as written (the column is `not null`, so only a fixture lacks
one). The server's week now has ONE copy, `src/lib/utcWeek.js`, which slate.js
re-exports and `currentWeekStartUTC` returns; `weeklySpendMicros` has one copy,
in chips.js. `chips.test.mjs` holds the arithmetic, the boundary at Monday
00:00 UTC and the server's wiring; 21 injections, every one caught.

## Voice / UX guardrails (from prior decisions)

- **Tone**: chill motivational coach. Never cocky.
- **Banned words**: "Don't", "Fix it", "No excuses", "Embarrassing", "Move".
- **Primary green** `#58CC02` (Duolingo-like). XP orange, streak red, chart-3 blue, chart-4 purple. Use design tokens, not raw hex.
- **Static Tailwind classes only** — JIT can't see template-string class names. Recurring gotcha.
- **Streaming AI for prose tools, NOT JSON tools.** In the unified chat this is
  the `artifact` spec on a tool in `chatTools.js`: declaring one switches that
  send to a single non-streaming schema call. Cheat sheet, exam questions and
  the line memoriser all take that path.
- **Collect nothing you don't use.** The recurring bug in this app is asking the
  student something and then ignoring the answer — the study intent was
  discarded on close, the duration they picked was never read, the ATAR
  components were computed and never shown. If you add an input, wire it through
  the same session.
- **FOCUS MODE IS A BLACKOUT AND IS NOT THEMED.** Both focus screens (the
  pomodoro's and blurting's) painted themselves `bg-foreground` with
  `text-surface` on top — a hand-rolled inversion that reads as "the ink
  becomes the page". It only holds in light mode: in the dark `--foreground`
  is near-white and `--surface` is a dark navy, so the one screen in the app
  that must never be bright came out as a WHITE page with dark text. The
  ground is a literal `#0A121F` now and the ink is literal white, in both
  themes — a token that flips underneath a deliberate inversion is the bug,
  not the fix. Watch for `text-background` in the same blocks: on a dark
  ground it is black on black.
- **A widget that floats over the app is still one of the app's panels.** The
  pomodoro timer was styled in isolation and it showed in the dark: a 2px
  border at /40 in the brand green, which on a dark ground reads near
  full-strength and rings the thing in neon (while saying "running" for the
  third time, beside an orb and a label that already do); `shadow-lg`, a BLACK
  shadow, so the one genuinely floating element on screen had no elevation at
  all on a near-black page; a translucent blur that muddied it over dark
  content and bought nothing; and `font-mono` digits, where every other number
  in the app is `font-display` + `tabular-nums`. It wears `card-soft on-table`
  now — the app's own panel and its own dark elevation — and the tone lives on
  the orb and the word, which is where it was already.
- **CHANGING THE LENGTH OF A BLOCK RESETS THE BLOCK**, and it used to reset
  nothing. `settings.workTime` moved and `timeLeft` did not, and elapsed here
  is not stored — it is DERIVED as `total - timeLeft`. So sliding the total up
  while the remainder stood still INVENTED the difference: 25 → 50 on an
  untouched timer made the app believe twenty-five minutes had been studied,
  and a reset then SAVED them and paid XP for them. The other direction drew
  the orb past a full turn. Neither threw; the arithmetic was correct about the
  wrong pair of numbers. The block restarts now, and whatever was genuinely
  studied is banked FIRST — a student who has done ten real minutes and decides
  to stretch the block must not lose them, which is the same error pointed the
  other way.
- **The running timer is a clock, not a glyph beside a number.**
  `PomodoroOrb` — a green (amber on break) face that glows, with an arc for how
  much of the block is left and a hand that steps 6° every second. The arc is
  an explicit SVG arc path with sweep-flag 1, NOT a `strokeDashoffset` on a
  circle: the dash idiom is ambiguous about winding and the first version ran
  anticlockwise, which on a clock face is the one thing it must not do. It
  draws from `left` and `total` and nothing else, so the ring cannot disagree
  with the digits next to it, and with no `total` (older saved state) the ring
  is simply not drawn rather than drawn against a guess. Its glow is TWO STOPS
  BELOW FULL STRENGTH — a tight edge and a faint bloom, the same idiom
  BrandMark uses. One `drop-shadow` at the token's full alpha is fine on cream
  and comes out as a fuzzy smear on dark, where there is nothing to absorb it.
- **A draggable thing that is also a link separates the two by DISTANCE, not
  by target.** The floating timer's whole interior is the link to Study, and
  the drag handler bailed on anything inside it — so `cursor: grab` sat over
  about twelve pixels of padding that could actually be grabbed. A press
  anywhere starts a drag now; under 4px of travel it was a tap and the link
  fires, over it the click is swallowed on the capture phase.
  Three things that had to be right, in Layout's `handlePointerDown`:
  **capture LATE** (a captured pointer retargets the click to the capturing
  element, so capturing on press meant a tap silently did nothing);
  **listeners attached for the widget's lifetime, not while dragging** (keyed
  on `isDragging` they only went on after React re-rendered, and a quick flick
  finished before anything was listening); and **`setPointerCapture` in a
  try/catch**, because it throws on a pointer that is already gone and the
  throw would abort the rest of the move handler.
- **A suggestion that says "I'll build it" has to build it.** Ace's WhatToTest
  panel used to fill in two form fields and stop, leaving the student to scroll
  down and find the start button. `startFromSuggestion` takes the pick all the
  way into the session. It carries the choice in a ref, not state: the pick
  arrives in the same tick that sets the subject, so reading state would build
  the session for whatever subject was selected BEFORE they picked.
- **ONE LOADER, AND A STUDENT MUST NEVER SEE TWO IN A ROW.** `AceShuffle`
  shipped and the generic spinners were left where they were, so the commonest
  wait in the app played BOTH: a green ring while the page's chunk arrived,
  then the riffling deck while its data did. One navigation, two different
  loaders, in sequence — which reads as the app having started over rather than
  as one wait continuing.
  `App.jsx`'s `PageFallback` was the worst of them by exposure, because all 24
  pages are code-split so it fires on EVERY navigation. Its own comment said
  the ring "matches the auth one below it — same size, same tokens — so the two
  never look like different states of the same wait": the right instinct
  pointed at the wrong pair. The one it had to match was the one that comes
  NEXT, a tenth of a second later, on the same screen.
  Nothing spins a ring now, and 68 `<Loader2>` across 44 files are gone.
  `aceLoading.test.mjs` scans for both idioms, because each renders perfectly,
  passes lint and the build, and is simply a DIFFERENT loader from the one
  either side of it — the same invisible class `quizScore.test.mjs` and
  `fnResult.test.mjs` exist for.
  Three sizes and they are the three places a wait appears: `sm` in a control
  or beside a line of text, `md` beside a heading, `lg` alone in a panel —
  which is what `AceLoading` wraps, with the sentence under it.
  **A REFRESH GLYPH THAT TURNS IS NOT A LOADER** and the scan leaves it alone:
  `RefreshCw` spinning is the control saying it is working, in the control's
  own place. Shimmer skeletons (`AISkeleton`) are not loaders either — a
  skeleton is the shape of the content, which is the better answer wherever one
  can be built, and is why `AceDeal` deals cards onto the real grid.
  **THE INK IS A NAMED PRESET, NOT LOOSE PROPS.** `ink="floor"` exists because
  the Compete floor renders in literal ink in both themes, so a token card is
  cream on the felt in light mode and invisible in dark. It is a preset after
  the loose version shipped a bug: the card was given the floor's ground and
  THE FACE WAS NOT, so the spade stayed `fill-foreground` — near-black on a
  near-black card — and rendered as two floating eyes and no spade. A card's
  ground and the ink printed on it are one decision; splitting them across two
  props is how half of it gets made.
- **A STATUS DISC HOLDS A GLYPH, and a deck of cards is not one.**
  PaymentSuccess put the loader in the same 64px coloured circle its error
  state uses for `AlertCircle`; a card stack inside a coloured pill reads as a
  rendering fault. The waiting case loses the circle rather than being squeezed
  into it, and the failed case keeps its badge, because a warning IS an icon.
- **No mascot yet** (maybe later). **Dark mode EXISTS** — `index.css` has a
  complete `.dark` token block and `src/lib/theme.js` offers four preferences
  (system / light / dark / auto by the clock). This line used to say there was
  no dark mode, which sent every session that read it to write light-only CSS.
  Check both themes on any UI change.
- VCAA examiner prompts live in `src/lib/subjectExaminerPrompts.js` (34 subjects).

## Working style

- Be concise. Surface scope before big work.
- Test in browser before declaring done. UI changes need a real visual check.
- Don't introduce casual deps.
- The user has Anthropic API credit; don't worry about cost on small calls but don't run unbounded loops.

## Key files

- `server.mjs` — Anthropic proxy + ported functions
- `src/api/supabaseClient.js`, `runtimeConfig.js`, `entitiesShim.js`, `functionsShim.js`, `_dualRunDevTools.js`
- `src/lib/AuthContext.jsx` — still on Base44, swap pending
- `src/lib/streamingAI.js`, `src/lib/subjectExaminerPrompts.js`
- `src/lib/uploadPrep.js` + `uploadPrep.test.mjs`, `src/lib/pickFiles.js` — the
  real API limits and the arithmetic behind them, in-browser photo resizing, and
  the one `accept` string every upload surface uses. `storeFile` / `loadFile` /
  `resolveMime` in `server.mjs` are the server half; the test pins them together
- `src/data/vceSubjects.js` — VCE subject catalog (`assessment_structure` and
  `key_skills` are read by `subjectHub.js`)
- `src/lib/subjectHub.js`, `src/pages/SubjectHub.jsx` — one subject, gathered
- `src/pages/Study.jsx` + `src/lib/study.test.mjs` — the Study page, back to
  its original look (see "The Study page went back to how it was"). The test
  holds the three invisible fixes that survived the revert
- `src/components/study/WhatToTest.jsx`, `SourceRow.jsx`,
  `src/lib/recallSuggest.js` + `recallSuggest.test.mjs` — the picks that open a
  session and the sources it runs on, drawn as the TOP OF the setup card rather
  than as panels on it. The test holds the two sentences that were false under
  a real account's rows
- `src/lib/subjectInfo.js` + `subjectInfo.test.mjs`,
  `src/components/vce/SubjectDetail.jsx`, `YearBar.jsx`, `SubjectCompare.jsx`,
  `src/lib/pendingSubject.js`: one subject's page, reached at
  `/Subjects?view=<id>`. The year as one bar in the order it happens, a
  what-if on the state curve, the rest of its area as a ladder, and a
  side-by-side that names no winner
- `src/lib/studyScore.js`, `src/components/subjects/ScoreCurve.jsx` — the state
  distribution, and the drag that finally sets `goal_study_score`
- `src/lib/subjectBrowse.js`, `src/components/subjects/ScalingMark.jsx`,
  `LoadStrip.jsx` — learning areas, sorting, prerequisites, and the load checks
- `src/lib/market.js` + `market.test.mjs` — THE model: the proper scoring rule
  against the crowd's price, the prior blend, cred, and the one rule about who
  may hold a position. Imported by `server.mjs`, never mirrored
- `src/pages/Competitions.jsx`, `src/components/market/MarketCard.jsx`,
  `PriceBar.jsx`, `TakeSide.jsx`, `SettlementReveal.jsx` — the floor, the one
  card, the price, the gesture and the payoff moment; `getMarkets` /
  `takePosition` / `openMarkMarket` / `reportMark` in `server.mjs` mint, escrow
  and settle
- `src/components/pranks/PrankWatcher.jsx` + `subscribePranks` in
  `src/api/realtime.js` + `supabase/migrations/0040_pranks_realtime.sql` — how a
  prank arrives: a push, the live tick underneath it so an unapplied migration
  delivers late rather than never, and one on mount. The push is a doorbell —
  `getPranks` is still what names the sender and marks the row seen
- `src/lib/pranks.js` + `pranks.test.mjs`,
  `src/components/pranks/PrankOverlay.jsx`, `supabase/migrations/0038_pranks.sql`
  — the four bounds, and the tests that assert them rather than describing them.
  `sendPrank` / `getPranks` in `server.mjs`; draw them with
  `scripts/_floorProbe.jsx?v=pranks`, over real content
- `src/lib/cosmetics.js`, `src/lib/CosmeticsContext.jsx` — what a student
  bought, actually drawn. The provider is mounted in Layout; `CardBack` and the
  crest consume it rather than being handed a skin by nineteen call sites
- `src/components/market/PriceBar.jsx` — the price, drawn: the figure, the
  split, and what each side pays under its own end. One object where the card
  had an odds row, a price gutter and a change figure
- `src/components/market/PriceChart.jsx` — the tape. Replayed from positions,
  plotted as a price and printed as a return; `header={false}` inside TakeSide,
  where the card above already prints it
- `src/lib/holdings.js` + `holdings.test.mjs` — the book: equity, calibration,
  the four-outcome record. `getPortfolio` in `server.mjs` is its only read
- `src/components/market/PortfolioPanel.jsx`, `CalibrationCurve.jsx`,
  `EquityCurve.jsx` — the second tab on the floor, led by one value with the
  curve of it underneath. `scripts/_floorProbe.jsx?v=book` renders the whole
  book against a term of fixture calls, which is the only way to judge a
  hierarchy
- `src/pages/Market.jsx` + `Reactions.jsx` + `Room.jsx` — one question in full,
  the glyphs, and the floor's shared ground; `getMarket` in `server.mjs`.
  `Room` is where the `floor` class goes, which is what scopes the palette
- `src/index.css` `.floor` / `.dark .floor` + `src/lib/floorInk.test.mjs` — the
  floor's own light and dark palette, and the four silent ways to break it.
  `scripts/_floorProbe.jsx?v=floor` draws the board, a card and the take-side
  sheet in one screen so the room can be judged as a room
- `src/components/ace/AceShuffle.jsx` + `src/lib/aceLoading.test.mjs` — THE
  loader, its three sizes and its two rooms; the scan that stops a generic
  spinner reappearing beside it. `scripts/_floorProbe.jsx?v=loaders` draws
  every size, both inks and the in-control case in one screen
- `src/components/market/AceDeal.jsx` — the floor's arrival: Ace dealing the
  WHOLE page — header, tabs, chips, board and tape rail — face down, then
  turning it over into the skeleton. It drew the cards alone at less than half
  their real height, so the page it promised would not jump, jumped.
  `aceLoading.test.mjs` holds the regions and the slot height; draw it with
  `scripts/_floorProbe.jsx?v=deal`
- `src/components/planner/MarkEntry.jsx` — what you actually got, typed once,
  on the planner. It fills `score`/`out_of` and `reportMark` reads them back to
  settle; `scripts/_floorProbe.jsx` renders it and the floor's other new
  surfaces against fixtures, since both pages are auth-gated
- `src/lib/megaUpload.js` + `megaUpload.test.mjs`, `src/api/megaUploads.js`,
  `src/components/shared/MegaPicker.jsx` — a textbook stored whole and read a
  chapter at a time: the caps, the 1-based ranges and the per-page chip price.
  `uploadMega` / `megaFiles` / `sliceMegaPages` in `server.mjs` are the other
  half and IMPORT this module; the test scans so a second price cannot appear
- `src/lib/storageBudget.js` + `storageBudget.test.mjs` — the free tier's
  cliff, the order things stand down in so a generate never fails for want of
  storage, and `expiredKeys`, the tested decision both sweeps delete through.
  `storageState` / `sweepUploads` / `noteUsage` in `server.mjs` are its half
- `src/lib/markingPrompt.js` + `markingPrompt.test.mjs`,
  `src/lib/examinerReports.js` — the marking instructions as ONE cacheable
  system block: the subject's examiner profile (which the marker never used),
  the worked marks, and the rubric. The scan is what stops the profile
  silently falling back out of the prompt again
- `src/lib/quizScore.js` + `quizScore.test.mjs` — ONE mark per question, read
  by every surface that prints one; the test scans for the hand-rolled
  allocation and the unreconciled claim, both of which render perfectly
- `src/lib/fnResult.js` — the one unwrap for `functions.invoke`; reading its
  `{ data, error }` envelope as the payload is silent and has shipped twice
- `src/lib/firstWin.js` + `firstWin.test.mjs`,
  `src/components/ace/FirstWin.jsx` — the first session does ONE REAL THING:
  a real quiz, built from their subject, sat in the REAL player and marked.
  The close reports what happened and refuses to quote an ATAR. Draw the beats
  with `scripts/_floorProbe.jsx?v=firstwin`, at the bubble's true width
- `src/lib/boardKit.js` + `boardKit.test.mjs`, `src/components/boards/`
  (`CardPodium`, `LedgerRow`, `MyRowDock`, `LiveFigure`, `MoveChip`,
  `BoardAvatar`, `useArrival`): every leaderboard's one table. The top three
  are dealt as Ace, King and Queen; rows race keyed by person; gaps share one
  scale; your row docks at the edge it left by. Ranked, the League and the
  group week all draw through it
- `src/lib/quizSit.js` + `quizSit.test.mjs`, `src/components/quizzes/PreSit.jsx`,
  `ScoredHand.jsx`, `src/components/shared/SitScreen.jsx`: one sit of a quiz.
  Which quiz the (restored) "Next quiz" strip names, the table before a sit
  (marks, the SAC clock), the one full-screen wrapper every sit, re-sit and
  drill run plays in, and the results as the hand turned over in MARKS, with
  pending written answers face down and the deck card turning on a new best.
  Draw it with `scripts/_floorProbe.jsx?v=hand`
- `src/lib/bankTray.js`, `src/components/quizzes/marking/BankTray.jsx`: every
  dropped mark on a marked paper, laid out on the verdict and saved in one
  press, with what an earlier sit already banked shown as banked
- `src/lib/sacTags.js` + `sacTags.test.mjs`, `src/hooks/useSacTags.js`,
  `src/components/shared/ForChip.jsx`, `src/lib/studyFocus.js`,
  `src/components/revision/MaterialTab.jsx`, `RunupPanel.jsx`: tagging anything
  for a SAC. Claims live on the SAC's row (`folderMember` in revision.js is the
  one reading), study time is stamped when saved, every SAC write goes through
  `patchSac`'s queue, and the folder reports the run-up off what is in it
- `src/lib/revision.js` + `revision.test.mjs`, `src/lib/answerBank.js` +
  `answerBank.test.mjs`, `src/pages/Revision.jsx`, `src/components/revision/`
  (`FolderView`, `FolderCard`, `KeyKnowledge`, `AnswerList`, `ScopeSheet`,
  `ReadinessBar`, `RebuildDrill`, `WriteDrill`): Revision, one folder per SAC
  and one exam folder per subject. Key knowledge rated and then PROVED by a
  real check quiz, the folder's mistakes, its strong answers drilled up a
  read → fill → rebuild → write ladder, its weak cards and a scoped mock. The
  Mistake Bank (`MistakeBankView`) and the mock exam live inside it now
- `src/lib/bankRun.js` + `bankRun.test.mjs`, `src/components/mistakes/BankBand.jsx`,
  `DrillRun.jsx`: the Mistake Bank as one pile in subject bands, and a drill run
  that reports where each mistake went on its ladder
- `src/lib/aceSpot.js` + `aceSpot.test.mjs`, `src/components/ace/AceSpot.jsx`:
  every PLACED Ace (not the floating one). He arrives, does the pose asked
  for, settles where his fidgets can reach him, and reacts to events the page
  fires through `useAceCue`. Calm cadence, still while typing, unchanged under
  reduced motion
- `src/lib/aceBlink.js` + `src/components/ace/useBlink.js` — the one blink
  scheduler both of Ace's faces use: 5–11 seconds apart, both timers owned and
  cancelled, keyed on a boolean so fidgets cannot leak chains
- `src/components/marketing/OpeningDeal.jsx` + `src/lib/openingDeal.js` +
  `openingDeal.test.mjs` — the landing's opening: Ace riffles and fans a
  deck, the ace of spades turns over and flies into the logo while the navy
  opens onto the page. It holds on the ace until no `data-app-waiting` loader
  is left. The boot layer in index.html is its first frame, drawn by the same
  classes
- `src/components/ace/useAceYield.js` + `src/lib/aceStage.test.mjs` —
  `ACE_ORDER`, the one list that decides which Ace is on screen. The scan is
  what catches a surface that draws him and forgets to claim
- `src/lib/serverBoot.test.mjs` — every module `server.mjs` reaches, checked
  against what NODE can resolve rather than what vite can. An `@/` alias in a
  shared module builds, lints, tests green and crashes the deploy on boot
- `src/lib/mirrors.test.mjs` — the client/server copies nothing was checking:
  the level curve (`xpSystem.jsx` vs server.mjs), the ATAR bands, and **the
  ATAR CURVE ITSELF**, which said "the server's curve, exactly" and had left
  out the 0.05 step — so every "+0.0x ATAR" the app publishes as checkable was
  off a curve the stored score does not follow. Also the three component
  targets, after two of them turned out to be typed into the copy as "of 20
  days" and "of ~20h" in both ATAR panels. Both sides are parsed as text and
  RUN, so it compares behaviour rather than source
- `src/lib/pricing.js` + `pricing.test.mjs` — the price, once. `$5` was typed in
  seventeen places across eleven files and `TUTOR_HOURLY`/`ACEDIT_WEEKLY` were
  each declared twice; `priceLabel()` is the one printer. It also PINS the
  trial finding rather than closing it: `trial_ends_at` has no writer anywhere,
  /Paywall is the only screen that asks Stripe for one and has no inbound
  links, and every reachable route to paying charges on the spot — so the week
  the marketing site gives away is sold at $5
- `src/lib/cheatSheet.js` — how much fits on a printed sheet. The Maker sizes
  its ask off it and the Artifact paginates off it; they had a copy each
- `src/lib/quizDeck.js` — `sitScores` / `averageScore`: the ONE quiz average,
  with the three corrections that were each applied by a different subset of
  seven surfaces. The test scans for a fourth hand-rolled mean
- `src/lib/studyLog.test.mjs` — the Monday scan. `date-fns` defaults
  `startOfWeek` to Sunday, which put five surfaces a full week out of step with
  the other nine, one day in seven
- `src/lib/due.js` + `due.test.mjs` — the six card states, and `isReady`: the
  ONE count of what can be sat now. `dayOf` is why `.filter(isDue)` is safe;
  the scan is why nothing counts a pile with `isDue` alone. Draw the deck faces
  with `scripts/_floorProbe.jsx?v=decks` — only a screenshot caught the arity bug
- `src/lib/questionText.js` + `questionText.test.mjs` — what a model wrote,
  made readable once: `cleanText` (run by MarkdownMath, MathText and
  `normaliseQuestion`), `liftInlineParts` (parts written into a stem, lifted at
  generation only), and the scan that no question or answer is printed raw.
  Draw it with `scripts/_floorProbe.jsx?v=qtext`
- `src/lib/quizSchema.js` + `quizSchema.test.mjs`,
  `src/components/quizzes/SourcePanel.jsx` — a question may only refer to
  material it carries: the `stimulus` field, the one rule all four generators
  import, and the panel that draws it in the player, on the review card and in
  the marking prompt. `scripts/_floorProbe.jsx?v=source` renders one
- `src/lib/sharedDeck.js` + `sharedDeck.test.mjs` — the one crossing a deck
  makes between two students: what may LEAVE the sharer and what may ARRIVE,
  neither of them a spread. Read by Friends.jsx, SpacedRepetition.jsx and
  GroupResources.jsx; the test reads the column list out of `schema.json`
- `src/lib/dbColumns.test.mjs` — the guard on the whole silent class: every
  column the CLIENT and the server name, checked against the real schema. Six
  features were failing on imagined column names when the client half was added
- `src/lib/wagerStatus.js` — the one vocabulary `score_wagers.status` may
  speak, imported by client AND server; `dbEnums.test.mjs` holds it
- `src/lib/league.js` + `league.test.mjs`, `src/pages/League.jsx`,
  `src/components/league/WeeklyBoard.jsx`, `Podium.jsx`, `ScoreGuide.jsx`,
  `src/components/ranked/WeekStrip.jsx` — the weekly board: the compete score
  (imported by `server.mjs`, never mirrored), what a finish pays, the payline
  and what one more point costs. `leagueStandingRows` and `settleLeagueGroup`
  in `server.mjs` are the one ranking and the settlement that finally writes a
  payout down; draw the page with `scripts/_floorProbe.jsx?v=league`
- `src/components/shared/Crest.jsx` — the mark beside a name, from either way
  of getting one. The earned crest outranks the bought one; `CRESTS` was sold
  for a release with no renderer at all
- `src/lib/integrity.js` — the caps, the idle discount, the quiz floors and the
  verified/claimed split. Mirrored server-side by `countableStudyMinutes`,
  `verifiedStudyMinutes` and `boardQuizScores`; change one, change both — and
  `mirrors.test.mjs` is what finally enforces that, since `integrity.test.mjs`
  exercises the client half alone. `counted` DRAWS a day and `exact` SUMS,
  because rounding every row before summing put this up to two minutes off the
  board the Hours tab claims to agree with
- `src/lib/liveRefresh.js`, `src/lib/LiveContext.jsx`, `src/api/realtime.js` —
  when the app may refetch, who can hold it still, and the push path
- `src/components/shared/LiveNumber.jsx` — rolling figures. `LiveDot.jsx` is
  DELETED; see the note where `useLiveCount` stood in `useStakes.js`
- `src/components/shared/Reveal.jsx` — the one page entrance, and the rule
  about what should not animate at all
- `supabase/schema.json` + `scripts/dumpSchema.sh` — the real column list, and
  how to regenerate it after a migration
- `src/lib/achievements.js` — the catalogue, its progress functions and the
  showcase ordering; `buildAchievementStats` in `server.mjs` is the only reader
  of the database, and adding an achievement means adding its stat there too
- `catchUpEveryone` / `loggedXPFor` in `server.mjs` — the one-shot roster
  backfill at boot: missing board rows, XP behind its own log, and every ATAR
  never computed. The XP pass only ever RAISES, because `awardGoalXP` logs no
  event and setting from the log would delete real XP
- `syncBoardRow` / `sweepBoardRows` in `server.mjs` + `boardSync.test.mjs` —
  the ONE writer of `leaderboards` and the lazy backfill. Nothing in the tree
  had ever INSERTED a row, so ~90 accounts earned XP and never appeared on the
  board; the scan is what stops a twelfth mirror being written the old way
- `src/lib/appVersion.js` + `appVersion.test.mjs`,
  `src/components/shared/UpdatePrompt.jsx` — noticing a deploy and asking to
  reload into it. The version is the hash of the served `index.html`, and the
  hold list is `liveRefresh`'s own, imported rather than restated
- `src/lib/reachable.test.mjs` — the guard on a page nobody can find: the
  Review queue is in both navs, the League is a tab on Ranked, every entrance
  uses the page's own name and carries a real number, and no nav entry points
  at a route that is not there. **AND EVERY `?tab=` A LINK EMITS IS A VALUE
  THE DESTINATION HONOURS**, read off that page rather than restated here,
  plus the other half a link scan cannot see — that the page still reads the
  query and applies it. `?tab=spaced` was not a technique id and `?tab=resit`
  was not a MistakeBank tab, so six links went somewhere plausible and wrong
  with nothing anywhere reporting it. **AND EVERY `CustomEvent` DISPATCHED IS
  ONE SOMETHING LISTENS FOR** — the same failure on the event bus, where there
  is no URL to look at: `startFlashcardReview` → `triggerDeckReview` was a
  three-hop relay with two timer races and nothing on the far end, so "review
  this deck" never opened one. Draw the bar with
  `scripts/_floorProbe.jsx?v=reach`
- `src/lib/neuroPanel.js` + `neuroPanel.test.mjs`, `src/lib/brainSignal.js`,
  `src/components/study/NeuroPanel.jsx`, `BrainModel.jsx`, `EvidenceChart.jsx`:
  the science card beside every technique, as three footnoted beats that react
  to the session (the timer's minute on the curve, a pulse when a card is
  rated or an answer written)
- `src/components/ai_tools/Console.jsx` + `src/index.css` `.console` /
  `.dark .console` + `src/lib/consoleInk.test.mjs` — the app's SECOND room: ~12
  scoped tokens, a fixed-gauge lattice, and the five silent ways to break a
  scoped palette. The one specific to this room is an app ground/ink token
  surviving inside it, which is a cream patch in a graphite page — and the
  CHAT is inside the room now, which was sixty of those tokens in one file.
  `--lattice-x` is origined on the column the content is SET IN (the welcome's
  `max-w-3xl`, 736 = 23 × 32), never the chat's outer shell; the test does the
  division because the column has already moved twice. The lattice is DRAWN in
  the welcome now, in the box that column is centred in, and nothing in the
  room may portal out of it
- `src/components/ai_tools/UnifiedChat.jsx` — the chat, which is the page,
  full-bleed. Copy, edit, try again and follow-ups all through ONE `send()`;
  every message control reachable on touch (`HOVER_REVEAL`); the price by the
  send button. `ChatHistory.jsx` (by date, delete asks once), `ToolPalette.jsx`
  (the one picker, also opened by `/`) and `ComposerSetup.jsx` (subject and
  options behind one chip) are its pieces, none of them portalled
- `src/lib/accountLock.test.mjs`, `src/lib/accountExpiry.js`,
  `supabase/migrations/0045_lock_account_columns.sql`: which account columns a
  student may write, when a paid plan has lapsed, and the scan that every AI and
  file route asks for a sign-in first
- `src/lib/chatModel.js` + `chatModel.test.mjs` — the chat's decisions: history
  buckets on local days, which tool a fresh chat opens on, the follow-ups, the
  palette search and the slash command, and the strand a maths subject is
- `src/lib/toolBrief.js` + `toolBrief.test.mjs`,
  `src/components/ai_tools/ChatWelcome.jsx`, `src/lib/toolLabels.js`,
  `src/lib/aiChats.js` — the chat's EMPTY STATE, which is what /AITools opens
  on now that the lobby is deleted (`ToolsDashboard.jsx` and `ToolBrief.jsx`
  are gone; the chat is the page). The composer is passed in as `children` so
  there is exactly one of it. What it carries: what your own work says is worth a tool (counted off rows the
  page already loaded, so every line is checkable), the twelve tools as ROWS
  grouped by WHEN you reach for one, and the conversations you can carry on. No
  model call and nothing stored. `toneForTool` is the one colour lookup, so a
  tool is one colour on the screen; `toolUsage` is the per-tool tally, uncapped
  and through the same `chatRows` predicate the Recent list uses. `toolQuery` is
  the one builder every screen hands a problem over with, and `?tool=` is read
  by the CHAT rather than the page — consuming it either side would be a race.
  Draw it with `scripts/_floorProbe.jsx?v=tools`, which carries the locked and
  empty states, and which wraps the welcome in `<Console>` because its tokens
  are blank outside the room
- `src/lib/slate.js` + `slate.test.mjs`, `src/components/market/SlateSection.jsx`,
  `EventCard.jsx`, `SeasonStrip.jsx`, `SlateResults.jsx`, `Ticker.jsx` — the
  week's shared slate (two drops, cards of answers priced together), last call,
  read points, the four-week season ladder of card divisions, the Sunday
  results, and the self-only rule (`selfRole` / `sideBlockReason` in market.js)
- `src/components/market/StorePreview.jsx` — the thing you are about to buy,
  drawn with the component that draws it when it is worn. A crest at both the
  size you choose it and the size you wear it; the prank Preview plays through
  Layout's own overlay
- `src/lib/studyQueue.js` + `studyQueue.test.mjs`,
  `src/components/study/QueueRow.jsx`, `src/components/study/Cleared.jsx` —
  everything you owe, in one ranked list: seven sources, four tiers, nothing
  stored and no zero rows. The spine is the TIER, which is what makes the
  ranking readable before a word is read. `clearedThisWeek` is the other half —
  the DONE pile, off the same rows, Monday-anchored on `studyLog`'s own week,
  with each cleared kind carrying the queue's own tier so the two cannot be
  inked apart. A to-do list with no done pile gets shorter the better somebody
  does, which made a good week look like a shorter list of failings
- `src/lib/datePick.js` + `datePick.test.mjs`,
  `src/components/shared/BirthdayPicker.jsx`, `DatePicker.jsx` — every date a
  student picks: the birthday as three taps (inside `AgeAnswer`, so the wizard
  and the gate share it) and a day near today as chips plus a Monday-first
  grid with what is already on each day marked. No `type="date"` survives in
  `src`; the test scans for one. Draw them with `scripts/_floorProbe.jsx?v=dates`
- `src/lib/strategise.js` + `strategise.test.mjs`, `src/lib/strategyEvidence.js`,
  `src/pages/Strategise.jsx` — the run-up to one SAC on one screen: the
  evidence chips (each naming its source), the painted strip, `planBrief`, the
  per-day budgets, and the plan id that carries its SAC so a rebuild replaces
  rather than stacks
- `src/lib/friends.js` + `friends.test.mjs`, `src/api/friendsApi.js`,
  `src/lib/pendingFriend.js`, `src/pages/Friends.jsx`,
  `supabase/migrations/0042_friendships_server_only.sql` — friends by code and
  link, every friendship and share write on the server, set notes instead of
  free text. Apply 0042 AFTER the deploy
- `src/lib/groups.js` + `groups.test.mjs`, `src/api/groupsApi.js`,
  `src/pages/StudyGroups.jsx`, `src/components/groups/`,
  `supabase/migrations/0043_study_groups_server_only.sql` — study groups on the
  server: codes and links that ask, set phrases instead of a chat, this week
  first, a shelf you add from in one tap. Apply 0043 AFTER the deploy
- `src/lib/replyRoom.js` + `replyRoom.test.mjs` — how many tokens a streamed
  reply may use on a model that thinks by default, and what the chat says when
  a reply comes back with no text. The English Mentor's "…" on a long essay
- `src/lib/chips.js` `ledgerIsCurrent` / `chipCharge` / `weeklyLedgerPatch` /
  `weeklySpendMicros` + `src/lib/utcWeek.js` — the weekly AI ledger: an empty
  reply charged no chips and still counted against the dollar ceiling, and a
  week that ends reads as nothing whether or not a call has been recorded
- `src/lib/aiJobs.js` + `aiJobs.test.mjs`, `src/lib/jobStore.js`,
  `src/components/shared/JobTray.jsx`: a quiz, deck or Active Recall set being
  made, followed from page to page. The server counts items as they close and
  streams them (`progress: true` on `invokeAI`), and the card fills on that
  count. A finished job is held as Ready until Open. The page that watched a
  job takes it, and a bar on screen stands the card down.
- `src/lib/premiumGrant.js` + `premiumGrant.test.mjs` — when a checkout grants
  premium (a $0 promotion code included, a trial deliberately not), that the
  session is the caller's, and the reveal owed on the profile until a screen
  shows it. Imported by `server.mjs`; Layout plays an owed reveal once
- `src/lib/progressCharts.js` + `progressCharts.test.mjs`,
  `src/components/progress/Signature.jsx`, `AceVerdict.jsx`, `CountUp.jsx` — the
  drawing each Progress tab opens on (deck band + seven-day forecast, every sit
  with an earned trend, the fix funnel, four weeks of evenings), the figure that
  counts to its value, and Ace reading the verdict the page already computed.
  He claims `"report"`, and claims are COUNTED
- `src/lib/termRunway.js` + `termRunway.test.mjs`,
  `src/components/planner/TermRunway.jsx`, `PhoneWeek.jsx`, `src/lib/dayStep.js`,
  `src/hooks/useMedia.js` — the planner's term on one track, when "no prep
  planned" may be said, the headline that reads the term rather than the
  countdown, and the phone's strip-and-agenda week with its swipe bounds. Draw
  it with `scripts/_floorProbe.jsx?v=runway`
- `src/lib/progressReport.js` + `progressReport.test.mjs`,
  `src/components/progress/` (`ProgressTabs`, `PeriodSwitch`, `SubjectSwitch`,
  `ReportStrip`, `Spark`, `FeatureWork`, `MoreDetail`, `FeatureTabs`,
  `BarList`, `Panel`) + `src/lib/spark.js`,
  `src/pages/Review.jsx` — Progress as a
  REPORT in five tabs, one per feature: Today · Cards · Quizzes · Mistakes ·
  Hours. Every tab is one headline, its movement against the student's OWN
  previous period, one sentence, then the breakdown — and every figure is
  derived from rows the page already loads, with no composite score anywhere
  (the ATAR is the one number this app standardises on). The week's previous
  window is cut to the SAME NUMBER OF DAYS, or every Wednesday reads as a
  collapse. `InsightsTab.jsx` is deleted; its five panels moved to the tabs
  they are about. Every tab now LEADS WITH ITS OWN OUTSTANDING ROWS
  (`workFor` over `TAB_KINDS`, the same items Today draws) before its figure,
  because the action outranks the analytics; every bar with an exact
  destination is a LINK and the ones without stay flat; and the methodology
  half is behind `MoreDetail`. `ReportHead` is deleted — `ReportStrip` is 131px
  against its 252. **A CARD MEANS SOMETHING YOU PRESS**: the work rows keep
  `card-soft` and are the only thing on a tab that does, so `Panel` and the
  strip are ruled sections on the page ground with a `--secondary` band behind
  the chrome. `Spark` draws the headline's own quantity (`dailySeries`), beside
  the figure rather than under it, and BREAKS the line on a gap rather than
  plotting a rest day as a zero — Mistakes carries none, because nothing
  timestamps a fix. `src/lib/spark.js` holds its two decisions as pure
  functions, in a `.js` because the test loader cannot resolve a `.jsx` and
  because a source scan passed with both bugs in. `subjectsIn` /
  `sliceBySubject` narrow the INPUTS, so a tab's rows, figure, line and panels
  are one subject and cannot disagree; Today is never filtered. Draw it with
  `scripts/_floorProbe.jsx?v=report`, which is also
  the only place the tab bar can be measured at 360 — "Mistakes" clipped there
- `src/lib/ranked.js` `BOARDS` / `boardsFor` + `src/lib/boardMovement.js` +
  `rankedBoards.test.mjs` — the three boards, the ERA that decides which tab
  each sits on, and which way every row has gone since Monday. The movement
  rules are the whole file: a lower rank number is better, a missing previous
  placing is NEW and never a fall from zeroth, and no snapshot draws nothing.
  `weekBoardSnapshots` / `board_snapshots` (migration 0039) are the server half
- `src/lib/xpRates.js` + `xpRates.test.mjs` — what the app ACTUALLY pays,
  published as a rule rather than a range and pinned to `server.mjs`'s own
  calculators by parsing and running them. The hand-typed table it replaced was
  wrong in four places and advertised two features the UI cannot reach
- `src/lib/quizSetup.js` + `quizSetup.test.mjs`,
  `src/components/quizzes/QuizSetupFields.jsx`,
  `src/components/shared/SetupControls.jsx` — what the generator is ASKED for:
  marks as a range the paper varies inside rather than one figure for every
  written question, the MCQ/written balance that used to be a hard-coded 0.6 in
  two places, the command-term emphasis the generator had never been shown, and
  the live "12 questions · 17–37 marks · ~25–55 min" strip the prompt is built
  from. `SetupControls` is the one segmented row and slider all three setup
  screens draw; `ui/slider.jsx` renders a thumb per value, which it did not.
  Draw it with `scripts/_floorProbe.jsx?v=quizsetup`, both themes and at 390 —
  four cells of words do not fit a phone and only the screenshot says so
- `src/pages/Onboarding.jsx`, `src/components/onboarding/` +
  `src/lib/onboardingFlow.js` + `onboardingFlow.test.mjs` — the signup wizard as
  a deal: a split stage with the felt table beside the questions, Ace reacting
  to each answer, cards flying from the pick to the table (`DealFlight`), a
  build of lines the app genuinely computed, and a reveal that turns the hand
  over. Every figure it prints — weeks left, the review ladder (run off the
  real scheduler), scaling, the hand itself — comes out of `onboardingFlow.js`.
  The actions bar sits on the consent banner's `--consent-h`; card stock is
  white in both themes; the sign-in auth is the old step's, ported. Draw it at
  1280, 1024 and 390 in both themes, and the retake's reveal with
  `scripts/_floorProbe.jsx?v=table`
- `src/components/legal/AgeAnswer.jsx` — the birthday asked ONCE: the one
  control the signup wizard and `AgeGate` both import, with `ageAnswerReady` /
  `ageAnswerPatch` so the two cannot disagree about what "answered" means. The
  gate renders on an UNKNOWN band, so the wizard closes it by writing
  `date_of_birth` — which it was not doing. `compliance.test.mjs` holds it, and
  requires the CALL rather than the import, which is how the first draft passed
- `src/components/subscription/PremiumReveal.jsx` + `premiumReveal.test.mjs` —
  the moment somebody has just paid. Ace deals three backs and the middle one
  turns over as the ace; `pips` is what makes it print an ace at all, and the
  deal needs a well under it because card stock and the panel are both
  `--surface`. The 2,500ms redirect that cut the reveal off is gone
- `src/components/shared/Confetti.jsx` — the cannon, lifted out of
  `PrankOverlay` so the payment screen and a prank throw the same paper
- `src/components/ace/AceWalker.jsx` `AceSay` / `AceLine` — he says a beat at a
  pace and the bubble never empties between them. `AnimatePresence
  mode="wait"` fades the old child fully out BEFORE the new one starts, so the
  bubble genuinely held nothing mid-question; `AceSay` carries no exit.
  `aceStage.test.mjs` pins that, the stagger, the absence of any auto-dismiss
  timer, and that every beat offering a choice says what choosing does
- `src/lib/mindmapXp.js` + `mindmapXp.test.mjs` — what a sitting on the canvas
  is worth: active minutes floored by what the map actually GREW, a pure
  decision because it pays, and a reason on every refusal. `MindMaps.jsx` stamps
  from its one mutation path and banks on the gap check and on leaving;
  `mind_map` in `DAILY_CAPS` is the outer valve it had been missing entirely
- `src/components/ranked/RankedBoard.jsx`, `BoardControls.jsx` — the board: one
  right-aligned figure column, the place as display type, the movement lane,
  the capped podium and the bar that pins your row once you scroll past it.
  Draw it with `scripts/_floorProbe.jsx?v=board`, against fourteen rows
- `src/lib/ranked.js` `COMPONENT_MOVE` + `rankedMove.test.mjs` — the one map
  from an ATAR component to the thing that raises it, deep-linked where a deep
  link exists. The test checks every query it emits is actually READ by the page
  it points at; draw the panel with `scripts/_floorProbe.jsx?v=ranked`
- `src/components/ranked/AchievementUnlock.jsx`, `CrestRow.jsx` — the moment,
  and the badges beside somebody's name
- `src/components/layout/TopNav.jsx` — the strip on every screen. One quiet
  stat pill (the hues only on the glyphs), plain icon buttons for the chrome,
  and a bare muted crown for premium — five separately-filled chips before,
  with nothing leading. It TAKES the profile now rather than fetching its own:
  Layout already held that row, and Layout's copy is the one with an expired
  subscription already downgraded. Draw it with
  `scripts/_floorProbe.jsx?v=topnav`
- `src/components/shared/MarkdownMath.jsx`, `LatexRenderer.jsx` — KaTeX
- `supabase/migrations/0001…0006_*.sql` — applied schema
- `base44/entities/*.jsonc`, `base44/functions/*/` — Base44 reference, kept until cutover
