# @rc/playtest

Lets a testing agent play the game in a real Chromium: mouse, wheel and keyboard events only,
with numbered screenshots and a log. How a session is run and reported is in
`docs/playtest/protocol.md`.

Playwright and Chromium come from the machine's global install. Never add them here and never
run `playwright install`.

## Playing step by step (the usual way)

One command holds the game open; short scripts act on it, one after the other. Between two
scripts you look at the screenshots and think. The clock of the town runs on meanwhile, unless
you paused the game.

```sh
# Run this in the background. It prints "OPEN <folder>" when the game is ready.
pnpm playtest open --name evening-1 --url https://game.mrciphersmith.com/

pnpm playtest do --name evening-1 --script /absolute/path/step1.mjs
pnpm playtest do --name evening-1 --script /absolute/path/step2.mjs

pnpm playtest close --name evening-1     # always; "open" also ends by itself after --minutes (120)
```

Without `--url` the production bundle of this checkout is served locally with the live site's
response headers. It is built when there is none; `--rebuild` builds it anew. Further options
of `open`: `--lang ru|en`, `--query "a=1&b=2"`, `--minutes`, `--headed`.

The site root is the game. A player's bare address opens its title screen; the runner adds
`debug=1`, which skips the title and opens the newest save, or mission 1 anew when there is
none (`openTitle()` shows the title). An empty profile has
no save, so a session needs no `new=1`; use it only to leave a saved town (see "Saves" below).
The live site may be behind `main`: `<address>version.txt` holds the commit it was built from.

A complete step script. It imports nothing; the runner hands it the player. Keep it outside
the repository (your scratch folder): `do` puts a copy into the session folder.

```js
// step1.mjs: a street with one house and a well
export default async (player) => {
  await player.shot("start", "The first look, before any action");
  await player.pressKey("Space");                       // pause, as a careful player does

  await player.wheelZoom(-1);                           // one step farther
  await player.lookAt(60, 8);                           // drags the ground with the right button

  await player.chooseTool("road_dirt");                 // clicks the category, then the card
  await player.say("Expected: a preview of the road while I drag, then the road");
  // People arrive at the waymark (72, 0). The tool stays in hand for the second piece.
  await player.dragTiles({ x: 72, y: 0 }, { x: 72, y: 8 });
  await player.dragTiles({ x: 72, y: 8 }, { x: 50, y: 8 });
  await player.shot("road", "The road from the edge of the valley");

  await player.chooseTool("house_lot");
  await player.hoverTile(58, 9);
  console.log(await player.readControl("hint"));        // the price, or why it would be refused
  await player.clickTile(58, 9);                        // the tool goes down after a placement
  const refusal = await player.readControl("refusal");  // the text on screen (4 seconds), or null
  if (refusal !== null) await player.shot("refused", `The game answered: ${refusal}`);

  await player.clickControl("speed4");                  // a speed button also ends the pause
  await player.waitTicks(400);                          // ten days
  await player.pressKey("Space");
  await player.clickTile(58, 9);                        // look at the house
  console.log(await player.readControl("inspector"));
  await player.shot("house", "The house's panel after ten days");
  await player.noteFacts();
};
```

The tiles are examples on the map of mission 1 (96 by 96 tiles). After each script `do` prints the facts and the
last errors of the log. If a script fails, it leaves a last screenshot, and the game stays open.

## Fast: many months in a sitting

```sh
pnpm playtest open --name town-1 --query "new=1&mission=m02_clay_and_reed&fast=16"
```

With `fast=<n>` (1 to 64, only beside the `debug=1` the runner adds) the page lives n times as fast while the
town runs. The rules do not know it: the same commands at the same ticks give the same hash. `fast=16` is the choice while
you look at the town; `fast=64&draw=0` only waits, and draws the town when it stands. The reasons and the numbers are in
D_fast_mode_for_tests. A fast page opens paused.

Do not start and stop the clock by hand; say what to wait for:

```js
const report = await player.runUntil("decide");   // { why: "decide", what: "line:own.unpaid", tick, ... }
```

| Goal | The town stands still at |
|---|---|
| `"month"` | the next month |
| `"payDay"` | the next settling of tax and wages (mission 2) |
| `"herald"` | any new line of the Herald |
| `"decide"` | a notice or warning, another step of the guide, a letter, a question, a caravan, or the end |
| `"ticks"` | nothing else than the second argument |

The second argument is the most ticks it may run, three months (2,880) unless told. Without `fast` the helper fails
and says so.

## One script from start to end

```ts
// Run with `npx tsx tools/playtest/<file>.mts`, or from any package that depends on @rc/playtest.
import { playtest } from "@rc/playtest";

const folder = await playtest({ name: "quick-look", lang: "en" }, async (player) => {
  await player.wheelZoom(2);
  await player.shot("near", "Two zoom steps nearer");
});
console.log(folder);
```

The browser and the server are stopped whatever happens. `startSession` gives the same without
the wrapper; then you must call `finish()`.

## Helpers

| Helper | What it does |
|---|---|
| `clickTile(x, y, options?)` | Moves the mouse to the tile and clicks. `{ button: "right" }`, `{ hold: ["Shift"] }` |
| `hoverTile(x, y)` | Moves the mouse there |
| `dragTiles(from, to, options?)` | Presses, moves in small steps, lets go. `hold: ["Alt"]` flips a road's bend |
| `lookAt(x, y)` | Brings a tile to the middle by dragging the ground with the right button |
| `tileOnScreen(x, y)` | Where a tile is in the window, for `clickPoint` and `dragPoints` |
| `wheelZoom(notches, over?)` | Positive comes nearer; one notch is one of six zoom steps. A town starts on the third |
| `chooseTool(tool)` | Clicks the dock: `road_dirt`, `house_lot`, `well`, `flood_plot`, `granary`, `food_stall`, `watch_post`, `demolish`, and the buildings of mission 2 by their content ids |
| `clickControl(name)` | Clicks a named control (`pause`, `speed4`, `undo`, `confirmAccept`, ...) or `{ testId: "..." }`. All names are in `uiContract.ts` |
| `pressKey(keys)` | One key or chord by physical key: `"Space"`, `"KeyQ"`, `"Digit2"`, `"Ctrl+KeyZ"` |
| `typeText(text)` | Types into the field that has the focus: the name of a save |
| `holdKey(key, ms)` | Holds a key, for moving the view |
| `clickPoint(x, y)`, `dragPoints(from, to)` | The same at screen points, also outside the window |
| `resizeWindow(w, h)`, `reload()` | Window and page |
| `openWith({ lang: "en", new: null })` | Loads the address with other parameters; `null` takes one away |
| `openScene(file)` | Opens a save written by `pnpm --filter @rc/settler scenes` or `scenes2 --out <folder>` in place of the session's saves |
| `openTitle()` | Opens the title screen (`title=1`, its picture still); from there `clickControl("titleContinue")` or `"titleNew"`, then `waitForGame()` |
| `restartingPage(step, then?)` | For a step that makes the game start its page again (a save loaded, the quick load, the way to the title): takes it and waits for the town, or with `"title"` for the title |
| `waitTicks(n)` | Waits by reading the tick; fails at once in a pause. 40 ticks are a day, 960 a month |
| `runUntil(goal, atMostTicks?)` | Runs a fast page until something comes, then stands still. See "Fast" above |
| `waitForAutosave()` | Waits for the turn of the month and the save that comes with it |
| `shot(name, caption)` | Writes `NNN-name.png` and its caption line; returns the path |
| `readControl(name)`, `screenText()` | The text on the screen; `readControl` is null when it is not there. Useful names: `hint`, `refusal`, `inspector`, `confirm`, `undo`, `notice`, `goalPopulation`, `goalBarley` |
| `waitForControl(name)` | Waits until a control or panel is on screen and returns its text: `saveNotice` after a save |
| `facts()`, `noteFacts()` | The debug handle's values; `noteFacts` also logs them |
| `say(text)` | Your own words in the log |

A tile that is outside the window or under a panel is refused with `NotReachable`, because a
player could not click it either: use `lookAt`, or `Escape` to close what covers it (one press
steps back one level: the tool in hand, then an open tray, then a panel). Every helper that
takes a tile first waits until the view has stopped gliding.

## Saves

The game saves by itself about 1.5 seconds after every action of the player, when the page is
hidden, and at the turn of every month. The player saves from the menu (`menuButton`, then
`menuSaveAs`, `typeText`, Enter), or with Ctrl+S, the quick save; `saveNotice` says what was
written or why it failed. A save is loaded from the saves list (`menuSaves`, then
`{ testId: "save-load-<id>" }`) or with Ctrl+L and `quickLoadAccept`; both start the page
again, so wrap the click in `restartingPage`. A reload
right after an action can still lose that action. The cheapest way to
a save is `clickControl("speed4")`, then `waitForAutosave()`: at most 24 seconds of game time
at 4x, longer on a slow machine. Then:

- `reload()` goes on from the save, running at 1x, whatever the speed or pause was before;
- with `new=1` in the address every load, also `reload()`, begins a new town. Take it away with
  `openWith({ new: null })`; the older save is still there until the new town saves over it.

## What a session leaves behind

`playtest-out/<name>/` (not committed): `session.md` with every action and its tick, the
screenshots with captions, console errors, uncaught exceptions, failed requests and answers of
400 and above; the PNG files; a copy of every step script. The same error is written three
times, then only counted; the counts are at the end of the log.

## When the build differs

All selectors, the dock category of every tool and the names on the debug handle are in
**`src/uiContract.ts`**. Fix them there and nowhere else, then run the selfcheck.

## Checking the runner

`pnpm --filter @rc/playtest selfcheck` builds the game and plays it for about four minutes: every
helper in the table above, on the production bundle (`--no-build` uses the bundle that is
there). `selfcheck --url <address>` plays only a short session there, to see that the runner
works with the live site; do not repeat it needlessly.

Not proven:

- that the town is saved when the tab is hidden (a headless browser never hides its page);
- the "new version" card (`update`): it needs two builds, one after the other;
- a click on a walker and "Follow": seen to work by hand, not asserted, because where a walker
  is depends on the moment.
