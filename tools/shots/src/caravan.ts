// `pnpm shot --caravan`: the caravan that visits the town, in the browser (decision
// D_visiting_caravan), on the built page with real clicks and taps. The first one comes after
// the second harvest, so the walk opens three saves (tools/settler, `caravan-scenes`: ordinary
// commands in the real core, no developer command):
//
//   1. it comes: a card, a small plate, a sign over the drover; no shop opens by itself and the
//      clock runs on; the card's button opens the shop and the clock stands
//   2. a town with grain to spare: rows, limits, the warning under the reserve, "all", a number
//      typed, an arrow held; "not now" changes nothing; opened again at the plate, at the sign and at
//      the drover; the deal; the purse, the stores, the mood and the donkey after it; the same town
//      opened again from its save while the caravan stands; the granary's panel and the question
//      before it is pulled down
//   3. they leave: the plate goes, the card tells of it
//
// In two upright windows, two low ones and a full one, in both languages: the shop lies
// inside the window, nothing in it is cut, its foot is in sight, every arrow can be hit by a finger.
// Pictures in `shots-out/`: caravan-*.png. It returns the list of problems.

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { openScene } from "./playScenes.js";
import { decodePng, lumaVariance } from "./png.js";

interface Size { readonly width: number; readonly height: number }
/** The upright phone first: it is where the shop is used most. */
const SIZES: readonly Size[] = [{ width: 402, height: 874 }, { width: 360, height: 740 }, { width: 667, height: 375 }, { width: 826, height: 378 }, { width: 1280, height: 800 }];
const PHONE = SIZES[0] as Size;
const FULL = SIZES[4] as Size;
const MIN_LUMA_VARIANCE = 50;
const READY_MS = 120_000;
/** What the plate at the edge must leave free, by its mark in the page. */
const OTHERS = [
  "guide", "guide-restore", "overview", "herald-card", "herald-chip", "herald-chips", "news-line", "voice-strip", "hand-chip", "herald-bell", "build-dock", "build-tray", "inspector", "menu-button", "layer-buttons", "guide-switch", "goals", "time-control", "status", "question-tile",
] as const;
/** The least a button of the shop may measure, in CSS pixels: 44 where a finger has the room, less only in the narrowest low window. */
const FINGER = 44;
const FINGER_NARROW = 36;

interface Sell { readonly good: number; readonly price: number; readonly inStore: number; readonly eaten: number }
interface Buy { readonly ware: string; readonly price: number; readonly room: number }
interface Here { readonly stage: string; readonly walker: number; readonly store: number; readonly daysLeft: number; readonly offer: { readonly theirs: number; readonly ours: number; readonly sells: readonly Sell[]; readonly buys: readonly Buy[] } | null }
interface Facts { readonly here: Here | null; readonly treat: { readonly residents: number; readonly daysLeft: number } | null }

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const label = (size: Size): string => `${String(size.width)}x${String(size.height)}`;

export async function runCaravanWalk(): Promise<string[]> {
  const problems: string[] = [];
  const fail = (what: string): void => void problems.push(`caravan: ${what}`);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/settler", "caravan-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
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
    const units = async (row: string): Promise<number> => Number(await page.locator(id(`shop-${row}-amount`)).inputValue());
    const note = async (row: string): Promise<string> => ((await page.locator(id(`shop-${row}-note`)).count()) === 0 ? "" : textOf(`shop-${row}-note`));
    const shoot = async (name: string, wait = 500): Promise<void> => {
      await sleep(wait);
      const png = await page.screenshot();
      const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
      writeFileSync(file, png);
      console.log(file);
      if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) fail(`${name}.png is blank`);
      const keys = await ask<string>("(document.body.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(' ')");
      if (keys !== "") fail(`${name}.png shows text keys: ${keys}`);
      const holes = await ask<string>("(document.body.innerText.match(/\\{[A-Za-z0-9]+\\}/g) ?? []).join(' ')");
      if (holes !== "") fail(`${name}.png shows unfilled places: ${holes}`);
    };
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
    /** The plate touches no other panel, and nothing lies over it. */
    const apart = async (name: string, where: string): Promise<void> => {
      const hits = await ask<string[]>(`(() => {
        const one = document.querySelector('${id(name)}');
        const mine = one?.getBoundingClientRect();
        if (!mine) return ["nothing: it is not there"];
        const found = [];
        for (const other of ${JSON.stringify(OTHERS)}) for (const each of document.querySelectorAll('[data-testid="' + other + '"]')) {
          const box = each.getBoundingClientRect();
          if (box.width === 0 || box.height === 0 || getComputedStyle(each).pointerEvents === "none") continue;
          if (box.left < mine.right - 0.5 && mine.left < box.right - 0.5 && box.top < mine.bottom - 0.5 && mine.top < box.bottom - 0.5) found.push(other);
        }
        if (!one.contains(document.elementFromPoint((mine.left + mine.right) / 2, (mine.top + mine.bottom) / 2))) found.push("nothing, but something lies over it");
        return found;
      })()`);
      for (const hit of hits) fail(`${where}: ${name} covers ${hit}`);
    };
    const atSizes = async (name: string, look: (where: string, size: Size) => Promise<void>): Promise<void> => {
      for (const size of SIZES) {
        await page.setViewportSize({ ...size });
        await shoot(`caravan-${name}-${label(size)}`, 1100);
        await look(`${name} at ${label(size)}`, size);
      }
      await page.setViewportSize({ ...PHONE });
      await sleep(300);
    };
    /** The shop as a whole: inside the window, nothing cut, the foot in sight, buttons as large as a finger needs. */
    const whole = async (where: string, size: Size): Promise<void> => {
      await inside(["shop", "shop-close", "shop-later", "shop-deal", "shop-purse-ours", "shop-purse-theirs"], where);
      const cut = await ask<string>(`[...document.querySelectorAll('${id("shop")} button, ${id("shop")} li, ${id("shop")} li > span, ${id("shop")} h2, ${id("shop")} header span, ${id("shop")} footer div')].filter((one) => one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0).map((one) => one.dataset.testid ?? one.className).join(", ")`);
      if (cut !== "") fail(`${where}: cut off in the shop: ${cut}`);
      const least = size.width < 700 && size.height < 500 ? FINGER_NARROW : FINGER;
      const small = await ask<string>(`[...document.querySelectorAll('${id("shop")} button')].filter((one) => { const box = one.getBoundingClientRect(); return box.width < ${String(size.width < 380 ? FINGER_NARROW : least)} - 0.5 || box.height < ${String(FINGER)} - 0.5; }).map((one) => one.dataset.testid + " " + Math.round(one.getBoundingClientRect().width) + "x" + Math.round(one.getBoundingClientRect().height)).join(", ")`);
      if (small !== "") fail(`${where}: too small for a finger: ${small}`);
      const scrolls = await ask<number>(`(() => { const list = document.querySelector('${id("shop")} header').nextElementSibling; return list.scrollHeight - list.clientHeight; })()`);
      if (scrolls > 1) console.log(`  ${where}: ${String(scrolls)} px of the rows have to be scrolled for`);
    };
    const game = (language: "RU" | "EN" = "RU"): URL => new URL(`${server.url}?debug=1&sw=0&lang=${language}`);
    const open = async (name: string, language: "RU" | "EN" = "RU"): Promise<void> => {
      await openScene(page, game(language), folder, name);
      const error = await ask<string | null>("window.__game.error ?? null");
      if (error !== null) throw new Error(`the save "${name}" did not open: ${error}`);
      if (!(await ask<boolean>("window.__game.continued"))) throw new Error(`the save "${name}" was not loaded`);
    };
    const pause = async (): Promise<void> => {
      if (!(await paused())) await page.keyboard.press("Space");
      await waitFor("window.__game.paused", "the clock does not stand", 10_000);
    };
    const reopen = async (): Promise<void> => {
      await pause();
      await waitFor("window.__game.savedTick === window.__game.tick", "the paused town was not saved", 20_000);
      await sleep(300);
      await page.goto(game().href, { waitUntil: "load", timeout: 60_000 });
      await waitFor("window.__game && (window.__game.ready || window.__game.error)", "the town did not open again", READY_MS);
    };
    const openShop = async (): Promise<void> => {
      await click("caravan-plate");
      await shown("shop", "the shop at the plate");
    };

    // The title makes the store of the saves, which `openScene` writes into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await shown("title-screen", "the title");

    // ---- It comes ----
    await page.setViewportSize({ ...PHONE });
    await open("caravan-coming");
    await shoot("caravan-on-the-way", 0);
    if ((await page.locator(id("caravan-plate")).count()) !== 0) fail("the plate is on the screen before they stand in the town");
    // The drover on the way is a person like any other: a press tells who it is, and opens no shop.
    await pause();
    const drover = await ask<{ x: number; y: number } | null>(`(() => {
      const walker = window.__game.caravan.here?.walker;
      for (let y = 100; y < innerHeight - 150; y += 6) for (let x = 6; x < innerWidth; x += 6) {
        const hit = window.__game.personAt(x, y);
        if (hit?.kind === "walker" && hit.id === walker && document.elementFromPoint(x, y)?.id === "view") return { x, y };
      }
      return null;
    })()`);
    if (drover === null) fail("the drover is not in sight on the way in");
    else {
      await page.mouse.move(drover.x, drover.y);
      await page.mouse.down();
      await page.mouse.up();
      if (await waitFor("/Погонщик/.test(document.body.innerText)", "no panel tells who the drover is", 10_000)) await shoot("caravan-drover-402x874", 600);
      if ((await page.locator(id("shop")).count()) !== 0) fail("the shop opened before they stood");
      await page.keyboard.press("Escape");
    }
    await page.keyboard.press("Space");
    if (!(await waitFor("window.__game.caravan.here?.stage === 'standing'", "the caravan did not arrive", 90_000))) return problems;
    await shown("caravan-plate", "the plate");
    if ((await page.locator(id("shop")).count()) !== 0) fail("the shop opened by itself");
    if (await paused()) fail("the caravan stopped the clock before anybody opened its shop");
    console.log(`  it stands: ${JSON.stringify(await facts())}`);
    if (!(await waitFor("window.__game.signs().some((sign) => sign.kind === 'caravan')", "no sign stands over the caravan", 20_000))) return problems;
    await atSizes("standing", async (where) => {
      await inside(["caravan-plate"], where);
      await apart("caravan-plate", where);
    });
    await page.setViewportSize({ ...FULL });
    await sleep(400);
    const trade = page.locator(`${id("herald-card")} [data-testid$="-shop"]`);
    // An open card folds by itself after a while, perhaps between the look and the press: then it is opened again.
    let pressed = false;
    for (let attempt = 0; attempt < 3 && !pressed; attempt++) {
      if ((await trade.count()) !== 1) await page.evaluate(`document.querySelector('${id("herald-chip")}[data-topic="caravan.here"]')?.click()`);
      pressed = await trade.click({ timeout: 4_000 }).then(() => true, () => false);
    }
    if (!pressed) fail("no card of the Herald leads to the shop");
    await shown("shop", "the shop at the card");
    if (!(await paused())) fail("the clock runs under the shop");
    await page.keyboard.press("Escape");
    await gone("shop", "the shop after Escape");
    await waitFor("!window.__game.paused", "time does not run on after the shop was put away", 20_000);

    // ---- A town with grain to spare ----
    await page.setViewportSize({ ...PHONE });
    await open("caravan-rich");
    await shown("caravan-plate", "the plate of the rich town");
    await pause();
    const start = (await facts()).here?.offer;
    if (start == null) throw new Error("the rich town's caravan does not trade");
    const had = await funds();
    const [sell] = start.sells;
    if (sell === undefined) throw new Error("nothing is bought there");
    await openShop();
    console.log(`  the shop: "${await textOf("shop")}"`);
    if (!(await page.locator(id("shop-deal")).isDisabled())) fail("the deal can be closed with nothing chosen");
    await atSizes("shop-empty", whole);
    // An arrow, ten, all, back to none.
    await click("shop-barley-more");
    if ((await units("barley")) !== 1) fail(`one press gives ${String(await units("barley"))}`);
    await click("shop-barley-more-ten");
    if ((await units("barley")) !== 11) fail(`ten more give ${String(await units("barley"))}`);
    // Held down it goes on, and stops when it is let go.
    const arrow = await page.locator(id("shop-barley-more")).boundingBox();
    if (arrow !== null) {
      await page.mouse.move(arrow.x + arrow.width / 2, arrow.y + arrow.height / 2);
      await page.mouse.down();
      await sleep(1200);
      await page.mouse.up();
      const held = await units("barley");
      if (held < 14) fail(`an arrow held for more than a second gives ${String(held)}`);
      await sleep(500);
      if ((await units("barley")) !== held) fail("an arrow goes on after it was let go");
    }
    await click("shop-barley-all");
    const spare = await units("barley");
    if (sell.inStore - spare < sell.eaten) fail(`"all" sells into the bread: ${String(spare)} of ${String(sell.inStore)}, ${String(sell.eaten)} are eaten`);
    console.log(`  all: ${String(spare)}, "${await note("barley")}"`);
    // Their purse is the limit: buying fills it again.
    await click("shop-treat-more");
    await click("shop-pack_animal-more");
    await atSizes("shop-deal", whole);
    await page.locator(id("shop-barley-amount")).fill("9999");
    if (!(await page.locator(id("shop-deal")).isDisabled())) fail("more than the stores hold can be sold");
    console.log(`  9999: "${await note("barley")}"`);
    await shoot("caravan-shop-over-402x874");
    // The reserve: with the grain that is there but not to spare.
    const below = Math.min(Math.floor((start.theirs + 70) / sell.price), sell.inStore - sell.eaten + 5);
    if (below > 0 && below * sell.price <= start.theirs + 70) {
      await page.locator(id("shop-barley-amount")).fill(String(below));
      console.log(`  below the reserve (${String(below)}): "${await note("barley")}"`);
      await atSizes("shop-reserve", whole);
    }
    if ((await funds()) !== had) fail("the purse moved before the deal");
    // "Not now" forgets it all.
    await click("shop-later");
    await gone("shop", "the shop after \"not now\"");
    if ((await funds()) !== had || (await facts()).here?.offer?.sells[0]?.inStore !== sell.inStore) fail("\"not now\" changed something");
    await openShop();
    if ((await units("barley")) !== 0) fail("the shop remembers what was chosen before \"not now\"");
    // By the keyboard alone: one stop a row.
    await page.locator(id("shop-barley-amount")).focus();
    await page.keyboard.press("PageUp");
    await page.keyboard.press("ArrowRight");
    if ((await units("barley")) !== 11) fail(`Page Up and right give ${String(await units("barley"))}`);
    await page.keyboard.press("Home");
    await page.keyboard.press("End");
    if ((await units("barley")) === 0) fail("End does not choose all");
    await page.keyboard.press("Tab");
    if ((await ask<string>("document.activeElement?.dataset.testid ?? ''")) !== "shop-treat-amount") fail("Tab does not lead from a row to the next one");
    await page.keyboard.press("Escape");
    await gone("shop", "the shop after Escape on a row");
    // At the sign, and at the drover.
    const pressSign = async (): Promise<void> => {
      const sign = await ask<{ x: number; y: number; top: number } | null>("(() => { const one = window.__game.signs().find((sign) => sign.kind === 'caravan'); return one ? { x: one.x, y: one.y, top: one.top } : null; })()");
      if (sign === null) fail("the caravan has no sign");
      else {
        await page.mouse.move(sign.x, (sign.y + sign.top) / 2);
        await page.mouse.down();
        await page.mouse.up();
      }
    };
    await page.setViewportSize({ ...FULL });
    await sleep(900);
    await pressSign();
    await shown("shop", "the shop at the sign over the caravan");
    await page.keyboard.press("Escape");
    await gone("shop", "the shop after Escape");
    await page.setViewportSize({ ...PHONE });
    await sleep(500);

    // ---- The deal ----
    await openShop();
    await click("shop-barley-all");
    await click("shop-treat-all");
    await click("shop-pack_animal-more");
    if (await page.locator(id("shop-deal")).isDisabled()) {
      // Treats for everyone and a donkey were more than there is: fewer jars.
      await page.locator(id("shop-treat-amount")).fill("2");
    }
    const [sold, jars, animals] = [await units("barley"), await units("treat"), await units("pack_animal")];
    const promised = await textOf("shop-purse-ours");
    await shoot("caravan-shop-before-deal-402x874");
    const written = await ask<number>("window.__game.savesWritten");
    await click("shop-deal");
    await gone("shop", "the shop after the deal");
    await waitFor("window.__game.caravan.treat !== null", "no treat after dates were bought", 20_000);
    const buyPrice = (ware: string): number => start.buys.find((one) => one.ware === ware)?.price ?? 0;
    const wanted = had + sold * sell.price - jars * buyPrice("treat") - animals * buyPrice("pack_animal");
    console.log(`  the deal: sold ${String(sold)}, ${String(jars)} jars, ${String(animals)} donkeys; the purse ${String(had)} -> ${String(await funds())}; the foot said "${promised}"`);
    if ((await funds()) !== wanted) fail(`the purse is ${String(await funds())} after the deal, ${String(wanted)} was right`);
    if ((await facts()).here?.offer?.sells[0]?.inStore !== sell.inStore - sold) fail("the stores do not hold what is left");
    await shoot("caravan-after-deal-402x874");
    // The bought donkey in the granary's yard, and the caravan of a town that was loaded, on the side it came from.
    await page.setViewportSize({ ...FULL });
    await shoot("caravan-after-deal-1280x800", 900);
    await page.setViewportSize({ ...PHONE });
    // The town opened again while they stand.
    // A paused town keeps its tick, so the tick does not tell whether the deal is in the save: a save written after it does.
    await waitFor(`window.__game.savesWritten > ${String(written)}`, "the deal was not saved", 20_000);
    const before = await facts();
    await reopen();
    if (JSON.stringify(await facts()) !== JSON.stringify(before)) fail(`after a reload the caravan is ${JSON.stringify(await facts())}, it was ${JSON.stringify(before)}`);
    await shown("caravan-plate", "the plate of the reopened town");
    await openShop();
    await shoot("caravan-shop-again-402x874");
    await click("shop-close");
    await gone("shop", "the shop after its cross");

    // ---- In English ----
    await open("caravan-rich", "EN");
    await shown("caravan-plate", "the plate, in English");
    await pause();
    await openShop();
    await click("shop-barley-all");
    await click("shop-pack_animal-more");
    await atSizes("shop-en", whole);
    await page.keyboard.press("Escape");

    // ---- They leave ----
    await open("caravan-leaving");
    await shown("caravan-plate", "the plate on the last evening");
    if (!(await waitFor("window.__game.caravan.here?.stage !== 'standing'", "the caravan does not leave", 90_000))) return problems;
    await gone("caravan-plate", "the plate after they left");
    await waitFor("!window.__game.signs().some((sign) => sign.kind === 'caravan')", "the sign stands where nobody is any more", 2_000);
    await shoot("caravan-left-402x874", 1500);
    await page.setViewportSize({ ...FULL });
    await shoot("caravan-left-1280x800", 900);
    if (await waitFor(`[...document.querySelectorAll('${id("herald-card")}')].some((one) => /Караван/.test(one.innerText))`, "no card tells that they left", 5_000)) {
      console.log(`  left: ${(await ask<string>(`[...document.querySelectorAll('${id("herald-card")}')].map((one) => one.innerText.replace(/\\s+/g, " ")).join(" | ")`))}`);
    }
    if ((await page.locator('[data-testid$="-shop"]').count()) !== 0) fail("a card still leads to a shop that is gone");
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
