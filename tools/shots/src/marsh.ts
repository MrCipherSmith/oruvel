// `pnpm shot --marsh`: mission 5 in the browser (decision D_mission_5), on the built page with real clicks. The towns are the
// scripted settler's (tools/settler, `marsh-scenes`):
//
//   1. a new town of mission 5: the Council's letter in both languages, the first view, the guide
//   2. the day the second thin year is foretold: the letter that waits, the herald's words
//   3. the second thin flood: groves, drying floor, silt yard, pool, story court, shrine of Nehiru, dock and granary, seen and pressed
//   4. the pages of the stores (food kept back, silt), of trade and of the Keepers, in both languages; the Valley Map
//   5. the day the mission is won
//
// The towns are played anew each time; `MARSH_SCENES=<folder>` opens those that `marsh-scenes` wrote there before.
//
// In a full window, an upright phone and a low one. Pictures in `shots-out/`: marsh-*.png. It returns the list of problems.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { putScene } from "./playScenes.js";
import { decodePng, lumaVariance } from "./png.js";

interface Size { readonly width: number; readonly height: number }
type Language = "RU" | "EN";
const SIZES: readonly Size[] = [{ width: 1280, height: 800 }, { width: 402, height: 874 }, { width: 826, height: 378 }];
const FULL = SIZES[0] as Size;
const MIN_LUMA_VARIANCE = 50;
const READY_MS = 120_000;
const VALLEY_KEY = "KeyM";
const KEEPERS = ["ummelu", "kesti", "dovar", "nehiru"] as const;
/** Residents, painted houses and food in store. */
const GOALS = 3;

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export async function runMarshWalk(): Promise<string[]> {
  const problems: string[] = [];
  const fail = (what: string): void => void problems.push(`marsh: ${what}`);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const made = process.env["MARSH_SCENES"];
  const folder = resolve(made ?? resolve(SHOTS_OUT_DIR, "scenes"));
  if (made === undefined) execFileSync("pnpm", ["--filter", "@rc/settler", "marsh-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
  const places = JSON.parse(readFileSync(resolve(folder, "marsh-places.json"), "utf8")) as Readonly<Record<string, { readonly x: number; readonly y: number }>>;
  const server = await serveStatic(WEB_BUILD_DIR);
  const browser = await launchBrowser({ gpu: false, headed: false, channel: null });
  try {
    const context = await browser.newContext({ viewport: { ...FULL }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on("pageerror", (error) => fail(`page error: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") fail(`console error: ${message.text()}`);
    });
    const ask = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
    const waitFor = async (expression: string, what: string, timeout = 60_000): Promise<boolean> => {
      try {
        await page.waitForFunction(expression, undefined, { timeout, polling: 50 });
        return true;
      } catch {
        fail(what);
        return false;
      }
    };
    const there = (name: string): string => `document.querySelector('${id(name)}') !== null`;
    const textOf = async (name: string): Promise<string> => (await page.locator(id(name)).innerText({ timeout: 10_000 })).replace(/\s+/g, " ").trim();
    const shoot = async (name: string): Promise<void> => {
      const png = await page.screenshot();
      const file = resolve(SHOTS_OUT_DIR, `marsh-${name}.png`);
      writeFileSync(file, png);
      console.log(file);
      if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) fail(`${name} is blank`);
      const odd = await ask<string>("(document.body.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]|\\{[A-Za-z0-9]+\\}/g) ?? []).join(' ')");
      if (odd !== "") fail(`${name} shows text keys or unfilled places: ${odd}`);
    };
    /** The part at each size: nothing of it outside the window or cut off. */
    const atSizes = async (name: string, part: string): Promise<void> => {
      for (const size of SIZES) {
        await page.setViewportSize({ ...size });
        await sleep(900);
        await ask(`document.querySelector('${id(part)}')?.scrollIntoView({ block: "center" })`);
        await sleep(200);
        const where = `${name}-${String(size.width)}x${String(size.height)}`;
        await shoot(where);
        const bad = await ask<string>(`[...document.querySelectorAll('${id(part)}, ${id(part)} *')].filter((one) => {
          const box = one.getBoundingClientRect();
          // The tabs of a phone stand in a strip that the finger moves.
          if (one.closest('[role="tablist"]') !== null) return false;
          if (box.width === 0 || one.closest("svg") !== null || getComputedStyle(one).clipPath === "inset(50%)") return false;
          return box.left < -0.5 || box.right > innerWidth + 0.5 || (one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0 && getComputedStyle(one).display !== "inline" && getComputedStyle(one).overflowX !== "auto");
        }).map((one) => (one.dataset.testid ?? one.className) + " " + one.textContent.slice(0, 30)).join("; ")`);
        if (bad !== "") fail(`${where}: cut off or outside the window: ${bad}`);
      }
      await page.setViewportSize({ ...FULL });
      await sleep(300);
    };
    const game = (language: Language): URL => new URL(`${server.url}?debug=1&sw=0&lang=${language}`);
    const ready = async (): Promise<void> => {
      await waitFor("window.__game && (window.__game.ready || window.__game.error)", "the town did not open", READY_MS);
      const error = await ask<string | null>("window.__game.error ?? null");
      if (error !== null) throw new Error(`the town did not open: ${error}`);
    };
    const open = async (name: string, language: Language = "RU", at?: { readonly x: number; readonly y: number }): Promise<void> => {
      await putScene(page, game(language), folder, name, at === undefined ? {} : { camera: { centreX: at.x, centreY: at.y, zoomStep: 2, heading: 3 } });
      await page.goto(game(language).href, { waitUntil: "load", timeout: 60_000 });
      await ready();
      if (!(await ask<boolean>("window.__game.continued"))) throw new Error("the save was not loaded");
    };
    const stop = async (): Promise<void> => {
      if (!(await ask<boolean>("window.__game.paused"))) await page.keyboard.press("Space");
      await waitFor("window.__game.paused", "the clock does not stop", 10_000);
    };
    /** Presses the building in the middle of the view; a neighbour may reach over its edge, so the first press that finds the part counts. */
    const press = async (part: string): Promise<boolean> => {
      for (const [dx, dy] of [[0, 0], [0, 20], [-20, 10], [20, 10], [0, -20], [0, 40], [0, 70], [0, 100]] as const) {
        await page.mouse.move(FULL.width / 2 + dx, FULL.height / 2 + dy);
        await page.mouse.down();
        await page.mouse.up();
        await sleep(700);
        // The river beside a dock opens the panel of a tile, which has nothing to do: there is no button in it.
        if (await ask<boolean>(`document.querySelector('${id(part)} [data-testid^="inspector-action-"]') !== null`)) return true;
      }
      return false;
    };

    // The title makes the store of the saves, which `putScene` writes into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await waitFor(there("title-screen"), "the title did not appear");

    // ---- 1. A new town ----
    for (const language of ["RU", "EN"] as const) {
      await page.goto(`${game(language).href}&new=1&seed=3&mission=m05_thin_water`, { waitUntil: "load", timeout: 60_000 });
      await ready();
      await sleep(1500);
      await shoot(`letter-${language.toLowerCase()}-1280x800`);
      if ((await page.locator(`${id("mission-letter")} [data-goal]`).count()) !== GOALS) fail("the letter does not name every goal");
    }
    await page.setViewportSize({ width: 402, height: 874 });
    await sleep(900);
    await shoot("letter-en-402x874");
    await page.setViewportSize({ ...FULL });
    await page.keyboard.press("Escape");
    await sleep(1500);
    await shoot("first-view-1280x800");

    // ---- 2. The second thin year is foretold ----
    for (const language of ["RU", "EN"] as const) {
      await open("marsh-told", language);
      await stop();
      await sleep(700);
      await shoot(`told-${language.toLowerCase()}-1280x800`);
      if (await ask<boolean>(there("guide-restore"))) await page.locator(id("guide-restore")).click({ timeout: 10_000 });
      await sleep(500);
      if (await ask<boolean>(there("guide"))) {
        console.log(`  the guide ${language}: "${await textOf("guide")}"`);
        await atSizes(`guide-${language.toLowerCase()}`, "guide");
      }
    }

    // ---- 3. The buildings of a thrifty town ----
    for (const place of ["date_grove", "drying_floor", "silt_yard", "pool", "story_court", "shrine_nehiru", "river_dock", "granary", "flood_plot"]) {
      const at = places[place];
      if (at === undefined) { fail(`the town has no ${place}`); continue; }
      await open("marsh-thin", "RU", at);
      await stop();
      await shoot(`map-${place}-1280x800`);
      if (!(await press("inspector"))) { fail(`the panel of ${place} did not open`); continue; }
      console.log(`  ${place}: "${await textOf("inspector")}"`);
      await atSizes(`panel-${place}`, "inspector");
    }

    // ---- 4. The pages ----
    for (const language of ["RU", "EN"] as const) {
      await open("marsh-thin", language);
      await stop();
      await page.keyboard.press("KeyG");
      if (!(await waitFor(there("council"), "the town's sheet did not open", 10_000))) continue;
      for (const tab of ["stores", "trade", "keepers"]) {
        await page.locator(id(`council-tab-${tab}`)).click({ timeout: 10_000 });
        await sleep(300);
        console.log(`  ${tab} ${language}: "${(await textOf("council")).slice(0, 700)}"`);
        if (tab === "stores") for (const part of ["reserves", "silt-first"]) if (!(await ask<boolean>(there(part)))) fail(`the page of the stores has no ${part}`);
        if (tab === "keepers") for (const keeper of KEEPERS) if ((await page.locator(id(`keeper-${keeper}`)).count()) !== 1) fail(`the page of the Keepers has no ${keeper}`);
        await atSizes(`${tab}-${language.toLowerCase()}`, "council");
      }
      await page.keyboard.press("Escape");
      await sleep(300);
      await page.keyboard.press(VALLEY_KEY);
      if (await waitFor(there("valley-map"), "the Valley Map did not open", 10_000)) {
        await sleep(700);
        await shoot(`valley-${language.toLowerCase()}-1280x800`);
      }
    }

    // ---- 5. The victory ----
    await open("marsh-won");
    if (await waitFor(there("victory-card"), "no victory card was shown", 60_000)) {
      console.log(`  the victory: "${await textOf("victory-card")}"`);
      await atSizes("victory", "victory-card");
    }
  } catch (error) {
    // What was found up to here is told as well.
    fail(`the walk stopped: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
