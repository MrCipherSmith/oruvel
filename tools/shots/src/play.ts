// `pnpm shot --play` (M1): the game as a player meets it, played with real mouse and keyboard
// events only. The page's debug handle (`?debug=1`) is read for facts and for the place of a
// tile on the screen; it has nothing that gives an order.
//
// The run starts mission 1 anew, draws a road from the entry road, places a granary, a food
// stall, a well, a watch post, seven house lots and a flood plot, and lets the town live at 4x
// until people have come, a harvest lies in the store and a flood has risen and gone. On the
// way it shows that a road climbs one level at a time while a house needs level ground, and
// that what is built in a paused town outlives a reload of the page. `playScenes.ts` then
// shows fire and victory.
// Pictures of 1280x800 go to `shots-out/`:
//
//   play-start.png      the first view
//   play-road.png       a road being drawn down the bank, with the ramps it will get
//   play-uneven.png     a house lot dragged across a step: it settles on level ground beside it
//   play-reload.png     the page opened again right after building in a paused town
//   play-building.png   a drag in progress: the block of house lots with its price
//   play-demolish-hover.png, play-demolish-drag.png, play-demolish-empty.png
//                       the demolish tool over a house lot, dragged over a piece of the street,
//                       and over empty ground
//   play-demolish-undo.png
//                       a well cleared, with the chip that offers to put it back
//   play-demolish-near.png, play-demolish-far.png
//                       the same lot at the closest and at the farthest zoom step
//   play-dock-selected.png
//                       the dock with one category chosen and its card in hand
//   play-closeup.png    the houses at the closest zoom step, with walkers
//   play-town.png       the town with more than 20 people
//   play-inspector.png  the drawer of a house
//   play-flood.png      high water
//   play-walker.png, play-granary.png, play-plot.png
//                       the drawers of a walker, a store and a plot
//   play-confirm.png    the page opened again, in English: the city goes on from its autosave,
//                       and clearing houses asks first
//
// Exit code 1 on a console error, a refused placement, a failed state-hash check, a panel
// that does not answer, or a town that does not get that far.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, type BrowserPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { runFirstPlayerShots } from "./playFirst.js";
import { runGuidanceShots } from "./playGuidance.js"; // guidance
import { SHOTS_OUT_DIR } from "./paths.js";
import { shootScenes } from "./playScenes.js";
import { decodePng, lumaVariance } from "./png.js";
import { takeTool } from "./takeTool.js";

const WIDTH = 1280;
const HEIGHT = 800;
const MIN_LUMA_VARIANCE = 50;
const POPULATION_WANTED = 20;
/** Longest wait for the town, in real time. */
const TOWN_TIMEOUT_MS = 10 * 60_000;
/** The part of the window that no panel covers. */
const FREE = { x0: 60, y0: 130, x1: WIDTH - 60, y1: HEIGHT - 150 };

interface Point { readonly x: number; readonly y: number }

interface Facts {
  readonly tick: number;
  readonly tool: string;
  readonly date: { year: number; month: number; day: number };
  readonly funds: number;
  readonly population: number;
  readonly buildings: number;
  readonly buildingsByKind: Record<string, number>;
  readonly walkers: number;
  readonly walkerTiles: { kind: string; x: number; y: number }[];
  readonly lastRefusal: string | null;
  readonly goodsStored: number;
  readonly goodsCarried: number;
  readonly waterAboveLow: number;
  readonly paused: boolean;
  readonly speed: number;
  readonly effectiveSpeed: number;
  readonly hashChecks: number;
  readonly hashFailures: number;
  readonly missingModels: string[];
  readonly demolishHighlights: number;
  readonly entry: Point | null;
  readonly continued: boolean;
  readonly error: string | null;
  readonly fire: { burning: number; marked: number; rubble: number };
  readonly missionStatus: string;
  readonly savesWritten: number;
  readonly savedTick: number | null;
  readonly openedTick: number;
  readonly saveEveryMs: number;
  readonly tickMs: number;
}

// The town stands where the ground is level. Along row 8 the valley's edge rises from level 8
// on the plain (columns 39 to 44) over 9, 10, 11, 12 (columns 50, 51) and 13 (52, 53) to 14
// (54 to 63): every footprint below lies on one level, and the road climbs one at a time.
const TOWN_VIEW: readonly Point[] = [{ x: 44, y: 5 }, { x: 59, y: 11 }];
const SOUTH_LOTS = { from: { x: 52, y: 9 }, to: { x: 57, y: 10 }, houses: 3 };
const NORTH_LOTS = { from: { x: 50, y: 6 }, to: { x: 57, y: 7 }, houses: 4 };
const ALL_HOUSES = SOUTH_LOTS.houses + NORTH_LOTS.houses;
/** One lot whose west half lies on level 10 and whose east half on level 11. */
const UNEVEN_LOT = { from: { x: 48, y: 9 }, to: { x: 49, y: 10 } };

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export async function runPlayShots(args: ReadonlyMap<string, string>): Promise<boolean> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const session = await openPage(
    {
      url: args.get("url") ?? null,
      rebuild: !args.has("no-build"),
      width: WIDTH,
      height: HEIGHT,
      query: ["debug=1", "new=1", "sw=0", ...(args.has("lang") ? [`lang=${args.get("lang") ?? ""}`] : []), ...(args.has("seed") ? [`seed=${args.get("seed") ?? ""}`] : [])].join("&"),
      gpu: args.has("gpu"),
      headed: args.has("headed"),
      channel: args.get("channel") ?? null,
      readyTimeoutMs: 120_000,
    },
    "__game",
    "The game",
  );
  const { page } = session;
  const problems: string[] = [];
  const facts = async (): Promise<Facts> => (await page.evaluate("(() => { const g = window.__game; const out = {}; for (const key of Object.keys(g)) if (typeof g[key] !== 'function') out[key] = g[key]; return JSON.parse(JSON.stringify(out)); })()")) as Facts;
  const at = async (tile: Point): Promise<Point> => (await page.evaluate(`JSON.parse(JSON.stringify(window.__game.tileToClient(${String(tile.x)}, ${String(tile.y)})))`)) as Point;
  // The software renderer of a check machine draws a full frame more slowly than the town
  // runs at 4x, so the town falls behind the clock and the session takes a third of an hour.
  // While the session only waits for the town, the page draws a quarter of the pixels; every
  // picture, and everything that is not a long wait, is drawn in full (`--full` keeps it so).
  const coarseWaits = !args.has("full");
  let coarse = false;
  const draw = async (wanted: boolean): Promise<void> => {
    if (!coarseWaits || coarse === wanted) return;
    coarse = wanted;
    await page.evaluate(`window.__game.drawCoarsely(${String(wanted)})`);
    if (!wanted) await sleep(300);
  };
  const shoot = async (name: string): Promise<void> => {
    await draw(false);
    const png = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS });
    const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
    writeFileSync(file, png);
    if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) problems.push(`${name}.png is blank`);
    const now = await facts();
    console.log(`${file}\n  year ${String(now.date.year)}, month ${String(now.date.month + 1)}, day ${String(now.date.day)}: ${String(now.population)} people, ${String(now.funds)} rings, ${String(now.buildings)} buildings, ${String(now.walkers)} walkers, water ${now.waterAboveLow.toFixed(1)} above low, ${String(now.goodsStored)} units stored`);
  };
  /** Waits until the camera stands still. */
  const settle = async (): Promise<void> => {
    let last = await at({ x: 40, y: 40 });
    for (let i = 0; i < 100; i++) {
      await sleep(200);
      const now = await at({ x: 40, y: 40 });
      if (Math.abs(now.x - last.x) + Math.abs(now.y - last.y) < 0.05) return;
      last = now;
    }
    problems.push("the camera did not come to rest");
  };
  /** Drags the map with the right button until the middle of these tiles is in the middle of the free part. */
  const bringIntoView = async (...tiles: readonly Point[]): Promise<void> => {
    for (let i = 0; i < 12; i++) {
      const points = await Promise.all(tiles.map(at));
      const middle = { x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length };
      const limit = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
      const dx = limit((FREE.x0 + FREE.x1) / 2 - middle.x, 400);
      const dy = limit((FREE.y0 + FREE.y1) / 2 - middle.y, 200);
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      const from = { x: WIDTH / 2 - dx / 2, y: (FREE.y0 + FREE.y1) / 2 - dy / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down({ button: "right" });
      await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
      await page.mouse.up({ button: "right" });
      await settle();
    }
  };
  /** Fails loudly when the last gesture was refused or did not do what it was for. */
  const expectPlaced = async (what: string, done: (now: Facts) => boolean): Promise<void> => {
    let now = await facts();
    for (let i = 0; i < 50 && !done(now) && now.lastRefusal === null; i++) {
      await sleep(100);
      now = await facts();
    }
    if (now.lastRefusal !== null) problems.push(`${what}: refused with ${now.lastRefusal}`);
    else if (!done(now)) problems.push(`${what}: nothing was placed`);
    else console.log(`  ${what}: placed, ${String(now.funds)} rings left`);
  };
  const choose = async (category: string, card: string): Promise<void> => {
    await takeTool({ count: (selector) => page.locator(selector).count(), press: (selector) => page.locator(selector).click({ timeout: 30_000 }) }, category, card);
  };
  const drag = async (from: Point, to: Point, whileDown?: () => Promise<void>): Promise<void> => {
    const a = await at(from);
    const b = await at(to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 10 });
    await whileDown?.();
    await page.mouse.up();
  };
  const click = async (tile: Point): Promise<void> => {
    const p = await at(tile);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.up();
  };
  const kinds = (now: Facts, kind: string): number => now.buildingsByKind[kind] ?? 0;
  const waitFor = async (what: string, done: (now: Facts) => boolean, longest = TOWN_TIMEOUT_MS): Promise<boolean> => {
    const until = Date.now() + longest;
    let shown = 0;
    for (;;) {
      const now = await facts();
      if (now.error !== null) {
        await draw(false);
        problems.push(`the game stopped: ${now.error}`);
        return false;
      }
      if (done(now)) {
        await draw(false);
        return true;
      }
      if (Date.now() > until) {
        await draw(false);
        problems.push(`waited too long for ${what}`);
        return false;
      }
      // Only a wait for the town itself is long enough to be worth it.
      if (longest >= TOWN_TIMEOUT_MS) await draw(true);
      if (Date.now() - shown > 30_000) {
        shown = Date.now();
        console.log(`  waiting for ${what}: tick ${String(now.tick)}, ${String(now.population)} people, ${String(now.goodsStored)} units stored, water ${now.waterAboveLow.toFixed(1)}, speed ${String(now.effectiveSpeed)} of ${String(now.speed)}`);
      }
      await sleep(250);
    }
  };

  try {
    const start = await facts();
    if (start.missingModels.length > 0) problems.push(`kit models missing: ${start.missingModels.join(", ")} (run "pnpm assets")`);
    await sleep(1000);
    await shoot("play-start");

    // The Council's letter is open over a new city. The space bar puts it away and does
    // nothing else (D-6 of the first browser round); pressed again, it stops the time.
    const letter = async (): Promise<number> => page.locator('[data-testid="mission-letter"]').count();
    if ((await letter()) !== 1) problems.push("a new city did not open with the Council's letter");
    await page.keyboard.press("Space");
    await sleep(300);
    if ((await letter()) !== 0) problems.push("the space bar did not put the letter away");
    if ((await facts()).paused) problems.push("the space bar put the letter away and paused the town in one press");
    // Build in peace: the space bar stops the time.
    await page.keyboard.press("Space");
    await waitFor("the pause", (now) => now.paused, 10_000);

    // A road from the entry, down and then west to the edge of the flood plain. The tool stays in hand.
    const entry = start.entry ?? { x: 72, y: 0 };
    const corner = { x: entry.x, y: 8 };
    const roadEnd = { x: 45, y: 8 };
    await page.mouse.move(WIDTH / 2, HEIGHT / 2);
    await page.mouse.wheel(0, 120);
    await settle();
    await bringIntoView(entry, corner, roadEnd);
    await choose("roads", "road_dirt");
    await drag(entry, corner);
    const paid = start.funds;
    await expectPlaced("road from the entry", (now) => now.funds < paid);
    const second = (await facts()).funds;
    await drag(corner, roadEnd, async () => {
      await sleep(500);
      await shoot("play-road");
    });
    await expectPlaced("road to the plain", (now) => now.funds < second);
    // The road tool is still in hand; it is put down before the tiles are looked at.
    await page.keyboard.press("Escape");

    // One step nearer for the buildings, over the west end of the road.
    await page.mouse.move(WIDTH / 2, HEIGHT / 2);
    await page.mouse.wheel(0, -120);
    await settle();
    await bringIntoView(...TOWN_VIEW);

    // The road went up a step between these two tiles: the drawer names their heights.
    const text = async (selector: string): Promise<string> => (await page.evaluate(`document.querySelector('${selector}')?.textContent ?? ""`)) as string;
    const roadHeight = async (tile: Point): Promise<number> => {
      await click(tile);
      await sleep(400);
      if ((await text('[data-testid="inspector"] [data-value="road"]')) === "") problems.push(`no road on tile ${String(tile.x)}, ${String(tile.y)}`);
      return Number(/\d+/.exec(await text('[data-testid="inspector"] [data-value="height"]'))?.[0]);
    };
    const low = await roadHeight({ x: 49, y: 8 });
    const high = await roadHeight({ x: 50, y: 8 });
    if (high - low !== 1) problems.push(`the road should climb one level between columns 49 and 50, the drawer says ${String(low)} and ${String(high)}`);
    else console.log(`  the road climbs a step: level ${String(low)} to level ${String(high)}`);
    await page.keyboard.press("Escape");

    // A house does not: a lot drawn across the step settles beside it, on level ground, and
    // stands where the preview showed it. It is taken back, and with it the price.
    const beforeUneven = await facts();
    await choose("homes", "house_lot");
    await drag(UNEVEN_LOT.from, UNEVEN_LOT.to, async () => {
      await sleep(500);
      const reason = await page.evaluate("document.querySelector('[data-testid=\"pointer-hint\"]')?.dataset.reason ?? null");
      if (reason) problems.push(`the hint of a lot across a step says ${String(reason)}`);
      console.log(`  a lot across a step: "${await text('[data-testid="pointer-hint"]')}"`);
      await shoot("play-uneven");
    });
    await waitFor("the settled lot", (now) => now.buildings === beforeUneven.buildings + 1, 10_000);
    const settledLot = await facts();
    if (settledLot.lastRefusal !== null) problems.push(`the lot across a step was answered with ${String(settledLot.lastRefusal)}`);
    if (settledLot.buildings !== beforeUneven.buildings + 1) problems.push("the lot across a step did not settle on level ground");
    await page.keyboard.press("Control+z");
    await waitFor("the settled lot taken back", (now) => now.buildings === beforeUneven.buildings, 10_000);
    const takenBack = await facts();
    if (takenBack.funds !== beforeUneven.funds || takenBack.buildings !== beforeUneven.buildings) problems.push("the lot taken back left something in the town or the purse");
    await page.keyboard.press("Escape");

    // Three houses, still paused; a moment later the page is opened again. Nothing may be lost.
    await choose("homes", "house_lot");
    // A save follows each command 1.5 s later: the one of the lot taken back has to land first, or
    // it would be counted as the save of the houses and the page be opened again without them.
    let writtenBefore = -1;
    for (let quiet = 0; quiet < 10;) {
      const { savesWritten } = await facts();
      quiet = savesWritten === writtenBefore ? quiet + 1 : 0;
      writtenBefore = savesWritten;
      await sleep(300);
    }
    await drag(SOUTH_LOTS.from, SOUTH_LOTS.to);
    if (!(await waitFor("three house lots", (now) => kinds(now, "house_lot") === SOUTH_LOTS.houses, 10_000))) throw new Error("the first houses were not placed");
    await waitFor("the autosave after building", (now) => now.savesWritten > writtenBefore, 30_000);
    const built = await facts();
    if (!built.paused) problems.push("the town was not paused while building");
    const samePage = new URL((await page.evaluate("window.location.href")) as string);
    samePage.searchParams.delete("new");
    await page.goto(samePage.href, { waitUntil: "load", timeout: 60_000 });
    await page.waitForFunction("window.__game && (window.__game.ready || window.__game.error)", undefined, { timeout: 120_000 });
    await page.keyboard.press("Space");
    await waitFor("the pause", (now) => now.paused, 10_000);
    await settle();
    const reopened = await facts();
    if (!reopened.continued) problems.push("the reload began a new city");
    if (kinds(reopened, "house_lot") !== SOUTH_LOTS.houses || reopened.funds !== built.funds) problems.push(`after the reload ${String(kinds(reopened, "house_lot"))} houses and ${String(reopened.funds)} rings are left, not ${String(SOUTH_LOTS.houses)} and ${String(built.funds)}`);
    await roadHeight({ x: 49, y: 8 });
    await page.keyboard.press("Escape");
    console.log(`  reload: ${String(kinds(reopened, "house_lot"))} houses, ${String(reopened.funds)} rings, saved ${String(built.savesWritten)} times before it`);
    await shoot("play-reload");
    await bringIntoView(...TOWN_VIEW);

    for (const [category, kind, tile] of [
      ["stores_trade", "granary", { x: 50, y: 9 }],
      ["stores_trade", "food_stall", { x: 58, y: 7 }],
      ["water_food", "well", { x: 52, y: 5 }],
      ["care", "watch_post", { x: 58, y: 9 }],
    ] as const) {
      await choose(category, kind);
      await click(tile);
      await expectPlaced(kind, (now) => kinds(now, kind) === 1);
    }
    await choose("homes", "house_lot");
    await drag(NORTH_LOTS.from, NORTH_LOTS.to, async () => {
      await sleep(500);
      await shoot("play-building");
    });
    await expectPlaced("four more house lots", (now) => kinds(now, "house_lot") === ALL_HOUSES);
    await choose("water_food", "flood_plot");
    await drag({ x: 41, y: 7 }, { x: 44, y: 10 });
    await expectPlaced("flood plot", (now) => kinds(now, "flood_plot") === 1);

    // The last placement can be taken back with the keyboard, and drawn again.
    await page.keyboard.press("Control+KeyZ");
    if (!(await waitFor("the undo", (now) => kinds(now, "flood_plot") === 0))) throw new Error("the undo did not work");
    await choose("water_food", "flood_plot");
    await drag({ x: 41, y: 7 }, { x: 44, y: 10 });
    await expectPlaced("flood plot again", (now) => kinds(now, "flood_plot") === 1);

    await shootDemolish({ page, facts, at, shoot, settle, bringIntoView, choose, click, problems });

    // Time runs again, at the button's 4x.
    await page.locator('[data-time="4"]').click({ timeout: 30_000 });
    if ((await facts()).paused) await page.keyboard.press("Space");
    if (!(await waitFor("4x", (now) => !now.paused && now.speed === 4))) throw new Error("the time does not run at 4x");
    await waitFor(`more than ${String(POPULATION_WANTED)} people`, (now) => now.population > POPULATION_WANTED);

    // The houses from nearest, with people in the street. Paused, so that they stay in the picture.
    const inStreet = (now: Facts): Point[] => now.walkerTiles.filter((walker) => walker.x >= 50 && walker.x <= 59 && walker.y >= 7 && walker.y <= 9);
    await waitFor("walkers among the houses", (now) => inStreet(now).length > 0);
    await page.keyboard.press("Space");
    await waitFor("the pause", (now) => now.paused, 10_000);
    for (let i = 0; i < 8; i++) {
      await page.mouse.move(WIDTH / 2, (FREE.y0 + FREE.y1) / 2);
      await page.mouse.wheel(0, -120);
      await sleep(300);
    }
    await settle();
    await bringIntoView(inStreet(await facts())[0] ?? { x: 55, y: 8 });
    await page.mouse.move(WIDTH / 2, 60);
    await sleep(500);
    await shoot("play-closeup");
    // A figure can be asked who it is.
    const met = inStreet(await facts())[0];
    if (met !== undefined) {
      await click(met);
      await sleep(500);
      const slot = await page.evaluate("document.querySelector('[data-testid=\"inspector\"]')?.dataset.slot ?? null");
      if (slot !== "walker") problems.push(`a click on a walker opened "${String(slot)}"`);
      else await shoot("play-walker");
      await page.keyboard.press("Escape");
    }
    for (let i = 0; i < 3; i++) {
      await page.mouse.move(WIDTH / 2, HEIGHT / 2);
      await page.mouse.wheel(0, 120);
      await sleep(300);
    }
    await settle();
    await bringIntoView(...TOWN_VIEW);
    await page.keyboard.press("Space");
    await waitFor("time to run", (now) => !now.paused, 10_000);
    await sleep(1000);
    await shoot("play-town");

    await waitFor("a harvest in the store", (now) => now.goodsCarried > 0 && now.goodsStored > 0);
    await click({ x: 54, y: 10 });
    await sleep(800);
    const slot = await page.evaluate("document.querySelector('[data-testid=\"inspector\"]')?.dataset.slot ?? null");
    if (slot !== "house") problems.push(`a click on a house opened "${String(slot)}"`);
    await shoot("play-inspector");
    for (const [tile, wanted, name] of [[{ x: 50, y: 10 }, "building", "play-granary"], [{ x: 42, y: 8 }, "plot", "play-plot"]] as const) {
      await click(tile);
      await sleep(500);
      const opened = await page.evaluate("document.querySelector('[data-testid=\"inspector\"]')?.dataset.slot ?? null");
      if (opened !== wanted) problems.push(`expected the "${wanted}" drawer, got "${String(opened)}"`);
      await shoot(name);
    }
    await page.keyboard.press("Escape");

    let highest = 0;
    await waitFor("high water", (now) => {
      const falling = now.waterAboveLow < highest;
      highest = Math.max(highest, now.waterAboveLow);
      return falling && now.waterAboveLow >= 1;
    });
    await shoot("play-flood");
    await waitFor("the flood to go", (now) => now.waterAboveLow <= 0);

    const end = await facts();
    console.log(`end: tick ${String(end.tick)}, ${String(end.population)} people, ${String(end.funds)} rings, ${String(end.goodsStored)} units stored, highest water ${highest.toFixed(1)}`);
    console.log(`state hash checks ${String(end.hashChecks)}, failed ${String(end.hashFailures)}`);
    if (end.population <= POPULATION_WANTED) problems.push(`only ${String(end.population)} people are left at the end`);
    if (end.goodsCarried <= 0) problems.push("no harvest was stored");
    if (end.hashChecks === 0) problems.push("the state-hash check did not run");
    if (end.hashFailures !== 0) problems.push("the view changed simulation state (hash check)");
    if (end.lastRefusal !== null) problems.push(`a refusal was shown: ${end.lastRefusal}`);

    // A town that runs and is left alone is written every few seconds (D-1 of the first browser
    // round): nothing is placed, nothing is pressed, and after the reload the town is at most
    // one interval older. Before, such a town was written at a month's turn only.
    // The interval is time the town has run: a frame longer than `maxFrameDeltaMs` counts in part
    // only, so on a slow machine 25 s by the clock may be 18 s of the town. The ticks tell the
    // time that counted. The wait by the clock has an end of its own.
    const idle = await facts();
    const ranMs = (now: Facts): number => ((now.tick - idle.tick) * now.tickMs) / now.speed;
    const idleSince = Date.now();
    await sleep(idle.saveEveryMs * 2.5);
    let left = await facts();
    while (!left.paused && ranMs(left) < idle.saveEveryMs * 2.5 && Date.now() - idleSince < idle.saveEveryMs * 10) {
      await sleep(500);
      left = await facts();
    }
    const idleMs = Date.now() - idleSince;
    if (!left.paused && ranMs(left) < idle.saveEveryMs * 2.5) problems.push(`the town ran only ${String(Math.round(ranMs(left)))} ms in ${String(idleMs)} ms by the clock`);
    console.log(`left alone for ${(idleMs / 1000).toFixed(1)} s by the clock, ${(ranMs(left) / 1000).toFixed(1)} s of the town, at ${String(left.speed)}x: tick ${String(idle.tick)} to ${String(left.tick)}, ${String(left.savesWritten - idle.savesWritten)} saves written, the newest at tick ${String(left.savedTick)}`);
    if (left.paused) problems.push("the town did not run while it was left alone");
    if (left.savesWritten - idle.savesWritten < 2) problems.push(`a town that ran for ${String(Math.round(ranMs(left)))} ms and was left alone was saved ${String(left.savesWritten - idle.savesWritten)} times, not twice`);

    // The page is opened again without "new city": the town goes on from its own save.
    const next = new URL((await page.evaluate("window.location.href")) as string);
    next.searchParams.delete("new");
    next.searchParams.set("lang", "en");
    await page.goto(next.href, { waitUntil: "load", timeout: 60_000 });
    await page.waitForFunction("window.__game && (window.__game.ready || window.__game.error)", undefined, { timeout: 120_000 });
    const again = await facts();
    console.log(`opened again: ${again.continued ? "continued" : "NOT continued"} at tick ${String(again.tick)}, ${String(again.population)} people`);
    if (!again.continued || again.buildings !== end.buildings) problems.push("the city did not go on from its autosave");
    // One interval of the timer, and a second for the write that was on its way and for the
    // time between the last look and the reload.
    const mayLose = Math.ceil(((left.saveEveryMs + 1000) / left.tickMs) * left.speed);
    const lost = left.tick - again.openedTick;
    console.log(`  the reload cost ${String(lost)} ticks of the town (${(lost * left.tickMs / left.speed / 1000).toFixed(1)} s at ${String(left.speed)}x); at most ${String(mayLose)} are allowed`);
    if (lost > mayLose) problems.push(`the reload cost ${String(lost)} ticks, more than the ${String(mayLose)} of one autosave interval`);
    await page.keyboard.press("Space");
    await waitFor("the pause", (now) => now.paused, 10_000);
    await settle();
    await bringIntoView(...TOWN_VIEW);
    const confirm = '[data-testid="confirm-dialog"]';
    for (const [answer, houses] of [["decline", ALL_HOUSES], ["accept", NORTH_LOTS.houses]] as const) {
      await page.locator('[data-testid="dock-demolish"]').click({ timeout: 30_000 });
      await drag(SOUTH_LOTS.from, SOUTH_LOTS.to);
      for (let i = 0; i < 50 && (await page.locator(confirm).count()) === 0; i++) await sleep(100);
      if (answer === "decline") await shoot("play-confirm");
      await page.locator(`[data-testid="confirm-${answer}"]`).click({ timeout: 30_000 });
      await sleep(1000);
      const left = kinds(await facts(), "house_lot");
      if (left !== houses) problems.push(`after "${answer}" ${String(left)} houses stand, not ${String(houses)}`);
      await page.keyboard.press("Escape");
    }

    await shootScenes({ page, problems, facts, click, shoot, settle, waitFor });
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
    await shootAnyway(page);
  } finally {
    if (session.consoleErrors.length > 0) problems.push(`console errors: ${session.consoleErrors.join(" | ")}`);
    await session.close();
  }
  problems.push(...(await runGuidanceShots(args))); // guidance: its own pages and pictures (playGuidance.ts)
  problems.push(...(await runFirstPlayerShots(args, false))); // what the first-time player found (playFirst.ts)
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "play checks: PASS" : "play checks: FAIL");
  return problems.length === 0;
}

/** What the demolish step needs of the run. */
interface DemolishStep {
  readonly page: BrowserPage;
  readonly facts: () => Promise<Facts>;
  readonly at: (tile: Point) => Promise<Point>;
  readonly shoot: (name: string) => Promise<void>;
  readonly settle: () => Promise<void>;
  readonly bringIntoView: (...tiles: readonly Point[]) => Promise<void>;
  readonly choose: (category: string, card: string) => Promise<void>;
  readonly click: (tile: Point) => Promise<void>;
  readonly problems: string[];
}

/** Where things of the scripted town stand, for the demolish pictures. */
const DEMOLISH_AT = {
  lot: { x: 52, y: 10 },
  /** Two lots, the food stall and five road tiles. */
  from: { x: 54, y: 7 },
  to: { x: 58, y: 8 },
  things: 8,
  empty: { x: 56, y: 11 },
  well: { x: 52, y: 5 },
  view: [{ x: 44, y: 5 }, { x: 59, y: 11 }],
} as const;

/**
 * The demolish tool in the paused town: pictures of what it highlights, and a count of the
 * highlights after everything that must take them away. It leaves the town as it was.
 */
async function shootDemolish({ page, facts, at, shoot, settle, bringIntoView, choose, click, problems }: DemolishStep): Promise<void> {
  const { lot, from, to, things, empty, well, view } = DEMOLISH_AT;
  const take = async (): Promise<void> => void (await page.locator('[data-testid="dock-demolish"]').click({ timeout: 30_000 }));
  const point = async (tile: Point): Promise<void> => {
    const p = await at(tile);
    await page.mouse.move(p.x, p.y, { steps: 3 });
  };
  const expectLit = async (what: string, wanted: number): Promise<void> => {
    let lit = -1;
    for (let i = 0; i < 30 && lit !== wanted; i++) {
      await sleep(100);
      lit = (await facts()).demolishHighlights;
    }
    if (lit !== wanted) problems.push(`demolish, ${what}: ${String(lit)} things are highlighted, not ${String(wanted)}`);
  };
  const zoom = async (notches: number): Promise<void> => {
    for (let i = 0; i < Math.abs(notches); i++) {
      await page.mouse.move(WIDTH / 2, (FREE.y0 + FREE.y1) / 2);
      await page.mouse.wheel(0, 120 * Math.sign(notches));
      await sleep(300);
    }
    await settle();
  };
  await take();
  await point(lot);
  await expectLit("over a lot", 1);
  await sleep(500);
  await shoot("play-demolish-hover");
  await point(empty);
  await expectLit("over empty ground", 0);
  await sleep(500);
  await shoot("play-demolish-empty");
  await point(from);
  await page.mouse.down();
  await point(to);
  await expectLit("a rectangle", things);
  await sleep(500);
  await shoot("play-demolish-drag");
  // One Escape steps one level back (D_hands_free_and_folding_notices): the rectangle is given
  // up and the tool stays in hand, so what is lit is again the one thing under the pointer, the
  // road at the rectangle's far corner. The button's release then clears nothing.
  const standing = (await facts()).buildings;
  await page.keyboard.press("Escape");
  await expectLit("after Escape, the rectangle given up", 1);
  if ((await facts()).tool !== "demolish") problems.push(`demolish: Escape in the middle of a rectangle left the tool "${(await facts()).tool}" in hand, not the demolish tool`);
  await page.mouse.up();
  await sleep(300);
  if ((await facts()).buildings !== standing) problems.push("demolish: a rectangle given up with Escape cleared buildings at the button's release");
  // The next Escape puts the tool away: nothing is lit.
  await page.keyboard.press("Escape");
  await expectLit("after the second Escape", 0);
  if ((await facts()).tool !== "inspect") problems.push(`demolish: the second Escape left the tool "${(await facts()).tool}" in hand`);

  await take();
  await point(lot);
  await expectLit("over a lot again", 1);
  await page.mouse.move(WIDTH / 2, HEIGHT - 30);
  await expectLit("off the map", 0);
  await point(lot);
  await choose("water_food", "well");
  await point(lot);
  await expectLit("with another tool", 0);

  // The pointer rests where the well was. Clearing it today pays all back.
  const before = await facts();
  const hashOf = async (): Promise<number> => (await page.evaluate("window.__game.hash()")) as number;
  const hashBefore = await hashOf();
  await take();
  await click(well);
  await expectLit("after a demolish", 0);
  if ((await facts()).buildings !== before.buildings - 1) problems.push("the demolish tool did not take the well");
  // A clearing can be taken back (D-4): the chip offers it, and Ctrl+Z gives the same town
  // again, to the last bit of its state.
  if ((await page.locator('[data-testid="undo-chip"]').count()) === 0) problems.push("no undo chip after a clearing");
  await page.mouse.move(WIDTH / 2, HEIGHT / 2);
  await sleep(300);
  await shoot("play-demolish-undo");
  await page.keyboard.press("Control+KeyZ");
  await sleep(500);
  const back = await facts();
  if (back.buildings !== before.buildings || back.funds !== before.funds || (await hashOf()) !== hashBefore) problems.push("taking a clearing back did not give the same town");
  if (back.lastRefusal !== before.lastRefusal) problems.push(`taking a clearing back was refused: ${String(back.lastRefusal)}`);
  // And away with it again, for the steps below.
  await click(well);
  await expectLit("after the second demolish", 0);
  if ((await facts()).buildings !== before.buildings - 1) problems.push("the demolish tool did not take the well a second time");
  await choose("water_food", "well");
  await click(well);
  await take();
  await point(well);
  await expectLit("over the new well", 1);
  await page.keyboard.press("Control+KeyZ");
  await expectLit("after an undo", 0);
  await choose("water_food", "well");
  await click(well);
  await sleep(300);
  const after = await facts();
  if (after.buildings !== before.buildings || after.funds !== before.funds) problems.push("the demolish step changed the town");

  // Three wells in a row without touching the dock, then all three away in one drag.
  const row = [49, 50, 51].map((x) => ({ x, y: 5 }));
  for (const [i, tile] of row.entries()) {
    await click(tile);
    for (let tries = 0; tries < 30 && (await facts()).buildings !== before.buildings + i + 1; tries++) await sleep(100);
  }
  if ((await facts()).buildings !== before.buildings + row.length) problems.push("three wells in a row were not placed");
  // Another tray puts the tool down, and one button only looks chosen; then its card is in hand.
  const chosen = async (): Promise<unknown> => page.evaluate("[...document.querySelectorAll('[data-testid=\"build-dock\"] [data-selected=\"yes\"], [data-testid=\"build-tray\"] [aria-pressed=\"true\"]')].map((el) => el.dataset.testid).join(' ')");
  const expectChosen = async (wanted: string): Promise<void> => {
    await sleep(300);
    const now = await chosen();
    if (now !== wanted) problems.push(`the dock shows "${String(now)}" as chosen, not "${wanted}"`);
  };
  await expectChosen("dock-category-water_food");
  await page.locator('[data-testid="dock-category-stores_trade"]').click({ timeout: 30_000 });
  await expectChosen("dock-category-stores_trade");
  // A category with one thing to build gives it at once, without a tray.
  await choose("care", "watch_post");
  // The tray folded when the card was taken: the lit category alone looks chosen, and the bar above the dock names the tool.
  await expectChosen("dock-category-care");
  if ((await page.locator('[data-testid="build-tray"]').count()) !== 0) problems.push("a tray stands open with the watch post in hand");
  if ((await page.locator('[data-testid="hand-chip"][data-form="compact"]').count()) !== 1) problems.push("no bar above the dock names the tool in hand");
  const button = (await page.evaluate("(() => { const r = document.querySelector('[data-testid=\"dock-category-care\"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()")) as Point;
  await page.mouse.move(button.x, button.y);
  await sleep(1500);
  await shoot("play-dock-selected");
  await take();
  await expectChosen("dock-demolish");
  const [first, last] = [await at(row[0] ?? well), await at(row[2] ?? well)];
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  await page.mouse.move(last.x, last.y, { steps: 5 });
  await page.mouse.up();
  await sleep(500);
  const cleared = await facts();
  if (cleared.buildings !== before.buildings || cleared.funds !== before.funds) problems.push("the three wells were not cleared with their price paid back");
  await page.keyboard.press("Escape");
  await expectChosen("");

  // The lot from nearest and from farthest, then back to the step this began with.
  const farthest = 2;
  const steps = 5;
  for (const [notches, name] of [[-steps, "near"], [steps, "far"]] as const) {
    await zoom(notches);
    await bringIntoView(lot);
    await take();
    await point(lot);
    await expectLit(`over a lot, ${name}`, 1);
    await sleep(500);
    await shoot(`play-demolish-${name}`);
    await page.keyboard.press("Escape");
  }
  await zoom(-farthest);
  await bringIntoView(...view);
}

async function shootAnyway(page: BrowserPage): Promise<void> {
  try {
    writeFileSync(resolve(SHOTS_OUT_DIR, "play-failed.png"), await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
  } catch {
    // The page is gone; the reason is already on the list.
  }
}
