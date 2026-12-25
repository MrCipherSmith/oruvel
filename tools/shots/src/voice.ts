// `pnpm shot --voice`: the voice in the built game (D_voice_in_game), in a real browser and
// behind the response headers of the deployed site (`vite preview` sends `public/_headers`,
// with its content security policy). Real clicks and keys only; the page's read-only facts
// (`window.__game.voice`, with `debug=1`) and the browser's own list of requests say what
// happened. Pictures go to `shots-out/voice-*.png` for somebody to look at.
//
//   1. Russian, a new city, sound on
//      - nothing of the voice is asked for before the first click, and no sound context exists
//      - a click on the letter: its recording is asked for once, answered, and begins to play;
//        the sound clock runs although the town's clock stands (the letter holds it)
//      - "stop" ends the reading, "listen" starts it again, closing the letter ends it
//      - a well is dug: the herald's line stands on the strip, word for word, and is spoken;
//        the strip covers neither the dock nor the tray; "put away" takes it off
//      - the setting: the slider moves the volume, the switch turns the voice off
//   2. the same browser, the page opened again: the setting was kept (it is the player's, not
//      the city's), and a game with the voice off asks for NO recording: not for the letter,
//      not for the well's line (its words are on the strip all the same and go by themselves);
//      turned on again, a letter opened again is not read by itself, and is read on "listen"
//   3. English: no recording is asked for, nothing Russian is heard under English words, the
//      letter and the well's line are shown in English, and the setting says why it is silent
//   4. with the service worker: the recordings the mission can use are kept once the first one is
//      spoken, and the letter is read with the network switched off
//   5. from the title: its press is the gesture, so the letter is read without a second one
//   6. a year of a town (D_voice_variants), on a save played in Node whose voice remembers which
//      line it said last for every moment that repeats: at 4x, from the reading of the marker to
//      the harvest. Every line on the strip is one of its moment's pool, is not the one said
//      last, shows its own words and asks for its own recording; at least three moments that
//      have several lines are met. The Council's letter about the first year marks the letter
//      button, opens nothing and stops nothing; opened, it is shown and read, and the
//      opening letter is one arrow away. Which of the lines comes is the page's own draw, so
//      two runs hear different ones
//
// What this cannot tell: whether anything is audible and how it sounds. "Began to play" means
// that the decoded recording was started in a running sound context with an advancing clock.

import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { ensureWebBuild, launchBrowser, type BrowserPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";
import { putScene, writeScenes } from "./playScenes.js";
import { startPreview } from "./preview.js";

const WIDTH = 1280;
const HEIGHT = 800;
/** The narrowest window the layout must hold in (PRD 9). */
const NARROW = { width: 1024, height: 640 };

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}
/** The part of the window that no panel covers. */
const FREE = { x0: 60, y0: 130, x1: WIDTH - 60, y1: HEIGHT - 150 };
/** Open ground of the frozen map of mission 1 where a well may stand (the place the first-player check uses). */
const TOWN_VIEW: readonly Point[] = [{ x: 44, y: 5 }, { x: 59, y: 12 }];
const WELL = { x: 52, y: 5 };
const READY_MS = 120_000;
/** Recordings mission 1 can use, in Russian: its own and those of any town. */
const LINES = 126;
/** Moments with several lines that the year must meet, and how long it may take in the browser (240 game days are 240 s at 4x). */
const VARIED_MOMENTS = 3;
const YEAR_MS = 900_000;

interface Point { readonly x: number; readonly y: number }

interface VoiceFacts {
  readonly line: string | null;
  readonly sound: string | null;
  readonly waiting: readonly string[];
  readonly asked: readonly string[];
  readonly dropped: readonly string[];
  readonly letters: readonly string[];
  readonly unread: number;
  readonly muted: boolean;
  readonly volumePercent: number;
  readonly unlocked: boolean;
  readonly requested: number;
  readonly started: number;
  readonly ended: number;
  readonly failed: number;
  readonly context: string;
  readonly contextSeconds: number;
}

interface Context {
  newPage(): Promise<BrowserPage>;
  addInitScript(script: { content: string }): Promise<void>;
  setOffline(offline: boolean): Promise<void>;
  close(): Promise<void>;
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const isVoice = (url: string): boolean => /\/voice\//.test(url);
const catalogue = (language: string): Record<string, string> => JSON.parse(readFileSync(resolve(REPO_ROOT, `packages/content/text/${language}.json`), "utf8")) as Record<string, string>;
const squeeze = (text: string): string => text.replace(/\s+/g, " ").trim();

/** One page with what the check asks of it. */
async function openGame(context: Context, base: string, query: string, fail: (problem: string) => void) {
  const page = await context.newPage();
  const requests: string[] = [];
  const answers: { url: string; status: number }[] = [];
  const errors: string[] = [];
  page.on("request", (request) => void requests.push(request.url()));
  page.on("response", (response) => void answers.push({ url: response.url(), status: response.status() }));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => void errors.push(error.message));
  const load = async (): Promise<void> => {
    requests.length = 0;
    answers.length = 0;
    await page.goto(`${base}?${query}`, { waitUntil: "load", timeout: 60_000 });
    // Asked again and again from outside: the site's policy forbids the page to evaluate a
    // string, which is what a wait inside the page would do.
    const end = Date.now() + READY_MS;
    while (!((await page.evaluate("!!window.__game && (window.__game.ready || window.__game.error !== null)")) as boolean)) {
      if (Date.now() > end) throw new Error(`the game was not ready after ${String(READY_MS)} ms\n${errors.join("\n")}`);
      await sleep(200);
    }
    const error = await page.evaluate("window.__game.error");
    if (typeof error === "string") throw new Error(`the game failed: ${error}\n${errors.join("\n")}`);
  };
  await load();
  const call = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
  const voice = (): Promise<VoiceFacts> => call<VoiceFacts>("JSON.parse(JSON.stringify(window.__game.voice))");
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const textOf = async (selector: string): Promise<string> => ((await count(selector)) === 0 ? "" : squeeze(await page.locator(selector).innerText({ timeout: 5000 })));
  const data = (selector: string, name: string): Promise<string | null> => call<string | null>(`document.querySelector(${JSON.stringify(selector)})?.dataset[${JSON.stringify(name)}] ?? null`);
  const at = (tile: Point): Promise<Point> => call<Point>(`JSON.parse(JSON.stringify(window.__game.tileToClient(${String(tile.x)}, ${String(tile.y)})))`);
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
  const shoot = async (name: string): Promise<void> => {
    const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
    writeFileSync(file, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
    console.log(file);
    // A text that is not in the catalogue shows as its key in square brackets.
    const missing = await call<string>("(document.getElementById('ui-root')?.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(' ')");
    if (missing !== "") fail(`${name}.png shows text keys: ${missing}`);
  };
  /** Drags the map with the right button until these tiles are in the middle of the free part, then digs a well. */
  const digWell = async (): Promise<void> => {
    for (let i = 0; i < 12; i++) {
      const points = await Promise.all(TOWN_VIEW.map(at));
      const middle = { x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length };
      const limit = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
      const dx = limit((FREE.x0 + FREE.x1) / 2 - middle.x, 400);
      const dy = limit((FREE.y0 + FREE.y1) / 2 - middle.y, 200);
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) break;
      const from = { x: WIDTH / 2 - dx / 2, y: (FREE.y0 + FREE.y1) / 2 - dy / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down({ button: "right" });
      await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
      await page.mouse.up({ button: "right" });
      await sleep(600);
    }
    // A tray folds when a card is taken, and a press on the lit category then puts the tool away and opens nothing: the next press opens the tray.
    for (let press = 0; press < 2 && (await count('[data-testid="build-card-well"]')) === 0; press++) await page.locator('[data-testid="dock-category-water_food"]').click({ timeout: 30_000 });
    await page.locator('[data-testid="build-card-well"]').click({ timeout: 30_000 });
    const p = await at(WELL);
    await page.mouse.move(p.x, p.y, { steps: 2 });
    await page.mouse.down();
    await page.mouse.up();
    await sleep(300);
    for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
    const wells = await call<number>("window.__game.buildingsByKind.well ?? 0");
    if (wells !== 1) fail(`the well was not dug (${String(await call<string | null>("window.__game.lastRefusal"))})`);
  };
  return { page, requests, answers, errors, load, call, voice, count, textOf, data, until, shoot, digWell, voiceRequests: () => requests.filter(isVoice) };
}

const LETTER = '[data-testid="mission-letter"]';
const LETTER_BODY = `${LETTER} [data-value="body"]`;
const LISTEN = `${LETTER} [data-testid="voice-listen"]`;
const STRIP = '[data-testid="voice-strip"]';
const WELL_LINE = "m01.well.first";

export async function runVoiceCheck(args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  ensureWebBuild(!args.has("no-build"));
  const preview = await startPreview("dist/web");
  const browser = await launchBrowser({ gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null });
  const newContext = async (): Promise<Context> => {
    const context = (await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 })) as unknown as Context;
    await context.addInitScript({ content: "window.__cspViolations = []; document.addEventListener('securitypolicyviolation', (e) => window.__cspViolations.push(e.violatedDirective + ' ' + e.blockedURI));" });
    return context;
  };
  const ru = catalogue("ru");
  const en = catalogue("en");
  try {
    console.log(`browser ${browser.version()}, the built game at ${preview.url}`);

    // ---- 1. Russian, sound on ----
    {
      const fail = (problem: string): void => void problems.push(`ru: ${problem}`);
      const context = await newContext();
      const game = await openGame(context, preview.url, "debug=1&new=1&sw=0&lang=ru", fail);
      const { page, voice, until } = game;
      await sleep(1500);
      const before = await voice();
      console.log(`  before the first click: ${JSON.stringify({ line: before.line, sound: before.sound, context: before.context, requested: before.requested })}, voice requests ${String(game.voiceRequests().length)}`);
      if (game.voiceRequests().length !== 0 || before.requested !== 0) fail(`a recording was asked for before the first click: ${game.voiceRequests().join(", ")}`);
      if (before.context !== "none" || before.unlocked) fail(`a sound context exists before the first click (${before.context})`);
      if (before.line !== "m01.letter.open" || before.sound !== "waiting") fail(`the letter does not wait for the first click: ${String(before.line)} / ${String(before.sound)}`);
      if ((await game.textOf(LETTER_BODY)) !== squeeze(ru["mission.m01_first_furrow.letter"] ?? "")) fail("the letter on screen is not the letter of the catalogue");
      if ((await game.count(LISTEN)) !== 1) fail('the letter has no "listen"');

      await page.locator(LETTER_BODY).click({ timeout: 30_000 });
      await until("the letter to begin", async () => (await voice()).started >= 1, 15_000);
      const first = await voice();
      const asked = game.voiceRequests();
      console.log(`  after a click on the letter: ${JSON.stringify(first)}`);
      console.log(`  voice requests: ${asked.join(", ")}`);
      if (asked.length !== 1 || !/\/voice\/ru\/m01\.letter\.open\.ru\.m4a\?v=[0-9a-f]{8}$/.test(asked[0] ?? "")) fail(`expected one request for the letter's recording, got: ${asked.join(", ")}`);
      const answer = game.answers.find((entry) => isVoice(entry.url));
      if (answer?.status !== 200) fail(`the recording was answered with ${String(answer?.status)}`);
      if (first.context !== "running" || first.sound !== "spoken" || first.line !== "m01.letter.open") fail(`the letter is not being read: ${first.context} / ${String(first.sound)}`);
      if ((await game.data(LISTEN, "reading")) !== "yes") fail('"listen" does not show that the letter is being read');
      if ((await game.count(LETTER)) !== 1) fail("the click on the letter's words closed it");
      const paused = await game.call<boolean>("window.__game.paused");
      await sleep(1000);
      const later = await voice();
      console.log(`  the town's clock stands: ${String(paused)}; the sound clock went from ${first.contextSeconds.toFixed(2)} to ${later.contextSeconds.toFixed(2)} s`);
      if (!paused) fail("the open letter does not hold the town's clock");
      if (later.contextSeconds - first.contextSeconds < 0.5) fail("the sound clock does not run while the letter is read");
      await game.shoot("voice-letter-ru");

      await page.locator(LISTEN).click({ timeout: 30_000 });
      await until('"stop" to end the reading', async () => (await voice()).line === null, 3000);
      if ((await voice()).ended < 1) fail('"stop" did not end the sound');
      if ((await game.count(LETTER)) !== 1) fail('"stop" closed the letter');
      await page.locator(LISTEN).click({ timeout: 30_000 });
      await until('"listen" to read the letter again', async () => (await voice()).started >= 2, 15_000);
      await page.locator('[data-testid="letter-begin"]').click({ timeout: 30_000 });
      await until("the closed letter to fall silent", async () => (await voice()).line === null, 3000);
      const closed = await voice();
      if (closed.ended < 2) fail("closing the letter did not end its sound");

      await game.digWell();
      await until("the well's line on the strip", async () => (await game.data(STRIP, "line")) === WELL_LINE, 10_000);
      await until("the well's line to be spoken", async () => (await voice()).started >= 3, 15_000);
      const words = await game.textOf(`${STRIP} [data-value="words"]`);
      console.log(`  the strip: "${words}" (spoken: ${String(await game.data(STRIP, "spoken"))})`);
      if (words !== squeeze(ru[`voice.${WELL_LINE}`] ?? "")) fail(`the strip reads "${words}"`);
      if ((await game.data(STRIP, "spoken")) !== "yes") fail("the strip does not show that the line is spoken");
      if (!game.voiceRequests().some((url) => /\/voice\/ru\/m01\.well\.first\.ru\.m4a\?v=[0-9a-f]{8}$/.test(url))) fail("the well's recording was not asked for");
      const boxes = await game.call<Record<string, Box | null>>(`(() => {
        const box = (selector) => { const e = document.querySelector(selector); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
        return { strip: box('[data-testid="voice-strip"]'), dock: box('[data-testid="build-dock"]'), tray: box('[data-testid="build-tray"]') };
      })()`);
      const strip = boxes["strip"];
      const dock = boxes["dock"];
      if (strip === null || strip === undefined || dock === null || dock === undefined) fail("the strip or the dock cannot be measured");
      else if (strip.bottom > dock.top + 0.5 || strip.left < 0 || strip.right > WIDTH || strip.top < 0) fail(`the strip lies over the dock or outside the window: ${JSON.stringify(boxes)}`);
      await game.shoot("voice-strip-ru");
      await page.locator('[data-testid="voice-dismiss"]').click({ timeout: 30_000 });
      await until("the dismissed line to go", async () => (await game.count(STRIP)) === 0 && (await voice()).line === null, 3000);

      await page.locator('[data-testid="voice-open"]').click({ timeout: 30_000 });
      if ((await game.count('[data-testid="voice-volume"]')) !== 1) fail("the voice setting has no slider");
      await page.locator('[data-testid="voice-volume"]').click({ timeout: 30_000 }); // the middle of the slider
      const set = (await voice()).volumePercent;
      // With the mouse the slider gives the keyboard back; with the keyboard it is reached by Tab from its button.
      await page.locator('[data-testid="voice-open"]').focus();
      await page.keyboard.press("Tab");
      const camera = await game.call<Point>("JSON.parse(JSON.stringify(window.__game.camera))");
      await page.keyboard.press("ArrowLeft");
      await sleep(300);
      const moved = (await voice()).volumePercent;
      const cameraAfter = await game.call<Point>("JSON.parse(JSON.stringify(window.__game.camera))");
      console.log(`  the slider: a click in its middle set ${String(set)} %, one key to the left ${String(moved)} %`);
      if (set !== 50 || moved !== 45) fail(`the slider set ${String(set)} % and then ${String(moved)} %, not 50 and 45`);
      if (Math.abs(camera.x - cameraAfter.x) + Math.abs(camera.y - cameraAfter.y) > 0.01) fail("the arrow key on the slider also moved the view");
      await game.shoot("voice-setting-ru");
      // The unfolded setting keeps to its corner: inside the window and beside the dock, also in the narrowest window.
      for (const [width, height] of [[WIDTH, HEIGHT], [NARROW.width, NARROW.height]] as const) {
        await page.setViewportSize({ width, height });
        await sleep(300);
        const placed = await game.call<Record<string, Box | null>>(`(() => {
          const box = (selector) => { const el = document.querySelector(selector); if (el === null) return null; const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
          return { control: box('[data-testid="voice-control"]'), dock: box('[data-testid="build-dock"]'), update: box('[data-testid="update-card"]') };
        })()`);
        const control = placed["control"];
        const beside = placed["dock"];
        if (control === null || control === undefined || beside === null || beside === undefined) fail("the voice setting or the dock cannot be measured");
        else if (control.left < beside.right - 0.5 || control.right > width + 0.5 || control.bottom > height + 0.5 || control.top < 0) {
          fail(`at ${String(width)}x${String(height)} the unfolded voice setting lies over the dock or outside the window: ${JSON.stringify(placed)}`);
        } else console.log(`  the unfolded setting at ${String(width)}x${String(height)}: ${String(Math.round(control.right - control.left))}x${String(Math.round(control.bottom - control.top))} at ${String(Math.round(control.left))},${String(Math.round(control.top))}; the dock ends at ${String(Math.round(beside.right))}`);
        if (width === NARROW.width) await game.shoot("voice-setting-narrow-ru");
      }
      await page.setViewportSize({ width: WIDTH, height: HEIGHT });
      await sleep(300);
      await page.locator('[data-testid="voice-mute"]').click({ timeout: 30_000 });
      await sleep(300);
      if (!(await voice()).muted) fail("the switch did not turn the voice off");
      if ((await game.textOf('[data-testid="voice-control"] [data-value="note"]')) !== squeeze(ru["voice.control.muted"] ?? "")) fail("a voice that is off does not say so");
      await sleep(500); // the setting is written beside the saves

      // ---- 2. The page again: the setting was kept, and a voice that is off asks for nothing ----
      await game.load();
      await sleep(1000);
      const again = await voice();
      console.log(`  opened again: muted ${String(again.muted)}, volume ${String(again.volumePercent)} %`);
      if (!again.muted || again.volumePercent !== 45) fail(`the setting was not kept: muted ${String(again.muted)}, ${String(again.volumePercent)} %`);
      if (again.line !== null) fail(`a muted game keeps a line for the first click: ${String(again.line)}`);
      await page.locator(LETTER_BODY).click({ timeout: 30_000 });
      await sleep(1500);
      if (!(await game.call<boolean>(`document.querySelector(${JSON.stringify(LISTEN)})?.disabled === true`))) fail('"listen" can be pressed although the voice is off');
      await page.locator('[data-testid="letter-begin"]').click({ timeout: 30_000 });
      await game.digWell();
      await until("the well's line on the strip of a muted game", async () => (await game.data(STRIP, "line")) === WELL_LINE, 10_000);
      const shownAt = Date.now();
      const mutedWords = await game.textOf(`${STRIP} [data-value="words"]`);
      if (mutedWords !== squeeze(ru[`voice.${WELL_LINE}`] ?? "") || (await game.data(STRIP, "spoken")) !== "no") fail(`a muted game shows "${mutedWords}", spoken ${String(await game.data(STRIP, "spoken"))}`);
      await game.shoot("voice-muted-ru");
      await until("the unspoken line to go by itself", async () => (await game.count(STRIP)) === 0, 20_000);
      const stayed = Date.now() - shownAt;
      console.log(`  muted: the words stayed ${(stayed / 1000).toFixed(1)} s; voice requests ${String(game.voiceRequests().length)}, asked of the output ${String((await voice()).requested)}`);
      if (stayed < 3000) fail(`the unspoken line stayed only ${String(stayed)} ms`);
      if (game.voiceRequests().length !== 0 || (await voice()).requested !== 0) fail(`a muted game asked for recordings: ${game.voiceRequests().join(", ")}`);

      await page.locator('[data-testid="voice-open"]').click({ timeout: 30_000 });
      await page.locator('[data-testid="voice-mute"]').click({ timeout: 30_000 });
      await page.locator('[data-testid="letter-reopen"]').click({ timeout: 30_000 });
      await sleep(1500);
      if ((await voice()).line !== null || game.voiceRequests().length !== 0) fail("a letter that is opened again is read without being asked");
      await page.locator(LISTEN).click({ timeout: 30_000 });
      await until('"listen" to read the reopened letter', async () => (await voice()).started >= 1, 15_000);
      if (game.voiceRequests().length !== 1) fail(`"listen" asked for ${String(game.voiceRequests().length)} recordings, not one`);

      const violations = await game.call<string[]>("window.__cspViolations");
      console.log(`  content security policy violations: ${String(violations.length)}; page errors: ${String(game.errors.length)}; recordings that failed: ${String((await voice()).failed)}`);
      if (violations.length > 0) fail(`the content security policy refused: ${violations.join("; ")}`);
      if (game.errors.length > 0) fail(`page errors: ${game.errors.join(" | ")}`);
      if ((await voice()).failed > 0) fail("a recording failed to load or to decode");
      await context.close();
    }

    // ---- 3. English: words only ----
    {
      const fail = (problem: string): void => void problems.push(`en: ${problem}`);
      const context = await newContext();
      const game = await openGame(context, preview.url, "debug=1&new=1&sw=0&lang=en", fail);
      const { page, voice, until } = game;
      const body = await game.textOf(LETTER_BODY);
      if (body !== squeeze(en["mission.m01_first_furrow.letter"] ?? "") || /[\u0400-\u04FF]/.test(body)) fail("the letter is not the English letter");
      if ((await game.count(LISTEN)) !== 0) fail('the English letter offers "listen" although it has no recording');
      await page.locator(LETTER_BODY).click({ timeout: 30_000 });
      await sleep(1500);
      await page.locator('[data-testid="letter-begin"]').click({ timeout: 30_000 });
      await game.digWell();
      await until("the well's line on the English strip", async () => (await game.data(STRIP, "line")) === WELL_LINE, 10_000);
      const words = await game.textOf(`${STRIP} [data-value="words"]`);
      console.log(`  the strip: "${words}" (spoken: ${String(await game.data(STRIP, "spoken"))})`);
      if (words !== squeeze(en[`voice.${WELL_LINE}`] ?? "") || (await game.data(STRIP, "spoken")) !== "no") fail(`the English strip reads "${words}", spoken ${String(await game.data(STRIP, "spoken"))}`);
      await game.shoot("voice-strip-en");
      await page.locator('[data-testid="voice-open"]').click({ timeout: 30_000 });
      if ((await game.textOf('[data-testid="voice-control"] [data-value="note"]')) !== squeeze(en["voice.control.none"] ?? "")) fail("the setting does not say that this language has no recordings");
      const facts = await voice();
      console.log(`  voice requests ${String(game.voiceRequests().length)}, asked of the output ${String(facts.requested)}`);
      if (game.voiceRequests().length !== 0 || facts.requested !== 0) fail(`the English game asked for recordings: ${game.voiceRequests().join(", ")}`);
      if (game.errors.length > 0) fail(`page errors: ${game.errors.join(" | ")}`);
      await context.close();
    }

    // ---- 4. With the service worker: kept for play without a network ----
    {
      const fail = (problem: string): void => void problems.push(`offline: ${problem}`);
      const context = await newContext();
      const game = await openGame(context, preview.url, "debug=1&new=1&lang=ru", fail);
      const { page, voice, until } = game;
      await until("the service worker to hold the game", () => game.call<boolean>("window.__app.update.offlineReady === true"), 60_000);
      await game.load();
      if (!(await game.call<boolean>("navigator.serviceWorker.controller !== null"))) fail("the page is not served by the service worker");
      await page.locator(LETTER_BODY).click({ timeout: 30_000 });
      await until("the letter to begin", async () => (await voice()).started >= 1, 15_000);
      const keptCount = "caches.open('voice').then((cache) => cache.keys()).then((keys) => keys.length)";
      // One after the other: 126 files where there were 23, so the wait is longer than it was (30 s).
      await until("the recordings of the mission to be kept", async () => (await game.call<number>(keptCount)) >= LINES, 150_000);
      console.log(`  kept by the service worker: ${String(await game.call<number>(keptCount))} recordings`);
      await context.setOffline(true);
      await game.load();
      await page.locator(LETTER_BODY).click({ timeout: 30_000 });
      await until("the letter to begin without a network", async () => (await voice()).started >= 1, 15_000);
      const offline = await voice();
      console.log(`  without a network: ${JSON.stringify({ line: offline.line, sound: offline.sound, started: offline.started, failed: offline.failed })}`);
      if (offline.failed > 0) fail("a recording failed without a network");
      await context.close();
    }

    // ---- 5. From the title: its press is the gesture, so the letter is read without a second one ----
    {
      const fail = (problem: string): void => void problems.push(`title: ${problem}`);
      const context = await newContext();
      const page = await context.newPage();
      const call = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
      await page.goto(`${preview.url}?debug=1&title=1&picture=still&sw=0&lang=ru`, { waitUntil: "load", timeout: 60_000 });
      await page.locator('[data-testid="title-new"]').click({ timeout: 30_000 });
      const end = Date.now() + READY_MS + 15_000;
      let started = 0;
      while (Date.now() < end && started < 1) {
        await sleep(200);
        started = await call<number>("window.__game && window.__game.ready ? window.__game.voice.started : 0");
      }
      const line = started >= 1 ? await call<string | null>("window.__game.voice.line") : null;
      console.log(`  a town begun from the title: ${JSON.stringify({ started, line })}`);
      if (started < 1) fail("the letter was not read after the press on the title");
      else if (line !== "m01.letter.open") fail(`the first line after the title is ${String(line)}, not the letter`);
      await context.close();
    }

    // ---- 6. A year of a town: another line than the last time, and a letter that waits ----
    {
      const fail = (problem: string): void => void problems.push(`year: ${problem}`);
      const table = JSON.parse(readFileSync(resolve(REPO_ROOT, "packages/content/data/voice.json"), "utf8")) as { moments: { id: string; per: string }[]; lines: { id: string; moment: string; text: string }[] };
      const poolOf = (moment: string): string[] => table.lines.filter((line) => line.moment === moment).map((line) => line.id);
      // What the voice remembers of the first year: every moment was spoken of, with the first line of its pool.
      const known = table.moments.filter((moment) => !moment.id.startsWith("letter.") || moment.id === "letter.open").filter((moment) => !["victory", "stay"].includes(moment.id) && !moment.id.startsWith("goal."));
      // The marker is read in the last month of a year: that was not spoken of yet in this one.
      const spokenIn = (id: string): number => (id.startsWith("forecast.") ? -1 : 0);
      const last = Object.fromEntries(known.map((moment) => [moment.id, poolOf(moment.id)[0] ?? ""]));
      const memory = { said: Object.fromEntries(known.map((moment) => [moment.id, spokenIn(moment.id)])), last, letters: [], unread: [], year: 0, trouble: false, burnt: false, fireFree: 0, partYear: true, fireFreeDue: false, wonYear: -1, halfMonth: -1, goals: {} };
      const context = await newContext();
      const game = await openGame(context, preview.url, "debug=1&new=1&sw=0&lang=ru", fail);
      const { page, voice, until } = game;
      const address = `${preview.url}?debug=1&sw=0&lang=ru`;
      await putScene(page, new URL(address), writeScenes("voice-year"), "voice-year", { voice: memory });
      game.requests.length = 0;
      game.errors.length = 0; // the bare picture's page, on which the save was put in place, is not the game
      await page.goto(address, { waitUntil: "load", timeout: 60_000 });
      await until("the saved town", async () => (await game.call<boolean>("!!window.__game && window.__game.ready")), READY_MS);
      if (!(await game.call<boolean>("window.__game.continued"))) fail("the saved town was not opened");
      await page.locator('[data-time="4"]').click({ timeout: 30_000 }); // also the gesture that allows sound
      type Now = { year: number; month: number; day: number; paused: boolean; speed: number; id: string | null; spoken: string | null; words: string; mark: string | null; panel: boolean; unread: number };
      const look = (): Promise<Now> => game.call<Now>(`(() => {
        const g = window.__game; const strip = document.querySelector('[data-testid="voice-strip"]');
        return { year: g.date.year, month: g.date.month, day: g.date.day, paused: g.paused, speed: g.speed, id: strip?.dataset.line ?? null, spoken: strip?.dataset.spoken ?? null,
          words: strip?.querySelector('[data-value="words"]')?.innerText ?? "", mark: document.querySelector('[data-testid="letter-reopen"]')?.dataset.new ?? null,
          panel: document.querySelector('[data-testid="mission-letter"]') !== null, unread: g.voice.unread };
      })()`);
      const begun = await look();
      const seen = new Map<string, { at: string; year: number; spoken: boolean }>();
      const startedAt = Date.now();
      let now = begun;
      let marked = "";
      for (;;) {
        now = await look();
        const at = `year ${String(now.year)}, month ${String(now.month + 1)}, day ${String(now.day)}`;
        if (now.id !== null) {
          const before = seen.get(now.id);
          if (before === undefined) {
            console.log(`  ${at}: ${now.id}: "${squeeze(now.words)}"`);
            if (seen.size === 0) await game.shoot("voice-year-strip-ru");
          }
          seen.set(now.id, { at: before?.at ?? at, year: before?.year ?? now.year, spoken: now.spoken === "yes" || (before?.spoken ?? false) });
          const line = table.lines.find((entry) => entry.id === now.id);
          if (line === undefined) fail(`"${now.id}" is not in the table of lines`);
          else if (squeeze(now.words) !== squeeze(ru[line.text] ?? "")) fail(`the strip reads "${now.words}" for ${now.id}`);
        }
        if (marked === "" && now.mark === "yes") {
          marked = at;
          console.log(`  ${at}: the letter button is marked (${String(now.unread)} unread); paused ${String(now.paused)}, the sheet open: ${String(now.panel)}`);
          if (now.panel || now.paused) fail("a letter that came opened its sheet or stopped the clock");
          await game.shoot("voice-letter-new-ru");
        }
        if (now.panel || now.paused) {
          fail(`the town stands at ${at}, although nobody asked for it`);
          break;
        }
        if ((now.year - begun.year) * 10 + now.month - begun.month >= 10) break;
        if (Date.now() - startedAt > YEAR_MS) {
          fail(`the year was not over after ${String(YEAR_MS / 1000)} s (${at})`);
          break;
        }
        await sleep(150);
      }
      const ids = [...seen.keys()];
      const momentOf = (id: string): string => table.lines.find((line) => line.id === id)?.moment ?? "";
      const varied = ids.filter((id) => poolOf(momentOf(id)).length > 1);
      const facts = await voice();
      console.log(`  the year took ${String(Math.round((Date.now() - startedAt) / 1000))} s: ${String(ids.length)} lines, ${String(varied.length)} of moments with several; asked ${facts.asked.join(", ")}; dropped ${facts.dropped.join(", ") || "none"}`);
      if (new Set(varied.map(momentOf)).size < VARIED_MOMENTS) fail(`only ${String(varied.length)} moments with several lines were met`);
      // In the order they were said: never the one said last for the moment, and a moment once in a game year.
      const previous: Record<string, string> = { ...last };
      const spokenOf = new Set<string>();
      for (const id of ids) {
        const moment = momentOf(id);
        const inYear = `${moment} in year ${String(seen.get(id)?.year)}`;
        if (spokenOf.has(inYear)) fail(`a moment was spoken of twice in a year: ${inYear}`);
        spokenOf.add(inYear);
        if (poolOf(moment).length > 1 && previous[moment] === id) fail(`${id} was said again, although it was the last one said for its moment`);
        previous[moment] = id;
      }
      for (const id of varied) {
        if (seen.get(id)?.spoken !== true) fail(`${id} was shown and not spoken`);
        if (!game.voiceRequests().some((url) => url.includes(`/voice/ru/${id}.ru.m4a?v=`))) fail(`the recording of ${id} was not asked for`);
      }
      // The last line may still wait behind another one when the year is over.
      if (facts.asked.filter((id) => ids.includes(id)).join() !== ids.join()) fail(`the strip showed ${ids.join(", ")}, the voice says it said ${facts.asked.join(", ")}`);

      // The letters: the oldest that was not opened yet first, then the way back to the opening one.
      if (marked === "") fail("no letter of the Council came in the year");
      else {
        const letter = facts.letters[0] ?? "";
        const sounded = facts.started;
        await page.locator('[data-testid="letter-reopen"]').click({ timeout: 30_000 });
        await until("the new letter in the sheet", async () => (await game.count(LETTER)) === 1, 5000);
        const body = await game.textOf(LETTER_BODY);
        if (body !== squeeze(ru[table.lines.find((line) => line.id === letter)?.text ?? ""] ?? "")) fail(`the sheet does not show ${letter}: "${body.slice(0, 80)}"`);
        await until("the new letter to be read", async () => (await voice()).started > sounded && (await voice()).line === letter, 15_000);
        if (!(await game.call<boolean>("window.__game.paused"))) fail("the opened letter does not hold the town's clock");
        console.log(`  opened: ${letter}, ${await game.textOf('[data-testid="letter-turn"]')}; letters that came: ${facts.letters.join(", ")}`);
        await game.shoot("voice-letter-later-ru");
        await page.locator('[data-testid="letter-earlier"]').click({ timeout: 30_000 });
        await sleep(300);
        if ((await game.textOf(LETTER_BODY)) !== squeeze(ru["mission.m01_first_furrow.letter"] ?? "")) fail("the opening letter is not one arrow back");
        // A line of the herald that waited behind the letter may be said now.
        if ((await voice()).line === letter) fail("turning the sheet does not end the reading");
        await page.locator('[data-testid="letter-begin"]').click({ timeout: 30_000 });
        await until("the town to go on", async () => !(await game.call<boolean>("window.__game.paused")), 5000);
      }
      if (game.errors.length > 0) fail(`page errors: ${game.errors.join(" | ")}`);
      if ((await voice()).failed > 0) fail("a recording failed to load or to decode");
      await context.close();
    }
  } finally {
    await browser.close();
    await preview.stop();
  }
  return problems;
}
