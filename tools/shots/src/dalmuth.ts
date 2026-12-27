// `pnpm shot --dalmuth`: mission 4 in the browser (decision D_mission_4), on the built page with real clicks. The towns are the
// scripted settler's (tools/settler, `trade-scenes`):
//
//   1. a new town of mission 4: the Council's letter in both languages and the first view
//   2. a town that trades, a boat at its dock: the panels of the rest and the dock, and the ground around them
//   3. the pages of trade, requests and the crown, with the knot of trade routes, in both languages; the Valley Map
//   4. a town with a footbridge and the shrine of Dovar: both seen and pressed, the bridge's card in the build bar with the narrow places marked
//   5. the guide's word about the other bank (D_bridge_hint) in a town short of bread, and the bridge's card behind its button
//   6. the day the mission is won
//
// The rules of these pages are walked by `--valley` in a trial town; here it is asked that the mission itself shows them. In a
// full window, an upright phone and a low one. Pictures in `shots-out/`: dalmuth-*.png. It returns the list of problems.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { putScene } from "./playScenes.js";
import { decodePng, lumaVariance } from "./png.js";
import { takeTool } from "./takeTool.js";

interface Size { readonly width: number; readonly height: number }
type Language = "RU" | "EN";
const SIZES: readonly Size[] = [{ width: 1280, height: 800 }, { width: 402, height: 874 }, { width: 826, height: 378 }];
const FULL = SIZES[0] as Size;
const MIN_LUMA_VARIANCE = 50;
const READY_MS = 120_000;
const VALLEY_KEY = "KeyM";
const KEEPERS = ["ummelu", "kesti", "dovar"] as const;
/** Residents, rings, knots of the River and promises kept. */
const GOALS = 4;

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export async function runDalmuthWalk(): Promise<string[]> {
  const problems: string[] = [];
  const fail = (what: string): void => void problems.push(`dalmuth: ${what}`);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/settler", "trade-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
  const places = JSON.parse(readFileSync(resolve(folder, "dalmuth-places.json"), "utf8")) as Readonly<Record<string, { readonly x: number; readonly y: number }>>;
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
      const file = resolve(SHOTS_OUT_DIR, `dalmuth-${name}.png`);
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
      for (const [dx, dy] of [[0, 0], [0, 20], [-20, 10], [20, 10], [0, -20], [0, 40]] as const) {
        await page.mouse.move(FULL.width / 2 + dx, FULL.height / 2 + dy);
        await page.mouse.down();
        await page.mouse.up();
        await sleep(700);
        if (await ask<boolean>(there(part))) return true;
      }
      return false;
    };

    // The title makes the store of the saves, which `putScene` writes into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await waitFor(there("title-screen"), "the title did not appear");

    // ---- 1. A new town ----
    for (const language of ["RU", "EN"] as const) {
      await page.goto(`${game(language).href}&new=1&seed=3&mission=m04_road_keepers_port`, { waitUntil: "load", timeout: 60_000 });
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

    // ---- 2. The buildings of trade ----
    for (const place of ["caravan_rest", "river_dock", "plaza"]) {
      const at = places[place];
      if (at === undefined) { fail(`the town has no ${place}`); continue; }
      await open("dalmuth-trade", "RU", at);
      await stop();
      await shoot(`map-${place}-1280x800`);
      if (!(await press("inspector"))) { fail(`the panel of ${place} did not open`); continue; }
      console.log(`  ${place}: "${await textOf("inspector")}"`);
      await atSizes(`panel-${place}`, "inspector");
    }

    // ---- 3. The pages ----
    for (const language of ["RU", "EN"] as const) {
      await open("dalmuth-trade", language);
      await stop();
      await page.keyboard.press("KeyG");
      if (!(await waitFor(there("council"), "the town's sheet did not open", 10_000))) continue;
      for (const tab of ["trade", "requests", "crown"]) {
        await page.locator(id(`council-tab-${tab}`)).click({ timeout: 10_000 });
        await sleep(300);
        const said = await textOf("council");
        console.log(`  ${tab} ${language}: "${said.slice(0, 600)}"`);
        if (tab === "crown" && !said.toLowerCase().includes(language === "RU" ? "открытый путь" : "open road")) fail("the crown does not show the knot of trade routes");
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

    // ---- 4. The footbridge and Dovar ----
    for (const place of ["footbridge", "shrine_dovar"]) {
      const at = places[place];
      if (at === undefined) { fail(`the town has no ${place}`); continue; }
      await open("dalmuth-bridge", "RU", at);
      await stop();
      await shoot(`map-${place}-1280x800`);
      if (place === "footbridge") {
        const count = (selector: string): Promise<number> => page.locator(selector).count();
        await takeTool({ count, press: (selector) => page.locator(selector).click({ timeout: 10_000 }) }, "roads", "road_footbridge");
        await sleep(700);
        await shoot("bridge-in-hand-1280x800");
        await page.keyboard.press("Escape");
      } else if (await press("inspector")) {
        console.log(`  ${place}: "${await textOf("inspector")}"`);
        await atSizes(`panel-${place}`, "inspector");
      } else fail(`the panel of ${place} did not open`);
    }
    for (const language of ["RU", "EN"] as const) {
      await open("dalmuth-bridge", language);
      await stop();
      await page.keyboard.press("KeyG");
      if (!(await waitFor(there("council"), "the town's sheet did not open", 10_000))) continue;
      await page.locator(id("council-tab-keepers")).click({ timeout: 10_000 });
      await sleep(300);
      for (const keeper of KEEPERS) if ((await page.locator(id(`keeper-${keeper}`)).count()) !== 1) fail(`the page of the Keepers has no ${keeper}`);
      if (!(await ask<boolean>(there("keeper-words-dovar")))) await page.locator(id("keeper-dovar")).click({ timeout: 10_000 });
      if (!(await waitFor(there("keeper-great-dovar"), "Dovar has no great feast", 10_000))) continue;
      console.log(`  Dovar ${language}: "${await textOf("keeper-words-dovar")}"`);
      await atSizes(`keepers-${language.toLowerCase()}`, "keeper-great-dovar");
    }

    // ---- 5. The word about the other bank ----
    for (const [language, word] of [["RU", "мосток"], ["EN", "footbridge"]] as const) {
      await open("dalmuth-trade", language);
      await stop();
      if (await ask<boolean>(there("guide-restore"))) await page.locator(id("guide-restore")).click({ timeout: 10_000 });
      await sleep(700);
      const said = await textOf("guide");
      console.log(`  the guide ${language}: "${said}"`);
      if (!said.toLowerCase().includes(word)) { fail(`the guide does not speak of the other bank in ${language}`); continue; }
      await atSizes(`guide-bank-${language.toLowerCase()}`, "guide");
      await page.locator(id("guide-open")).click({ timeout: 10_000 });
      await waitFor(`document.querySelector('[data-item="road_footbridge"], [data-testid*="road_footbridge"]') !== null`, "the guide's button does not lead to the bridge", 10_000);
      await shoot(`guide-bank-open-${language.toLowerCase()}-1280x800`);
    }

    // ---- 6. The victory ----
    await open("dalmuth-won");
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
