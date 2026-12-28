// A tablet, by finger (`pnpm shot --tablet`; D_tablet_by_finger): the full arrangement in three
// windows, held upright and sideways.
//
//   tablet-<window>-<stop>.png      the town at rest, with an open tray, with a draft, with a
//                                   building's panel
//
// Judged: what a finger presses is 44 px high and wide, inside the window, under nothing and
// over nothing; no key caps; pause and speed at the lower edge of an upright tablet and at the
// top of one held sideways. The browser is a desktop browser with touch switched on.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { openScene, writeScenes } from "./playScenes.js";

const WINDOWS = [{ width: 820, height: 1100 }, { width: 744, height: 1060 }, { width: 1100, height: 820 }] as const;
/** What a finger needs, in CSS pixels. */
const FINGER = 44;

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Runs in the page: what is wrong with the buttons that are on the screen. */
const FAULTS = `(() => {
  const out = [];
  const say = (e) => e.dataset.testid ?? e.dataset.time ?? e.textContent.trim().slice(0, 20);
  const seen = [...document.querySelectorAll("#ui-root button")].filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden").map((e) => ({ e, r: e.getBoundingClientRect() }));
  // Scrolled out of sight inside its panel: its size counts, its place does not.
  const away = ({ e, r }) => {
    for (let box = e.parentElement; box; box = box.parentElement) {
      if (!/auto|scroll/.test(getComputedStyle(box).overflowY)) continue;
      const b = box.getBoundingClientRect();
      if (r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5) return true;
    }
    return false;
  };
  const placed = seen.filter((one) => !away(one));
  for (const { e, r } of seen) {
    if (r.width < ${String(FINGER)} - 0.5 || r.height < ${String(FINGER)} - 0.5) out.push(say(e) + " is " + Math.round(r.width) + "x" + Math.round(r.height));
  }
  for (const { e, r } of placed) {
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(say(e) + " leaves the window");
    const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    if (!hit || !(e === hit || e.contains(hit))) out.push(say(e) + " is covered by " + (hit ? hit.closest("[data-testid]")?.dataset.testid ?? hit.tagName : "nothing"));
  }
  for (const [i, a] of placed.entries()) for (const b of placed.slice(i + 1)) {
    if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1) out.push(say(a.e) + " lies over " + say(b.e));
  }
  if ([...document.querySelectorAll("#ui-root kbd")].some((cap) => cap.getClientRects().length > 0)) out.push("a key cap is shown");
  return out;
})()`;

export async function runTabletWalk(): Promise<string[]> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const problems: string[] = [];
  const server = await serveStatic(WEB_BUILD_DIR);
  const browser = await launchBrowser({ gpu: false, headed: false, channel: null });
  const folder = writeScenes();
  const game = new URL(`${server.url}?debug=1&sw=0`);
  const walk = async (size: (typeof WINDOWS)[number]): Promise<void> => {
    const name = `${String(size.width)}x${String(size.height)}`;
    let stop = "start";
    const fail = (what: string): void => void problems.push(`${name}, ${stop}: ${what}`);
    const context = await browser.newContext({ viewport: { ...size }, deviceScaleFactor: 1, hasTouch: true });
    const page = await context.newPage();
    page.on("pageerror", (error) => fail(`page error: ${error.message}`));
    const ask = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
    const tap = async (selector: string): Promise<void> => {
      await page.locator(selector).tap({ timeout: 20_000 });
      await sleep(500);
    };
    const judge = async (): Promise<void> => {
      for (const fault of await ask<string[]>(FAULTS)) fail(fault);
      const file = resolve(SHOTS_OUT_DIR, `tablet-${name}-${stop}.png`);
      writeFileSync(file, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
      console.log(file);
    };
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await page.waitForFunction(`document.querySelector('${id("title-screen")}') !== null`, undefined, { timeout: 30_000 });
    await openScene(page, game, folder, "fire");
    await tap('[data-time="pause"]');
    if (!(await ask<boolean>("window.__game.paused"))) fail("a tap on the pause does not stop the town");
    stop = "rest";
    const pause = await ask<number>(`document.querySelector('[data-time="pause"]').getBoundingClientRect().top / innerHeight`);
    if (size.height > size.width ? pause < 0.8 : pause > 0.2) fail(`the pause stands at ${String(Math.round(pause * 100))} % of the height`);
    await judge();
    stop = "tray";
    await tap(id("dock-category-stores_trade"));
    await judge();
    stop = "draft";
    // The well is the one thing of its category: the press gives it at once.
    await tap(id("dock-category-water_food"));
    await page.touchscreen.tap(Math.round(size.width * 0.6), Math.round(size.height * 0.45));
    await sleep(600);
    if (!(await ask<boolean>(`document.querySelector('${id("draft-bar")}') !== null`))) fail("a tap with the well in hand leaves no draft");
    await judge();
    stop = "panel";
    await tap(id("draft-discard"));
    await tap(id("dock-category-stores_trade"));
    if (await ask<boolean>(`document.querySelector('${id("build-tray")}') !== null`)) await tap(id("dock-category-stores_trade"));
    // Somewhere in the middle of the town there is a building; bare ground has a panel without actions.
    const building = `document.querySelector('${id("inspector")} [data-testid^="inspector-action-"]') !== null`;
    for (const [dx, dy] of [[0, -40], [40, -110], [-60, -100], [-130, 40], [40, 80], [90, -30], [-190, -10], [-20, -150]] as const) {
      if (await ask<boolean>(building)) break;
      await page.touchscreen.tap(Math.round(size.width / 2 + dx), Math.round(size.height / 2 + dy));
      await sleep(600);
    }
    if (!(await ask<boolean>(building))) fail("no tap on the town opens a building's panel");
    await judge();
    await context.close();
  };
  try {
    await Promise.all(WINDOWS.map(walk));
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
