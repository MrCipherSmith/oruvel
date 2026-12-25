// `pnpm --filter @rc/settler scenes --out <folder> [--only voice-year|signs]`
// Writes two saves that `pnpm shot --play` opens in the browser, because reaching them by
// playing would take the browser an hour. Both cities are played by ordinary commands in the
// real core, without developer commands:
//
//   fire.json     a small town that never got a watch post, on the first tick at which one
//                 house lies in rubble, another burns and a third carries the warning mark
//   victory.json  the settler's own town a few ticks before all goals hold
//
// With `--only voice-year` it writes one other save instead, for `pnpm shot --voice`:
//
//   voice-year.json  the settler's own town in its first year, a day before the river marker
//                    is read: a year from here holds the forecast, the turn of the year, the
//                    Council's rings, a whole flood and a harvest
//
// With `--only signs`, for `pnpm shot --signs`:
//
//   signs-idle.json    a young town with more places of work than hands, and a granary off the road
//   signs-danger.json  a town without a watch post on the first day a whole street carries the
//                      danger sign, before anything burns
//
// A file holds the save envelope as JSON, its payload in base64, and `tiles`: a tile of each
// building the pictures are about.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { sealEnvelope } from "@rc/save";
import { RUIN_RUBBLE, createSim } from "@rc/sim-core";
import type { Command, Sim } from "@rc/sim-core";
import { createSettler } from "../settler";
import type { SettlerPort } from "../settler";
import { loadWorld } from "../world";

const SEED = 1;
/** Ticks before the victory at which the city is saved: a few seconds at 1x. */
const TICKS_BEFORE_VICTORY = 60;
const SEEDS_TRIED = 40;

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, only: { type: "string" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
if (values.only !== undefined && values.only !== "voice-year" && values.only !== "signs") throw new Error(`--only knows "voice-year" and "signs", not "${values.only}"`);
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = await loadWorld();
const { content, map, mission } = world.start;
const yearTicks = content.calendar.ticksPerDay * content.calendar.daysPerMonth * content.calendar.months.length;

/** The town of the played session (tools/shots/src/play.ts) without its watch post. */
function townWithoutPost(seed: number): Sim {
  const sim = createSim(content, map, mission, seed);
  const path: number[] = [];
  for (let y = 0; y <= 8; y++) path.push(72, y);
  for (let x = 71; x >= 45; x--) path.push(x, 8);
  const commands: Command[] = [
    { kind: "placeRoad", road: "road_dirt", path },
    { kind: "placeBuilding", building: "granary", x: 50, y: 9 },
    { kind: "placeBuilding", building: "food_stall", x: 58, y: 7 },
    { kind: "placeBuilding", building: "well", x: 52, y: 5 },
    { kind: "placeLots", building: "house_lot", x0: 52, y0: 9, x1: 57, y1: 10 },
    { kind: "placeLots", building: "house_lot", x0: 50, y0: 6, x1: 57, y1: 7 },
    { kind: "placePlot", building: "flood_plot", x0: 41, y0: 7, x1: 44, y1: 10 },
  ];
  for (const command of commands) sim.enqueue(command);
  sim.applyCommands();
  return sim;
}

type Tiles = Record<string, { x: number; y: number }>;

function fireScene(): { sim: Sim; tiles: Tiles } {
  for (let seed = SEED; seed < SEED + SEEDS_TRIED; seed++) {
    const sim = townWithoutPost(seed);
    const { buildings } = sim.view;
    for (let tick = 0; tick < 6 * yearTicks; tick++) {
      sim.step();
      const tiles: Tiles = {};
      for (let slot = 0; slot < buildings.slots; slot++) {
        if (buildings.alive[slot] !== 1) continue;
        const at = { x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0 };
        if (buildings.ruin[slot] === RUIN_RUBBLE) tiles["rubble"] = at;
        // A fire with days left, so that the page has time to show it.
        else if ((buildings.burnDays[slot] ?? 0) >= 4) tiles["burning"] = at;
        else if (buildings.fireMarked(slot)) tiles["marked"] = at;
      }
      if (Object.keys(tiles).length === 3) return { sim, tiles };
    }
  }
  throw new Error("no town with rubble, a fire and a warning mark at once");
}

/** What the signs over buildings say of a town: tiles of a building with each sign, and how many carry it. */
function signsOf(sim: Sim): { tiles: Tiles; idle: number; marked: number } {
  const { buildings } = sim.view;
  const tiles: Tiles = {};
  let idle = 0;
  let marked = 0;
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] !== 1) continue;
    const at = { x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0 };
    const report = buildings.report(slot);
    if (report === "report.noRoad") tiles["noRoad"] = at;
    if (report === "report.noWorkers") {
      idle++;
      tiles["idle"] = at;
    }
    if (buildings.fireMarked(slot) && (buildings.residents[slot] ?? 0) > 0) {
      marked++;
      tiles["marked"] = at;
    }
  }
  return { tiles, idle, marked };
}

/** The same town with posts nobody has the hands for and a granary off the road, on the first day it has people and still many idle places. */
function idleScene(): { sim: Sim; tiles: Tiles } {
  const sim = townWithoutPost(SEED);
  for (const [x = 0, y = 0] of [[60, 7], [62, 7], [64, 7], [60, 9]]) sim.enqueue({ kind: "placeBuilding", building: "watch_post", x, y });
  sim.enqueue({ kind: "placeBuilding", building: "granary", x: 62, y: 13 });
  const { rejected } = sim.applyCommands();
  if (rejected.length > 0) throw new Error(`the town without hands: ${rejected.map((entry) => entry.reason).join(", ")}`);
  for (let tick = 0; tick < yearTicks; tick++) {
    sim.step();
    if (sim.view.tick % content.calendar.ticksPerDay !== 0 || sim.view.city().workforce === 0) continue;
    const { tiles, idle } = signsOf(sim);
    if (idle >= 4 && tiles["noRoad"] !== undefined) return { sim, tiles };
  }
  throw new Error("no town with many buildings without hands");
}

/** The town without a watch post on the first day a street is in danger and nothing burns or burnt. */
function dangerScene(): { sim: Sim; tiles: Tiles } {
  for (let seed = SEED; seed < SEED + SEEDS_TRIED; seed++) {
    const sim = townWithoutPost(seed);
    for (let tick = 0; tick < 4 * yearTicks; tick++) {
      if (sim.step().events.some((event) => event.kind === "fireStarted")) break;
      if (sim.view.tick % content.calendar.ticksPerDay !== 0) continue;
      const { tiles, marked } = signsOf(sim);
      if (marked >= 5) return { sim, tiles };
    }
  }
  throw new Error("no town with a street in danger");
}

/** The settler's own town, played up to a tick or to its victory. */
function play(untilTick: number): { sim: Sim; won: boolean } {
  const sim = createSim(content, map, mission, SEED);
  const settler = createSettler(content, mission, world.plan, SEED);
  const port: SettlerPort = {
    view: sim.view,
    give(command) {
      const receipt = sim.enqueue(command);
      return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
    },
  };
  while (sim.view.tick < untilTick) {
    if (sim.view.tick % content.calendar.ticksPerDay === 0) settler.decide(port);
    if (sim.step().events.some((event) => event.kind === "missionWon")) return { sim, won: true };
  }
  return { sim, won: false };
}

function victoryScene(): Sim {
  const first = play(8 * yearTicks);
  if (!first.won) throw new Error("the settler did not win");
  return play(first.sim.view.tick - TICKS_BEFORE_VICTORY).sim;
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

if (values.only === "voice-year") {
  const { ticksPerDay, daysPerMonth } = content.calendar;
  await write("voice-year", play(yearTicks - (daysPerMonth + 1) * ticksPerDay).sim, {}, { centreX: 60, centreY: 18, zoomStep: 2 });
} else if (values.only === "signs") {
  // Zoom steps of a save are counted from the nearest: 3 is the default one.
  const camera = { centreX: 57, centreY: 9, zoomStep: 3 };
  const idle = idleScene();
  await write("signs-idle", idle.sim, idle.tiles, camera);
  const danger = dangerScene();
  await write("signs-danger", danger.sim, danger.tiles, camera);
} else {
  const fire = fireScene();
  await write("fire", fire.sim, fire.tiles, { centreX: 54, centreY: 8, zoomStep: 2 });
  await write("victory", victoryScene(), {}, { centreX: 60, centreY: 18, zoomStep: 2 });
}
