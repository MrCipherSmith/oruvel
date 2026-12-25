// The map's layers and the drawn walks (D_layers_and_routes), in the game as it is built:
// `pnpm shot --layers`, with --window desktop,upright,narrow,sideways for some of the windows.
//
// The town is the settler's own of mission 2 (`@rc/settler scenes2`), played by ordinary commands
// and opened as a returning player opens it; its clock stands, for the layers work in a pause.
// In each window, with real presses:
//
//   - the plate of the overview with the three layers at hand, and the list of all of them;
//   - every layer of the list once: it marks something, has its legend, and its button is lit;
//   - a home pressed while a layer is shown: the panel says the layer's exact value first;
//   - a service building pressed: its last walks and the marks over the homes; the layer that
//     fits it, offered and not shown by itself, put on and taken off by the one button;
//   - a tool in hand: the same offer beside it, and the layer stays while the tool is in hand;
//   - a walker followed: the view goes with them, and lets go when their panel is closed.
//
// At each stop what is open lies inside the window, no word of a button is cut off, and what is
// pressed with a finger is large enough. Pictures: `shots-out/layers-<window>-<stop>.png`.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";
import { openScene } from "./playScenes.js";
import { takeTool } from "./takeTool.js";

interface LayersWindow { readonly name: string; readonly width: number; readonly height: number; readonly touch: boolean }
const WINDOWS: readonly LayersWindow[] = [
  { name: "desktop", width: 1280, height: 800, touch: false },
  { name: "upright", width: 402, height: 874, touch: true },
  { name: "narrow", width: 667, height: 375, touch: true },
  { name: "sideways", width: 826, height: 378, touch: true },
];
/** The layers a town of mission 2 has something to show for, as the list names them. */
const LAYERS = ["water", "food", "carriers", "watch", "healing", "tax", "fire", "wear", "staffing", "silt", "flood", "wanted"] as const;
/** Layers of which a picture is kept in every window; of the others only in the first. */
const PICTURED = ["tax", "wanted"];

interface Point { readonly x: number; readonly y: number }
interface Facts {
  readonly paused: boolean; readonly tool: string; readonly hashFailures: number;
  readonly following: unknown; readonly camera: Point;
  readonly overview: { readonly open: boolean; readonly layer: string | null; readonly layerMs: number; readonly row: readonly string[]; readonly offer: string | null; readonly walks: number; readonly passed: number; readonly missed: number };
  readonly layerDrawn: { readonly tiles: number; readonly plates: number; readonly walks: number };
  readonly people: { readonly drawCalls: number; readonly cpuFrameMs: number };
}

const NEAR = { zoomStep: 2, heading: 3 };
const id = (name: string): string => `[data-testid="${name}"]`;
/** Buttons that change what is seen and nothing else: a wrong press costs nothing (style guide). */
const SMALL_PX = 33.5;

const check = (touch: boolean): string => `(() => {
  const out = [];
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
  for (const e of document.querySelectorAll('${["overview", "inspector", "hand-chip", "hand-bar"].map(id).join(",")}')) {
    const r = seen(e);
    if (r && (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)) out.push(e.dataset.testid + " leaves the window: " + [r.left, r.top, r.right, r.bottom].map(Math.round).join(" "));
  }
  for (const e of document.querySelectorAll('[data-testid^="layer-"], ${id("hand-layer")}, ${id("overview-open")}')) {
    const r = e.tagName === "BUTTON" && seen(e);
    if (!r) continue;
    if (e.scrollWidth > e.clientWidth + 1) out.push("a word is cut off: " + e.textContent);
    if (${String(touch)} && (r.height < ${String(SMALL_PX)} || r.width < ${String(SMALL_PX)})) out.push(e.dataset.testid + " is small for a finger: " + Math.round(r.width) + " x " + Math.round(r.height));
  }
  const keys = document.getElementById("ui-root").innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g);
  if (keys) out.push("text keys: " + [...new Set(keys)].join(" "));
  return out;
})()`;

export async function runLayerShots(args: ReadonlyMap<string, string>): Promise<string[]> {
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

async function walk(args: ReadonlyMap<string, string>, folder: string, window: LayersWindow, rebuild: boolean): Promise<string[]> {
  const problems: string[] = [];
  const session = await openPage(
    {
      // A new town first: its page makes the store of the saves, which the scene is written into.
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
  const facts = (): Promise<Facts> => call<Facts>("(({ paused, tool, hashFailures, following, camera, overview, layerDrawn, people }) => ({ paused, tool, hashFailures, following, camera, overview, layerDrawn, people }))(window.__game)");
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const press = async (selector: string): Promise<void> => {
    const at = page.locator(selector);
    await (window.touch ? at.tap({ timeout: 60_000 }) : at.click({ timeout: 60_000 }));
  };
  const wait = (ms: number): Promise<unknown> => page.evaluate(`new Promise((done) => setTimeout(done, ${String(ms)}))`);
  const until = async (what: string, holds: () => Promise<boolean>): Promise<boolean> => {
    for (let tries = 0; tries < 25; tries += 1) {
      if (await holds()) return true;
      await wait(300);
    }
    problems.push(what);
    return false;
  };
  const stop = async (name: string, picture = true): Promise<void> => {
    await wait(500);
    for (const problem of await call<string[]>(check(window.touch))) if (!problems.some((known) => known.endsWith(`: ${problem}`))) problems.push(`${name}: ${problem}`);
    if (!picture) return;
    const path = resolve(SHOTS_OUT_DIR, `layers-${window.name}-${name}.png`);
    writeFileSync(path, await page.screenshot({ timeout: 180_000 }));
    console.log(path);
  };
  /** Opens the town at a place, stopped. */
  const town = async (at: Point): Promise<void> => {
    await openScene(page, game, folder, "town", { centreX: at.x + 1, centreY: at.y + 1, ...NEAR });
    if (!(await call<boolean>("window.__game.continued"))) throw new Error("the town was not loaded");
    if (!(await call<boolean>("window.__game.paused"))) await page.keyboard.press("Space");
    if ((await count(id("guide-dismiss"))) > 0) await press(id("guide-dismiss"));
    await wait(600);
  };
  /** Presses the ground of a building until its panel opens. */
  const open = async (kind: string, place: Point): Promise<boolean> => {
    for (const [dx, dy, up] of [[0.5, 0.5, 0], [0, 0, 30], [0, 0, 15], [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] as const) {
      const at = await call<Point>(`window.__game.tileToClient(${String(place.x + dx)}, ${String(place.y + dy)})`);
      if (!(await call<boolean>(`document.elementFromPoint(${String(at.x)}, ${String(at.y - up)})?.tagName === "CANVAS"`))) continue;
      if (window.touch) await page.touchscreen.tap(at.x, at.y - up);
      else await page.mouse.move(at.x, at.y - up).then(() => page.mouse.down()).then(() => page.mouse.up());
      let told = "";
      for (let tries = 0; tries < 12 && told === ""; tries += 1) {
        await wait(500);
        told = await call<string>(`document.querySelector('${id("inspector")}')?.innerText ?? ""`);
      }
      // A home is named by its step, so its panel is known by what it holds.
      if (kind === "house_lot" ? (await count(`${id("inspector")}[data-slot="house"]`)) > 0 : told.includes(texts[`building.${kind}.name`] ?? "?")) return true;
      if ((await count(id("inspector-close"))) > 0) await press(id("inspector-close"));
    }
    problems.push(`${kind}: its panel did not open`);
    return false;
  };
  const openPlate = async (): Promise<void> => {
    if (!(await facts()).overview.open) await press(id("overview-open"));
    await until("the overview does not open", async () => (await facts()).overview.open);
  };

  try {
    const { tiles } = JSON.parse(readFileSync(resolve(folder, "town.json"), "utf8")) as { readonly tiles: Readonly<Record<string, Point>> };
    const healer = tiles["healer_hut"];
    if (healer === undefined) throw new Error("the town has no healer");
    if ((await count(id("letter-begin"))) > 0) await press(id("letter-begin"));

    // ---- The plate, the list, every layer. ----
    await town(healer);
    await openPlate();
    const bare = await facts();
    await stop("plate");
    await press(id("layer-all"));
    await stop("list");
    const listed = await call<string[]>(`[...document.querySelectorAll('[data-testid^="layer-pick-"]')].map((e) => e.dataset.testid.slice(11))`);
    if ([...listed].sort().join() !== [...LAYERS].sort().join()) problems.push(`the list names ${listed.join(", ")}`);
    for (const layer of LAYERS) {
      if ((await count(id("layer-list"))) === 0) await press(id("layer-all"));
      await press(id(`layer-pick-${layer}`));
      await until(`the layer "${layer}" is not shown after its button`, async () => (await facts()).overview.layer === layer);
      await wait(400);
      const now = await facts();
      if (now.layerDrawn.tiles + now.layerDrawn.plates === 0) problems.push(`the layer "${layer}" marks nothing`);
      if ((await count(id("layer-legend"))) !== 1) problems.push(`the layer "${layer}" has no legend`);
      if (!now.overview.row.includes(layer)) problems.push(`the layer "${layer}" is not at hand after it was chosen`);
      console.log(`  ${window.name} ${layer}: ${String(now.layerDrawn.tiles)} tiles, ${String(now.layerDrawn.plates)} plates, worked out in ${now.overview.layerMs.toFixed(1)} ms; draw calls ${String(now.people.drawCalls)} (bare ${String(bare.people.drawCalls)})`);
      if (now.people.drawCalls > bare.people.drawCalls + 4) problems.push(`the layer "${layer}" costs ${String(now.people.drawCalls - bare.people.drawCalls)} draw calls`);
      await stop(`layer-${layer}`, window.name === "desktop" || PICTURED.includes(layer));
    }

    // ---- The exact value of a home under a layer. ----
    const home = tiles["house_lot"] ?? healer;
    await town(home);
    if ((await facts()).overview.layer !== null) problems.push("a layer came back with the town: it belongs to the visit");
    await openPlate();
    await press(id("layer-all"));
    await press(id("layer-pick-tax"));
    if (window.touch) await press(id("overview-fold"));
    if (await open("house_lot", home)) {
      if ((await count(id("inspector-layer"))) !== 1) problems.push("the panel of a home does not say what the layer shows there");
      await stop("value");
    }

    // ---- The walks of a service building, and the layer offered with it. ----
    await town(healer);
    if ((await facts()).overview.open && window.touch) await press(id("overview-fold"));
    if (await open("healer_hut", healer)) {
      const now = await facts();
      console.log(`  ${window.name} healer: ${String(now.overview.walks)} walks, ${String(now.overview.passed)} homes passed, ${String(now.overview.missed)} missed; draw calls ${String(now.people.drawCalls)}`);
      if (now.layerDrawn.walks === 0 || now.layerDrawn.walks !== now.overview.walks) problems.push(`the healer walked ${String(now.overview.walks)} rounds and ${String(now.layerDrawn.walks)} are drawn`);
      if (now.layerDrawn.plates !== now.overview.passed + now.overview.missed) problems.push("the marks over the homes are not those of the walks");
      if (now.overview.offer !== "healing" || now.overview.layer !== null) problems.push("the healer's layer is not offered, or is shown unasked");
      if ((await count(id("inspector-rounds"))) !== 1) problems.push("the panel does not explain the drawn walks");
      await stop("walks");
      await page.evaluate(`document.querySelector('${id("layer-offer")}').scrollIntoView({ block: "nearest" })`);
      await stop("walks-offer");
      await press(id("layer-offer"));
      await until("the offered layer is not shown after a press", async () => (await facts()).overview.layer === "healing");
      await stop("walks-layer");
      await press(id("layer-offer"));
      await until("a second press does not take the offered layer off", async () => (await facts()).overview.layer === null);
      await press(id("inspector-close"));
      await until("the walks stay drawn without their building", async () => (await facts()).layerDrawn.walks === 0);
    }

    // ---- With a tool in hand. ----
    await takeTool({ count, press }, "care", "watch_post");
    await until("the watch's layer is not offered with the post in hand", async () => (await facts()).overview.offer === "watch");
    await press(id("hand-layer"));
    await until("the layer is not shown beside the tool", async () => (await facts()).overview.layer === "watch");
    if ((await facts()).tool === "inspect") problems.push("the layer's button put the tool away");
    await stop("tool");
    if (!(await facts()).paused) problems.push("the town's clock ran");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await until("Escape does not take the tool and the layer away", async () => {
      const now = await facts();
      return now.tool === "inspect" && now.overview.layer === null;
    });

    // ---- A walker is followed and let go. ----
    let followed = false;
    for (const kind of ["reckoner_office", "carrier_station", "healer_hut", "trading_court"]) {
      const place = tiles[kind];
      if (place === undefined || followed) continue;
      await town(place);
      if ((await facts()).overview.open && window.touch) await press(id("overview-fold"));
      if (!(await open(kind, place)) || (await count(id("inspector-show-walker"))) === 0) continue;
      await press(id("inspector-show-walker"));
      if (!(await until("the walker's panel has no button to follow", async () => (await count(id("inspector-action-follow"))) > 0))) continue;
      followed = true;
      await press(id("inspector-action-follow"));
      await page.keyboard.press("Space");
      const from = (await facts()).camera;
      await until("the view does not go with the walker", async () => {
        const { camera } = await facts();
        return Math.hypot(camera.x - from.x, camera.y - from.y) > 0.5;
      });
      await stop("follow");
      await press(id("inspector-close"));
      await until("the view still follows with the panel closed", async () => (await facts()).following === null);
      const left = (await facts()).camera;
      await wait(1500);
      const { camera } = await facts();
      if (Math.hypot(camera.x - left.x, camera.y - left.y) > 0.01) problems.push("the view moves on after it let go");
    }
    if (!followed) problems.push("nobody was out to follow");
    if ((await facts()).hashFailures !== 0) problems.push("the view changed the town's state");
    if (session.consoleErrors.length > 0) problems.push(`page errors: ${[...new Set(session.consoleErrors)].slice(0, 5).join(" | ")}`);
  } catch (error) {
    writeFileSync(resolve(SHOTS_OUT_DIR, `layers-${window.name}-stopped.png`), await page.screenshot({ timeout: 180_000 }));
    problems.push(`stopped: ${error instanceof Error ? error.message : String(error)} ${session.consoleErrors.slice(0, 3).join(" | ")}`);
  } finally {
    await session.close();
  }
  return problems;
}
