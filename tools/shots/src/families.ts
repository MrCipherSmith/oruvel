// `pnpm shot --families`: the offer that a town raises its own, in the browser (decision D_families_and_ages), on the
// built page with real clicks. The saves are towns of mission 2 that were won and are governed on (tools/settler,
// `families-scenes`):
//
//   1. nobody has answered: the card, the offer on the first page of the town's sheet, the yes, the ages, a reload
//   2. the first child is born: the card, the three names on the sheet, one of them chosen
//   3. the same town a year and a half later, with some who look for a home: the past year in people, the card of a
//      house, and from near the cord at the hall and the old by a garden
//
// In a full window, an upright phone and a low one, the offer in both languages. Pictures in `shots-out/`: families-*.png.
// It returns the list of problems.

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic } from "./browser.js";
import { lineOf, messageOf, openJournal } from "./heraldWords.js";
import { REPO_ROOT, SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { openScene, putScene } from "./playScenes.js";
import { decodePng, lumaVariance } from "./png.js";

interface Size { readonly width: number; readonly height: number }
const SIZES: readonly Size[] = [{ width: 1280, height: 800 }, { width: 402, height: 874 }, { width: 826, height: 378 }];
const FULL = SIZES[0] as Size;
const MIN_LUMA_VARIANCE = 50;
const READY_MS = 120_000;

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export async function runFamiliesWalk(): Promise<string[]> {
  const problems: string[] = [];
  const fail = (what: string): void => void problems.push(`families: ${what}`);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/settler", "families-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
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
    /** The part in the middle of the sheet at each size, nothing cut off and no text key in sight. */
    const atSizes = async (name: string, part: string): Promise<void> => {
      for (const size of SIZES) {
        await page.setViewportSize({ ...size });
        await sleep(900);
        await ask(`document.querySelector('${id(part)}')?.scrollIntoView({ block: "center" })`);
        await sleep(200);
        const where = `${name}-${String(size.width)}x${String(size.height)}`;
        const png = await page.screenshot();
        const file = resolve(SHOTS_OUT_DIR, `families-${where}.png`);
        writeFileSync(file, png);
        console.log(file);
        if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) fail(`${where} is blank`);
        const odd = await ask<string>("(document.body.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]|\\{[A-Za-z0-9]+\\}/g) ?? []).join(' ')");
        if (odd !== "") fail(`${where} shows text keys or unfilled places: ${odd}`);
        const bad = await ask<string>(`[...document.querySelectorAll('${id(part)}, ${id(part)} *')].filter((one) => {
          const box = one.getBoundingClientRect();
          return box.left < -0.5 || box.right > innerWidth + 0.5 || (one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0);
        }).map((one) => one.dataset.testid ?? one.className).join(", ")`);
        if (bad !== "") fail(`${where}: cut off or outside the window: ${bad}`);
      }
      await page.setViewportSize({ ...FULL });
      await sleep(300);
    };
    const game = (language: "RU" | "EN"): URL => new URL(`${server.url}?debug=1&sw=0&lang=${language}`);
    const start = async (language: "RU" | "EN" = "RU"): Promise<void> => {
      await page.goto(game(language).href, { waitUntil: "load", timeout: 60_000 });
      await waitFor("window.__game && (window.__game.ready || window.__game.error)", "the town did not open", READY_MS);
      const error = await ask<string | null>("window.__game.error ?? null");
      if (error !== null) throw new Error(`the save did not open: ${error}`);
      if (!(await ask<boolean>("window.__game.continued"))) throw new Error("the save was not loaded");
    };
    const open = async (name: string, language: "RU" | "EN" = "RU"): Promise<void> => {
      await putScene(page, game(language), folder, name, {});
      await start(language);
    };
    const sheet = async (): Promise<void> => {
      if (!(await ask<boolean>(there("council")))) await page.keyboard.press("KeyG");
      await waitFor(there("council"), "the town's sheet did not open", 10_000);
      if (await ask<boolean>(there("council-tab-overview"))) await page.locator(id("council-tab-overview")).click({ timeout: 10_000 });
    };

    // The title makes the store of the saves, which `putScene` writes into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await waitFor(there("title-screen"), "the title did not appear");

    // ---- The offer ----
    await open("fam-offer");
    const told = await messageOf(page, "families.offer", 60_000);
    if (told === null || !(await page.locator(told).innerText({ timeout: 10_000 })).includes("растить своих")) fail("no message tells of the offer");
    await page.screenshot({ path: resolve(SHOTS_OUT_DIR, "families-card-1280x800.png") });
    // Past its card the offer stays with the open matters of the journal.
    await openJournal(page);
    if ((await page.locator(`${id("herald-now")} [data-topic="families.offer"]`).count()) !== 1) fail("the journal does not hold the offer under what is open");
    const line = `${lineOf("families.offer")} >> nth=0`;
    // The card leads to the page where it is answered.
    await page.locator(`${line} >> button[data-testid$="-page"]`).click({ timeout: 10_000 });
    await waitFor(there("families-offer"), "the card does not lead to the offer", 10_000);
    console.log(`  the offer: "${await textOf("families-offer")}"`);
    await atSizes("offer", "families-offer");
    await page.locator(id("families-raise")).click({ timeout: 10_000 });
    if (await waitFor(`${there("families-ages")} && !(${there("families-offer")})`, "the yes changed nothing on the sheet", 20_000)) {
      console.log(`  after the yes: "${await textOf("families-ages")}"`);
      await atSizes("ages", "families-ages");
    }
    const written = await ask<number>("window.__game.savesWritten");
    if (await ask<boolean>("window.__game.paused")) await page.keyboard.press("Space");
    await waitFor(`window.__game.savesWritten > ${String(written)}`, "the town was not saved after the yes", 90_000);
    await start();
    await sheet();
    await waitFor(there("families-ages"), "after a reload the town does not raise its own", 20_000);

    // ---- In English ----
    await open("fam-offer", "EN");
    await sheet();
    await waitFor(there("families-offer"), "the sheet has no offer, in English", 10_000);
    await atSizes("offer-en", "families-offer");

    // ---- The first child and its name ----
    await open("fam-born");
    await sheet();
    if (await waitFor(there("families-name"), "the sheet does not ask for the first child's name", 10_000)) {
      await atSizes("name", "families-name");
      const chosen = await textOf("families-name-1");
      await page.locator(id("families-name-1")).click({ timeout: 10_000 });
      if (await waitFor(`${there("families-first")} && !(${there("families-name")})`, "the name was not taken", 20_000)) {
        const line = await textOf("families-first");
        console.log(`  the name: "${line}"`);
        if (!line.includes(chosen)) fail("the sheet names another child than the chosen one");
      }
      if ((await messageOf(page, "families.name", 60_000)) === null) fail("no message says the name");
    }

    // ---- A year and a half later ----
    await open("fam-raised");
    await sheet();
    await waitFor(there("families-ages"), "the raised town shows no ages", 10_000);
    console.log(`  later: "${await textOf("families-ages")}"`);
    await atSizes("later", "families-ages");
    if (await waitFor(there("families-year"), "the sheet does not say what the past year brought", 10_000)) {
      console.log(`  the past year: "${await textOf("families-year")}"`);
      await atSizes("year", "families-year");
    }
    await waitFor(there("families-first"), "the sheet does not name the first child", 10_000);

    // ---- The card of a house, the cord at the hall and the old by a garden ----
    const near = async (tile: string, zoomStep: number, aside: number, heading = 3): Promise<{ readonly x: number; readonly y: number } | null> => {
      const { tiles } = await putScene(page, game("RU"), folder, "fam-raised");
      const at = tiles[tile];
      if (at === undefined) {
        fail(`the town has no ${tile}`);
        return null;
      }
      await openScene(page, game("RU"), folder, "fam-raised", { centreX: at.x + aside, centreY: at.y + aside, zoomStep, heading });
      await sleep(2500);
      return at;
    };
    const home = await near("home", 2, 1);
    if (home !== null) {
      const on = await ask<{ x: number; y: number }>(`window.__game.tileToClient(${String(home.x)}, ${String(home.y)})`);
      await page.mouse.move(on.x, on.y);
      await page.mouse.down();
      await page.mouse.up();
      if (await waitFor(`document.querySelector('${id("inspector")} [data-value="family"]') !== null`, "the card of a house does not say who lives there", 10_000)) {
        console.log(`  a house: "${await page.locator(`${id("inspector")} [data-value="family"]`).innerText({ timeout: 10_000 })}"`);
        await atSizes("house", "inspector");
      }
    }
    // The hall of this town looks away from the usual side of the camera.
    for (const [tile, aside, heading] of [["hall", 2, 2], ["garden", 0, 3]] as const) {
      if ((await near(tile, 0, aside, heading)) === null) continue;
      if (tile === "hall" && (await ask<number>("window.__game.cordShown")) !== 1) fail("one year after the yes no cord of one length hangs at the hall");
      const file = resolve(SHOTS_OUT_DIR, `families-${tile}-1280x800.png`);
      writeFileSync(file, await page.screenshot());
      console.log(file);
    }
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
