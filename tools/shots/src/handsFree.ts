// The map stays the player's with a tool in hand, and Herald cards fold
// (D_hands_free_and_folding_notices), as a part of `pnpm shot --game`. Opens the game itself
// (a new city, the debug handle, no service worker) and plays it with real mouse, wheel and
// keyboard events:
//
//   - a tray folds when a card is taken; the lit category and the bar above the dock say
//     what is in hand; a press on the lit category puts the tool away and opens nothing
//   - with a tool in hand, the right button's drag, the middle button's drag, the space bar
//     held with a drag, two fingers on a trackpad, a wheel's notch and a pinch all move or
//     zoom the map and leave the tool where it is; the space bar alone still pauses
//   - a right click, and Escape, step back one level: a begun drag, then the tool, then an
//     open tray, then an open panel
//   - the menu's row says what scrolling does and goes round its three settings
//   - a Herald card folds into a chip and opens again from it; folded chips cover neither
//     the dock nor the status nor an open panel, in a full, a low and a tall window
//
// What stands for a trackpad here. The check browser makes every wheel event with one
// notch (120) in its legacy field, whatever its pixels are, so a made event that goes
// straight down reads as a wheel. Two fingers are therefore played as a stream of small
// steps with a sideways part, which no wheel makes; a pinch as wheel events with the
// control flag, which is how the browser reports one. A real trackpad was not at hand.
//
// It also writes the pictures of this change to `shots-out/`: `hands-*.png`.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { SHOTS_OUT_DIR } from "./paths.js";
import { takeTool } from "./takeTool.js";

const WIDTH = 1280;
const HEIGHT = 800;
/** The window of the owner's own play, for the second set of pictures. */
const WIDE = { width: 1728, height: 1085 } as const;
/** A phone held sideways and one held upright: the low and the tall arrangement. */
const LOW = { width: 844, height: 390 } as const;
const TALL = { width: 390, height: 780 } as const;
/** The part of the full window that no panel covers. */
const FREE = { x0: 380, y0: 150, x1: WIDTH - 60, y1: HEIGHT - 170 };
/** Longest wait for the town's troubles to be told, in real time. */
const WAIT_MS = 6 * 60_000;

// The town of play.ts: the road from the entry to the plain, lots south of it, and a granary
// with a free row between it and the road. Without a well and with a granary off the road it
// has three things to tell within a game month: the first family, the houses without water
// and food, the granary without a road.
const ROAD_ROW = 8;
const ROAD_END = { x: 45, y: ROAD_ROW };
const TOWN_VIEW: readonly Point[] = [{ x: 46, y: 5 }, { x: 60, y: 12 }];
const LOTS = { from: { x: 52, y: 9 }, to: { x: 57, y: 10 }, houses: 3 };
const OFF_ROAD: readonly Point[] = [{ x: 60, y: 10 }, { x: 60, y: 11 }, { x: 46, y: 11 }, { x: 50, y: 12 }, { x: 62, y: 3 }];

interface Point { readonly x: number; readonly y: number }
interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

interface Facts {
  readonly tick: number;
  readonly funds: number;
  readonly population: number;
  readonly buildings: number;
  readonly buildingsByKind: Record<string, number>;
  readonly lastRefusal: string | null;
  readonly paused: boolean;
  readonly tool: string;
  readonly scrollGesture: string;
  readonly grab: string;
  readonly pose: { centreX: number; centreY: number; zoomStep: number };
  readonly entry: Point | null;
  readonly error: string | null;
  readonly hashFailures: number;
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;

export async function runHandsFreeShots(args: ReadonlyMap<string, string>): Promise<string[]> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const problems: string[] = [];
  const fail = (problem: string): void => void problems.push(`hands free: ${problem}`);
  const session = await openPage(
    {
      url: null, rebuild: false, width: WIDTH, height: HEIGHT, query: "debug=1&new=1&sw=0&dpr=1",
      gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 120_000,
    },
    "__game",
    "The game",
  );
  const { page } = session;
  const protocol = await session.protocol();
  const call = async <T>(code: string): Promise<T> => (await page.evaluate(`JSON.parse(JSON.stringify((${code}) ?? null))`)) as T;
  const facts = async (): Promise<Facts> => call<Facts>("(() => { const g = window.__game; const out = {}; for (const key of Object.keys(g)) if (typeof g[key] !== 'function') out[key] = g[key]; return out; })()");
  const at = async (tile: Point): Promise<Point> => call<Point>(`window.__game.tileToClient(${String(tile.x)}, ${String(tile.y)})`);
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const click = (selector: string): Promise<void> => page.locator(selector).click({ timeout: 30_000 });
  const textOf = async (selector: string): Promise<string> => ((await count(selector)) === 0 ? "" : (await page.locator(selector).innerText({ timeout: 5000 })).trim());
  const box = (selector: string): Promise<Box | null> =>
    call<Box | null>(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return r.width === 0 || r.height === 0 ? null : { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; })()`);
  const shoot = async (name: string): Promise<void> => {
    const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
    writeFileSync(file, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
    console.log(file);
    // A text that is not in the catalogue shows as its key in square brackets.
    const missing = await call<string>("(document.getElementById('ui-root')?.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(' ')");
    if (missing !== "") fail(`${name}.png shows text keys: ${missing}`);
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
      const from = { x: (FREE.x0 + FREE.x1) / 2 - dx / 2, y: (FREE.y0 + FREE.y1) / 2 - dy / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down({ button: "right" });
      await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
      await page.mouse.up({ button: "right" });
      await settle();
    }
  };
  /** A card of the tray, as a player takes it: the category, then the card. A lit category needs two presses. */
  const choose = async (category: string, card: string): Promise<void> => {
    await takeTool({ count, press: click }, category, card);
  };
  const drag = async (from: Point, to: Point, button: "left" | "middle" | "right" = "left"): Promise<void> => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down({ button });
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up({ button });
  };
  const dragTiles = async (from: Point, to: Point): Promise<void> => drag(await at(from), await at(to));
  /** One wheel event as the browser makes it from its protocol: `control` is how a pinch is reported. */
  const wheel = async (where: Point, deltaX: number, deltaY: number, control = false): Promise<void> => {
    await protocol.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: where.x, y: where.y, deltaX, deltaY, modifiers: control ? 2 : 0 });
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
        console.log(`  waiting for ${what}: tick ${String(now.tick)}, ${String(now.population)} people, ${String(now.funds)} rings`);
      }
      await sleep(250);
    }
  };
  const pause = async (wanted: boolean): Promise<void> => {
    if ((await facts()).paused !== wanted) await page.keyboard.press("Space");
    await waitFor(wanted ? "the pause" : "time to run", async () => (await facts()).paused === wanted, 10_000);
  };
  const moved = (a: Facts, b: Facts): number => Math.hypot(a.pose.centreX - b.pose.centreX, a.pose.centreY - b.pose.centreY);
  /** The middle of the free part: where the pointer rests and the map is dragged. */
  const middle = { x: (FREE.x0 + FREE.x1) / 2, y: (FREE.y0 + FREE.y1) / 2 };
  /** What must hold after every way of moving the map with a tool in hand. */
  const kept = async (what: string, before: Facts, want: { moved?: boolean; zoom?: number }): Promise<Facts> => {
    await sleep(400);
    const after = await facts();
    if (after.tool !== before.tool) fail(`${what} put the tool away (in hand: "${after.tool}", was "${before.tool}")`);
    if (after.buildings !== before.buildings || after.funds !== before.funds) fail(`${what} built something (${String(before.funds - after.funds)} rings)`);
    if (after.paused !== before.paused) fail(`${what} ${after.paused ? "paused the town" : "let the town run"}`);
    if ((await count(id("hand-chip"))) !== 1) fail(`${what} took the tool's name from above the dock`);
    if ((await count(id("build-tray"))) !== 0) fail(`${what} opened the tray`);
    const distance = moved(before, after);
    if (want.moved === true && distance < 0.5) fail(`${what} did not move the map (${distance.toFixed(2)} tiles)`);
    if (want.moved === false && want.zoom === undefined && distance > 0.05) fail(`${what} moved the map by ${distance.toFixed(2)} tiles`);
    if (want.zoom !== undefined && after.pose.zoomStep - before.pose.zoomStep !== want.zoom) fail(`${what} changed the zoom step by ${String(after.pose.zoomStep - before.pose.zoomStep)}, not ${String(want.zoom)}`);
    if (want.zoom === undefined && after.pose.zoomStep !== before.pose.zoomStep) fail(`${what} zoomed (step ${String(before.pose.zoomStep)} to ${String(after.pose.zoomStep)})`);
    console.log(`  ${what}: ${distance.toFixed(1)} tiles, zoom step ${String(before.pose.zoomStep)} -> ${String(after.pose.zoomStep)}, in hand "${after.tool}"`);
    return after;
  };

  try {
    const start = await facts();
    // The Council's letter goes at the first press of the space bar; the second stops the time.
    await page.keyboard.press("Space");
    await sleep(300);
    await pause(true);
    if (start.scrollGesture !== "auto") fail(`a new player's scroll setting is "${start.scrollGesture}", not "auto"`);

    // ---- A tray folds when a card is taken. ----
    const entry = start.entry ?? { x: 72, y: 0 };
    const corner = { x: entry.x, y: ROAD_ROW };
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.wheel(0, 120);
    await settle();
    if ((await facts()).pose.zoomStep !== start.pose.zoomStep + 1) fail("a notch of the wheel did not zoom one step out with nothing in hand");
    await bringIntoView(entry, corner, ROAD_END);
    await click(id("dock-category-water_food"));
    if ((await count(id("build-tray"))) !== 1) fail("a press on a category did not open its tray");
    // Roads have one kind: the press takes it in hand, and no tray opens (D_one_press_tools).
    await click(id("dock-category-roads"));
    await sleep(300);
    if ((await count(id("build-tray"))) !== 0) fail("a tray stands open with the road in hand");
    if ((await facts()).tool !== "road") fail("a press on the roads did not put the road tool in hand");
    if ((await call<string>(`document.querySelector(${JSON.stringify(id("dock-category-roads"))})?.getAttribute("data-selected") ?? ""`)) !== "yes") fail("the category of the tool in hand is not lit in the dock");
    if ((await call<string>(`document.querySelector(${JSON.stringify(id("hand-chip"))})?.getAttribute("data-form") ?? ""`)) !== "compact") fail("no compact bar above the dock names the tool in hand");
    const named = await textOf(id("hand-chip"));
    console.log(`  the tray folded; above the dock: "${named.replace(/\s+/g, " ")}"`);
    const bar = await box(id("hand-bar"));
    const dock = await box(id("build-dock"));
    if (bar === null || dock === null || bar.y1 > dock.y0 + 0.5) fail("the bar of the tool in hand does not stand above the dock");
    else if (bar.y1 - bar.y0 > 40) fail(`the bar of the tool in hand is ${(bar.y1 - bar.y0).toFixed(0)} px high: not a compact line`);

    // ---- Every way of moving the map, with the road tool in hand. ----
    let now = await facts();
    await drag(middle, { x: middle.x + 140, y: middle.y + 50 }, "right");
    now = await kept("a drag with the right button", now, { moved: true });
    await drag(middle, { x: middle.x - 140, y: middle.y - 50 }, "middle");
    now = await kept("a drag with the middle button", now, { moved: true });
    await page.mouse.move(middle.x, middle.y);
    for (let i = 0; i < 14; i++) {
      await wheel(middle, 3, 8);
      await sleep(16);
    }
    now = await kept("two fingers on a trackpad", now, { moved: true });
    for (let i = 0; i < 14; i++) {
      await wheel(middle, -3, -8);
      await sleep(16);
    }
    now = await kept("two fingers back", now, { moved: true });
    await sleep(400);
    await page.mouse.wheel(0, 120);
    now = await kept("a notch of the mouse wheel", now, { zoom: 1 });
    await sleep(400);
    await page.mouse.wheel(0, -120);
    now = await kept("a notch back", now, { zoom: -1 });
    await sleep(400);
    await wheel(middle, 0, -40, true);
    now = await kept("a pinch apart", now, { zoom: -1 });
    await sleep(400);
    await wheel(middle, 0, 40, true);
    now = await kept("a pinch together", now, { zoom: 1 });
    // The space bar held: the left button drags the map, nothing is built, and the release is no pause.
    await page.mouse.move(middle.x, middle.y);
    await page.keyboard.down("Space");
    await sleep(150);
    if ((await facts()).grab !== "ready") fail("the pointer does not say that the space bar lets it take hold of the map");
    await page.mouse.down();
    await page.mouse.move(middle.x + 150, middle.y + 40, { steps: 8 });
    if ((await facts()).grab !== "dragging") fail("the pointer does not say that the map is being dragged");
    await page.mouse.up();
    await page.keyboard.up("Space");
    now = await kept("the space bar held with a drag", now, { moved: true });
    if ((await facts()).grab !== "none") fail("the pointer still says it would drag the map after the space bar was let go");
    // Alone, the bar is the pause it always was.
    await page.keyboard.press("Space");
    await sleep(300);
    if ((await facts()).paused) fail("the space bar alone did not let the town run");
    await page.keyboard.press("Space");
    await sleep(300);
    if (!(await facts()).paused) fail("the space bar alone did not pause the town");
    // Letter and arrow keys.
    await page.keyboard.down("KeyD");
    await sleep(300);
    await page.keyboard.up("KeyD");
    now = await kept("the D key", now, { moved: true });
    await page.keyboard.down("ArrowLeft");
    await sleep(300);
    await page.keyboard.up("ArrowLeft");
    now = await kept("the left arrow", now, { moved: true });
    await settle();

    // ---- One level back at a time. ----
    await bringIntoView(entry, corner, ROAD_END);
    const from = await at(entry);
    const to = await at(corner);
    const purse = (await facts()).funds;
    // A drag begun: Escape gives the drag up and leaves the tool; the button's release then builds nothing.
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await sleep(300);
    now = await facts();
    if (now.tool !== "road") fail("Escape in the middle of a road put the tool away as well as the road");
    if (now.funds !== purse) fail("a road given up with Escape was built all the same");
    // The same with the right button.
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await page.mouse.down({ button: "right" });
    await page.mouse.up({ button: "right" });
    await page.mouse.up();
    await sleep(300);
    now = await facts();
    if (now.tool !== "road" || now.funds !== purse) fail("the right button in the middle of a road did more than give the road up");
    // A panel open and a tool in hand: one right click puts the tool away and leaves the panel; the next closes the panel.
    await page.keyboard.press("Escape");
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.down();
    await page.mouse.up();
    await sleep(400);
    if ((await count(id("inspector"))) !== 1) fail("a click on the ground did not open its panel");
    await page.keyboard.press("Digit1");
    await sleep(200);
    if ((await count(id("build-tray"))) !== 1) fail("the key of the roads did not open their tray");
    await page.keyboard.press("KeyF");
    await sleep(300);
    now = await facts();
    if (now.tool !== "road" || (await count(id("build-tray"))) !== 0) fail(`the card's key did not take the road and fold the tray (in hand "${now.tool}")`);
    const panelStays = (await count(id("inspector"))) === 1;
    const rightClick = async (): Promise<void> => {
      await page.mouse.move(middle.x + 40, middle.y + 40);
      await page.mouse.down({ button: "right" });
      await page.mouse.up({ button: "right" });
      await sleep(300);
    };
    await rightClick();
    if ((await facts()).tool !== "inspect") fail("a right click did not put the tool away");
    if (panelStays && (await count(id("inspector"))) !== 1) fail("the right click that put the tool away closed the open panel as well");
    if (panelStays) {
      await rightClick();
      if ((await count(id("inspector"))) !== 0) fail("the next right click did not close the panel");
    }
    console.log(`  one level at a time: a road given up twice with the tool kept; the tool put away${panelStays ? ", then the panel closed" : " (taking the tool had closed the panel)"}`);
    // A tray alone is one level; the lit category leads back to its tray, or puts the only thing it has away.
    await click(id("dock-category-water_food"));
    await rightClick();
    if ((await count(id("build-tray"))) !== 0) fail("a right click did not close the open tray");
    await choose("roads", "road_dirt");
    await click(id("dock-category-roads"));
    await sleep(200);
    if ((await facts()).tool !== "inspect" || (await count(id("build-tray"))) !== 0) fail("a press on the lit roads did not put the road away, or opened a tray");
    await choose("water_food", "well");
    await click(id("dock-category-water_food"));
    await sleep(200);
    if ((await facts()).tool !== "inspect" || (await count(id("build-tray"))) !== 1) fail("a press on the lit category did not lead back to its tray");
    await click(id("dock-category-water_food"));
    if ((await count(id("hand-bar"))) !== 0) fail("the bar above the dock stayed after the tool was put away");

    // ---- The setting for what scrolling does. ----
    const chooseScroll = async (choice: "auto" | "zoom" | "pan"): Promise<string> => {
      await click(id("menu-button"));
      await click(id("menu-settings"));
      await click(id("settings-open-interface"));
      await click(id(`settings-scroll-${choice}`));
      const got = (await facts()).scrollGesture;
      if (got !== choice) fail(`the scroll setting gave "${got}", not "${choice}"`);
      const words = (await textOf(`${id("settings-scroll")} [data-value="note"]`)).replace(/\s+/g, " ");
      // One Escape goes back to the list of the settings, the next to the menu, the last one closes it.
      for (let step = 0; step < 3; step++) await page.keyboard.press("Escape");
      await sleep(300);
      if ((await count(id("game-menu"))) !== 0) fail("three presses of Escape did not leave the settings and the menu");
      return words;
    };
    const always = await chooseScroll("zoom");
    // "Always zooms": the two fingers that moved the map before now zoom it, one step for the whole movement.
    now = await facts();
    await page.mouse.move(middle.x, middle.y);
    // One long step is enough for a zoom step, however slowly a busy machine hands the events over.
    await wheel(middle, 3, 120);
    await sleep(500);
    const zoomed = await facts();
    if (zoomed.pose.zoomStep !== now.pose.zoomStep + 1) fail(`with the setting "always zooms" two fingers changed the zoom step by ${String(zoomed.pose.zoomStep - now.pose.zoomStep)}`);
    await sleep(400);
    await page.mouse.wheel(0, -120);
    await sleep(400);
    await chooseScroll("pan");
    const first = await chooseScroll("auto");
    console.log(`  the setting: "${always}" and back to "${first}"`);

    // ---- A small town with troubles, for the Herald. ----
    await choose("roads", "road_dirt");
    await dragTiles(entry, corner);
    await dragTiles(corner, ROAD_END);
    await sleep(300);
    if ((await facts()).funds >= purse) fail(`the road was not laid (${String((await facts()).lastRefusal)})`);
    await page.keyboard.press("Escape");
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.wheel(0, -120);
    await settle();
    await bringIntoView(...TOWN_VIEW);
    await choose("homes", "house_lot");
    await dragTiles(LOTS.from, LOTS.to);
    await waitFor("three house lots", async () => ((await facts()).buildingsByKind["house_lot"] ?? 0) === LOTS.houses, 10_000);
    await choose("stores_trade", "granary");
    for (const place of OFF_ROAD) {
      const p = await at(place);
      await page.mouse.move(p.x, p.y, { steps: 2 });
      await page.mouse.down();
      await page.mouse.up();
      await sleep(300);
      if (((await facts()).buildingsByKind["granary"] ?? 0) === 1) break;
    }
    if (((await facts()).buildingsByKind["granary"] ?? 0) !== 1) fail(`no granary could be placed away from the road (${String((await facts()).lastRefusal)})`);
    await page.keyboard.press("Escape");
    console.log(`  the town: ${String((await facts()).buildings)} buildings, ${String((await facts()).funds)} rings left`);
    await page.mouse.move(middle.x, 170);
    await click('[data-time="4"]');
    await pause(false);
    const onScreen = async (): Promise<string[]> =>
      call<string[]>(`[...document.querySelectorAll('[data-testid="herald-card"], [data-testid="herald-chip"]')].map((e) => e.dataset.topic + ":" + e.dataset.severity)`);
    const troubles = async (): Promise<number> => (await onScreen()).filter((line) => line.endsWith(":warning") || line.endsWith(":notice")).length;
    if (!(await waitFor("three troubles told by the Herald", async () => (await troubles()) >= 3))) throw new Error(`the Herald told ${JSON.stringify(await onScreen())}`);
    await pause(true);
    console.log(`  the Herald: ${(await onScreen()).join(", ")}`);

    // ---- Cards fold, by hand and by themselves, and open again. ----
    const cards = (): Promise<number> => count(id("herald-card"));
    const chips = (): Promise<number> => count(id("herald-chip"));
    const said = (): Promise<string> => textOf(id("herald-announcer"));
    const unread = async (): Promise<number> => Number(await call<string>(`document.querySelector(${JSON.stringify(id("herald-bell"))})?.dataset.unread ?? "0"`));
    if ((await cards()) > 3) fail(`${String(await cards())} cards are open at once`);
    // Left alone, every open card folds by itself; the town stands, the Herald's time is the player's.
    const folding = Date.now();
    await page.mouse.move(middle.x, middle.y);
    if (!(await waitFor("every open card to fold by itself", async () => (await cards()) === 0, 150_000))) fail("an open card did not fold by itself");
    else console.log(`  left alone, every card had folded after ${((Date.now() - folding) / 1000).toFixed(0)} s; ${String(await chips())} chips`);
    const folded = await chips();
    if (folded < 3) fail(`only ${String(folded)} chips are left of the three troubles`);
    const spoken = await said();
    const bell = await unread();
    console.log(`  the Bell counts ${String(bell)} not read`);
    if (bell > folded) fail(`the Bell counts ${String(bell)} warnings as not read with ${String(folded)} lines on the screen`);

    /** The chips cover neither the dock nor the status nor a panel that is open. */
    const chipsApart = async (window: string, others: Readonly<Record<string, string>>): Promise<void> => {
      const strip = await box(id("herald-chips"));
      if (strip === null) {
        fail(`${window}: the strip of chips is not drawn`);
        return;
      }
      const size = await call<{ w: number; h: number }>("({ w: window.innerWidth, h: window.innerHeight })");
      if (strip.x0 < -0.5 || strip.y0 < -0.5 || strip.x1 > size.w + 0.5 || strip.y1 > size.h + 0.5) fail(`${window}: the chips leave the window (${describe(strip)})`);
      for (const [name, selector] of Object.entries(others)) {
        const other = await box(selector);
        if (other === null) fail(`${window}: no ${name} on the page`);
        else if (strip.x0 < other.x1 - 0.5 && other.x0 < strip.x1 - 0.5 && strip.y0 < other.y1 - 0.5 && other.y0 < strip.y1 - 0.5) fail(`${window}: the chips (${describe(strip)}) lie over the ${name} (${describe(other)})`);
      }
      // Each chip can be pressed: nothing lies over its middle.
      const covered = await call<string[]>(`[...document.querySelectorAll('[data-testid="herald-chip"], [data-testid="herald-fold-all"]')].filter((e) => { const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(top && e.contains(top)); }).map((e) => e.dataset.topic ?? e.dataset.testid)`);
      if (covered.length > 0) fail(`${window}: something lies over the chips ${covered.join(", ")}`);
      console.log(`  ${window}: chips ${describe(strip)}, apart from ${Object.keys(others).join(", ")}`);
    };
    const TOP = { status: "#ui-root > div > div:first-child section", "time control": '[data-time="pause"]', bell: id("herald-bell"), "menu button": id("menu-button") };

    await page.mouse.move(middle.x, middle.y);
    await sleep(300);
    await chipsApart("1280 x 800", { ...TOP, dock: id("build-dock") });
    const strip = await box(id("herald-chips"));
    if (strip !== null && (strip.x1 - strip.x0 > 260 || strip.y1 - strip.y0 > 200)) fail(`the folded strip is ${describe(strip)}: no smaller than a card`);
    await shoot("hands-notices-folded-1280x800");

    // A press on a chip opens its card again; it is the same card, and it is not announced a second time.
    const topic = await call<string>(`document.querySelector('[data-testid="herald-chip"][data-severity="warning"]')?.dataset.topic ?? document.querySelector('[data-testid="herald-chip"]')?.dataset.topic ?? ""`);
    const chip = `[data-testid="herald-chip"][data-topic="${topic}"]`;
    const card = `[data-testid="herald-card"][data-topic="${topic}"]`;
    const words = await textOf(`${chip} [data-value="words"]`);
    await click(chip);
    await sleep(300);
    if ((await count(card)) !== 1 || (await count(chip)) !== 0) fail("a press on a chip did not open its card");
    const sentence = await textOf(`${card} [data-value="text"]`);
    console.log(`  the chip "${words}" opened the card "${sentence.replace(/\s+/g, " ")}"`);
    if (!sentence.startsWith(words.replace(/…$/u, ""))) fail(`the chip's words "${words}" are not the start of its card's sentence`);
    if ((await said()) !== spoken) fail("a card opened again from its chip was announced again");
    if ((await unread()) > bell) fail("opening a card raised the Bell's count");
    await page.mouse.move(middle.x, middle.y);
    await sleep(300);
    await shoot("hands-notice-reopened-1280x800");
    // With a panel and a tray open as well.
    const house = await at({ x: LOTS.from.x + 0.5, y: LOTS.from.y + 0.5 });
    await page.mouse.move(house.x, house.y);
    await page.mouse.down();
    await page.mouse.up();
    await sleep(500);
    if ((await count(id("inspector"))) === 1) await chipsApart("1280 x 800, a panel open", { ...TOP, dock: id("build-dock"), panel: id("inspector") });
    else fail("a click on a house lot did not open its panel");
    await page.keyboard.press("Escape");
    await click(id("dock-category-water_food"));
    await chipsApart("1280 x 800, a tray open", { ...TOP, dock: id("build-dock"), tray: id("build-tray") });
    // The card's own button folds it; the control at the corner folds and opens all.
    await click(`${card} [data-testid="herald-fold"]`);
    await sleep(300);
    if ((await count(card)) !== 0 || (await count(chip)) !== 1) fail("the card's own button did not fold it");
    await click(id("herald-fold-all"));
    await sleep(300);
    if ((await cards()) < 1) fail('the control at the corner did not open the folded news');
    await click(id("herald-fold-all"));
    await sleep(300);
    if ((await cards()) !== 0) fail('the control at the corner did not fold every card');
    if ((await said()) !== spoken) fail("folding and opening announced a card again");

    // ---- A tool in hand with the tray folded, beside the folded notices. ----
    await click(id("build-card-well"));
    await sleep(300);
    const wellAt = await at({ x: 52, y: 5 });
    await page.mouse.move(wellAt.x, wellAt.y, { steps: 3 });
    await sleep(500);
    if ((await count(id("build-tray"))) !== 0 || (await facts()).tool !== "building") fail("the well's card did not fold the tray and stay in hand");
    await chipsApart("1280 x 800, a tool in hand", { ...TOP, dock: id("build-dock"), "hand bar": id("hand-bar") });
    await shoot("hands-tool-in-hand-1280x800");

    // ---- The same three pictures in the window of the owner's play. ----
    await page.setViewportSize(WIDE);
    await sleep(1500);
    const wideWell = await at({ x: 52, y: 5 });
    await page.mouse.move(wideWell.x, wideWell.y, { steps: 3 });
    await sleep(500);
    await chipsApart("1728 x 1085, a tool in hand", { ...TOP, dock: id("build-dock"), "hand bar": id("hand-bar") });
    await shoot("hands-tool-in-hand-1728x1085");
    await page.keyboard.press("Escape");
    await page.mouse.move(WIDE.width / 2, WIDE.height / 2);
    await sleep(300);
    await shoot("hands-notices-folded-1728x1085");
    if ((await count(chip)) === 1) {
      await click(chip);
      await page.mouse.move(WIDE.width / 2, WIDE.height / 2);
      await sleep(400);
      await shoot("hands-notice-reopened-1728x1085");
      await click(id("herald-fold-all"));
    } else fail("the chip that was opened before is gone from the wide window");

    // ---- A low window: one line of chips, apart from everything else. A tall one has neither card nor chip (oneLine.ts walks it). ----
    for (const [name, size] of [["low", LOW], ["tall", TALL]] as const) {
      await page.setViewportSize(size);
      await sleep(1500);
      const label = `${String(size.width)} x ${String(size.height)}`;
      const mark = await call<string>('document.documentElement.getAttribute("data-rc-window") ?? "full"');
      if (mark !== name) fail(`a window of ${label} is marked "${mark}", not "${name}"`);
      await page.mouse.move(size.width / 2, size.height / 2);
      if (name === "tall") {
        if ((await cards()) + (await chips()) + (await count(id("herald-fold-all"))) !== 0) fail(`${label}: cards or chips are drawn; news has one place there`);
        const plates = (await count(id("news-line"))) + (await count(id("voice-strip")));
        if (plates > 1) fail(`${label}: ${String(plates)} plates of news stand over the map`);
        await shoot(`hands-notices-${name}-${String(size.width)}x${String(size.height)}`);
        continue;
      }
      await chipsApart(label, { ...TOP, dock: id("build-dock") });
      const drawn = await chips();
      const more = await count(id("herald-chips-more"));
      if (drawn > 2) fail(`${label}: ${String(drawn)} chips are drawn; the window has room for two`);
      if (folded > 2 && more !== 1) fail(`${label}: nothing says that ${String(folded - drawn)} more lines are folded`);
      const line = await box(id("herald-chips"));
      if (line !== null && line.y1 - line.y0 > 44) fail(`${label}: the chips take ${(line.y1 - line.y0).toFixed(0)} px of height: more than one line`);
      // One card open over them: the card and the chips together stay clear of the dock.
      const any = await call<string>(`document.querySelector('[data-testid="herald-chip"]')?.dataset.topic ?? ""`);
      await click(`[data-testid="herald-chip"][data-topic="${any}"]`);
      await sleep(400);
      if ((await cards()) !== 1) fail(`${label}: ${String(await cards())} cards are drawn open, not one`);
      const whole = await box(id("herald"));
      const dockNow = await box(id("build-dock"));
      if (whole !== null && dockNow !== null && whole.y1 > dockNow.y0 + 0.5 && whole.x0 < dockNow.x1 && dockNow.x0 < whole.x1) fail(`${label}: an open card with its chips lies over the dock`);
      await page.mouse.move(size.width / 2, size.height / 2);
      await shoot(`hands-notices-${name}-${String(size.width)}x${String(size.height)}`);
      await click(id("herald-fold-all"));
      await sleep(300);
      if ((await cards()) !== 0) fail(`${label}: the control did not fold the open card`);
    }
    await page.setViewportSize({ width: WIDTH, height: HEIGHT });
    await sleep(800);

    // Nothing was lost: every line that folded is in the log, and opening it reads them.
    await click(id("herald-bell"));
    await sleep(400);
    const lines = await count(id("herald-line"));
    if (lines < folded) fail(`the log holds ${String(lines)} lines with ${String(folded)} chips on the screen`);
    if ((await unread()) !== 0) fail("opening the log did not read the warnings");
    await page.keyboard.press("Escape");

    const end = await facts();
    if (end.hashFailures !== 0) fail("the view changed simulation state (hash check)");
    if (end.error !== null) fail(`the game stopped: ${end.error}`);
    if (session.consoleErrors.length > 0) fail(`console errors: ${session.consoleErrors.join(" | ")}`);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
    writeFileSync(resolve(SHOTS_OUT_DIR, "hands-stopped.png"), await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }).catch(() => new Uint8Array()));
  } finally {
    await session.close();
  }
  return problems;
}

function describe(box: Box): string {
  return `${String(Math.round(box.x1 - box.x0))}x${String(Math.round(box.y1 - box.y0))} at ${String(Math.round(box.x0))},${String(Math.round(box.y0))}`;
}
