// The one place for news and the strip of the tool in a window held upright (D_upright_one_line),
// walked by touch on towns played in Node: a fire that starts, plots the flood missed, a town of
// some 75 people whose Council asks its question.
//
//   - at most one plate of news stands over the map, and never a card nobody asked for
//   - news that is no warning only counts on the bell; the log marks it as new
//   - a warning is one line of at most two rows; a press opens its card, "show me" and the cross take it off
//   - the voice's words share the place, and are in the log
//   - with a tool in hand the tool's strip has the place of the goals and the buttons; warnings and
//     the voice wait, a fire does not
//   - the draft's bar, a refusal and the open tray lie over none of the controls
//   - over an open panel a danger stands on its upper edge; the interface one size larger (115 %) holds too
//   - one Escape puts the tool away and brings the row back, one more does nothing
//
// It says for every stop how much of the window no plate covers. That is counted on the page, on a
// grid of 4 px: every element of the interface with a fill of its own covers its box.
//
// `--dist <folder>` measures another build (for a "before"); `--upright 402x690` walks one window.
// Pictures: shots-out/one-line-<window>-<stop>.png.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic, type BrowserPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { holdCard } from "./heraldWords.js";
import { REPO_ROOT, SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { openScene } from "./playScenes.js";

interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

/** The smallest phone the arrangement was drawn for, whole and with a browser's bars, a narrower one in both languages, and a large one. */
const WINDOWS = [
  { width: 402, height: 874, language: "RU" }, { width: 402, height: 690, language: "RU" }, { width: 360, height: 740, language: "RU" },
  { width: 360, height: 740, language: "EN" }, { width: 440, height: 956, language: "EN" },
] as const;
/** The least of a window that stays free with a tool in hand, a danger's line included, in the lowest window walked. It was 70 with the build bar in one row; two rows of buttons for a finger cost the rest (D_two_rows_to_build). */
const FREE_BUILDING = 62;
/** What a phone keeps at its edges when the page is on the home screen: the clock's row and the home bar. */
const SAFE = { top: 59, bottom: 34 } as const;

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;

const FREE_SHARE = `(() => {
  const step = 4, across = Math.ceil(innerWidth / step), down = Math.ceil(innerHeight / step), covered = new Uint8Array(across * down);
  for (const one of document.querySelectorAll("#ui-root *")) {
    const style = getComputedStyle(one);
    const parts = style.backgroundColor.match(/[\\d.]+/g) ?? [];
    if (style.visibility === "hidden" || style.backgroundColor === "transparent" || (parts.length === 4 && Number(parts[3]) < 0.3)) continue;
    const box = one.getBoundingClientRect();
    for (let y = Math.max(0, Math.round(box.top / step)); y < Math.min(down, Math.round(box.bottom / step)); y++)
      for (let x = Math.max(0, Math.round(box.left / step)); x < Math.min(across, Math.round(box.right / step)); x++) covered[y * across + x] = 1;
  }
  return Math.round(1000 - covered.reduce((sum, cell) => sum + cell, 0) * 1000 / covered.length) / 10;
})()`;

/** The towns of the walk; written once and used again. */
function scenes(): string {
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  for (const [name, command] of [["r1-fire", "round1-scenes"], ["question-eve", "question-scenes"]] as const) {
    if (!existsSync(resolve(folder, `${name}.json`))) execFileSync("pnpm", ["--filter", "@rc/settler", command, "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
  }
  return folder;
}

export async function runOneLineWalk(args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = scenes();
  const server = await serveStatic(args.get("dist") ?? WEB_BUILD_DIR);
  const browser = await launchBrowser({ gpu: false, headed: false, channel: null });
  try {
    for (const window of WINDOWS) {
      if (args.has("upright") && args.get("upright") !== `${String(window.width)}x${String(window.height)}`) continue;
      const context = await browser.newContext({ viewport: { width: window.width, height: window.height }, deviceScaleFactor: 2, hasTouch: true });
      const page = await context.newPage();
      const name = `${String(window.width)}x${String(window.height)}-${window.language.toLowerCase()}`;
      page.on("pageerror", (error) => void problems.push(`${name}: page error: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(`${name}: console error: ${message.text()}`);
      });
      try {
        await walk(page, name, window, new URL(`${server.url}?debug=1&sw=0&dpr=1&lang=${window.language}`), folder, (problem) => void problems.push(`${name}, ${problem}`));
      } catch (error) {
        problems.push(`${name}: the walk stopped: ${String(error instanceof Error ? error.message : error).slice(0, 400)}`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}

async function walk(page: BrowserPage, name: string, window: (typeof WINDOWS)[number], game: URL, folder: string, report: (problem: string) => void): Promise<void> {
  let stop = "start";
  const fail = (problem: string): void => report(`${stop}: ${problem}`);
  const ask = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const one = (selector: string): string => `document.querySelector(${JSON.stringify(selector)})`;
  const textOf = (selector: string): Promise<string> => ask<string>(`(${one(selector)}?.innerText ?? "").replace(/\\s+/g, " ").trim()`);
  const box = (selector: string): Promise<Box | null> => ask<Box | null>(`(() => { const r = ${one(selector)}?.getBoundingClientRect(); return r === undefined || r.width === 0 ? null : { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; })()`);
  const tap = async (selector: string): Promise<void> => {
    await page.locator(selector).tap({ timeout: 15_000 });
    await sleep(400);
  };
  const tapMap = async (point: { readonly x: number; readonly y: number }): Promise<void> => {
    await page.touchscreen.tap(point.x, point.y);
    await sleep(500);
  };
  const comes = async (selector: string, longest: number): Promise<boolean> => {
    for (let waited = 0; waited < longest; waited += 100) {
      if ((await count(selector)) > 0) return true;
      await sleep(100);
    }
    return false;
  };
  const pause = async (): Promise<void> => {
    if (!(await ask<boolean>("window.__game.paused"))) await tap('[data-time="pause"]');
  };
  const PLATES = [id("news-line"), id("herald-card"), id("voice-strip"), id("update-card"), id("slow-offer")];
  /** What stands over the map, whether the controls are whole, and how much of the window is free. */
  const look = async (picture = true): Promise<number> => {
    const plates = await count(PLATES.join(", "));
    if (plates > 1) fail(`${String(plates)} plates of news stand over the map`);
    const building = (await count(id("hand-chip"))) > 0;
    const sheet = (await count(`${id("herald-log")}, ${id("inspector")}`)) > 0;
    const top = building ? [id("hand-put-away")] : [id("herald-bell"), id("menu-button"), id("letter-reopen"), id("book-button")];
    const row = ['[data-time="pause"]', '[data-time="step"]', id("overview-open"), id("view-turn-counter"), id("view-turn-clockwise"), id("view-zoom-out"), id("view-zoom-in"), id("dock-category-roads"), id("dock-demolish")];
    const loose = [id("news-line"), id("herald-card"), id("voice-strip"), id("draft-bar"), id("hand-bar"), id("hand-chip"), id("overview"), id("build-tray"), id("question-tile"), id("undo-chip")];
    const bad = await ask<string[]>(`(() => {
      const bad = [];
      for (const [selectors, needed] of [[${JSON.stringify([...top, ...(sheet ? [] : row)])}, true], [${JSON.stringify(loose)}, false]]) for (const selector of selectors) {
        const it = document.querySelector(selector);
        if (it === null) { if (needed) bad.push(selector + " is not there"); continue; }
        const r = it.getBoundingClientRect();
        if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) bad.push(selector + " leaves the window");
        const over = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
        if (needed && !it.contains(over)) bad.push("something lies over " + selector);
      }
      const plates = [...document.querySelectorAll(${JSON.stringify([...loose, id("camera-cluster"), id("build-dock")].join(", "))})].map((it) => [it.dataset.testid, it.getBoundingClientRect(), it]);
      for (const [a, p, x] of plates) for (const [b, q, y] of plates)
        if (a < b && !x.contains(y) && !y.contains(x) && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1 && !${String(sheet)}) bad.push(a + " and " + b + " lie over each other");
      return bad;
    })()`);
    for (const problem of bad) fail(problem);
    const keys = await ask<string>("(document.getElementById('ui-root').innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]|\\{[A-Za-z0-9]+\\}/g) ?? []).join(' ')");
    if (keys !== "") fail(`text keys or unfilled places are on the screen: ${keys}`);
    const free = await ask<number>(FREE_SHARE);
    console.log(`  ${name}, ${stop}: ${free.toFixed(1)}% of the window is free`);
    if (picture) writeFileSync(resolve(SHOTS_OUT_DIR, `one-line-${name}-${stop}.png`), await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
    return free;
  };
  /** One line: no higher than two rows of text and at least a thumb high; its two buttons are thumbs wide. */
  const lineIsLow = async (plate: string, away: string): Promise<void> => {
    const [line, cross] = [await box(plate), await box(away)];
    if (line === null || cross === null) return fail(`no ${plate}`);
    if (line.y1 - line.y0 < 43.5 || line.y1 - line.y0 > 56) fail(`the line is ${(line.y1 - line.y0).toFixed(0)} px high`);
    if (cross.x1 - cross.x0 < 43.5) fail(`the cross of the line is ${(cross.x1 - cross.x0).toFixed(0)} px wide`);
  };

  await page.goto(`${game.origin}/?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
  // The line of facts of `debug=1` is not of the game and lies over the status: not in these pictures.
  const open = async (scene: string): Promise<void> => {
    await openScene(page, game, folder, scene);
    await ask('void document.getElementById("view-facts")?.remove()');
  };
  await page.waitForFunction(`${one(id("title-screen"))} !== null`, undefined, { timeout: 60_000 });

  // ---- A house takes fire: a line at rest, the same line with a tool in hand and over an open panel. ----
  stop = "danger";
  const burning = async (): Promise<void> => {
    await open("r1-fire");
    if (!(await comes(`${id("news-line")}[data-pressing="yes"]`, 20_000))) fail("no line tells of the fire");
    await pause();
  };
  // The line stands for its seconds of the real clock, and a busy machine takes longer for these stops: then the fire is opened anew.
  const stillThere = async (): Promise<boolean> => {
    if ((await count(id("news-line"))) > 0) return true;
    await burning();
    return false;
  };
  await burning();
  await lineIsLow(id("news-line"), id("news-dismiss"));
  await look();
  // A panel over the lower part of the window: the line stands on its upper edge.
  stop = "danger-panel";
  for (const down of [0.45, 0.5, 0.55, 0.4, 0.6]) {
    if ((await count(id("inspector"))) > 0) break;
    await tapMap({ x: window.width / 2, y: window.height * down });
  }
  const [panel, above] = [await box(id("inspector")), await box(id("news-line"))];
  if (panel === null) fail("no tap opened a panel");
  else if (above === null || above.y1 > panel.y0 + 0.5) fail("the fire's line does not stand above the open panel");
  await look();
  await tap(id("inspector-close"));
  stop = "danger-tool";
  await stillThere();
  await tap(id("dock-category-water_food"));
  if ((await count(id("news-line"))) !== 1) fail("the open tray hides the fire's line");
  // One thing to build: the category gives it at once.
  await tap(id("dock-category-care"));
  if ((await count(id("news-line"))) !== 1) fail("the fire's line went with the tool in hand");
  if ((await count(id("voice-strip"))) !== 0) fail("the voice's words stand over the town that is built in");
  if ((await count(id("herald-bell"))) !== 0) fail("the bell stands beside the tool's strip");
  if ((await look()) < FREE_BUILDING) fail("too little of the map is left with a tool in hand");
  stop = "danger-card";
  if (!(await stillThere())) await tap(id("dock-category-care"));
  await tap(id("news-open"));
  if ((await count(id("herald-card"))) !== 1) fail("a press on the line did not open its card");
  await look();
  await tap(id("herald-dismiss"));
  if ((await count(PLATES.join(", "))) !== 0) fail("the cross did not take the card off");
  stop = "escape";
  await page.keyboard.press("Escape");
  await sleep(300);
  if ((await ask<string>("window.__game.tool")) !== "inspect" || (await count(id("herald-bell"))) !== 1) fail("one Escape did not put the tool away and bring the row back");
  await page.keyboard.press("Escape");
  await sleep(300);
  if ((await count(id("game-menu"))) !== 0) fail("a second Escape opened the menu");

  // The card is gone and the house still burns: the whole bell says so, until the fire is over.
  stop = "danger-bell";
  const gravest = (): Promise<string> => ask<string>(`${one(id("herald-bell"))}?.dataset.gravest ?? ""`);
  const burns = `${id("herald-now")} ${id("herald-line")}[data-topic="fire.burning"]`;
  if ((await gravest()) !== "danger") fail(`a house burns and the bell shows "${await gravest()}"`);
  await look();
  await tap(id("herald-bell"));
  if ((await count(burns)) !== 1) fail("the fire is not under \"Now\" in the journal");
  await look();
  await tap('[data-time="pause"]').catch(() => page.keyboard.press("Space"));
  for (let waited = 0; waited < 90_000 && (await count(burns)) > 0; waited += 500) await sleep(500);
  if ((await count(burns)) > 0) fail("the fire does not leave \"Now\"");
  if ((await gravest()) === "danger") fail("the fire is over and the bell still shows a danger");
  if ((await count(`${id("herald-before")} ${id("herald-line")}[data-topic="fire.burning"][data-over="yes"]`)) < 1) fail("the fire that is over does not stand under \"Before\"");
  await tap(id("herald-log-close"));

  // ---- Plots the flood missed: the voice first, then the warning; its card and "show me". ----
  stop = "voice";
  await open("r1-dryplot");
  let said = "";
  if (!(await comes(id("voice-strip"), 20_000))) fail("the voice's words do not come");
  else {
    await lineIsLow(id("voice-strip"), id("voice-dismiss"));
    await look();
    said = (await textOf(`${id("voice-strip")} [data-value="words"]`)).slice(0, 24);
    await tap(id("voice-dismiss"));
  }
  stop = "warning";
  if (!(await comes(`${id("news-line")}[data-severity="warning"]`, 20_000))) fail("no line tells of the plots without silt");
  else {
    // Held as a mouse holds it: a busy machine looks later than the line stands.
    await holdCard(page);
    await pause();
    // The voice speaks twice here, of the flood and of the plots; while it has the one place the warning waits behind it.
    if (await comes(id("voice-strip"), 2000)) {
      await tap(id("voice-dismiss"));
      await holdCard(page);
    }
    if (!(await comes(id("news-line"), 5000))) fail("the warning does not come back after the voice");
    await lineIsLow(id("news-line"), id("news-dismiss"));
    await look();
    stop = "warning-card";
    await tap(id("news-open"));
    if ((await count(`${id("herald-card")} [data-value="advice"]`)) !== 1 || (await count(id("herald-book"))) !== 1) fail("the open card lacks its advice or the way to the Almanac");
    await look();
    await tap(id("herald-show"));
    if ((await count(id("herald-card"))) !== 0) fail("the card stayed over the place it led to");
    await page.keyboard.press("Escape");
  }
  // The warning waited for the voice; what the voice said is in the journal.
  stop = "voice-log";
  await tap(id("herald-bell"));
  const logged = await ask<string>(`[...document.querySelectorAll('${id("herald-line")}[data-topic^="voice."]')].map((it) => it.innerText).join(" ").replace(/\\s+/g, " ")`);
  if (said === "" || !logged.includes(said)) fail("the words the voice said are not in the log");
  await tap(id("herald-log-close"));

  // ---- Some 75 people, the year turns, the Council asks: the bell counts, and nothing stands in the way. ----
  stop = "rest";
  await open("question-eve");
  if (!(await comes(id("question-tile"), 60_000))) fail("the question's tile does not come");
  await sleep(1500);
  await pause();
  if ((await count(id("herald-card"))) !== 0) fail("news that is no warning opened a card");
  const news = await ask<number>(`Number(${one(id("herald-bell"))}?.dataset.unread ?? "0")`);
  if (news < 1) fail("the bell counts nothing");
  await look();
  stop = "log";
  await tap(id("herald-bell"));
  const marked = await count(`${id("herald-line")} [data-value="fresh"]`);
  if (marked < news) fail(`the bell counted ${String(news)} and the log marks ${String(marked)} as new`);
  if ((await ask<string>(`${one(id("herald-bell"))}?.dataset.unread`)) !== "0") fail("the bell still counts what the open log shows");
  await look();
  await tap(id("herald-log-close"));

  stop = "tray";
  await tap(id("dock-category-water_food"));
  await look();
  stop = "tool";
  await tap(id("dock-category-homes"));
  if ((await count(PLATES.join(", "))) !== 0) fail("news stands over the map with a tool in hand");
  if ((await count(id("question-tile"))) !== 0) fail("the question stands over the map with a tool in hand");
  if ((await count('[data-value="tap"]')) !== 1) fail("the strip does not say what a tap does");
  if ((await look()) < FREE_BUILDING) fail("too little of the map is left with a tool in hand");
  // A free place for a lot: taps on a grid until the draft is allowed, and one until it is refused.
  const verdict = (): Promise<string> => ask<string>(`${one(id("draft-bar"))}?.dataset.verdict ?? ""`);
  const spots = [0.35, 0.45, 0.55, 0.25, 0.65].flatMap((down) => [0.5, 0.25, 0.75].map((across) => ({ x: window.width * across, y: window.height * down })));
  const until = async (wanted: (verdict: string) => boolean): Promise<{ readonly x: number; readonly y: number } | null> => {
    for (const spot of spots) {
      await tapMap(spot);
      if (wanted(await verdict())) return spot;
    }
    return null;
  };
  stop = "draft";
  const place = await until((now) => now === "allowed" || now === "warned");
  if (place === null) fail("no draft of a lot is allowed anywhere");
  else {
    await look();
    await tap(id("draft-confirm"));
    stop = "built";
    if ((await count(id("undo-chip"))) !== 1) fail('"undo" does not stand in the strip');
    if ((await count('[data-value="tap"]')) !== 0) fail("the hint on tapping stayed after something was built by touch");
    await look();
    stop = "refused-draft";
    await tapMap(place);
    if ((await verdict()) !== "refused") fail(`a lot on the lot is "${await verdict()}", not refused`);
    await look();
    await tap(id("draft-discard"));
    // A refusal with no draft standing comes from a mouse's click; it stands above the controls and leads to the Almanac.
    stop = "refusal";
    await page.mouse.move(place.x, place.y);
    await page.mouse.down();
    await page.mouse.up();
    if (!(await comes(id("refusal-message"), 3000))) fail("the refusal is not said");
    else await look();
    await tap(id("hand-put-away"));
  }
  stop = "after";
  if ((await count(id("undo-chip"))) !== 1) fail('"undo" does not stand in the row of controls');
  await look();
  stop = "overview";
  await tap(id("overview-open"));
  await tap(id("layer-water"));
  await look();
  stop = "layer";
  await tap(id("overview-open"));
  if ((await count(id("overview"))) !== 0) fail("the button did not fold the overview");
  if ((await textOf(id("overview-open"))) === "") fail("a layer is shown and nothing on the screen names it");
  await look();
  // The guide's line and the letter are where they were.
  stop = "guide";
  if ((await count(id("guide-switch"))) === 1) {
    await tap(id("guide-switch"));
    await look();
    await tap(id("guide-switch"));
  }
  stop = "safe-areas";
  await ask(`(() => { const s = document.documentElement.style; s.setProperty("--rc-safe-top", "${String(SAFE.top)}px"); s.setProperty("--rc-safe-bottom", "${String(SAFE.bottom)}px"); })()`);
  await tap(id("dock-category-water_food"));
  await tap(id("build-card-well"));
  await look();
  // The interface one size larger, with a tool in hand, and at rest.
  stop = "larger-tool";
  await ask('void (document.documentElement.style.fontSize = "115%")');
  await look();
  stop = "larger-rest";
  await tap(id("hand-put-away"));
  await look();
  const error = await ask<string | null>("window.__game.error ?? null");
  if (error !== null) fail(`the game stopped: ${error}`);
  if ((await ask<number>("window.__game.hashFailures")) !== 0) fail("the view changed the state");
}
