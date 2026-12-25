// `pnpm --filter @rc/settler save-cost [--residents 250] [--ticks 800]`
// What a save and the taking back of a clearing cost in a town of a given size, on this
// machine. The town is the settler's own, played by ordinary commands in the real core up to
// the first day with that many residents. Printed, per step, as the median and the worst of
// `ROUNDS` runs:
//
//   serialize   `Sim.serialize()`: the part of an autosave that holds the frame
//   seal start  what `sealEnvelope` does before it first waits (also inside the frame)
//   autosave    serialize, seal, write and read back, to a storage in memory: the whole save,
//               of which everything after the two lines above runs between frames
//   restore     `Sim.restore(doc)`: the town back at a moment
//   live again  restore and then `--ticks` steps: the worst case of taking a clearing back
//
// The numbers stand in the notes of `AUTOSAVE_TUNABLES.runningIntervalMs` (apps/game) and
// `TOOL_TUNABLES.undoClearingTicks`. A clock is used here and nowhere near the simulation.
import { parseArgs } from "node:util";
import { createMemoryStorage, createSaveService, detectCompression, sealEnvelope } from "@rc/save";
import type { RingSpec } from "@rc/save";
import { createSim } from "@rc/sim-core";
import type { Sim } from "@rc/sim-core";
import { createSettler } from "../settler";
import type { SettlerPort } from "../settler";
import { loadWorld } from "../world";

const SEED = 1;
const ROUNDS = 15;
const YEARS_TRIED = 10;

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { residents: { type: "string", default: "250" }, ticks: { type: "string", default: "800" } },
});
const wanted = Number(values.residents);
const ticks = Number(values.ticks);
const world = await loadWorld();
const { content, map, mission } = world.start;
const yearTicks = content.calendar.ticksPerDay * content.calendar.daysPerMonth * content.calendar.months.length;

function town(): Sim {
  const sim = createSim(content, map, mission, SEED);
  const settler = createSettler(content, mission, world.plan, SEED);
  const port: SettlerPort = {
    view: sim.view,
    give(command) {
      const receipt = sim.enqueue(command);
      return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
    },
  };
  while (sim.view.tick < YEARS_TRIED * yearTicks && sim.view.city().population < wanted) {
    if (sim.view.tick % content.calendar.ticksPerDay === 0) settler.decide(port);
    sim.step();
  }
  if (sim.view.city().population < wanted) throw new Error(`the settler's town did not reach ${String(wanted)} residents`);
  return sim;
}

const show = (name: string, times: number[]): void => {
  const sorted = [...times].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  console.log(`${name.padEnd(11)} median ${median.toFixed(2)} ms, worst ${(sorted[sorted.length - 1] ?? 0).toFixed(2)} ms`);
};

const sim = town();
const view = sim.view;
console.log(`town: ${String(view.city().population)} residents, ${String(view.buildings.count)} buildings, ${String(view.walkers.count)} walkers, tick ${String(view.tick)}`);
const stamp = () => {
  const { yearIndex, monthIndex, dayIndex } = view.date();
  return {
    gameVersion: "save-cost", createdAt: 0, slotKind: "auto" as const, calendar: { yearIndex, monthIndex, dayIndex },
    population: view.city().population, playtimeMs: 0, devCommandsUsed: view.devCommandsUsed, start: view.start, ui: {},
  };
};
const saves = createSaveService({ storage: createMemoryStorage(), compression: detectCompression(), mayWrite: () => true });
const ring: RingSpec = { prefix: "save-cost/auto/", size: 3 };

const serialize: number[] = [];
const sealStart: number[] = [];
const autosave: number[] = [];
const restore: number[] = [];
const liveAgain: number[] = [];
let bytes = 0;
for (let round = 0; round < ROUNDS; round++) {
  let from = performance.now();
  const doc = sim.serialize();
  serialize.push(performance.now() - from);

  from = performance.now();
  const sealing = sealEnvelope(doc, stamp());
  sealStart.push(performance.now() - from);
  const sealed = await sealing;
  if (!sealed.ok) throw new Error(sealed.reason);
  bytes = sealed.value.payload.byteLength;

  from = performance.now();
  const report = await saves.autosave(ring, sim.serialize(), stamp());
  autosave.push(performance.now() - from);
  if (!report.ok) throw new Error(report.reason);

  const hash = sim.hash();
  for (let i = 0; i < ticks; i++) sim.step();
  const later = sim.hash();
  from = performance.now();
  sim.restore(doc);
  restore.push(performance.now() - from);
  if (sim.hash() !== hash) throw new Error("the town did not come back as it was");
  for (let i = 0; i < ticks; i++) sim.step();
  liveAgain.push(performance.now() - from);
  if (sim.hash() !== later) throw new Error("the town did not live the same ticks again");
}
console.log(`payload: ${String(bytes)} bytes`);
show("serialize", serialize);
show("seal start", sealStart);
show("autosave", autosave);
show("restore", restore);
show(`live again`, liveAgain);
