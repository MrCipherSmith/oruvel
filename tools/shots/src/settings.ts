// The settings, the cost of the picture, a lost graphics context and the report after an error
// on the built game (`pnpm shot --settings`; `--only pages,home,kept,cost,context,error,clear,keys,update,slow`).
//
//   settings-title-<size>.png, settings-<page>-<size>.png   every page at four sizes
//   settings-home-<size>.png         the way to the Home Screen, from the title and with a town kept
//   settings-130.png                 the town at 130 % on 1280x800
//   settings-preset-<name>.png       one town in the three pictures
//   settings-lost.png, -restored     the card of a lost picture, and the picture after it
//   settings-error-<size>.png        the card of a stopped game
//   settings-clear-<n>-<size>.png    the two questions
//   settings-update-<size>.png       the card of a new version beside the Herald's cards
//
// Counts and pixels are judged. Nothing is said about speed: this browser draws in software.

import { appendFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic, SCREENSHOT_TIMEOUT_MS, type BrowserContext, type BrowserPage } from "./browser.js";
import { SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { openScene, writeScenes } from "./playScenes.js";
import { decodePng, differingPixelShare, lumaVariance, type Image } from "./png.js";

const SIZES = [{ width: 1280, height: 800 }, { width: 402, height: 874 }, { width: 826, height: 378 }, { width: 1024, height: 768 }] as const;
const PAGES = ["picture", "interface", "messages", "sound", "language", "controls", "data"] as const;
const PARTS = ["pages", "home", "kept", "cost", "context", "error", "clear", "keys", "update", "slow"] as const;
/** Phones and tablets, held upright and sideways, as the browser leaves them. */
const FINGER_SIZES = [{ width: 402, height: 780 }, { width: 360, height: 690 }, { width: 780, height: 360 }, { width: 820, height: 1100 }] as const;
/** What a finger needs, in CSS pixels. */
const FINGER = 44;
const MIN_LUMA_VARIANCE = 50;

const id = (name: string): string => `[data-testid="${name}"]`;
const one = (name: string): string => `document.querySelector('${id(name)}')`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const nameOf = (size: { readonly width: number; readonly height: number }): string => `${String(size.width)}x${String(size.height)}`;

/** Runs in the page: what is wrong with the sheet on top. Its controls are the labels and buttons that are pressed. */
const SHEET_FAULTS = `(() => {
  const sheet = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].at(-1);
  if (!sheet) return ["there is no sheet"];
  const out = [];
  const box = sheet.getBoundingClientRect();
  if (box.left < -0.5 || box.top < -0.5 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5) out.push("the sheet leaves the window: " + [box.left, box.top, box.right, box.bottom].map(Math.round).join(","));
  if (sheet.scrollWidth > sheet.clientWidth + 1) out.push("the sheet is wider than its place");
  const say = (e) => e.dataset.testid ?? e.closest("[data-testid]")?.dataset.testid ?? e.tagName;
  const controls = [...sheet.querySelectorAll('button, label[data-testid], input[type="range"]')].filter((e) => e.getClientRects().length > 0);
  const places = [];
  for (const control of controls) {
    control.scrollIntoView({ block: "nearest" });
    const r = control.getBoundingClientRect();
    const name = say(control);
    if (r.width < ${FINGER} - 0.5 || r.height < ${FINGER} - 0.5) out.push(name + " is " + Math.round(r.width) + "x" + Math.round(r.height));
    if (r.left < box.left - 0.5 || r.right > box.right + 0.5) out.push(name + " sticks out of the sheet");
    const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    if (!hit || !(control === hit || control.contains(hit) || hit.contains(control))) out.push(name + " is covered by " + (hit ? say(hit) : "nothing"));
    places.push({ control, name, left: r.left, right: r.right, top: r.top + sheet.scrollTop, bottom: r.bottom + sheet.scrollTop });
  }
  for (const [i, a] of places.entries()) for (const b of places.slice(i + 1)) {
    if (a.control.contains(b.control) || b.control.contains(a.control)) continue;
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(a.name + " lies over " + b.name);
  }
  for (const text of sheet.querySelectorAll("span, p, h2, h3, dt, button")) if (text.scrollWidth > text.clientWidth + 1 && text.clientWidth > 0 && getComputedStyle(text).display !== "inline") out.push("words are cut in " + say(text) + ": " + text.textContent.slice(0, 40));
  sheet.scrollTop = 0;
  return out;
})()`;

/** Runs in the page: the panels of the town that leave the window. */
const TOWN_FAULTS = `[...document.querySelectorAll('#ui-root section, #ui-root [data-testid="build-dock"], #ui-root [data-testid="menu-button"], #ui-root [data-testid="herald-bell"]')]
  .filter((e) => e.getClientRects().length > 0).map((e) => ({ e, r: e.getBoundingClientRect() }))
  .filter(({ r }) => r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)
  .map(({ e, r }) => (e.dataset.testid ?? e.className) + " " + [r.left, r.top, r.right, r.bottom].map(Math.round).join(","))`;

interface Picture { readonly preset: string; readonly calm: boolean; readonly width: number; readonly height: number; readonly frames: number; readonly firePieces: number; readonly lost: boolean }

export async function runSettingsWalk(args: ReadonlyMap<string, string>): Promise<string[]> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const only = args.get("only")?.split(",") ?? [...PARTS];
  const problems: string[] = [];
  const fail = (what: string): void => {
    problems.push(what);
    console.log(`  ! ${what}`);
  };
  const server = await serveStatic(WEB_BUILD_DIR);
  const browser = await launchBrowser({ gpu: false, headed: false, channel: null });
  const folder = writeScenes();
  const game = new URL(`${server.url}?debug=1&sw=0`);
  /** Errors of the page that a part makes on purpose. */
  let expected = "";

  /** A browser of its own for each part: nothing kept from the one before. */
  const visit = async (size: { width: number; height: number }, deviceScaleFactor = 1, byFinger = false) => {
    const context: BrowserContext = await browser.newContext({ viewport: { ...size }, deviceScaleFactor, ...(byFinger ? { hasTouch: true } : {}) });
    const page: BrowserPage = await context.newPage();
    page.on("pageerror", (error) => fail(`page error: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error" && (expected === "" || !message.text().includes(expected))) fail(`console error: ${message.text()}`);
    });
    const ask = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
    const until = async (expression: string, what: string, timeout = 30_000): Promise<boolean> => {
      try {
        await page.waitForFunction(expression, undefined, { timeout });
        return true;
      } catch {
        fail(what);
        return false;
      }
    };
    const click = (name: string): Promise<void> => page.locator(id(name)).click({ timeout: 30_000 });
    const shoot = async (name: string, wait = 400): Promise<Image> => {
      await sleep(wait);
      const png = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS });
      const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
      writeFileSync(file, png);
      console.log(file);
      const image = decodePng(png);
      if (lumaVariance(image) < MIN_LUMA_VARIANCE) fail(`${name}.png is blank`);
      const keys = await ask<string>("(document.body.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(' ')");
      if (keys !== "") fail(`${name}.png shows text keys: ${keys}`);
      return image;
    };
    const sheet = async (where: string): Promise<void> => {
      for (const fault of await ask<string[]>(SHEET_FAULTS)) fail(`${where}: ${fault}`);
    };
    const title = async (): Promise<void> => {
      await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
      await until(`${one("title-screen")} !== null`, "there is no title");
    };
    /** Opens a played town and lets it stand. */
    const town = async (scene: string): Promise<void> => {
      await title();
      await openScene(page, game, folder, scene);
      await ask("document.activeElement?.blur?.()");
      if (!(await ask<boolean>("window.__game.paused"))) await page.keyboard.press("Space");
      await until("window.__game.paused", `the town "${scene}" does not stand still`);
    };
    const settingsPage = async (name: string): Promise<void> => {
      await click("menu-button");
      await click("menu-settings");
      await click(`settings-open-${name}`);
    };
    const leave = async (): Promise<void> => {
      for (let step = 0; step < 6 && (await ask<number>(`document.querySelectorAll('[role="dialog"], [role="alertdialog"]').length`)) > 0; step++) {
        await page.keyboard.press("Escape");
        await sleep(200);
      }
    };
    const picture = (): Promise<Picture> => ask<Picture>("({ ...window.__game.picture })");
    return { context, page, ask, until, click, shoot, sheet, title, town, settingsPage, leave, picture };
  };

  try {
    if (only.includes("pages")) {
      console.log("1. every page at four sizes, from the title and from the menu");
      const v = await visit(SIZES[0]);
      for (const from of ["title", "menu"] as const) {
        if (from === "title") await v.title();
        else await v.town("victory");
        await v.leave();
        for (const size of SIZES) {
          await v.page.setViewportSize({ ...size });
          await sleep(500);
          if (from === "menu") {
            await v.click("menu-button");
            await sleep(200);
            await v.sheet(`the menu at ${nameOf(size)}`);
            await v.shoot(`settings-menu-${nameOf(size)}`);
            await v.click("menu-settings");
          } else await v.click("title-settings");
          await sleep(200);
          await v.sheet(`the list from the ${from} at ${nameOf(size)}`);
          await v.shoot(`settings-list-${from}-${nameOf(size)}`);
          for (const name of PAGES) {
            await v.click(`settings-open-${name}`);
            if (name === "data") await v.until(`!${one("settings-clear")}.disabled`, "what is kept was not counted");
            await sleep(200);
            await v.sheet(`${name} from the ${from} at ${nameOf(size)}`);
            if (from === "menu") await v.shoot(`settings-${name}-${nameOf(size)}`);
            if (name === "data" && from === "menu") {
              await v.click("settings-clear");
              await v.sheet(`the first question at ${nameOf(size)}`);
              await v.shoot(`settings-clear-1-${nameOf(size)}`);
              await v.click("settings-clear-next");
              await v.sheet(`the second question at ${nameOf(size)}`);
              await v.shoot(`settings-clear-2-${nameOf(size)}`);
              await v.click("settings-clear-keep");
            }
            await v.click("settings-back");
          }
          await v.leave();
          if (from === "title" && (await v.ask<boolean>(`${one("title-screen")} === null`))) fail(`Escape does not lead back to the title at ${nameOf(size)}`);
        }
      }
      await v.context.close();
    }

    if (only.includes("home")) {
      console.log("1b. the way to the Home Screen: a tab on a phone or a tablet, without a town and with one");
      const v = await visit(FINGER_SIZES[0], 2, true);
      // The mark of a browser that puts sites on the Home Screen, in a tab.
      await v.context.addInitScript({ content: "Object.defineProperty(Navigator.prototype, 'standalone', { configurable: true, get: () => false })" });
      for (const kept of [false, true]) {
        if (kept) await v.town("victory");
        await v.title();
        for (const size of FINGER_SIZES) {
          const where = `${nameOf(size)}${kept ? " with a town" : ""}`;
          await v.page.setViewportSize({ ...size });
          await sleep(500);
          const cut = await v.ask<string[]>(`[...document.querySelectorAll('[data-testid="title-screen"] button')].filter((e) => { e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.dataset.testid)`);
          if (cut.length > 0) fail(`the title at ${where} cuts ${cut.join(", ")}`);
          await v.shoot(`settings-home-title-${kept ? "town-" : ""}${nameOf(size)}`);
          await v.click("title-home");
          const steps = kept ? 5 : 3;
          await v.until(`document.querySelectorAll('${id("settings-home-steps")} li').length === ${String(steps)}`, `the page does not show ${String(steps)} steps at ${where}`);
          await v.sheet(`the Home Screen page at ${where}`);
          await v.shoot(`settings-home-${kept ? "town-" : ""}${nameOf(size)}`);
          await v.leave();
        }
      }
      await v.context.close();
    }

    if (only.includes("kept")) {
      console.log("2. a change acts at once, is there on the next visit, and can be put back");
      const v = await visit(SIZES[0]);
      await v.town("victory");
      await v.leave();
      await v.settingsPage("interface");
      await v.click("settings-scale-130");
      await sleep(300);
      await v.sheet("the interface page at 130 %");
      await v.leave();
      for (const fault of await v.ask<string[]>(TOWN_FAULTS)) fail(`at 130 % on 1280x800: ${fault}`);
      await v.shoot("settings-130");
      // A large phone held upright has room for the next size.
      await v.page.setViewportSize({ width: 430, height: 932 });
      await sleep(500);
      if ((await v.ask<string>("document.documentElement.style.fontSize")) !== "115%") fail("a phone held upright does not show the largest size it has room for");
      for (const fault of await v.ask<string[]>(TOWN_FAULTS)) fail(`at 115 % on 430x932: ${fault}`);
      await v.shoot("settings-115-phone");
      await v.settingsPage("sound");
      await v.sheet("the sound page at 115 % on 430x932");
      await v.shoot("settings-115-phone-sound");
      await v.leave();
      await v.page.setViewportSize({ ...SIZES[0] });
      await sleep(500);
      await v.settingsPage("picture");
      await v.click("settings-calm");
      if ((await v.ask<string>("document.documentElement.dataset.rcCalm")) !== "yes" || !(await v.picture()).calm) fail("the calm picture is not in force at once");
      await v.leave();
      await v.settingsPage("language");
      await v.click("settings-language-en");
      await sleep(200);
      if ((await v.ask<string>("document.documentElement.lang + ' ' + document.title")) !== "en Silt and Sun") fail(`the page did not change its language: ${await v.ask<string>("document.documentElement.lang + ' ' + document.title")}`);
      await v.leave();
      await v.shoot("settings-english-130");
      await v.title();
      if ((await v.ask<string>("document.documentElement.lang + document.documentElement.dataset.rcCalm")) !== "enyes") fail("language and calm picture were not kept for the title");
      await v.click("title-settings");
      await v.click("settings-open-interface");
      if ((await v.ask<string>(`${one("settings-scale")}.dataset.value`)) !== "130") fail("the size was not kept");
      await v.click("settings-reset");
      if ((await v.ask<string>(`${one("settings-scale")}.dataset.value`)) !== "100") fail("the page was not put back");
      if (await v.ask<boolean>(`${one("settings-reset")} !== null`)) fail("the way back is offered with nothing to put back");
      await v.context.close();
    }

    if (only.includes("cost")) {
      console.log("3. what the three pictures cost, on a display of one pixel and of two");
      for (const ratio of [1, 2]) {
        const v = await visit(SIZES[0], ratio);
        for (const scene of ["fire", "victory"]) {
          await v.town(scene);
          await v.leave();
          for (const preset of ["sharp", "balanced", "fast"]) {
            await v.settingsPage("picture");
            await v.click(`settings-preset-${preset}`);
            await v.leave();
            await sleep(900);
            const { width, height, firePieces, preset: now } = await v.picture();
            const { drawCalls, triangles } = await v.ask<{ drawCalls: number; triangles: number }>("({ drawCalls: window.__game.people.drawCalls, triangles: window.__game.people.triangles })");
            if (now !== preset) fail(`the picture is "${now}", not "${preset}"`);
            const wanted = { sharp: [1, 2], balanced: [1, 1.5], fast: [0.75, 1] }[preset]?.[ratio - 1] ?? 0;
            if (Math.abs(width - 1280 * wanted) > 2 || Math.abs(height - 800 * wanted) > 2) fail(`${preset} on a display of ${String(ratio)} draws ${String(width)}x${String(height)}`);
            console.log(`  display ${String(ratio)}, ${scene}, ${preset}: ${String(width)}x${String(height)} = ${String(width * height)} pixels, ${String(drawCalls)} draw calls, ${String(triangles)} triangles, ${String(firePieces)} pieces of fire and smoke`);
            if (scene === "fire" || ratio === 1) await v.shoot(`settings-preset-${scene}-${preset}-${String(ratio)}`);
          }
        }
        if (ratio === 1) {
          // A standing town nobody touches: a few frames a second instead of all of them.
          await sleep(2500);
          const frames = async (ms: number): Promise<number> => {
            const from = (await v.picture()).frames;
            await sleep(ms);
            return (await v.picture()).frames - from;
          };
          const idle = await frames(4000);
          await v.page.mouse.move(600, 400);
          const touched = await frames(1500);
          console.log(`  standing alone: ${String(idle)} frames in 4 s; in the 1.5 s after a move of the mouse: ${String(touched)}`);
          if (idle > 18 || idle < 6) fail(`a standing town drew ${String(idle)} frames in 4 s, not about 16`);
          if (touched / 1.5 <= idle / 4) fail("a move of the mouse did not bring the full rate back");
        }
        await v.context.close();
      }
    }

    if (only.includes("context")) {
      console.log("4. the browser takes the graphics context and gives it back");
      const v = await visit(SIZES[0]);
      await v.town("victory");
      await v.leave();
      await v.page.mouse.move(640, 300);
      const before = await v.shoot("settings-before", 2500);
      const hash = await v.ask<number>("window.__game.hash()");
      const canvas = `[...document.querySelectorAll("canvas")].find((c) => c.width > 600)`;
      await v.ask(`void (window.__lose = ${canvas}.getContext("webgl2").getExtension("WEBGL_lose_context"))`);
      await v.ask("window.__lose.loseContext()");
      await v.until("window.__game.picture.lost", "the game did not hear of the loss");
      await v.shoot("settings-lost", 300);
      if ((await v.ask<string>("document.getElementById('notice').innerText")) === "") fail("nothing is said about the lost picture");
      await v.ask("window.__lose.restoreContext()");
      await v.until("!window.__game.picture.lost && document.getElementById('notice').hidden", "the picture did not come back");
      await v.page.mouse.move(640, 300);
      const after = await v.shoot("settings-restored", 2500);
      const share = differingPixelShare(before, after, 12);
      console.log(`  pixels that differ after it: ${(share * 100).toFixed(3)} %`);
      if (share > 0.005) fail(`${(share * 100).toFixed(2)} % of the picture differs after the context came back`);
      if ((await v.ask<number>("window.__game.hash()")) !== hash) fail("the town is another one after the context came back");
      if (!(await v.ask<boolean>("window.__game.paused"))) fail("a town that stood runs after the context came back");
      // A running town waits for its picture and then goes on by itself.
      await v.page.keyboard.press("Space");
      await v.until("!window.__game.paused", "the town does not run");
      await v.ask("window.__lose.loseContext()");
      await v.until("window.__game.paused", "the town runs on without a picture");
      await v.ask("window.__lose.restoreContext()");
      await v.until("!window.__game.paused", "the town did not go on with its picture");
      // One that does not come back: the card offers to open the page again.
      await v.ask("window.__lose.loseContext()");
      if (await v.until(`${one("picture-reopen")} !== null`, "no way on from a picture that stays away")) {
        await v.shoot("settings-gone");
        await v.click("picture-reopen");
        await v.until("window.__game?.ready === true && window.__game.picture.lost === false", "the town did not open again", 120_000);
      }
      if ((await v.ask<string | null>("window.__game.error ?? null")) !== null) fail("the game stopped over the lost context");
      await v.context.close();
    }

    if (only.includes("error")) {
      console.log("5. an error: the card, the report file, the last save");
      const v = await visit(SIZES[0]);
      await v.town("victory");
      await v.leave();
      expected = "a fault made by the check at /home/somebody";
      // Every frame asks whether the page is seen: here the answer fails.
      await v.ask(`void Object.defineProperty(document, "visibilityState", { configurable: true, get() { if (window.__broken) throw new Error(${JSON.stringify(expected)}); return "visible"; } })`);
      await sleep(300);
      await v.ask("void (window.__broken = true)");
      const stopped = await v.until(`${one("crash-report")} !== null`, "the error brought no card");
      await v.ask("void (window.__broken = false)");
      if (stopped) {
        for (const size of SIZES) {
          await v.page.setViewportSize({ ...size });
          await sleep(300);
          const faults = await v.ask<string[]>(`(() => { const n = document.getElementById("notice").getBoundingClientRect(); const out = []; if (n.left < 0 || n.top < 0 || n.right > innerWidth || n.bottom > innerHeight) out.push("the card leaves the window"); for (const b of document.querySelectorAll("#notice button")) { const r = b.getBoundingClientRect(); if (r.height < ${FINGER}) out.push("a button is " + r.height + " px high"); if (!b.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2))) out.push("a button is covered"); } return out; })()`);
          for (const fault of faults) fail(`the card of an error at ${nameOf(size)}: ${fault}`);
          await v.shoot(`settings-error-${nameOf(size)}`);
        }
        const handed = v.page.waitForEvent("download", { timeout: 30_000 });
        await v.click("crash-report");
        const file = await handed;
        const path = resolve(SHOTS_OUT_DIR, "settings-report.json");
        await file.saveAs(path);
        const text = readFileSync(path, "utf8");
        const report = JSON.parse(text) as Record<string, unknown>;
        console.log(`  ${file.suggestedFilename()}: ${String(text.length)} characters, ${Object.keys(report).join(", ")}`);
        if (report["format"] !== "rcreport") fail("the file is no report");
        for (const secret of ["somebody", "/home", "http", "Mozilla", "202"]) if (text.includes(secret)) fail(`the report holds "${secret}"`);
        await v.until(`document.getElementById("notice").innerText.includes("silt-and-sun-report")`, "the card does not say that the report was saved");
        await v.shoot("settings-error-saved");
        await v.click("crash-reload");
        await v.until("window.__game?.ready === true && !window.__game.error", "the last save did not open after an error", 120_000);
      }
      expected = "";
      await v.context.close();
    }

    if (only.includes("clear")) {
      console.log("6. a copy to a file, all data cleared, the copy brought back");
      const v = await visit(SIZES[0]);
      await v.town("victory");
      await v.leave();
      const hash = await v.ask<number>("window.__game.hash()");
      const copy = resolve(SHOTS_OUT_DIR, "settings-copy.rcsave");
      const handed = v.page.waitForEvent("download", { timeout: 60_000 });
      await v.click("menu-button");
      await v.click("menu-keep-copy");
      await (await handed).saveAs(copy);
      await v.leave();
      await v.settingsPage("sound");
      await v.click("music-mute");
      await v.leave();
      await v.settingsPage("data");
      await v.until(`!${one("settings-clear")}.disabled`, "what is kept was not counted");
      await v.click("settings-clear");
      await v.click("settings-clear-next");
      await v.click("settings-clear-yes");
      await v.until(`${one("title-screen")} !== null`, "the page did not start again at the title", 60_000);
      if (await v.ask<boolean>(`${one("title-continue")} !== null`)) fail("the title still offers a town to continue");
      const left = await v.ask<number>(`new Promise((done) => { const opening = indexedDB.open("rc", 1); opening.onsuccess = () => { const asked = opening.result.transaction("saves").objectStore("saves").count(); asked.onsuccess = () => { opening.result.close(); done(asked.result); }; }; })`);
      if (left !== 0) fail(`${String(left)} saves are left after the clearing`);
      await v.click("title-settings");
      await v.click("settings-open-sound");
      if ((await v.ask<string>(`${one("music-row")}.dataset.muted`)) !== "no") fail("the settings were not cleared");
      await v.leave();
      await v.shoot("settings-cleared");
      await v.click("title-load");
      const chooser = v.page.waitForEvent("filechooser", { timeout: 30_000 });
      await v.click("saves-import");
      await (await chooser).setFiles(copy);
      await v.until(`document.querySelector('[data-testid^="save-load-"]') !== null`, "the copy did not come back");
      await v.page.locator('[data-testid^="save-load-"]').click({ timeout: 30_000 });
      await v.until("window.__game?.ready === true", "the copy did not open", 120_000);
      const again = await v.ask<number>("window.__game.openedHash");
      console.log(`  state hash before ${String(hash)}, after the way through the file ${String(again)}`);
      if (again !== hash) fail("the town from the copy is not the town that was cleared");
      await v.context.close();
    }

    if (only.includes("keys")) {
      console.log("7. the key of the quick save under the menu; Escape closes the topmost thing alone");
      const v = await visit(SIZES[0]);
      await v.title();
      await v.page.goto(`${game.href}&new=1`, { waitUntil: "load", timeout: 60_000 });
      await v.until("window.__game?.ready === true", "a new town did not start", 120_000);
      const there = (name: string): Promise<boolean> => v.ask<boolean>(`${one(name)} !== null`);
      if (!(await there("mission-letter"))) fail("a new town has no letter");
      // A letter that is open, and over it the question before a quick load.
      await v.page.keyboard.press("Control+KeyL");
      await v.until(`${one("quick-load-confirm")} !== null`, "the key of the quick load asks nothing");
      await v.page.keyboard.press("Escape");
      await sleep(300);
      const [question, letter] = [await there("quick-load-confirm"), await there("mission-letter")];
      console.log(`  after one Escape: the question is ${question ? "open" : "closed"}, the letter ${letter ? "open" : "closed"}`);
      if (question || !letter) fail("Escape on the question before a quick load did not close the question alone");
      await v.page.keyboard.press("Escape");
      await sleep(300);
      if (await there("mission-letter")) fail("the second Escape did not close the letter");
      for (const where of ["the menu", "a page of the settings", "the name of a save"]) {
        await v.click("menu-button");
        if (where === "a page of the settings") {
          await v.click("menu-settings");
          await v.click("settings-open-picture");
        } else if (where !== "the menu") await v.click("menu-save-as");
        await sleep(200);
        await v.page.keyboard.press("Control+KeyS");
        if (await v.until(`${one("save-notice")} !== null`, `the key of the quick save says nothing under ${where}`, 8000)) {
          console.log(`  under ${where}: "${await v.ask<string>(`${one("save-notice")}.innerText.replace(/\\s+/g, " ")`)}"`);
          if (await v.ask<boolean>(`${one("menu-scrim")} !== null`)) fail(`the notice of the save lies under ${where}`);
          await v.click("save-notice-close");
        }
        await v.leave();
      }
      await v.context.close();
    }

    if (only.includes("update")) {
      console.log("8. a new version of the game waits");
      // A build of its own to change: the browser then finds another service worker, as after a release.
      const build = resolve(SHOTS_OUT_DIR, "settings-build");
      rmSync(build, { recursive: true, force: true });
      cpSync(WEB_BUILD_DIR, build, { recursive: true });
      // Only a release writes it, and the game asks for it: without it the page reports a missing file.
      writeFileSync(resolve(build, "version.txt"), "walk");
      const site = await serveStatic(build);
      const v = await visit(SIZES[0]);
      try {
        await v.page.goto(`${site.url}?title=1&picture=still&debug=1`, { waitUntil: "load", timeout: 60_000 });
        await v.until("window.__app?.update.offlineReady === true", "the first build did not install", 120_000);
        await openScene(v.page, new URL(`${site.url}?debug=1`), folder, "fire");
        if (!(await v.ask<boolean>("window.__game.paused"))) await v.page.keyboard.press("Space");
        appendFileSync(resolve(build, "sw.js"), "\n// the next build\n");
        await v.ask("window.__app.checkForUpdate()");
        const card = one("update-card");
        await v.until(`${card} !== null`, "no card about the new version", 120_000);
        for (const size of SIZES) {
          await v.page.setViewportSize({ ...size });
          await sleep(500);
          if ((size.width < 500 || size.height < 500) && (await v.ask<boolean>(`${one("guide-dismiss")} !== null`))) {
            // The guide's line lies over the place there: the card waits for it to be put away.
            if (await v.ask<boolean>(`${card} !== null`)) fail(`the card of a new version lies under the guide at ${nameOf(size)}`);
            await v.click("guide-dismiss");
            await v.until(`${card} !== null`, `no card at ${nameOf(size)} after the guide was put away`);
          }
          const over = await v.ask<string[]>(`(() => {
            const card = ${card};
            const c = card.getBoundingClientRect();
            const out = [];
            if (c.left < -0.5 || c.top < -0.5 || c.right > innerWidth + 0.5 || c.bottom > innerHeight + 0.5) out.push("it leaves the window");
            for (const e of document.querySelectorAll('#ui-root [data-testid], #ui-root section')) {
              if (e.contains(card) || card.contains(e) || e.getClientRects().length === 0) continue;
              const r = e.getBoundingClientRect();
              const w = Math.min(c.right, r.right) - Math.max(c.left, r.left), h = Math.min(c.bottom, r.bottom) - Math.max(c.top, r.top);
              if (w > 1 && h > 1 && getComputedStyle(e).pointerEvents !== "none") out.push("it shares " + Math.round(w) + "x" + Math.round(h) + " px with " + (e.dataset.testid ?? e.className));
            }
            for (const b of card.querySelectorAll("button")) {
              const r = b.getBoundingClientRect();
              if (r.height < ${FINGER} - 0.5 || r.width < ${FINGER} - 0.5) out.push("a button is " + Math.round(r.width) + "x" + Math.round(r.height));
              if (!b.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2))) out.push("a button is covered");
            }
            return out;
          })()`);
          for (const what of over) fail(`the card of a new version at ${nameOf(size)}: ${what}`);
          await v.shoot(`settings-update-${nameOf(size)}`);
        }
      } finally {
        await v.context.close();
        await site.close();
        rmSync(build, { recursive: true, force: true });
      }
    }

    if (only.includes("slow")) {
      console.log("9. a picture that stays slow: the offer, once");
      const v = await visit(SIZES[1]);
      // Every frame of this page takes 50 ms and more, on any machine.
      await v.context.addInitScript({ content: "const next = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (run) => next((at) => { const until = performance.now() + 50; while (performance.now() < until); run(at); });" });
      await v.title();
      await openScene(v.page, new URL(`${game.href}&offer=1`), folder, "fire"); // the other town is won within a minute and then stands still
      await v.leave();
      if (await v.ask<boolean>(`${one("guide-dismiss")} !== null`)) await v.click("guide-dismiss");
      if (await v.ask<boolean>("window.__game.paused")) await v.page.keyboard.press("Space");
      if (await v.until(`${one("slow-offer")} !== null`, "a slow picture brought no offer", 150_000)) {
        if ((await v.picture()).preset !== "balanced") fail("the picture was changed without a word of the player");
        await v.shoot("settings-slow-offer");
        await v.click("slow-offer-take");
        await sleep(500);
        if ((await v.picture()).preset !== "fast") fail("the offer was taken and the picture is not fast");
        // The store puts a word of its own before the name of a setting.
        const kept = await v.ask<{ fastOffered?: boolean } | null>(`new Promise((done) => { const opening = indexedDB.open("rc", 1); opening.onsuccess = () => { const store = opening.result.transaction("meta").objectStore("meta"); const names = store.getAllKeys(); names.onsuccess = () => { const asked = store.get(names.result.find((name) => String(name).endsWith("settings.picture")) ?? ""); asked.onsuccess = () => { opening.result.close(); done(asked.result ?? null); }; }; }; })`);
        if (kept?.fastOffered !== true) fail(`that the fast picture was offered is not kept: ${JSON.stringify(kept)}`);
      }
      await v.context.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
