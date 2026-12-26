// `pnpm shot --later-caravan`: the caravan from the player's second town at the finished first one, in the browser
// (decision D_soku_bend_caravan), on the built page with real clicks and taps. The saves are towns of mission 1 that
// were won (tools/settler, `later-caravan-scenes`); what is won stands beside them in the store, as the game notes it:
//
//   1. a town whose steward had moved on, opened with mission 2 not won: everything is as it was
//   2. the same town with mission 2 won: it is governed again, a card tells of the road, the Almanac has two pages,
//      and the caravan comes without waiting for its month
//   3. the letter of the victory still open: nobody is admitted before it is answered
//   4. a visit to a town with barley to spare: the card with the line from there, the shop, a deal, a reload
//   5. they leave
//
// In a full window, an upright phone and a low one, the shop in both languages. Pictures in `shots-out/`:
// later-caravan-*.png. It returns the list of problems.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { putScene, type Scene } from "./playScenes.js";
import { decodePng, lumaVariance } from "./png.js";

interface Size { readonly width: number; readonly height: number }
const SIZES: readonly Size[] = [{ width: 1280, height: 800 }, { width: 402, height: 874 }, { width: 826, height: 378 }];
const FULL = SIZES[0] as Size;
const MIN_LUMA_VARIANCE = 50;
const READY_MS = 120_000;
/** The finished Soku Bend the walk puts beside the saves. */
const NOTE = { year: 6, residents: 731 };
const [FIRST, SECOND] = ["m01_first_furrow", "m02_clay_and_reed"] as const;

interface Offer { readonly theirs: number; readonly ours: number; readonly sells: readonly { readonly price: number; readonly inStore: number }[]; readonly buys: readonly { readonly ware: string; readonly price: number; readonly room: number }[] }
interface Facts { readonly here: { readonly stage: string; readonly walker: number; readonly offer: Offer | null } | null; readonly callers: readonly { readonly months: readonly number[] }[] }

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const label = (size: Size): string => `${String(size.width)}x${String(size.height)}`;

export async function runLaterCaravanWalk(): Promise<string[]> {
  const problems: string[] = [];
  const fail = (what: string): void => void problems.push(`later caravan: ${what}`);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/settler", "later-caravan-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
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
    const facts = (): Promise<Facts> => ask<Facts>("JSON.parse(JSON.stringify(window.__game.caravan))");
    const paused = (): Promise<boolean> => ask<boolean>("window.__game.paused");
    const status = (): Promise<string> => ask<string>("window.__game.missionStatus");
    const funds = (): Promise<number> => ask<number>("window.__game.funds");
    const waitFor = async (expression: string, what: string, timeout = 60_000): Promise<boolean> => {
      try {
        await page.waitForFunction(expression, undefined, { timeout, polling: 50 });
        return true;
      } catch {
        fail(what);
        return false;
      }
    };
    const shown = (name: string, what: string): Promise<boolean> => waitFor(`document.querySelector('${id(name)}') !== null`, `${what} did not appear`);
    const gone = (name: string, what: string): Promise<boolean> => waitFor(`document.querySelector('${id(name)}') === null`, `${what} did not go`);
    const click = (name: string): Promise<void> => page.locator(id(name)).click({ timeout: 30_000 });
    const textOf = async (name: string): Promise<string> => (await page.locator(id(name)).innerText({ timeout: 10_000 })).replace(/\s+/g, " ").trim();
    const shoot = async (name: string, wait = 500): Promise<void> => {
      await sleep(wait);
      const png = await page.screenshot();
      const file = resolve(SHOTS_OUT_DIR, `later-caravan-${name}.png`);
      writeFileSync(file, png);
      console.log(file);
      if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) fail(`${name} is blank`);
      const odd = await ask<string>("(document.body.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]|\\{[A-Za-z0-9]+\\}/g) ?? []).join(' ')");
      if (odd !== "") fail(`${name} shows text keys or unfilled places: ${odd}`);
    };
    /** The shop inside the window, its foot in sight, nothing cut, two sides with one row each, and both purses. */
    const whole = async (where: string): Promise<void> => {
      for (const name of ["shop", "shop-close", "shop-later", "shop-deal", "shop-purse-ours", "shop-purse-theirs"]) {
        const bad = await ask<string>(`(() => {
          const one = document.querySelector('${id(name)}');
          if (one === null) return "is not there";
          const box = one.getBoundingClientRect();
          return box.left < -0.5 || box.top < -0.5 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5 ? "leaves the window" : "";
        })()`);
        if (bad !== "") fail(`${where}: ${name} ${bad}`);
      }
      const cut = await ask<string>(`[...document.querySelectorAll('${id("shop")} button, ${id("shop")} li, ${id("shop")} li > span, ${id("shop")} h2, ${id("shop")} header span, ${id("shop")} footer div')].filter((one) => one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0).map((one) => one.dataset.testid ?? one.className).join(", ")`);
      if (cut !== "") fail(`${where}: cut off in the shop: ${cut}`);
      const sides = await ask<number[]>(`[document.querySelectorAll('${id("shop")} h3').length, document.querySelectorAll('${id("shop")} li').length]`);
      if (sides.join() !== "2,2") fail(`${where}: sides and rows are ${sides.join(", ")}`);
    };
    const atSizes = async (name: string, look: (where: string) => Promise<void> = () => Promise.resolve()): Promise<void> => {
      for (const size of SIZES) {
        await page.setViewportSize({ ...size });
        await shoot(`${name}-${label(size)}`, 900);
        await look(`${name} at ${label(size)}`);
      }
      await page.setViewportSize({ ...FULL });
      await sleep(300);
    };
    const game = (language: "RU" | "EN" = "RU"): URL => new URL(`${server.url}?debug=1&sw=0&lang=${language}`);
    const start = async (language: "RU" | "EN" = "RU"): Promise<void> => {
      await page.goto(game(language).href, { waitUntil: "load", timeout: 60_000 });
      await waitFor("window.__game && (window.__game.ready || window.__game.error)", "the town did not open", READY_MS);
      const error = await ask<string | null>("window.__game.error ?? null");
      if (error !== null) throw new Error(`the save did not open: ${error}`);
      if (!(await ask<boolean>("window.__game.continued"))) throw new Error("the save was not loaded");
    };
    /** `won`: the missions the store beside the saves holds as won. `told`: the lines the town has heard already, so that the walk knows which come next. */
    const open = async (name: string, won: readonly string[], language: "RU" | "EN" = "RU", told: readonly number[] = [], zoomStep = 1): Promise<void> => {
      const camera = (JSON.parse(readFileSync(resolve(folder, `${name}.json`), "utf8")) as Scene).envelope.ui["camera"] as object;
      await putScene(page, game(language), folder, name, { camera: { ...camera, zoomStep }, guidance: { home: { note: null, told, baskets: false } } });
      await page.evaluate(`new Promise((done, failed) => {
        const opening = indexedDB.open("rc", 1);
        opening.onerror = () => failed(opening.error);
        opening.onsuccess = () => {
          const change = opening.result.transaction(["meta"], "readwrite");
          change.objectStore("meta").put(${JSON.stringify(won)}, "user:campaign.won");
          if (${String(won.includes(SECOND))}) change.objectStore("meta").put(${JSON.stringify({ [SECOND]: NOTE })}, "user:campaign.towns");
          change.oncomplete = () => { opening.result.close(); done(true); };
          change.onabort = () => failed(change.error);
        };
      })`);
      await start(language);
    };
    const pause = async (): Promise<void> => {
      if (!(await paused())) await page.keyboard.press("Space");
      await waitFor("window.__game.paused", "the clock does not stand", 10_000);
    };
    const stands = (): Promise<boolean> => waitFor("window.__game.caravan.here?.stage === 'standing'", "the caravan did not arrive", 90_000);
    /** A card of the Herald, opened again when it has folded. */
    const card = async (topic: string): Promise<string> => {
      // It may be a chip behind graver news, now or in a moment: pressed until the card lies open.
      await waitFor(`(() => {
        if (document.querySelector('${id("herald-card")}[data-topic="${topic}"]') !== null) return true;
        document.querySelector('${id("herald-chip")}[data-topic="${topic}"]')?.click();
        return false;
      })()`, `no card "${topic}"`, 30_000);
      return (await page.locator(`${id("herald-card")}[data-topic="${topic}"]`).innerText({ timeout: 10_000 })).replace(/\s+/g, " ").trim();
    };
    const callers = async (): Promise<string> => (await facts()).callers.map(({ months }) => months.join("+")).join(" ");
    /** The pages of the Almanac on the caravans, by their entry ids. */
    const bookPages = async (picture: string | null): Promise<string[]> => {
      await click("book-button");
      await shown("ref-book", "the Almanac");
      if ((await page.locator(id("book-section")).count()) > 0) await page.locator(`${id("book-section")}[data-section="treasury"]`).click({ timeout: 10_000 });
      await sleep(300);
      const pages = await ask<string[]>(`[...document.querySelectorAll('${id("book-entry")}')].map((one) => one.dataset.entry ?? "").filter((one) => one.startsWith("treasury.caravan"))`);
      if (picture !== null) {
        await ask(`document.querySelector('${id("book-entry")}[data-entry="treasury.caravan.soku_carter"]')?.scrollIntoView({ block: "start" })`);
        console.log(`  the Almanac: "${(await page.locator(`${id("book-entry")}[data-entry="treasury.caravan.soku_carter"]`).innerText({ timeout: 10_000 })).replace(/\s+/g, " ").trim()}"`);
        await shoot(picture);
      }
      await click("book-close");
      return pages;
    };

    // The title makes the store of the saves, which `putScene` writes into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await shown("title-screen", "the title");

    // ---- Mission 2 is not won: the town is as it was left ----
    await open("later-moved-on", [FIRST]);
    await waitFor("window.__game.tick > 0 && !window.__game.paused", "the town does not run");
    await sleep(3000);
    if ((await status()) !== "movedOn" || (await callers()) !== "8+4") fail(`without the second victory the town is ${await status()} with callers ${await callers()}`);
    if ((await page.locator(`[data-topic="caravan.road"]`).count()) !== 0) fail("the road is told of before it is there");
    const before = await bookPages(null);
    if (before.join() !== "treasury.caravan") fail(`the Almanac has the pages ${before.join(", ")} before anybody is admitted`);

    // ---- It is won: back in the town that was left ----
    await open("later-moved-on", [FIRST, SECOND], "RU", [11, 12, 13, 14, 15, 17]);
    await waitFor("window.__game.missionStatus === 'governing'", "the town is not governed again");
    const road = await card("caravan.road");
    console.log(`  the road: "${road}"`);
    if (!road.includes("Росток") || !road.includes("Ток")) fail("the card does not name the two months");
    if ((await callers()) !== "8 4") fail(`the callers and their months are ${await callers()}`);
    await atSizes("road");
    const pages = await bookPages("book-1280x800");
    if (pages.join() !== "treasury.caravan,treasury.caravan.soku_carter") fail(`the Almanac has the pages ${pages.join(", ")}`);
    if (!(await stands())) return problems;
    if ((await page.locator(id("shop")).count()) !== 0 || (await paused())) fail("the shop opened by itself, or the clock stopped");
    const first = await card("caravan.here");
    console.log(`  the first visit: "${first}"`);
    if (!first.includes(String(NOTE.residents))) fail("the card does not speak of the finished town");
    await pause();
    await atSizes("first-visit");

    // ---- The same, held upright from the first moment: the road has the one line for news, and a press shows the whole of it ----
    await page.setViewportSize({ width: 402, height: 874 });
    await open("later-moved-on", [FIRST, SECOND]);
    await page.locator(`${id("news-line")}[data-topic="caravan.road"] ${id("news-open")}`).click({ timeout: 20_000 });
    if (!(await card("caravan.road")).includes("Росток")) fail("upright, the card does not tell of the road");
    await shoot("road-upright-402x874");
    await page.setViewportSize({ ...FULL });

    // ---- The letter of the victory lies open ----
    await open("later-won", [FIRST, SECOND]);
    await shown("victory-card", "the letter of the victory");
    if ((await status()) !== "won" || (await callers()) !== "8+4") fail(`under the letter the town is ${await status()} with callers ${await callers()}`);
    await click("victory-stay");
    await waitFor("window.__game.caravan.callers.length === 2", "nobody is admitted after the answer");
    await card("caravan.road");
    await shoot("after-the-letter-1280x800");

    // ---- On the way, from near ----
    await open("later-coming", [FIRST, SECOND], "RU", [], 0);
    await shoot("near-1280x800", 0);

    // ---- A town with barley to spare ----
    await open("later-standing", [FIRST, SECOND]);
    await pause();
    const start0 = (await facts()).here?.offer;
    const [sell, ware] = [start0?.sells[0], start0?.buys[0]];
    if (start0 == null || sell === undefined || ware === undefined) throw new Error("the caravan does not trade");
    console.log(`  the offer: ${JSON.stringify(start0)}`);
    await click("caravan-plate");
    await shown("shop", "the shop");
    await click("shop-barley-all");
    await page.locator(id("shop-treat-amount")).fill("2");
    const units = Number(await page.locator(id("shop-barley-amount")).inputValue());
    console.log(`  the shop: "${await textOf("shop")}"`);
    if (sell.price !== 4 || start0.theirs !== 150 || units < 1) fail(`they buy ${String(units)} at ${String(sell.price)} with ${String(start0.theirs)}`);
    await atSizes("shop", whole);
    const had = await funds();
    const written = await ask<number>("window.__game.savesWritten");
    await click("shop-deal");
    await gone("shop", "the shop after the deal");
    await waitFor(`window.__game.funds === ${String(had + units * sell.price - 2 * ware.price)}`, "the purse is not what the deal said", 20_000);
    await waitFor("window.__game.caravan.treat !== null", "the pottery did not go round the houses");
    console.log(`  after the deal: "${await card("caravan.traded")}"`);
    await shoot("after-deal-1280x800", 900);
    await waitFor(`window.__game.savesWritten > ${String(written)}`, "the deal was not saved", 20_000);
    await sleep(300);
    const then = JSON.stringify(await facts());
    await start();
    // What is won is read again: nobody is admitted twice.
    await sleep(1000);
    if (JSON.stringify(await facts()) !== then) fail(`after a reload the caravan is ${JSON.stringify(await facts())}, it was ${then}`);

    // ---- In English ----
    await open("later-standing", [FIRST, SECOND], "EN");
    await pause();
    await click("caravan-plate");
    await shown("shop", "the shop, in English");
    await click("shop-treat-all");
    console.log(`  in English: "${await textOf("shop")}"`);
    await atSizes("shop-en", whole);
    await click("shop-close");

    // ---- They leave ----
    await open("later-leaving", [FIRST, SECOND]);
    await shown("caravan-plate", "the plate on the last evening");
    if (!(await waitFor("window.__game.caravan.here?.stage !== 'standing'", "the caravan does not leave", 90_000))) return problems;
    await gone("caravan-plate", "the plate after they left");
    await shoot("left-1280x800", 1200);
    await click("herald-bell");
    await shown("herald-log", "the Herald's log after they left");
    if (!(await textOf("herald-log")).includes("Караван ушёл домой, на Излучину Соку")) fail(`the log does not tell that they went home: "${await textOf("herald-log")}"`);
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
