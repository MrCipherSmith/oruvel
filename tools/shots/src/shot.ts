// `pnpm shot` (M0-28): a deterministic screenshot of the S1 spike scene.
//
// Headless Chromium with software WebGL loads the built app (or `--url` of a running dev
// server) with a fixed camera, a fixed render-time value, a fixed canvas size and device pixel
// ratio 1, and writes PNG files to `shots-out/` at the repository root.
//
//   pnpm shot                       one PNG of the base scene
//   pnpm shot --repeat 3            three runs (new browser each time) and their pixel difference
//   pnpm shot --scene stress --time 30 --cam 100,84,12,45 --name close
//   pnpm shot --no-build            reuse the existing web build
//   pnpm shot --kit                 close-up of the five built kit models with walkers beside
//                                   them (shots-out/kit-closeup.png); needs `pnpm assets` first
//   pnpm shot --kit town            the usual view with the kit models in place of five stand-ins
//   pnpm shot --url http://localhost:5173/
//   pnpm shot --game                the game view on a real simulation (`?debug=1&game=1`): builds a
//                                   small town through the command API and writes
//                                   shots-out/game-low.png and game-flood.png (see game.ts)
//   pnpm shot --play                the game itself, played with real mouse and keyboard events
//                                   through a town's first flood; writes shots-out/play-*.png
//                                   (see play.ts; takes several minutes)
//   pnpm shot --round1              the words and numbers browser round 1 asked for, on saves played
//                                   in Node (see round1.ts); writes shots-out/round1-*.png
//   pnpm shot --first               only the last part of --play: what the first-time player found
//                                   (see playFirst.ts); writes shots-out/first-*.png
//   pnpm shot --signs               what the town shows about itself: lots empty, awaited and lived in,
//                                   buildings at work and idle, the terraces with a plot in hand, a
//                                   ringed place, people of a dry house (see signs.ts)
//   pnpm shot --desk                the controls on a computer: the overview of the valley, the map's
//                                   layers, keys, the window's edge, building by drag with a count
//                                   (see desk.ts); writes shots-out/desk-*.png
//   pnpm shot --layers              the map's layers and the drawn walks in a town of mission 2, in four
//                                   windows: --window desktop,upright,narrow,sideways (see layers.ts);
//                                   writes shots-out/layers-*.png
//   pnpm shot --music               the music in the built game: the title, the opening, the everyday and a
//                                   fire, by the player's own state: which piece sounds, the crossfade,
//                                   the ducking, the volume, the switch, a hidden page (see music.ts)
//   pnpm shot --fire                fires from the first smoke to cold rubble, streets with and without
//                                   bread and water, a clip, and what drawing twenty fires costs
//                                   (see fire.ts; --only stages,out,leap,many,want,clip,real)
//   pnpm shot --voice               the voice in the built game, behind the site's own headers: the
//                                   letter is asked for and played after the first click and not
//                                   before, a muted game and an English one ask for no recording,
//                                   and the words are on screen every time (see voice.ts)
//   pnpm shot --streets             only the last part of it: the people in the streets of a town
//                                   of 250, and what drawing them costs (see streets.ts)
//   pnpm shot --figures             every kind of person from all sides, strips of their walks, what
//                                   300 and 600 of them cost, and a film of a small town (see
//                                   figures.ts); writes shots-out/figures-*
//   pnpm shot --caravan-figures     the visiting drover and his pack donkeys in a street, from four sides, round a
//                                   corner and turning about, and the donkey in a granary's yard (see caravanFigures.ts);
//                                   --only pictures,yard,phone,cost,clip
//   pnpm shot --hippos              the hippo pen: placed, clicked, tired, reloaded, cleared (see hippos.ts); writes
//                                   shots-out/hippos-*.png
//   pnpm shot --own-caravan         the caravan from Naveth in mission 2: the first visit with its gift, a hungry town, a
//                                   purchase, a reload in the middle of a visit, leaving (see ownCaravan.ts); writes
//                                   shots-out/own-caravan-*.png
//   pnpm shot --later-caravan       the caravan from Soku Bend at a finished Naveth: a town whose steward had moved on, the
//                                   letter of the victory, the shop with pottery, the Almanac (see laterCaravan.ts); writes
//                                   shots-out/later-caravan-*.png
//   pnpm shot --far-guests          the guests from far lands in a town of mission 2: the card, the plate, the window of each of
//                                   the three peoples at four sizes, the choice and what is said afterwards, the sapling, the
//                                   Almanac, a reload, leaving (see farGuests.ts); writes shots-out/far-guests-*.png
//   pnpm shot --families            a won town of mission 2 that may raise its own: the card, the offer on the town's sheet, the
//                                   yes, the ages, a reload (see families.ts); writes shots-out/families-*.png
//   pnpm shot --works               a town of mission 3 with its stair half built: the panels of the site, the lodge, the plots and
//                                   the yards, the Almanac, the victory, a new town (see works.ts); writes shots-out/works-*.png
//   pnpm shot --dalmuth             a town of mission 4 that trades: the panels of the rest and the dock, the pages of trade, requests
//                                   and the crown, the Valley Map, the victory, a new town (see dalmuth.ts); writes shots-out/dalmuth-*.png
//   pnpm shot --marsh               a town of mission 5 in its second thin year: groves, drying floor, silt, story court, Nehiru, the pages
//                                   of stores, trade and the Keepers, the victory, a new town (see marsh.ts); writes shots-out/marsh-*.png
//   pnpm shot --keepers             a trial town with two Keepers: their page, the offering switched off
//                                   and on, the notice, a day that ties a cord and one that loosens it, a silent Keeper, a feast and
//                                   its procession, the shrine's panel, the preview before building; starts its own development server (see keepers.ts);
//                                   writes shots-out/keepers-*.png
//   pnpm shot --valley              a trial town with partner towns, a neighbour who asks and the valley's share (no mission has them yet):
//                                   the page of trade with a route opened and a rule set, the page of requests with an answer and a
//                                   sending, the purse, the Herald, the Almanac; starts its own development server (see valley.ts);
//                                   writes shots-out/valley-*.png
//   pnpm shot --saves               the title, the saves screen and the menu of the game: a city is
//                                   saved, changed, loaded, copied to a file and brought back, and
//                                   its state hash compared each time (see saves.ts)
//   pnpm shot --book-pictures       every picture of the Almanac at its real size on one sheet, and the
//                                   pages of the people, in the three window classes (see
//                                   bookPictures.ts)
//   pnpm shot --title               only the title's part of --game: the title at four sizes, its
//                                   picture under the saves list and the waking card, and what
//                                   stands in without WebGL (see titleWalk.ts)
//   pnpm shot --mission2            the buildings of mission 2 in a staged street among those of
//                                   mission 1, all at once; starts its own
//                                   development server (see mission2.ts); --only m2-street,m2-hall
//                                   and then its panels in the settler's towns in four windows (see
//                                   mission2Panels.ts); --panels for these alone, --window
//                                   desktop,tablet,upright,sideways, --en
//   pnpm shot --lost                a town is lost: the two letters, the last evening, the last
//                                   screen at three sizes with its story, a new city, and the old
//                                   one in the list; about a minute, from saves it makes (see lost.ts)
//   pnpm shot --question            the Council's question of the year: its card, its letter, taken on,
//                                   declined, met and missed, with a reload between, in four windows
//                                   (see question.ts); writes shots-out/question-*.png
//   pnpm shot --caravan             the caravan that visits the town: its card, its plate, its shop on
//                                   a phone and on a desk, sold, bought, left, kept over a reload
//                                   (see caravan.ts); writes shots-out/caravan-*.png
//   pnpm shot --one-line            a window held upright: the one place for news, the strip of the
//                                   tool in hand, and how much of the map stays free at every stop
//                                   (see oneLine.ts; --upright 402x690 for one window)
//   pnpm shot --keys                the interface by keyboard alone, the words of the signs, the hints, and
//                                   the windows it has to fit, from a small phone to 2560x1440 (see keys.ts;
//                                   --only walk,panels,cards,tips,hints,sizes); writes shots-out/keys-*.png
//   pnpm shot --tablet              the town by finger in three windows of a tablet (see tablet.ts)
//   pnpm shot --settings            every page of the settings at four sizes, what the three pictures
//                                   cost, a graphics context lost and restored, the report after an
//                                   error, all data cleared (see settings.ts; --only pages,kept,...)

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { parseArgs } from "./args.js";
import { openSpike } from "./browser.js";
import { SHOTS_OUT_DIR } from "./paths.js";
import { decodePng, differingPixelShare, distinctColors, lumaVariance, type Image } from "./png.js";

/** S4 repeatability criterion: at most 0.5% of pixels may differ between runs. */
const MAX_DIFFERING_SHARE = 0.005;
/** A flat-colour image has variance 0; the scene is far above this. */
const MIN_LUMA_VARIANCE = 50;

const args = parseArgs(process.argv.slice(2));

async function spikeShots(): Promise<void> {
  const scene = args.get("scene") === "stress" ? "stress" : "base";
  const time = Number(args.get("time") ?? "12");
  const width = Number(args.get("width") ?? "1280");
  const height = Number(args.get("height") ?? "720");
  const repeat = Math.max(1, Number(args.get("repeat") ?? "1"));
  const kit = args.get("kit") === "town" ? "town" : args.has("kit") ? "closeup" : "off";
  const name = args.get("name") ?? (kit === "closeup" ? "kit-closeup" : kit === "town" ? `spike-${scene}-kit` : `spike-${scene}`);
  const extra = args.get("query") ?? "";

  const query = [
    "debug=1",
    `scene=${scene}`,
    `time=${time}`,
    `size=${width}x${height}`,
    "dpr=1",
    "overlay=0",
    // No service worker in a screenshot run: nothing downloads in the background.
    "sw=0",
    ...(args.has("cam") ? [`cam=${args.get("cam") ?? ""}`] : []),
    ...(args.has("lineup") ? ["lineup=1"] : []),
    ...(kit === "closeup" ? ["kit=closeup"] : kit === "town" ? ["kit=1"] : []),
    ...(extra ? [extra] : []),
  ].join("&");

  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const images: Image[] = [];
  const files: string[] = [];
  let failed = false;
  for (let run = 0; run < repeat; run++) {
    const session = await openSpike({
      url: args.get("url") ?? null,
      rebuild: !args.has("no-build") && run === 0,
      width,
      height,
      query,
      gpu: args.has("gpu"),
      headed: args.has("headed"),
      channel: args.get("channel") ?? null,
      readyTimeoutMs: 120_000,
    });
    try {
      // Let a few more frames pass at the frozen time so that every buffer upload has landed.
      const frame = Number(await session.page.evaluate("window.__spike.stats.frame"));
      await session.page.waitForFunction(`window.__spike.stats.frame >= ${frame + 3}`, undefined, { timeout: 60_000 });
      const png = await session.page.locator("#view").screenshot();
      const file = resolve(SHOTS_OUT_DIR, repeat > 1 ? `${name}-${run + 1}.png` : `${name}.png`);
      writeFileSync(file, png);
      const image = decodePng(png);
      images.push(image);
      files.push(file);
      const variance = lumaVariance(image);
      const colors = distinctColors(image);
      const blank = variance < MIN_LUMA_VARIANCE;
      failed ||= blank;
      const stats = JSON.stringify(await session.page.evaluate("JSON.parse(JSON.stringify(window.__spike.stats))"));
      console.log(`${file}`);
      console.log(`  ${image.width}x${image.height}, luma variance ${variance.toFixed(1)}, ${colors} colours${blank ? "  BLANK" : ""}`);
      console.log(`  stats ${stats}`);
      if (kit !== "off") {
        console.log(`  kit models ${JSON.stringify(await session.page.evaluate("window.__spike.info.kitModels"))}`);
      }
      if (session.consoleErrors.length > 0) {
        console.log(`  page errors: ${session.consoleErrors.join(" | ")}`);
        failed = true;
      }
    } finally {
      await session.close();
    }
  }

  const first = images[0];
  if (first && images.length > 1) {
    let worst = 0;
    for (let i = 1; i < images.length; i++) {
      const other = images[i];
      if (other) {
        const share = differingPixelShare(first, other);
        worst = Math.max(worst, share);
        console.log(`run 1 vs run ${i + 1}: ${(share * 100).toFixed(4)}% of pixels differ`);
      }
    }
    const pass = worst <= MAX_DIFFERING_SHARE;
    console.log(`repeatability: worst ${(worst * 100).toFixed(4)}% (limit ${(MAX_DIFFERING_SHARE * 100).toFixed(1)}%): ${pass ? "PASS" : "FAIL"}`);
    failed ||= !pass;
  }
  if (failed) {
    process.exitCode = 1;
  }
}

if (args.has("play")) {
  const { runPlayShots } = await import("./play.js");
  if (!(await runPlayShots(args))) {
    process.exitCode = 1;
  }
} else if (args.has("voice")) {
  const { runVoiceCheck } = await import("./voice.js");
  const problems = await runVoiceCheck(args);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "voice check: PASS" : "voice check: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("music")) {
  const { runMusicCheck } = await import("./music.js");
  const problems = await runMusicCheck(args);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "music check: PASS" : "music check: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("desk")) {
  const { runDeskShots } = await import("./desk.js");
  const problems = await runDeskShots(args);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "desk checks: PASS" : "desk checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("layers")) {
  const { runLayerShots } = await import("./layers.js");
  const problems = await runLayerShots(args);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "layer checks: PASS" : "layer checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("signs")) {
  const { runSignShots } = await import("./signs.js");
  if (!(await runSignShots(args))) process.exitCode = 1;
} else if (args.has("fire")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runFireShots } = await import("./fire.js");
  if (!args.has("url")) ensureWebBuild(!args.has("no-build"));
  if (!(await runFireShots(args))) process.exitCode = 1;
} else if (args.has("first")) {
  const { runFirstPlayerShots } = await import("./playFirst.js");
  const problems = await runFirstPlayerShots(args, !args.has("no-build"));
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "first-player checks: PASS" : "first-player checks: FAIL");
  if (problems.length > 0) {
    process.exitCode = 1;
  }
} else if (args.has("round1")) {
  const { runRound1Shots } = await import("./round1.js");
  const problems = await runRound1Shots(args);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "round 1 pictures: PASS" : "round 1 pictures: FAIL");
  if (problems.length > 0) {
    process.exitCode = 1;
  }
} else if (args.has("figures")) {
  const { runFigureShots } = await import("./figures.js");
  if (!(await runFigureShots(args))) process.exitCode = 1;
} else if (args.has("caravan-figures")) {
  const { runCaravanFigureShots } = await import("./caravanFigures.js");
  if (!(await runCaravanFigureShots(args))) process.exitCode = 1;
} else if (args.has("streets")) {
  const { runStreetShots } = await import("./streets.js");
  if (!(await runStreetShots(args))) {
    process.exitCode = 1;
  }
} else if (args.has("saves")) {
  const { runSaveShots } = await import("./saves.js");
  if (!(await runSaveShots(args))) process.exitCode = 1;
} else if (args.has("book-pictures")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runBookPictures } = await import("./bookPictures.js");
  if (!args.has("url")) ensureWebBuild(!args.has("no-build"));
  const problems = await runBookPictures(args);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "book pictures: PASS" : "book pictures: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("book")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runBookShots } = await import("./book.js");
  if (!args.has("url")) ensureWebBuild(!args.has("no-build"));
  const problems = await runBookShots(args);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "book checks: PASS" : "book checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("mission2")) {
  const { runMission2Shots } = await import("./mission2.js");
  const problems = await runMission2Shots(args);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "mission 2 pictures: PASS" : "mission 2 pictures: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("title")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runTitleWalk } = await import("./titleWalk.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runTitleWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "title checks: PASS" : "title checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("tablet")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runTabletWalk } = await import("./tablet.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runTabletWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "tablet checks: PASS" : "tablet checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("settings")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runSettingsWalk } = await import("./settings.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runSettingsWalk(args);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "settings checks: PASS" : "settings checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("lost")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runLostWalk } = await import("./lost.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runLostWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "lost town checks: PASS" : "lost town checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("question")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runQuestionWalk } = await import("./question.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runQuestionWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "question checks: PASS" : "question checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("caravan")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runCaravanWalk } = await import("./caravan.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runCaravanWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "caravan checks: PASS" : "caravan checks: FAIL");
} else if (args.has("hippos")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runHippoWalk } = await import("./hippos.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runHippoWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "hippo checks: PASS" : "hippo checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("own-caravan")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runOwnCaravanWalk } = await import("./ownCaravan.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runOwnCaravanWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "own caravan checks: PASS" : "own caravan checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("later-caravan")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runLaterCaravanWalk } = await import("./laterCaravan.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runLaterCaravanWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "later caravan checks: PASS" : "later caravan checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("families")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runFamiliesWalk } = await import("./families.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runFamiliesWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "families checks: PASS" : "families checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("works")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runWorksWalk } = await import("./works.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runWorksWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "works checks: PASS" : "works checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("dalmuth")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runDalmuthWalk } = await import("./dalmuth.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runDalmuthWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "dalmuth checks: PASS" : "dalmuth checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("marsh")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runMarshWalk } = await import("./marsh.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runMarshWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "marsh checks: PASS" : "marsh checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("keepers")) {
  const { runKeepersWalk } = await import("./keepers.js");
  const problems = await runKeepersWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "keepers checks: PASS" : "keepers checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("valley")) {
  const { runValleyWalk } = await import("./valley.js");
  const problems = await runValleyWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "valley checks: PASS" : "valley checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("far-guests")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runFarGuestsWalk } = await import("./farGuests.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runFarGuestsWalk();
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "far guests checks: PASS" : "far guests checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("keys")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runKeysWalk } = await import("./keys.js");
  ensureWebBuild(!args.has("no-build"));
  const problems = await runKeysWalk(args);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "keyboard checks: PASS" : "keyboard checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("one-line")) {
  const { ensureWebBuild } = await import("./browser.js");
  const { runOneLineWalk } = await import("./oneLine.js");
  if (!args.has("dist")) ensureWebBuild(!args.has("no-build"));
  const problems = await runOneLineWalk(args);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "one line checks: PASS" : "one line checks: FAIL");
  if (problems.length > 0) process.exitCode = 1;
} else if (args.has("game")) {
  const { runGameShots } = await import("./game.js");
  if (!(await runGameShots(args))) {
    process.exitCode = 1;
  }
} else {
  await spikeShots();
}
