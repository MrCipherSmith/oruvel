// `pnpm --filter @rc/settler caravan-scenes --out <folder> [--seed 2]`
// Writes the saves that `pnpm shot --caravan` opens (decision D_visiting_caravan), because the
// first caravan comes only after the second harvest and stays for two months:
//
//   caravan-coming.json   the drover is a few steps from the granary: they stand there in two seconds
//   caravan-rich.json     they stand by the granary of a town with grain to spare and rings to spend
//   caravan-leaving.json  their last evening: they leave in two seconds
//
// Played by ordinary commands in the real core, without developer commands: the shipped plan,
// played on after the victory, that lets the caravan come and go.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { createSim, loadSim, quoteDeal } from "@rc/sim-core";
import { planVariant } from "../plan";
import { sceneWriter, type Kept } from "../sceneFile";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

/** Ticks before the moment at which a town is saved: two seconds at 1x and a little. */
const TICKS_BEFORE = 24;
/** Years in which each of the three must have come. */
const YEARS = 8;
/** What makes a town the rich one: grain beyond the reserve, and rings for a donkey and some jars. */
const SPARE_UNITS = 30;
const RINGS = 130;

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "2" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = await loadWorld();
const { content, map, mission } = world.start;
const seed = Number(values.seed);
const write = sceneWriter(content, out);

const sim = createSim(content, map, mission, seed);
const { view } = sim;
const settler = createSettler(content, mission, { ...planVariant(world.plan, "shipped"), trade: "off" }, seed);
const found: { coming?: Kept | undefined; rich?: Kept | undefined; leaving?: Kept | undefined } = {};
/** The town every few ticks, the last few of them. */
let kept: Kept[] = [];
const ticks = YEARS * content.calendar.months.length * content.calendar.daysPerMonth * content.calendar.ticksPerDay;
for (let tick = 0; tick < ticks && (found.coming === undefined || found.rich === undefined || found.leaving === undefined); tick++) {
  if (view.tick % content.calendar.ticksPerDay === 0) {
    settler.decide({
      view,
      give(command) {
        const receipt = sim.enqueue(command);
        return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
      },
    });
  }
  const here = view.mission.visitors();
  if (here !== null && view.tick % (TICKS_BEFORE / 2) === 0) kept = [...kept.slice(-2), { doc: sim.serialize(), population: view.city().population, calendar: view.date() }];
  if (here === null) kept = [];
  for (const event of sim.step().events) {
    if (event.kind === "visitorsArrived") {
      found.coming ??= kept[0];
      const offer = view.mission.visitors()?.offer;
      if (offer !== null && offer !== undefined && offer.ours >= RINGS && offer.buys.every((ware) => ware.room > 0) && (quoteDeal(offer, [], []).sells[0]?.all ?? 0) >= SPARE_UNITS) {
        found.rich ??= { doc: sim.serialize(), population: view.city().population, calendar: view.date() };
      }
    }
    if (event.kind === "visitorsLeft" && event.reason === "time") found.leaving ??= kept[0];
  }
}
for (const name of ["coming", "rich", "leaving"] as const) {
  const town = found[name];
  if (town === undefined) throw new Error(`seed ${String(seed)}: no town "${name}" in ${String(YEARS)} years`);
  // The view opens on the granary they stand by.
  const seen = loadSim(content, town.doc).view;
  const store = seen.buildings.slotOf(seen.mission.visitors()?.store ?? -1);
  await write(`caravan-${name}`, town, { x: (seen.buildings.x[store] ?? 0) + 2, y: (seen.buildings.y[store] ?? 0) + 2 });
}
