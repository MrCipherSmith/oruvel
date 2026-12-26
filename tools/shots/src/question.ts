// `pnpm shot --question`: the Council's question of the year in the browser (decision
// D_council_question), on the built page with real clicks. A question comes at the start of
// the second year and ends at its end, so the walk opens three saves of one town, each two
// seconds before the moment (tools/settler, `question-scenes`: ordinary commands in the real
// core, no developer command):
//
//   1. it comes: a card and a small tile, no sheet over the town, and the clock runs on; the
//      card's button opens the letter and the clock stands; Space puts it aside unanswered
//   2. the town is opened again with the question still waiting; it is taken on at the tile
//      and stands there as a sign, so much of so much and the days left; its words at a press;
//      the town is opened once more, and the same question runs on
//   3. declined in another copy of the town: nothing is taken, nothing is left on the screen
//   4. met: the card and the rings; missed: the card, and the purse as it was
//
// In a full window, a low one and two tall ones, with the guide, the overview, the Herald's
// cards, a category of the dock and a building's drawer open, the tile may touch none of
// them; the letter lies inside the window with both answers in sight, in both languages.
// Pictures in `shots-out/`: question-*.png. It returns the list of problems.

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { openScene } from "./playScenes.js";
import { decodePng, lumaVariance } from "./png.js";

const SIZES = [{ width: 1280, height: 800 }, { width: 402, height: 874 }, { width: 826, height: 378 }, { width: 820, height: 1180 }] as const;
const FULL = SIZES[0];
const MIN_LUMA_VARIANCE = 50;
const READY_MS = 120_000;
/** Everything the question's tile and words must leave free, by its mark in the page. */
const OTHERS = [
  "guide", "guide-restore", "overview", "herald-card", "herald-chip", "herald-chips", "news-line", "voice-strip", "hand-chip", "herald-bell", "build-dock", "build-tray", "inspector", "menu-button", "layer-buttons", "guide-switch", "goals", "time-control", "status",
] as const;
interface Open { readonly taken: boolean; readonly kind: string; readonly current: number; readonly target: number; readonly daysLeft: number; readonly daysToAnswer: number; readonly rings: number }
interface Facts { readonly open: Open | null; readonly met: number; readonly missed: number; readonly declined: number }
const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const label = (size: { width: number; height: number }): string => `${String(size.width)}x${String(size.height)}`;

export async function runQuestionWalk(): Promise<string[]> {
  const problems: string[] = [];
  const fail = (what: string): void => void problems.push(`question: ${what}`);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/settler", "question-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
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
    const facts = (): Promise<Facts> => ask<Facts>("JSON.parse(JSON.stringify(window.__game.question))");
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
    const textOf = async (name: string): Promise<string> => (await page.locator(id(name)).innerText({ timeout: 10_000 })).replace(/\s+/g, " ").trim();
    const shoot = async (name: string, wait = 600): Promise<void> => {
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
    /** Each of these lies inside the window and nothing in it is cut off. */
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
    /** The question's own box touches no other panel. */
    const apart = async (name: string, where: string): Promise<void> => {
      const hits = await ask<string[]>(`(() => {
        const mine = document.querySelector('${id(name)}')?.getBoundingClientRect();
        if (!mine) return ["nothing: it is not there"];
        const found = [];
        for (const other of ${JSON.stringify(OTHERS)}) for (const one of document.querySelectorAll('[data-testid="' + other + '"]')) {
          const box = one.getBoundingClientRect();
          if (box.width === 0 || box.height === 0 || getComputedStyle(one).pointerEvents === "none") continue;
          if (box.left < mine.right - 0.5 && mine.left < box.right - 0.5 && box.top < mine.bottom - 0.5 && mine.top < box.bottom - 0.5) found.push(other + " (" + [box.left, box.top, box.right, box.bottom].map(Math.round).join(", ") + ")");
        }
        return found;
      })()`);
      for (const hit of hits) fail(`${where}: ${name} covers ${hit}`);
      // What is on top at its middle is the thing itself.
      const covered = await ask<boolean>(`(() => { const one = document.querySelector('${id(name)}'); if (!one) return false; const box = one.getBoundingClientRect(); const top = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2); return !one.contains(top); })()`);
      if (covered) fail(`${where}: something lies over ${name}`);
    };
    const atSizes = async (name: string, look: (where: string) => Promise<void>): Promise<void> => {
      for (const size of SIZES) {
        await page.setViewportSize({ ...size });
        await shoot(`question-${name}-${label(size)}`, 1200);
        await look(`${name} at ${label(size)}`);
      }
      await page.setViewportSize({ ...FULL });
      await sleep(300);
    };
    const game = (language: "RU" | "EN" = "RU"): URL => new URL(`${server.url}?debug=1&sw=0&lang=${language}`);
    let home = { x: 0, y: 0 };
    const open = async (name: string, language: "RU" | "EN" = "RU"): Promise<void> => {
      const { tiles } = await openScene(page, game(language), folder, name);
      const error = await ask<string | null>("window.__game.error ?? null");
      if (error !== null) throw new Error(`the save "${name}" did not open: ${error}`);
      if (!(await ask<boolean>("window.__game.continued"))) throw new Error(`the save "${name}" was not loaded`);
      home = tiles["home"] ?? home;
    };
    /** Opens the same town again from the save the game itself wrote. */
    const reopen = async (): Promise<void> => {
      if (!(await paused())) await page.keyboard.press("Space");
      await waitFor("window.__game.paused && window.__game.savedTick === window.__game.tick", "the paused town was not saved", 20_000);
      await sleep(300);
      await page.goto(game().href, { waitUntil: "load", timeout: 60_000 });
      await waitFor("window.__game && (window.__game.ready || window.__game.error)", "the town did not open again", READY_MS);
    };
    const comes = (): Promise<boolean> => waitFor("window.__game.question.open !== null", "no question came", 90_000);

    // The title makes the store of the saves, which `openScene` writes into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await shown("title-screen", "the title");

    // ---- It comes ----
    await open("question-eve");
    if ((await page.locator(id("question")).count()) !== 0) fail("a tile is on the screen before there is a question");
    if (!(await comes())) return problems;
    await shown("question-tile", "the tile");
    if ((await page.locator(id("question-letter")).count()) !== 0) fail("the letter opened by itself");
    if (await paused()) fail("the question stopped the clock before anybody opened it");
    console.log(`  asked: ${JSON.stringify((await facts()).open)}`);
    // Before the pictures: the card folds away by its own clock.
    const read = page.locator('[data-testid="herald-card"] [data-testid$="-question"]');
    if ((await read.count()) !== 1) fail("no card of the Herald leads to the letter");
    await atSizes("asked", async (where) => {
      await inside(["question-tile"], where);
      await apart("question-tile", where);
    });
    await read.click({ timeout: 5_000 }).catch(() => undefined); // by now it may have folded away: the tile below leads to the same letter
    if ((await page.locator(id("question-letter")).count()) === 0) await click("question-tile");
    await shown("question-letter", "the letter");
    if (!(await paused())) fail("the clock runs under the letter");
    console.log(`  the letter: "${await textOf("question-letter")}"`);
    const whole = async (where: string): Promise<void> => {
      await inside(["question-letter", "question-decline", "question-take", "question-later"], where);
      const cut = await ask<string>(`[...document.querySelectorAll('${id("question-letter")} [data-fact], ${id("question-letter")} button, ${id("question-letter")} [data-value]')].filter((one) => one.scrollWidth > one.clientWidth + 1).map((one) => one.dataset.fact ?? one.dataset.testid ?? one.dataset.value).join(", ")`);
      if (cut !== "") fail(`${where}: cut off in the letter: ${cut}`);
      const below = await ask<string>(`(() => {
        const foot = document.querySelector('${id("question-decline")}').getBoundingClientRect().top;
        return [...document.querySelectorAll('${id("question-letter")} [data-fact], ${id("question-letter")} [data-value="free"]')].filter((one) => one.getBoundingClientRect().bottom > foot + 0.5).map((one) => one.dataset.fact ?? one.dataset.value).join(", ");
      })()`);
      if (below !== "") fail(`${where}: has to be scrolled for: ${below}`);
      for (const part of ["now", "days", "rings"]) if ((await page.locator(`${id("question-letter")} [data-fact="${part}"]`).count()) !== 1) fail(`${where}: the letter does not show "${part}"`);
      if ((await page.locator(`${id("question-letter")} [data-value="free"]`).count()) !== 1) fail(`${where}: the letter does not say that declining costs nothing`);
    };
    await atSizes("letter", whole);
    const tick = await ask<number>("window.__game.tick");
    await page.keyboard.press("Space");
    await gone("question-letter", "the letter after Space");
    await waitFor(`!window.__game.paused && window.__game.tick > ${String(tick)}`, "time does not run on after the letter was put aside", 20_000);
    const waiting = (await facts()).open;
    if (waiting === null || waiting.taken) fail("putting the letter aside answered it");

    // ---- The town opened again, the question still waiting; taken on ----
    await reopen();
    const kept = (await facts()).open;
    if (kept === null || kept.taken || kept.target !== waiting?.target) fail(`after a reload the waiting question is ${JSON.stringify(kept)}`);
    await shown("question-tile", "the tile of the reopened town");
    const purse = await ask<number>("window.__game.funds");
    await click("question-tile");
    await shown("question-letter", "the letter at the tile");
    await click("question-take");
    await gone("question-letter", "the letter after the answer");
    await waitFor("window.__game.question.open?.taken === true", "the question was not taken on", 20_000);
    if ((await ask<number>("window.__game.funds")) !== purse) fail("taking a question on moved the purse");
    if (!(await paused())) await page.keyboard.press("Space");
    await atSizes("taken", async (where) => {
      await inside(["question-tile"], where);
      await apart("question-tile", where);
    });
    await click("question-tile");
    await shown("question-words", "the words of the question");
    console.log(`  its words: "${await textOf("question-words")}"`);
    await atSizes("words", async (where) => {
      await inside(["question-tile", "question-words"], where);
      await apart("question-words", where);
    });
    // From its words to the entry of the Almanac.
    await page.evaluate("document.querySelector('[data-testid=\"question-book\"]')?.click()");
    await shown("ref-book", "the entry on the question of the year");
    await atSizes("book", async (where) => {
      if ((await page.locator(`${id("ref-book")} ${id("book-figure")}`).count()) === 0) fail(`${where}: the entry has no picture`);
    });
    await page.keyboard.press("Escape");
    await gone("ref-book", "the Almanac after Escape");
    if ((await page.locator(id("question-words")).count()) === 0) await page.locator(id("question-tile")).click();
    await shown("question-words", "the words of the question, again");
    await page.keyboard.press("Escape");
    await gone("question-words", "the words after Escape");
    await page.evaluate("document.querySelector('[data-testid=\"build-dock\"] button')?.click()");
    // A group with one building puts its tool in hand at once, and in a tall window the question waits for as long.
    await atSizes("dock", async (where) => {
      if (await ask<boolean>("document.documentElement.dataset.rcWindow === 'tall' && document.querySelector('[data-testid=\"hand-chip\"]') !== null")) {
        if ((await page.locator(id("question-tile")).count()) !== 0) fail(`${where}: the tile stands over the map with a tool in hand`);
        return;
      }
      await inside(["question-tile"], where);
      await apart("question-tile", where);
    });
    await page.keyboard.press("Escape");
    // The guide's line, called by its switch. In a tall window it takes the tile's place while it is read.
    await page.evaluate("(document.querySelector('[data-testid=\"guide-restore\"]') ?? document.querySelector('[data-testid=\"guide-switch\"]'))?.click()");
    if ((await ask<string>("document.querySelector('[data-testid=\"guide\"]')?.dataset.state ?? ''")) !== "shown") fail("the guide's line was not called");
    await atSizes("guide", async (where) => {
      if (await ask<boolean>("document.documentElement.dataset.rcWindow === 'tall'")) {
        if ((await page.locator(id("question-tile")).count()) !== 0) fail(`${where}: the tile lies under the guide's line`);
      } else await apart("question-tile", where);
    });
    await page.evaluate("document.querySelector('[data-testid=\"guide-dismiss\"]')?.click()");
    // A building's drawer: the press goes to a house in the middle of the town.
    const at = await ask<{ x: number; y: number }>(`JSON.parse(JSON.stringify(window.__game.tileToClient(${String(home.x + 0.5)}, ${String(home.y + 0.5)})))`);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.up();
    if (await shown("inspector", "the drawer of a building")) {
      await atSizes("drawer", async (where) => {
        await inside(["question-tile"], where);
        await apart("question-tile", where);
      });
    }
    await page.keyboard.press("Escape");
    const before = (await facts()).open;
    await reopen();
    const after = (await facts()).open;
    if (JSON.stringify(after) !== JSON.stringify(before)) fail(`after a reload the running question is ${JSON.stringify(after)}, it was ${JSON.stringify(before)}`);
    await shown("question-tile", "the tile of the reopened town");
    if ((await ask<string>(`document.querySelector('${id("question-tile")}')?.dataset.state ?? ""`)) !== "taken") fail("the reopened tile does not show a question that runs");

    // ---- Declined, in English ----
    await open("question-eve", "EN");
    await comes();
    await click("question-tile");
    await shown("question-letter", "the English letter");
    await atSizes("letter-en", whole);
    const rich = await ask<number>("window.__game.funds");
    await click("question-decline");
    await gone("question-letter", "the letter after a no");
    await gone("question", "the tile after a no");
    const no = await facts();
    if (no.declined !== 1 || no.open !== null) fail(`after a no the question is ${JSON.stringify(no)}`);
    if ((await ask<number>("window.__game.funds")) !== rich) fail("declining moved the purse");
    if ((await page.locator('[data-testid="herald-card"] [data-testid$="-question"]').count()) !== 0) fail("the card about the letter stayed after the answer");
    await shoot("question-declined");

    // ---- Met, and missed ----
    for (const [name, field] of [["question-met", "met"], ["question-missed", "missed"]] as const) {
      await open(name);
      const open_ = await facts();
      if (open_.open?.taken !== true) fail(`${name}: no question runs in the save`);
      const had = await ask<number>("window.__game.funds");
      await shoot(`${name}-eve`, 0);
      if (!(await waitFor(`window.__game.question.${field} === ${String(open_[field] + 1)}`, `${name}: the question did not end`, 90_000))) continue;
      const topic = await waitFor(`[...document.querySelectorAll('${id("herald-card")}')].some((one) => /Совет/.test(one.innerText))`, `${name}: no card tells of it`, 20_000);
      if (topic) console.log(`  ${name}: ${(await ask<string>(`[...document.querySelectorAll('${id("herald-card")}')].map((one) => one.innerText.replace(/\\s+/g, " ")).join(" | ")`))}`);
      if (!(await paused())) await page.keyboard.press("Space");
      // The year's allowance comes on the same morning; the question's rings are told apart in the ledger.
      console.log(`  ${name}: the purse went from ${String(had)} to ${String(await ask<number>("window.__game.funds"))}, the question's rings are ${String(open_.open?.rings)}`);
      const gained = (await ask<number>("window.__game.funds")) - had;
      const allowance = 130;
      if (field === "missed" && gained !== allowance) fail(`${name}: the purse moved by ${String(gained)}, expected the allowance alone`);
      if (field === "met" && gained !== allowance + (open_.open?.rings ?? 0)) fail(`${name}: the purse moved by ${String(gained)}`);
      await atSizes(name.replace("question-", ""), (where) => ((async () => {
        if ((await page.locator(id("question-tile")).count()) > 0) await apart("question-tile", where);
      })()));
    }
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
