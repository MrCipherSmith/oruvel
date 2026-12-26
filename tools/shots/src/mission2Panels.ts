// The interface of a town that pays its own way (mission 2; D_m2_panels), in the game as it is
// built: part of `pnpm shot --mission2`, alone with `--panels`.
//
// The towns are saves of mission 2 that `@rc/settler scenes2` writes: the settler's own towns, played
// by ordinary commands in the real core. Nothing is staged. Each is opened as a returning player
// opens it, and what the walk presses (the tax, an answer to the order, a load sent) is answered
// by the rules.
// (One town has worn, fallen and sick houses set in its save: scenes2.ts, "care".)
//
// In four windows every page of the town's sheet, the panels of the buildings and the empty
// cases are opened with real presses. At each stop: what was opened lies inside the window, no
// text of a control is cut off, and what is pressed with a finger is large enough.
// Pictures go to `shots-out/m2ui-<window>-<stop>.png`.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";
import { openScene } from "./playScenes.js";

interface PanelWindow { readonly name: string; readonly width: number; readonly height: number; readonly touch: boolean; readonly only?: "sheet" }
const WINDOWS: readonly PanelWindow[] = [
  { name: "desktop", width: 1280, height: 800, touch: false },
  { name: "tablet", width: 820, height: 1180, touch: true },
  { name: "upright", width: 402, height: 874, touch: true },
  { name: "sideways", width: 826, height: 378, touch: true },
  // The two smallest: only the pages of the stores and of the overview, and the row of the pages itself.
  { name: "small-upright", width: 360, height: 740, touch: true, only: "sheet" },
  { name: "small-sideways", width: 667, height: 375, touch: true, only: "sheet" },
];

interface Point { readonly x: number; readonly y: number }

/** Heading and zoom step of a view that shows a building: the default heading, near enough to press its ground. */
const NEAR = { zoomStep: 1, heading: 3 };
/** The purse's own numbers, which only the rules may write. */
const FUNDS = "window.__game.funds";

const id = (name: string): string => `[data-testid="${name}"]`;
/** Controls that spend, remove or leave and are pressed with a finger, and those where a wrong press costs nothing (style guide). */
const LARGE = "[data-testid^='tax-step-'],[data-testid^='wages-step-'],[data-testid^='sector-raise-'],[data-testid^='sector-switch-'],[data-testid^='order-'],[data-testid^='council-tab-'],[data-testid^='council-show'],[data-testid='council-close'],[data-testid='council-book'],[data-testid^='good-'],[data-testid^='advice-'],[data-testid^='hold-'],[data-testid^='mood-'],[data-testid^='chain-'],[data-testid^='knot-'],[data-testid^='care-show'],[data-testid^='inspector-limit']";
const SMALL = "[data-testid^='town-'][aria-expanded],[data-testid^='sector-show'],[data-testid^='council-link']";
const LARGE_PX = 43.5;
const SMALL_PX = 33.5;
const OPEN = ["council", "chain-bar", "inspector", "town-strip", "status-note", "herald-log", "mission-letter"].map(id).join(",");

/** What is wrong with what is on the screen now, in words. */
const check = (touch: boolean): string => `(() => {
  const out = [];
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
  const name = (e) => e.getAttribute("data-testid") ?? e.className ?? e.tagName;
  for (const e of document.querySelectorAll(${JSON.stringify(OPEN)})) {
    const r = seen(e);
    if (r && (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)) out.push(name(e) + " leaves the window: " + [r.left, r.top, r.right, r.bottom].map(Math.round).join(" "));
    for (const c of e.querySelectorAll("*")) {
      if (c.closest("svg") || c.closest("[aria-hidden='true']")) continue;
      const style = getComputedStyle(c);
      // A box of one pixel is a name kept for a screen reader beside a sign, not words cut off.
      if (seen(c) && c.scrollWidth > c.clientWidth + 1 && c.clientWidth > 1 && style.display !== "inline" && (style.overflowX !== "visible" || c.tagName === "BUTTON")) out.push("cut off in " + name(e) + ": " + (c.innerText ?? "").slice(0, 60).replace(/\\s+/g, " "));
    }
  }
  // The bar at the top: a long word in it once pushed the whole row past both edges.
  for (const e of document.querySelectorAll("#ui-root section")) {
    const r = seen(e);
    if (r && (r.left < -0.5 || r.right > innerWidth + 0.5)) out.push((e.getAttribute("aria-label") ?? name(e)) + " leaves the window at the side: " + Math.round(r.left) + " to " + Math.round(r.right));
  }
  for (const [which, least] of ${touch ? `[[${JSON.stringify(LARGE)}, ${String(LARGE_PX)}], [${JSON.stringify(SMALL)}, ${String(SMALL_PX)}]]` : "[]"}) for (const e of document.querySelectorAll(which)) {
    const r = e.tagName === "BUTTON" && seen(e);
    if (r && (r.height < least || r.width < least)) out.push(name(e) + " is small for a finger: " + Math.round(r.width) + " x " + Math.round(r.height));
  }
  // Every page of the sheet has its sign in the row, and none lies past its edge at the usual size of the interface.
  const row = document.querySelector('${id("council")} [role="tablist"]');
  if (row && row.scrollWidth > row.clientWidth + 1) out.push("the pages of the sheet do not fit their row: " + row.scrollWidth + " in " + row.clientWidth);
  const keys = document.getElementById("ui-root").innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g);
  if (keys) out.push("text keys: " + [...new Set(keys)].join(" "));
  const strip = document.querySelector('${id("town-strip")}');
  const over = strip && seen(strip);
  if (over) for (const other of ["council", "chain-bar", "inspector", "status-note", "build-dock", "bell", "menu-button"]) {
    const e = document.querySelector('[data-testid="' + other + '"]');
    const r = e && seen(e);
    if (r && r.left < over.right - 1 && over.left < r.right - 1 && r.top < over.bottom - 1 && over.top < r.bottom - 1) out.push(other + " and the strip overlap");
  }
  return out;
})()`;

export async function runMission2Panels(args: ReadonlyMap<string, string>): Promise<string[]> {
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/settler", "scenes2", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
  const names = (args.get("window") ?? "").split(",").filter((name) => name !== "");
  const problems: string[] = [];
  let rebuild = !args.has("no-build");
  for (const window of WINDOWS) {
    if (names.length > 0 && !names.includes(window.name)) continue;
    problems.push(...(await walk(args, folder, window, rebuild)).map((problem) => `${window.name}: ${problem}`));
    rebuild = false;
  }
  return problems;
}

async function walk(args: ReadonlyMap<string, string>, folder: string, window: PanelWindow, rebuild: boolean): Promise<string[]> {
  const problems: string[] = [];
  const session = await openPage(
    {
      // A new town of mission 2 first: its page makes the store of the saves, which the scenes are written into.
      url: null, rebuild, width: window.width, height: window.height, touch: window.touch, query: `debug=1&new=1&mission=m02_clay_and_reed&sw=0${args.has("en") ? "&lang=en" : ""}`,
      gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 300_000,
    },
    "__game", "The game",
  );
  const { page } = session;
  const game = new URL((await page.evaluate("window.location.href")) as string);
  game.searchParams.delete("new");
  game.searchParams.delete("mission");
  const texts = JSON.parse(readFileSync(resolve(REPO_ROOT, `packages/content/text/${args.has("en") ? "en" : "ru"}.json`), "utf8")) as Readonly<Record<string, string>>;
  const call = async <T>(code: string): Promise<T> => (await page.evaluate(`JSON.parse(JSON.stringify((${code}) ?? null))`)) as T;
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const press = async (selector: string): Promise<void> => {
    const at = page.locator(selector);
    await (window.touch ? at.tap({ timeout: 60_000 }) : at.click({ timeout: 60_000 }));
  };
  /** The interface is told of the town five times a second. */
  const settle = async (): Promise<void> => {
    await page.evaluate("new Promise((done) => setTimeout(done, 700))");
  };
  const expected = (what: string, holds: boolean): void => {
    if (!holds) problems.push(what);
  };
  const stop = async (name: string): Promise<void> => {
    await settle();
    for (const problem of await call<string[]>(check(window.touch))) if (!problems.some((known) => known.endsWith(`: ${problem}`))) problems.push(`${name}: ${problem}`);
    const path = resolve(SHOTS_OUT_DIR, `m2ui-${window.name}-${name}.png`);
    writeFileSync(path, await page.screenshot({ timeout: 180_000 }));
    console.log(path);
  };
  const scroll = (selector: string, top: number): Promise<unknown> => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollTop = ${String(top)}`);
  /** Opens a town and stops its clock, so that the walk reads the town the settler left. */
  const town = async (name: string, at?: Point): Promise<Readonly<Record<string, Point>>> => {
    const { tiles } = await openScene(page, game, folder, name, at === undefined ? undefined : { centreX: at.x + 1, centreY: at.y + 1, ...NEAR });
    const error = await call<string | null>("window.__game.error");
    if (error !== null) throw new Error(`the town "${name}" did not open: ${error}`);
    if (!(await call<boolean>("window.__game.continued"))) throw new Error(`the town "${name}" was not loaded`);
    if (!(await call<boolean>("window.__game.paused"))) await page.keyboard.press("Space");
    if ((await count(id("guide-dismiss"))) > 0) await press(id("guide-dismiss"));
    await settle();
    return tiles;
  };
  /** Opens a town at a building of a kind and selects it by a press on it. */
  const open = async (name: string, kind: string, tiles: Readonly<Record<string, Point>>): Promise<boolean> => {
    const place = tiles[kind];
    if (place === undefined) {
      problems.push(`${kind}: the town "${name}" has none`);
      return false;
    }
    await town(name, place);
    await page.evaluate("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
    // Its own ground: the tile of its corner nearest to the viewer, or any other of it that nothing hides.
    for (const [dx, dy, up] of [[0.5, 0.5, 0], [0, 0, 30], [0, 0, 45], [0, 0, 15], [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] as const) {
      const at = await call<Point>(`window.__game.tileToClient(${String(place.x + dx)}, ${String(place.y + dy)})`);
      if (!(await call<boolean>(`document.elementFromPoint(${String(at.x)}, ${String(at.y - up)})?.tagName === "CANVAS"`))) continue;
      if (window.touch) await page.touchscreen.tap(at.x, at.y - up);
      else await page.mouse.move(at.x, at.y - up).then(() => page.mouse.down()).then(() => page.mouse.up());
      // A press is answered by the picture that is drawn next; on a busy machine that takes a while.
      let told = "";
      for (let tries = 0; tries < 12 && told === ""; tries += 1) {
        await settle();
        told = await call<string>(`document.querySelector('${id("inspector")}')?.innerText ?? ""`);
      }
      // A lived-in house bears the name of its tier.
      if (kind === "house" ? (await count(`${id("inspector")}[data-slot="house"]`)) > 0 : told.includes(texts[`building.${kind}.name`] ?? "?")) return true;
      console.log(`${kind}: a press at ${String(Math.round(at.x))},${String(Math.round(at.y - up))} opened "${told.split("\n")[0] ?? ""}"`);
      if ((await count(id("inspector-close"))) > 0) await press(id("inspector-close"));
    }
    writeFileSync(resolve(SHOTS_OUT_DIR, `m2ui-${window.name}-${kind}-missed.png`), await page.screenshot({ timeout: 180_000 }));
    problems.push(`${kind}: its panel did not open`);
    return false;
  };

  /** The overview of the town, the stores and the way of a good (D_stores_and_overview), in towns that are calm, new, and in need. */
  const sheet = async (): Promise<void> => {
    const pageOf = (): Promise<string | null> => call<string | null>(`document.querySelector('${id("council")}')?.dataset.page`);
    const chainOf = (): Promise<Readonly<Record<string, number>> | null> => call(`window.__game.overview.chain?.parts`);
    await town("town");
    await press(id("town-treasury"));
    await press(id("council-tab-overview"));
    await stop("overview");
    await scroll(`${id("council")} [data-scrolls]`, 2000);
    await stop("overview-end");
    await press(id("council-tab-stores"));
    await stop("stores");
    await scroll(`${id("council")} [data-scrolls]`, 2000);
    await stop("stores-end");
    for (const good of ["baskets", "barley"]) {
      await press(id(`good-${good}`));
      await stop(`chain-${good}`);
      expected(`the way of ${good} has no maker or no store on the map`, ((await chainOf())?.["makes"] ?? 0) > 0 && ((await chainOf())?.["stores"] ?? 0) > 0);
      expected("the sheet still lies over the map that shows the way of a good", (await pageOf()) === null);
      await press(id("chain-makes"));
      await settle();
      await press(id("chain-back"));
      await settle();
      expected("the way back from the map does not lead to the stores", (await pageOf()) === "stores" && (await chainOf()) === null);
    }
    await press(id("good-pottery"));
    await settle();
    await press(id("chain-close"));
    await settle();
    expected("the cross leaves the way of a good on the map", (await chainOf()) === null && (await pageOf()) === null);
    // The key of the sheet: the page of what may not wait, here an order that waits for its answer or worse.
    await town("order");
    await page.keyboard.press("KeyG");
    await stop("urgent");
    const first = await pageOf();
    expected("the sheet opens at the overview while Naveth waits for an answer", first !== null && first !== "overview");
    await town("letter");
    if ((await count(id("letter-begin"))) > 0) await press(id("letter-begin"));
    await press(id("town-treasury"));
    await press(id("council-tab-overview"));
    await stop("overview-new");
    await press(id("council-tab-stores"));
    await stop("stores-new");
  };

  try {
    if (window.only === "sheet") {
      await sheet();
      if (session.consoleErrors.length > 0) problems.push(`page errors: ${[...new Set(session.consoleErrors)].slice(0, 5).join(" | ")}`);
      return problems;
    }
    // A new town: the letter, and pages with nothing on them yet.
    if ((await count(id("letter-begin"))) > 0) {
      await stop("letter");
      await press(id("letter-begin"));
    } else problems.push("a new town of mission 2 opens without its letter");
    await stop("begin");
    if ((await count(id("guide-dismiss"))) > 0) await press(id("guide-dismiss"));
    await press(id("town-treasury"));
    await stop("empty-purse");
    await press(id("council-tab-hands"));
    await stop("empty-hands");
    await press(id("council-book"));
    await stop("book");

    // A town with every kind of building. The purse: as it stands, the lists under it, a higher tax.
    const tiles = await town("town");
    await stop("town");
    await press(id("town-treasury"));
    await stop("purse");
    await scroll(`${id("council")} [data-scrolls]`, 2000);
    await stop("purse-lists");
    await scroll(`${id("council")} [data-scrolls]`, 0);
    await press(id("tax-step-3"));
    await stop("purse-higher-tax");
    expected("the higher tax is not the one in force after a press on it", (await call<string | null>(`document.querySelector('${id("tax-step-3")}').getAttribute("aria-checked")`)) === "true");
    await press(id("tax-step-2"));

    // The hands: the order, one raised, one switched off.
    await press(id("council-tab-hands"));
    await stop("hands");
    await press(id("sector-raise-workshops"));
    await press(id("sector-switch-raw_materials"));
    await stop("hands-changed");
    await press(id("council-tab-crown"));
    await stop("crown");
    await press(id("knot-tended"));
    await stop("crown-tended");

    // The overview and the stores.
    await sheet();

    // The panels of buildings.
    for (const kind of ["basket_weaver", "kiln", "goods_yard", "steward_hall", "carrier_station", "trading_court", "reckoner_office"]) if (await open("town", kind, tiles)) await stop(kind.replace("_", "-"));
    if (await open("town", "goods_yard", tiles)) {
      // A limit for a good: chosen in the list, answered by the core, and taken back.
      const choice = page.locator(id("inspector-limit-clay"));
      await choice.scrollIntoViewIfNeeded();
      await choice.selectOption("20");
      await settle();
      expected("the yard's limit for clay is not the one chosen", (await choice.inputValue()) === "20");
      await stop("goods-yard-limit");
      await choice.selectOption("none");
      await settle();
      expected("the yard's limit for clay was not taken back", (await choice.inputValue()) === "none");
    }
    if (await open("town", "healer_hut", tiles)) {
      if ((await count(id("inspector-action-switchOff"))) > 0) await press(id("inspector-action-switchOff"));
      await stop("healer-off");
    }

    // Health and safety: the page of a town with troubles, and what is worn, fallen in and ill.
    const troubled = await town("care");
    await stop("care-town");
    await press(id("town-hands"));
    await press(id("council-tab-care"));
    await stop("care");
    await scroll(`${id("council")} [data-scrolls]`, 2000);
    await stop("care-years");
    expected("the page of care counts no sick house", (await call<string>(`document.querySelector('[data-fact="sick"]')?.innerText ?? ""`)).includes("2"));
    for (const [kind, name] of [["worn", "house"], ["sick", "house"], ["fallen", "house_lot"]] as const) {
      const spot = troubled[kind];
      if (spot === undefined) problems.push(`the town of care has no ${kind} house`);
      else if (await open("care", name, { [name]: spot })) await stop(`care-${kind}`);
    }

    // A purse that could not pay.
    await town("debt");
    await press(id("town-treasury"));
    await stop("purse-trouble");

    // The order: asked for and taken on by half; then one with wares in the yard, sent.
    await town("order");
    await press(id("town-order"));
    await stop("order-asked");
    // To refuse is asked about first, over the sheet; the way back leaves the order as it was.
    await press(id("order-none"));
    await stop("order-refuse");
    for (const answer of ["confirm-decline", "confirm-accept"]) {
      const free = await call<boolean>(`(() => { const e = document.querySelector('${id(answer)}'); if (!e) return false; const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`);
      if (!free) throw new Error(`the question before the refusal of the order: "${answer}" cannot be pressed`);
    }
    await press(id("confirm-decline"));
    await settle();
    expected("thinking again about the refusal has answered the order", (await count(id("order-none"))) === 1);
    await press(id("order-half"));
    await stop("order-taken");
    expected("there is something to send before the first basket", (await count(id("order-send"))) + (await count(id("order-send-all"))) === 0);
    await town("sending");
    await press(id("town-order"));
    await stop("order-ready");
    const before = await call<number>(FUNDS);
    // Twelve baskets, and the Council still pays for twenty in store: none is spare, and all can go by the quieter button.
    expected("the baskets the Council pays for are offered as spare", (await count(id("order-send"))) === 0 && (await count(id("order-kept"))) === 1);
    await press(id("order-send-all"));
    await stop("order-sent");
    expected("sending wares brought no rings", (await call<number>(FUNDS)) > before);

    // The ten families, and a knot that comes loose.
    await town("families");
    await stop("families");
    await press(id("town-hands"));
    await stop("families-hands");
    await town("knots");
    await press(id("town-crown"));
    await stop("knot-slipping");
    if (session.consoleErrors.length > 0) problems.push(`page errors: ${[...new Set(session.consoleErrors)].slice(0, 5).join(" | ")}`);
  } catch (error) {
    writeFileSync(resolve(SHOTS_OUT_DIR, `m2ui-${window.name}-stopped.png`), await page.screenshot({ timeout: 180_000 }));
    problems.push(`stopped: ${error instanceof Error ? error.message : String(error)} ${session.consoleErrors.slice(0, 3).join(" | ")}`);
  } finally {
    await session.close();
  }
  return problems;
}
