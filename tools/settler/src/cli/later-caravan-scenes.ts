// `pnpm --filter @rc/settler later-caravan-scenes --out <folder> [--seed 2]`
// Writes the saves that `pnpm shot --later-caravan` opens (decision D_soku_bend_caravan): finished towns of
// mission 1, on which the caravan from Soku Bend calls.
//
//   later-won.json        the letter of the victory lies open
//   later-moved-on.json   the same town a day later: its steward has moved on
//   later-coming.json     governed on, with the caravan admitted: the carter is a few steps from the granary
//   later-standing.json   a visit to a town with barley to spare
//   later-leaving.json    the last evening of a visit
//   later-traded.rcsave   a visit after a deal, for `pnpm --filter @rc/save fixture naveth-visited --from`
//
// Played by ordinary commands in the real core, without developer commands: the shipped plan, governed on after the victory.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { detectCompression, envelopeToFile, sealEnvelope } from "@rc/save";
import { createSim, loadSim, quoteDeal } from "@rc/sim-core";
import type { Command, Sim } from "@rc/sim-core";
import { planVariant } from "../plan";
import { sceneWriter, type Kept } from "../sceneFile";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

const LATER = "m02_clay_and_reed";
const CARTER = "soku_carter";
/** Ticks before the moment at which a town is saved: two seconds at 1x and a little. */
const TICKS_BEFORE = 24;
const YEARS = 10;
/** What makes a town the one to trade with: barley beyond the reserve, and rings for some pottery. */
const SPARE_UNITS = 30;
const RINGS = 60;
/** What the town that becomes a fixture sells and buys. */
const DEAL: Command = { kind: "tradeWithVisitors", sell: [{ good: "barley", units: 20 }], buy: [{ ware: "treat", units: 2 }] };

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
const settler = createSettler(content, mission, { ...planVariant(world.plan, "shipped"), trade: "off", admit: LATER }, seed);
const keep = (of: Sim): Kept => ({ doc: of.serialize(), population: of.view.city().population, calendar: of.view.date() });
const names = ["won", "moved-on", "coming", "standing", "leaving"] as const;
const found: Partial<Record<(typeof names)[number], Kept | undefined>> = {};
/** The town every few ticks, the last few of them. */
let kept: Kept[] = [];
const { ticksPerDay, daysPerMonth, months } = content.calendar;
const ticks = YEARS * months.length * daysPerMonth * ticksPerDay;
for (let tick = 0; tick < ticks && names.some((name) => found[name] === undefined); tick++) {
  if (found.won === undefined && view.mission.status === "won") {
    found.won = keep(sim);
    const left = loadSim(content, found.won.doc);
    left.enqueue({ kind: "continueMission", choice: "moveOn" });
    for (let i = 0; i < ticksPerDay; i++) left.step();
    found["moved-on"] = keep(left);
  }
  if (view.tick % ticksPerDay === 0) {
    settler.decide({
      view,
      give(command) {
        const receipt = sim.enqueue(command);
        return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
      },
    });
  }
  const theirs = view.mission.visitors() !== null && content.walkers.kinds[view.mission.caller()]?.id === CARTER;
  if (!theirs) kept = [];
  else if (view.tick % (TICKS_BEFORE / 2) === 0) kept = [...kept.slice(-2), keep(sim)];
  for (const event of sim.step().events) {
    if (!theirs) continue;
    if (event.kind === "visitorsArrived") {
      found.coming ??= kept[0];
      const offer = view.mission.visitors()?.offer;
      if (offer != null && offer.ours >= RINGS && offer.buys.every((ware) => ware.room > 0) && (quoteDeal(offer, [], []).sells[0]?.all ?? 0) >= SPARE_UNITS) found.standing ??= keep(sim);
    }
    if (event.kind === "visitorsLeft" && event.reason === "time") found.leaving ??= kept[0];
  }
}
for (const name of names) {
  const town = found[name];
  if (town === undefined) throw new Error(`seed ${String(seed)}: no town "${name}" in ${String(YEARS)} years`);
  // The view opens on the granary they stand by, or on the first one.
  const seen = loadSim(content, town.doc).view;
  const store = seen.mission.visitors() === null ? Array.from(seen.buildings.kind).findIndex((kind, slot) => seen.buildings.alive[slot] === 1 && content.buildings[kind]?.id === "granary") : seen.buildings.slotOf(seen.mission.visitors()?.store ?? -1);
  await write(`later-${name}`, town, { x: (seen.buildings.x[store] ?? 0) + 2, y: (seen.buildings.y[store] ?? 0) + 2 });
}

const { doc, calendar, population } = found.standing as Kept;
const town = loadSim(content, doc);
town.enqueue(DEAL);
const refused = town.applyCommands().rejected[0]?.reason;
if (refused !== undefined) throw new Error(`the deal for the fixture was refused: ${refused}`);
const packed = await sealEnvelope(town.serialize(), {
  gameVersion: "scene", createdAt: 0, slotKind: "auto", calendar, population, playtimeMs: 0, devCommandsUsed: false, start: town.view.start,
}, { compression: detectCompression() });
if (!packed.ok) throw new Error(`${packed.reason}: ${packed.detail}`);
const file = envelopeToFile(packed.value);
if (!file.ok) throw new Error(`${file.reason}: ${file.detail}`);
writeFileSync(resolve(out, "later-traded.rcsave"), file.value);
