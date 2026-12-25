# S3 automated results (headless Chromium, Linux)

The part of spike S3 (save persistence, roadmap M0-26) that a machine can do, plus the local
part of the installable page (M0-25). **Nothing here was run on the target Mac, in an
installed app, against a deployed site, or in Safari.** Those checks are listed at the end and
are still open.

## What was run

| | |
|---|---|
| Command | `pnpm --filter @rc/shots s3` (source: `tools/shots/src/s3.ts`) |
| Raw output | `shots-out/s3-results.json` (git-ignored; rewritten by each run) |
| Run recorded here | 2026-12-23, 17:30 UTC. Earlier full runs of the same day: the first failed check h (finding 7, fixed); the next two passed everything; one failed everywhere because the content package was in the middle of a change by other work and the page could not load the content data |
| Browser | Chromium 159.0.8154.112, headless (`HeadlessChrome`), Linux x64, software WebGL |
| App under test | the production build of `apps/game`, served by `vite preview` with the response headers of `apps/game/public/_headers` |
| Page | the dev save panel, `?debug=1&save=only` (`apps/game/src/savePanel.ts`): the real `@rc/save` package on IndexedDB |
| City saved | scripted, 512 x 512 tiles, 4,760 buildings, 793 walkers; payload 2,467,780 bytes, 44,103 bytes stored with gzip |

The city is built by `apps/game/src/devCity.ts` through the public command API of the
simulation core. Its size follows the core's state layout, so the byte counts and hashes move
when the core gains state (they did between runs on this day, while other work changed the
core); the pass marks do not depend on them. When the page cannot start the save panel at
all, every check fails at once with the page's own error.

## Results

All 11 pass/fail checks passed; one row only records values.

| Id | Check | Result | Numbers |
|---|---|---|---|
| a | Save, reload the page, load: state hash identical | **pass** | hash `ec0d6bff` saved, `ec0d6bff` loaded (manual slot and newest autosave); a fresh page before loading has `cdc72428`. Save 33 ms, load 40 ms (no 3D view on the page) |
| b | Save, close the browser, start it again on the same profile folder: save still there, hash identical | **pass** | hash `d66fbeeb` before and after; 2 of 2 slots present after the restart |
| c | Start an autosave, then close the page (20 trials, closed 0 to 80 ms after the save starts) | **pass** | newest save loadable in 20 of 20; it was the new save 7 times and the intact previous save 13 times; 0 trials with no loadable save; 0 damaged slots; 3 of 3 ring slots load at the end |
| c, pagehide | Close the page with unsaved changes and leave the autosave to the `pagehide` handler (20 trials) | **pass** (see finding 1) | newest save loadable in 20 of 20; the save started on `pagehide` was complete 0 times, the previous save was intact 20 times; `pagehide` was delivered on every close (21 of 21) |
| c, crash | Start an autosave, then crash the tab's process (10 trials, 0 to 80 ms after the save starts) | **pass** | newest save loadable in 10 of 10; new save 3 times, previous save 7 times; 0 damaged slots |
| d | Export to a file, clear site data, import: state hash identical | **pass** | hash `945963ba` before and after; file 44,721 bytes, downloaded as `s3-manual-d.rcsave`; 0 slots after clearing; imported to the new slot `import/1`. The same file with one bit changed was refused (`save.corrupt.badChecksum`) and nothing was stored |
| e | `CompressionStream` removed before page scripts run: save and load still work | **pass** | the page reports compression "none"; payload stored raw, 2,467,780 bytes; hash `f6affd7b` saved and loaded; save 31 ms, load 37 ms. A raw save also loads in a page that has gzip. See finding 3 for the opposite direction |
| f | Offline: after one online load, reload with no network | **pass** | browser set offline and the server process stopped; the 3D view starts (5 kit models loaded), the save panel loads, a save and a load work; 64 files in the precache; start took 637 ms with software WebGL |
| g | `navigator.storage.persist()`, `persisted()`, `estimate()` | recorded | `persist()` answers **false**, `persisted()` **false** before, after, and after a browser restart, in a temporary profile and in a profile folder on disk. `estimate()`: quota 10.74 GB, usage 518 kB to 608 kB |
| h | A new build is picked up through the update prompt (a local rebuild, not a deploy) | **pass** | the page kept running the old build until the button was pressed; the prompt appeared 424 ms after the check; "Save, then reload" brought up the new build in 1,176 ms; the unsaved city came back from the autosave made by the button (hash `7e41cf69`), the older manual save was untouched (`6791e3d7`) |
| h, first visit | The same when no service worker controls the page yet | **pass** | new build after 3,167 ms (see finding 4); same hashes |
| csp | The 3D view (with kit models) and the save panel run under the content security policy; cache headers; own origin only | **pass** | 0 console errors, 0 policy violations, 15 requests, 0 to another origin; an inline script injected as a control was refused (`script-src-elem`). `Cache-Control`: `no-cache` for `/`, `/index.html`, `/sw.js`, `/manifest.webmanifest`; `public, max-age=31536000, immutable` for `/assets/*` |

Counts in the three interruption rows depend on timing and differ a little between runs
(new save: 3 to 8 of 20 in row c, 0 or 1 of 20 in the pagehide row, 0 to 3 of 10 in the
crash row). In every run in which the page started, the newest save loaded in every trial.

## Findings

1. **A save started when the page is being closed does not finish.** With a 2.5 MB city,
   the autosave started by the `pagehide` handler completed in 0 of 20 closes (1 of 20 in
   two earlier runs). The save has several asynchronous steps (compression, opening the
   transaction, reading the index) and the page is gone before they run. The previous
   autosave was intact every time, so nothing was lost beyond the play since that autosave.
   Consequence for the game: the timed autosave and the save on `visibilitychange` (window
   hidden, not yet closed) carry the safety; `pagehide` is a last attempt only. Real Chrome
   on the Mac must be checked by hand (row 4 of the hand list).
2. **A save takes much longer while the 3D view is drawing with software WebGL**: 1,457 ms
   against 33 ms for the same city without the view, because each asynchronous step waits
   behind a frame. This says nothing about the target Mac, but the save time during play
   should be measured there.
3. **A gzip save cannot be read where the compression API is missing**
   (`save.unsupported.noCompression`). The slot is not marked damaged and loads again in a
   browser that has the API. This matters only if the player moves between browsers; record
   `typeof CompressionStream` in Chrome and in Safari on the Mac.
4. **On a first visit the browser does not tell the page that the new worker took over**,
   so the reload of "save, then reload" would never come. `apps/game/src/pwa.ts` therefore
   also reloads 3 s after the button, once the save has succeeded. Check h, first visit,
   covers it.
5. **`persist()` is refused in headless Chromium.** That is the expected answer of a browser
   with no installed app and no engagement history, and says nothing about the installed
   Chrome app.
6. The policy forbids `eval`, so Playwright's `waitForFunction` with a string cannot be used
   on these pages; the harness polls through `evaluate` instead. The Babylon.js view needed
   no exception in the policy: no `blob:`, no `data:`, no inline style, no `unsafe-eval`.
7. Found and fixed during the run: the update card was drawn under the save panel.

## What these results do not cover

The automated checks use a throw-away browser profile on Linux. They do not show how an
installed app stores data, what macOS does at shutdown, how a real deploy reaches the page,
or anything about Safari. The S3 table of `docs/planning/architecture.md` is not complete
until the list below is done.

## Still to do by hand on the target Mac

Use the deployed address with `?debug=1&scene=base&save=1` (panel over the 3D view) or `?debug=1&save=only`. Each button
of the panel writes its result as a line of JSON at the bottom of the panel; "hash" is the
state hash to compare. Record every answer in `docs/m0-report.md`.

Chrome, installed app (must pass):

1. Install the page from Chrome ("Install"). Note the Mac model, macOS and Chrome versions,
   and how the placeholder icon looks in the Dock.
2. Press "Ask for persistent storage" and "Storage estimate". Record `persist()`,
   `persisted()` and the quota. Repeat `persisted()` after each restart below: it must stay
   the same.
3. New city, "Step 100 ticks" a few times, "Save (manual slot)" and "Autosave". Note the
   hash. Then, loading each time and comparing the hash: (a) quit the app and reopen it;
   (b) quit Chrome completely and reopen; (c) **restart macOS**.
4. Window closed in the middle of play, 20 trials: step, then close the window with the red
   button or Cmd+W without saving; reopen and press "Load newest autosave". Count how often
   the newest save is the state just before closing and how often it is the previous
   autosave. It must load every time.
5. Tab killed during a save, 10 trials: press "Autosave" and at once end the app's process
   from Chrome's task manager (or Activity Monitor). The newest save must load every time.
6. Export, then clear the site's data in Chrome's settings (or remove and reinstall the
   app), then import the file from the Downloads folder: the hash must be identical.
7. Record `typeof CompressionStream` (the panel's first line shows "compression gzip" or
   "none").
8. **Real deploy through the update prompt**: with a saved city open, deploy a new build;
   wait for the card "A new version is ready" (the check runs at start and hourly; reopening
   the app also checks). Confirm that nothing reloads before the button is pressed, press
   "Save, then reload", and load: the saves must be there and the build name in the panel
   title must be the new one. (The deploy workflow has to set `RC_BUILD_ID`, for example to
   the commit id; without it every build is named "local".)
9. Offline: after one visit turn Wi-Fi off and open the installed app; the game must start and
   a save must work. (The save panel and the 3D view of the spike are no longer kept for
   offline use, `D_m1_leftovers_budget`; check f plays the game itself since then.)
10. Response headers of the deployed site (not of the preview): `Content-Security-Policy`
    present; `no-cache` on `/`, `/sw.js`, `/manifest.webmanifest`; `immutable` on
    `/assets/*`. The network panel must show requests to the game's own origin only.
11. Save time during play: with the 3D view running on the Mac's GPU, press "Autosave" for a
    large city and record the "ms" value (finding 2).
12. **Start the 8-day idle clock**: after a save, write the date into the report, leave the
    app closed for 8 days while Chrome is used normally for other sites, then open it and
    load. This does not block the end of M0; it blocks release 1.

Safari, "Add to Dock" (only if S1 keeps Safari; the result is "supported" or "use Chrome"):

13. Rows 2 to 9 and 12 again in the Safari Dock app, including `typeof CompressionStream`
    and whether export produces a file in Downloads.

Not built in this spike, so not testable yet:

- The optional backup folder through the File System Access API (SAV-S1): no code exists.
- The Godot variant of the S3 table.
- The Cloudflare Pages deploy and the CI step that would run this harness (no remote access
  yet).

## How to run it again

```
pnpm --filter @rc/shots s3                  # build, then all checks (about 40 s)
pnpm --filter @rc/shots s3 --only c,hide    # some checks: csp a b c hide crash d e h h2 f
pnpm --filter @rc/shots s3 --headed --gpu --channel chrome   # an installed Google Chrome, with a window (not tried yet)
```

The harness copies the build to `apps/game/dist/s3`, serves it with `vite preview`, and for
checks h and h2 rebuilds it twice with another build name (`RC_BUILD_ID`). It stops the
server and the browsers it started and removes its temporary profile folders.
