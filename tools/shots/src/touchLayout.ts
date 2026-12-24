// The interface in windows the size of a phone held sideways (the first step of touch play,
// "see and reach": touch plan, section 13), as a part of `pnpm shot --game`. A window lower
// than 500 px gets the compact arrangement, and this walks the built game through what a
// player opens there, with real clicks, and measures at each stop:
//
//   - every control named lies inside the part of the page that is shown
//   - a press in its middle reaches it: nothing lies over it
//   - no two members of the top row overlap, with the letter open and with it closed
//   - the dock, the guide's switch, the undo chip and the voice setting stand apart
//   - what scrolls inside a panel can be scrolled into the window (menu entries, tray cards,
//     the inspector's actions, the saves screen's buttons)
//   - the map canvas has the size of that part, and draws as many pixels as it shows
//   - the shell's new-version card, staged with its real words, covers no control
//   - the goals are one plate with their numbers (in the narrowest window one short button) and
//     the time control has one speed button, so that the top bar
//     keeps one line at 826 px with room to spare; the two zoom buttons stand beside the dock
//
// Two cases of the lowest window seen on a device (826 x 256):
//
//   touch-826x256        the browser states 826 x 256 and shows all of it
//   touch-826x378-seen-826x256
//                        the browser states 826 x 378 and shows the upper 256 of it, which is
//                        what the device's pictures look like. Headless Chromium cannot be
//                        made to do this (its visible part is always the whole window at
//                        scale 1), so `window.visualViewport` is replaced by a stand-in that
//                        reports 826 x 256 before the page's own code runs. This checks what
//                        the page does with such a report; it does not check what a phone's
//                        browser reports. Only a picture from a device does.
//
// and one more low window, 667 x 375, in which the top bar does not fit in one row and wraps
// to two.
//
// Pictures go to `shots-out/touch-<case>-<stop>.png`.
//
// The windows of a phone held upright, and what fingers do on the map, are walked by
// touchUpright.ts, which uses the measuring helpers of this file.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";

export interface Strip { readonly left: number; readonly top: number; readonly width: number; readonly height: number }

interface TouchWindow {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  /** The part of the window the stand-in visual viewport reports, or null for the browser's own. */
  readonly seen: { readonly width: number; readonly height: number } | null;
  /** The top bar is one row: its members stand side by side. */
  readonly oneRow: boolean;
}

const WINDOWS: readonly TouchWindow[] = [
  { name: "touch-826x256", width: 826, height: 256, seen: null, oneRow: true },
  { name: "touch-826x378-seen-826x256", width: 826, height: 378, seen: { width: 826, height: 256 }, oneRow: true },
  { name: "touch-667x375", width: 667, height: 375, seen: null, oneRow: false },
];

/** How far the stand-in's visible part is moved down the page for the "it follows" stop. */
const MOVED_TOP = 61;
/** Open ground of the frozen map of mission 1 where a well may stand (the place the voice check uses). */
export const WELL = { x: 52, y: 5 };
const READY_MS = 120_000;

export interface Found { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly hit: boolean }
export interface Point { readonly x: number; readonly y: number }

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;
const one = (selector: string): string => `document.querySelector(${JSON.stringify(selector)})`;

const TOP = "document.querySelector('#ui-root > div')";
/** Where each named thing is found in the page. */
const PARTS: Readonly<Record<string, string>> = {
  "status": `${TOP}?.children[0]?.querySelector("section")`,
  "goals": `(() => { const pills = ${TOP}?.children[1]?.firstElementChild; const pill = pills ? [...pills.querySelectorAll("button, li")].find((e) => !e.closest("[aria-hidden='true']") && e.getBoundingClientRect().width > 0) : null; return pill ? pill.closest("ul") ?? pill : null; })()`,
  "time control": `${TOP}?.children[2]?.querySelector("section")`,
  "pause": one('[data-time="pause"]'),
  "bell": one(id("herald-bell")),
  "letter chip": one(id("letter-reopen")),
  "menu button": one(id("menu-button")),
  "letter": one(id("mission-letter")),
  "letter: listen": one(`${id("mission-letter")} ${id("voice-listen")}`),
  "letter: begin": one(id("letter-begin")),
  "letter: close": one(id("letter-close")),
  "dock": one(id("build-dock")),
  "guide switch": one(id("guide-switch")),
  "voice button": one(id("voice-open")),
  "zoom out": one(id("view-zoom-out")),
  "zoom in": one(id("view-zoom-in")),
  "speed": one('[data-time="step"]'),
  "voice setting": `${one(id("voice-volume"))}?.parentElement`,
  "voice: volume": one(id("voice-volume")),
  "voice: mute": one(id("voice-mute")),
  "voice strip": one(id("voice-strip")),
  "voice strip: put away": one(id("voice-dismiss")),
  "undo chip": one(id("undo-chip")),
  "guide line": one(`${id("guide")} [data-value="line"]`),
  "guide": one(`${id("guide")} > *`),
  "guide: put away": one(id("guide-dismiss")),
  "status note": one(id("status-note")),
  "tray": one(id("build-tray")),
  "inspector": one(id("inspector")),
  "inspector: close": one(id("inspector-close")),
  "log": one(id("herald-log")),
  "log: close": one(id("herald-log-close")),
  "menu": one(id("game-menu")),
  "save name": one(id("save-name")),
  "save name: field": one(id("save-name-field")),
  "save name: back": one(id("save-name-cancel")),
  "save name: save": one(id("save-name-accept")),
  "save notice": one(id("save-notice")),
  "save notice: close": one(id("save-notice-close")),
  "debug line": "document.getElementById('view-facts')",
  "new-version card": "document.getElementById('update')",
  "new-version card: button": "document.querySelector('#update button')",
  "title: continue": one(id("title-continue")),
  "title: new game": one(id("title-new")),
  "title: load": one(id("title-load")),
  "saves: close": one(id("saves-close")),
  "saves: add from a file": one(id("saves-import")),
};

/** In the page: the rectangle of an element and whether a press in its middle reaches it. */
export const LOOK = `(el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left, y: r.top, w: r.width, h: r.height, hit: hit !== null && el.contains(hit) };
}`;

/** The stand-in for `window.visualViewport`: reports a visible part smaller than the window. */
const standIn = (seen: { width: number; height: number }): string => `(() => {
  const state = { width: ${String(seen.width)}, height: ${String(seen.height)}, offsetLeft: 0, offsetTop: 0, pageLeft: 0, pageTop: 0, scale: 1 };
  const stand = new EventTarget();
  for (const name of Object.keys(state)) Object.defineProperty(stand, name, { get: () => state[name] });
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => stand });
  window.__seen = { move(top) { state.offsetTop = top; state.pageTop = top; stand.dispatchEvent(new Event("scroll")); } };
})()`;

export const describe = (box: Found | Strip): string => {
  const [x, y, w, h] = "hit" in box ? [box.x, box.y, box.w, box.h] : [box.left, box.top, box.width, box.height];
  return `${String(Math.round(w))}x${String(Math.round(h))} at ${String(Math.round(x))},${String(Math.round(y))}`;
};
export const overlap = (a: Found, b: Found): boolean => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
export const within = (box: Found, strip: Strip): boolean =>
  box.x >= strip.left - 0.5 && box.y >= strip.top - 0.5 && box.x + box.w <= strip.left + strip.width + 0.5 && box.y + box.h <= strip.top + strip.height + 0.5;

export async function runTouchLayoutShots(args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  // `--low <size>` walks one window only, for work on that window.
  const only = args.get("low");
  for (const window of WINDOWS) {
    if (only === undefined || window.name.endsWith(only)) problems.push(...(await walk(window, args)));
  }
  return problems;
}

async function walk(window: TouchWindow, args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  const texts = JSON.parse(readFileSync(resolve(REPO_ROOT, "packages/content/text/ru.json"), "utf8")) as Record<string, string>;
  const session = await openPage(
    {
      url: null, rebuild: false, width: window.width, height: window.height, query: "debug=1&new=1&sw=0&dpr=1",
      gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: READY_MS,
      ...(window.seen === null ? {} : { initScript: standIn(window.seen) }),
    },
    "__game",
    "The game",
  );
  const { page } = session;
  let stop = "start";
  const fail = (problem: string): void => void problems.push(`${window.name}, ${stop}: ${problem}`);
  /** The part of the page that is shown; moved in the "it follows" stop. */
  let strip: Strip = { left: 0, top: 0, width: window.seen?.width ?? window.width, height: window.seen?.height ?? window.height };

  const call = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
  const look = (names: readonly string[]): Promise<Record<string, Found | null>> =>
    call(`(() => { const look = ${LOOK}; return { ${names.map((name) => `${JSON.stringify(name)}: look(${PARTS[name] ?? "null"})`).join(", ")} }; })()`);
  /** Every element that matches, scrolled into the window first: what can be reached inside a panel that scrolls. */
  const reach = (selector: string): Promise<{ name: string; box: Found | null }[]> =>
    call(`(() => { const look = ${LOOK}; return [...document.querySelectorAll(${JSON.stringify(selector)})].map((el) => {
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      return { name: el.dataset.testid ?? el.textContent.trim().slice(0, 24), box: look(el) };
    }); })()`);
  const click = async (selector: string): Promise<void> => {
    await page.locator(selector).click({ timeout: 15_000 });
    await sleep(350);
  };
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const until = async (what: string, done: () => Promise<boolean>, longest: number): Promise<boolean> => {
    const end = Date.now() + longest;
    for (;;) {
      if (await done()) return true;
      if (Date.now() > end) {
        fail(`waited ${String(longest)} ms for ${what}`);
        return false;
      }
      await sleep(100);
    }
  };
  const shoot = async (): Promise<void> => {
    const file = resolve(SHOTS_OUT_DIR, `${window.name}-${stop}.png`);
    writeFileSync(file, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
    console.log(file);
    // A text that is not in the catalogue shows as its key in square brackets.
    const missing = await call<string>("(document.getElementById('ui-root')?.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(' ')");
    if (missing !== "") fail(`the picture shows text keys: ${missing}`);
  };

  /** These are on the page, inside the shown part, and a press in the middle of each reaches it. */
  const reachable = async (names: readonly string[], pressed = true): Promise<Record<string, Found | null>> => {
    const found = await look(names);
    for (const name of names) {
      const box = found[name] ?? null;
      if (box === null) fail(`no ${name} on the page`);
      else if (!within(box, strip)) fail(`the ${name} leaves the shown part (${describe(box)} in ${describe(strip)})`);
      else if (pressed && !box.hit) fail(`something lies over the ${name} (${describe(box)})`);
    }
    return found;
  };
  /** No two of these overlap; the ones that are not on the page are left out. */
  const apart = async (names: readonly string[]): Promise<void> => {
    const found = await look(names);
    const there = names.filter((name) => found[name] != null);
    for (let i = 0; i < there.length; i++) {
      for (let j = i + 1; j < there.length; j++) {
        const [a, b] = [found[there[i] as string] as Found, found[there[j] as string] as Found];
        if (overlap(a, b)) fail(`the ${there[i] as string} (${describe(a)}) and the ${there[j] as string} (${describe(b)}) overlap`);
      }
    }
  };
  /** Each of these can be brought into the shown part and pressed. */
  const reachableInside = async (what: string, selector: string, atLeast: number): Promise<void> => {
    const found = await reach(selector);
    if (found.length < atLeast) fail(`${what}: ${String(found.length)} found, at least ${String(atLeast)} expected`);
    for (const { name, box } of found) {
      if (box === null) fail(`${what}: "${name}" has no size`);
      else if (!within(box, strip)) fail(`${what}: "${name}" cannot be brought into the shown part (${describe(box)})`);
      else if (!box.hit) fail(`${what}: something lies over "${name}"`);
    }
  };
  /** The members of the top row, as the row is at this stop. */
  const topRow = async (members: readonly string[]): Promise<void> => {
    const found = await reachable(members);
    await apart([...members, "debug line"]);
    const boxes = members.map((name) => found[name]).filter((box): box is Found => box != null);
    if (boxes.length === members.length) {
      const sameRow = boxes.every((box) => box.y < (boxes[0] as Found).y + (boxes[0] as Found).h && (boxes[0] as Found).y < box.y + box.h);
      if (window.oneRow && !sameRow) fail(`the top bar is not one row: ${members.map((name, index) => `${name} ${describe(boxes[index] as Found)}`).join("; ")}`);
      console.log(`  ${window.name}, ${stop}: ${members.map((name, index) => `${name} ${describe(boxes[index] as Found)}`).join("; ")}`);
    }
  };
  const pageBox = async (map = true): Promise<void> => {
    const facts = await call<{ cls: string | null; box: number[]; canvas: number[]; drawn: number[]; line: string }>(`(() => {
      const style = getComputedStyle(document.documentElement);
      const px = (name) => Number.parseFloat(style.getPropertyValue(name));
      const canvas = document.getElementById("view");
      const r = canvas.getBoundingClientRect();
      return {
        cls: document.documentElement.getAttribute("data-rc-window"),
        box: [px("--rc-view-left"), px("--rc-view-top"), px("--rc-view-width"), px("--rc-view-height")],
        canvas: [r.left, r.top, r.width, r.height], drawn: [canvas.width, canvas.height],
        line: document.getElementById("view-facts")?.textContent ?? "",
      };
    })()`);
    const wanted = [strip.left, strip.top, strip.width, strip.height];
    if (facts.cls !== "low") fail(`the window class is "${String(facts.cls)}", not "low"`);
    if (facts.box.join() !== wanted.join()) fail(`the page's box is ${facts.box.join(" ")}, the shown part is ${wanted.join(" ")}`);
    if (facts.canvas.join() !== wanted.join()) fail(`the map canvas lies at ${facts.canvas.join(" ")}, not in the shown part ${wanted.join(" ")}`);
    // Resized, not stretched: with a device pixel ratio of 1 it draws a pixel for a pixel.
    if (map && (facts.drawn[0] !== strip.width || facts.drawn[1] !== strip.height)) fail(`the map canvas draws ${facts.drawn.join("x")} pixels into ${String(strip.width)}x${String(strip.height)}`);
    console.log(`  ${window.name}, ${stop}: ${facts.line}`);
  };
  const at = (tile: Point): Promise<Point> => call<Point>(`JSON.parse(JSON.stringify(window.__game.tileToClient(${String(tile.x)}, ${String(tile.y)})))`);
  /** The free part of the map: under the top bar, above the dock, left of the tray and of the inspector. */
  // 0.18 of the width: left of an open tray in the narrowest window walked (the tray of two
  // cards begins 148 px from the left edge at 667 px), with room to spare.
  const free = (): Point => ({ x: strip.left + Math.round(strip.width * 0.18), y: strip.top + Math.round(strip.height * 0.5) });
  const bringToFree = async (tile: Point): Promise<void> => {
    for (let i = 0; i < 14; i++) {
      const now = await at(tile);
      const limit = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
      const dx = limit(free().x - now.x, 300);
      const dy = limit(free().y - now.y, 70);
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      const from = { x: strip.left + strip.width / 2 - dx / 2, y: free().y - dy / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down({ button: "right" });
      await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
      await page.mouse.up({ button: "right" });
      await sleep(500);
    }
    fail(`the tile ${String(tile.x)},${String(tile.y)} could not be brought to the free part of the map`);
  };
  const paused = (): Promise<boolean> => call<boolean>("window.__game.paused === true");

  try {
    await sleep(1500);

    // ---- The Council's letter, open: its last row stays in the window. ----
    stop = "letter";
    await pageBox();
    await topRow(["status", "goals", "time control", "bell", "menu button"]);
    await reachable(["pause", "letter", "letter: listen", "letter: begin", "letter: close"]);
    // The line of reported numbers is shown, and a press goes through it to what is under it.
    await reachable(["debug line"], false);
    await apart(["letter", "status", "goals", "time control", "bell", "menu button", "guide switch", "voice button"]);
    await shoot();
    await click(id("letter-begin"));
    if ((await count(id("mission-letter"))) !== 0) fail("the letter did not close at its button");

    // ---- The town: the top row with the letter's chip in it, the dock and its corners. ----
    stop = "town";
    await click('[data-time="pause"]');
    if (!(await paused())) fail("a press on the pause button did not pause the town");
    await page.mouse.move(free().x, free().y);
    await topRow(["status", "goals", "time control", "bell", "letter chip", "menu button"]);
    await reachable(["pause", "speed", "dock", "guide switch", "voice button", "zoom out", "zoom in"]);
    await apart(["dock", "guide switch", "voice button", "zoom out", "zoom in", "status", "goals", "time control", "bell", "letter chip", "menu button"]);
    // The goals show their numbers where the bar has the room for them, and the bar stays one line.
    const plate = await count('[data-goals="plate"]');
    if (plate + (await count('[data-goals="summary"]')) !== 1) fail("the goals are neither on their plate nor folded to one button");
    if (window.oneRow && plate !== 1) fail("the goals are folded, though the bar has the room for their numbers");
    if ((await count('[data-time="1"]')) !== 0) fail("the low window shows the three speed buttons, not the one that steps");
    await reachableInside("the dock's buttons", `${id("build-dock")} button`, 6);
    if ((await count(`${id("guide")} [data-value="line"]`)) !== 0) fail("the guide's line is on screen before it was called");
    await shoot();

    // ---- The new-version card of the shell, staged with its real words as gameLayout.ts does. ----
    stop = "new version";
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
    await sleep(300);
    await reachable(["new-version card", "new-version card: button", "dock", "guide switch", "pause"]);
    await apart(["new-version card", "dock", "guide switch", "voice button", "status", "goals", "time control", "bell", "letter chip", "menu button"]);
    await shoot();
    await page.evaluate("document.getElementById('update').hidden = true");

    if (window.seen !== null) {
      // The shown part moves down the page (a browser bar, a keyboard): the box goes with it.
      stop = "moved";
      await page.evaluate(`window.__seen.move(${String(MOVED_TOP)})`);
      await sleep(600);
      strip = { ...strip, top: MOVED_TOP };
      await pageBox();
      await topRow(["status", "goals", "time control", "bell", "letter chip", "menu button"]);
      await reachable(["pause", "dock", "guide switch", "voice button"]);
      await shoot();
      await page.evaluate("window.__seen.move(0)");
      await sleep(600);
      strip = { ...strip, top: 0 };
      stop = "moved back";
      await pageBox();
    }

    // ---- The guide's line, called and put away; a note of the status row. ----
    stop = "guide";
    await click(id("guide-switch"));
    await reachable(["guide line", "guide: put away", "guide switch"]);
    await apart(["guide", "status", "goals", "time control", "bell", "letter chip", "menu button"]);
    await shoot();
    await click(id("guide-switch"));
    if ((await count(`${id("guide")} [data-value="line"]`)) !== 0) fail("the guide's switch did not put the line away");
    stop = "status note";
    await click('[data-value="funds"]');
    await reachable(["status note"]);
    await click('[data-value="funds"]');
    if ((await count(id("status-note"))) !== 0) fail("the note did not close at a second press");

    // ---- A tray of the dock. ----
    stop = "tray";
    await click(id("dock-category-water_food"));
    await reachable(["tray", "dock"]);
    await apart(["tray", "dock", "status", "goals", "time control", "bell", "letter chip", "menu button"]);
    await reachableInside("the tray's cards", `${id("build-tray")} button`, 1);
    await call(`document.querySelector(${JSON.stringify(`${id("build-tray")} button`)})?.scrollIntoView({ block: "nearest", inline: "nearest" })`);
    await shoot();

    // ---- A well: the herald's words on the strip, the undo chip, the well's panel. ----
    stop = "well";
    await page.keyboard.press("Escape");
    await bringToFree(WELL);
    // A tray folds when a card is taken, and a press on the lit category then puts the tool away and opens nothing: the next press opens the tray.
    for (let press = 0; press < 2 && (await count(id("build-card-well"))) === 0; press++) await click(id("dock-category-water_food"));
    await click(id("build-card-well"));
    const place = await at(WELL);
    const under = await call<string>(`document.elementFromPoint(${String(place.x)}, ${String(place.y)})?.id ?? ""`);
    if (under !== "view") fail(`a panel lies over the place of the well (${String(Math.round(place.x))},${String(Math.round(place.y))}: "${under}")`);
    await page.mouse.move(place.x, place.y, { steps: 2 });
    await sleep(200);
    // The hint of the tool stands above the dock in a low window: the note that the pointer
    // called must not take the map from under the pointer.
    const hovered = await call<string>(`(() => { const e = document.elementFromPoint(${String(place.x)}, ${String(place.y)}); return e ? e.id || e.getAttribute("data-testid") || e.tagName : ""; })()`);
    if (hovered !== "view") fail(`with the pointer on the well's place a panel came to lie under it (${String(Math.round(place.x))},${String(Math.round(place.y))}: "${hovered}")`);
    const said = await call<string>(`document.querySelector(${JSON.stringify(id("pointer-hint"))})?.textContent ?? "no hint"`);
    await page.mouse.down();
    await page.mouse.up();
    await sleep(300);
    for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
    if ((await call<number>("window.__game.buildingsByKind.well ?? 0")) !== 1) fail(`the well was not dug (refusal: ${String(await call<string | null>("window.__game.lastRefusal"))}; the hint said: "${said}")`);
    await reachable(["undo chip", "dock", "guide switch", "voice button", "zoom out", "zoom in"]);
    await apart(["undo chip", "dock", "guide switch", "voice button", "zoom out", "zoom in"]);
    // The herald speaks of the well once the town's clock has gone on.
    // The low window has one speed button; the pause button lets the clock go on.
    await click('[data-time="pause"]');
    const spoke = await until("the herald's words about the well", async () => (await count(id("voice-strip"))) > 0, 15_000);
    await click('[data-time="pause"]');
    if (spoke) {
      stop = "strip";
      await page.mouse.move(free().x, free().y);
      await sleep(300);
      // The strip's words let a press through to the map; its button takes it.
      await reachable(["voice strip"], false);
      await reachable(["voice strip: put away", "dock", "voice button", "pause"]);
      await apart(["voice strip", "dock", "undo chip", "voice button", "guide switch", "status", "goals", "time control", "bell", "letter chip", "menu button"]);
      // With a tray open as well, the three rows of the bottom still end inside the window.
      await click(id("dock-category-roads"));
      await reachable(["voice strip"], false);
      await reachable(["tray", "dock"]);
      await apart(["voice strip", "tray", "dock", "status", "goals", "time control", "bell", "letter chip", "menu button"]);
      await shoot();
      await page.keyboard.press("Escape");
      await sleep(300);
      await click(id("voice-dismiss"));
      if ((await count(id("voice-strip"))) !== 0) fail("the strip stayed after it was put away");
    }

    stop = "inspector";
    const well = await at(WELL);
    await page.mouse.move(well.x, well.y, { steps: 2 });
    await page.mouse.down();
    await page.mouse.up();
    await sleep(500);
    await reachable(["inspector", "inspector: close", "dock", "voice button", "pause"]);
    await apart(["inspector", "dock", "undo chip", "voice button", "status", "goals", "time control", "bell", "letter chip", "menu button"]);
    await shoot();
    await reachableInside("the inspector's buttons", `${id("inspector")} button`, 1);

    // ---- The Herald's log beside the inspector. ----
    stop = "log";
    await click(id("herald-bell"));
    await reachable(["log", "log: close", "inspector: close"]);
    await apart(["log", "inspector", "dock", "voice button", "status", "goals", "time control", "bell", "letter chip", "menu button"]);
    await shoot();
    await click(id("herald-log-close"));
    if ((await count(id("herald-log"))) !== 0) fail("the log did not close at its button");
    await click(id("inspector-close"));
    if ((await count(id("inspector"))) !== 0) fail("the inspector did not close at its button");

    // ---- The voice setting, open. ----
    stop = "voice";
    await click(id("voice-open"));
    await reachable(["voice setting", "voice: volume", "voice: mute", "voice button", "dock"]);
    await apart(["voice setting", "dock", "undo chip", "guide switch", "status", "goals", "time control", "bell", "letter chip", "menu button"]);
    await shoot();
    await click(id("voice-open"));

    // ---- The menu, "save with a name", the notice. ----
    stop = "menu";
    await click(id("menu-button"));
    await reachable(["menu"]);
    await shoot();
    await reachableInside("the menu's entries", `${id("game-menu")} button:not([disabled])`, 5);
    stop = "save name";
    await click(id("menu-save-as"));
    await reachable(["save name", "save name: field", "save name: back", "save name: save"]);
    await shoot();
    await click(id("save-name-accept"));
    stop = "save notice";
    if (await until("the notice of the save", async () => (await count(id("save-notice"))) > 0, 10_000)) {
      await page.mouse.move(free().x, free().y);
      await reachable(["save notice", "save notice: close", "pause", "dock"]);
      await apart(["save notice", "dock", "undo chip", "voice button", "status", "goals", "time control", "bell", "letter chip", "menu button"]);
      await shoot();
      await click(id("save-notice-close"));
    }
    // The menu closes at its first entry, back to the town.
    stop = "menu closes";
    await click(id("menu-button"));
    await click(id("menu-resume"));
    if ((await count(id("game-menu"))) !== 0) fail("the menu did not close at \"back to the town\"");

    const error = await call<string | null>("window.__game.error");
    if (typeof error === "string") fail(`page error: ${error}`);

    // ---- The title screen and the saves screen. ----
    stop = "title";
    const next = new URL(await call<string>("window.location.href"));
    next.search = "?title=1&picture=still&sw=0&debug=1";
    await page.goto(next.href, { waitUntil: "load", timeout: 60_000 });
    await page.waitForFunction(`document.querySelector('${id("title-screen")}') !== null`, undefined, { timeout: READY_MS });
    await sleep(1200);
    // No map is drawn behind the title: its canvas has the box, and nothing asks for its pixels.
    await pageBox(false);
    await reachable(["title: continue", "title: new game", "title: load"]);
    await apart(["title: continue", "title: new game", "title: load"]);
    await shoot();
    stop = "saves";
    await click(id("title-load"));
    await sleep(800);
    await reachable(["saves: close", "saves: add from a file"]);
    await shoot();
    await reachableInside("the saves screen's buttons", `${id("saves-screen")} button`, 4);
    await click(id("saves-close"));
    if ((await count(id("saves-screen"))) !== 0) fail("the saves screen did not close at its button");

    if (session.consoleErrors.length > 0) fail(`console errors: ${session.consoleErrors.join(" | ")}`);
  } catch (error) {
    fail(`the walk stopped: ${String(error instanceof Error ? error.message : error).slice(0, 400)}`);
  } finally {
    await session.close();
  }
  console.log(`  ${window.name}: ${problems.length === 0 ? "every stop holds" : `${String(problems.length)} problems`}`);
  return problems;
}
