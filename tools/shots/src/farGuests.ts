// `pnpm shot --far-guests`: the guests from far lands in a town of mission 2, in the browser (decision
// D_far_guests), on the built page with real clicks and taps. The saves come from tools/settler, `far-guests-scenes`:
//
//   1. the Ilmeshta arrive: a card, the plate and no window by itself; the window at every size; lamps for the doors,
//      what is said afterwards, the mood, the Almanac's page, a reload
//   2. the Dorruvan: the window names the place of the sapling, which then stands there; in English as well
//   3. the Berrolum: "let them rest" closes the window and nothing is done; one may come back and choose
//   4. guests leave: the plate goes, the log tells of it
//
// In a full window, two upright phones and a low one. Pictures in `shots-out/`: far-guests-*.png. It returns the
// list of problems.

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
/** The least a finger needs, in CSS pixels. */
const FINGER = 44;

interface Facts {
  readonly here: { readonly stage: string; readonly answered: number; readonly visits: number } | null;
  readonly gift: { readonly gift: string; readonly amount: number; readonly daysLeft: number } | null;
  readonly saplings: readonly { readonly building: number }[];
}

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const label = (size: Size): string => `${String(size.width)}x${String(size.height)}`;

export async function runFarGuestsWalk(): Promise<string[]> {
  const problems: string[] = [];
  const fail = (what: string): void => void problems.push(`far guests: ${what}`);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/settler", "far-guests-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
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
    const facts = (): Promise<Facts> => ask<Facts>("JSON.parse(JSON.stringify(window.__game.guests))");
    const paused = (): Promise<boolean> => ask<boolean>("window.__game.paused");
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
    const words = (text: string): string => text.replace(/\s+/g, " ").trim();
    const textOf = async (name: string): Promise<string> => words(await page.locator(id(name)).innerText({ timeout: 10_000 }));
    const shoot = async (name: string, wait = 500): Promise<void> => {
      await sleep(wait);
      const png = await page.screenshot();
      const file = resolve(SHOTS_OUT_DIR, `far-guests-${name}.png`);
      writeFileSync(file, png);
      console.log(file);
      if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) fail(`${name} is blank`);
      const odd = await ask<string>("(document.body.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]|\\{[A-Za-z0-9]+\\}/g) ?? []).join(' ')");
      if (odd !== "") fail(`${name} shows text keys or unfilled places: ${odd}`);
    };
    /** Their window inside the view, its foot in sight, nothing cut; every button is large enough for a finger. */
    const whole = async (where: string): Promise<void> => {
      const bad = await ask<string>(`(() => {
        const sheet = document.querySelector('${id("guests")}');
        if (sheet === null) return "the window is not there";
        const out = [];
        const inside = (one, name) => {
          const box = one.getBoundingClientRect();
          if (box.left < -0.5 || box.top < -0.5 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5) out.push(name + " leaves the view");
        };
        inside(sheet, "the window");
        for (const button of sheet.querySelectorAll("button")) {
          inside(button, button.dataset.testid);
          const box = button.getBoundingClientRect();
          if (box.height < ${String(FINGER)} - 0.5 || box.width < ${String(FINGER)} - 0.5) out.push(button.dataset.testid + " is " + Math.round(box.width) + "x" + Math.round(box.height));
        }
        for (const one of sheet.querySelectorAll("h2, p, button, button > span")) if (one.scrollWidth > one.clientWidth + 1 && getComputedStyle(one).display !== "inline") out.push("cut off: " + one.textContent.slice(0, 40));
        return out.join("; ");
      })()`);
      if (bad !== "") fail(`${where}: ${bad}`);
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
    const open = async (name: string, language: "RU" | "EN" = "RU", zoomStep = 1): Promise<void> => {
      const camera = (JSON.parse(readFileSync(resolve(folder, `${name}.json`), "utf8")) as Scene).envelope.ui["camera"] as object;
      await putScene(page, game(language), folder, name, { camera: { ...camera, zoomStep } });
      await start(language);
    };
    const pause = async (): Promise<void> => {
      if (!(await paused())) await page.keyboard.press("Space");
      await waitFor("window.__game.paused", "the clock does not stand", 10_000);
    };
    /** A message of the Herald: its card, or its line in the journal when the card has gone. */
    const card = async (topic: string): Promise<string> => {
      const said = await wordsOf(page, topic);
      if (said === null) fail(`no message "${topic}"`);
      await closeJournal(page);
      return said ?? "";
    };
    const openWindow = async (what: string): Promise<void> => {
      await click("guests-plate");
      await shown("guests", what);
      if (!(await paused())) fail(`${what}: the clock runs while it is open`);
    };
    const choose = async (row: 0 | 1, what: string): Promise<void> => {
      await click(`guests-choice-${String(row)}`);
      await waitFor(`window.__game.guests.here?.answered === ${String(row)}`, `${what} was not chosen`);
      await waitFor(`document.querySelector('${id("guests")}')?.dataset.state === "answered"`, `${what}: nothing is said afterwards`);
      console.log(`  afterwards: "${await textOf("guests")}"`);
    };
    /** The pages of the Almanac on the guests, by their entry ids. */
    const bookPages = async (people: string): Promise<void> => {
      await click("book-button");
      await shown("ref-book", "the Almanac");
      if ((await page.locator(id("book-section")).count()) > 0) await page.locator(`${id("book-section")}[data-section="treasury"]`).click({ timeout: 10_000 });
      await sleep(300);
      const pages = await ask<string[]>(`[...document.querySelectorAll('${id("book-entry")}')].map((one) => one.dataset.entry ?? "").filter((one) => one.startsWith("treasury.guests"))`);
      if (!pages.includes("treasury.guests") || !pages.includes(`treasury.guests.${people}`)) fail(`the Almanac has the pages ${pages.join(", ")}`);
      await ask(`document.querySelector('${id("book-entry")}[data-entry="treasury.guests"]')?.scrollIntoView({ block: "start" })`);
      console.log(`  the Almanac: "${words(await page.locator(`${id("book-entry")}[data-entry="treasury.guests.${people}"]`).innerText({ timeout: 10_000 }))}"`);
      await shoot(`book-${people}-1280x800`);
      await click("book-close");
    };

    // The title makes the store of the saves, which `putScene` writes into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await shown("title-screen", "the title");

    // ---- The Ilmeshta ----
    await open("guests-ilmeshta-coming", "RU", 0);
    await shoot("ilmeshta-coming-1280x800", 0);
    if (!(await waitFor("window.__game.guests.here?.stage === 'standing'", "the guests did not arrive", 90_000))) return problems;
    if ((await page.locator(id("guests")).count()) !== 0 || (await paused())) fail("their window opened by itself, or the clock stopped");
    console.log(`  the card: "${await card("guests.here")}"`);
    await pause();
    await atSizes("ilmeshta-here");
    await page.setViewportSize({ ...PHONE });
    // On an upright phone the news line leads to them while the first steps still stand over the map.
    if ((await page.locator(id("news-open")).count()) > 0) {
      await click("news-open");
      await click("herald-show-guests");
    } else {
      // Their card has had its time: the journal has the same link.
      await click("herald-bell");
      await click("herald-line-show-guests");
    }
    await shown("guests", "their window from the card");
    if (!(await paused())) fail("the clock runs while their window is open");
    console.log(`  the window: "${await textOf("guests")}"`);
    await atSizes("ilmeshta-window", whole);
    await choose(1, "lamps for the doors");
    await atSizes("ilmeshta-after", whole);
    await click("guests-thanks");
    await gone("guests", "the window after the thanks");
    const lamps = (await facts()).gift;
    if (lamps?.gift !== "mood" || lamps.amount !== 5) fail(`the lamps are ${JSON.stringify(lamps)}`);
    await bookPages("ilmeshta");
    await waitFor("window.__game.savesWritten > 0", "nothing was saved", 20_000);
    await sleep(500);
    await start();
    if ((await facts()).here?.answered !== 1) fail("after a reload the choice is forgotten");

    // ---- The Dorruvan ----
    await open("guests-dorruvan-standing", "EN");
    await pause();
    await openWindow("their window, in English");
    console.log(`  in English: "${await textOf("guests")}"`);
    await atSizes("dorruvan-window-en", whole);
    await click("guests-close");
    await open("guests-dorruvan-standing", "RU", 0);
    await pause();
    await openWindow("their window");
    await atSizes("dorruvan-window", whole);
    await choose(0, "the sapling");
    if ((await facts()).saplings.length !== 1) fail("no sapling was planted");
    await page.keyboard.press("Escape");
    await gone("guests", "the window after Escape");
    await shoot("dorruvan-sapling-1280x800", 900);

    // ---- The Berrolum ----
    await open("guests-berrolum-standing", "RU", 0);
    await pause();
    await openWindow("their window");
    await atSizes("berrolum-window", whole);
    await click("guests-rest");
    await gone("guests", "the window after letting them rest");
    const rested = await facts();
    if (rested.here?.answered !== -1 || rested.gift !== null) fail("letting them rest did something");
    await shoot("berrolum-here-1280x800");
    await openWindow("their window a second time");
    await choose(0, "the advice");
    if ((await facts()).gift?.gift !== "harvest") fail("the advice is not kept");
    await shoot("berrolum-after-1280x800");
    await click("guests-thanks");

    // ---- They leave ----
    await open("guests-dorruvan-leaving");
    await shown("guests-plate", "the plate on the last evening");
    if (!(await waitFor("window.__game.guests.here?.stage !== 'standing'", "the guests do not leave", 90_000))) return problems;
    await gone("guests-plate", "the plate after they left");
    await shoot("left-1280x800", 1200);
    await click("herald-bell");
    await shown("herald-log", "the Herald's log after they left");
    if (!(await textOf("herald-log")).includes("Дорруваны ушли дальше")) fail(`the log does not tell that they left: "${await textOf("herald-log")}"`);
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
