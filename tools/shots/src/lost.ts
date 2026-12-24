// `pnpm shot --lost`: a town is lost in the browser, from the first letter to a new city
// (decision D_town_lost), on the built page with real clicks. Losing a town by playing takes
// years, so the walk opens three saves of one town, each a few ticks before a stage is told
// (tools/settler, `lost-scenes`: ordinary commands in the real core, no developer command):
//
//   1. the first month with hardly anyone left: the clock stands, the letter says what is
//      missing, "show" leads there; the letter closes
//   2. the last month: the second letter, closed with its own button, and time runs on
//   3. the end: the last evening (a picture in its middle), skipped with its button; the last
//      screen at three sizes with nothing cut off; the story; the town's save opened again
//      comes to the last screen at once; "start again" founds a city in a folder of its own,
//      and the lost town's saves are still in the title's list
//
// Pictures in `shots-out/`: lost-letter-few-*, lost-letter-last, lost-evening, lost-bank,
// lost-screen-*, lost-story-*, lost-saves. It returns the list of problems.

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { openScene } from "./playScenes.js";
import { decodePng, lumaVariance } from "./png.js";

const SIZES = [{ width: 1280, height: 800 }, { width: 826, height: 378 }, { width: 402, height: 874 }] as const;
const FULL = SIZES[0];
const MIN_LUMA_VARIANCE = 20; // an evening is dark
const READY_MS = 120_000;
const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export async function runLostWalk(): Promise<string[]> {
  const problems: string[] = [];
  const fail = (what: string): void => void problems.push(`lost: ${what}`);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/settler", "lost-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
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
    const shown = (name: string, what: string, timeout?: number): Promise<boolean> => waitFor(`document.querySelector('${id(name)}') !== null`, `${what} did not appear`, timeout);
    const gone = (name: string, what: string): Promise<boolean> => waitFor(`document.querySelector('${id(name)}') === null`, `${what} did not go`);
    const click = (name: string): Promise<void> => page.locator(id(name)).click({ timeout: 30_000 });
    const textOf = async (name: string): Promise<string> => (await page.locator(id(name)).innerText({ timeout: 10_000 })).replace(/\s+/g, " ").trim();
    const shoot = async (name: string, wait = 500): Promise<void> => {
      await sleep(wait);
      const png = await page.screenshot();
      const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
      writeFileSync(file, png);
      console.log(file);
      if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) fail(`${name}.png is blank`);
      const keys = await ask<string>("(document.body.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(' ')");
      if (keys !== "") fail(`${name}.png shows text keys: ${keys}`);
    };
    /** Every one of these elements lies inside the window, and its words inside it. */
    const inside = async (names: readonly string[], where: string): Promise<void> => {
      for (const name of names) {
        const bad = await ask<string>(`(() => {
          const one = document.querySelector('${id(name)}');
          if (one === null) return "is not there";
          const box = one.getBoundingClientRect();
          if (box.left < -0.5 || box.top < -0.5 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5) return "leaves the window (" + [box.left, box.top, box.right, box.bottom].map(Math.round).join(", ") + ")";
          return one.scrollWidth > one.clientWidth + 1 ? "is wider than its place" : "";
        })()`);
        if (bad !== "") fail(`${where}: ${name} ${bad}`);
      }
    };
    const atSizes = async (name: string, elements: readonly string[]): Promise<void> => {
      for (const size of SIZES) {
        await page.setViewportSize({ ...size });
        await shoot(`${name}-${String(size.width)}x${String(size.height)}`, 1200);
        await inside(elements, `${name} at ${String(size.width)}x${String(size.height)}`);
      }
      await page.setViewportSize({ ...FULL });
    };
    const game = new URL(`${server.url}?debug=1&sw=0`);
    /** Opens one of the three saves and lets it run at the fastest speed. */
    const open = async (name: string): Promise<void> => {
      await openScene(page, game, folder, name);
      const error = await ask<string | null>("window.__game.error ?? null");
      if (error !== null) throw new Error(`the save "${name}" did not open: ${error}`);
      if (!(await ask<boolean>("window.__game.continued"))) throw new Error(`the save "${name}" was not loaded`);
      console.log(`${name}: stage ${await ask<string>("window.__game.townStage")}`);
    };

    // The title makes the store of the saves, which `openScene` writes into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await shown("title-screen", "the title");

    // ---- Hardly anyone left ----
    await open("lost-few");
    if (await shown("town-letter", "the letter of a nearly empty town")) {
      if (!(await ask<boolean>("window.__game.paused"))) fail("the clock runs under the letter");
      if ((await ask<string>("window.__game.townStage")) !== "few") fail("the stage is not \"few\" under the first letter");
      console.log(`  the letter: "${await textOf("town-letter")}"`);
      await atSizes("lost-letter-few", ["town-letter", "town-letter-close"]);
      const show = "[...document.querySelectorAll('[data-testid^=\"town-lack-\"]')].map((one) => one.dataset.testid)";
      const lacks = await ask<string[]>(show);
      const before = await ask<string>("JSON.stringify(window.__game.camera)");
      if (lacks[0] === undefined) fail("the letter names nothing with a place");
      else {
        await click(lacks[0]);
        await gone("town-letter", "the letter after \"show\"");
        await waitFor(`JSON.stringify(window.__game.camera) !== ${JSON.stringify(before)}`, "\"show\" did not move the view", 10_000);
        if (!(await ask<boolean>("window.__game.paused"))) fail("the clock runs on after \"show\"");
      }
    }

    // ---- The last month ----
    await open("lost-last");
    if (await shown("town-letter", "the letter of the last month")) {
      if ((await ask<string>(`document.querySelector('${id("town-letter")}').dataset.stage`)) !== "lastMonth") fail("the second letter is not the one of the last month");
      console.log(`  the letter: "${await textOf("town-letter")}"`);
      await shoot("lost-letter-last");
      const tick = await ask<number>("window.__game.tick");
      await click("town-letter-close");
      await gone("town-letter", "the closed letter");
      await waitFor(`!window.__game.paused && window.__game.tick > ${String(tick)}`, "time does not run on after the letter", 20_000);
    }

    // ---- The end ----
    await open("lost-end");
    if (await shown("last-evening", "the last evening")) {
      await sleep(4200);
      await shoot("lost-evening", 0);
      if ((await ask<string>("window.__game.ending")) !== "evening") fail("the last evening was over too soon to look at");
      await click("evening-skip");
    }
    if (!(await shown("lost-evening", "the last screen"))) return problems;
    await gone("last-evening", "the evening behind the last screen");
    const buttons = ["lost-again", "lost-why", "lost-title"];
    await shoot("lost-screen", 1500);
    await atSizes("lost-screen", buttons);
    console.log(`  the last screen: "${await textOf("lost-evening")}"`);
    if ((await page.locator(id("lost-won")).count()) !== 1) fail("the victory of the lost town is not told");
    await click("lost-why");
    await shown("lost-story", "the story");
    console.log(`  the story: "${await textOf("lost-story")}"`);
    await atSizes("lost-story", ["lost-story", "lost-story-close"]);
    await click("lost-story-close");

    // ---- The lost town opened again ----
    await page.goto(game.href, { waitUntil: "load", timeout: 60_000 });
    await shown("lost-evening", "the last screen of a lost town that is opened again", READY_MS);
    if ((await page.locator(id("last-evening")).count()) !== 0) fail("the last evening is played again for a town lost before");
    const lostFolder = await ask<string>("window.__game.saveFolder");

    // ---- Again, and the old town still in the list ----
    await click("lost-again");
    await waitFor(`window.__game?.ready === true && window.__game.continued === false`, "no new city after \"start again\"", READY_MS);
    const fresh = await ask<string>("window.__game.saveFolder");
    if (fresh === lostFolder) fail(`the new city writes into the lost town's folder "${fresh}"`);
    if ((await ask<string>("window.__game.townStage")) !== "none") fail("the new city begins in trouble");
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await shown("title-screen", "the title");
    await click("title-load");
    await waitFor(`document.querySelector('[data-testid^="save-row-${lostFolder}/"]') !== null`, "the lost town's save is not in the list", 30_000);
    await shoot("lost-saves");
    console.log(`  the lost town is kept in "${lostFolder}", the new one in "${fresh}"`);
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
