# Steelstorm: notes for coding agents

- **Read [DEPLOY.md](DEPLOY.md)** before you push, deploy, add files, or change `firebase.json` or `.github/workflows/`. Every push to `main` updates the public website, unless it only changes `.md` files.
- For new models with fewer than 15,000 source triangles, preserve mesh detail. Skip decimation and lightweight variants when adapting them for the game.
- The game's design is in [SPEC.md](SPEC.md).
- The owner wants each finished game update published to https://steelstorm.web.app/. Follow DEPLOY.md and verify the live version after publishing.

## Handoff after Version 9 · 2026-12-29 UTC

Version 9 shipped to [Steelstorm](https://steelstorm.web.app/) from `52270e1`. The player reported little improvement after the first loading change. **Next, measure a cold visit and a repeat visit in a real browser.** We verified the deployed files and HTTP headers. Actual loading times and playback on a player's device remain unverified.

### Reproduce and measure

1. Run `node --test tools/test-model-loader.js` and `node tools/test-music.js`. Run `PORT=8767 node server.js` for local play at http://localhost:8767/. Use the live site to check Firebase caching.
2. In a fresh browser profile, open DevTools Network with “Disable cache” unchecked. Record time to clickable menu, graphics ready, and first detailed player vehicle. Check that the first click starts music with sound enabled. The menu previously froze with silent audio, so check both before all models finish.
3. Filter requests by `/js/models/`. Throttle the connection and focus Midway, Marne, then Coral Sea. Expect aircraft first on Midway, no new speculative vehicles on Marne, and no tanks or bombers on Coral Sea. An in-flight download can finish after switching maps.
4. Choose an uncached vehicle while downloads are active. Check that it gets priority and that the detailed model replaces its fallback without losing paint. Repeat the same route in the same profile with a normal navigation. Compare transferred bytes, cache hits and timings. Record browser, device, throttling and vehicle so the comparison is repeatable.

### Where to look

- `index.html` exposes the menu before graphics initialization. Only scenery, soldier, destroyer and battleship block graphics. The other 57 vehicle types use temporary shapes in `js/render.js`. Avoid restoring the startup wait for all 61 scripts.
- `warmModels` in `js/main.js` picks up to three vehicles on the title screen and five in map selection. It uses browser-local `steelstormRecentVehicles`, starters, team composition and map restrictions. Bots choose randomly. Data Saver and hidden tabs suppress speculative loading.
- `js/model-loader.js` starts one speculative request at a time. Normal requests can fill three slots total. Player selection and paint previews can use a fourth. Changing maps replaces queued speculative work.
- `firebase.json` and `server.js` allow 30 days of browser caching for versioned models, subject to eviction. Version 9 used `?v=90` for models and `?v=91` for other scripts. Bump the model version in `loadModel` when model files change. See [DEPLOY.md](DEPLOY.md).
- The committed tests cover queue behavior and music. Additional one-off simulations checked menu startup, Data Saver, restricted maps and all 57 vehicle upgrades with mocked graphics and audio. Those simulations are outside the repo.

### Soundtrack continuity

Keep the approved music choices in [SPEC.md](SPEC.md#soundtrack). The player especially liked War Machine in the workshop and preferred the solemn menu arrangement. Victory Drive and Power Down are the selected victory and defeat cues. New maps normally reuse a battle playlist via `soundtrack` in `js/config.js`. Playback and transitions live in `js/music.js`. Use the shipped MP3s in `music/` as the reference. Leave local preview ZIPs in `assets/` untracked.
