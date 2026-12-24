// Screenshots and layout checks of the interface shell demo (M1-33 to M1-36).
//
//   pnpm --filter @rc/ui demo:shots            build the demo, write shots-out/ui-shell-*.png
//                                              and, for the title and saves screens,
//                                              shots-out/ui-front-*.png
//   pnpm --filter @rc/ui demo:shots --no-build use the existing build
//
// Playwright is not a dependency of this repository: it is resolved from the machine's
// global install with `createRequire`, as `tools/shots/src/browser.ts` does. For every
// variant the script checks in the real browser what the DOM tests cannot: the overlay
// lets the pointer through to the map, panels take it, nothing overlaps, nothing is cut off
// and no text is clipped. It exits with 1 when a check fails.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_DIR = fileURLToPath(new URL("..", import.meta.url));
const BUILD_DIR = resolve(PACKAGE_DIR, "dist/demo");
const KIT_DIR = resolve(PACKAGE_DIR, "../../assets/built");
const OUT_DIR = resolve(PACKAGE_DIR, "../../shots-out");
const WIDTH = 1280;
const HEIGHT = 800;

interface Page {
  goto(url: string, options?: { waitUntil?: "load"; timeout?: number }): Promise<unknown>;
  evaluate(expression: string): Promise<unknown>;
  waitForFunction(expression: string, arg?: unknown, options?: { timeout?: number }): Promise<unknown>;
  on(event: "pageerror", listener: (error: Error) => void): void;
  on(event: "console", listener: (message: { type(): string; text(): string }) => void): void;
  screenshot(options: { path: string }): Promise<unknown>;
  mouse: { click(x: number, y: number): Promise<void>; move(x: number, y: number): Promise<void> };
  keyboard: { press(key: string): Promise<void> };
  click(selector: string): Promise<void>;
  close(): Promise<void>;
}

interface Browser {
  newContext(options: { viewport: { width: number; height: number }; deviceScaleFactor: number }): Promise<{ newPage(): Promise<Page> }>;
  close(): Promise<void>;
}

interface Variant {
  readonly name: string;
  readonly query: string;
  /** Panels that must be on screen, by `data-testid`. */
  readonly expect?: readonly string[];
  /** A confirmation covers the window: nothing under it may be reached. */
  readonly modal?: boolean;
}

const DOCK = "tray=stores_trade&tool=food_stall&undo=1&refuse=470,400";
const DOCK_PANELS = ["build-dock", "build-tray", "undo-chip", "inspector", "refusal-message"];

const VARIANTS: readonly Variant[] = [
  { name: "ru", query: "lang=ru" },
  { name: "en", query: "lang=en" },
  { name: "ru-long", query: "lang=ru&long=1" },
  { name: "ru-130", query: "lang=ru&scale=130" },
  { name: "ru-115-goals5", query: "lang=ru&scale=115&goals=5" },
  { name: "ru-paused-fallback", query: "lang=ru&paused=1&fail=goals" },
  // The build dock with an open tray, a tool in hand, the undo chip, a refusal and the
  // inspector drawer (M1-35, M1-36), in both languages at the smallest and the largest scale.
  { name: "dock-ru", query: `lang=ru&inspect=house&${DOCK}`, expect: DOCK_PANELS },
  { name: "dock-en", query: `lang=en&inspect=house&${DOCK}`, expect: DOCK_PANELS },
  { name: "dock-ru-130", query: `lang=ru&scale=130&inspect=house&${DOCK}`, expect: DOCK_PANELS },
  { name: "dock-en-130", query: `lang=en&scale=130&inspect=house&${DOCK}`, expect: DOCK_PANELS },
  { name: "dock-ru-long", query: `lang=ru&long=1&inspect=plot&${DOCK}`, expect: DOCK_PANELS },
  { name: "dock-en-long-115", query: `lang=en&long=1&scale=115&inspect=house&${DOCK}`, expect: DOCK_PANELS },
  { name: "inspect-building-ru-130", query: "lang=ru&scale=130&inspect=building&tray=water_food", expect: ["build-dock", "build-tray", "inspector"] },
  { name: "inspect-plot-en-130", query: "lang=en&scale=130&inspect=plot&tool=demolish", expect: ["build-dock", "inspector"] },
  { name: "inspect-walker-ru", query: "lang=ru&inspect=walker&gaps=1", expect: ["build-dock", "inspector"] },
  { name: "inspect-tile-en", query: "lang=en&inspect=tile&tray=roads", expect: ["build-dock", "build-tray", "inspector"] },
  { name: "confirm-ru-130", query: "lang=ru&scale=130&confirm=1&inspect=building", expect: ["build-dock", "inspector", "confirm-dialog"], modal: true },
  { name: "confirm-en", query: "lang=en&confirm=1&tray=care", expect: ["build-dock", "build-tray", "confirm-dialog"], modal: true },
];

/** The front screens (title and saves); `click` opens a state before the picture is taken. */
interface FrontVariant extends Variant {
  readonly click?: string;
  /** The layout the list of saves must have chosen: "wide", "tight" or "compact". */
  readonly layout?: string;
}

const FRONT_VARIANTS: readonly FrontVariant[] = [
  { name: "title-ru", query: "screen=title&lang=ru" },
  { name: "title-en", query: "screen=title&lang=en" },
  { name: "saves-ru", query: "screen=saves&lang=ru", layout: "wide" },
  { name: "saves-en", query: "screen=saves&lang=en", layout: "wide" },
  { name: "saves-empty-ru", query: "screen=saves&lang=ru&saves=none&notice=0" },
  { name: "saves-empty-en-130-long", query: "screen=saves&lang=en&saves=none&scale=130&long=1" },
  { name: "saves-ru-130-long", query: "screen=saves&lang=ru&scale=130&long=1", layout: "compact" },
  { name: "title-ru-130-long", query: "screen=title&lang=ru&scale=130&long=1" },
  { name: "title-en-first-start", query: "screen=title&lang=en&saves=none" },
  { name: "saves-en-115-long", query: "screen=saves&lang=en&scale=115&long=1&notice=0" },
  { name: "saves-ru-long", query: "screen=saves&lang=ru&long=1" },
  // At the largest scale a row still takes one line: "keep a copy" and "delete" show their glyph.
  { name: "saves-en-130", query: "screen=saves&lang=en&scale=130", layout: "tight" },
  { name: "saves-ru-130", query: "screen=saves&lang=ru&scale=130&notice=0", layout: "tight" },
  { name: "saves-confirm-ru", query: "screen=saves&lang=ru&notice=0", click: '[data-testid="save-delete-tehal-manual-1"]' },
];

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

function serve(root: string): Promise<{ url: string; close(): Promise<void> }> {
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0] ?? "/");
    // The game's models for the title's picture lie outside the built demo.
    const folder = path.startsWith("/kit/") ? KIT_DIR : root;
    const file = resolve(folder, path.startsWith("/kit/") ? path.slice("/kit/".length) : `.${path.endsWith("/") ? `${path}index.html` : path}`);
    if ((file !== folder && !file.startsWith(folder + sep)) || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end("not found");
      return;
    }
    response.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    response.end(readFileSync(file));
  });
  return new Promise((done, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      done({
        url: `http://127.0.0.1:${port}/`,
        close: () =>
          new Promise<void>((closed) => {
            server.close(() => {
              closed();
            });
            server.closeAllConnections();
          }),
      });
    });
  });
}

// Runs in the page. Returns the problems found, as plain sentences for the log.
const LAYOUT_CHECK = `((expected, modal) => {
  const problems = [];
  const root = document.getElementById("ui-root");
  const PANELS = 'section:not([role="alertdialog"]), nav[data-testid], aside[data-testid], [data-testid="undo-chip"], [data-goal], [data-goals], [data-panel-failed]';
  const seen = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden"; };
  const name = (el) => el.tagName.toLowerCase() + (el.dataset.testid ? "#" + el.dataset.testid : "") + (el.getAttribute("aria-label") ? "[" + el.getAttribute("aria-label") + "]" : "") + (el.dataset.goal ? "[goal " + el.dataset.goal + "]" : "");
  const inWindow = (r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  if (getComputedStyle(root).pointerEvents !== "none") problems.push("#ui-root takes the pointer");
  const panels = [...root.querySelectorAll(PANELS)].filter(seen);
  if (panels.length < 2) problems.push("fewer than two panels are visible");
  for (const id of expected) {
    const el = root.querySelector('[data-testid="' + id + '"]');
    if (!el || !seen(el)) problems.push("expected panel is not on screen: " + id);
  }
  for (const panel of panels) {
    const r = panel.getBoundingClientRect();
    if (getComputedStyle(panel).pointerEvents !== "auto") problems.push(name(panel) + " does not take the pointer");
    if (!inWindow(r)) problems.push(name(panel) + " is cut off by the window");
  }
  for (let i = 0; i < panels.length; i++) for (let j = i + 1; j < panels.length; j++) {
    const a = panels[i].getBoundingClientRect(), b = panels[j].getBoundingClientRect();
    if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) problems.push(name(panels[i]) + " overlaps " + name(panels[j]));
  }
  for (const el of root.querySelectorAll("span, button, p, h2, h3, kbd")) {
    if (!seen(el) || el.textContent.trim() === "") continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") problems.push("clipped text: " + el.textContent.trim());
    const panel = el.closest(PANELS + ', [role="alertdialog"]');
    // Inside a scrolling body a line may lie below the fold; it must still not leave the panel sideways.
    const scrolls = el.closest('[data-scrolls="yes"]');
    if (panel) { const r = el.getBoundingClientRect(), p = panel.getBoundingClientRect(); if (r.left < p.left - 0.5 || r.right > p.right + 0.5 || (!scrolls && (r.top < p.top - 0.5 || r.bottom > p.bottom + 0.5))) problems.push("text leaves its panel: " + el.textContent.trim()); }
  }
  // Every control of the new panels carries a stable data-testid (M1-49 needs them).
  for (const el of root.querySelectorAll("nav button, aside button, [data-testid='build-tray'] button, [role='alertdialog'] button")) {
    if (!el.dataset.testid) problems.push("a control has no data-testid: " + el.textContent.trim());
  }
  const drawer = root.querySelector('[data-testid="inspector"]');
  if (drawer && drawer.getBoundingClientRect().width > innerWidth / 3 + 0.5) problems.push("the inspector is wider than a third of the window");
  const refusal = root.querySelector('[data-testid="refusal-message"]');
  if (refusal) {
    const r = refusal.getBoundingClientRect();
    if (!inWindow(r)) problems.push("the refusal message is cut off by the window");
    if (getComputedStyle(refusal).pointerEvents !== "none") problems.push("the refusal message takes the pointer");
    for (const panel of panels) { const b = panel.getBoundingClientRect(); if (r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom) problems.push("the refusal message at its demo point lies over " + name(panel)); }
  }
  const dialog = root.querySelector('[role="alertdialog"]');
  if (dialog && !inWindow(dialog.getBoundingClientRect())) problems.push("the confirmation is cut off by the window");
  const free = document.elementFromPoint(innerWidth / 2, innerHeight / 2 + 60);
  if (modal) {
    if (!dialog) problems.push("no confirmation is open");
    for (const [x, y] of [[20, innerHeight / 2], [innerWidth / 2, innerHeight - 30], [innerWidth - 30, 30]]) {
      const hit = document.elementFromPoint(x, y);
      if (!hit || !hit.closest('[data-testid="confirm-scrim"]')) problems.push("something under the confirmation can be reached at " + x + "," + y);
    }
  } else {
    if (!free || free.id !== "map") problems.push("free space does not belong to the map");
    const first = panels[0].getBoundingClientRect();
    const onPanel = document.elementFromPoint(first.left + first.width / 2, first.top + first.height / 2);
    if (!onPanel || !root.contains(onPanel)) problems.push("a panel does not receive the pointer");
  }
  return { problems, panels: [...panels, ...(refusal ? [refusal] : []), ...(dialog ? [dialog] : [])].map((panel) => { const r = panel.getBoundingClientRect(); return name(panel) + " " + Math.round(r.left) + "," + Math.round(r.top) + " " + Math.round(r.width) + "x" + Math.round(r.height); }) };
})`;

// Runs in the page on a front screen. Returns the problems found, as plain sentences.
const FRONT_CHECK = `(() => {
  const problems = [];
  const root = document.getElementById("ui-root");
  const seen = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.visibility !== "hidden"; };
  const name = (el) => el.dataset.testid || el.tagName.toLowerCase();
  const scrolls = (el) => { for (let p = el.parentElement; p && p !== root; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if (o === "auto" || o === "scroll") return true; } return false; };
  for (const el of root.querySelectorAll("button")) if (!el.dataset.testid) problems.push("a button has no data-testid: " + el.textContent.trim());
  const ids = [...root.querySelectorAll("[data-testid]")].map((el) => el.dataset.testid);
  for (const id of new Set(ids)) if (ids.filter((other) => other === id).length > 1) problems.push("data-testid used twice: " + id);
  for (const el of root.querySelectorAll("[data-testid], button, h1, h2, p, time")) {
    if (!seen(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.left < -0.5 || r.right > innerWidth + 0.5) problems.push(name(el) + " is cut off at the side of the window");
    if (!scrolls(el) && (r.top < -0.5 || r.bottom > innerHeight + 0.5)) problems.push(name(el) + " is cut off by the window");
  }
  for (const el of root.querySelectorAll("*")) {
    if (el instanceof SVGElement || !seen(el)) continue;
    const s = getComputedStyle(el);
    if ((s.overflowY === "auto" || s.overflowX === "auto") && el.scrollWidth > el.clientWidth + 1) problems.push(name(el) + " scrolls sideways");
    if (s.display !== "inline" && s.overflowX === "visible" && el.children.length === 0 && el.textContent.trim() !== "" && el.scrollWidth > el.clientWidth + 1) problems.push("clipped text: " + el.textContent.trim());
  }
  for (const el of root.querySelectorAll("button, span, p, h1, h2, time, li")) {
    if (!seen(el) || el.textContent.trim() === "") continue;
    const box = el.closest("section, nav, [role=alertdialog]");
    if (!box || box === el) continue;
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (r.left < b.left - 0.5 || r.right > b.right + 0.5) problems.push("text leaves its plate: " + el.textContent.trim().slice(0, 40));
  }
  // The cord of a city: unbroken from its first knot to its last, and no further.
  const px = (el, pseudo) => { const s = getComputedStyle(el, pseudo); return s.display === "none" ? 0 : parseFloat(s.height) || 0; };
  for (const city of root.querySelectorAll('[data-testid^="saves-city-"]')) {
    const rows = [...city.querySelectorAll("li[data-kind]")];
    rows.forEach((row, index) => {
      const knot = row.querySelector("[data-knot]");
      if (!knot) { problems.push(row.dataset.testid + " has no knot"); return; }
      const k = knot.getBoundingClientRect(), r = row.getBoundingClientRect(), strand = knot.parentElement;
      if (Math.abs(k.width - k.height) > 0.5) problems.push("the knot of " + row.dataset.testid + " is not round");
      const centre = k.top + k.height / 2;
      const above = px(strand, "::before"), below = px(strand, "::after") + px(row, "::after");
      const wantAbove = index === 0 ? 0 : centre - r.top, wantBelow = index === rows.length - 1 ? 0 : r.bottom - centre;
      if (Math.abs(above - wantAbove) > 1) problems.push("the cord above the knot of " + row.dataset.testid + " is " + above + " long, not " + wantAbove);
      if (Math.abs(below - wantBelow) > 1) problems.push("the cord below the knot of " + row.dataset.testid + " is " + below + " long, not " + wantBelow);
    });
  }
  // An action shown by its glyph alone still has a glyph to show and a tip that names it.
  const table = root.querySelector('[data-testid="saves-table"]');
  if (table && table.dataset.layout === "tight") for (const el of table.querySelectorAll('[data-testid^="save-export-"], [data-testid^="save-delete-"]')) {
    const glyph = el.querySelector("svg");
    if (!glyph || !seen(glyph)) problems.push(el.dataset.testid + " shows neither a word nor a glyph");
    if (!el.title || el.textContent.trim() === "") problems.push(el.dataset.testid + " has no name or no tip");
  }
  return { problems, layout: table ? table.dataset.layout : null, buttons: [...root.querySelectorAll("button:not(:disabled)")].filter((el) => !el.closest("[inert]")).map((el) => el.dataset.testid) };
})()`;

// What has the focus now, and whether its focus ring shows.
const FOCUS_STATE = `(() => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const s = getComputedStyle(el);
  return { id: el.dataset.testid || el.tagName.toLowerCase(), ring: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2 };
})()`;

async function frontShots(context: { newPage(): Promise<Page> }, url: string): Promise<boolean> {
  let failed = false;
  for (const variant of FRONT_VARIANTS) {
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto(`${url}?${variant.query}`, { waitUntil: "load", timeout: 30_000 });
    await page.waitForFunction("window.__uiFront && window.__uiFront.ready", undefined, { timeout: 10_000 });
    await page.waitForFunction("document.querySelector('[data-testid=title-picture]').dataset.shown === 'yes'", undefined, { timeout: 30_000 });
    if (variant.click !== undefined) await page.click(variant.click);
    await page.evaluate("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
    const path = resolve(OUT_DIR, `ui-front-${variant.name}.png`);
    await page.screenshot({ path });
    const result = (await page.evaluate(FRONT_CHECK)) as { problems: string[]; layout: string | null; buttons: string[] };
    if (variant.layout !== undefined && result.layout !== variant.layout) {
      result.problems.push(`the list of saves is laid out "${String(result.layout)}", not "${variant.layout}"`);
    }
    // Tab through the screen: every enabled control must take the focus and show its ring.
    const reached = new Set<string>();
    for (let step = 0; step < result.buttons.length + 3; step++) {
      await page.keyboard.press("Tab");
      const focus = (await page.evaluate(FOCUS_STATE)) as { id: string; ring: boolean } | null;
      if (focus === null) continue;
      reached.add(focus.id);
      if (!focus.ring) result.problems.push(`${focus.id} takes the focus without a visible ring`);
    }
    for (const id of result.buttons) {
      if (!reached.has(id)) result.problems.push(`${id} is not reached with the Tab key`);
    }
    if (variant.click !== undefined) {
      // The question by keyboard: Escape keeps the save and hands the focus back; then
      // Enter asks again, Tab moves to "delete", Enter deletes, and the row is gone.
      const opener = `document.querySelector(${JSON.stringify(variant.click)})`;
      const settle = "new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 0))))";
      await page.keyboard.press("Escape");
      await page.evaluate(settle);
      if (!(await page.evaluate(`document.activeElement === ${opener}`))) result.problems.push("Escape did not hand the focus back to the delete button");
      await page.keyboard.press("Enter");
      await page.evaluate(settle);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await page.evaluate(settle);
      if (await page.evaluate(`${opener} !== null`)) result.problems.push("the confirmed delete did not remove the row");
      if (await page.evaluate("document.querySelector('[role=alertdialog]') !== null")) result.problems.push("the question stayed open after the delete");
      if (!(await page.evaluate("document.activeElement !== null && document.activeElement.tagName === 'SECTION'"))) result.problems.push("the focus was lost after the delete");
    }
    const problems = [...new Set([...result.problems, ...errors.map((error) => `page error: ${error}`)])];
    console.log(`${problems.length === 0 ? "ok  " : "FAIL"} ${variant.name}: ${path}`);
    console.log(`       ${result.buttons.length} controls reached by keyboard${result.layout === null ? "" : `; rows laid out "${result.layout}"`}`);
    for (const problem of problems) console.log(`     ! ${problem}`);
    failed ||= problems.length > 0;
    await page.close();
  }
  return failed;
}

async function main(): Promise<void> {
  if (!process.argv.includes("--no-build") || !existsSync(resolve(BUILD_DIR, "index.html"))) {
    execFileSync("pnpm", ["--filter", "@rc/ui", "demo:build"], { cwd: PACKAGE_DIR, stdio: ["ignore", 2, 2] });
  }
  mkdirSync(OUT_DIR, { recursive: true });
  const require = createRequire(import.meta.url);
  const playwright = require("playwright") as { chromium: { launch(options: { headless: boolean }): Promise<Browser> } };
  const server = await serve(BUILD_DIR);
  const browser = await playwright.chromium.launch({ headless: true });
  let failed = false;
  try {
    const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    for (const variant of VARIANTS) {
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      await page.goto(`${server.url}?${variant.query}`, { waitUntil: "load", timeout: 30_000 });
      await page.waitForFunction("window.__uiDemo && window.__uiDemo.ready", undefined, { timeout: 10_000 });
      // Two frames, so that the goal row has been measured and has settled.
      await page.evaluate("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
      const result = (await page.evaluate(`${LAYOUT_CHECK}(${JSON.stringify(variant.expect ?? [])}, ${variant.modal === true})`)) as { problems: string[]; panels: string[] };
      if (variant.modal !== true) {
        // A click on free space must reach the map; a click on the pause button must not.
        const free: [number, number] = [WIDTH / 2, HEIGHT / 2 + 60];
        await page.mouse.click(free[0], free[1]);
        const pause = (await page.evaluate(
          '(() => { const r = document.querySelector(\'[data-time="pause"]\').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()',
        )) as [number, number];
        const before = (await page.evaluate("window.__uiDemo.bridge.current().paused")) as boolean;
        await page.mouse.click(pause[0], pause[1]);
        const state = (await page.evaluate("[window.__uiDemo.mapClicks, window.__uiDemo.bridge.current().paused]")) as [number, boolean];
        if (state[0] !== 1) result.problems.push(`the map received ${state[0]} clicks instead of 1`);
        if (state[1] === before) result.problems.push("the pause button did not toggle the pause");
        await page.mouse.click(pause[0], pause[1]);
        await page.mouse.move(free[0], free[1]);
      }
      await page.evaluate("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
      const path = resolve(OUT_DIR, `ui-shell-${variant.name}.png`);
      await page.screenshot({ path });
      const expectedErrors = variant.query.includes("fail=") ? 0 : errors.length;
      const problems = [...result.problems, ...(expectedErrors > 0 ? errors.map((error) => `page error: ${error}`) : [])];
      console.log(`${problems.length === 0 ? "ok  " : "FAIL"} ${variant.name}: ${path}`);
      for (const panel of result.panels) console.log(`       ${panel}`);
      for (const problem of problems) console.log(`     ! ${problem}`);
      failed ||= problems.length > 0;
      await page.close();
    }
    failed = (await frontShots(context, server.url)) || failed;
  } finally {
    await browser.close();
    await server.close();
  }
  if (failed) process.exitCode = 1;
}

await main();
