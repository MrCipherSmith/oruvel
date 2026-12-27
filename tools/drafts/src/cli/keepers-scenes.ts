// `pnpm --filter @rc/drafts keepers-scenes --out <folder> [--seed 1] [--year 6]`
// Writes towns of the trial with Keepers (draft.ts, KEEPERS_TRIAL) as `pnpm shot --keepers` opens them. A settler plays one town
// by ordinary commands; from the days it passes the scenes are taken, and where a scene needs a year that a good steward does not
// have, the numbers of the Keeper and what lies in the shrines are changed in the document (settler, keeperDoc.ts):
//
//   keep-page      a day in Kesti's months: both Keepers have asked before
//   keep-notice    the last day before Ummelu's notice, with nothing gathered and nobody visited
//   keep-tied      the last day before Ummelu's day, with everything done and two cords
//   keep-loosened  the same day, with nothing done and three cords
//   keep-silenced  the same with one cord
//   keep-hands     half a month before Kesti's months, with worship last in the order of work
//   keep-purse     the day of keep-page with rings enough for a feast
//   keep-feast     the last tick before the procession of Ummelu sets out, on the day of keep-page and the days of preparation after it
//   keep-first     the young town: a shrine may come, and none stands
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { SIGN_KINDS } from "@rc/content";
import { createSettler, sceneWriter, setNumber, setStock, wayPlan } from "@rc/settler";
import { createSim, loadSim } from "@rc/sim-core";
import type { Command, SaveDoc } from "@rc/sim-core";
import { KEEPERS_TRIAL, readDraft } from "../draft";
import { worldOf } from "../world";

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "1" }, year: { type: "string", default: "6" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = worldOf(readDraft(KEEPERS_TRIAL));
const { content, map, mission } = world.start;
const { ticksPerDay, daysPerMonth, months } = content.calendar;
const month = (id: string): number => months.findIndex((one) => one.id === id);
const [UMMELU, KESTI] = [0, 1];
const YEAR = Number(values.year);

const sim = createSim(content, map, mission, Number(values.seed));
const { view } = sim;
const settler = createSettler(content, mission, wayPlan(world.plan, "steady"), Number(values.seed));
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
/** Plays to the last tick of this day (from 1) of the month in the calendar year `YEAR`. */
const playTo = (id: string, day: number): void => {
  play(() => {
    const at = view.date();
    return at.yearIndex + 1 >= YEAR && at.monthIndex === month(id) && at.dayIndex + 1 === day && (view.tick + 1) % ticksPerDay === 0;
  });
};
const write = sceneWriter(content, out);
/** What the core says of the Keepers in each scene: the walk compares the page with it. */
const told: Record<string, unknown> = {};
const keep = async (name: string, doc: SaveDoc): Promise<void> => {
  const { view: seen } = loadSim(content, doc);
  // A shrine of Ummelu in the middle of the view, where the town has one.
  let look: { x: number; y: number } | undefined;
  for (let slot = 0; slot < seen.buildings.slots && look === undefined; slot++) {
    if (seen.buildings.alive[slot] === 1 && content.buildings[seen.buildings.kind[slot] ?? -1]?.service === content.keepers?.keepers[UMMELU]?.service) look = { x: (seen.buildings.x[slot] ?? 0) + (seen.buildings.w[slot] ?? 1) / 2, y: (seen.buildings.y[slot] ?? 0) + (seen.buildings.h[slot] ?? 1) / 2 };
  }
  await write(name, { doc, population: seen.city().population, calendar: seen.date() }, look);
  told[name] = seen.mission.keepers().map((one) => ({ ...one, id: content.keepers?.keepers[one.keeper]?.id }));
  for (const { keeper, bond, shrines, manned, now, offering, next } of seen.mission.keepers()) {
    console.log(`  ${String(content.keepers?.keepers[keeper]?.id)}: ${String(bond)} cords, shrines ${String(manned)}/${String(shrines)}, visited ${String(now.served)}/${String(now.all)}, offering ${String(offering.held)}/${String(offering.amount)} ${offering.wait}, day ${JSON.stringify(next)}`);
  }
};
/** The same town with the year of a Keeper made good or bad. */
const yearOf = (keeper: number, bond: number, good: boolean): SaveDoc => {
  const doc = sim.serialize();
  const { keepers } = doc.systems;
  setNumber(keepers, "bond", bond, keeper);
  setNumber(keepers, "all", 100_000, keeper);
  setNumber(keepers, "served", good ? 80_000 : 0, keeper);
  setNumber(keepers, "gatherOff", good ? 0 : 1, keeper);
  const def = content.keepers?.keepers[keeper];
  if (def === undefined) throw new Error("the trial has lost a Keeper");
  for (let slot = 0; slot < view.buildings.slots; slot++) {
    if (view.buildings.alive[slot] === 1 && content.buildings[view.buildings.kind[slot] ?? -1]?.service === def.service) setStock(doc, slot, def.offering, good ? (content.keepers?.offering.box ?? 0) : 0);
  }
  return doc;
};

// The town before its first shrine is another steward's, who never thinks of one.
{
  const plain = createSim(content, map, mission, Number(values.seed));
  const steward = createSettler(content, mission, wayPlan(world.plan, "without"), Number(values.seed));
  const ask = (command: Command): string | null => {
    const receipt = plain.enqueue(command);
    return receipt.queued ? (plain.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
  };
  while (plain.view.city().population < 420 || plain.view.funds < 400 || (plain.view.tick + 1) % ticksPerDay !== 0) {
    if (plain.view.tick % ticksPerDay === 0) steward.decide({ view: plain.view, give: ask });
    plain.step();
  }
  await keep("keep-first", plain.serialize());
}
playTo("ebb", 12);
const orders = sim.serialize();
playTo("stalk", 10);
await keep("keep-page", sim.serialize());
// The same town after its steward has ordered a feast (D_keepers_feast).
{
  const rich = sim.serialize();
  rich.city.funds = 600;
  await keep("keep-purse", rich);
  const feasting = loadSim(content, rich);
  const ask = feasting.enqueue({ kind: "holdFeast", keeper: "ummelu" });
  const refused = ask.queued ? feasting.applyCommands().rejected[0]?.reason : ask.reason;
  if (refused !== undefined) throw new Error(`the feast was refused: ${refused}`);
  const day = feasting.view.mission.keepers()[UMMELU]?.feast.day ?? 0;
  while (feasting.view.tick < day * ticksPerDay - 1) feasting.step();
  await keep("keep-feast", feasting.serialize());
}
// Kesti's months again, with the shrines behind all other work.
const late = loadSim(content, orders);
const last = content.labour.sectors.map(({ id }) => id);
const queued = late.enqueue({ kind: "setSectorOrder", order: [...last.filter((id) => id !== "worship"), "worship"] });
if (!queued.queued) throw new Error(`the order of work was refused: ${queued.reason}`);
late.applyCommands();
await keep("keep-hands", late.serialize());

// Ummelu's notice comes with the first tick of its last month, its day with the first tick after it.
const seasonEnd = month("ebb");
play(() => {
  const at = view.date();
  return at.yearIndex + 1 > YEAR && at.monthIndex === seasonEnd - 1 && at.dayIndex === daysPerMonth - 1 && (view.tick + 1) % ticksPerDay === 0;
});
await keep("keep-notice", yearOf(UMMELU, 3, false));
play(() => {
  const at = view.date();
  return at.monthIndex === seasonEnd && at.dayIndex === daysPerMonth - 1 && (view.tick + 1) % ticksPerDay === 0;
});
await keep("keep-tied", yearOf(UMMELU, 2, true));
await keep("keep-loosened", yearOf(UMMELU, 3, false));
const silent = yearOf(UMMELU, 1, false);
setNumber(silent.systems.keepers, "bond", 3, KESTI);
await keep("keep-silenced", silent);
writeFileSync(resolve(out, "keep-facts.json"), JSON.stringify({ towns: told, signs: SIGN_KINDS }, null, 1));
