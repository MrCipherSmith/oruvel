// `pnpm shot --saves`: the title, the saves and the menu of the game, played with real mouse
// and keyboard events on the built page (FR-SAVE-01 to 08), and the pictures of them.
//
// One browser profile plays a player's evening: the title on an empty store, a new city, a
// road, a save under a name, more road and some days, a quick save, the saved city loaded
// again from the menu, the quick save loaded with its key, a copy kept in a file, the way
// back to the title, a save deleted, "Continue", a second town beside the first, and a save
// that went bad on the disk. A second, empty profile then brings the
// copy back from the file and loads it. Every loaded city is compared with the state hash
// of the moment it was saved.
//
// Pictures of 1280x800 in `shots-out/`:
//
//   saves-title-empty.png     the title on a store without saves
//   saves-menu.png            the menu of the running game
//   saves-name.png            the name of a save being typed
//   saves-notice.png          the notice after a save under a name
//   saves-in-game.png         the saves list opened from the menu
//   saves-quick-load.png      the question before a quick load
//   saves-title.png           the title with "Continue" (Russian); saves-title-en.png in English
//   saves-screen.png          the saves screen (Russian); saves-screen-en.png in English
//   saves-delete.png          the question before a save is deleted
//   saves-damaged.png         a save that went bad on the disk: labelled, and the reason said
//   saves-imported.png        the saves screen of the empty profile after the copy came back
//
// It returns true when nothing was wrong.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { ensureWebBuild, launchBrowser, serveStatic, type BrowserContext, type BrowserPage, type StaticServer, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { decodePng, lumaVariance } from "./png.js";
import { takeTool } from "./takeTool.js";

const WIDTH = 1280;
const HEIGHT = 800;
const MIN_LUMA_VARIANCE = 50;
const READY_MS = 120_000;
/** The part of the window that no panel covers. */
const FREE = { x0: 60, y0: 130, x1: WIDTH - 60, y1: HEIGHT - 150 };
const ROAD_ROW = 8;
const SAVE_NAME = "Первая дорога";
/** The browser database of the saves: `SAVE_DATABASE_NAME` of `packages/save`, with the stores "saves" and "meta". */
const SAVE_DATABASE = "rc";

interface Point { readonly x: number; readonly y: number }

interface Facts {
  readonly tick: number;
  readonly funds: number;
  readonly paused: boolean;
  readonly lastRefusal: string | null;
  readonly camera: Point;
  readonly entry: Point | null;
  readonly error: string | null;
  readonly continued: boolean;
  readonly openedFrom: string | null;
  readonly openedTick: number;
  readonly openedHash: number;
  readonly saveFolder: string;
  readonly savesWritten: number;
}

/**
 * Runs in the page: flips bytes in the middle of one stored save, as a failing disk would, and
 * leaves the store's index as it is. Resolves to true, or to the reason it could not.
 */
const DAMAGE = (slotId: string): string => `new Promise((done) => {
  const open = indexedDB.open(${JSON.stringify(SAVE_DATABASE)});
  open.onerror = () => done("the save store did not open");
  open.onsuccess = () => {
    const db = open.result;
    const tx = db.transaction("saves", "readwrite");
    const saves = tx.objectStore("saves");
    const read = saves.get(${JSON.stringify(slotId)});
    read.onsuccess = () => {
      const record = read.result;
      if (!record || !(record.payload instanceof ArrayBuffer)) return done("no such save");
      const bytes = new Uint8Array(record.payload.slice(0));
      for (let i = 0; i < 16; i++) bytes[(bytes.length >> 1) + i] ^= 0xff;
      saves.put({ ...record, payload: bytes.buffer }, ${JSON.stringify(slotId)});
    };
    tx.oncomplete = () => { db.close(); done(true); };
    tx.onerror = () => done("the save could not be written back");
  };
})`;

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const testId = (id: string): string => `[data-testid="${id}"]`;

/** One page of one browser profile, and the steps a player takes on it. */
function player(page: BrowserPage, base: string, problems: string[]) {
  const fail = (problem: string): void => void problems.push(problem);
  const facts = async (): Promise<Facts> => (await page.evaluate("(() => { const g = window.__game; const out = {}; for (const key of Object.keys(g)) if (typeof g[key] !== 'function') out[key] = g[key]; return JSON.parse(JSON.stringify(out)); })()")) as Facts;
  const hash = async (): Promise<number> => (await page.evaluate("window.__game.hash()")) as number;
  const at = async (tile: Point): Promise<Point> => (await page.evaluate(`JSON.parse(JSON.stringify(window.__game.tileToClient(${String(tile.x)}, ${String(tile.y)})))`)) as Point;
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const textOf = async (selector: string): Promise<string> => ((await count(selector)) === 0 ? "" : (await page.locator(selector).innerText({ timeout: 5000 })).trim());
  const click = (id: string): Promise<void> => page.locator(testId(id)).click({ timeout: 30_000 });
  const shown = async (id: string, what: string): Promise<boolean> => {
    try {
      await page.waitForFunction(`document.querySelector(${JSON.stringify(testId(id))}) !== null`, undefined, { timeout: 30_000 });
      return true;
    } catch {
      fail(`${what} did not appear`);
      return false;
    }
  };
  const shoot = async (name: string): Promise<void> => {
    await sleep(350); // the opening movement of a panel
    const png = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS });
    const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
    writeFileSync(file, png);
    console.log(file);
    if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) fail(`${name}.png is blank`);
    // A text that is not in the catalogue shows as its key in square brackets.
    const missing = (await page.evaluate("(((document.getElementById('ui-root')?.innerText ?? '') + ' ' + (document.getElementById('notice')?.innerText ?? '')).match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(' ')")) as string;
    if (missing !== "") fail(`${name}.png shows text keys: ${missing}`);
  };
  /** The title with its picture painted once: drawn on and on, it would slow every step under software graphics (titleWalk.ts looks at the living one). */
  const openTitle = async (language: "ru" | "en"): Promise<void> => {
    await page.goto(`${base}?title=1&picture=still&debug=1&sw=0&lang=${language}`, { waitUntil: "load", timeout: 60_000 });
    await shown("title-screen", `the title (${language})`);
  };
  /** Waits for a city that fits the condition (a JavaScript expression over `g`, the debug handle). Returns the milliseconds it took. */
  const city = async (what: string, condition = "true"): Promise<number> => {
    const from = Date.now();
    await page.waitForFunction(`(() => { const g = window.__game; return g && (typeof g.error === "string" || (g.ready && (${condition}))); })()`, undefined, { timeout: READY_MS });
    const error = await page.evaluate("window.__game.error");
    if (typeof error === "string") throw new Error(`${what}: the game stopped: ${error}`);
    return Date.now() - from;
  };
  const pause = async (wanted: boolean): Promise<void> => {
    if ((await facts()).paused !== wanted) await page.keyboard.press("Space");
    await page.waitForFunction(`window.__game.paused === ${String(wanted)}`, undefined, { timeout: 10_000 });
  };
  const settle = async (): Promise<void> => {
    let last = await at({ x: 40, y: 40 });
    for (let i = 0; i < 100; i++) {
      await sleep(200);
      const now = await at({ x: 40, y: 40 });
      if (Math.abs(now.x - last.x) + Math.abs(now.y - last.y) < 0.05) return;
      last = now;
    }
    fail("the camera did not come to rest");
  };
  /** Drags the map with the right button until the middle of these tiles is in the middle of the free part. */
  const bringIntoView = async (...tiles: readonly Point[]): Promise<void> => {
    for (let i = 0; i < 12; i++) {
      const points = await Promise.all(tiles.map(at));
      const middle = { x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length };
      const limit = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
      const dx = limit((FREE.x0 + FREE.x1) / 2 - middle.x, 400);
      const dy = limit((FREE.y0 + FREE.y1) / 2 - middle.y, 200);
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      const from = { x: WIDTH / 2 - dx / 2, y: (FREE.y0 + FREE.y1) / 2 - dy / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down({ button: "right" });
      await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
      await page.mouse.up({ button: "right" });
      await settle();
    }
  };
  /** Lays a dirt road with the road tool. True when the town paid for it. */
  const road = async (from: Point, to: Point): Promise<boolean> => {
    const before = await facts();
    await takeTool({ count, press: (selector) => page.locator(selector).click({ timeout: 30_000 }) }, "roads", "road_dirt");
    const a = await at(from);
    const b = await at(to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 10 });
    await page.mouse.up();
    await sleep(600);
    for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
    await sleep(200);
    if ((await count(testId("game-menu"))) !== 0) fail("Escape with nothing in hand opened the menu");
    const after = await facts();
    return after.funds < before.funds;
  };
  const openMenu = async (): Promise<boolean> => {
    await click("menu-button");
    return shown("game-menu", "the menu");
  };
  /** The ids of the saves in the list that is open, as it shows them from the top. */
  const saveIds = async (): Promise<string[]> => (await page.evaluate("[...document.querySelectorAll('[data-testid^=\"save-row-\"]')].map((row) => row.dataset.testid.slice('save-row-'.length))")) as string[];
  return { fail, facts, hash, count, textOf, click, shown, shoot, openTitle, city, pause, settle, bringIntoView, road, openMenu, saveIds };
}

export async function runSaveShots(args: ReadonlyMap<string, string>): Promise<boolean> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const problems: string[] = [];
  let server: StaticServer | null = null;
  let base = args.get("url") ?? null;
  if (base === null) {
    ensureWebBuild(!args.has("no-build"));
    server = await serveStatic(WEB_BUILD_DIR);
    base = server.url;
  }
  const browser = await launchBrowser({ gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null });
  const scratch = mkdtempSync(join(tmpdir(), "saves-check-"));
  const copyFile = join(scratch, "copy.rcsave");
  const consoleErrors: string[] = [];
  const open = async (): Promise<{ context: BrowserContext; page: BrowserPage }> => {
    // Fixed size and device pixel ratio 1 (TST-M7). A context is a browser profile of its own: an empty store.
    const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("pageerror", (error) => {
      consoleErrors.push(error.message);
    });
    return { context, page };
  };

  try {
    // ================= The first profile: a player's evening =================
    const first = await open();
    const p = player(first.page, base, problems);
    const { page } = first;

    // ---- The title on an empty store ----
    await p.openTitle("ru");
    await sleep(600);
    if ((await p.count(testId("title-continue"))) !== 0) p.fail('the title offers "Continue" on an empty store');
    if ((await p.count(testId("title-new"))) !== 1 || (await p.count(testId("title-load"))) !== 1) p.fail("the title lacks the new game or the saves entry");
    await p.shoot("saves-title-empty");

    // ---- A new city ----
    await p.click("title-new");
    console.log(`a new city from the title: ready after ${String(await p.city("the new city"))} ms`);
    const founded = await p.facts();
    if (founded.continued || founded.openedFrom !== null) p.fail("the new city says it came from a save");
    if (founded.saveFolder !== "city-1") p.fail(`the first city keeps its saves in "${founded.saveFolder}", not in "city-1"`);
    if ((await p.count(testId("menu-button"))) !== 1) p.fail("the running game has no menu button");
    await p.click("letter-begin");
    await p.pause(true);

    // ---- Something is built ----
    const entry = founded.entry ?? { x: 72, y: 0 };
    const corner = { x: entry.x, y: ROAD_ROW };
    await page.mouse.move(WIDTH / 2, HEIGHT / 2);
    await page.mouse.wheel(0, 120);
    await p.settle();
    await p.bringIntoView(entry, corner, { x: 52, y: ROAD_ROW });
    if (!(await p.road(entry, corner))) p.fail(`the first road was not laid (${String((await p.facts()).lastRefusal)})`);

    // ---- A save under a name ----
    const saved = await p.facts();
    const savedHash = await p.hash();
    if (await p.openMenu()) {
      await p.shoot("saves-menu");
      for (const id of ["menu-resume", "menu-save-as", "menu-quick-save", "menu-quick-load", "menu-saves", "menu-keep-copy", "menu-settings", "menu-title"]) {
        if ((await p.count(testId(id))) !== 1) p.fail(`the menu lacks "${id}"`);
      }
      await p.click("menu-save-as");
      await p.shown("save-name-field", "the field for the name of a save");
      // The field holds the date, selected: typing replaces it. It takes the focus after its first paint, which a loaded machine can delay.
      await page.waitForFunction(`document.activeElement?.dataset.testid === "save-name-field"`, undefined, { timeout: 10_000 }).catch(() => p.fail("the field for the name does not take the focus"));
      await page.keyboard.type(SAVE_NAME);
      await p.shoot("saves-name");
      await page.keyboard.press("Enter");
      if (await p.shown("save-notice", "the notice after a save")) {
        const notice = await p.textOf(`${testId("save-notice")} [data-value="text"]`);
        console.log(`  the notice after the save: "${notice}"`);
        if (!notice.includes(SAVE_NAME)) p.fail(`the notice after the save does not name it: "${notice}"`);
        if ((await page.evaluate(`document.querySelector(${JSON.stringify(testId("save-notice"))}).dataset.tone`)) !== "done") p.fail("the notice after a save that worked does not have the tone of one");
        await p.shoot("saves-notice");
      }
    }
    if ((await p.count(testId("game-menu"))) !== 0) p.fail("the menu stayed open after the save");
    if ((await p.hash()) !== savedHash) p.fail("saving changed the town");

    // ---- The city changes: more road, and time ----
    if (!(await p.road(corner, { x: 56, y: ROAD_ROW }))) p.fail(`the second road was not laid (${String((await p.facts()).lastRefusal)})`);
    await p.pause(false);
    await page.waitForFunction(`window.__game.tick >= ${String(saved.tick + 30)}`, undefined, { timeout: 60_000 });
    await p.pause(true);
    const quick = await p.facts();
    const quickHash = await p.hash();
    if (quickHash === savedHash) p.fail("the town did not change after the save");

    // ---- The quick save, with its key ----
    await page.keyboard.press("Control+KeyS");
    await page.waitForFunction(`document.querySelector(${JSON.stringify(`${testId("save-notice")} [data-value="text"]`)})?.textContent?.includes(${JSON.stringify(SAVE_NAME)}) === false`, undefined, { timeout: 30_000 }).catch(() => p.fail("no notice after the quick save"));
    console.log(`  the notice after the quick save: "${await p.textOf(`${testId("save-notice")} [data-value="text"]`)}"`);
    if ((await p.hash()) !== quickHash) p.fail("the quick save changed the town");
    // And on: the town of the quick save is not the town that will be left.
    await p.pause(false);
    await page.waitForFunction(`window.__game.tick >= ${String(quick.tick + 30)}`, undefined, { timeout: 60_000 });
    await p.pause(true);
    const left = await p.facts();

    // ---- The saves of the menu, and the save under a name loaded again ----
    let manualId = "";
    if (await p.openMenu()) {
      await p.click("menu-saves");
      await p.shown("menu-saves-screen", "the saves list of the menu");
      await page.waitForFunction(`document.querySelectorAll('[data-testid^="save-row-"]').length >= 3`, undefined, { timeout: 30_000 }).catch(() => undefined);
      const ids = await p.saveIds();
      console.log(`  the saves of the menu: ${ids.join(", ")}`);
      manualId = ids.find((id) => id.startsWith("city-1/manual/")) ?? "";
      if (manualId === "") p.fail("the save under a name is not in the list");
      if (!ids.includes("city-1/quick/0")) p.fail("the quick save is not in the list");
      if (!ids.some((id) => id.startsWith("city-1/auto/"))) p.fail("no autosave is in the list");
      const row = await p.textOf(testId(`save-row-${manualId}`));
      if (!row.includes(SAVE_NAME)) p.fail(`the row of the save does not show its name: "${row.replace(/\s+/g, " ")}"`);
      await p.shoot("saves-in-game");
    }
    if (manualId !== "") {
      await p.click(`save-load-${manualId}`);
      const took = await p.city("the save loaded from the menu", `g.openedFrom === ${JSON.stringify(manualId)}`);
      const loaded = await p.facts();
      console.log(`the save "${SAVE_NAME}" loaded from the menu: ready after ${String(took)} ms; state hash ${String(loaded.openedHash)} against ${String(savedHash)} when it was saved`);
      if (loaded.openedHash !== savedHash) p.fail(`the loaded city has state hash ${String(loaded.openedHash)}, the saved one had ${String(savedHash)}`);
      if (!loaded.continued || loaded.openedTick !== saved.tick) p.fail(`the loaded city stands at tick ${String(loaded.openedTick)}, the saved one stood at ${String(saved.tick)}`);
      if (loaded.saveFolder !== "city-1") p.fail(`the loaded city keeps its saves in "${loaded.saveFolder}"`);
      if (Math.abs(loaded.camera.x - saved.camera.x) > 0.5 || Math.abs(loaded.camera.y - saved.camera.y) > 0.5) p.fail(`the view is at ${JSON.stringify(loaded.camera)} after the load, it was at ${JSON.stringify(saved.camera)}`);
      if ((await p.count(testId("mission-letter"))) !== 0) p.fail("the Council's letter opened again on a loaded city");

      // The town that was left is in an autosave, and the loaded save was not written over.
      if (await p.openMenu()) {
        await p.click("menu-saves");
        await p.shown("menu-saves-screen", "the saves list of the menu");
        await page.waitForFunction(`document.querySelectorAll('[data-testid^="save-row-"]').length >= 3`, undefined, { timeout: 30_000 }).catch(() => undefined);
        const ids = await p.saveIds();
        if (!ids.includes(manualId) || !ids.includes("city-1/quick/0")) p.fail("a save went missing while another was loaded");
        await page.keyboard.press("Escape");
        await page.keyboard.press("Escape");
        await sleep(300);
        if ((await p.count(testId("game-menu"))) !== 0 || (await p.count(testId("menu-saves-screen"))) !== 0) p.fail("Escape did not close the saves list and the menu");
      }
    }

    // ---- The quick load, with its key ----
    await p.pause(true);
    await page.keyboard.press("Control+KeyL");
    if (await p.shown("quick-load-confirm", "the question before a quick load")) {
      await p.shoot("saves-quick-load");
      await p.click("quick-load-accept");
      const took = await p.city("the quick load", 'g.openedFrom === "city-1/quick/0"');
      const loaded = await p.facts();
      console.log(`the quick save loaded with its key: ready after ${String(took)} ms; state hash ${String(loaded.openedHash)} against ${String(quickHash)}`);
      if (loaded.openedHash !== quickHash || loaded.openedTick !== quick.tick) p.fail(`the quick load opened tick ${String(loaded.openedTick)} with hash ${String(loaded.openedHash)}, not tick ${String(quick.tick)} with hash ${String(quickHash)}`);
    }

    // ---- A copy of the save under a name, kept in a file ----
    if (manualId !== "" && (await p.openMenu())) {
      await p.click("menu-saves");
      await p.shown(`save-export-${manualId}`, "the list with the save to copy");
      const download = page.waitForEvent("download", { timeout: 30_000 });
      await p.click(`save-export-${manualId}`);
      const file = await download;
      await file.saveAs(copyFile);
      console.log(`  a copy was handed over as "${file.suggestedFilename()}"`);
      if (!/^silt-and-sun-[A-Za-z0-9_-]+\.rcsave$/.test(file.suggestedFilename())) p.fail(`the copy has the file name "${file.suggestedFilename()}"`);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
    }

    // ---- Back to the title ----
    await p.pause(false);
    await page.waitForFunction(`window.__game.tick >= ${String(quick.tick + 20)}`, undefined, { timeout: 60_000 });
    await p.pause(true);
    const leaving = await p.facts();
    const leavingHash = await p.hash();
    if (await p.openMenu()) {
      const from = Date.now();
      await p.click("menu-title");
      if (await p.shown("title-screen", "the title after the menu's way back")) {
        console.log(`back at the title after ${String(Date.now() - from)} ms`);
        await page.waitForFunction(`document.querySelector(${JSON.stringify(testId("title-continue"))}) !== null`, undefined, { timeout: 30_000 }).catch(() => p.fail('the title offers no "Continue" after a city was played'));
        console.log(`  "Continue" names: ${await p.textOf(testId("title-continue-town"))}, ${await p.textOf(testId("title-continue-date"))}`);
        if ((await p.textOf(testId("title-continue-town"))) === "") p.fail('"Continue" does not name the town');
        await p.shoot("saves-title");
      }
    }

    // ---- The saves screen of the title; one save deleted ----
    await p.click("title-load");
    if (await p.shown("saves-screen", "the saves screen")) {
      await page.waitForFunction(`document.querySelectorAll('[data-testid^="save-row-"]').length >= 3`, undefined, { timeout: 30_000 }).catch(() => undefined);
      const ids = await p.saveIds();
      console.log(`  the saves screen: ${await p.textOf(testId("saves-summary"))}: ${ids.join(", ")}`);
      await p.shoot("saves-screen");
      await p.click("save-delete-city-1/quick/0");
      if (await p.shown("saves-confirm", "the question before a save is deleted")) {
        await p.shoot("saves-delete");
        // "Keep" first: nothing is deleted without the second answer.
        await p.click("saves-confirm-keep");
        if (!(await p.saveIds()).includes("city-1/quick/0")) p.fail('"Keep" deleted the save');
        await p.click("save-delete-city-1/quick/0");
        await p.click("saves-confirm-delete");
        await page.waitForFunction(`document.querySelector(${JSON.stringify(testId("save-row-city-1/quick/0"))}) === null`, undefined, { timeout: 30_000 }).catch(() => p.fail("the deleted save stayed in the list"));
        if ((await p.saveIds()).length !== ids.length - 1) p.fail("deleting one save changed the list by more than one");
      }
      await p.click("saves-close");
    }

    // ---- Continue ----
    if (await p.shown("title-continue", '"Continue" on the title')) {
      await p.click("title-continue");
      const took = await p.city('"Continue"');
      const again = await p.facts();
      console.log(`"Continue": ready after ${String(took)} ms from ${String(again.openedFrom)}; state hash ${String(again.openedHash)} against ${String(leavingHash)} when the town was left`);
      if (!again.continued || again.openedHash !== leavingHash || again.openedTick !== leaving.tick) p.fail(`"Continue" opened tick ${String(again.openedTick)} with hash ${String(again.openedHash)}, the town was left at tick ${String(leaving.tick)} with hash ${String(leavingHash)}`);
      if (again.saveFolder !== "city-1") p.fail(`"Continue" opened a city that keeps its saves in "${again.saveFolder}"`);
    }
    void left;

    // ---- A second city beside the first: nothing is replaced ----
    await p.openTitle("ru");
    await p.shown("title-continue", '"Continue" on the title');
    await p.click("title-new");
    await p.city("the second city", "g.openedFrom === null");
    const second = await p.facts();
    if (second.saveFolder !== "city-2") p.fail(`the second city keeps its saves in "${second.saveFolder}", not in "city-2"`);
    await p.click("letter-begin");
    await page.keyboard.press("Control+KeyS");
    await p.shown("save-notice", "the notice after the quick save of the second city");
    console.log(`a second city from the title keeps its saves in "${second.saveFolder}"; the first city's saves stay`);

    // ---- A save that went bad on the disk: labelled, not loaded, still copied to a file ----
    await p.openTitle("ru");
    await p.click("title-load");
    await p.shown("saves-screen", "the saves screen");
    await p.shown("save-row-city-2/quick/0", "the second city's quick save in the list");
    const broke = await page.evaluate(DAMAGE("city-2/quick/0"));
    if (broke !== true) p.fail(`the stored save could not be damaged for the check: ${String(broke)}`);
    await p.click("save-load-city-2/quick/0");
    await page.waitForFunction(`document.querySelector(${JSON.stringify(testId("save-row-city-2/quick/0"))})?.dataset.condition === "damaged"`, undefined, { timeout: 30_000 }).catch(() => p.fail("a damaged save is not labelled in the list"));
    await sleep(300);
    const refusal = ((await page.evaluate("document.getElementById('notice')?.innerText ?? ''")) as string).replace(/\s+/g, " ").trim();
    console.log(`  a damaged save, asked for: "${refusal}"`);
    if (refusal === "") p.fail("nothing says why the damaged save did not load");
    if ((await p.count(testId("title-screen"))) + (await p.count(testId("saves-screen"))) === 0) p.fail("the damaged save was opened");
    if ((await page.evaluate(`document.querySelector(${JSON.stringify(testId("save-load-city-2/quick/0"))}).disabled`)) !== true) p.fail("the damaged save can still be asked to load");
    await p.shoot("saves-damaged");
    const damagedCopy = page.waitForEvent("download", { timeout: 30_000 });
    await p.click("save-export-city-2/quick/0");
    console.log(`  the damaged save is still handed over as "${(await damagedCopy).suggestedFilename()}"`);

    // ---- The same screens in English ----
    await p.openTitle("en");
    await p.shown("title-continue", '"Continue" on the English title');
    await p.shoot("saves-title-en");
    await p.click("title-load");
    if (await p.shown("saves-screen", "the English saves screen")) {
      await page.waitForFunction(`document.querySelectorAll('[data-testid^="save-row-"]').length >= 2`, undefined, { timeout: 30_000 }).catch(() => undefined);
      if (!(await p.saveIds()).includes(manualId)) p.fail("the save under a name is gone from the saves screen");
      // Two towns of one name are told apart by their numbers.
      const towns = [await p.textOf(`${testId("saves-city-city-1")} h2`), await p.textOf(`${testId("saves-city-city-2")} h2`)];
      console.log(`  the English saves screen: ${await p.textOf(testId("saves-summary"))}: ${towns.join(" / ")}`);
      if (!towns[0]?.endsWith("1") || !towns[1]?.endsWith("2")) p.fail(`two towns of one name are not numbered: ${towns.join(" / ")}`);
      await p.shoot("saves-screen-en");
    }
    await first.context.close();

    // ================= The second profile: an empty store, and the copy =================
    if (manualId !== "") {
      const other = await open();
      const q = player(other.page, base, problems);
      await q.openTitle("ru");
      await sleep(600);
      if ((await q.count(testId("title-continue"))) !== 0) q.fail('an empty profile offers "Continue"');
      await q.click("title-load");
      await q.shown("saves-empty", "the empty saves screen");
      const chooser = other.page.waitForEvent("filechooser", { timeout: 30_000 });
      await q.click("saves-import");
      await (await chooser).setFiles(copyFile);
      await other.page.waitForFunction(`document.querySelectorAll('[data-testid^="save-row-"]').length === 1`, undefined, { timeout: 30_000 }).catch(() => q.fail("the copy did not appear in the list"));
      const [imported] = await q.saveIds();
      await q.shoot("saves-imported");
      if (imported !== undefined) {
        const row = await q.textOf(testId(`save-row-${imported}`));
        if (!row.includes(SAVE_NAME)) q.fail(`the copy lost its name: "${row.replace(/\s+/g, " ")}"`);
        await q.click(`save-load-${imported}`);
        await q.city("the copy brought back");
        const back = await q.facts();
        console.log(`the copy brought back into an empty store as ${imported}: state hash ${String(back.openedHash)} against ${String(savedHash)} when it was saved`);
        if (back.openedHash !== savedHash || back.openedTick !== saved.tick) q.fail(`the copy opened tick ${String(back.openedTick)} with hash ${String(back.openedHash)}, the save had tick ${String(saved.tick)} and hash ${String(savedHash)}`);
      }
      await other.context.close();
    }
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  } finally {
    await browser.close();
    await server?.close();
    rmSync(scratch, { recursive: true, force: true });
  }

  for (const error of consoleErrors) problems.push(`the page reported an error: ${error}`);
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "title and saves: PASS" : "title and saves: FAIL");
  return problems.length === 0;
}
