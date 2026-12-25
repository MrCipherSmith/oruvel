// `pnpm --filter @rc/settler own-caravan-scenes --out <folder> [--seed 1]`
// Writes the saves that `pnpm shot --own-caravan` opens (decision D_naveth_caravan): towns of mission 2
// on which the caravan from Naveth calls.
//
//   own-coming.json    the first visit: the carter is a few steps from the granary, with the gift
//   own-hungry.json    a later visit, a few steps from the granary of a town whose bread is gone. Set by hand: the
//                      settler looks after its town too well, so all food is taken out of a town of its own and a
//                      month of hunger is counted
//   own-leaving.json   the last evening of a visit
//   own-bought.rcsave  a visit after a purchase, for `pnpm --filter @rc/save fixture mission-2 --from`
//
// All but the hungry town is played by ordinary commands in the real core, without developer commands.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { detectCompression, envelopeToFile, sealEnvelope } from "@rc/save";
import { createSim, loadSim } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { sceneWriter, type Kept } from "../sceneFile";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

/** Ticks before the moment at which a town is saved: two seconds at 1x and a little. */
const TICKS_BEFORE = 24;
const YEARS = 5;
/** Units bought in the town that becomes a fixture. */
const BOUGHT = 15;

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "1" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = await loadWorld("m02_clay_and_reed");
const { content, map, mission } = world.start;
const seed = Number(values.seed);
const write = sceneWriter(content, out);

/** The town with nothing left to eat anywhere, and hunger counted once. */
function starved(from: SaveDoc): SaveDoc {
  const doc = loadSim(content, from).serialize();
  const cells = doc.stores.stock;
  const food = (column: number): boolean => content.goods[column]?.category === "food";
  const kept = Array.from(cells.slots, (_, i) => i).filter((i) => !food(cells.columns[i] as number));
  cells.slots = Int32Array.from(kept, (i) => cells.slots[i] as number);
  cells.columns = Uint8Array.from(kept, (i) => cells.columns[i] as number);
  cells.values = Uint16Array.from(kept, (i) => cells.values[i] as number);
  doc.city.townStood = 1;
  doc.city.famineMonths = 1;
  return doc;
}

const sim = createSim(content, map, mission, seed);
const { view } = sim;
const settler = createSettler(content, mission, { ...world.plan, trade: "off" }, seed);
const found: { coming?: Kept | undefined; hungry?: Kept | undefined; leaving?: Kept | undefined; bought?: Kept | undefined } = {};
const now = (): Kept => ({ doc: sim.serialize(), population: view.city().population, calendar: view.date() });
let visits = 0;
/** The town every few ticks, the last few of them. */
let kept: Kept[] = [];
const ticks = YEARS * content.calendar.months.length * content.calendar.daysPerMonth * content.calendar.ticksPerDay;
for (let tick = 0; tick < ticks && (found.hungry === undefined || found.leaving === undefined); tick++) {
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
  if (here === null) kept = [];
  else if (view.tick % (TICKS_BEFORE / 2) === 0) kept = [...kept.slice(-2), now()];
  for (const event of sim.step().events) {
    if (event.kind === "visitorsArrived") {
      visits++;
      if (visits === 1) found.coming = kept[0];
      const offer = view.mission.visitors()?.offer;
      if ((offer?.ours ?? 0) >= BOUGHT * (offer?.buys[0]?.price ?? 0) && (offer?.buys[0]?.room ?? 0) >= BOUGHT) found.bought ??= now();
      // The visit of Sprout in the third year: far from a harvest, and a town that is rebuilt from its rings.
      if (visits === 3) found.hungry = kept[0] === undefined ? undefined : { ...kept[0], doc: starved(kept[0].doc) };
    }
    if (event.kind === "visitorsLeft" && event.reason === "time") found.leaving ??= kept[0];
  }
}
for (const name of ["coming", "hungry", "leaving"] as const) {
  const town = found[name];
  if (town === undefined) throw new Error(`seed ${String(seed)}: no town "${name}" in ${String(YEARS)} years`);
  const seen = loadSim(content, town.doc).view;
  const store = seen.buildings.slotOf(seen.mission.visitors()?.store ?? -1);
  console.log(`  ${JSON.stringify({ funds: seen.funds, famine: seen.trouble.famineMonths })}`);
  await write(`own-${name}`, town, { x: (seen.buildings.x[store] ?? 0) + 2, y: (seen.buildings.y[store] ?? 0) + 2 });
}

const { bought } = found;
if (bought === undefined) throw new Error(`seed ${String(seed)}: no visit to a town with rings and room`);
{
  const town = loadSim(content, bought.doc);
  town.enqueue({ kind: "tradeWithVisitors", sell: [], buy: [{ ware: "good", units: BOUGHT }] });
  const refused = town.applyCommands().rejected[0]?.reason;
  if (refused !== undefined) throw new Error(`the purchase for the fixture was refused: ${refused}`);
  const packed = await sealEnvelope(town.serialize(), {
    gameVersion: "scene", createdAt: 0, slotKind: "auto", calendar: bought.calendar, population: bought.population, playtimeMs: 0, devCommandsUsed: false, start: town.view.start,
  }, { compression: detectCompression() });
  if (!packed.ok) throw new Error(`${packed.reason}: ${packed.detail}`);
  const file = envelopeToFile(packed.value);
  if (!file.ok) throw new Error(`${file.reason}: ${file.detail}`);
  writeFileSync(resolve(out, "own-bought.rcsave"), file.value);
}
