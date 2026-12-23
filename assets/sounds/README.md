# Workout cue sounds

`beep-short.wav` (3-2-1 ticks) and `beep-long.wav` (step starts) are sine tones generated in this
repository by `tooling/sounds/cue-sounds.js` (`npm run sounds:generate`). They contain no
third-party material and are covered by the project's own licence. A test in
`tooling/sounds/cue-sounds.test.ts` checks that these files equal the generator output; regenerate
them instead of editing them by hand.
