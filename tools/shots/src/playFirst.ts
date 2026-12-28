// The last part of `pnpm shot --play`, and all of `pnpm shot --first`: what the first-time
// player found (docs/playtest/browser-round-1/first-time-player.md), played again with real
// mouse and keyboard events on a page of its own, in Russian and (the panels only) in English.
//
// Each step is the player's own: read the letter, click the waymark, draw the road, hold a
// granary away from the road, hold a lot too far from it and a plot over dry ground, let
// families come to lots without water, dig the well. Pictures of 1280x800 go to `shots-out/`
// (the English run adds "-en"):
//
//   first-letter-clock.png      D-7  the Council's letter open: the clock stands
//   first-guide-hint.png             the first view after the letter: how the view is moved
//   first-marks-opening.png          a well in hand on the opening view, held where none may be dug: the words at the
//                                    pointer say beyond which edge of the screen the marked ground lies
//   first-marks-well.png             a well in hand by the plain: the ground that takes a well is marked
//   first-marks-lot.png              house lots in hand: where they may stand, and whether a well serves or could serve them
//   first-marks-plot.png             a plot in hand: the plain by what the flood does there
//   first-waymark-panel.png     D-8  the panel of the valley's entry after a click on its waymark
//   first-after-road.png        D-6  the end of a road just drawn: nothing alarming at the pointer
//   first-offroad-preview.png   D-1  a granary held away from the road: allowed, with a warning
//   first-too-far.png           D-10 a house lot too far from the road: how near it must be
//   first-needs-plain.png       D-10 a flood plot over dry ground: which ground it needs
//   first-cards.png             D-1, D-3  the cards: a building without a road, houses without water
//   first-noroad-show.png       D-1  "show me" of that card: the granary and its panel
//   first-well-reach-hand.png   D-9  a well in hand: the ground it would serve
//   first-card-gone.png         D-3  the well is dug: no card says "houses without water" any more
//   first-well-selected.png     D-9  the well selected: what it does, how many houses it serves
//   first-lot-reach.png         D-9  a house lot in hand: where the wells' water reaches
//
// It returns the problems it met.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { SHOTS_OUT_DIR } from "./paths.js";
import { decodePng, lumaVariance } from "./png.js";
import { takeTool } from "./takeTool.js";
import { closeJournal, lineOf, openJournal } from "./heraldWords.js";

const WIDTH = 1280;
const HEIGHT = 800;
const MIN_LUMA_VARIANCE = 50;
/** Longest wait for families and for their houses to run dry, in real time. */
const WAIT_MS = 6 * 60_000;
/** The part of the window that no panel covers. */
const FREE = { x0: 60, y0: 130, x1: WIDTH - 60, y1: HEIGHT - 150 };
/** The town of play.ts: the road's corner and end, the lots south of the road, the well that reaches them. */
const ROAD_ROW = 8;
const ROAD_END = { x: 45, y: ROAD_ROW };
const TOWN_VIEW: readonly Point[] = [{ x: 44, y: 5 }, { x: 59, y: 15 }];
const LOTS = { from: { x: 52, y: 9 }, to: { x: 57, y: 10 }, houses: 3 };
const WELL = { x: 52, y: 5 };
/** Places for a granary so near the road that it brings its path along (D_no_traps_in_building), tried in turn. */
const PATH_OFF_ROAD: readonly Point[] = [48, 46, 52, 54, 56, 58, 60].flatMap((x) => [{ x, y: 12 }, { x, y: 11 }]);
/** Places for a granary farther from the road than the path it brings along (D_no_traps_in_building), tried in turn. */
const OFF_ROAD: readonly Point[] = [{ x: 48, y: 14 }, { x: 46, y: 14 }, { x: 50, y: 14 }, { x: 44, y: 14 }, { x: 60, y: 14 }];

interface Point { readonly x: number; readonly y: number }

interface Facts {
  readonly tick: number;
  readonly date: { year: number; month: number; day: number };
  readonly funds: number;
  readonly population: number;
  readonly buildingsByKind: Record<string, number>;
  readonly lastRefusal: string | null;
  readonly paused: boolean;
  readonly speed: number;
  readonly hashFailures: number;
  readonly reachShown: number;
  readonly marksShown: number;
  readonly ghostWarning: string;
  readonly entry: Point | null;
  readonly error: string | null;
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

async function runIn(language: "ru" | "en", args: ReadonlyMap<string, string>, rebuild: boolean): Promise<string[]> {
  const suffix = language === "ru" ? "" : `-${language}`;
  const problems: string[] = [];
  const fail = (problem: string): void => void problems.push(`first player (${language}): ${problem}`);
  const session = await openPage(
    {
      url: args.get("url") ?? null,
      rebuild,
      width: WIDTH,
      height: HEIGHT,
      query: ["debug=1", "new=1", "sw=0", `lang=${language}`, ...(args.has("seed") ? [`seed=${args.get("seed") ?? ""}`] : [])].join("&"),
      gpu: args.has("gpu"),
      headed: args.has("headed"),
      channel: args.get("channel") ?? null,
      readyTimeoutMs: 120_000,
    },
    "__game",
    "The game",
  );
  const { page } = session;
  const facts = async (): Promise<Facts> => (await page.evaluate("(() => { const g = window.__game; const out = {}; for (const key of Object.keys(g)) if (typeof g[key] !== 'function') out[key] = g[key]; return JSON.parse(JSON.stringify(out)); })()")) as Facts;
  const at = async (tile: Point): Promise<Point> => (await page.evaluate(`JSON.parse(JSON.stringify(window.__game.tileToClient(${String(tile.x)}, ${String(tile.y)})))`)) as Point;
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const textOf = async (selector: string): Promise<string> => ((await count(selector)) === 0 ? "" : (await page.locator(selector).innerText({ timeout: 5000 })).trim());
  const attribute = async (selector: string, name: string): Promise<string | null> => (await page.evaluate(`document.querySelector(${JSON.stringify(selector)})?.dataset[${JSON.stringify(name)}] ?? null`)) as string | null;
  const shoot = async (name: string): Promise<void> => {
    const png = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS });
    const file = resolve(SHOTS_OUT_DIR, `${name}${suffix}.png`);
    writeFileSync(file, png);
    if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) fail(`${name}${suffix}.png is blank`);
    const now = await facts();
    console.log(`${file}\n  year ${String(now.date.year)}, month ${String(now.date.month + 1)}, day ${String(now.date.day)}: ${String(now.population)} people, ${String(now.funds)} rings`);
    // A text that is not in the catalogue shows as its key in square brackets.
    const missing = (await page.evaluate("(document.getElementById('ui-root')?.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(' ')")) as string;
    if (missing !== "") fail(`${name}${suffix}.png shows text keys: ${missing}`);
  };
  const settle = async (): Promise<void> => {
    let last = await at({ x: 40, y: 40 });
    for (let i = 0; i < 100; i++) {
      await sleep(200);
      const now = await at({ x: 40, y: 40 });
      if (Math.abs(now.x - last.x) + Math.abs(now.y - last.y) < 0.05) return;
      last = now;
    }
    fail("the camera did not come to rest");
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
  const hover = async (tile: Point): Promise<void> => {
    const p = await at(tile);
    await page.mouse.move(p.x, p.y, { steps: 3 });
    await sleep(350);
  };
  const click = async (tile: Point): Promise<void> => {
    const p = await at(tile);
    await page.mouse.move(p.x, p.y, { steps: 2 });
    await page.mouse.down();
    await page.mouse.up();
    await sleep(350);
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
  const choose = async (category: string, card: string): Promise<void> => {
    await takeTool({ count, press: (selector) => page.locator(selector).click({ timeout: 30_000 }) }, category, card);
  };
  /** Puts the tool down and closes whatever is open. */
  const putDown = async (): Promise<void> => {
    for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
    await sleep(200);
  };
  const waitFor = async (what: string, done: () => Promise<boolean>, longest = WAIT_MS): Promise<boolean> => {
    const until = Date.now() + longest;
    let shown = Date.now();
    for (;;) {
      const now = await facts();
      if (now.error !== null) {
        fail(`the game stopped: ${now.error}`);
        return false;
      }
      if (await done()) return true;
      if (Date.now() > until) {
        fail(`waited too long for ${what}`);
        return false;
      }
      if (Date.now() - shown > 30_000) {
        shown = Date.now();
        console.log(`  waiting for ${what}: tick ${String(now.tick)}, ${String(now.population)} people`);
      }
      await sleep(250);
    }
  };
  const pause = async (wanted: boolean): Promise<void> => {
    if ((await facts()).paused !== wanted) await page.keyboard.press("Space");
    await waitFor(wanted ? "the pause" : "time to run", async () => (await facts()).paused === wanted, 10_000);
  };
  const kinds = async (kind: string): Promise<number> => (await facts()).buildingsByKind[kind] ?? 0;
  const hint = '[data-testid="pointer-hint"]';
  // What goes on stands in the journal under "Now": a card is only seconds on the screen. The walk has the journal open to read it.
  const card = (topic: string): string => `${lineOf(topic)}[data-open="yes"]`;
  const goesOn = async (topic: string): Promise<boolean> => {
    await openJournal(page);
    return (await count(card(topic))) > 0;
  };
  const inspector = (value: string): string => `[data-testid="inspector"] [data-value="${value}"]`;

  try {
    const start = await facts();
    const entry = start.entry ?? { x: 72, y: 0 };

    // ---- D-7: the clock stands while the letter is read, and goes on at its button. ----
    await sleep(1000);
    if ((await count('[data-testid="mission-letter"]')) !== 1) fail("no letter of the Council at the start of a new city");
    const reading = await facts();
    if (!reading.paused) fail("D-7: the clock runs behind the Council's letter");
    await sleep(2000);
    if ((await facts()).tick !== reading.tick) fail(`D-7: the town went from tick ${String(reading.tick)} to ${String((await facts()).tick)} while the letter was open`);
    await shoot("first-letter-clock");
    await page.locator('[data-testid="letter-begin"]').click({ timeout: 30_000 });
    if (!(await waitFor("the clock to run after the letter", async () => !(await facts()).paused && (await facts()).tick > reading.tick, 15_000))) fail("D-7: the clock did not go on when the letter was closed");
    // Read again from the guide's chip: it stands again, and goes on again.
    if ((await count('[data-testid="letter-reopen"]')) === 1) {
      await page.locator('[data-testid="letter-reopen"]').click({ timeout: 30_000 });
      await sleep(400);
      const again = await facts();
      if ((await count('[data-testid="mission-letter"]')) !== 1) fail("the letter did not open again");
      if (!again.paused) fail("D-7: the clock runs behind the letter when it is opened again");
      await page.locator('[data-testid="letter-begin"]').click({ timeout: 30_000 });
      await waitFor("the clock to run after the second reading", async () => !(await facts()).paused, 15_000);
    } else {
      fail("no way back to the letter");
    }
    // How the view is moved is said until it has been moved.
    const moveHint = '[data-testid="guide"] [data-value="hint"]';
    if ((await count(moveHint)) !== 1) fail("the guide does not say how the view is moved");
    else console.log(`  the guide on the view: "${await textOf(moveHint)}"`);
    await pause(true);
    await page.mouse.move(WIDTH / 2, HEIGHT / 2 + 120);
    await shoot("first-guide-hint");

    // ---- Where a tool may stand (the owner's session on a phone: "nowhere is allowed"). Before anything is built and
    // before the view is moved, a well in hand marks the ground that takes a well. The mission opens on the river
    // (D_first_view_on_the_river): much of that ground is on screen and the middle takes the well. Over the dry ground
    // by the valley's entry the refusal must still say where the marked ground is. ----
    const marks = async (): Promise<{ shown: number; now: number; roadFirst: number }> => {
      const inView = (await page.evaluate("JSON.parse(JSON.stringify(window.__game.marksInView()))")) as { now: number; roadFirst: number };
      return { shown: (await facts()).marksShown, ...inView };
    };
    if ((await marks()).shown !== 0) fail("the ground is marked with no tool in hand");
    await choose("water_food", "well");
    await page.mouse.move(WIDTH / 2, HEIGHT / 2 + 120);
    await sleep(400);
    const opening = await marks();
    console.log(`  a well in hand on the opening view: ${String(opening.shown)} tiles of the map take a well; ${String(opening.now)} of them are in the view`);
    if (opening.shown < 1) fail("a well in hand marks no ground");
    if (opening.now < 20) fail(`the opening view shows ${String(opening.now)} tiles that take a well: the river is not in it`);
    const offered = await textOf(hint);
    console.log(`  the well held over the middle of the opening view: "${offered}"`);
    if ((await attribute(hint, "verdict")) !== "allowed") fail(`the middle of the opening view does not take a well: "${offered}"`);
    // The words under the resting pointer are those a tap is refused with (the tools' own test holds the two together);
    // nothing is tapped here, so that the session's last refusal stays what the later steps expect.
    const dry = await at(entry);
    await page.mouse.move(dry.x, dry.y);
    await sleep(400);
    const said = await textOf(hint);
    console.log(`  the well held by the valley's entry: "${said}"`);
    if (!/краем экрана|за экраном|отмечено на земле/.test(said) && !/edge of the screen|off screen|marked on the ground/.test(said)) fail(`the well's refusal does not say where the marked ground is: "${said}"`);
    await shoot("first-marks-opening");
    await putDown();
    if ((await marks()).shown !== 0) fail("the well's marks stay on the ground after the tool was put down");

    // ---- D-8: a click on the waymark of the entry opens the entry's own panel. ----
    await bringIntoView(entry, { x: entry.x, y: 6 });
    if ((await count(moveHint)) !== 0) fail("the guide still says how the view is moved after it was moved");
    await click(entry);
    await sleep(500);
    const entryTitle = await textOf(inspector("title"));
    const entryNote = await textOf(inspector("note"));
    console.log(`  the entry's panel: "${entryTitle}" / "${entryNote}" / "${await textOf(inspector("terrain"))}"`);
    if ((await attribute('[data-testid="inspector"]', "slot")) !== "tile" || entryNote === "") fail(`D-8: a click on the waymark opened "${entryTitle}" without the entry's note`);
    await page.mouse.move(WIDTH / 2 + 260, HEIGHT / 2 + 160);
    await shoot("first-waymark-panel");
    await putDown();

    // ---- The same marks where the town belongs, by the edge of the plain: each tool's own ground. ----
    await bringIntoView(...TOWN_VIEW);
    for (const [category, tool, picture] of [["water_food", "well", "first-marks-well"], ["homes", "house_lot", "first-marks-lot"], ["fields", "flood_plot", "first-marks-plot"]] as const) {
      await choose(category, tool);
      await page.mouse.move(WIDTH - 30, HEIGHT / 2);
      await sleep(500);
      const found = await marks();
      console.log(`  ${tool} in hand by the plain: ${String(found.shown)} tiles marked on the map; in view ${String(found.now)} that take it now and ${String(found.roadFirst)} that want a road first`);
      if (found.now + found.roadFirst < 20) fail(`${tool} in hand: ${String(found.now + found.roadFirst)} marked tiles in a view of the plain's edge`);
      await shoot(picture);
      await putDown();
      if ((await marks()).shown !== 0) fail(`the marks of ${tool} stay on the ground after the tool was put down`);
    }

    if (language === "en") {
      // The well's panel in English, and nothing more: the rest is the Russian run's.
      await bringIntoView(...TOWN_VIEW);
      await choose("water_food", "well");
      await click(WELL);
      await putDown();
      await click(WELL);
      await sleep(500);
      if ((await textOf(inspector("purpose"))) === "" || (await textOf(inspector("houses-served"))) === "") fail("D-9: the well's panel says nothing of what it does");
      await page.mouse.move(WIDTH / 2 + 200, HEIGHT - 260);
      await shoot("first-well-selected");
      return problems;
    }

    // ---- D-6: the road, and nothing alarming where it has just been laid. ----
    const corner = { x: entry.x, y: ROAD_ROW };
    await page.mouse.move(WIDTH / 2, HEIGHT / 2);
    await page.mouse.wheel(0, 120);
    await settle();
    await bringIntoView(entry, corner, ROAD_END);
    await choose("roads", "road_dirt");
    await drag(entry, corner);
    await sleep(400);
    await drag(corner, ROAD_END);
    await sleep(700);
    const laid = await facts();
    if (laid.funds >= start.funds || laid.lastRefusal !== null) fail(`the road was not laid (${String(laid.lastRefusal)})`);
    if ((await count(hint)) !== 0) fail(`D-6: at the end of the road just laid the hint says "${await textOf(hint)}"`);
    if ((await count('[data-testid="refusal-message"]')) !== 0) fail(`D-6: a refusal is shown after a road that was laid: "${await textOf('[data-testid="refusal-message"]')}"`);
    await shoot("first-after-road");
    // One tile on, the tool speaks again.
    await hover({ x: ROAD_END.x - 1, y: ROAD_END.y });
    if ((await count(hint)) !== 1) fail("D-6: the hint did not come back when the pointer moved to the next tile");
    await putDown();
    const lotsLine = await textOf('[data-testid="guide"] [data-value="line"]');
    console.log(`  the guide after the road: "${lotsLine}"`);

    await page.mouse.move(WIDTH / 2, HEIGHT / 2);
    await page.mouse.wheel(0, -120);
    await settle();
    await bringIntoView(...TOWN_VIEW);

    // ---- D-1: a granary away from the road is allowed, and says before the click that it will not work. ----
    await choose("stores_trade", "granary");
    await hover({ x: 50, y: ROAD_ROW + 1 });
    if ((await attribute(hint, "verdict")) !== "allowed") fail(`a granary right by the road reads "${String(await attribute(hint, "verdict"))}": ${await textOf(hint)}`);
    // Nearer it settles right by the road; with two or three free rows between, the price holds the path that comes along.
    let withPath = "";
    for (const place of PATH_OFF_ROAD) {
      await hover(place);
      if ((await attribute(hint, "verdict")) !== "allowed" || (await count(`${hint} [data-value="note"]`)) !== 1) continue;
      withPath = (await textOf(hint)).replace(/\s+/g, " ");
      console.log(`  a granary held at ${String(place.x)},${String(place.y)} brings its path: "${withPath}"`);
      await shoot("first-own-path");
      break;
    }
    if (withPath === "") fail(`a granary a few tiles off the road brings no path; the last hint was "${await textOf(hint)}"`);
    let offRoad: Point | null = null;
    for (const place of OFF_ROAD) {
      await hover(place);
      if ((await attribute(hint, "verdict")) === "warned") {
        offRoad = place;
        break;
      }
    }
    if (offRoad === null) {
      fail(`D-1: no place away from the road shows a warning; the last hint was "${await textOf(hint)}"`);
    } else {
      console.log(`  granary held at ${String(offRoad.x)},${String(offRoad.y)}: "${(await textOf(hint)).replace(/\s+/g, " ")}"`);
      if ((await facts()).ghostWarning === "") fail("D-1: the ghost does not look warned");
      await shoot("first-offroad-preview");
      await click(offRoad);
      if ((await kinds("granary")) !== 1) fail(`D-1: the granary away from the road was not placed (${String((await facts()).lastRefusal)})`);
    }
    await putDown();

    // ---- D-10: a refusal says how near a road must be, and which ground a building needs. ----
    await choose("homes", "house_lot");
    await hover({ x: 53, y: 2 });
    const tooFar = await textOf(hint);
    console.log(`  a lot far from the road: "${tooFar}"`);
    if ((await attribute(hint, "reason")) !== "ui.refuse.tooFarFromRoad" || !/\d/.test(tooFar)) fail(`D-10: a lot far from the road reads "${tooFar}"`);
    await shoot("first-too-far");
    await putDown();
    await choose("fields", "flood_plot");
    await drag({ x: 53, y: 3 }, { x: 55, y: 5 }, async () => {
      await sleep(500);
      const ground = await textOf(hint);
      console.log(`  a plot over dry ground: "${ground}"`);
      if ((await attribute(hint, "reason")) !== "ui.refuse.needsGround.floodplain") fail(`D-10: a plot over dry ground reads "${ground}"`);
      await shoot("first-needs-plain");
    });
    await sleep(300);
    await putDown();

    // ---- Lots without water; families come; the cards count what stands wrong now. ----
    await choose("homes", "house_lot");
    await drag(LOTS.from, LOTS.to);
    if (!(await waitFor("three house lots", async () => (await kinds("house_lot")) === LOTS.houses, 10_000))) throw new Error("the lots were not placed");
    await putDown();
    await page.mouse.move(WIDTH / 2 + 300, 180);
    await page.locator('[data-time="4"]').click({ timeout: 30_000 });
    await pause(false);
    if (offRoad !== null) {
      await waitFor("the card about the granary without a road", () => goesOn("noRoad"), 60_000);
      if ((await attribute(card("noRoad"), "severity")) !== "warning") fail("D-1: the card about a building without a road is no warning");
    }
    if (!(await waitFor("the first family", async () => (await facts()).population > 0))) throw new Error("no family came");
    await waitFor("houses without water and food", () => goesOn("houseDry"));
    // A little longer, so that more than one house is in that state.
    for (let i = 0; i < 360 && Number(await attribute(card("houseDry"), "count")) < 2; i++) await sleep(250);
    await pause(true);
    const dryCount = Number(await attribute(card("houseDry"), "count"));
    console.log(`  the line: "${await textOf(`${card("houseDry")} [data-value="text"]`)}" (${String(dryCount)} of ${String(LOTS.houses)} houses)`);
    if (!(dryCount >= 1 && dryCount <= LOTS.houses)) fail(`D-3: the line counts ${String(dryCount)} houses without water in a town of ${String(LOTS.houses)}`);
    await page.mouse.move(WIDTH / 2 + 300, HEIGHT / 2 + 150);
    await sleep(300);
    await shoot("first-cards");
    if (offRoad !== null && (await count(`${card("noRoad")} [data-testid="herald-line-show"]`)) === 1) {
      await page.locator(`${card("noRoad")} [data-testid="herald-line-show"]`).click({ timeout: 30_000 });
      await sleep(900);
      await settle();
      console.log(`  "show me" of the card: "${await textOf(inspector("title"))}", "${await textOf('[data-testid="inspector-reason"]')}"`);
      if ((await attribute('[data-testid="inspector"]', "slot")) !== "building") fail('D-1: "show me" of the card did not open the granary');
      await shoot("first-noroad-show");
      await putDown();
      await bringIntoView(...TOWN_VIEW);
    }

    // ---- D-9, D-3: the well. Its reach is drawn before the click; once dug, no house is without water. ----
    await choose("water_food", "well");
    await hover(WELL);
    if ((await facts()).reachShown < 1) fail("D-9: a well in hand draws no reach");
    await shoot("first-well-reach-hand");
    await click(WELL);
    if ((await kinds("well")) !== 1) fail(`the well was not dug (${String((await facts()).lastRefusal)})`);
    await page.mouse.move(WIDTH / 2 + 300, HEIGHT / 2 + 150);
    // The clock stands. The card must go all the same: it counts the houses as they are now.
    if (!(await waitFor("the card about dry houses to go", async () => !(await goesOn("houseDry")), 8000))) fail("D-3: the journal still counts houses without water after the well reached all of them");
    await closeJournal(page);
    await putDown();
    await shoot("first-card-gone");
    await click(WELL);
    await sleep(500);
    const serves = await textOf(inspector("houses-served"));
    console.log(`  the well's panel: "${await textOf(inspector("purpose"))}" / "${serves}"`);
    if ((await textOf(inspector("purpose"))) === "" || !serves.includes(String(LOTS.houses))) fail(`D-9: the well's panel reads "${serves}", not ${String(LOTS.houses)} houses`);
    if ((await facts()).reachShown !== 1) fail("D-9: the selected well's reach is not drawn");
    await page.mouse.move(WIDTH / 2 + 200, HEIGHT - 260);
    await shoot("first-well-selected");
    await putDown();
    if ((await facts()).reachShown !== 0) fail("the reach stays drawn with nothing in hand and nothing selected");
    await choose("homes", "house_lot");
    await hover({ x: 50, y: 6 });
    if ((await facts()).reachShown !== 1) fail("D-9: a house lot in hand does not show where the well's water reaches");
    await shoot("first-lot-reach");
    await putDown();

    // ---- D-1: a road laid to the granary: its card goes. ----
    if (offRoad !== null) {
      await choose("roads", "road_dirt");
      await drag({ x: offRoad.x - 1, y: ROAD_ROW }, { x: offRoad.x - 1, y: offRoad.y });
      await sleep(500);
      await page.mouse.move(WIDTH / 2 + 300, HEIGHT / 2 + 150);
      if (!(await waitFor("the card about the granary to go", async () => !(await goesOn("noRoad")), 8000))) fail(`D-1: the card "no road" stays after a road was laid to the granary (${String((await facts()).lastRefusal)})`);
      await putDown();
    }

    const end = await facts();
    if (end.hashFailures !== 0) fail("the view changed simulation state (hash check)");
    if (end.error !== null) fail(`the game stopped: ${end.error}`);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
    try {
      writeFileSync(resolve(SHOTS_OUT_DIR, `first-failed${suffix}.png`), await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
    } catch {
      // The page is gone; the reason is already on the list.
    }
  } finally {
    if (session.consoleErrors.length > 0) fail(`console errors: ${session.consoleErrors.join(" | ")}`);
    await session.close();
  }
  return problems;
}

/** Plays the first-time player's findings again, in Russian and (the panels) in English; returns the problems met. */
export async function runFirstPlayerShots(args: ReadonlyMap<string, string>, rebuild: boolean): Promise<string[]> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const problems: string[] = [];
  let build = rebuild;
  for (const language of ["ru", "en"] as const) {
    problems.push(...(await runIn(language, args, build)));
    build = false;
  }
  return problems;
}
