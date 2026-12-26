// `pnpm shot --own-caravan`: the caravan from the player's own first town, in the browser (decision
// D_naveth_caravan), on the built page with real clicks and taps. It calls on mission 2 from its second
// year on, so the walk opens five saves (tools/settler, `own-caravan-scenes`):
//
//   1. the first visit: the carter and two donkeys with sacks come in; a card with the line from home and the gift, whose
//      barley lies in the granaries; the shop has both sides and both purses; a town in debt cannot buy with nothing sold.
//      The note of the finished Naveth is in the store beside the saves, and the card speaks of it
//   2. a hungry town: it is visited; "what is needed", more than they brought, a purchase; the same town opened
//      again from its save in the middle of the visit
//   3. a town in debt whose 24 baskets lie at the weaver's, with no goods yard and no trading court, founded before the
//      caravan bought anything (D_naveth_buys_wares): it is told that they buy now, and sells what their purse pays for
//   4. the same town with nothing but grain, founded on the caravan's first prices (D_fair_caravan_prices): it is told of the
//      new ones, sells what it can spare, and cannot buy the same barley in one deal
//   5. the caravan from the Hollow of Imrel (D_imrel_in_mission_2): its card, its shop with ware, dates and donkeys, a sale
//   6. they leave
//
// In a full window, two upright phones and a low one, the shop in both languages. Pictures in `shots-out/`:
// own-caravan-*.png. It returns the list of problems.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { putScene, type Scene } from "./playScenes.js";
import { decodePng, lumaVariance } from "./png.js";
import { closeJournal, wordsOf } from "./heraldWords.js";

interface Size { readonly width: number; readonly height: number }
const SIZES: readonly Size[] = [{ width: 1280, height: 800 }, { width: 402, height: 874 }, { width: 360, height: 740 }, { width: 826, height: 378 }];
const FULL = SIZES[0] as Size;
const PHONE = SIZES[1] as Size;
const MIN_LUMA_VARIANCE = 50;
const READY_MS = 120_000;
/** The finished Naveth the walk puts beside the saves. */
const NOTE = { year: 4, residents: 512 };

interface Bread { readonly ware: string; readonly price: number; readonly room: number; readonly load: number; readonly need: number }
interface Facts { readonly here: { readonly stage: string; readonly walker: number; readonly offer: { readonly ours: number; readonly theirs: number; readonly sells: readonly { readonly inStore: number; readonly price: number }[]; readonly buys: readonly Bread[] } | null } | null }

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const label = (size: Size): string => `${String(size.width)}x${String(size.height)}`;

export async function runOwnCaravanWalk(): Promise<string[]> {
  const problems: string[] = [];
  const fail = (what: string): void => void problems.push(`own caravan: ${what}`);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/settler", "own-caravan-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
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
    const units = async (): Promise<number> => Number(await page.locator(id("shop-good-amount")).inputValue());
    const note = async (): Promise<string> => ((await page.locator(id("shop-good-note")).count()) === 0 ? "" : textOf("shop-good-note"));
    const shoot = async (name: string, wait = 500): Promise<void> => {
      await sleep(wait);
      const png = await page.screenshot();
      const file = resolve(SHOTS_OUT_DIR, `own-caravan-${name}.png`);
      writeFileSync(file, png);
      console.log(file);
      if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) fail(`${name} is blank`);
      const odd = await ask<string>("(document.body.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]|\\{[A-Za-z0-9]+\\}/g) ?? []).join(' ')");
      if (odd !== "") fail(`${name} shows text keys or unfilled places: ${odd}`);
    };
    /** The shop inside the window, its foot in sight, nothing cut, two sides with their rows, and both purses. */
    const whole = async (where: string, rows = "2,4"): Promise<void> => {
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
      if (sides.join() !== rows) fail(`${where}: sides and rows are ${sides.join(", ")}`);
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
    /** `told`: the lines from home the town has heard already, so that the walk knows which come next. */
    const open = async (name: string, language: "RU" | "EN" = "RU", told: readonly number[] = [], zoomStep = 1): Promise<void> => {
      const camera = (JSON.parse(readFileSync(resolve(folder, `${name}.json`), "utf8")) as Scene).envelope.ui["camera"] as object;
      await putScene(page, game(language), folder, name, { camera: { ...camera, zoomStep }, guidance: { home: { note: null, told, baskets: false } } });
      await page.evaluate(`new Promise((done, failed) => {
        const opening = indexedDB.open("rc", 1);
        opening.onerror = () => failed(opening.error);
        opening.onsuccess = () => {
          const change = opening.result.transaction(["meta"], "readwrite");
          change.objectStore("meta").put(${JSON.stringify({ m01_first_furrow: NOTE })}, "user:campaign.towns");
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
    /** The caravan's message: its card, or its line in the journal when the card has gone. */
    const card = async (): Promise<string> => {
      const said = await wordsOf(page, "caravan.here");
      if (said === null) fail("no message tells of the caravan");
      await closeJournal(page);
      return said ?? "";
    };

    // The title makes the store of the saves, which `putScene` writes into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await shown("title-screen", "the title");

    // ---- The first visit ----
    await open("own-coming", "RU", [1, 2, 3, 4, 7]);
    await shoot("on-the-way-1280x800", 0);
    if (!(await stands())) return problems;
    if ((await page.locator(id("shop")).count()) !== 0 || (await paused())) fail("the shop opened by itself, or the clock stopped");
    const first = await card();
    console.log(`  the first card: "${first}"`);
    if (!first.includes(String(NOTE.residents))) fail("the card does not speak of the finished town");
    if (!first.includes("Первый мешок")) fail("the card does not name the gift");
    await pause();
    if ((await facts()).here?.offer?.buys[0]?.load !== 40) fail(`after the gift they have ${JSON.stringify((await facts()).here?.offer)}`);
    await atSizes("gift");
    await click("caravan-plate");
    await shown("shop", "the shop at the plate");
    console.log(`  the shop: "${await textOf("shop")}"`);
    await atSizes("shop-debt", whole);
    if ((await funds()) < 0 && !(await page.locator(id("shop-good-more")).isDisabled())) fail("a town in debt can buy");
    await click("shop-later");
    await gone("shop", "the shop after \"not now\"");

    // ---- A hungry town ----
    await open("own-hungry", "RU", [2, 3, 4, 6, 7]);
    if (!(await stands())) return problems;
    const hungry = await card();
    console.log(`  the hungry town: "${hungry}"`);
    if (!hungry.includes("не хватит")) fail("the card does not say that the bread will not last");
    await pause();
    await atSizes("hungry");
    const before = (await facts()).here?.offer;
    const [bread] = before?.buys ?? [];
    if (before == null || bread === undefined) throw new Error("the caravan in the hungry town does not trade");
    console.log(`  the offer: ${JSON.stringify(before)}`);
    await click("caravan-plate");
    await shown("shop", "the shop in the hungry town");
    await click("shop-good-all");
    const all = await units();
    const wanted = Math.min(bread.need, bread.room, Math.floor(before.ours / bread.price));
    if (all !== wanted) fail(`"what is needed" gives ${String(all)}, ${String(wanted)} was right`);
    console.log(`  what is needed: ${String(all)}, "${await note()}"`);
    await atSizes("shop", whole);
    await page.locator(id("shop-good-amount")).fill("61");
    if (!(await page.locator(id("shop-deal")).isDisabled())) fail("more than they brought can be bought");
    console.log(`  61: "${await note()}"`);
    await page.locator(id("shop-good-amount")).fill("10");
    const had = await funds();
    const written = await ask<number>("window.__game.savesWritten");
    await click("shop-deal");
    await gone("shop", "the shop after the deal");
    await waitFor(`window.__game.funds === ${String(had - 10 * bread.price)}`, "the purse is not what the deal said", 20_000);
    if ((await facts()).here?.offer?.buys[0]?.load !== bread.load - 10) fail("the load did not shrink by what was bought");
    await shoot("after-deal-1280x800", 900);

    // ---- The town opened again while they stand ----
    await waitFor(`window.__game.savesWritten > ${String(written)}`, "the deal was not saved", 20_000);
    await sleep(300);
    const then = await facts();
    await start();
    // The clock runs until it is stopped, and a carter may take ware from the yard to a home meanwhile: what lies ready and what the homes lack is not compared.
    // And the houses eat: what they need may differ by a few units.
    const steady = (all: Facts): string => JSON.stringify(all, (key, value: unknown) => (["inStore", "at", "homes", "need"].includes(key) ? undefined : value));
    const need = (all: Facts): number => all.here?.offer?.buys[0]?.need ?? Number.NaN;
    const now = await facts();
    if (steady(now) !== steady(then) || !(Math.abs(need(now) - need(then)) <= 5)) fail(`after a reload the caravan is ${JSON.stringify(now)}, it was ${JSON.stringify(then)}`);
    await pause();
    await shown("caravan-plate", "the plate of the reopened town");
    // After a load the cards are lines of the Herald's log: this visit's says what its card said.
    await click("herald-bell");
    await shown("herald-log", "the Herald's log");
    const [kept, line] = [await textOf("herald-log"), /^.*?Навефа\. (.*?)\. /.exec(hungry)?.[1] ?? "?"];
    if (!kept.includes(line)) fail(`after a reload the log does not say "${line}": "${kept}"`);
    await shoot("reloaded-1280x800", 900);

    // ---- In English, and more than is needed ----
    await open("own-hungry", "EN");
    if (!(await stands())) return problems;
    console.log(`  in English: "${await card()}"`);
    await pause();
    await click("caravan-plate");
    await shown("shop", "the shop, in English");
    await click("shop-good-all");
    console.log(`  the shop: "${await textOf("shop")}"`);
    await atSizes("shop-en", whole);
    await click("shop-close");

    // ---- A town in debt, its baskets at the weaver's ----
    await open("own-debt", "RU", [2, 3, 4, 6, 7]);
    if (!(await stands())) return problems;
    const owing = await card();
    console.log(`  the town in debt: "${owing}"`);
    if (!owing.includes("в долгу") || !owing.includes("200")) fail("the card does not say that they buy from a town in debt, and for how much");
    await pause();
    await click("herald-bell");
    await shown("herald-log", "the Herald's log in the town in debt");
    if (!(await textOf("herald-log")).includes("теперь покупает корзины, посуду и лишний ячмень")) fail(`a town in progress is not told that the caravan buys now: "${await textOf("herald-log")}"`);
    if (!(await textOf("herald-log")).includes("Караван из Имрельской впадины теперь ходит и сюда")) fail("a town in progress is not told that Imrel's caravan calls now");
    await click("herald-bell");
    await gone("herald-log", "the Herald's log");
    await atSizes("debt");
    const [owed, sale] = [await funds(), (await facts()).here?.offer];
    console.log(`  the offer: ${JSON.stringify(sale)}`);
    if (owed > -300 || sale?.sells[0]?.inStore !== 24) fail(`the town in debt has ${String(owed)} rings and ${JSON.stringify(sale)}`);
    await click("caravan-plate");
    await shown("shop", "the shop in the town in debt");
    await atSizes("debt-shop", whole);
    if (await page.locator(id("shop-baskets-all")).isDisabled()) fail("a town in debt cannot sell its baskets");
    await click("shop-baskets-all");
    const price = sale?.sells[0]?.price ?? 0;
    const paid = Math.min(24, Math.floor((sale?.theirs ?? 0) / price));
    if (Number(await page.locator(id("shop-baskets-amount")).inputValue()) !== paid) fail(`"all" chooses ${await page.locator(id("shop-baskets-amount")).inputValue()} baskets, their purse pays for ${String(paid)} of 24`);
    await atSizes("debt-sold", whole);
    await click("shop-deal");
    await gone("shop", "the shop after the sale");
    await waitFor(`window.__game.funds === ${String(owed + paid * price)}`, "the debt did not shrink by what was sold", 20_000);
    await shoot("debt-after-1280x800", 900);
    await open("own-debt", "EN", [2, 3, 4, 6, 7]);
    if (!(await stands())) return problems;
    console.log(`  in English: "${await card()}"`);
    await pause();
    await click("caravan-plate");
    await shown("shop", "the shop in the town in debt, in English");
    await click("shop-baskets-all");
    await atSizes("debt-en", whole);
    await click("shop-close");

    // ---- A town in debt that has grain and nothing else ----
    await open("own-grain", "RU", [2, 3, 4, 6, 7]);
    if (!(await stands())) return problems;
    const grain = await card();
    console.log(`  the town with grain alone: "${grain}"`);
    if (!grain.includes("в долгу") || !grain.includes("ячмень они купят")) fail("the card does not say that they buy barley from a town in debt");
    await pause();
    await click("herald-bell");
    await shown("herald-log", "the Herald's log in the town with grain alone");
    if (((await textOf("herald-log")).match(/теперь платит больше/g) ?? []).length !== 1) fail(`the new prices are not told once: "${await textOf("herald-log")}"`);
    await click("herald-bell");
    await gone("herald-log", "the Herald's log");
    await atSizes("grain");
    const [due, stock] = [await funds(), (await facts()).here?.offer];
    console.log(`  the offer: ${JSON.stringify(stock)}`);
    if (stock?.sells.map((row) => row.price).join() !== "7,8,3" || stock.theirs !== 200) fail(`the town was not given the prices of today: ${JSON.stringify(stock)}`);
    await click("caravan-plate");
    await shown("shop", "the shop in the town with grain alone");
    await atSizes("grain-shop", whole);
    await click("shop-barley-all");
    const sacks = Number(await page.locator(id("shop-barley-amount")).inputValue());
    if (sacks !== 66) fail(`"all" chooses ${String(sacks)} of barley, their purse pays for 66`);
    if (!(await page.locator(id("shop-good-more")).isDisabled()) || !(await note()).includes("сейчас продаём")) fail(`barley can be sold and bought at once: "${await note()}"`);
    for (const size of SIZES.slice(1, 3)) {
      await page.setViewportSize({ ...size });
      await ask(`document.querySelector('${id("shop-row-barley")}').scrollIntoView({ block: "center" })`);
      await shoot(`grain-row-${label(size)}`, 900);
      await ask(`document.querySelector('${id("shop-row-good")}').scrollIntoView({ block: "center" })`);
      await shoot(`grain-shut-${label(size)}`, 300);
    }
    await page.setViewportSize({ ...FULL });
    await atSizes("grain-sold", whole);
    await page.locator(id("shop-good-amount")).fill("2");
    if (!(await page.locator(id("shop-deal")).isDisabled())) fail("a deal that sells and buys barley can be closed");
    await page.locator(id("shop-good-amount")).fill("0");
    await click("shop-deal");
    await gone("shop", "the shop after the grain was sold");
    await waitFor(`window.__game.funds === ${String(due + sacks * 3)}`, "the debt did not shrink by the grain that was sold", 20_000);
    await shoot("grain-after-1280x800", 900);
    await open("own-grain", "EN", [2, 3, 4, 6, 7]);
    if (!(await stands())) return problems;
    console.log(`  in English: "${await card()}"`);
    await pause();
    await click("caravan-plate");
    await shown("shop", "the shop in the town with grain alone, in English");
    await click("shop-barley-all");
    await atSizes("grain-en", whole);
    await click("shop-close");

    // ---- The caravan from the Hollow of Imrel ----
    await open("own-imrel");
    if (!(await stands())) return problems;
    const imrel = await card();
    console.log(`  the caravan from the Hollow of Imrel: "${imrel}"`);
    if (!imrel.includes("Имрельской впадины") || !imrel.includes("финики")) fail("the card does not say who came and what they brought");
    await pause();
    await atSizes("imrel");
    await click("caravan-plate");
    await shown("shop", "the shop of Imrel's caravan");
    /** Three goods of ours, dates and donkeys of theirs. */
    const wide = (where: string): Promise<void> => whole(where, "2,5");
    await atSizes("imrel-shop", wide);
    const [purse, theirs] = [await funds(), (await facts()).here?.offer];
    console.log(`  the offer: ${JSON.stringify(theirs)}`);
    if (theirs?.sells.map((row) => row.price).join() !== "9,7,3" || theirs.theirs !== 200) fail(`Imrel's caravan has other terms: ${JSON.stringify(theirs)}`);
    await page.locator(id("shop-baskets-amount")).fill("1");
    await click("shop-deal");
    await gone("shop", "the shop after the sale to Imrel's caravan");
    await waitFor(`window.__game.funds === ${String(purse + 7)}`, "the basket was not paid for", 20_000);
    await open("own-imrel", "EN");
    if (!(await stands())) return problems;
    console.log(`  in English: "${await card()}"`);
    await pause();
    await click("caravan-plate");
    await shown("shop", "the shop of Imrel's caravan, in English");
    await atSizes("imrel-en", wide);
    await click("shop-close");

    // ---- They leave ----
    // First from near: the carter in their hat and two donkeys with sacks, by the granary.
    await open("own-leaving", "RU", [], 0);
    await pause();
    await shoot("near-1280x800", 900);
    await page.setViewportSize({ ...PHONE });
    await open("own-leaving");
    await shown("caravan-plate", "the plate on the last evening");
    if (!(await waitFor("window.__game.caravan.here?.stage !== 'standing'", "the caravan does not leave", 90_000))) return problems;
    await gone("caravan-plate", "the plate after they left");
    await shoot("left-402x874", 1200);
    await page.setViewportSize({ ...FULL });
    await shoot("left-1280x800", 900);
    // Plain news has one line, which later news takes over: the Herald's log keeps it.
    await click("herald-bell");
    await shown("herald-log", "the Herald's log after they left");
    if (!(await textOf("herald-log")).includes("Караван ушёл домой, в Навеф")) fail(`the log does not tell that they went home: "${await textOf("herald-log")}"`);
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
