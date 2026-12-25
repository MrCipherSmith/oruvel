// `pnpm --filter @rc/settler round1-scenes --out <folder>`
// Writes the saves that `pnpm shot --round1` opens in the browser: the states in which the
// fixes of browser round 1 (docs/playtest/browser-round-1/) can be seen. Each city is made by
// ordinary commands in the real core and stepped by the real rules; no developer command.
//
//   r1-fire.json     a small town that never got a watch post, on the tick before a fire
//                    starts: some days later it has rubble, a fire and a warning mark at once
//                    (the Herald's fire cards, the guide asking for a post)
//   r1-debt.json     the same town on its first day with 40 rings in the purse: the next
//                    building is bought on debt. The purse is the one thing not played for:
//                    the mission is started with as many rings as this town costs, plus 40
//   r1-plot.json     the evening builder's first plot (D-1) on the day it was laid: green
//                    plain that a Fair flood does not reach, in a town of nobody
//   r1-dryplot.json  the same plot a few seconds before the first flood has gone
//
// A file holds the save envelope as JSON, its payload in base64, and `tiles`.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { sealEnvelope } from "@rc/save";
import { RUIN_RUBBLE, createSim } from "@rc/sim-core";
import type { Command, Sim } from "@rc/sim-core";
import { loadWorld } from "../world";

const SEEDS_TRIED = 40;
/** Rings left in the purse of the debt scene. */
const PURSE_LEFT = 40;
/** Ticks before "the water has gone" at which the dry-plot scene is saved: some seconds at 1x. */
const TICKS_BEFORE_LOW_WATER = 50;
/** One height step of the water level in the view's fixed-point unit (as in apps/game/src/herald/watch.ts). */
const LEVEL_ONE = 1024;

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const { content, map, mission } = (await loadWorld()).start;
const yearTicks = content.calendar.ticksPerDay * content.calendar.daysPerMonth * content.calendar.months.length;

type Tiles = Record<string, { x: number; y: number }>;

function give(sim: Sim, commands: readonly Command[]): void {
  for (const command of commands) sim.enqueue(command);
  const refused = sim.applyCommands().rejected[0];
  if (refused !== undefined) throw new Error(`a scene's command was refused: ${refused.reason}`);
}

/** The town of the played session (tools/shots/src/play.ts) without its watch post. */
function townWithoutPost(seed: number, def: typeof mission = mission): Sim {
  const sim = createSim(content, map, def, seed);
  const path: number[] = [];
  for (let y = 0; y <= 8; y++) path.push(72, y);
  for (let x = 71; x >= 45; x--) path.push(x, 8);
  give(sim, [
    { kind: "placeRoad", road: "road_dirt", path },
    { kind: "placeBuilding", building: "granary", x: 50, y: 9 },
    { kind: "placeBuilding", building: "food_stall", x: 58, y: 7 },
    { kind: "placeBuilding", building: "well", x: 52, y: 5 },
    { kind: "placeLots", building: "house_lot", x0: 52, y0: 9, x1: 57, y1: 10 },
    { kind: "placeLots", building: "house_lot", x0: 50, y0: 6, x1: 57, y1: 7 },
    { kind: "placePlot", building: "flood_plot", x0: 41, y0: 7, x1: 44, y1: 10 },
  ]);
  return sim;
}

/**
 * The Herald tells of a fire and of rubble when the core reports them, so the save is taken
 * on the tick before a fire starts whose building burns down while another one burns (the
 * fire leapt, or a second one started) and a third shows the warning mark: a player who
 * opens it sees the fire start, and some game days later has the cards of a fire and of
 * rubble side by side.
 */
function fireScene(): { sim: Sim; tiles: Tiles } {
  for (let seed = 1; seed <= SEEDS_TRIED; seed++) {
    const sim = townWithoutPost(seed);
    const { buildings } = sim.view;
    /** Steps played before the step in which each burning building caught fire, by the building's id. */
    const caught = new Map<number, number>();
    for (let tick = 0; tick < 6 * yearTicks; tick++) {
      let fell = -1;
      for (const event of sim.step().events) {
        if (event.kind === "fireStarted") caught.set(event.id, tick);
        else if (event.kind === "buildingBurnt") fell = caught.get(event.previous) ?? -1;
      }
      if (fell < 0) continue;
      const tiles: Tiles = {};
      for (let slot = 0; slot < buildings.slots; slot++) {
        if (buildings.alive[slot] !== 1) continue;
        const at = { x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0 };
        if (buildings.ruin[slot] === RUIN_RUBBLE) tiles["rubble"] = at;
        else if ((buildings.burnDays[slot] ?? 0) > 0) tiles["burning"] = at;
        else if (buildings.fireMarked(slot)) tiles["marked"] = at;
      }
      if (Object.keys(tiles).length !== 3) continue;
      // The same town again, up to the tick before that fire started.
      const before = townWithoutPost(seed);
      for (let step = 0; step < fell; step++) before.step();
      return { sim: before, tiles };
    }
  }
  throw new Error("no town in which a building burns down while another burns and a third is marked");
}

function debtScene(): Sim {
  const spent = mission.startFunds - townWithoutPost(1).view.funds;
  return townWithoutPost(1, { ...mission, startFunds: spent + PURSE_LEFT });
}

/** The evening builder's roads and first plot (D-1), laid on the first day. */
function plotTown(): Sim {
  const sim = createSim(content, map, mission, 1);
  const first: number[] = [];
  for (let y = 32; y <= 44; y++) first.push(50, y);
  const second: number[] = [];
  for (let x = 49; x >= 42; x--) second.push(x, 38);
  give(sim, [
    { kind: "placeRoad", road: "road_dirt", path: first },
    { kind: "placeRoad", road: "road_dirt", path: second },
    { kind: "placePlot", building: "flood_plot", x0: 40, y0: 34, x1: 45, y1: 37 },
  ]);
  return sim;
}

function dryPlotScene(): Sim {
  const low = (sim: Sim): boolean => sim.view.flood.levelFp <= sim.view.flood.lowWaterLevel * LEVEL_ONE;
  const probe = plotTown();
  let gone = -1;
  for (let up = false; probe.view.tick < 2 * yearTicks && gone < 0; ) {
    probe.step();
    if (!low(probe)) up = true;
    else if (up) gone = probe.view.tick;
  }
  if (gone < 0) throw new Error("no flood came and went");
  if (probe.view.plot(0)?.floodReachPermille !== 0) throw new Error("the first flood reached the plot of this scene");
  const sim = plotTown();
  while (sim.view.tick < gone - TICKS_BEFORE_LOW_WATER) sim.step();
  return sim;
}

async function write(name: string, sim: Sim, tiles: Tiles, camera: { centreX: number; centreY: number; zoomStep: number }): Promise<void> {
  const { yearIndex, monthIndex, dayIndex } = sim.view.date();
  const sealed = await sealEnvelope(sim.serialize(), {
    gameVersion: "scene", createdAt: 0, slotKind: "auto", calendar: { yearIndex, monthIndex, dayIndex },
    population: sim.view.city().population, playtimeMs: 0, devCommandsUsed: sim.view.devCommandsUsed, start: sim.view.start,
    ui: { camera: { ...camera, heading: 3 } },
  });
  if (!sealed.ok) throw new Error(`${sealed.reason}: ${sealed.detail}`);
  const { payload, ...envelope } = sealed.value;
  writeFileSync(resolve(out, `${name}.json`), JSON.stringify({ tiles, envelope, payload: Buffer.from(payload).toString("base64") }));
  console.log(`${name}: tick ${String(sim.view.tick)}, ${String(sim.view.city().population)} people, ${String(sim.view.funds)} rings`);
}

const fire = fireScene();
await write("r1-fire", fire.sim, fire.tiles, { centreX: 54, centreY: 8, zoomStep: 2 });
await write("r1-debt", debtScene(), { free: { x: 60, y: 9 } }, { centreX: 54, centreY: 8, zoomStep: 2 });
await write("r1-plot", plotTown(), { plot: { x: 42, y: 35 }, ghost: { x: 43, y: 40 } }, { centreX: 43, centreY: 37, zoomStep: 2 });
await write("r1-dryplot", dryPlotScene(), { plot: { x: 42, y: 35 } }, { centreX: 43, centreY: 37, zoomStep: 2 });
