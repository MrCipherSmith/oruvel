// The interface of a town that pays its own way (mission 2; D_m2_panels), on the game's own
// page, before mission 2 can be started: part of `pnpm shot --mission2`, alone with `--panels`.
//
// The served page opens mission 2 on its own map and lives through the settler's three years
// there (tools/settler, `town2-scene`: ordinary commands in the real core). Purse, hands, tax and
// wages are the rules' own. What the rules do not say yet is staged over a read-only view of
// the town (apps/game/src/stagedTown.ts): workshops, knots, Naveth's order, announced families.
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
import { replaced, serveStaged, type StandIns } from "./stagedServer.js";

interface PanelWindow { readonly name: string; readonly width: number; readonly height: number; readonly touch: boolean }
const WINDOWS: readonly PanelWindow[] = [
  { name: "desktop", width: 1280, height: 800, touch: false },
  { name: "tablet", width: 820, height: 1180, touch: true },
  { name: "upright", width: 402, height: 874, touch: true },
  { name: "sideways", width: 826, height: 378, touch: true },
];

interface TownFile { readonly seed: number; readonly funds: number; readonly middle: Point; readonly placed: Readonly<Record<string, Point>>; readonly journal: unknown }
interface Point { readonly x: number; readonly y: number }

const YEARS = 3;

function standIns(town: TownFile): StandIns {
  return {
    "apps/game/src/mission.ts": (source) => replaced(source, [
      ['import layersUrl from "../../../packages/content/data/missions/m01_first_furrow/layers.bin?url";', 'import layersUrl from "../../../packages/content/data/missions/m02_clay_and_reed/layers.bin?url";'],
      ['import mapText from "../../../packages/content/data/missions/m01_first_furrow/map.json?raw";', 'import mapText from "../../../packages/content/data/missions/m02_clay_and_reed/map.json?raw";'],
      ['FIRST_MISSION = "m01_first_furrow"', 'FIRST_MISSION = "m02_clay_and_reed"'],
      // The core refuses a goal about the crown until line 3 of the build plan is done; the interface is given the whole mission.
      ["joinMapForSim(base, decoded.value, mission)", 'joinMapForSim(base, decoded.value, { ...mission, goals: mission.goals.filter((goal) => goal.kind !== "strand") })'],
      ["found: (seed) => createSim(start.content, start.map, start.mission, seed)", `found: () => {
        const sim = createSim(start.content, start.map, { ...start.mission, startFunds: ${String(town.funds)} }, ${String(town.seed)});
        for (const [tick, command] of ${JSON.stringify(town.journal)}) {
          while (sim.view.tick < tick) sim.step();
          sim.enqueue(command);
          sim.applyCommands();
        }
        const end = ${String(YEARS)} * start.content.calendar.months.length * start.content.calendar.daysPerMonth * start.content.calendar.ticksPerDay - 5 * start.content.calendar.ticksPerDay;
        while (sim.view.tick < end) sim.step();
        return sim;
      }`],
    ]),
    "apps/game/src/game.ts": (source) => replaced(source, [
      ["const cityView = city.view;", "const stagedTown = createStagedTown(city.view, content, mission);\n  const cityView = stagedTown.view;"],
      ["createSimBridge({ sim: city,", "createSimBridge({ sim: Object.create(city, { view: { value: cityView } }),"],
      ["mountUi(root, bridge,", "mountUi(root, Object.assign(bridge, stagedTown.answers),"],
      ["  await view.ready;", "  window.__town = { scene: stagedTown.scene, look: (x, y, zoomStep) => viewPort.setCamera({ centreX: x, centreY: y, zoomStep, heading: 3 }) };\n  await view.ready;"],
      ['import { ZOOM_STEPS_PIXELS_PER_UNIT,', 'import { createStagedTown } from "./stagedTown";\nimport { ZOOM_STEPS_PIXELS_PER_UNIT,'],
    ]),
  };
}

// ---- What is staged

const KNOTS = {
  clean_cups: { tied: true, holds: false, months: 1 }, full_larders: { tied: false, holds: true, months: 1, held: 4 }, tended: { tied: false, holds: false },
  year_in_store: { tied: true, holds: true }, busy_hands: { tied: false, holds: false }, black_ink: { tied: false, holds: false },
};
const BASE = { knots: KNOTS, stored: { baskets: 14, pottery: 9, clay: 6, reeds: 11 } };
const ASKED = { ...BASE, order: { asked: 60, taken: null, sent: 0, days: 88 } };

const id = (name: string): string => `[data-testid="${name}"]`;
/** Controls that spend, remove or leave and are pressed with a finger, and those where a wrong press costs nothing (style guide). */
const LARGE = "[data-testid^='tax-step-'],[data-testid^='wages-step-'],[data-testid^='sector-raise-'],[data-testid^='sector-switch-'],[data-testid^='order-']";
const SMALL = "[data-testid^='council-tab-'],[data-testid^='town-'][aria-expanded],[data-testid^='knot-'],[data-testid^='council-show'],[data-testid^='sector-show'],[data-testid='council-close'],[data-testid='council-book']";
const LARGE_PX = 43.5;
const SMALL_PX = 33.5;
const OPEN = ["council", "inspector", "town-strip", "status-note", "herald-log", "mission-letter"].map(id).join(",");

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
      if (seen(c) && c.scrollWidth > c.clientWidth + 1 && c.clientWidth > 0 && style.display !== "inline" && (style.overflowX !== "visible" || c.tagName === "BUTTON")) out.push("cut off in " + name(e) + ": " + (c.innerText ?? "").slice(0, 60).replace(/\\s+/g, " "));
    }
  }
  for (const [which, least] of ${touch ? `[[${JSON.stringify(LARGE)}, ${String(LARGE_PX)}], [${JSON.stringify(SMALL)}, ${String(SMALL_PX)}]]` : "[]"}) for (const e of document.querySelectorAll(which)) {
    const r = e.tagName === "BUTTON" && seen(e);
    if (r && (r.height < least || r.width < least)) out.push(name(e) + " is small for a finger: " + Math.round(r.width) + " x " + Math.round(r.height));
  }
  const keys = document.getElementById("ui-root").innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g);
  if (keys) out.push("text keys: " + [...new Set(keys)].join(" "));
  const strip = document.querySelector('${id("town-strip")}');
  const over = strip && seen(strip);
  if (over) for (const other of ["council", "inspector", "status-note", "build-dock", "bell", "menu-button"]) {
    const e = document.querySelector('[data-testid="' + other + '"]');
    const r = e && seen(e);
    if (r && r.left < over.right - 1 && over.left < r.right - 1 && r.top < over.bottom - 1 && over.top < r.bottom - 1) out.push(other + " and the strip overlap");
  }
  return out;
})()`;

export async function runMission2Panels(args: ReadonlyMap<string, string>, cacheDir: string): Promise<string[]> {
  const file = resolve(SHOTS_OUT_DIR, "scenes", "town2.json");
  execFileSync("pnpm", ["--filter", "@rc/settler", "town2-scene", "--years", String(YEARS), "--out", file], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
  const town = JSON.parse(readFileSync(file, "utf8")) as TownFile;
  const names = (args.get("window") ?? "").split(",").filter((name) => name !== "");
  const problems: string[] = [];
  const server = await serveStaged(cacheDir, standIns(town));
  try {
    const url = server.resolvedUrls?.local[0] ?? "";
    for (const window of WINDOWS) if (names.length === 0 || names.includes(window.name)) problems.push(...(await walk(args, url, town, window)).map((problem) => `${window.name}: ${problem}`));
  } finally {
    await server.close();
  }
  return problems;
}

async function walk(args: ReadonlyMap<string, string>, url: string, town: TownFile, window: PanelWindow): Promise<string[]> {
  const problems: string[] = [];
  const session = await openPage(
    {
      url, rebuild: false, width: window.width, height: window.height, touch: window.touch, query: `debug=1&new=1&sw=0&dpr=1${args.has("en") ? "&lang=en" : ""}`,
      gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 300_000,
    },
    "__game", "The game",
  );
  const { page } = session;
  const texts = JSON.parse(readFileSync(resolve(REPO_ROOT, `packages/content/text/${args.has("en") ? "en" : "ru"}.json`), "utf8")) as Readonly<Record<string, string>>;
  const call = async <T>(code: string): Promise<T> => (await page.evaluate(`JSON.parse(JSON.stringify((${code}) ?? null))`)) as T;
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const press = async (selector: string): Promise<void> => {
    const at = page.locator(selector);
    await (window.touch ? at.tap({ timeout: 60_000 }) : at.click({ timeout: 60_000 }));
  };
  /** The interface is told of the town five times a second; the staged view with it. */
  const settle = async (): Promise<void> => {
    await page.evaluate("new Promise((done) => setTimeout(done, 700))");
  };
  const scene = async (what: object): Promise<void> => {
    await page.evaluate(`window.__town.scene(${JSON.stringify(what)})`);
    await settle();
  };
  const stop = async (name: string): Promise<void> => {
    await settle();
    for (const problem of await call<string[]>(check(window.touch))) if (!problems.some((known) => known.endsWith(`: ${problem}`))) problems.push(`${name}: ${problem}`);
    const path = resolve(SHOTS_OUT_DIR, `m2ui-${window.name}-${name}.png`);
    writeFileSync(path, await page.screenshot({ timeout: 180_000 }));
    console.log(path);
  };
  const stay = (selector: string, top: number): Promise<unknown> => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollTop = ${String(top)}`);
  /** Selects the building of a kind that the town file knows, by a press on it. */
  const open = async (kind: string): Promise<boolean> => {
    const place = town.placed[kind];
    if (place === undefined) return false;
    if ((await count(id("inspector-close"))) > 0) await press(id("inspector-close"));
    await page.evaluate(`window.__town.look(${String(place.x + 1)}, ${String(place.y + 1)}, 1)`);
    await settle();
    await settle();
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
      if (told.includes(texts[`building.${kind}.name`] ?? "?")) return true;
      console.log(`${kind}: a press at ${String(Math.round(at.x))},${String(Math.round(at.y - up))} opened "${told.split("\n")[0] ?? ""}"`);
      if ((await count(id("inspector-close"))) > 0) await press(id("inspector-close"));
    }
    writeFileSync(resolve(SHOTS_OUT_DIR, `m2ui-${window.name}-${kind}-missed.png`), await page.screenshot({ timeout: 180_000 }));
    problems.push(`${kind}: its panel did not open`);
    return false;
  };

  try {
    await scene(BASE);
    if ((await count(id("letter-begin"))) > 0) {
      await stop("letter");
      await press(id("letter-begin"));
    }
    if ((await count(id("guide-dismiss"))) > 0) await press(id("guide-dismiss"));
    await page.evaluate(`window.__town.look(${String(town.middle.x)}, ${String(town.middle.y)}, 2)`);
    await stop("town");

    // The purse: as it stands, with the lists under it, and in trouble.
    await press(id("town-treasury"));
    await stop("purse");
    await stay(`${id("council")} [data-scrolls]`, 2000);
    await stop("purse-lists");
    await stay(`${id("council")} [data-scrolls]`, 0);
    await press(id("tax-step-3"));
    await stop("purse-higher-tax");
    await press(id("tax-step-2"));
    await scene({ ...BASE, treasury: { hall: "none", wagesUnpaid: true, lastMonth: { tax: 12, wagesDue: 65, wagesPaid: 47, wagesUnpaid: 18 }, ifMonthEnded: { tax: 0, wagesDue: 65, wagesPaid: 41, wagesUnpaid: 24 } } });
    await stop("purse-trouble");
    await scene({ ...BASE, wave: { families: 10, days: 61 } });

    // The hands: the order, one raised, one switched off.
    await press(id("council-tab-hands"));
    await stop("hands");
    await press(id("sector-raise-workshops"));
    await press(id("sector-switch-raw_materials"));
    await stop("hands-changed");
    await press(id("sector-switch-raw_materials"));

    await press(id("council-tab-crown"));
    await stop("crown");
    await press(id("knot-tended"));
    await stop("crown-tended");

    // The order: asked, taken on, nothing to send, sent.
    await scene(ASKED);
    await press(id("council-tab-order"));
    await stop("order-asked");
    await press(id("order-half"));
    await stop("order-taken");
    await press(id("order-send"));
    await stop("order-sent");
    await scene({ ...ASKED, stored: { baskets: 0, pottery: 0 }, order: { asked: 60, taken: 60, sent: 12, days: 20 } });
    await stop("order-empty");
    await press(id("council-close"));
    await scene(ASKED);

    // Panels of buildings, at work, idle, full, switched off.
    if (await open("basket_weaver")) await stop("weaver");
    await scene({ ...ASKED, idle: { basket_weaver: "noInput", kiln: "outputFull" } });
    if ((await count(id("inspector"))) > 0) await stop("weaver-idle");
    if (await open("kiln")) await stop("kiln-full");
    for (const kind of ["goods_yard", "steward_hall", "carrier_station", "trading_court", "reckoner_office", "garden_bed"]) if (await open(kind)) await stop(kind.replace("_", "-"));
    if (await open("healer_hut")) {
      if ((await count(id("inspector-action-switchOff"))) > 0) await press(id("inspector-action-switchOff"));
      await stop("healer-off");
    }
    if ((await count(id("inspector-close"))) > 0) await press(id("inspector-close"));

    // What the Herald tells of it, and the way from a card to the sheet.
    await call("window.__town.scene(" + JSON.stringify({ ...ASKED, idle: { basket_weaver: "noInput" }, knots: { ...KNOTS, year_in_store: { tied: true, holds: false, months: 1 } }, wave: { families: 10, days: 61 } }) + ")");
    await page.evaluate("new Promise((done) => setTimeout(done, 9000))");
    await stop("herald");

    // A town in which nothing of it is there yet.
    await scene({ labour: { sectors: [], employed: 0, workforce: 0, seasonal: 0, unemployed: 0, openJobs: 0, manyOpenJobs: false, manyUnemployed: false }, treasury: { hall: "none", byTier: [], cord: { housesOn: 0, housesOff: 0, residentsOn: 0, residentsOff: 0 }, ifMonthEnded: { tax: 0, wagesDue: 0, wagesPaid: 0, wagesUnpaid: 0 } } });
    await press(id("town-treasury"));
    await stop("empty-purse");
    await press(id("council-tab-hands"));
    await stop("empty-hands");
    await press(id("council-book"));
    await stop("book");
    if (session.consoleErrors.length > 0) problems.push(`page errors: ${session.consoleErrors.slice(0, 5).join(" | ")}`);
  } catch (error) {
    writeFileSync(resolve(SHOTS_OUT_DIR, `m2ui-${window.name}-stopped.png`), await page.screenshot({ timeout: 180_000 }));
    problems.push(`stopped: ${error instanceof Error ? error.message : String(error)} ${session.consoleErrors.slice(0, 3).join(" | ")}`);
  } finally {
    await session.close();
  }
  return problems;
}
