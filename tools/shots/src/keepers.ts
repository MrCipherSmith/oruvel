// `pnpm shot --keepers`: the Keepers in the browser, with real clicks (decision D_keepers_page). No mission of the game has them
// yet, so the game is served by its development server with the trial of tools/drafts in the place of mission 2, and the towns are the
// settler's (`keepers-scenes`):
//
//   1. the page with two Keepers, beside the core's own numbers; the offering switched off and on; the shrine's panel; a reload
//   2. the notice of a day that would loosen a cord; the day itself, with a cord tied, a cord loosened, and the last one gone
//   3. the fields that will take the hands of the shrines, and the way to the order of work
//   4. a feast: its order from the page, the procession that sets out and arrives, and what it leaves on the page and in the overview
//   5. a town without a shrine: the guide's step, and what the tray says before one is built; the Almanac
//
// In a full window, an upright phone and a low one, the page in both languages. Pictures in `shots-out/`: keepers-*.png.
// It returns the list of problems.

import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser } from "./browser.js";
import { closeJournal, messageOf, openJournal } from "./heraldWords.js";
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
/** What the scenes' writer keeps of the core's answer. */
interface Told { readonly id: string; readonly bond: number; readonly now: { readonly served: number; readonly all: number }; readonly offering: { readonly held: number; readonly amount: number }; readonly next: { readonly daysLeft: number } | null }

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** The development server of tools/drafts, as a process of its own; `stop` ends it. */
async function serveTrial(): Promise<{ readonly url: string; stop(): Promise<void> }> {
  const child = spawn(process.execPath, ["--import", "tsx", "src/cli/open.ts", "--mission", "m90_keepers"], { cwd: resolve(REPO_ROOT, "tools/drafts"), stdio: ["ignore", "pipe", 2] });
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

export async function runKeepersWalk(): Promise<string[]> {
  const problems: string[] = [];
  const fail = (what: string): void => void problems.push(`keepers: ${what}`);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/drafts", "keepers-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
  const { towns: told, signs: signKinds } = JSON.parse(readFileSync(resolve(folder, "keep-facts.json"), "utf8")) as { readonly towns: Readonly<Record<string, readonly Told[]>>; readonly signs: readonly string[] };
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
      const file = resolve(SHOTS_OUT_DIR, `keepers-${name}.png`);
      writeFileSync(file, png);
      console.log(file);
      if (lumaVariance(decodePng(png)) < MIN_LUMA_VARIANCE) fail(`${name} is blank`);
      const odd = await ask<string>("(document.body.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]|\\{[A-Za-z0-9]+\\}/g) ?? []).join(' ')");
      if (odd !== "") fail(`${name} shows text keys or unfilled places: ${odd}`);
    };
    /** Nothing of the part is cut off or outside (words for a screen reader alone, clipped to nothing, are neither), and on a phone every button in it is large enough for a finger. */
    const whole = async (where: string, part: string, finger: boolean): Promise<void> => {
      const bad = await ask<string>(`(() => {
        const out = [];
        for (const one of document.querySelectorAll('${part}, ${part} *')) {
          const box = one.getBoundingClientRect();
          if (box.width === 0 || one.tagName === "H2" || one.closest("svg") !== null || getComputedStyle(one).clipPath === "inset(50%)") continue;
          const name = one.dataset.testid ?? one.className;
          if (box.left < -0.5 || box.right > innerWidth + 0.5) out.push("outside: " + name);
          if (one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0 && getComputedStyle(one).display !== "inline" && getComputedStyle(one).overflowX !== "auto") out.push("cut off: " + name + " " + one.textContent.slice(0, 30));
          // The links reach a finger's height through the free space around them (Council.module.css, .link).
          if (${String(finger)} && one.matches('[data-testid^="keeper-"]:not([data-testid*="-show-"])') && one.tagName === "BUTTON" && (box.height < ${String(FINGER)} - 0.5 || box.width < ${String(FINGER)} - 0.5)) out.push(name + " is " + Math.round(box.width) + "x" + Math.round(box.height));
        }
        return out.join("; ");
      })()`);
      if (bad !== "") fail(`${where}: ${bad}`);
    };
    const atSizes = async (name: string, part: string, top = part): Promise<void> => {
      for (const size of SIZES) {
        await page.setViewportSize({ ...size });
        await sleep(900);
        await ask(`document.querySelector('${top}')?.scrollIntoView({ block: "start" })`);
        await sleep(200);
        const where = `${name}-${String(size.width)}x${String(size.height)}`;
        await shoot(where);
        await whole(where, part, size === PHONE);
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
    // A town of year 6 has had its signs explained long ago. A fresh save has not, and that card would take the place of the Keepers'.
    const signs = Object.fromEntries(signKinds.map((kind) => [kind, true]));
    const open = async (name: string, language: Language = "RU"): Promise<void> => {
      await putScene(page, game(language), folder, name, { guidance: { watch: { signs } } });
      await start(language);
    };
    const clock = async (stands: boolean): Promise<void> => {
      if ((await ask<boolean>("window.__game.paused")) !== stands) await page.keyboard.press("Space");
      await waitFor(`window.__game.paused === ${String(stands)}`, "the clock does not obey", 10_000);
    };
    const sheet = async (): Promise<void> => {
      if (!(await ask<boolean>(there(id("council"))))) await page.keyboard.press("KeyG");
      await waitFor(there(id("council")), "the town's sheet did not open", 10_000);
      await click("council-tab-keepers");
      await waitFor(there(id("keepers")), "the Keepers have no page", 10_000);
    };
    const unfold = async (keeper: string): Promise<void> => {
      if (!(await ask<boolean>(there(id(`keeper-words-${keeper}`))))) await click(`keeper-${keeper}`);
      await waitFor(there(id(`keeper-words-${keeper}`)), `the words of ${keeper} did not open`, 5_000);
    };
    /** The card itself, before it goes into the bell. */
    const card = async (topic: string, picture: string): Promise<void> => {
      const one = `:is(${id("herald-card")}, ${id("news-line")})[data-topic="${topic}"]`;
      if (await waitFor(there(one), `"${topic}" was no card`, 60_000)) await shoot(picture);
    };
    /** The message, where it stands: its card or its line in the journal. */
    const message = async (topic: string, wait = 60_000): Promise<string | null> => {
      const place = await messageOf(page, topic, wait);
      if (place === null) fail(`no message "${topic}"`);
      else console.log(`  ${topic} (${place.includes("card") ? "card" : "journal"}): "${await textOf(place)}"`);
      return place;
    };

    // The title makes the store of the saves, which `putScene` writes into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 180_000 });
    await waitFor(there(id("title-screen")), "the title did not appear", READY_MS);

    // ---- 1. The page ----
    await open("keep-page");
    await clock(true);
    await sheet();
    for (const { id: keeper, bond, now, offering, next } of told["keep-page"] ?? []) {
      const row = await textOf(id(`keeper-${keeper}`));
      console.log(`  ${keeper}: "${row}"`);
      const shownBond = await ask<string>(`document.querySelector('${id(`keeper-${keeper}`)} [data-bond]')?.dataset.bond ?? ""`);
      const percent = Number(/(\d+)\s*%/.exec(row)?.[1] ?? -1);
      // The clock goes on for a moment between the save and the pause: visits may have moved by a house or two.
      if (Number(shownBond) !== bond || /(\d+) (?:из|of) (\d+)/.exec(row)?.slice(1).join("/") !== `${String(offering.held)}/${String(offering.amount)}` || Math.abs(percent - Math.floor((now.served * 100) / now.all)) > 6) fail(`the row of ${keeper} is not what the core says: ${JSON.stringify({ bond, now, offering })}`);
      if (next !== null && !row.includes(String(next.daysLeft)) && !row.includes(String(next.daysLeft - 1))) fail(`the days of ${keeper} are not the core's ${String(next.daysLeft)}`);
    }
    await unfold("kesti");
    await atSizes("page-ru", id("council"), id("keeper-kesti"));
    await unfold("ummelu");
    await atSizes("page-ummelu-ru", id("council"), id("keeper-ummelu"));
    // The offering, off and on again.
    await page.setViewportSize({ ...PHONE });
    for (const on of [false, true]) {
      await page.locator(id("keeper-gather-ummelu")).click({ timeout: 10_000 });
      await waitFor(`document.querySelector('${id("keeper-gather-ummelu")}')?.dataset.on === "${String(on)}"`, `the offering was not switched ${on ? "on" : "off"}`, 15_000);
      console.log(`  gathering ${on ? "on" : "off"}: "${await textOf(id("keeper-offering-state-ummelu"))}"`);
      await sleep(300);
      await shoot(`offering-${on ? "on" : "off"}-402x874`);
    }
    await page.setViewportSize({ ...FULL });
    // By keyboard: a row answers to Enter.
    await page.locator(id("keeper-kesti")).focus();
    await page.keyboard.press("Enter");
    await waitFor(there(id("keeper-words-kesti")), "a row does not answer to the keyboard", 5_000);
    await page.keyboard.press("Escape");
    await sleep(500);
    // The shrine stands in the middle of the view, and a taller neighbour may reach over its edge: the first press that finds it counts.
    const { x, y } = await ask<{ x: number; y: number }>("({ x: innerWidth / 2, y: innerHeight / 2 })");
    for (const [dx, dy] of [[0, 0], [-20, 30], [20, 30], [-30, 55], [30, 55]] as const) {
      await page.mouse.move(x + dx, y + dy);
      await page.mouse.down();
      await page.mouse.up();
      await sleep(800);
      if (await ask<boolean>(there(id("inspector-shrine")))) break;
    }
    await shoot("shrine-pressed-1280x800");
    if (await waitFor(there(id("inspector-shrine")), "the shrine's panel did not open", 10_000)) {
      console.log(`  the shrine: "${await textOf(id("inspector"))}"`);
      await atSizes("shrine", id("inspector"));
      await click("council-link-keepers");
      await waitFor(there(id("keeper-words-ummelu")), "the shrine's panel does not lead to its Keeper", 10_000);
    }
    await open("keep-page", "EN");
    await clock(true);
    await sheet();
    await unfold("kesti");
    await atSizes("page-en", id("council"), id("keeper-kesti"));

    // ---- 2. The notice and the day ----
    await open("keep-notice");
    await clock(false);
    await card("keeper.loose.ummelu", "notice-1280x800");
    await message("keeper.loose.ummelu");
    await openJournal(page);
    if ((await page.locator(`${id("herald-now")} [data-topic="keeper.loose.ummelu"]`).count()) !== 1) fail("the journal does not hold the loose cord under what is open");
    await atSizes("journal", id("herald-log"));
    await closeJournal(page);
    await clock(true);
    await sheet();
    await unfold("ummelu");
    await atSizes("loosens", id("council"), id("keeper-ummelu"));
    for (const [scene, keeper] of [["keep-tied", "ummelu"], ["keep-loosened", "ummelu"], ["keep-silenced", "ummelu"]] as const) {
      await open(scene);
      const before = told[scene]?.find((one) => one.id === keeper)?.bond ?? -1;
      await clock(false);
      await card(`keeper.day.${keeper}`, `${scene.slice(5)}-card-1280x800`);
      await message(`keeper.day.${keeper}`);
      await closeJournal(page);
      await clock(true);
      await sheet();
      await unfold(keeper);
      const after = Number(await ask<string>(`document.querySelector('${id(`keeper-${keeper}`)} [data-bond]')?.dataset.bond ?? "-1"`));
      if (after !== (scene === "keep-tied" ? before + 1 : before - 1)) fail(`${scene}: the cords went from ${String(before)} to ${String(after)}`);
      if ((await ask<boolean>(there(id(`keeper-silent-${keeper}`)))) !== (after === 0)) fail(`${scene}: the page and the silence do not agree`);
      await atSizes(scene.slice(5), id("council"), id(`keeper-${keeper}`));
      if (scene !== "keep-silenced") continue;
      await click("council-tab-overview");
      await sleep(300);
      console.log(`  the overview: "${(await textOf(id("council"))).slice(0, 600)}"`);
      await shoot("silenced-overview-1280x800");
    }
    // The same day on an upright phone: news that is no warning takes no place on the map there (D_upright_one_line), the bell has it.
    await page.setViewportSize({ ...PHONE });
    await open("keep-tied");
    await clock(false);
    if ((await message("keeper.day.ummelu"))?.includes("herald-line") !== true) fail("an upright phone does not have the day in its journal");
    await shoot("tied-journal-402x874");
    await closeJournal(page);
    await page.setViewportSize({ ...FULL });

    // ---- 3. The hands ----
    await open("keep-hands");
    await clock(false);
    await message("keeper.hands.kesti");
    await closeJournal(page);
    await clock(true);
    await sheet();
    await unfold("kesti");
    await atSizes("hands", id("council"), id("keeper-kesti"));
    await click("keeper-hands-show-kesti");
    await waitFor(`${there(id("council"))} && ${there('[data-testid^="sector-"], [data-sector]')}`, "the warning does not lead to the order of work", 10_000);
    await shoot("hands-order-1280x800");

    // ---- 4. A feast ----
    await open("keep-purse");
    await clock(true);
    await sheet();
    await unfold("ummelu");
    const feastSays = (): Promise<string> => textOf(id("keeper-feast-state-ummelu"));
    const feastState = (tail: string): string => `document.querySelector('${id("keeper-feast-state-ummelu")}')?.dataset.state === "council.keepers.feast.${tail}"`;
    console.log(`  a feast: "${await textOf('[data-question="feasted"]')}"`);
    const purse = await ask<number>("window.__game.funds");
    await page.locator(id("keeper-feast-ummelu")).click({ timeout: 10_000 });
    await waitFor(feastState("preparing"), "the feast was not ordered", 15_000);
    if ((await ask<boolean>(there(id("keeper-feast-ummelu"))))) fail("a second feast can be ordered while one is prepared");
    if ((await ask<number>("window.__game.funds")) >= purse) fail("the feast was not paid");
    console.log(`  ordered: "${await feastSays()}"`);
    await atSizes("feast-ordered", id("council"), id("keeper-ummelu"));
    await open("keep-feast");
    await clock(false);
    await card("keeper.feast.ummelu", "feast-card-1280x800");
    await page.locator(`:is(${id("herald-card")}, ${id("news-line")})[data-topic="keeper.feast.ummelu"] ${id("herald-show")}`).click({ timeout: 10_000 }).catch(() => fail("the card of the procession leads nowhere"));
    await sleep(1_500);
    await shoot("feast-out-1280x800");
    await sheet();
    await unfold("ummelu");
    // "Show me" goes along with the procession.
    await page.locator(id("keeper-feast-show-ummelu")).click({ timeout: 10_000 }).catch(() => fail("the page does not lead to the procession"));
    await sleep(1_000);
    if ((await ask<string>(`document.querySelector('${id("inspector-action-follow")}')?.getAttribute("aria-pressed") ?? ""`)) !== "true") fail("the view does not go with the procession");
    await shoot("feast-way-1280x800");
    // Told by its panel, which is open already: the feast lasts twelve seconds.
    await waitFor(`document.querySelector('${id("inspector")}')?.textContent?.includes("праздник идёт") === true`, "the procession did not arrive", 240_000);
    await clock(true);
    console.log(`  its panel: "${await textOf(id("inspector"))}"`);
    await shoot("feast-place-1280x800");
    await sheet();
    await unfold("ummelu");
    await waitFor(feastState("standing"), "the page does not say that the feast is on", 10_000);
    console.log(`  the feast: "${await feastSays()}"`);
    await shoot("feast-held-1280x800");
    await sheet();
    await click("council-tab-overview");
    await sleep(300);
    if (!(await textOf(id("council"))).includes("праздник")) console.log("  the overview names stronger parts of the mood than the feast");
    await shoot("feast-overview-1280x800");

    // ---- 5. Before there is a shrine ----
    await open("keep-first");
    await sleep(1500);
    await shoot("first-1280x800");
    await clock(true);
    await sheet();
    await atSizes("first-page", id("council"));
    await page.keyboard.press("Escape");
    await click("dock-category-worship");
    await waitFor(there(id("build-card-shrine_ummelu")), "the tray has no shrine", 10_000);
    console.log(`  the tray: "${await textOf(id("build-tray"))}"`);
    await shoot("tray-1280x800");
    await click("build-card-shrine_ummelu");
    await page.mouse.move(700, 380);
    await sleep(600);
    await shoot("preview-1280x800");
    await page.mouse.move(860, 560);
    await sleep(300);
    await shoot("preview-place-1280x800");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.setViewportSize({ ...PHONE });
    await sleep(900);
    await shoot("first-402x874");
    await page.setViewportSize({ ...FULL });
    await click("book-button");
    await waitFor(there(id("ref-book")), "the Almanac did not open", 10_000);
    await page.locator(`${id("book-section")}[data-section="keepers"]`).click({ timeout: 10_000 });
    await sleep(500);
    await shoot("book-1280x800");
    console.log(`  the Almanac: "${await textOf(`${id("book-entry")}[data-entry="keepers.ummelu"]`)}"`);
    console.log(`  the Almanac: "${await textOf(`${id("book-entry")}[data-entry="keepers.feasts"]`)}"`);
    await page.setViewportSize({ ...PHONE });
    await sleep(700);
    await shoot("book-402x874");
  } catch (error) {
    // What was found up to here is told as well.
    fail(`the walk stopped: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await server.stop();
  }
  return problems;
}
