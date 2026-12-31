# Onboarding look (31 December 2026, third version)

Files: scene.js, scene.css, points.js (loaded by scene.js, not needed for the opening). Needs `three`, already in v2.
Load scene.css AFTER onboarding.css: it holds the picture and the motion of words, choices and cards, and removes the old dark veil from `.onb`.

    import{createScene,colorOf}from'./scene/scene.js'
    const scene=createScene(host,{reduced})   // host: fixed or absolute, inset 0, behind .onb
    await scene.to('subjects',{names:['Biology','Methods'],first:null,slots:[2,1]})

- `to(beat,data)`: open, subjects, first, units, topics, block, learn, write, light, sac, finish, nights, when, length, plan, save, reveal, week, home. Safe to repeat, skip or go back. No need to wait for it.
- `slots`: a colour number 0 to 7 per name. Left out, the scene picks.
- `reveal`: about 4 s. `reveal {under:true}` also fades the picture away at the end, over whatever is drawn behind it.
- `home`: brain moves to the app's home position, then fades out. About 1.2 s.
- `skip()`: end of what is playing, for a tap during open and reveal.
- `answer(el,colour)`: a light from the tapped choice into the cell. Call it while the choice is still on screen.
- `colorOf(name)`, `type(n)`, `still(on)`, `stop()`.
- Subjects are all bright until `units`, then the first one leads. Gold appears only at `light`.
- No 3D on the device: one still drawing. Reduced motion: every step is simply placed.

## Choices and cards (scene.css)
- Words rise in one after another, choices slide in one by one, white cards (`.opaper`) are dealt from below, screens leave upwards.
- A picked choice (`aria-pressed=true`) turns into a white card.
- Subject choices: set `style="--sc:<colour>"` for the dot and glow that match the strand.
- `data-one` on `.ols` where only one can be picked: the others fade back once one is.

## Where the picture sits
- Laptop: cell at 70% across, about half way down. Words stay in the left 46%.
- Phone: the picture reads `--t` (top of the words, in px) from the host and fits itself in the space above it. Without `--t`: cell 30% down, 22% from `sac` to `plan`.
- At the reveal each subject lands on, and colours, the part of the brain `brain/regions.js` gives it, so the colours match the app's brain.

## The first spark (for the hook video)
Time 0 of `open`: exactly the centre of the screen, 50% across and 50% down, laptop and phone. It then drifts to the cell's place as the cell forms. Pale mint core #E9FFF7, glow #9EFFE0, about 5% of the screen height across including the glow. Background #010403. No gold.
