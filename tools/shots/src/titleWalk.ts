// The title and its picture on the built page (`pnpm shot --title`; also a part of
// `pnpm shot --game`): the four sizes the title is composed for, the picture that stays under
// the saves list and the "waking" card, and what stands in when WebGL is taken away or was
// never there.
//
//   title-1728x1000.png, title-1280x800.png, title-826x378.png, title-402x874.png
//                          the title with "Continue", its picture painted once
//   title-living.png       the picture of the WebGL renderer
//   title-saves.png        the saves list over the same picture
//   title-waking.png       the card that a town is waking, over the same picture
//   title-lost.png         after the browser took the WebGL context away
//   title-no-webgl.png     in a browser that gives none, without a save
//
// Times are printed, not judged: this browser draws without a graphics card.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic, type BrowserContext, type BrowserPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { decodePng, lumaVariance } from "./png.js";

const SIZES = [
  { width: 1728, height: 1000 },
  { width: 1280, height: 800 },
  { width: 826, height: 378 },
  { width: 402, height: 874 },
] as const;
const MIN_LUMA_VARIANCE = 50;
const READY_MS = 120_000;
const PICTURE = '[data-testid="title-picture"]';
/** The part of the window that sun, river, boat and town share, as shares of its sides: words and menu keep out. */
const VALLEY = { wide: { left: 0.46, top: 0, right: 1, bottom: 0.9 }, tall: { left: 0, top: 0.34, right: 1, bottom: 0.64 } } as const;

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
/** The picture's element in the page. */
const HOST = `document.querySelector('${PICTURE}')`;
const DRAWN = `${HOST}?.dataset.shown === "yes"`;

interface Box { readonly name: string; readonly x: number; readonly y: number; readonly right: number; readonly bottom: number }

export async function runTitleWalk(): Promise<string[]> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const problems: string[] = [];
  const server = await serveStatic(WEB_BUILD_DIR);
  const browser = await launchBrowser({ gpu: false, headed: false, channel: null });
  const newPage = async (context: BrowserContext): Promise<BrowserPage> => {
    const page = await context.newPage();
    page.on("pageerror", (error) => problems.push(`title: page error: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(`title: console error: ${message.text()}`);
    });
    return page;
  };
  const waitFor = async (page: BrowserPage, expression: string, what: string, timeout = 60_000): Promise<boolean> => {
    try {
      await page.waitForFunction(expression, undefined, { timeout });
      return true;
    } catch {
      problems.push(`title: ${what}`);
      return false;
    }
  };
  const shoot = async (page: BrowserPage, name: string): Promise<void> => {
    await sleep(900); // the picture comes up in 700 ms
    const png = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS });
    const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
    writeFileSync(file, png);
    console.log(file);
    if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) problems.push(`title: ${name}.png is blank`);
  };
  const way = (page: BrowserPage): Promise<unknown> => page.evaluate(`${HOST}?.dataset.way`);
  const open = async (page: BrowserPage, query: string, what: string): Promise<void> => {
    await page.goto(`${server.url}?title=1&sw=0&${query}`, { waitUntil: "load", timeout: 60_000 });
    await waitFor(page, `document.querySelector('${id("title-screen")}') !== null`, `${what}: no title`);
    await waitFor(page, DRAWN, `${what}: no picture`);
    console.log(`  ${what}: ${String(await way(page))}, drawn ${String(Math.round((await page.evaluate("performance.getEntriesByName('title-picture')[0]?.startTime ?? -1")) as number))} ms after the page began`);
  };

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await newPage(context);
    const click = (name: string): Promise<void> => page.locator(id(name)).click({ timeout: 30_000 });

    // ---- A town to continue ----
    await page.goto(`${server.url}?new=1&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await waitFor(page, "window.__game?.ready === true", "the town for the title's save did not start", READY_MS);
    await click("letter-begin");
    await page.keyboard.press("Control+KeyS");
    await waitFor(page, `document.querySelector('${id("save-notice")}') !== null`, "the town for the title was not saved");

    // ---- The four sizes ----
    for (const { width, height } of SIZES) {
      const name = `title-${String(width)}x${String(height)}`;
      await page.setViewportSize({ width, height });
      await open(page, "picture=still", name);
      if ((await way(page)) !== "painted") problems.push(`${name}: picture=still gave the way "${String(await way(page))}"`);
      const boxes = (await page.evaluate(`[...document.querySelectorAll('${id("title-screen")} :is(h1, header p, nav button)')].map((element) => { const r = element.getBoundingClientRect(); return { name: element.dataset.testid ?? element.tagName, x: r.x, y: r.y, right: r.right, bottom: r.bottom }; })`)) as Box[];
      if (boxes.length !== 5) problems.push(`${name}: ${String(boxes.length)} of the name, the line and three buttons`);
      const free = width < 500 ? VALLEY.tall : VALLEY.wide;
      for (const box of boxes) {
        if (box.x < 0 || box.y < 0 || box.right > width || box.bottom > height) problems.push(`${name}: "${box.name}" leaves the window`);
        if (box.right > free.left * width && box.x < free.right * width && box.bottom > free.top * height && box.y < free.bottom * height) problems.push(`${name}: "${box.name}" lies over the town`);
      }
      await shoot(page, name);
    }

    // ---- One picture from the title through the saves list to the town ----
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, "picture=living&debug=1", "the living picture");
    // This browser is too slow for it: the picture must find that out and come to rest.
    const from = Date.now();
    if (await waitFor(page, `${HOST}.dataset.way === "held"`, "the living picture did not come to rest on a slow machine", READY_MS)) console.log(`  it came to rest after ${String(Date.now() - from)} ms`);
    await shoot(page, "title-living");
    await page.evaluate(`void (window.__kept = document.querySelector('${PICTURE} canvas'))`);
    const kept = `window.__kept !== undefined && window.__kept === document.querySelector('${PICTURE} canvas')`;
    await click("title-load");
    await waitFor(page, `document.querySelector('${id("saves-screen")}') !== null && ${HOST}.dataset.scene === "sheet"`, "the saves list did not open over the picture");
    await shoot(page, "title-saves");
    await click("saves-close");
    await waitFor(page, `document.querySelector('${id("title-screen")}') !== null && ${HOST}.dataset.scene === "title"`, "the title did not come back");
    if ((await page.evaluate(kept)) !== true) problems.push("title: the picture was started again by the saves list");
    await click("title-continue");
    await waitFor(page, `${HOST}.dataset.scene === "waking" && ${HOST}.querySelector("canvas") !== null && document.getElementById("notice").innerText !== ""`, "the waking card does not stand on the picture");
    // At once: the town may be there before the picture is taken.
    const waking = resolve(SHOTS_OUT_DIR, "title-waking.png");
    writeFileSync(waking, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
    console.log(waking);
    await waitFor(page, "window.__game?.ready === true", "Continue opened no town", READY_MS);
    await waitFor(page, `${HOST}.hidden && ${HOST}.childElementCount === 0`, "the picture stayed over the town");

    // ---- The context is lost ----
    await open(page, "debug=1", "without a wish in the address");
    if ((await way(page)) !== "held") problems.push(`title: without a graphics card the way is "${String(await way(page))}", not "held"`);
    await page.evaluate(`document.querySelector('${PICTURE} canvas').getContext("webgl2").getExtension("WEBGL_lose_context").loseContext()`);
    await waitFor(page, `${HOST}.dataset.way === "painted" && ${HOST}.querySelector("canvas")?.width === 1280`, "no painted picture after the context was lost");
    await shoot(page, "title-lost");
    await click("title-load");
    await waitFor(page, `document.querySelector('${id("saves-screen")}') !== null`, "the menu does not answer after the context was lost");
    await context.close();

    // ---- A browser without WebGL ----
    const plain = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    await plain.addInitScript({ content: "const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind.startsWith('webgl') ? null : get.call(this, kind, ...rest); };" });
    const bare = await newPage(plain);
    await open(bare, "", "without WebGL");
    if ((await way(bare)) !== "painted") problems.push(`title: without WebGL the way is "${String(await way(bare))}"`);
    await shoot(bare, "title-no-webgl");
    await bare.locator(id("title-load")).click({ timeout: 30_000 });
    await waitFor(bare, `document.querySelector('${id("saves-screen")}') !== null`, "the menu does not answer without WebGL");
    await plain.close();
  } catch (error) {
    problems.push(`title: the walk stopped: ${String(error instanceof Error ? error.message : error).slice(0, 400)}`);
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
