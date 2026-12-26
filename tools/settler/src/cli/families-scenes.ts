// `pnpm --filter @rc/settler families-scenes --out <folder> [--seed 1]`
// Writes towns of mission 2 in which people may be born and grow old (decision D_families_and_ages), as the browser
// walks open them:
//
//   fam-offer.json     won and governed on: the offer stands, nobody has answered it
//   fam-born.json      the same town on the day after its first child was born, which has no name yet
//   fam-raised.json    the same town in the second spring after the yes, with children born and some who look for a home
//   fam-raised.rcsave  that town as a save, for `pnpm --filter @rc/save fixture families-mission-2 --from`
//
// Played by ordinary commands in the real core, without developer commands.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { detectCompression, envelopeToFile, sealEnvelope } from "@rc/save";
import { createSim } from "@rc/sim-core";
import type { Command, Sim } from "@rc/sim-core";
import { FAMILIES_IN, familiesWorld } from "../families";
import { sceneWriter, type Kept } from "../sceneFile";
import { createSettler } from "../settler";

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "1" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = await familiesWorld("offer");
const { content, map, mission } = world.start;
const seed = Number(values.seed);
const write = sceneWriter(content, out);
const { ticksPerDay, daysPerMonth, months } = content.calendar;
const YEAR = ticksPerDay * daysPerMonth * months.length;
/** Years until the town must be won, and from the yes to the second scene. */
const YEARS = 12;
const LATER = 1.5;

const sim = createSim(content, map, mission, seed);
const { view } = sim;
// The settler governs on after the victory and leaves the offer to this file.
const settler = createSettler(content, mission, { ...world.plan, raise: false }, seed);
const keep = (of: Sim): Kept => ({ doc: of.serialize(), population: of.view.city().population, calendar: of.view.date() });
const give = (command: Command): string | null => {
  const receipt = sim.enqueue(command);
  return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
};
const play = (until: () => boolean): void => {
  while (!until()) {
    if (view.tick % ticksPerDay === 0) settler.decide({ view, give });
    sim.step();
  }
};

play(() => view.families()?.stage === "open" || view.tick >= YEARS * YEAR);
play(() => view.tick % ticksPerDay === 1);
if (view.families()?.stage !== "open") throw new Error(`seed ${String(seed)}: ${FAMILIES_IN} was not won in ${String(YEARS)} years`);
await write("fam-offer", keep(sim));

const refused = give({ kind: "raiseFamilies" });
if (refused !== null) throw new Error(`the yes was refused: ${refused}`);
const end = view.tick + LATER * YEAR;
play(() => (view.families()?.first?.offered.length ?? 0) > 0);
play(() => view.tick % ticksPerDay === 1);
await write("fam-born", keep(sim));
play(() => view.tick >= end && (view.families()?.seekers ?? 0) > 0);
const raised = keep(sim);
await write("fam-raised", raised);
console.log(`  ${JSON.stringify(view.families())}`);
const packed = await sealEnvelope(raised.doc, {
  gameVersion: "scene", createdAt: 0, slotKind: "auto", calendar: raised.calendar, population: raised.population, playtimeMs: 0, devCommandsUsed: false, start: view.start,
}, { compression: detectCompression() });
if (!packed.ok) throw new Error(`${packed.reason}: ${packed.detail}`);
const file = envelopeToFile(packed.value);
if (!file.ok) throw new Error(`${file.reason}: ${file.detail}`);
writeFileSync(resolve(out, "fam-raised.rcsave"), file.value);
