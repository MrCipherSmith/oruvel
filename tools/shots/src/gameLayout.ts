// The interface in windows of several sizes (PRD section 9: the layout holds from 1024 x 640
// to 2560 x 1440), as a part of `pnpm shot --game`. Opens the game itself (a new city, the
// debug handle, no service worker), and for each size writes `layout-<width>x<height>.png` to
// `shots-out/` and measures what a picture shows only to somebody who looks:
//
//   - the dock, the status cluster, the time control and the menu button lie inside the window
//   - the guide's line is wide enough to read and at most a few lines tall
//   - no two panels of the top bar overlap
//   - the new-version card, staged with its real words, covers none of them
//
// On the way it presses keys on the open letter: Q leaves it (and turns the view), Space puts
// it away and does not pause the town (D-6 of the first browser round). At the end it pauses
// the town, puts the guide away and opens the page again with "lang=EN": the guide is still
// away, and the page is English (D-10).
//
// Windows lower than 500 px (a phone held sideways) have an arrangement of their own, and a
// check of their own beside this one: touchLayout.ts.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, type BrowserPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";

/** The corners of the supported range, the size of most laptops' windows, and the size of the other pictures. */
const SIZES = [[1024, 640], [1024, 768], [1280, 800], [2560, 1440]] as const;
/** A guide line narrower than this breaks inside words; taller than this it is a column, not a line. */
const GUIDE_MIN_WIDTH = 180;
// The line and, for a first-time player, the hint on moving the view under it: up to seven
// rows of text. A line squeezed to a column of letters grows far taller than this.
const GUIDE_MAX_HEIGHT = 160;

interface Box { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Runs in the page: the rectangles of the panels that can be found, by name. */
const MEASURE = `(() => {
  const top = document.querySelector("#ui-root > div");
  const pick = (name, element) => {
    if (!element) return [];
    const r = element.getBoundingClientRect();
    return r.width === 0 || r.height === 0 ? [] : [{ name, x: r.left, y: r.top, w: r.width, h: r.height }];
  };
  const pills = top?.children[1]?.firstElementChild;
  const pill = pills ? [...pills.querySelectorAll("button, li")].find((e) => !e.closest("[aria-hidden='true']") && e.getBoundingClientRect().width > 0) : null;
  return JSON.parse(JSON.stringify([
    ...pick("status", top?.children[0]?.querySelector("section")),
    ...pick("goals", pill?.closest("ul") ?? pill),
    ...pick("guide", document.querySelector("[data-testid='guide'] > *")),
    ...pick("guide line", document.querySelector("[data-testid='guide'] [data-value='line']")),
    ...pick("time", top?.children[2]?.querySelector("section")),
    ...pick("bell", document.querySelector("[data-testid='herald-bell']")),
    ...pick("menu button", document.querySelector("[data-testid='menu-button']")),
    ...pick("dock", document.querySelector("[data-testid='build-dock']")),
    ...pick("herald cards", document.querySelector("[data-testid='herald-cards']")),
    ...pick("update card", document.getElementById("update")),
  ]));
})()`;

const overlap = (a: Box, b: Box): boolean => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

export async function runLayoutShots(args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  const catalogue = (language: string): Record<string, string> => JSON.parse(readFileSync(resolve(REPO_ROOT, `packages/content/text/${language}.json`), "utf8")) as Record<string, string>;
  const texts = catalogue("ru");
  const english = catalogue("en");
  const session = await openPage(
    {
      url: null, rebuild: false, width: 1280, height: 800, query: "debug=1&new=1&sw=0&dpr=1",
      gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 120_000,
    },
    "__game",
    "The game",
  );
  const { page } = session;
  const letterOpen = async (): Promise<boolean> => (await page.locator('[data-testid="mission-letter"]').count()) > 0;
  const paused = async (): Promise<boolean> => (await page.evaluate("window.__game.paused")) === true;
  try {
    // The letter and its keys.
    if (!(await letterOpen())) problems.push("a new city did not open with the Council's letter");
    const before = await paused();
    await page.keyboard.press("KeyQ");
    await sleep(300);
    if (!(await letterOpen())) problems.push("Q closed the letter");
    await page.keyboard.press("KeyE");
    await page.keyboard.press("Space");
    await sleep(300);
    if (await letterOpen()) problems.push("Space did not close the letter");
    // The clock stands while the letter is open and goes on when it closes: a Space that also
    // reached the game would leave the town paused.
    if (!before) problems.push("the clock ran while the Council's letter was open");
    if (await paused()) problems.push("Space closed the letter and paused the game as well");
    console.log(`  letter: Q left it open, Space closed it, the town is ${before ? "paused" : "running"} as before`);

    // The new-version card, with the words it has in the game. No update waits in a test
    // run, so the card's own element is filled the way the game fills it.
    await page.evaluate(`(() => {
      const card = document.getElementById("update");
      const text = document.createElement("span");
      text.textContent = ${JSON.stringify(texts["ui.update.ready"] ?? "")};
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = ${JSON.stringify(texts["ui.update.apply"] ?? "")};
      card.replaceChildren(text, button);
      card.hidden = false;
    })()`);

    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await sleep(1500);
      const boxes = await measure(page);
      const name = `layout-${String(width)}x${String(height)}`;
      const find = (wanted: string): Box | undefined => boxes.find((box) => box.name === wanted);
      for (const wanted of ["status", "goals", "guide", "guide line", "time", "menu button", "dock", "update card"]) {
        if (find(wanted) === undefined) problems.push(`${name}: no ${wanted} on the page`);
      }
      for (const box of boxes) {
        if (box.x < -0.5 || box.y < -0.5 || box.x + box.w > width + 0.5 || box.y + box.h > height + 0.5) {
          problems.push(`${name}: the ${box.name} leaves the window (${describe(box)})`);
        }
      }
      const line = find("guide line");
      if (line !== undefined && (line.w < GUIDE_MIN_WIDTH || line.h > GUIDE_MAX_HEIGHT)) problems.push(`${name}: the guide's line is ${describe(line)}`);
      // The line lies inside the guide; every other pair must be apart.
      const apart = boxes.filter((box) => box.name !== "guide line");
      for (let i = 0; i < apart.length; i++) {
        for (let j = i + 1; j < apart.length; j++) {
          const [a, b] = [apart[i] as Box, apart[j] as Box];
          if (overlap(a, b)) problems.push(`${name}: the ${a.name} (${describe(a)}) and the ${b.name} (${describe(b)}) overlap`);
        }
      }
      const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
      writeFileSync(file, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
      console.log(file);
      console.log(`  ${boxes.map((box) => `${box.name} ${describe(box)}`).join("; ")}`);
    }
    // The guide put away stays away over a reload, also in a paused town in which nothing
    // else changed (D-10): the save is written for that alone.
    await page.setViewportSize({ width: 1280, height: 800 });
    const saves = async (): Promise<number> => (await page.evaluate("window.__game.savesWritten")) as number;
    const savedAfter = async (count: number): Promise<boolean> => {
      for (let i = 0; i < 80 && (await saves()) <= count; i++) await sleep(100);
      return (await saves()) > count;
    };
    // The newest save holds the town as it stands. A count of writes does not tell that: the
    // save a running town gets every few seconds can land on the frame before the pause, and
    // then the pause has nothing left to write.
    const safe = async (): Promise<boolean> => (await page.evaluate("window.__game.savedTick === window.__game.tick")) === true;
    const safeSoon = async (): Promise<boolean> => {
      for (let i = 0; i < 80 && !(await safe()); i++) await sleep(100);
      return safe();
    };
    await page.keyboard.press("Space");
    if (!(await paused())) problems.push("Space did not pause the town");
    if (!(await safeSoon())) problems.push("pausing a town that had run did not save it");
    await sleep(500);
    const written = await saves();
    await page.locator('[data-testid="guide-dismiss"]').click({ timeout: 30_000 });
    if (!(await savedAfter(written))) problems.push("putting the guide away in a paused town did not save it");
    const next = new URL((await page.evaluate("window.location.href")) as string);
    next.searchParams.delete("new");
    next.searchParams.set("lang", "EN");
    await page.goto(next.href, { waitUntil: "load", timeout: 60_000 });
    await page.waitForFunction("window.__game && (window.__game.ready || window.__game.error)", undefined, { timeout: 120_000 });
    await sleep(1000);
    const guide = await page.evaluate("document.querySelector('[data-testid=\"guide\"]')?.dataset.state ?? null");
    // In a window this wide the button is its sign alone (Guide.module.css); its words are its tip.
    const words = await page.evaluate("document.querySelector('[data-testid=\"guide-restore\"]')?.title ?? ''");
    if (guide !== "away") problems.push(`after a reload the guide is "${String(guide)}", not put away`);
    if (words !== english["guide.restore"]) problems.push(`"lang=EN" gave the guide's button the words "${String(words)}"`);
    console.log(`  a paused town: saved at the pause and again when the guide was put away; after a reload with lang=EN the guide is ${String(guide)} and says "${String(words)}"`);

    const error = await page.evaluate("window.__game.error");
    if (typeof error === "string") problems.push(`page error: ${error}`);
    if (session.consoleErrors.length > 0) problems.push(`console errors: ${session.consoleErrors.join(" | ")}`);
  } finally {
    await session.close();
  }
  return problems;
}

async function measure(page: BrowserPage): Promise<Box[]> {
  return (await page.evaluate(MEASURE)) as Box[];
}

function describe(box: Box): string {
  return `${String(Math.round(box.w))}x${String(Math.round(box.h))} at ${String(Math.round(box.x))},${String(Math.round(box.y))}`;
}
