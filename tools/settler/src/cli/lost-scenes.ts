// `pnpm --filter @rc/settler lost-scenes --out <folder> [--seed 2]`
// Writes the three saves that `pnpm shot --lost` opens, because losing a town by playing takes
// years of its life: one town of the scripted settler without a watch post, its rubble left
// lying, a few ticks before each of the last three stages is told (decision D_town_lost).
//
//   lost-few.json    before the month's end at which hardly anyone is left
//   lost-last.json   before the last month begins
//   lost-end.json    before the town is lost
//
// The town is played by ordinary commands in the real core, without developer commands. A
// file holds what those of `scenes` hold. `annals.json` is the town's whole story in rows, for
// the test of the story (apps/game/src/lost).
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { sealEnvelope } from "@rc/save";
import { ANNAL_FIELDS, createSim } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { planVariant } from "../plan";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

/** Ticks before the month's turn at which a town is saved: two seconds at 1x. */
const TICKS_BEFORE = 20;
const YEARS = 10;

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "2" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = await loadWorld();
const { content, map, mission } = world.start;
const seed = Number(values.seed);
const ticksPerMonth = content.calendar.ticksPerDay * content.calendar.daysPerMonth;
const sim = createSim(content, map, mission, seed);
const { view } = sim;
const settler = createSettler(content, mission, planVariant(world.plan, "no-post", false), seed);

interface Kept { readonly doc: SaveDoc; readonly population: number; readonly calendar: { readonly yearIndex: number; readonly monthIndex: number; readonly dayIndex: number } }
async function write(name: string, kept: Kept): Promise<void> {
  const houses: { x: number; y: number }[] = [];
  for (let slot = 0; slot < view.buildings.slots; slot++) {
    if (view.buildings.alive[slot] === 1 && content.buildings[view.buildings.kind[slot] ?? -1]?.role === "house") houses.push({ x: view.buildings.x[slot] ?? 0, y: view.buildings.y[slot] ?? 0 });
  }
  const mean = (axis: "x" | "y"): number => Math.round(houses.reduce((sum, at) => sum + at[axis], 0) / Math.max(1, houses.length));
  const sealed = await sealEnvelope(kept.doc, {
    gameVersion: "scene", createdAt: 0, slotKind: "auto", calendar: kept.calendar, population: kept.population, playtimeMs: 0, devCommandsUsed: false, start: view.start,
    ui: { camera: { centreX: mean("x") + 6, centreY: mean("y") + 3, zoomStep: 1, heading: 3 } },
  });
  if (!sealed.ok) throw new Error(`${sealed.reason}: ${sealed.detail}`);
  const { payload, ...envelope } = sealed.value;
  writeFileSync(resolve(out, `${name}.json`), JSON.stringify({ tiles: {}, envelope, payload: Buffer.from(payload).toString("base64") }));
  console.log(`${name}: ${String(kept.population)} people, year ${String(kept.calendar.yearIndex + 1)}, month ${String(kept.calendar.monthIndex + 1)}, day ${String(kept.calendar.dayIndex + 1)}`);
}

let kept: Kept | null = null;
const wanted = new Map<string, Kept>();
for (let tick = 0; tick < YEARS * content.calendar.months.length * ticksPerMonth && view.mission.status !== "lost"; tick++) {
  // Whoever won stays to govern, as the player of the example did.
  if (view.mission.status === "won") {
    sim.enqueue({ kind: "continueMission", choice: "stayAndGovern" });
    sim.applyCommands();
  }
  if (view.tick % content.calendar.ticksPerDay === 0) {
    settler.decide({
      view,
      give(command) {
        const receipt = sim.enqueue(command);
        return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
      },
    });
  }
  if ((view.tick + TICKS_BEFORE) % ticksPerMonth === 0) kept = { doc: sim.serialize(), population: view.city().population, calendar: view.date() };
  for (const event of sim.step().events) {
    if (event.kind !== "townFew" || kept === null) continue;
    if (event.months === 1) wanted.set("lost-few", kept);
    if (event.monthsLeft === 1) wanted.set("lost-last", kept);
    if (event.monthsLeft === 0 && event.months > 0) wanted.set("lost-end", kept);
  }
}
if (view.mission.status !== "lost" || wanted.size !== 3) throw new Error(`seed ${String(seed)}: the town was not lost`);
for (const [name, at] of wanted) await write(name, at);
const rows = view.annals();
writeFileSync(resolve(out, "annals.json"), JSON.stringify({ fields: ANNAL_FIELDS, wonTick: view.mission.wonTick, rows: rows.map((row) => ANNAL_FIELDS.map((field) => row[field])) }));
