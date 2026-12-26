// Troubles on the map (`pnpm shot --fire`): fires from the first smoke to cold rubble, one that is put
// out, and streets with and without bread and water.
//
// The pictures are made on the dev page of the game view, where a trouble can be staged (`&staged=1`,
// apps/game/src/stagedTroubles.ts): the city itself is a real one and is left alone. The last
// picture is the game itself with a fire that its own rules brought about.
//
//   fire-stages-N.png     the stages of a fire (columns) at four zoom steps, a file for each
//   fire-out.png          a fire that is put out: before, steam, soot after 2, 6 and 11 days
//   fire-kinds.png        a row for every building that can burn: sound, first smoke, from the
//                         door, full fire, rubble; and, put out in time, its soot
//   fire-leap.png         a fire leaps to the house next door
//   fire-one.png          a street with one fire, the default zoom
//   fire-many.png, fire-many-near.png, fire-many-far.png   twenty fires
//   fire-forms.png        the full form, the light one of phones, the still one of reduced motion
//   fire-rubble.png       a street after its fires
//   want-street.png, want-street-near.png, want-street-far.png   fed (left) beside hungry (right)
//   want-stores.png       stall and granary, full and empty
//   fire-real.png         a fire of the rules in the game, no staging
//   fire-clip.mp4         a fire from the first smoke to rubble, at the game's double speed
//
// `--only stages,want` makes some of them. It checks what a picture cannot: a pause stands
// still, the still form does not move, the budget holds with twenty fires, and no picture
// touched the state.

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, type SpikeSession, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { FIRE_HEADING, FIRE_TOWN, GRANARIES, NORTH_LOTS, POST, SOUTH_LOTS, STALLS } from "./fireTown.js";
import { SHOTS_OUT_DIR } from "./paths.js";
import { openScene, writeScenes } from "./playScenes.js";
import { decodePng, differingPixelShare } from "./png.js";
import { GAME_SHOT_SEED } from "./gameTown.js";

const WIDTH = 1280;
const HEIGHT = 800;
const DAY = 40;
const DEFAULT_STEP = 2;
/** The budget of a frame (tech-bestpractices.md, REN-M4). */
const DRAW_CALLS_MOST = 200;
const TRIANGLES_MOST = 600_000;
const FFMPEG = process.env["FFMPEG"] ?? "ffmpeg";

interface Point { readonly x: number; readonly y: number }
interface Home { readonly residents?: number; readonly tier?: number; readonly fed?: boolean; readonly watered?: boolean }
type Numbers = Readonly<Record<string, number>>;
/** The house that burns in most pictures: south of the street, with neighbours on both sides. */
const BURNS: Point = { x: 63, y: 20 };
const NEXT_DOOR: Point = { x: 61, y: 20 };
const middle = (lot: Point): Point => ({ x: lot.x + 1, y: lot.y + 1 });

class Stage {
  readonly problems: string[] = [];
  constructor(readonly session: SpikeSession, private readonly parts: string) {}

  static async open(args: ReadonlyMap<string, string>, parts: string, form = "", size = { w: WIDTH, h: HEIGHT }): Promise<Stage> {
    const session = await openPage(
      {
        url: args.get("url") ?? null, rebuild: false, width: size.w, height: size.h,
        query: `debug=1&game=1&staged=1&seed=${String(GAME_SHOT_SEED)}&speed=0&size=${String(size.w)}x${String(size.h)}&dpr=1&overlay=0&sw=0${form === "" ? "" : `&fires=${form}`}`,
        gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 120_000,
      },
      "__devGame",
      "Game page",
    );
    const stage = new Stage(session, parts);
    const rejected = await stage.ask<{ reason: string; x: number; y: number }[]>(`${JSON.stringify(FIRE_TOWN)}.forEach((command) => g.enqueue(command)); return g.apply();`);
    for (const refusal of rejected) stage.problems.push(`refused: ${refusal.reason} at ${String(refusal.x)},${String(refusal.y)}`);
    // A town that is doing well, with houses of every tier.
    await stage.homes([...NORTH_LOTS, ...SOUTH_LOTS].map((lot, i) => [lot, { residents: 4, tier: 1 + (i * 7) % 4, fed: true, watered: true }]));
    await stage.step(1);
    return stage;
  }

  async ask<T>(script: string): Promise<T> {
    return (await this.session.page.evaluate(`(() => { const g = window.__devGame; ${script} })()`)) as T;
  }
  homes(homes: readonly (readonly [Point, Home])[]): Promise<void> {
    return this.ask(`${JSON.stringify(homes)}.forEach(([at, home]) => g.staged.home(at.x, at.y, home));`);
  }
  ignite(at: Point, from?: Point): Promise<void> {
    return this.ask(`g.staged.ignite(${String(at.x)}, ${String(at.y)}${from === undefined ? "" : `, ${JSON.stringify(from)}`});`);
  }
  step(ticks: number): Promise<void> {
    return this.ask(`g.step(${String(ticks)});`);
  }
  async look(at: Point, zoomStep: number, name: string): Promise<string> {
    // Read from the canvas in the same task that drew it: a clip of hundreds of frames is made in a minute.
    const picture = await this.ask<string>(`g.setCamera(${JSON.stringify({ ...at, zoomStep, headingDeg: FIRE_HEADING })}); g.render(1); g.render(1); return document.getElementById("view").toDataURL("image/png");`);
    const file = resolve(this.parts, `${name}.png`);
    writeFileSync(file, Buffer.from(picture.slice(picture.indexOf(",") + 1), "base64"));
    return file;
  }
  /** One picture of its own, at the top of the folder. */
  async shoot(at: Point, zoomStep: number, name: string): Promise<string> {
    const file = await this.look(at, zoomStep, `../${name}`);
    const s = await this.ask<Numbers>("return g.stats();");
    console.log(`${file}\n  burning ${String(s["burningBuildings"])}, pieces ${String(s["firePieces"])}, stain calls ${String(s["stainCalls"])}; draw calls ${String(s["drawCalls"])}, triangles ${String(s["triangles"])}; hearths lit ${String(s["hearthsLit"])} cold ${String(s["hearthsCold"])}, dry jars ${String(s["jarsDry"])}, barred ${String(s["housesBarred"])}`);
    return file;
  }
  async close(): Promise<string[]> {
    const s = await this.ask<Numbers & { error: string | null }>("return { ...g.stats(), error: g.error };");
    if (s.error !== null) this.problems.push(`the view stopped: ${s.error}`);
    if (s["hashFailures"] !== 0) this.problems.push("the view changed the state");
    if (this.session.consoleErrors.length > 0) this.problems.push(`page errors: ${this.session.consoleErrors.join(" | ")}`);
    await this.session.close();
    return this.problems;
  }
}

/** Middles of pictures side by side, `columns` to a row. */
function sheet(files: readonly string[], columns: number, cell: { readonly w: number; readonly h: number }, name: string): void {
  const inputs = files.flatMap((file) => ["-i", file]);
  const cut = files.map((_, i) => `[${String(i)}]crop=${String(cell.w)}:${String(cell.h)}[c${String(i)}]`).join(";");
  const places = files.map((_, i) => `${String((i % columns) * (cell.w + 4))}_${String(Math.floor(i / columns) * (cell.h + 4))}`).join("|");
  const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
  const all = files.map((_, i) => `[c${String(i)}]`).join("");
  execFileSync(FFMPEG, ["-v", "error", "-y", ...inputs, "-filter_complex", `${cut};${all}xstack=inputs=${String(files.length)}:layout=${places}:fill=white`, "-frames:v", "1", "-update", "1", file]);
  console.log(file);
}

async function stages(stage: Stage): Promise<void> {
  // Ticks after the fire broke out: one in each stage, two in the blaze, then the ruins.
  const moments = [30, 60, 110, 165, 194, 214, 330, 200 + 9 * DAY];
  const steps = [0, DEFAULT_STEP, 4, 5];
  const files: string[][] = steps.map(() => []);
  await stage.ignite(BURNS);
  let now = 0;
  for (const moment of moments) {
    await stage.step(moment - now);
    now = moment;
    for (const [row, zoomStep] of steps.entries()) files[row]?.push(await stage.look({ x: middle(BURNS).x - 0.9, y: middle(BURNS).y - 1.4 }, zoomStep, `stage-${String(moment)}-${String(zoomStep)}`));
  }
  const cells = [{ w: 120, h: 120 }, { w: 200, h: 280 }, { w: 400, h: 620 }, { w: 560, h: 800 }];
  steps.forEach((zoomStep, row) => {
    const cell = cells[row];
    if (cell !== undefined) sheet(files[row] ?? [], row >= 2 ? 4 : moments.length, cell, `fire-stages-${String(zoomStep)}`);
  });
}

async function out(stage: Stage): Promise<void> {
  const at = { x: middle(BURNS).x - 0.4, y: middle(BURNS).y - 0.9 };
  await stage.ignite(BURNS);
  await stage.step(110);
  const files = [await stage.look(at, 3, "out-0")];
  await stage.ask(`g.staged.putOut(${String(BURNS.x)}, ${String(BURNS.y)});`);
  let day = 0;
  for (const days of [0.6, 2, 6, 11]) {
    await stage.step(Math.round((days - day) * DAY));
    day = days;
    files.push(await stage.look(at, 3, `out-${String(days)}`));
  }
  sheet(files, files.length, { w: 270, h: 320 }, "fire-out");
}

/** What burns in mission 1, with the middle of its footprint: houses apart, so that no fire hides another, and the working buildings. */
const KINDS: readonly { readonly name: string; readonly at: Point; readonly tier?: number }[] = [
  { name: "reed", at: { x: 57, y: 23 }, tier: 0 },
  { name: "mud", at: { x: 65, y: 23 }, tier: 1 },
  { name: "brick", at: { x: 74, y: 23 }, tier: 2 },
  { name: "white", at: { x: 61, y: 23 }, tier: 3 },
  { name: "granary", at: GRANARIES[0] },
  { name: "stall", at: STALLS[0] },
  { name: "post", at: POST },
];

/** Every kind of building through a fire; `saved` puts it out in the blaze and looks at the soot. */
async function kinds(stage: Stage, saved: boolean): Promise<ReadonlyMap<string, string[]>> {
  const files = new Map<string, string[]>(KINDS.map(({ name }) => [name, []]));
  const all = async (moment: string): Promise<void> => {
    for (const { name, at } of KINDS) files.get(name)?.push(await stage.look({ x: at.x + 0.4, y: at.y + 0.3 }, 4, `kind-${name}-${moment}`));
  };
  for (const { at, tier } of KINDS) {
    if (tier !== undefined) await stage.homes([[at, { residents: 4, tier, fed: true, watered: true }]]);
    else await stage.ask(`g.staged.stock(${String(at.x)}, ${String(at.y)}, 1);`);
  }
  await stage.step(2);
  if (!saved) await all("sound");
  for (const { at } of KINDS) await stage.ignite(at);
  if (saved) {
    await stage.step(150);
    for (const { at } of KINDS) await stage.ask(`g.staged.putOut(${String(at.x)}, ${String(at.y)});`);
    await stage.step(2 * DAY);
    await all("soot");
    return files;
  }
  let now = 0;
  for (const moment of [30, 60, 150, 330]) {
    await stage.step(moment - now);
    now = moment;
    await all(String(moment));
  }
  return files;
}

async function leap(stage: Stage): Promise<void> {
  await stage.ignite(BURNS);
  await stage.step(130);
  await stage.ignite(NEXT_DOOR, BURNS);
  const files: string[] = [];
  for (const ticks of [8, 10, 10, 30]) {
    await stage.step(ticks);
    files.push(await stage.look({ x: BURNS.x, y: BURNS.y + 0.3 }, 3, `leap-${String(files.length)}`));
  }
  sheet(files, 4, { w: 320, h: 360 }, "fire-leap");
  await stage.shoot({ x: 66, y: 24 }, DEFAULT_STEP, "fire-one");
}

/** Twenty fires of all ages. */
async function many(stage: Stage): Promise<void> {
  const lots = [...NORTH_LOTS.slice(0, 14), ...SOUTH_LOTS.slice(4, 10)];
  for (const [i, lot] of lots.entries()) {
    await stage.ignite(lot);
    if (i % 5 === 4 && i < 19) await stage.step(DAY);
  }
  await stage.step(20);
}

/** Median cost of a frame of a town that runs: placing the fires, the whole frame, and what is drawn. */
async function measure(stage: Stage, name: string): Promise<Numbers> {
  const cost = await stage.ask<Numbers>(`
    g.setCamera({ x: 67, y: 26, zoomStep: ${String(DEFAULT_STEP)}, headingDeg: ${String(FIRE_HEADING)} });
    g.render(1);
    // Medians: other programs of the machine must not weigh in.
    const gl = document.getElementById("view").getContext("webgl2"); const pixel = new Uint8Array(4);
    const rows = { troubleMs: [], frameMs: [], drawnMs: [], drawCalls: [], triangles: [], firePieces: [], stainCalls: [] };
    for (let i = 0; i < 45; i++) {
      if (i % 3 === 0) g.step(1);
      const from = performance.now(); g.render(0.33 * (i % 3 + 1)); const ms = performance.now() - from;
      // Reading one pixel waits until the frame is really drawn; here the processor draws it.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); const drawn = performance.now() - from;
      const s = g.stats(); for (const key of Object.keys(rows)) rows[key].push(key === "frameMs" ? ms : key === "drawnMs" ? drawn : s[key]);
    }
    return Object.fromEntries(Object.entries(rows).map(([key, values]) => [key, Math.round(values.sort((a, b) => a - b)[22] * 1000) / 1000]));`);
  console.log(`  cost, ${name}: ${JSON.stringify(cost)}`);
  if ((cost["drawCalls"] ?? 0) > DRAW_CALLS_MOST) stage.problems.push(`${name}: ${String(cost["drawCalls"])} draw calls`);
  if ((cost["triangles"] ?? 0) > TRIANGLES_MOST) stage.problems.push(`${name}: ${String(cost["triangles"])} triangles`);
  return cost;
}

async function want(stage: Stage): Promise<void> {
  // West of the cross street all is well; east of it neither bread nor water, and some have gone.
  const east = [...NORTH_LOTS, ...SOUTH_LOTS].filter((lot) => lot.x > 68);
  await stage.homes(east.map((lot, i) => [lot, i % 4 === 3 ? { residents: 0, tier: 2 } : { residents: 3, tier: 1 + (i * 7) % 4, fed: false, watered: i % 4 === 1 }]));
  for (const [i, { x, y }] of [...GRANARIES, ...STALLS].entries()) await stage.ask(`g.staged.stock(${String(x)}, ${String(y)}, ${i % 2 === 0 ? "1" : "0"});`);
  await stage.step(DAY * 2);
  const s = await stage.ask<Numbers>("return g.stats();");
  if (s["hearthsLit"] !== 18 || s["hearthsCold"] !== 16 || s["housesBarred"] !== 4 || s["jarsDry"] !== 8) stage.problems.push(`the signs of want are not those of the houses: ${JSON.stringify([s["hearthsLit"], s["hearthsCold"], s["housesBarred"], s["jarsDry"]])}`);
  await stage.shoot({ x: 68, y: 26 }, DEFAULT_STEP, "want-street");
  await stage.shoot({ x: 68, y: 23 }, 3, "want-street-near");
  await stage.shoot({ x: 68, y: 26 }, 0, "want-street-far");
  await stage.shoot({ x: 81.5, y: 20.5 }, 5, "want-stores");
}

async function clip(args: ReadonlyMap<string, string>, parts: string): Promise<string[]> {
  const stage = await Stage.open(args, parts, "", { w: 720, h: 480 });
  await stage.step(20);
  const frames = resolve(parts, "clip");
  mkdirSync(frames, { recursive: true });
  // One tick a frame, twenty frames a second: the game at double speed.
  const last = 300;
  for (let i = 0; i < last; i++) {
    if (i === 10) await stage.ignite(BURNS);
    if (i === 128) await stage.ignite(NEXT_DOOR, BURNS);
    if (i === 226) await stage.ask(`g.staged.putOut(${String(NEXT_DOOR.x)}, ${String(NEXT_DOOR.y)});`);
    await stage.step(1);
    await stage.look({ x: BURNS.x - 0.8, y: BURNS.y - 0.8 }, 3, `clip/${String(i).padStart(4, "0")}`);
  }
  const file = resolve(SHOTS_OUT_DIR, "fire-clip.mp4");
  execFileSync(FFMPEG, ["-v", "error", "-y", "-framerate", "20", "-i", resolve(frames, "%04d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", file]);
  rmSync(frames, { recursive: true, force: true });
  console.log(file);
  return stage.close();
}

/** The game itself, with a fire that its rules brought about. */
async function real(args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  const folder = args.has("keep-scenes") ? resolve(SHOTS_OUT_DIR, "scenes") : writeScenes();
  const session = await openPage(
    { url: args.get("url") ?? null, rebuild: false, width: WIDTH, height: HEIGHT, query: "debug=1&sw=0", gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 120_000 },
    "__game",
    "The game",
  );
  const { page } = session;
  try {
    const game = new URL((await page.evaluate("window.location.href")) as string);
    await openScene(page, game, folder, "fire", { centreX: 51, centreY: 5, zoomStep: 3, heading: FIRE_HEADING });
    // The game runs a few seconds, so that the smoke of a fire that was loaded is there.
    await new Promise((done) => setTimeout(done, 3000));
    if (!((await page.evaluate("window.__game.paused")) as boolean)) await page.keyboard.press("Space");
    await page.waitForFunction("window.__game.paused", undefined, { timeout: 10_000 });
    await new Promise((done) => setTimeout(done, 800));
    const first = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS });
    writeFileSync(resolve(SHOTS_OUT_DIR, "fire-real.png"), first);
    const facts = (await page.evaluate("JSON.parse(JSON.stringify({ fire: window.__game.fire, hashFailures: window.__game.hashFailures, error: window.__game.error }))")) as { fire: { burning: number }; hashFailures: number; error: string | null };
    console.log(`${resolve(SHOTS_OUT_DIR, "fire-real.png")}\n  ${JSON.stringify(facts)}`);
    if (facts.fire.burning === 0) problems.push("nothing burns in the fire scene");
    if (facts.hashFailures !== 0 || facts.error !== null) problems.push(`the game with a real fire: ${JSON.stringify(facts)}`);
    // The town alone: a message goes to the bell by the real clock, in a pause too (D_messages_into_the_bell).
    await page.evaluate(`(document.getElementById("ui-root").style.display = "none", null)`);
    await new Promise((done) => setTimeout(done, 300));
    const still = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS });
    await new Promise((done) => setTimeout(done, 1000));
    const share = differingPixelShare(decodePng(still), decodePng(await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS })));
    console.log(`  a second later in the pause: ${(share * 100).toFixed(3)}% of the pixels differ`);
    if (share > 0.0005) problems.push("a fire moved during a pause");
    if (session.consoleErrors.length > 0) problems.push(`page errors: ${session.consoleErrors.join(" | ")}`);
  } finally {
    await session.close();
  }
  return problems;
}

export async function runFireShots(args: ReadonlyMap<string, string>): Promise<boolean> {
  const parts = resolve(SHOTS_OUT_DIR, "fire-parts");
  mkdirSync(parts, { recursive: true });
  const only = args.get("only")?.split(",") ?? [];
  const wanted = (name: string): boolean => only.length === 0 || only.includes(name);
  const problems: string[] = [];
  /** Each group of pictures starts from the same new town. */
  const on = async (name: string, form: string, draw: (stage: Stage) => Promise<void>): Promise<void> => {
    const stage = await Stage.open(args, parts, form);
    try {
      await draw(stage);
    } finally {
      problems.push(...(await stage.close()).map((problem) => `${name}: ${problem}`));
    }
  };
  if (wanted("stages")) await on("stages", "", stages);
  if (wanted("out")) await on("out", "", out);
  if (wanted("kinds")) {
    const rows: ReadonlyMap<string, string[]>[] = [];
    for (const saved of [false, true]) await on("kinds", "", async (stage) => { rows.push(await kinds(stage, saved)); });
    sheet(KINDS.flatMap(({ name }) => rows.flatMap((row) => row.get(name) ?? [])), 6, { w: 330, h: 380 }, "fire-kinds");
  }
  if (wanted("leap")) await on("leap", "", leap);
  const forms: string[] = [];
  if (wanted("many")) {
    await on("many", "", async (stage) => {
      await measure(stage, "no fire");
      await stage.ignite(BURNS);
      await stage.step(120);
      await measure(stage, "one fire");
      forms.push(await stage.look({ x: 64, y: 23 }, 3, "form-full"));
      await many(stage);
      await measure(stage, "twenty fires");
      await stage.shoot({ x: 67, y: 25 }, DEFAULT_STEP, "fire-many");
      await stage.shoot({ x: 63, y: 23 }, 4, "fire-many-near");
      await stage.shoot({ x: 67, y: 25 }, 0, "fire-many-far");
      await stage.step(DAY * 5);
      await stage.shoot({ x: 67, y: 25 }, DEFAULT_STEP, "fire-rubble");
    });
    for (const form of ["light", "still"]) {
      await on(form, form, async (stage) => {
        await stage.ignite(BURNS);
        await stage.step(120);
        forms.push(await stage.look({ x: 64, y: 23 }, 3, `form-${form}`));
        await measure(stage, `one fire, ${form} form`);
        if (form !== "still") return;
        // Inside a day nothing of a still fire moves; people do, so only the fire's own pixels count.
        const pieces = "return [g.stats().firePieces, g.stats().stainCalls].join();";
        const before = await stage.ask<string>(pieces);
        await stage.step(6);
        if ((await stage.ask<string>(pieces)) !== before) stage.problems.push("a still fire changed within a day");
      });
    }
    sheet(forms, 3, { w: 420, h: 480 }, "fire-forms");
  }
  if (wanted("want")) await on("want", "", want);
  if (wanted("clip")) problems.push(...(await clip(args, parts)));
  if (wanted("real")) problems.push(...(await real(args)));
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "fire checks: PASS" : "fire checks: FAIL");
  return problems.length === 0;
}
