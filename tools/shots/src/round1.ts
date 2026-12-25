// `pnpm shot --round1`: pictures of what browser round 1 asked for in words and numbers
// (docs/playtest/browser-round-1/efficiency-player.md and evening-builder.md). The states
// are saves written by `@rc/settler round1-scenes` (played in Node by ordinary commands);
// they are put where the game keeps its autosaves and the page is opened as a returning
// player opens it. From there on everything is mouse and keyboard.
// Pictures of 1280x800 go to `shots-out/`:
//
//   round1-fire-herald.png   a town without a watch post: the Herald's cards for a fire and
//                            for rubble, and the guide asking for a post
//   round1-fire-log.png      the Herald's log of the same town
//   round1-people-note.png   the same town: the note under the residents figure
//   round1-debt-hint.png     a granary in hand with 40 rings in the purse: price and "on debt"
//   round1-debt-bar.png      after buying it in a pause: the treasury says "on debt" with what
//                            is left to the limit, its note, and the Herald's card
//   round1-plot-ghost.png    the plot tool over plain that this year's flood does not reach
//   round1-plot-panel.png    the panel of a plot in a town of nobody: hands, both yields, the
//                            flood and the missing granary
//   round1-dry-plot-card.png the Herald when the flood has gone without reaching that plot
//
// It returns the problems it met: a card, line or row that is missing, or a text key shown.

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";
import { openScene } from "./playScenes.js";
import { decodePng, lumaVariance } from "./png.js";

const WIDTH = 1280;
const HEIGHT = 800;
const MIN_LUMA_VARIANCE = 50;

interface Point { readonly x: number; readonly y: number }

interface Facts {
  readonly date: { year: number; month: number; day: number };
  readonly funds: number;
  readonly population: number;
  readonly buildingsByKind: Record<string, number>;
  readonly lastRefusal: string | null;
  readonly paused: boolean;
  readonly continued: boolean;
  readonly hashFailures: number;
  readonly error: string | null;
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export async function runRound1Shots(args: ReadonlyMap<string, string>): Promise<string[]> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/settler", "round1-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });

  const problems: string[] = [];
  const session = await openPage(
    {
      url: args.get("url") ?? null,
      rebuild: !args.has("no-build"),
      width: WIDTH,
      height: HEIGHT,
      query: ["debug=1", "new=1", "sw=0", `lang=${args.get("lang") ?? "ru"}`].join("&"),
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
  const textOf = async (selector: string): Promise<string> =>
    ((await page.evaluate(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ""`)) as string).trim().replace(/\s+/g, " ");
  /** Says what a part of the screen reads, and counts it as a problem when it is not there. */
  const read = async (what: string, selector: string): Promise<string> => {
    const text = await textOf(selector);
    if (text === "") problems.push(`${what}: nothing at ${selector}`);
    else console.log(`  ${what}: "${text}"`);
    return text;
  };
  const shoot = async (name: string): Promise<void> => {
    const png = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS });
    const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
    writeFileSync(file, png);
    if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) problems.push(`${name}.png is blank`);
    const now = await facts();
    console.log(`${file}\n  year ${String(now.date.year)}, month ${String(now.date.month + 1)}, day ${String(now.date.day)}: ${String(now.population)} people, ${String(now.funds)} rings`);
    // A text that is not in the catalogue shows as its key in square brackets.
    const missing = (await page.evaluate("(document.getElementById('ui-root')?.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(' ')")) as string;
    if (missing !== "") problems.push(`${name}.png shows text keys: ${missing}`);
  };
  const waitFor = async (what: string, done: () => Promise<boolean>, longestMs: number): Promise<boolean> => {
    const until = Date.now() + longestMs;
    while (Date.now() < until) {
      if (await done()) return true;
      await sleep(200);
    }
    problems.push(`timed out waiting for ${what}`);
    return false;
  };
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
  const pause = async (on: boolean): Promise<void> => {
    if ((await facts()).paused !== on) await page.keyboard.press("Space");
    await waitFor(on ? "the pause" : "the town to run", async () => (await facts()).paused === on, 10_000);
  };
  /**
   * Waits for a moment that passes and pauses in it: the page itself looks, and presses Space at
   * once. Between a look from outside and a key from outside lie some seconds on a busy machine,
   * and the town ran on through them: the last fire was out, and its card rightly gone, before
   * the pause came (D_families_and_waiting).
   */
  const pauseWhen = async (what: string, every: readonly string[], longestMs: number): Promise<void> => {
    const met = (await page.evaluate(`new Promise((done) => {
      const until = performance.now() + ${String(longestMs)};
      let pressed = false;
      const look = () => {
        // The press reaches the game's facts with a later frame: an answer before that would make
        // the caller press Space again, and the town would run on.
        if (pressed && window.__game.paused) { clearInterval(timer); done(true); return; }
        const there = !pressed && ${JSON.stringify(every)}.every((selector) => document.querySelector(selector) !== null);
        // The pause comes with the release: held down, the space bar takes hold of the ground.
        if (there && !window.__game.paused) for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code: "Space", key: " ", bubbles: true, cancelable: true }));
        if (there) pressed = true;
        else if (performance.now() > until) { clearInterval(timer); done(false); }
      };
      const timer = setInterval(look, 50);
    })`)) as boolean;
    if (!met) problems.push(`timed out waiting for ${what}`);
    await pause(true);
  };
  const hover = async (tile: Point): Promise<void> => {
    const p = await at(tile);
    await page.mouse.move(p.x - 6, p.y - 6);
    await page.mouse.move(p.x, p.y, { steps: 3 });
    await sleep(500);
  };
  const click = async (tile: Point): Promise<void> => {
    const p = await at(tile);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.up();
    await sleep(600);
  };
  const choose = async (category: string, card: string): Promise<void> => {
    // A tray folds when a card is taken, and a press on the lit category then puts the tool away and opens nothing: the next press opens the tray.
    for (let press = 0; press < 2 && (await count(`[data-testid="build-card-${card}"]`)) === 0; press++) await page.locator(`[data-testid="dock-category-${category}"]`).click({ timeout: 30_000 });
    await page.locator(`[data-testid="build-card-${card}"]`).click({ timeout: 30_000 });
  };
  const cards = async (): Promise<string[]> =>
    (await page.evaluate(`[...document.querySelectorAll('[data-testid="herald-card"]')].map((card) => card.dataset.topic + " x" + card.dataset.count)`)) as string[];
  const card = (topic: string): string => `[data-testid="herald-card"][data-topic="${topic}"]`;
  const chip = (topic: string): string => `[data-testid="herald-chip"][data-topic="${topic}"]`;
  const statusButton = (value: string): string => `button:has([data-value="${value}"])`;

  try {
    const game = new URL((await page.evaluate("window.location.href")) as string);
    game.searchParams.delete("new");
    // A page that was opened a moment ago may not have made its store of saves yet, and a
    // scene is put into that store: make it the way the game does (packages/save).
    await page.evaluate(`new Promise((done, failed) => {
      const opening = indexedDB.open("rc", 1);
      opening.onupgradeneeded = () => { for (const name of ["saves", "meta"]) if (!opening.result.objectStoreNames.contains(name)) opening.result.createObjectStore(name); };
      opening.onerror = () => failed(opening.error);
      opening.onsuccess = () => { opening.result.close(); done(true); };
    })`);
    const open = async (name: string): Promise<Readonly<Record<string, Point>>> => {
      const scene = await openScene(page, game, folder, name);
      if (!(await facts()).continued) throw new Error(`the scene "${name}" was not loaded`);
      console.log(`scene ${name}`);
      return scene.tiles;
    };

    // ---- Fire in a town without a watch post (efficiency player D-1) ----
    await open("r1-fire");
    // The save is taken a tick before a fire starts; some game days later its building has burnt
    // down. Both are on the screen together for a third of a second only, for the last fire goes
    // out then and its card with it: so each is waited for and read by itself. A card is open for
    // a time of the real clock and may be a chip by then.
    for (const [topic, what] of [["fire.burning", "the card of the fire"], ["fire.rubble", "the card of the rubble"]] as const) {
      await pause(false);
      await pauseWhen(what, [`${card(topic)}, ${chip(topic)}`], 180_000);
      await settle();
      if ((await count(chip(topic))) > 0) await page.locator(chip(topic)).click({ timeout: 30_000 });
      console.log(`  cards: ${(await cards()).join(", ")}`);
      await read(what, card(topic));
    }
    await page.locator('[data-testid="herald-bell"]').click({ timeout: 30_000 });
    console.log(`  the log: ${((await page.evaluate(`[...document.querySelectorAll('[data-testid="herald-line"]')].map((line) => line.dataset.topic + " x" + line.dataset.count)`)) as string[]).join(", ")}`);
    await shoot("round1-fire-log");
    await page.locator('[data-testid="herald-log-close"]').click({ timeout: 30_000 });
    await read("the guide", '[data-testid="guide"]');
    await shoot("round1-fire-herald");

    // ---- What sets arrivals (item 7) ----
    await page.locator(statusButton("population")).click({ timeout: 30_000 });
    await read("the note under the residents", '[data-testid="status-note"][data-note="people"]');
    await shoot("round1-people-note");

    // ---- Building on debt (efficiency player D-2) ----
    const debt = await open("r1-debt");
    await pause(true);
    await settle();
    await choose("stores_trade", "granary");
    await hover(debt["free"] ?? { x: 60, y: 9 });
    await read("the hint's price on debt", '[data-testid="pointer-hint"] [data-value="debt"]');
    await shoot("round1-debt-hint");
    await click(debt["free"] ?? { x: 60, y: 9 });
    if ((await facts()).funds >= 0) problems.push(`the granary did not take the purse below zero: ${String((await facts()).lastRefusal)}`);
    await page.keyboard.press("Escape");
    await read("the treasury on debt", '[data-value="debt"]');
    await read("the card of the debt, in a pause", card("fundsDebt"));
    await page.locator(statusButton("funds")).click({ timeout: 30_000 });
    await read("the note under the treasury", '[data-testid="status-note"][data-note="funds"]');
    await page.mouse.move(WIDTH / 2, HEIGHT / 2);
    await shoot("round1-debt-bar");
    await page.locator(statusButton("funds")).click({ timeout: 30_000 });

    // ---- A plot's promise and the flood (efficiency player D-3, evening builder D-1, D-8) ----
    const plot = await open("r1-plot");
    await pause(true);
    await settle();
    await choose("water_food", "flood_plot");
    await hover(plot["ghost"] ?? { x: 43, y: 40 });
    console.log(`  the hint: "${await textOf('[data-testid="pointer-hint"]')}"`);
    if ((await count('[data-testid="pointer-hint"] [data-value="warning"]')) + (await count('[data-testid="pointer-hint"] [data-value="note"]')) === 0) problems.push("the plot tool's hint says nothing about the flood");
    await shoot("round1-plot-ghost");
    await page.keyboard.press("Escape");
    await click(plot["plot"] ?? { x: 42, y: 35 });
    await read("the plot's hands", '[data-testid="inspector"] [data-value="hands"]');
    await read("the plot's yield", '[data-testid="inspector"] [data-value="yield"]');
    console.log(`  the plot's notes: ${JSON.stringify(await page.evaluate(`[...document.querySelectorAll('[data-testid="inspector"] [data-value="note"]')].map((note) => note.textContent)`))}`);
    if ((await count('[data-testid="inspector"] [data-value="note"]')) === 0) problems.push("the plot's panel has no word about the flood");
    await page.mouse.move(WIDTH / 2, 200);
    await shoot("round1-plot-panel");

    // ---- The flood has gone and left the plot dry (evening builder D-1) ----
    await open("r1-dryplot");
    await waitFor("the card of the dry plot", async () => (await count(card("flood.dryPlot"))) > 0, 120_000);
    await pause(true);
    await settle();
    console.log(`  cards: ${(await cards()).join(", ")}`);
    await read("the card of the dry plot", card("flood.dryPlot"));
    await shoot("round1-dry-plot-card");

    if ((await facts()).hashFailures !== 0) problems.push("the view changed simulation state");
    for (const error of session.consoleErrors) problems.push(`page error: ${error}`);
  } catch (error) {
    problems.push(`the run stopped: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await session.close();
  }
  return problems;
}
