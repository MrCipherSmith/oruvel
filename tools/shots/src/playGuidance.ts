// The guidance part of `pnpm shot --play`: what the game tells a first player without being
// asked. It plays on pages of its own (a new city each, real mouse and keyboard events only),
// once in Russian and once in English, so that the town of play.ts is not disturbed.
//
// A run reads the Council's letter, looks at the mark of the valley's entry from every zoom
// step, lays a short road and one house lot far from any water, lets a family come, asks the
// house what it needs, and waits until the family leaves. Pictures of 1280x800 go to
// `shots-out/` (the English run adds "-en" to each name):
//
//   play-letter.png        the Council's letter over the first view
//   play-entry-marker.png  the waymark of the valley's entry with its name at the pointer
//   play-entry-far.png     the same mark from the farthest zoom step, the view turned
//   play-guide.png         the "what next" line after a road and a house lot
//   play-house-needs.png   the inspector of a house with neither water nor food
//   play-herald-left.png   the Herald's card "a family has left", with the reason
//   play-herald-log.png    the Herald's log
//
// It returns the problems it met: a panel that is missing, a text that is not in the
// catalogue, a "show me" that leads nowhere, a family that does not leave.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { SHOTS_OUT_DIR } from "./paths.js";
import { decodePng, lumaVariance } from "./png.js";

const WIDTH = 1280;
const HEIGHT = 800;
const MIN_LUMA_VARIANCE = 50;
/** Longest wait for the family to come and to leave, in real time. */
const WAIT_MS = 8 * 60_000;
/** Steps of the wheel from the nearest view to the farthest. */
const ZOOM_STEPS = 5;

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
  readonly missingModels: string[];
  readonly entry: Point | null;
  readonly error: string | null;
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

async function runIn(language: "ru" | "en", args: ReadonlyMap<string, string>): Promise<string[]> {
  const suffix = language === "ru" ? "" : `-${language}`;
  const problems: string[] = [];
  const fail = (problem: string): void => void problems.push(`guidance (${language}): ${problem}`);
  const session = await openPage(
    {
      url: args.get("url") ?? null,
      // play.ts has built the app already.
      rebuild: false,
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
  /** Drags the map with the right button until a tile is at a point of the window. */
  const bringTo = async (tile: Point, target: Point): Promise<void> => {
    for (let i = 0; i < 12; i++) {
      const now = await at(tile);
      const limit = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
      const dx = limit(target.x - now.x, 400);
      const dy = limit(target.y - now.y, 200);
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      const from = { x: WIDTH / 2 - dx / 2, y: HEIGHT / 2 - dy / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down({ button: "right" });
      await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
      await page.mouse.up({ button: "right" });
      await settle();
    }
  };
  const wheel = async (steps: number): Promise<void> => {
    for (let i = 0; i < Math.abs(steps); i++) {
      await page.mouse.move(WIDTH / 2, HEIGHT / 2);
      await page.mouse.wheel(0, steps > 0 ? 120 : -120);
      await sleep(300);
    }
    await settle();
  };
  const drag = async (from: Point, to: Point): Promise<void> => {
    const a = await at(from);
    const b = await at(to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 10 });
    await page.mouse.up();
  };
  const choose = async (category: string, card: string): Promise<void> => {
    // A tray folds when a card is taken, and a press on the lit category then puts the tool away and opens nothing: the next press opens the tray.
    for (let press = 0; press < 2 && (await count(`[data-testid="build-card-${card}"]`)) === 0; press++) await page.locator(`[data-testid="dock-category-${category}"]`).click({ timeout: 30_000 });
    await page.locator(`[data-testid="build-card-${card}"]`).click({ timeout: 30_000 });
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

  try {
    const start = await facts();
    if (start.missingModels.length > 0) fail(`kit models missing: ${start.missingModels.join(", ")} (run "pnpm assets")`);
    const entry = start.entry ?? { x: 72, y: 0 };

    // ---- The Council's letter: open over the first view, names the two goals, blocks nothing. ----
    await sleep(1000);
    if ((await count('[data-testid="mission-letter"]')) !== 1) fail("no letter of the Council at the start of a new city");
    const goals = await count('[data-testid="mission-letter"] [data-goal]');
    if (goals !== 2) fail(`the letter names ${String(goals)} goals, not 2`);
    await shoot("play-letter");
    await page.locator('[data-testid="letter-begin"]').click({ timeout: 30_000 });
    await sleep(300);
    if ((await count('[data-testid="mission-letter"]')) !== 0) fail("the letter did not close at its button");
    // The old notice that asked for a road from a marked tile is gone.
    if ((await textOf("#notice")) !== "") fail(`a notice is shown at the start: "${await textOf("#notice")}"`);

    // ---- The valley's entry: a waymark that is named under the pointer, seen from every zoom step. ----
    await pause(true);
    await bringTo(entry, { x: WIDTH / 2, y: HEIGHT / 2 - 40 });
    const mark = await at(entry);
    await page.mouse.move(mark.x, mark.y - 6);
    await sleep(400);
    if ((await count('[data-testid="place-label"]')) !== 1) fail("the valley's entry is not named under the pointer");
    await shoot("play-entry-marker");
    await page.mouse.move(mark.x + 260, mark.y + 200);
    await sleep(300);
    if ((await count('[data-testid="place-label"]')) !== 0) fail("the entry's name stays when the pointer has left it");
    // From the nearest step to the farthest, a picture at each, the view turned on the way.
    await wheel(-ZOOM_STEPS);
    for (let step = 0; step <= ZOOM_STEPS; step++) {
      await bringTo(entry, { x: WIDTH / 2, y: HEIGHT / 2 - 40 });
      if (language === "ru") await shoot(`play-entry-zoom${String(step)}`);
      if (step < ZOOM_STEPS) {
        await wheel(1);
        await page.keyboard.press("KeyE");
        await sleep(900);
        await settle();
      }
    }
    await shoot("play-entry-far");
    // Back to the first heading and a middle step for the building.
    for (let turn = 0; turn < ZOOM_STEPS; turn++) {
      await page.keyboard.press("KeyQ");
      await sleep(700);
    }
    await wheel(-2);

    // ---- The guide: a road, one house lot far from any water: the step of the road stays open and says why. ----
    if ((await page.evaluate("document.querySelector('[data-testid=\"guide\"]')?.dataset.step ?? null")) !== "road") fail("the guide does not begin with the road");
    await bringTo({ x: entry.x, y: 5 }, { x: WIDTH / 2, y: HEIGHT / 2 });
    await choose("roads", "road_dirt");
    await drag({ x: entry.x, y: 2 }, { x: entry.x, y: 9 });
    await sleep(500);
    await choose("homes", "house_lot");
    await drag({ x: entry.x + 1, y: 4 }, { x: entry.x + 2, y: 5 });
    await waitFor("a house lot", async () => ((await facts()).buildingsByKind["house_lot"] ?? 0) === 1, 10_000);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    const refused = (await facts()).lastRefusal;
    if (refused !== null) fail(`a placement was refused: ${refused}`);
    await page.mouse.move(WIDTH / 2 + 300, HEIGHT / 2 + 120);
    await sleep(600);
    const step = await page.evaluate("document.querySelector('[data-testid=\"guide\"]')?.dataset.step ?? null");
    if (step !== "road") fail(`with a road in the desert the guide is at "${String(step)}", not still at the road`);
    if ((await count('[data-step][data-done="yes"]')) !== 1) fail("the guide has not checked off the lot alone");
    const far = await textOf('[data-testid="guide"]');
    if (!far.includes(language === "ru" ? "далеко от поймы" : "far from the plain")) fail(`the guide does not say that the road is far from the plain: "${far}"`);
    await shoot("play-guide");
    // It can be put away and called back.
    await page.locator('[data-testid="guide-dismiss"]').click({ timeout: 30_000 });
    await sleep(300);
    if ((await count('[data-testid="guide-restore"]')) !== 1) fail("the guide cannot be called back");
    else await page.locator('[data-testid="guide-restore"]').click({ timeout: 30_000 });

    // ---- A family comes; its house has neither water nor food, and says so. ----
    await page.locator('[data-time="4"]').click({ timeout: 30_000 });
    await pause(false);
    if (!(await waitFor("the first family", async () => (await facts()).population > 0))) throw new Error("no family came");
    await waitFor("the warning about the house", async () => (await count(':is([data-testid="herald-card"], [data-testid="herald-chip"])[data-topic="houseDry"]')) > 0, 60_000);
    await pause(true);
    const house = await at({ x: entry.x + 1.5, y: 4.5 });
    await page.mouse.move(house.x, house.y);
    await page.mouse.down();
    await page.mouse.up();
    await sleep(800);
    const slot = await page.evaluate("document.querySelector('[data-testid=\"inspector\"]')?.dataset.slot ?? null");
    if (slot !== "house") fail(`a click on the house opened "${String(slot)}"`);
    const state = await page.evaluate("document.querySelector('[data-testid=\"house-needs\"]')?.dataset.state ?? null");
    if (state !== "warning") fail(`the house's needs read "${String(state)}", not a warning`);
    if ((await count('[data-testid="house-needs"] [data-need][data-met="no"] [data-value="fix"]')) !== 2) fail("the inspector does not say what would mend water and food");
    await page.mouse.move(WIDTH / 2 + 200, HEIGHT - 260);
    await shoot("play-house-needs");
    await page.keyboard.press("Escape");

    // ---- The family leaves; the Herald says why and leads to the house. ----
    await pause(false);
    const left = '[data-testid="herald-card"][data-topic="left.noWaterNoFood"]';
    const leftChip = '[data-testid="herald-chip"][data-topic="left.noWaterNoFood"]';
    /** Opens the card from its chip when it has folded by itself meanwhile. */
    const unfoldLeft = async (): Promise<void> => {
      if ((await count(left)) === 0 && (await count(leftChip)) === 1) await page.locator(leftChip).click({ timeout: 30_000 });
      await sleep(300);
    };
    if (!(await waitFor("the family to leave", async () => (await count(left)) + (await count(leftChip)) > 0))) throw new Error("the family did not leave");
    await pause(true);
    await unfoldLeft();
    const told = await textOf(`${left} [data-value="text"]`);
    const why = await textOf(`${left} [data-value="advice"]`);
    console.log(`  the Herald: "${told}" / "${why}"`);
    if (told === "" || why === "") fail("the card of the family that left does not say what happened and why");
    await page.mouse.move(WIDTH / 2 + 300, HEIGHT / 2 - 120);
    await sleep(300);
    await shoot("play-herald-left");

    // ---- No card hangs open (D_hands_free_and_folding_notices): it folds, by hand and by itself, and opens again. ----
    const said = async (): Promise<string> => textOf('[data-testid="herald-announcer"]');
    const spoken = await said();
    const unreadOpen = Number(await page.evaluate("document.querySelector('[data-testid=\"herald-bell\"]')?.dataset.unread ?? '0'"));
    await page.locator(`${left} [data-testid="herald-fold"]`).click({ timeout: 30_000 });
    await sleep(300);
    if ((await count(left)) !== 0 || (await count(leftChip)) !== 1) fail("the card's own button did not fold it into a chip");
    const words = await textOf(`${leftChip} [data-value="words"]`);
    console.log(`  folded: the chip reads "${words}"`);
    if (words === "" || !told.startsWith(words.replace(/…$/u, ""))) fail(`the chip's words "${words}" are not the start of the card's sentence`);
    // The chip lies at the edge and covers neither the dock nor the status nor an open panel.
    const boxes = (await page.evaluate(`(() => { const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width === 0 ? null : { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; }; return { chips: box('[data-testid="herald-chips"]'), dock: box('[data-testid="build-dock"]'), status: box('#ui-root > div > div:first-child section'), guide: box('[data-testid="guide"]') }; })()`)) as Record<string, { x0: number; y0: number; x1: number; y1: number } | null>;
    const strip = boxes["chips"];
    if (strip === null || strip === undefined) fail("the strip of chips is not drawn");
    else {
      if (strip.x0 > 40) fail(`the chips do not stand at the left edge (they begin at ${strip.x0.toFixed(0)} px)`);
      if (strip.x1 - strip.x0 > 260 || strip.y1 - strip.y0 > 200) fail(`the folded strip is ${(strip.x1 - strip.x0).toFixed(0)} x ${(strip.y1 - strip.y0).toFixed(0)} px: no smaller than a card`);
      for (const other of ["dock", "status", "guide"]) {
        const box = boxes[other];
        if (other !== "guide" && (box === null || box === undefined)) fail(`no ${other} on the page to compare the chips with`);
        if (box !== null && box !== undefined && strip.x0 < box.x1 && box.x0 < strip.x1 && strip.y0 < box.y1 && box.y0 < strip.y1) fail(`the folded chips lie over the ${other}`);
      }
    }
    await page.mouse.move(WIDTH / 2 + 300, HEIGHT / 2 - 120);
    await sleep(300);
    await shoot("play-herald-folded");
    // A press on the chip opens the same card again, and it is not announced a second time.
    await page.locator(leftChip).click({ timeout: 30_000 });
    await sleep(300);
    if ((await count(left)) !== 1 || (await count(leftChip)) !== 0) fail("a press on the chip did not open its card again");
    if ((await textOf(`${left} [data-value="text"]`)) !== told) fail("the card opened from its chip says something else than before");
    if ((await said()) !== spoken) fail("a card opened again was announced again");
    // One control folds every open card, and opens the folded ones.
    await page.locator('[data-testid="herald-fold-all"]').click({ timeout: 30_000 });
    await sleep(300);
    if ((await count('[data-testid="herald-card"]')) !== 0) fail('"fold all" left a card open');
    await page.locator('[data-testid="herald-fold-all"]').click({ timeout: 30_000 });
    await sleep(300);
    if ((await count(left)) !== 1) fail('"open" of the folded news did not open the card');
    // (That a card folds by itself when left alone is measured in handsFree.ts: a card opened
    // by hand stays for a minute and a half, which this walk does not wait for twice.)
    await page.locator(`${left} [data-testid="herald-fold"]`).click({ timeout: 30_000 });
    await sleep(300);
    if (Number(await page.evaluate("document.querySelector('[data-testid=\"herald-bell\"]')?.dataset.unread ?? '0'")) !== unreadOpen) fail("folding a card changed the Bell's count");
    await unfoldLeft();
    // "Show me": the view goes to the house and its drawer opens.
    await bringTo({ x: entry.x + 1.5, y: 4.5 }, { x: WIDTH - 260, y: 300 });
    const before = await at({ x: entry.x + 1.5, y: 4.5 });
    await unfoldLeft();
    await page.locator(`${left} [data-testid="herald-show"]`).click({ timeout: 30_000 });
    await sleep(800);
    const after = await at({ x: entry.x + 1.5, y: 4.5 });
    if (Math.hypot(after.x - WIDTH / 2, after.y - HEIGHT / 2) > 120 || Math.hypot(after.x - before.x, after.y - before.y) < 50) fail(`"show me" did not bring the house to the middle of the view (it is at ${after.x.toFixed(0)}, ${after.y.toFixed(0)})`);
    if ((await page.evaluate("document.querySelector('[data-testid=\"inspector\"]')?.dataset.slot ?? null")) !== "house") fail('"show me" did not open the house');
    if (!((await page.evaluate("window.__game.markShown")) as boolean)) fail('"show me" did not ring the house');
    await shoot("play-herald-show");
    await page.keyboard.press("Escape");
    // The Bell counts the warnings that have not been before the player, as lines and not as repeats, and opens the log.
    const unread = Number(await page.evaluate("document.querySelector('[data-testid=\"herald-bell\"]')?.dataset.unread ?? '0'"));
    await page.locator('[data-testid="herald-bell"]').click({ timeout: 30_000 });
    await sleep(400);
    const lines = await count('[data-testid="herald-line"]');
    if (lines < 3) fail(`the log holds ${String(lines)} lines`);
    const warningLines = await count('[data-testid="herald-line"][data-severity="warning"]');
    console.log(`  the Bell said ${String(unread)} not read; the log holds ${String(warningLines)} warnings in ${String(lines)} lines`);
    // The family's card was open before the player, so it is not among the unread.
    if (unread > warningLines - 1) fail(`the Bell counts ${String(unread)} warnings as not read although the log holds ${String(warningLines)} and one of them was open`);
    if (Number(await page.evaluate("document.querySelector('[data-testid=\"herald-bell\"]')?.dataset.unread ?? '0'")) !== 0) fail("opening the log did not read the warnings");
    if ((await count('[data-testid="herald-line"][data-topic="left.noWaterNoFood"]')) !== 1) fail("the log does not hold the family that left as one line");
    await shoot("play-herald-log");
    await page.keyboard.press("Escape");
    await sleep(300);
    if ((await count('[data-testid="herald-log"]')) !== 0) fail("Escape did not close the log");
    // A warning stays on the screen, open or folded, until it is put away into the log, and then it is gone.
    await unfoldLeft();
    await page.locator(`${left} [data-testid="herald-dismiss"]`).click({ timeout: 30_000 });
    await sleep(300);
    if ((await count(left)) + (await count(leftChip)) !== 0) fail("the card did not go when dismissed");

    const end = await facts();
    if (end.hashFailures !== 0) fail("the view changed simulation state (hash check)");
    if (end.error !== null) fail(`the game stopped: ${end.error}`);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
    try {
      writeFileSync(resolve(SHOTS_OUT_DIR, `play-guidance-failed${suffix}.png`), await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
    } catch {
      // The page is gone; the reason is already on the list.
    }
  } finally {
    if (session.consoleErrors.length > 0) fail(`console errors: ${session.consoleErrors.join(" | ")}`);
    await session.close();
  }
  return problems;
}

/** Plays the guidance steps in Russian and in English; returns the problems met. */
export async function runGuidanceShots(args: ReadonlyMap<string, string>): Promise<string[]> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const problems: string[] = [];
  for (const language of ["ru", "en"] as const) problems.push(...(await runIn(language, args)));
  return problems;
}
