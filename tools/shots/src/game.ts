// `pnpm shot --game` (M1-27, M1-28): screenshots of the game view on a real simulation.
//
// Opens the app's dev entry (`?game=1`, seed 10, standing still), builds a small town through
// `window.__devGame` (the simulation's public command API), then steps the simulation and
// writes PNG files of 1280x800 to `shots-out/`:
//
//   game-low.png           low water, a day after the start
//   game-town.png          the town from near, with a placement ghost that is allowed
//   game-town-blocked.png  the same with a ghost the simulation refuses (reason printed)
//   game-flood.png         the peak of the first year's flood
//   game-after.png         low water again after the flood: silt left on the plain
//   road-ramp-far.png, road-ramp-default.png, road-ramp-close.png
//                          a road that climbs the bank, with a walker on a ramp, at the farthest,
//                          the default and the closest zoom step
//   road-ramp-junction.png the T and the corner that stand at the foot of a step, from near
//   road-ramp-heading-{45,135,225,315}.png
//                          the same road at the default zoom step from all four headings
//   people-lineup.png, people-lineup-default.png, people-lineup-far.png
//                          every walker role with and without its load and the errands of the
//                          townspeople, from near, at the default and at the farthest step
//   layout-1024x640.png, layout-1024x768.png, layout-1280x800.png, layout-2560x1440.png
//                          the game itself with its interface in four windows (see gameLayout.ts)
//   touch-826x256-<stop>.png, touch-826x378-seen-826x256-<stop>.png, touch-667x375-<stop>.png
//                          the same in windows the size of a phone held sideways, at each
//                          stop of a walk through what a player opens (see touchLayout.ts)
//   upright-402x874-<stop>.png, upright-440x956-<stop>.png, upright-402x690-<stop>.png
//                          the same in windows the size of a phone held upright, walked by
//                          touch, with the gestures of one and two fingers (see touchUpright.ts)
//   title-<size>.png, title-living.png, title-saves.png, title-waking.png, title-lost.png,
//   title-no-webgl.png     the title and its picture (see titleWalk.ts)
//
// It also checks what a picture cannot show: no command was refused, the pointer ray finds
// the tile that the engine's own projection puts under the pointer, the ghost's verdict is
// the simulation's, the dev hash check ran and never failed, and the flood only re-sent
// rectangles of the ground texture. Exit code 1 when any of that fails.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { ZOOM_STEPS_PIXELS_PER_UNIT } from "@rc/render-babylon";

import { openPage, type BrowserPage } from "./browser.js";
import { runLayoutShots } from "./gameLayout.js";
import { runHandsFreeShots } from "./handsFree.js";
import { runTouchLayoutShots } from "./touchLayout.js";
import { runBookShots } from "./book.js";
import { runTitleWalk } from "./titleWalk.js";
import { runUprightShots } from "./touchUpright.js";
import { GAME_SHOT_CAMERA, GAME_SHOT_LONE_ROAD, GAME_SHOT_SEED, GAME_SHOT_TOWN, GAME_SHOT_TOWN_CAMERA, RAMP_SHOT_CAMERA, RAMP_SHOT_JUNCTION_CAMERA, RAMP_SHOT_ROAD, RAMP_SHOT_RUN } from "./gameTown.js";
import { SHOTS_OUT_DIR } from "./paths.js";
import { decodePng, distinctColors, lumaVariance } from "./png.js";

const MIN_LUMA_VARIANCE = 50;
/** Open, level ground beside the town for the row of roles. */
const LINE_UP_AT = { x: 68, y: 46 } as const;

interface GameState {
  readonly tick: number;
  readonly levelFp: number;
  readonly lowWaterLevel: number;
  readonly floodStrength: number;
  readonly buildings: number;
  readonly walkers: number;
  readonly hash: number;
}

async function call<T>(page: BrowserPage, expression: string): Promise<T> {
  return (await page.evaluate(`JSON.parse(JSON.stringify(${expression} ?? null))`)) as T;
}

/**
 * A screenshot waits until the canvas has stayed in place for two frames. With software
 * rendering on a small CI runner a frame of the whole valley takes seconds, so the default
 * half minute is not enough at the farthest zoom step.
 */
const SCREENSHOT_TIMEOUT_MS = 180_000;

/** Lets a few frames pass so that every buffer and texture upload has landed, then shoots. */
async function shoot(page: BrowserPage, name: string): Promise<boolean> {
  const frame = await call<number>(page, "window.__devGame.stats().frame");
  await page.waitForFunction(`window.__devGame.stats().frame >= ${String(frame + 3)} || window.__devGame.error`, undefined, { timeout: 60_000 });
  const png = await page.locator("#view").screenshot({ timeout: SCREENSHOT_TIMEOUT_MS });
  const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
  writeFileSync(file, png);
  const image = decodePng(png);
  const variance = lumaVariance(image);
  const blank = variance < MIN_LUMA_VARIANCE;
  const state = await call<GameState>(page, "window.__devGame.state()");
  const stats = await call<Record<string, number | string>>(page, "window.__devGame.stats()");
  console.log(file);
  console.log(`  ${String(image.width)}x${String(image.height)}, luma variance ${variance.toFixed(1)}, ${String(distinctColors(image))} colours${blank ? "  BLANK" : ""}`);
  console.log(`  tick ${String(state.tick)}, water level ${(state.levelFp / 1024).toFixed(2)} steps (low water ${String(state.lowWaterLevel)}), ${String(state.buildings)} buildings, ${String(state.walkers)} walkers`);
  console.log(
    `  draw calls ${String(stats["drawCalls"])}, triangles ${String(stats["triangles"])}, instances: buildings ${String(stats["buildingInstances"])} of ${String(stats["buildingSourceMeshes"])} meshes, roads ${String(stats["roadInstances"])} of ${String(stats["roadSourceMeshes"])}, props ${String(stats["propInstances"])} of ${String(stats["propSourceMeshes"])}, walkers ${String(stats["walkerInstances"])}`,
  );
  return !blank;
}

/** Builds the road over the terraces, waits for a walker on one of its ramps and takes the pictures. */
async function rampShots(page: BrowserPage, problems: string[]): Promise<boolean> {
  // The pointer first: its move shows the dev tool's ghost again.
  await page.mouse.move(2, 2);
  await page.evaluate("window.__devGame.setGhost(null)");
  const before = await call<Record<string, number>>(page, "window.__devGame.stats()");
  for (const refusal of await call<{ commandKind: string; reason: string; x: number; y: number }[]>(
    page,
    // Queued and applied in one go: between two calls the page would apply the queue by itself.
    `(() => { const g = window.__devGame; ${JSON.stringify(RAMP_SHOT_ROAD)}.forEach((command) => g.enqueue(command)); return g.apply(); })()`,
  )) {
    problems.push(`ramp road refused: ${refusal.commandKind} ${refusal.reason} at ${String(refusal.x)},${String(refusal.y)}`);
  }
  await page.evaluate("window.__devGame.render()");
  const built = await call<Record<string, number>>(page, "window.__devGame.stats()");
  const { x0, x1, y } = RAMP_SHOT_RUN;
  const heights = await call<number[]>(page, `Array.from({ length: ${String(x1 - x0 + 1)} }, (_, i) => window.__devGame.tile(${String(x0)} + i, ${String(y)}).height)`);
  const climbs = heights.slice(1).filter((height, i) => height !== heights[i]).length;
  const added = (built["roadRamps"] ?? 0) - (before["roadRamps"] ?? 0);
  console.log(`  ramp road: heights ${heights.join(" ")}, ${String(climbs)} steps on the run, ${String(added)} ramps drawn`);
  if (climbs < 2) problems.push("the ramp road climbs fewer than two steps");
  if (added < climbs) problems.push(`${String(climbs)} steps on the ramp road, but only ${String(added)} ramps`);
  // Five ticks at a time until a walker is on a ramp of the run, then on towards its middle. A frame is drawn
  // for each look, and a software renderer works through them one by one: a frame per tick took minutes.
  const walker = await call<{ x: number; tick: number } | null>(
    page,
    `(() => { const g = window.__devGame; const width = g.state().mapWidth; for (let i = 0; i < 600; i++) { g.step(5); g.render(1); const s = g.stats(); if (s.walkersOnRamps === 0) continue; const x = s.rampWalkerFrom % width; const row = Math.floor(s.rampWalkerFrom / width); if (row === ${String(y)} && x >= ${String(x0)} && x <= ${String(x1)}) { g.step(3); g.render(1); return { x, tick: g.state().tick }; } } return null; })()`,
  );
  if (!walker) {
    problems.push("no walker came over a ramp");
  }
  let ok = true;
  const at = walker ?? { x: RAMP_SHOT_CAMERA.x, tick: 0 };
  console.log(`  walker on the ramp road near tile ${String(at.x)},${String(y)} at tick ${String(at.tick)}`);
  const shots = [
    ["road-ramp-far", { ...RAMP_SHOT_CAMERA, zoomStep: 0 }],
    ["road-ramp-default", RAMP_SHOT_CAMERA],
    ["road-ramp-close", { x: at.x, y, zoomStep: ZOOM_STEPS_PIXELS_PER_UNIT.length - 1, headingDeg: 315 }],
    ["road-ramp-junction", RAMP_SHOT_JUNCTION_CAMERA],
    ...[45, 135, 225, 315].map((headingDeg) => [`road-ramp-heading-${String(headingDeg)}`, { ...RAMP_SHOT_CAMERA, headingDeg }] as const),
  ] as const;
  for (const [name, pose] of shots) {
    await page.evaluate(`window.__devGame.setCamera(${JSON.stringify(pose)})`);
    ok = (await shoot(page, name)) && ok;
  }
  return ok;
}

export async function runGameShots(args: ReadonlyMap<string, string>): Promise<boolean> {
  const width = Number(args.get("width") ?? "1280");
  const height = Number(args.get("height") ?? "800");
  const seed = Number(args.get("seed") ?? String(GAME_SHOT_SEED));
  const query = [
    "game=1",
    `seed=${String(seed)}`,
    "speed=0",
    `time=${args.get("time") ?? "12"}`,
    `size=${String(width)}x${String(height)}`,
    "dpr=1",
    "overlay=0",
    "sw=0",
    "tool=house_lot",
    `cam=${[GAME_SHOT_CAMERA.x, GAME_SHOT_CAMERA.y, GAME_SHOT_CAMERA.zoomStep, GAME_SHOT_CAMERA.headingDeg].join(",")}`,
    ...(args.get("query") ? [args.get("query") ?? ""] : []),
  ].join("&");
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const session = await openPage(
    {
      url: args.get("url") ?? null,
      rebuild: !args.has("no-build"),
      width,
      height,
      query,
      gpu: args.has("gpu"),
      headed: args.has("headed"),
      channel: args.get("channel") ?? null,
      readyTimeoutMs: 120_000,
    },
    "__devGame",
    "Game page",
  );
  const problems: string[] = [];
  const { page } = session;
  try {
    const info = await call<{ missingModels: string[]; renderer: string; terrainChunks: number; terrainTriangles: number; materials: number; kitModels: number }>(page, "window.__devGame.info()");
    console.log(`renderer ${info.renderer}; ${String(info.terrainChunks)} terrain chunks, ${String(info.terrainTriangles)} terrain triangles, ${String(info.materials)} materials, ${String(info.kitModels)} kit models`);
    if (info.missingModels.length > 0) problems.push(`kit models missing: ${info.missingModels.join(", ")} (run "pnpm assets")`);

    // The town, through the public command API only.
    const zoomChecks = [[1, 315], [0, 45], [2, 135], [3, 225], [4, 315], [5, 45]] as const;
    const commands = [...GAME_SHOT_TOWN, GAME_SHOT_LONE_ROAD];
    // Queued and applied in one go: between two calls the page applies the queue by itself, and its refusals are lost.
    const { receipts, rejected } = await call<{
      receipts: { queued: boolean; reason: string | null }[];
      rejected: { commandKind: string; reason: string; x: number; y: number }[];
    }>(page, `(() => { const g = window.__devGame; const receipts = ${JSON.stringify(commands)}.map((command) => g.enqueue(command)); return { receipts, rejected: g.apply() }; })()`);
    receipts.forEach((receipt, i) => {
      if (!receipt.queued) problems.push(`command ${String(i)} was not queued: ${String(receipt.reason)}`);
    });
    for (const refusal of rejected) {
      problems.push(`refused: ${refusal.commandKind} ${refusal.reason} at ${String(refusal.x)},${String(refusal.y)}`);
    }

    // Every zoom step of the table is checked: a new step without a check fails here.
    if (zoomChecks.length !== ZOOM_STEPS_PIXELS_PER_UNIT.length) problems.push("the pick check does not cover every zoom step");
    // Pointer ray against the engine's own projection: on flat ground, on the bank and in the
    // river bed, from all four headings and at every zoom step.
    let checked = 0;
    for (const [zoomStep, headingDeg] of zoomChecks) {
      await page.evaluate(`window.__devGame.setCamera({ x: 50, y: 38, zoomStep: ${String(zoomStep)}, headingDeg: ${String(headingDeg)} })`);
      await page.evaluate("window.__devGame.render()");
      for (const [x, y] of [[57, 36], [61, 39], [50, 36], [48, 40], [44, 38], [52, 33]] as const) {
        const picked = await call<{ x: number; y: number } | null>(page, `(() => { const p = window.__devGame.tileToClient(${String(x)}, ${String(y)}); return window.__devGame.pick(p.x, p.y); })()`);
        checked += 1;
        if (!picked || picked.x !== x || picked.y !== y) problems.push(`pick at heading ${String(headingDeg)}, zoom step ${String(zoomStep)}: tile ${String(x)},${String(y)} was read as ${JSON.stringify(picked)}`);
      }
    }
    console.log(`  pick round trips: ${String(checked)} at ${String(zoomChecks.length)} zoom steps`);
    await page.evaluate(`window.__devGame.setCamera(${JSON.stringify(GAME_SHOT_CAMERA)})`);

    let ok = true;
    await page.evaluate("window.__devGame.step(40)");
    const lowStats = await call<Record<string, number>>(page, "window.__devGame.stats()");
    const low = await call<GameState>(page, "window.__devGame.state()");
    ok = (await shoot(page, "game-low")) && ok;

    // The town from near, with the ghost. Its verdict must be the simulation's own answer.
    await page.evaluate(`window.__devGame.setCamera(${JSON.stringify(GAME_SHOT_TOWN_CAMERA)})`);
    for (const [name, building, x, y, wantAllowed] of [["game-town", "house_lot", 59, 31, true], ["game-town-blocked", "granary", 56, 35, false]] as const) {
      const shown = await call<string | null>(page, `window.__devGame.setGhost(${JSON.stringify(building)}, ${String(x)}, ${String(y)})`);
      const asked = await call<string | null>(page, `window.__devGame.canPlace(${JSON.stringify(building)}, ${String(x)}, ${String(y)})`);
      console.log(`  ghost ${building} at ${String(x)},${String(y)}: ${shown ?? "allowed"}`);
      if (shown !== asked) problems.push(`ghost says ${String(shown)}, the simulation says ${String(asked)}`);
      if ((shown === null) !== wantAllowed) problems.push(`ghost ${building} at ${String(x)},${String(y)}: expected ${wantAllowed ? "allowed" : "a refusal"}, got ${String(shown)}`);
      ok = (await shoot(page, name)) && ok;
    }
    await page.evaluate("window.__devGame.setGhost(null)");
    await page.evaluate(`window.__devGame.setCamera(${JSON.stringify(GAME_SHOT_CAMERA)})`);


    // The first year's flood: step by the day until the level stands at its peak.
    const stepUntil = (condition: string): Promise<number> =>
      call<number>(page, `(() => { const g = window.__devGame; let last = g.state().levelFp; for (let day = 0; day < 480; day++) { g.step(40); const level = g.state().levelFp; if (${condition}) break; last = level; } return g.state().tick; })()`);
    // On the way up: a frame between two ticks shows a level between their two levels.
    // The mission starts after the year's flood, so the days are stepped until the next one rises.
    await stepUntil("day > 0 && level > last");
    const between = await call<number[]>(page, "[0, 0.5, 1].map((alpha) => { window.__devGame.render(alpha); return window.__devGame.stats().waterLevelSteps; })");
    const [from = 0, middle = 0, to = 0] = between;
    console.log(`  water level drawn at alpha 0, 0.5, 1 of one tick: ${between.map((value) => value.toFixed(5)).join(", ")}`);
    if (!(to > from) || Math.abs(middle - (from + to) / 2) > 1e-6) problems.push(`the water level is not interpolated between ticks: ${between.join(", ")}`);
    await stepUntil(`level === last && level > ${String(low.lowWaterLevel * 1024)}`);
    await page.evaluate("window.__devGame.step(200)");
    const high = await call<GameState>(page, "window.__devGame.state()");
    if (high.levelFp <= low.levelFp) problems.push(`the flood did not rise: level ${String(low.levelFp)} then ${String(high.levelFp)}`);
    ok = (await shoot(page, "game-flood")) && ok;
    const highStats = await call<Record<string, number>>(page, "window.__devGame.stats()");
    const uploads = (highStats["textureUploads"] ?? 0) - (lowStats["textureUploads"] ?? 0);
    const texels = (highStats["texelsUploaded"] ?? 0) - (lowStats["texelsUploaded"] ?? 0);
    const mapTexels = await call<number>(page, "window.__devGame.state().mapWidth * window.__devGame.state().mapHeight");
    console.log(`  ground texture while the water rose: ${String(uploads)} uploads, ${String(texels)} texels (${(texels / Math.max(1, uploads) / mapTexels * 100).toFixed(1)}% of the map per upload)`);
    if (uploads === 0) problems.push("the rising flood changed nothing in the ground texture");
    if (texels >= uploads * mapTexels) problems.push("every ground-texture upload sent the whole map: no dirty rectangles");

    // Low water again: the plain keeps the silt.
    await stepUntil(`level === ${String(low.lowWaterLevel * 1024)}`);
    await page.evaluate("window.__devGame.step(40)");
    ok = (await shoot(page, "game-after")) && ok;

    // The dev tool (?tool=house_lot) with real pointer events: hover shows the ghost with the
    // simulation's verdict, a click places the building through the command queue.
    const before = await call<GameState>(page, "window.__devGame.state()");
    // At the usual step and at every nearer one; the click below is made at the nearest.
    for (let zoomStep = 1; zoomStep < ZOOM_STEPS_PIXELS_PER_UNIT.length; zoomStep++) {
      await page.evaluate(`window.__devGame.setCamera({ x: 64, y: 38, zoomStep: ${String(zoomStep)}, headingDeg: 315 })`);
      await page.evaluate("window.__devGame.render()");
      const spot = await call<{ x: number; y: number }>(page, "window.__devGame.tileToClient(64, 38)");
      await page.mouse.move(spot.x, spot.y);
      const hover = await call<{ ghostShown: boolean; ghostReason: string }>(page, "window.__devGame.stats()");
      if (!hover.ghostShown || hover.ghostReason !== "") problems.push(`hover at zoom step ${String(zoomStep)}: expected an allowed ghost, got ${JSON.stringify({ shown: hover.ghostShown, reason: hover.ghostReason })}`);
    }
    await page.mouse.down();
    await page.mouse.up();
    await page.evaluate("window.__devGame.apply()");
    const placed = await call<{ occupant: number } | null>(page, "window.__devGame.tile(64, 38)");
    const after = await call<GameState>(page, "window.__devGame.state()");
    if (after.buildings !== before.buildings + 1 || !placed || placed.occupant < 0) problems.push("a click with the tool did not place a building");
    const blocked = await call<{ ghostShown: boolean; ghostReason: string }>(page, "(() => { window.__devGame.render(); return window.__devGame.stats(); })()");
    if (blocked.ghostReason === "") problems.push("the ghost over the lot just placed still says allowed: it was not re-checked after the change");

    // The temporary loop: at 30 ticks per tick time the tick counter runs by itself.
    await page.evaluate("window.__devGame.setSpeed(30)");
    await page.waitForFunction(`window.__devGame.state().tick >= ${String(after.tick + 60)} || window.__devGame.error`, undefined, { timeout: 60_000 });
    await page.evaluate("window.__devGame.setSpeed(0)");

    ok = (await rampShots(page, problems)) && ok;

    // Every role with its prop on plain ground: walkers with a load above, without one below, then the townspeople's errands.
    await page.evaluate("window.__devGame.setGhost(null)");
    for (const [name, zoomStep] of [["people-lineup", 4], ["people-lineup-default", 2], ["people-lineup-far", 0]] as const) {
      await page.evaluate(`window.__devGame.setLineUp(${JSON.stringify(LINE_UP_AT)}); window.__devGame.setCamera({ x: ${String(LINE_UP_AT.x)}, y: ${String(LINE_UP_AT.y + 1.5)}, zoomStep: ${String(zoomStep)}, headingDeg: 315 })`);
      ok = (await shoot(page, name)) && ok;
    }
    await page.evaluate("window.__devGame.setLineUp(null)");

    const end = await call<Record<string, number>>(page, "window.__devGame.stats()");
    console.log(`state hash checks ${String(end["hashChecks"])}, failed ${String(end["hashFailures"])}; thin-instance buffer set-ups ${String(end["thinInstanceSetBufferCalls"])}`);
    if ((end["hashChecks"] ?? 0) === 0) problems.push("the dev hash check did not run");
    if ((end["hashFailures"] ?? 0) !== 0) problems.push("the view changed simulation state (hash check)");
    const error = await call<string | null>(page, "window.__devGame.error");
    if (error !== null) problems.push(`page error: ${error}`);
    if (session.consoleErrors.length > 0) problems.push(`console errors: ${session.consoleErrors.join(" | ")}`);
    if (!ok) problems.push("a screenshot is blank");
  } finally {
    await session.close();
  }
  // The game itself with its interface, in windows from the narrowest to the widest.
  if (!args.has("url")) problems.push(...(await runLayoutShots(args)));
  // And in windows lower than 500 px: a phone held sideways.
  if (!args.has("url")) problems.push(...(await runTouchLayoutShots(args)));
  // And in windows narrower than 500 px, by touch: a phone held upright.
  if (!args.has("url")) problems.push(...(await runUprightShots(args)));
  // And the Almanac: its ways in, every section, the watch post's panel (see book.ts).
  if (!args.has("url")) problems.push(...(await runBookShots(args)));
  // The title before it, with its picture.
  if (!args.has("url")) problems.push(...(await runTitleWalk()));
  // And with a tool in hand: the map stays movable, the tray folds, and Herald cards fold into chips.
  if (!args.has("url")) problems.push(...(await runHandsFreeShots(args)));
  for (const problem of problems) {
    console.log(`PROBLEM ${problem}`);
  }
  console.log(problems.length === 0 ? "game view checks: PASS" : "game view checks: FAIL");
  return problems.length === 0;
}
