// `pnpm shot --valley`: trade with partner towns, what a neighbour asks for and the valley's share in the browser, with real
// clicks (decision D_trade_pages). No mission of the game has them yet, so the game is served by its development server with the
// trial of tools/drafts in the place of mission 2, and the towns are the settler's (`valley-scenes`):
//
//   1. no building that receives a caravan: the page says so and leads to the build bar
//   2. a route is opened; a rule is set, changed and taken back
//   3. a caravan stands in the town: the page beside the core's own numbers; the share in the purse; the Almanac
//   4. a neighbour asks: the Herald, the page, the answer, the sending, a reload
//   5. the last days of a word
//   6. the Valley Map: from the page and with its key, a finished town on its cord, a dock that is missing, a route opened there
//
// In a full window, an upright phone and a low one, the pages in both languages. Pictures in `shots-out/`: valley-*.png.
// It returns the list of problems.

import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser } from "./browser.js";
import { closeJournal, messageOf } from "./heraldWords.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";
import { putScene } from "./playScenes.js";
import { decodePng, lumaVariance } from "./png.js";

interface Size { readonly width: number; readonly height: number }
const SIZES: readonly Size[] = [{ width: 1280, height: 800 }, { width: 402, height: 874 }, { width: 826, height: 378 }];
const [FULL, PHONE] = SIZES as [Size, Size];
const MIN_LUMA_VARIANCE = 50;
const READY_MS = 180_000;
const FINGER = 44;
type Language = "RU" | "EN";
interface Told {
  readonly trade: { readonly routes: readonly { readonly partner: string; readonly daysLeft: number; readonly buys: readonly { readonly rings: number }[]; readonly sells: readonly { readonly rings: number }[] }[] };
  readonly request: { readonly units: number; readonly sent: number; readonly stored: number; readonly daysLeft: number } | null;
  readonly share: { readonly due: number } | null;
}

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
/** The digits of a text, without the spaces and commas that part thousands. */
const numbers = (text: string): number[] => (text.replace(/(\d)[\s,](?=\d{3}(?:\D|$))/g, "$1").match(/\d+/g) ?? []).map(Number);

/** The development server of tools/drafts, as a process of its own; `stop` ends it. */
async function serveTrial(): Promise<{ readonly url: string; stop(): Promise<void> }> {
  const child = spawn(process.execPath, ["--import", "tsx", "src/cli/open.ts", "--mission", "m91_neighbours"], { cwd: resolve(REPO_ROOT, "tools/drafts"), stdio: ["ignore", "pipe", 2] });
  const ended = new Promise<void>((done) => child.once("exit", () => done()));
  const stop = async (): Promise<void> => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    await ended;
  };
  const url = await new Promise<string>((found, failed) => {
    let said = "";
    child.stdout?.on("data", (part: Buffer) => {
      said += part.toString();
      const at = /plays at (\S+)/.exec(said)?.[1];
      if (at !== undefined) found(new URL(".", at.split("?")[0]).href);
    });
    child.once("exit", (code) => failed(new Error(`the trial's server ended with code ${String(code)}: ${said}`)));
  });
  return { url, stop };
}

export async function runValleyWalk(): Promise<string[]> {
  const problems: string[] = [];
  const fail = (what: string): void => void problems.push(`valley: ${what}`);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/drafts", "valley-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
  const { towns: told, signs: signKinds } = JSON.parse(readFileSync(resolve(folder, "valley-facts.json"), "utf8")) as { readonly towns: Readonly<Record<string, Told>>; readonly signs: readonly string[] };
  const server = await serveTrial();
  const browser = await launchBrowser({ gpu: false, headed: false, channel: null });
  try {
    const context = await browser.newContext({ viewport: { ...FULL }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on("pageerror", (error) => fail(`page error: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") fail(`console error: ${message.text()}`);
    });
    const ask = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
    const waitFor = async (expression: string, what: string, timeout = 60_000): Promise<boolean> => {
      try {
        await page.waitForFunction(expression, undefined, { timeout, polling: 50 });
        return true;
      } catch {
        fail(what);
        return false;
      }
    };
    const there = (selector: string): string => `document.querySelector('${selector}') !== null`;
    const click = (name: string): Promise<void> => page.locator(id(name)).click({ timeout: 15_000 });
    const textOf = async (selector: string): Promise<string> => (await page.locator(selector).innerText({ timeout: 10_000 })).replace(/\s+/g, " ").trim();
    const shoot = async (name: string): Promise<void> => {
      const png = await page.screenshot();
      const file = resolve(SHOTS_OUT_DIR, `valley-${name}.png`);
      writeFileSync(file, png);
      console.log(file);
      if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) fail(`${name} is blank`);
      const odd = await ask<string>("(document.body.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]|\\{[A-Za-z0-9]+\\}/g) ?? []).join(' ')");
      if (odd !== "") fail(`${name} shows text keys or unfilled places: ${odd}`);
    };
    /** Nothing of the sheet is cut off or outside, and on a phone every button of these pages is large enough for a finger. */
    const whole = async (where: string, finger: boolean): Promise<void> => {
      const part = id("council");
      const bad = await ask<string>(`(() => {
        const out = [];
        for (const one of document.querySelectorAll('${part}, ${part} *')) {
          const box = one.getBoundingClientRect();
          if (box.width === 0 || one.tagName === "H2" || one.closest("svg") !== null || getComputedStyle(one).clipPath === "inset(50%)") continue;
          const name = one.dataset.testid ?? one.className;
          if (box.left < -0.5 || box.right > innerWidth + 0.5) out.push("outside: " + name);
          if (one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0 && getComputedStyle(one).display !== "inline" && getComputedStyle(one).overflowX !== "auto") out.push("cut off: " + name + " " + one.textContent.slice(0, 30));
          // The links reach a finger's height through the free space around them (Council.module.css, .link).
          if (${String(finger)} && !one.matches('[data-testid^="partner-build-"], [data-testid^="partner-show-"]') && one.matches('button:is([data-testid^="partner-"], [data-testid^="trade-"], [data-testid^="request-"])') && (box.height < ${String(FINGER)} - 0.5 || box.width < ${String(FINGER)} - 0.5)) out.push(name + " is " + Math.round(box.width) + "x" + Math.round(box.height));
        }
        return out.join("; ");
      })()`);
      if (bad !== "") fail(`${where}: ${bad}`);
    };
    const atSizes = async (name: string, top: string): Promise<void> => {
      for (const size of SIZES) {
        await page.setViewportSize({ ...size });
        await sleep(900);
        await ask(`document.querySelector('${top}')?.scrollIntoView({ block: "start" })`);
        await sleep(200);
        const where = `${name}-${String(size.width)}x${String(size.height)}`;
        await shoot(where);
        await whole(where, size === PHONE);
      }
      await page.setViewportSize({ ...FULL });
      await sleep(300);
    };
    const game = (language: Language): URL => new URL(`${server.url}?debug=1&sw=0&lang=${language}`);
    const start = async (language: Language): Promise<void> => {
      await page.goto(game(language).href, { waitUntil: "load", timeout: 120_000 });
      await waitFor("window.__game && (window.__game.ready || window.__game.error)", "the town did not open", READY_MS);
      const error = await ask<string | null>("window.__game.error ?? null");
      if (error !== null) throw new Error(`the save did not open: ${error}`);
      if (!(await ask<boolean>("window.__game.continued"))) throw new Error("the save was not loaded");
    };
    // A town of year 2 has had its signs explained; a fresh save has not, and those cards would take the place of these.
    const signs = Object.fromEntries(signKinds.map((kind) => [kind, true]));
    const open = async (name: string, language: Language = "RU"): Promise<void> => {
      await putScene(page, game(language), folder, name, { guidance: { watch: { signs } } });
      await start(language);
    };
    const clock = async (stands: boolean): Promise<void> => {
      if ((await ask<boolean>("window.__game.paused")) !== stands) await page.keyboard.press("Space");
      await waitFor(`window.__game.paused === ${String(stands)}`, "the clock does not obey", 10_000);
    };
    const sheet = async (tab: "trade" | "requests" | "treasury"): Promise<void> => {
      if (!(await ask<boolean>(there(id("council"))))) await page.keyboard.press("KeyG");
      await waitFor(there(id("council")), "the town's sheet did not open", 10_000);
      await click(`council-tab-${tab}`);
      await sleep(300);
    };
    const unfold = async (partner: string): Promise<void> => {
      if (!(await ask<boolean>(there(id(`partner-words-${partner}`))))) await click(`partner-${partner}`);
      await waitFor(there(id(`partner-words-${partner}`)), `the words of ${partner} did not open`, 5_000);
    };
    const message = async (topic: string): Promise<void> => {
      const place = await messageOf(page, topic, 60_000);
      if (place === null) fail(`no message "${topic}"`);
      else console.log(`  ${topic} (${place.includes("card") ? "card" : "journal"}): "${await textOf(place)}"`);
      await closeJournal(page);
    };
    const units = (good: string): string => `Number(document.querySelector('${id(`trade-rule-${good}`)} [data-value="units"]')?.textContent ?? -1)`;

    // The title makes the store of the saves, which `putScene` writes into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 180_000 });
    await waitFor(there(id("title-screen")), "the title did not appear", READY_MS);

    // ---- 1. Nowhere to receive them ----
    await open("val-closed");
    await clock(true);
    await sheet("trade");
    await unfold("karsh_heights");
    if ((await ask<string>(`document.querySelector('${id("partner-hold-karsh_heights")}')?.dataset.hold ?? ""`)) !== "council.trade.hold.none") fail("the page does not say that the caravan rest is missing");
    await atSizes("closed", id("council"));
    await click("partner-build-karsh_heights");
    await sleep(500);
    if (await ask<boolean>(there(id("council")))) fail("the sheet stays over the map when something is to be built");
    await page.mouse.move(700, 380);
    await sleep(500);
    await shoot("build-1280x800");
    if (!(await ask<string>("document.body.innerText")).includes("Караванный привал")) fail("the caravan rest is not in hand");
    await page.keyboard.press("Escape");

    // ---- 2. A route and a rule ----
    await open("val-ready");
    await clock(true);
    await sheet("trade");
    await unfold("karsh_heights");
    await click("partner-open-karsh_heights");
    await waitFor(`${there(`${id("partner-karsh_heights")}[data-route="open"]`)}`, "the route did not open", 15_000);
    if ((await ask<string>(`document.querySelector('${id("council-fault")}')?.dataset.fault ?? ""`)) !== "council.trade.fault.noRules") fail("nobody says that no good has a rule yet");
    await atSizes("opened", id("council"));
    await click("trade-export-barley");
    await waitFor(`${there(`${id("trade-rule-barley")}[data-rule="export"]`)}`, "the rule was not set", 15_000);
    const first = await ask<number>(units("barley"));
    await click("trade-less-barley");
    await waitFor(`${units("barley")} === ${String(first - 20)}`, `one press did not take 20 from ${String(first)}`, 15_000);
    await click("trade-more-barley");
    await waitFor(`${units("barley")} === ${String(first)}`, "a press more did not bring them back", 15_000);
    await click("trade-import-dates");
    await waitFor(`${there(`${id("trade-rule-dates")}[data-rule="import"]`)}`, "the rule to buy was not set", 15_000);
    await atSizes("rules", id("trade-rules"));
    await click("trade-none-barley");
    await waitFor(`${there(`${id("trade-rule-barley")}[data-rule="none"]`)}`, "the rule was not taken back", 15_000);
    await page.keyboard.press("Escape");
    await clock(false);
    await message("route.opened");

    // ---- 3. A caravan in the town ----
    for (const language of ["RU", "EN"] as const) {
      await open("val-here", language);
      await clock(true);
      if (language === "RU") await shoot("caravan-1280x800");
      await sheet("trade");
      await unfold("karsh_heights");
      const [route] = told["val-here"]?.trade.routes ?? [];
      const sum = (rows: readonly { readonly rings: number }[] = []): number => rows.reduce((all, row) => all + row.rings, 0);
      const shown = [numbers(await textOf('[data-fact="trade-sold"]'))[0], numbers(await textOf('[data-fact="trade-bought"]'))[0]];
      if (shown.join() !== [sum(route?.buys), sum(route?.sells)].join()) fail(`the page says ${shown.join()} and the core ${String(sum(route?.buys))},${String(sum(route?.sells))}`);
      if ((await ask<string>(`document.querySelector('${id("partner-karsh_heights")} [data-value="state"]')?.dataset.here ?? ""`)) !== "yes") fail("the page does not say that the caravan is here");
      await atSizes(`here-${language.toLowerCase()}`, id("partners"));
    }
    await open("val-here");
    await clock(true);
    await sheet("treasury");
    const share = await textOf(id("council-share"));
    console.log(`  the share: "${share}"`);
    if (!numbers(share).includes(told["val-here"]?.share?.due ?? -1)) fail("the purse does not name the share the core has reckoned");
    await atSizes("share", id("council"));
    await page.keyboard.press("Escape");
    await click("book-button");
    await waitFor(there(id("ref-book")), "the Almanac did not open", 10_000);
    await page.locator(`${id("book-section")}[data-section="trade"]`).click({ timeout: 10_000 });
    await sleep(500);
    await shoot("book-1280x800");
    for (const entry of ["trade.karsh_heights", "trade.requests", "trade.share"]) console.log(`  ${entry}: "${await textOf(`${id("book-entry")}[data-entry="${entry}"]`)}"`);

    // ---- 4. A neighbour asks ----
    await open("val-asked");
    await clock(false);
    await message("request.asked");
    await clock(true);
    await sheet("requests");
    if (numbers(await textOf('[data-fact="request-units"]'))[0] !== told["val-asked"]?.request?.units) fail("the page does not name the units the core asks for");
    await atSizes("asked", id("council"));
    await click("request-take");
    await waitFor(`${there(`${id("request")}[data-taken="yes"]`)}`, "the word was not taken on", 15_000);
    await atSizes("taken", id("council"));
    const { stored = 0, units: whole100 = 0 } = told["val-asked"]?.request ?? {};
    console.log(`  the button: "${await textOf(id("request-send"))}" with ${String(stored)} in store`);
    await click("request-send");
    if (stored >= whole100) await waitFor(there(id("request-none")), "a request that was sent whole is not over", 15_000);
    await shoot("sent-1280x800");
    if (stored >= whole100 && numbers(await textOf('[data-fact="word-kept"]'))[0] !== 1) fail("the word that was kept is not counted");
    await page.keyboard.press("Escape");
    await clock(false);
    if (stored >= whole100) await message("request.kept");

    // ---- 5. The last days ----
    await open("val-last");
    await clock(false);
    await message("request.last");
    await clock(true);
    await sheet("requests");
    const parts = numbers(await textOf('[data-fact="request-units"]'));
    if (parts[0] !== told["val-last"]?.request?.sent) fail(`the page says ${parts.join()} and the core has sent ${String(told["val-last"]?.request?.sent)}`);
    await atSizes("last", id("council"));
    await open("val-last", "EN");
    await clock(true);
    await sheet("requests");
    await atSizes("last-en", id("council"));
    // ---- 6. The Valley Map (D_valley_map) ----
    /** The seals are large enough for a finger, and no name lies on another town's seal or name. */
    const apart = async (where: string): Promise<void> => {
      const bad = await ask<string>(`(() => {
        const map = document.querySelector('${id("valley-map")}');
        const out = [];
        const towns = [...map.querySelectorAll('li > button[data-kind]')].map((one) => ({ name: one.dataset.testid, boxes: [one.children[0], one.children[1]].map((part) => part.getBoundingClientRect()) }));
        const picture = map.querySelector("ul").parentElement.parentElement.getBoundingClientRect();
        for (const { name, boxes } of towns) {
          if (boxes[0].width < ${String(FINGER)} - 0.5 || boxes[0].height < ${String(FINGER)} - 0.5) out.push(name + " is " + Math.round(boxes[0].width));
          for (const box of boxes) if (box.left < picture.left || box.right > picture.right || box.top < picture.top || box.bottom > picture.bottom) out.push(name + " is cut off by the edge");
          for (const other of towns) if (other.name > name) for (const a of boxes) for (const b of other.boxes) if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(name + " lies on " + other.name);
        }
        for (const part of map.querySelectorAll('${id("map-card")}, ${id("map-card")} *')) if (part.getBoundingClientRect().right > innerWidth + 0.5) out.push("outside: " + (part.dataset.testid ?? part.className));
        return [...new Set(out)].join("; ");
      })()`);
      if (bad !== "") fail(`${where}: ${bad}`);
    };
    for (const language of ["RU", "EN"] as const) {
      await putScene(page, game(language), folder, "val-asked", { guidance: { watch: { signs } } });
      await page.evaluate(`new Promise((done, failed) => {
        const opening = indexedDB.open("rc", 1);
        opening.onerror = () => failed(opening.error);
        opening.onsuccess = () => {
          const change = opening.result.transaction("meta", "readwrite");
          change.objectStore("meta").put({ m01_first_furrow: { year: 4, residents: 410 } }, "user:campaign.towns");
          change.oncomplete = () => { opening.result.close(); done(true); };
          change.onabort = () => failed(change.error);
        };
      })`);
      await start(language);
      await clock(false);
      await page.keyboard.press("KeyM");
      if (!(await waitFor(there(id("valley-map")), "the key does not open the Valley Map", 10_000))) break;
      if (!(await ask<boolean>("window.__game.paused"))) fail("the clock goes on under the Valley Map");
      if ((await ask<string>(`document.querySelector('${id("map-card")}')?.dataset.place ?? ""`)) !== "tehal") fail("the map does not begin at the neighbour who asks");
      if (!(await ask<boolean>(there(`${id("map-cord")} [data-knot="naveth"]`)))) fail("the finished town has no knot on the cord");
      for (const [town, name] of [["naveth", "won"], ["upper_nabet", "river"]] as const) {
        await click(`map-${town}`);
        for (const size of SIZES) {
          await page.setViewportSize({ ...size });
          await sleep(700);
          const where = `map-${name}-${language.toLowerCase()}-${String(size.width)}x${String(size.height)}`;
          await shoot(where);
          await apart(where);
        }
        await page.setViewportSize({ ...FULL });
        await sleep(300);
      }
      await page.keyboard.press("KeyM");
      await waitFor(`!(${there(id("valley-map"))}) && !window.__game.paused`, "the key does not close the map, or the clock does not go on", 10_000);
    }
    await open("val-closed");
    await clock(true);
    await sheet("trade");
    await click("trade-map");
    await waitFor(there(id("valley-map")), "the page does not lead to the map", 10_000);
    await click("map-upper_nabet");
    if (!(await textOf(id("partner-hold-upper_nabet"))).includes("Речная пристань")) fail("the card of a partner by river does not name the dock");
    await click("partner-build-upper_nabet");
    await sleep(500);
    if (await ask<boolean>(there(id("valley-map")))) fail("the map stays over the town when something is to be built");
    if (!(await ask<string>("document.body.innerText")).includes("Речная пристань")) fail("the river dock is not in hand");
    await page.keyboard.press("Escape");
    await open("val-ready");
    await clock(true);
    await page.keyboard.press("KeyM");
    await click("map-karsh_heights");
    await click("partner-open-karsh_heights");
    await waitFor(there('[data-way="karsh_heights"][data-open="yes"]'), "the route did not open from the map", 15_000);
    await sleep(300);
    await shoot("map-opened-1280x800");
    await page.keyboard.press("Escape");
    await waitFor(`!(${there(id("valley-map"))})`, "Escape does not close the map", 5_000);
  } catch (error) {
    // What was found up to here is told as well.
    fail(`the walk stopped: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await server.stop();
  }
  return problems;
}
