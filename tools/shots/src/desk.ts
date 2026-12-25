// The controls on a computer (D_desktop_controls), played in the built game with a real mouse,
// wheel and keyboard: `pnpm shot --desk`.
//
//   - the overview: a press and a drag on it move the view, it
//     folds and opens by its button and its key, and covers nothing else in three windows
//   - the layers at hand: the row's buttons, L round the three, Shift and a digit, Escape; each one
//     marks the town and has its legend
//   - moving: keys, Shift, the edge of the window (not over a panel, not under a menu, not when
//     switched off), the pace; an open window stops the camera and scrolls its own page
//   - building: a row of lots, a plot and a road say how much and what it costs before the
//     button is let go; R takes the last building again
//   - what it costs: how often the overview is drawn in a resting and in a running town
//
// Writes `shots-out/desk-*.png`.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage } from "./browser.js";
import { SHOTS_OUT_DIR } from "./paths.js";
import { takeTool } from "./takeTool.js";

const FULL = { width: 1280, height: 800 } as const;
const WIDE = { width: 1728, height: 1085 } as const;
const LOW = { width: 844, height: 390 } as const;
const TALL = { width: 402, height: 874 } as const;

const ROAD_ROW = 8;
const ROAD_END = { x: 45, y: ROAD_ROW };
const LOTS = { from: { x: 52, y: 9 }, to: { x: 57, y: 10 } };
/** The three at hand in a young town; the list of all of them is walked by `--layers`. */
const LAYERS = ["water", "food", "fire"] as const;

interface Point { readonly x: number; readonly y: number }
interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
interface Facts {
  readonly tick: number;
  readonly funds: number;
  readonly buildings: number;
  readonly population: number;
  readonly paused: boolean;
  readonly tool: string;
  readonly edgeScroll: boolean;
  readonly panPace: string;
  readonly edge: { readonly right: number; readonly up: number };
  readonly pose: { readonly centreX: number; readonly centreY: number; readonly zoomStep: number; readonly heading: number };
  readonly overview: { readonly open: boolean; readonly layer: string | null; readonly draws: number; readonly drawMs: number; readonly layerRuns: number; readonly layerMs: number };
  readonly layerDrawn: { readonly tiles: number; readonly plates: number };
  readonly entry: Point | null;
  readonly error: string | null;
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;

export async function runDeskShots(args: ReadonlyMap<string, string>): Promise<string[]> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const problems: string[] = [];
  const fail = (problem: string): void => {
    problems.push(`desk: ${problem}`);
    console.log(`  ! ${problem}`);
  };
  const session = await openPage(
    {
      url: args.get("url") ?? null, rebuild: !args.has("no-build"), ...FULL, query: "debug=1&new=1&sw=0&dpr=1",
      gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 120_000,
    },
    "__game",
    "The game",
  );
  const { page } = session;
  const call = async <T>(code: string): Promise<T> => (await page.evaluate(`JSON.parse(JSON.stringify((${code}) ?? null))`)) as T;
  const facts = (): Promise<Facts> => call<Facts>("(() => { const g = window.__game; const out = {}; for (const key of Object.keys(g)) if (typeof g[key] !== 'function') out[key] = g[key]; return out; })()");
  const at = (tile: Point): Promise<Point> => call<Point>(`window.__game.tileToClient(${String(tile.x)}, ${String(tile.y)})`);
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const click = (selector: string): Promise<void> => page.locator(selector).click({ timeout: 30_000 });
  const textOf = async (selector: string): Promise<string> => ((await count(selector)) === 0 ? "" : (await page.locator(selector).innerText({ timeout: 5000 })).trim().replace(/\s+/g, " "));
  const box = (selector: string): Promise<Box | null> =>
    call<Box | null>(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return r.width === 0 || r.height === 0 ? null : { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; })()`);
  const shoot = async (name: string): Promise<void> => {
    const file = resolve(SHOTS_OUT_DIR, `desk-${name}.png`);
    writeFileSync(file, await page.screenshot());
    console.log(file);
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
  let size: { readonly width: number; readonly height: number } = FULL;
  const resize = async (next: typeof size): Promise<void> => {
    size = next;
    await page.setViewportSize(next);
    await sleep(1200);
  };
  const press = async (x: number, y: number): Promise<void> => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.up();
  };
  const moved = (a: Facts, b: Facts): number => Math.hypot(a.pose.centreX - b.pose.centreX, a.pose.centreY - b.pose.centreY);
  const pause = async (wanted: boolean): Promise<void> => {
    if ((await facts()).paused !== wanted) await page.keyboard.press("Space");
    for (let i = 0; i < 40 && (await facts()).paused !== wanted; i++) await sleep(100);
  };
  const choose = async (category: string, card: string): Promise<void> => {
    await takeTool({ count, press: click }, category, card);
  };
  /** Puts the view on a tile by a press on the overview itself: found by its frame, a step at a time. */
  const goTo = async (tile: Point): Promise<void> => {
    for (let i = 0; i < 8; i++) {
      const frame = await box(id("overview-frame"));
      const map = await box(id("overview-map"));
      if (frame === null || map === null) return fail("the overview has no frame to go by");
      const screen = await at(tile);
      const dx = ((screen.x - size.width / 2) / size.width) * (frame.x1 - frame.x0);
      const dy = ((screen.y - size.height / 2) / size.height) * (frame.y1 - frame.y0);
      if (Math.hypot(screen.x - size.width / 2, screen.y - size.height / 2) < 30) return;
      const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
      await press(clamp((frame.x0 + frame.x1) / 2 + dx, map.x0 + 1, map.x1 - 2), clamp((frame.y0 + frame.y1) / 2 + dy, map.y0 + 1, map.y1 - 2));
      await settle();
    }
  };
  const over = (a: Box, b: Box): boolean => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1;
  /** The overview, open or folded, may lie over nothing the player needs, and inside the window. */
  const clear = async (name: string, more: readonly string[] = []): Promise<void> => {
    const others = ["build-dock", "build-tray", "herald-cards", "herald-chips", "news-line", "herald-log", "guide", "inspector", "hand-bar", "draft-bar", "menu-button", "update-card", ...more];
    // Read in one go: a card that folds between two questions would seem to lie where it did not.
    const boxes = await call<Record<string, Box | null>>(`Object.fromEntries(${JSON.stringify(["overview", "overview-open", ...others])}.map((name) => { const r = document.querySelector('[data-testid="' + name + '"]')?.getBoundingClientRect(); return [name, r === undefined || r.width === 0 || r.height === 0 ? null : { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }]; }))`);
    const own = boxes["overview"] ?? boxes["overview-open"] ?? null;
    if (own === null) return fail(`${name}: no overview and no button for it`);
    if (own.x0 < 0 || own.y0 < 0 || own.x1 > size.width || own.y1 > size.height) fail(`${name}: the overview reaches out of the window`);
    for (const other of others) {
      const there = boxes[other] ?? null;
      if (there !== null && over(own, there)) fail(`${name}: the overview and "${other}" lie over each other`);
    }
  };
  /** Holds something for a while and says how far the view went. */
  const travel = async (begin: () => Promise<void>, end: () => Promise<void>, ms = 900): Promise<number> => {
    const before = await facts();
    await begin();
    await sleep(ms);
    await end();
    await sleep(150);
    return moved(before, await facts());
  };

  try {
    const start = await facts();
    await page.keyboard.press("Space");
    await sleep(300);
    await pause(true);
    if (!start.overview.open) fail("the overview is folded in a new player's full window");
    if (!start.edgeScroll || start.panPace !== "usual") fail(`a new player's settings are edge ${String(start.edgeScroll)}, pace "${start.panPace}"`);
    await clear("full window");
    await shoot("full-start");

    // ---- The overview moves the view. ----
    const entry = start.entry ?? { x: 72, y: 0 };
    const map = await box(id("overview-map"));
    if (map === null) throw new Error("no overview map");
    const share = (x: number, y: number): Point => ({ x: map.x0 + (map.x1 - map.x0) * x, y: map.y0 + (map.y1 - map.y0) * y });
    const middle = share(0.5, 0.5);
    await press(middle.x, middle.y);
    await settle();
    const centred = await facts();
    if (Math.hypot(centred.pose.centreX - 47.5, centred.pose.centreY - 47.5) > 1.5) fail(`a press in the middle of the overview went to ${centred.pose.centreX.toFixed(1)}, ${centred.pose.centreY.toFixed(1)}`);
    const frame = await box(id("overview-frame"));
    if (frame === null || Math.hypot((frame.x0 + frame.x1) / 2 - middle.x, (frame.y0 + frame.y1) / 2 - middle.y) > 3) fail("the frame does not stand where the overview was pressed");
    const to = share(0.7, 0.4);
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    const dragged = await facts();
    await page.mouse.up();
    if (moved(centred, dragged) < 5) fail(`a drag on the overview moved the view by ${moved(centred, dragged).toFixed(1)} tiles`);
    const beforeWheel = await facts();
    await page.mouse.wheel(0, 240);
    await sleep(400);
    console.log(`  overview: a press goes to the middle, a drag ${moved(centred, dragged).toFixed(1)} tiles; a wheel over it: zoom step ${String(beforeWheel.pose.zoomStep)} -> ${String((await facts()).pose.zoomStep)}`);
    await page.mouse.wheel(0, -240);
    await sleep(400);

    // ---- Building by drag, with the count and the price; R again. ----
    await page.mouse.move(700, 330);
    await page.mouse.wheel(0, 120);
    await settle();
    await goTo({ x: 60, y: 7 });
    const corner = { x: entry.x, y: ROAD_ROW };
    await choose("roads", "road_dirt");
    // The road goes from the entry beyond the window's edge: it is drawn in two drags.
    const drawTo = async (from: Point, end: Point, name: string | null): Promise<string> => {
      const a = await at(from);
      const b = await at(end);
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 10 });
      await sleep(400);
      const hint = await textOf(id("pointer-hint"));
      if (name !== null) await shoot(name);
      await page.mouse.up();
      await sleep(300);
      return hint;
    };
    const roadHint = await drawTo(entry, corner, null);
    await drawTo(corner, ROAD_END, null);
    if (!/\d+ клет/.test(roadHint)) fail(`the road's hint names no length: "${roadHint}"`);
    await choose("homes", "house_lot");
    const before = await facts();
    const lotsHint = await drawTo(LOTS.from, LOTS.to, "full-lots");
    const after = await facts();
    if (!/\d+ участ/.test(lotsHint)) fail(`the lots' hint names no count: "${lotsHint}"`);
    const said = Number(/(\d+) участ/.exec(lotsHint)?.[1] ?? Number.NaN);
    if (after.buildings - before.buildings !== said) fail(`the hint said ${String(said)} lots and ${String(after.buildings - before.buildings)} were built`);
    if (!lotsHint.replace(/\s/g, "").includes(String(before.funds - after.funds))) fail(`the hint "${lotsHint}" does not name the ${String(before.funds - after.funds)} rings paid`);
    // Put away, then taken again by R; with the tool in hand R is the tool's own key.
    await page.keyboard.press("Escape");
    await sleep(200);
    if ((await facts()).tool !== "inspect") fail("Escape did not put the lots away");
    await page.keyboard.press("r");
    await sleep(200);
    if (!(await facts()).tool.startsWith("lots")) fail(`R took "${(await facts()).tool}", not the lots again`);
    // The keys of the cards: a category's digit, then the letter on the card.
    await page.keyboard.press("Escape");
    console.log(`  building: road "${roadHint}"; lots "${lotsHint}"; R takes them again`);

    // ---- A few more things for the layers to speak of. ----
    const place = async (category: string, card: string, tiles: readonly Point[]): Promise<void> => {
      const had = (await facts()).buildings;
      await choose(category, card);
      for (const tile of tiles) {
        const spot = await at(tile);
        await press(spot.x, spot.y);
        await sleep(300);
        if ((await facts()).buildings > had) return;
      }
      fail(`no place found for "${card}"`);
    };
    await place("water_food", "well", [{ x: 50, y: 6 }, { x: 49, y: 6 }, { x: 48, y: 6 }, { x: 47, y: 10 }, { x: 46, y: 10 }, { x: 49, y: 10 }, { x: 46, y: 6 }]);
    await place("care", "watch_post", [{ x: 60, y: 9 }, { x: 60, y: 6 }, { x: 62, y: 6 }, { x: 64, y: 9 }, { x: 58, y: 9 }]);
    await place("stores_trade", "food_stall", [{ x: 58, y: 6 }, { x: 62, y: 9 }, { x: 56, y: 6 }, { x: 66, y: 9 }, { x: 66, y: 6 }]);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await sleep(300);
    if ((await count(id("game-menu"))) !== 0) await page.keyboard.press("Escape");

    // Daily news is in the log only (D_hints_and_topics): here it is asked for as cards, as a player asks for it.
    for (const press of ["menu-button", "menu-settings", "settings-open-messages", "settings-subject-daily"]) await click(id(press));
    if ((await call<string>(`document.querySelector('${id("settings-subject-daily")}').dataset.on`)) !== "yes") fail("daily news was not turned to cards");
    for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
    await sleep(300);

    // ---- The layers. ----
    await pause(false);
    await page.keyboard.press("c");
    for (let i = 0; i < 240 && (await facts()).population === 0; i++) await sleep(250);
    await sleep(4000);
    await pause(true);
    await goTo({ x: 54, y: 9 });
    await page.mouse.move(700, 330);
    for (const [slot, layer] of LAYERS.entries()) {
      await page.keyboard.press("l");
      await sleep(400);
      const now = await facts();
      if (now.overview.layer !== layer) fail(`L number ${String(slot + 1)} shows "${String(now.overview.layer)}", not "${layer}"`);
      if (now.layerDrawn.tiles + now.layerDrawn.plates === 0) fail(`the layer "${layer}" marks nothing in the town`);
      if ((await count(id("layer-legend"))) !== 1) fail(`the layer "${layer}" has no legend`);
      await clear(`layer ${layer}`);
      console.log(`  layer ${layer}: ${String(now.layerDrawn.tiles)} tiles, ${String(now.layerDrawn.plates)} plates, worked out in ${now.overview.layerMs.toFixed(1)} ms`);
      await shoot(`full-layer-${layer}`);
    }
    await page.keyboard.press("l");
    await sleep(200);
    if ((await facts()).overview.layer !== null) fail("L after the last layer did not end the round");
    await page.keyboard.press("Shift+Digit3");
    await sleep(200);
    if ((await facts()).overview.layer !== "fire") fail("Shift+3 did not show the third layer");
    const open = await call<string>("[...document.querySelectorAll('#ui-root [data-testid]')].map((e) => e.dataset.testid).join(' ') + ' | ' + (document.activeElement?.dataset.testid ?? document.activeElement?.tagName)");
    console.log(`  before Escape: ${open}`);
    await page.keyboard.press("Escape");
    await sleep(200);
    if ((await facts()).overview.layer !== null || (await count(id("game-menu"))) !== 0) fail(`Escape did not take the layer off, or opened the menu with it: ${String((await facts()).overview.layer)}, ${await call<string>("[...document.querySelectorAll('#ui-root [data-testid]')].map((e) => e.dataset.testid).join(' ')")}`);
    // The tallest the overview gets: a Herald chip still opens its card, whole and beside nothing else.
    await click(id("layer-water"));
    // Few messages are on the screen at all (D_hints_and_topics): with none folded, an open one is.
    if ((await count(id("herald-chip"))) === 0 && (await count(id("herald-fold"))) > 0) {
      // It may fold by itself in the very moment: pressed in the page, once, if it is still there.
      await call<null>(`document.querySelector('${id("herald-fold")}')?.click()`);
      await sleep(400);
    }
    if ((await count(id("herald-chip"))) > 0) {
      const topic = await call<string>("document.querySelector('[data-testid=\"herald-chip\"]').dataset.topic");
      await click(`${id("herald-chip")}[data-topic="${topic}"]`);
      await sleep(500);
      if ((await count(`${id("herald-card")}[data-topic="${topic}"]`)) !== 1) fail(`a press on the chip "${topic}" opened no card while a layer is shown`);
      const card = await box(id("herald-card"));
      const top = await box("#ui-root > div > div:first-child section");
      if (card !== null && top !== null && card.y0 < top.y1) fail("the Herald's card reaches under the status");
      await clear("a card and a legend");
      await shoot("full-card-and-legend");
    } else fail("no chip of the Herald to press");
    await click(id("layer-water"));
    if ((await facts()).overview.layer !== null) fail("a second press on a layer's button did not take it off");
    if ((await facts()).layerDrawn.tiles !== 0) fail("the layer's wash stayed on the ground");
    await page.keyboard.press("Shift+KeyM");
    await sleep(200);
    if ((await count(id("overview"))) !== 0 || (await count(id("overview-open"))) !== 1) fail("Shift+M did not fold the overview");
    await clear("folded");
    await click(id("overview-open"));
    await sleep(200);
    if ((await count(id("overview"))) !== 1) fail("the button did not open the overview");

    // ---- What the overview costs. ----
    await page.mouse.move(700, 330);
    const restA = await facts();
    await page.keyboard.down("d");
    await sleep(1500);
    await page.keyboard.up("d");
    const restB = await facts();
    if (restB.overview.draws !== restA.overview.draws) fail(`moving the view drew the overview ${String(restB.overview.draws - restA.overview.draws)} times`);
    await pause(false);
    const runA = await facts();
    await sleep(5000);
    const runB = await facts();
    await pause(true);
    console.log(`  cost: 0 drawings in 1.5 s of moving; ${String(runB.overview.draws - runA.overview.draws)} in 5 s of a running town, ${runB.overview.drawMs.toFixed(2)} ms the last (software drawing)`);

    await page.keyboard.press("Shift+Digit1");
    await pause(false);
    const layA = await facts();
    await sleep(5000);
    const layB = await facts();
    await pause(true);
    await page.keyboard.press("Shift+Digit1");
    console.log(`  cost with a layer: worked out ${String(layB.overview.layerRuns - layA.overview.layerRuns)} times in 5 s, ${layB.overview.layerMs.toFixed(1)} ms the last`);

    // ---- Keys, Shift, the edge. ----
    await goTo({ x: 47, y: 47 });
    await page.mouse.move(700, 330);
    const plain = await travel(() => page.keyboard.down("ArrowUp"), () => page.keyboard.up("ArrowUp"));
    const fast = await travel(async () => {
      await page.keyboard.down("Shift");
      await page.keyboard.down("ArrowDown");
    }, async () => {
      await page.keyboard.up("ArrowDown");
      await page.keyboard.up("Shift");
    });
    if (plain < 1) fail(`a held arrow moved the view by ${plain.toFixed(1)} tiles`);
    if (fast < plain * 1.6) fail(`with Shift the view went ${fast.toFixed(1)} tiles, without it ${plain.toFixed(1)}`);
    await goTo({ x: 47, y: 47 });
    const inside = async (): Promise<void> => page.mouse.move(700, 330);
    const edge = await travel(() => page.mouse.move(FULL.width - 2, 330), inside);
    if (edge < 1) fail(`the edge of the window moved the view by ${edge.toFixed(1)} tiles`);
    if ((await facts()).edge.right !== 0) fail("the view went on after the pointer had left the edge");
    const dock = await box(id("build-dock"));
    const plate = await box(id("overview"));
    if (plate !== null) {
      const onPanel = await travel(() => page.mouse.move(plate.x0 + 2, (plate.y0 + plate.y1) / 2), inside);
      if (onPanel > 0.05) fail("the edge moved the view while the pointer was over a panel");
    }
    if (dock === null) fail("no dock");
    // Under an open menu: no edge, no wheel, no keys.
    await click(id("menu-button"));
    const underMenu = await travel(async () => {
      await page.mouse.move(FULL.width - 2, 330);
      await page.keyboard.down("ArrowUp");
      await page.mouse.wheel(0, 120);
    }, () => page.keyboard.up("ArrowUp"));
    if (underMenu > 0.05) fail(`the view moved by ${underMenu.toFixed(1)} tiles under the open menu`);
    // The settings: the page of controls with its keys, and the edge on the page of the interface.
    await click(id("menu-settings"));
    await click(id("settings-open-controls"));
    await sleep(200);
    await shoot("full-controls");
    const keyWords = await textOf(id("menu-keys"));
    for (const cap of ["W", "⇧", "L", "R", "Esc", "H"]) if (!keyWords.includes(cap)) fail(`the list of keys does not name "${cap}"`);
    await click(id("settings-pace-quick"));
    if ((await facts()).panPace !== "quick") fail(`the pace after a press on "quick" is "${(await facts()).panPace}"`);
    await click(id("settings-back"));
    await click(id("settings-open-interface"));
    await click(id("settings-edge"));
    if ((await facts()).edgeScroll) fail("the switch did not switch the edge off");
    while ((await count('[data-testid^="settings-"][role="dialog"]')) + (await count(id("game-menu"))) > 0) {
      await page.keyboard.press("Escape");
      await sleep(300);
    }
    const off = await travel(() => page.mouse.move(FULL.width - 2, 330), inside);
    if (off > 0.05) fail("the edge moves the view though it is switched off");
    const quick = await travel(() => page.keyboard.down("ArrowUp"), () => page.keyboard.up("ArrowUp"));
    console.log(`  moving, tiles in 0.9 s: key ${plain.toFixed(1)}, with Shift ${fast.toFixed(1)}, edge ${edge.toFixed(1)}, quick pace ${quick.toFixed(1)}; none over a panel, under the menu or switched off`);
    if (quick <= plain) fail("the quick pace is not quicker than the usual one");

    // ---- The Almanac scrolls its own page and stops the camera. ----
    await page.keyboard.press("h");
    await sleep(500);
    const still = await facts();
    await page.mouse.move(FULL.width / 2, FULL.height / 2);
    await page.mouse.wheel(0, 400);
    await sleep(500);
    if (moved(still, await facts()) > 0.05 || (await facts()).pose.zoomStep !== still.pose.zoomStep) fail("the wheel over the Almanac moved the map");
    await page.keyboard.press("Escape");
    await sleep(300);

    // ---- The other windows. ----
    await goTo({ x: 56, y: 9 });
    await page.keyboard.press("Shift+Digit1");
    await resize(WIDE);
    await clear("wide window");
    await shoot("wide");
    for (const [name, next] of [["low", LOW], ["tall", TALL]] as const) {
      await resize(next);
      if ((await count(id("overview"))) === 1) await clear(`${name} open after resizing`);
      if ((await count(id("overview"))) === 1) await click(id("overview-fold"));
      await sleep(300);
      await clear(`${name} folded`);
      await shoot(`${name}-folded`);
      await click(id("overview-open"));
      await sleep(400);
      await clear(`${name} open`);
      await shoot(`${name}-open`);
      // The tray over the dock and the overview at once: neither lies over the other.
      await click(id("dock-category-water_food"));
      await sleep(400);
      await clear(`${name} open with the tray`);
      await shoot(`${name}-tray`);
      await click(id("dock-category-water_food"));
      await sleep(200);
      await click(id("overview-fold"));
      await sleep(200);
      await click(id("menu-button"));
      await click(id("menu-settings"));
      await click(id("settings-open-controls"));
      await sleep(300);
      await shoot(`${name}-controls`);
      while ((await count('[data-testid^="settings-"][role="dialog"]')) + (await count(id("game-menu"))) > 0) {
        await page.keyboard.press("Escape");
        await sleep(300);
      }
    }
    const last = await facts();
    if (last.error !== null) fail(`the game stopped: ${last.error}`);
  } finally {
    await session.close();
  }
  return problems;
}
