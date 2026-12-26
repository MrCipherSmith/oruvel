// `pnpm --filter @rc/settler scenes2 --out <folder> [--seed 1] [--years 9]`
// Writes saves of mission 2 that the walks of `pnpm shot` and a played session open in the browser,
// because reaching them by playing takes hours. The settler plays one town by ordinary commands in the
// real core, without developer commands, and it is written down as it passes:
//
//   letter.json    the first tick, nothing built
//   hamlet.json    a day after the first hands: before the first basket
//   basket.json    the day on which the first basket goes to a house
//   debt.json      a month after which the purse could not pay all wages (a town with too few lots)
//   order.json     the day Naveth asks for wares, before the answer
//   sending.json   a day on which part of an order is taken on and wares lie in the yard
//   families-eve, families   the evening before the ten families are announced, and the day of it
//   knots.json     a tied knot has come loose or slips
//   town.json      the first day on which every kind of building below stands
//   care.json      the same town on the last evening of a month, with walls about to show their wear,
//                  one house fallen in and two ill side by side. The one scene that is set by hand: the
//                  settler looks after his towns too well to get there. `tiles` has worn, fallen, sick.
//   victory.json   a day before the last goal is met
//
// The file format is that of scenes.ts; `tiles` has a building of each kind. Beside each lies the same
// town as an exported save (`.rcsave`), which the saves list and `pnpm --filter @rc/save fixture` take.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { detectCompression, envelopeToFile, sealEnvelope } from "@rc/save";
import { createSim, loadSim } from "@rc/sim-core";
import type { SaveDoc, Sim, SimEvent } from "@rc/sim-core";
import { createSettler } from "../settler";
import type { SettlerPort } from "../settler";
import { crownVariant } from "../plan";
import { loadWorld } from "../world";

const KINDS = ["reed_camp", "basket_weaver", "goods_yard", "trading_court", "steward_hall", "reckoner_office", "healer_hut", "carrier_station", "clay_pit", "kiln", "mender_yard"];

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "1" }, years: { type: "string", default: "9" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const { start, plan } = await loadWorld("m02_clay_and_reed");
const { content, map, mission } = start;
const { ticksPerDay, daysPerMonth, months } = content.calendar;
const seed = Number(values.seed);
/** The towns among which one is looked for whose purse stood at its floor when wages were due. */
const DEBT_SEEDS = 5;

/** The settler with a town of its own, one day's decisions at a time. */
function town(ofSeed: number, by = plan): { readonly sim: Sim; decide(): void } {
  const sim = createSim(content, map, mission, ofSeed);
  const settler = createSettler(content, mission, by, ofSeed);
  const port: SettlerPort = {
    view: sim.view,
    give(command) {
      const receipt = sim.enqueue(command);
      return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
    },
  };
  return { sim, decide: () => { settler.decide(port); } };
}

type Tiles = Record<string, { x: number; y: number }>;
function standing(of: Sim): Tiles {
  const { buildings } = of.view;
  const tiles: Tiles = {};
  for (let slot = 0; slot < buildings.slots; slot++) {
    const id = content.buildings[buildings.kind[slot] ?? -1]?.id;
    if (buildings.alive[slot] === 1 && id !== undefined) tiles[id] ??= { x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0 };
  }
  return tiles;
}

async function write(name: string, town: Sim, more: Tiles = {}): Promise<void> {
  const tiles = { ...standing(town), ...more };
  const { buildings } = town.view;
  let x = 0;
  let y = 0;
  let homes = 0;
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] !== 1 || content.buildings[buildings.kind[slot] ?? -1]?.role !== "house") continue;
    x += buildings.x[slot] ?? 0;
    y += buildings.y[slot] ?? 0;
    homes++;
  }
  const entry = town.view.entryTile;
  const camera = homes === 0 ? { centreX: entry % map.width, centreY: Math.floor(entry / map.width) } : { centreX: Math.round(x / homes), centreY: Math.round(y / homes) };
  const { yearIndex, monthIndex, dayIndex } = town.view.date();
  const stamp = {
    gameVersion: "scene", createdAt: 0, slotKind: "auto" as const, calendar: { yearIndex, monthIndex, dayIndex },
    population: town.view.city().population, playtimeMs: 0, devCommandsUsed: town.view.devCommandsUsed, start: town.view.start,
    ui: { camera: { ...camera, zoomStep: 2, heading: 3 } },
  };
  const sealed = await sealEnvelope(town.serialize(), stamp);
  if (!sealed.ok) throw new Error(`${sealed.reason}: ${sealed.detail}`);
  const packed = await sealEnvelope(town.serialize(), stamp, { compression: detectCompression() });
  if (!packed.ok) throw new Error(`${packed.reason}: ${packed.detail}`);
  const file = envelopeToFile(packed.value);
  if (!file.ok) throw new Error(`${file.reason}: ${file.detail}`);
  writeFileSync(resolve(out, `${name}.rcsave`), file.value);
  const { payload, ...envelope } = sealed.value;
  writeFileSync(resolve(out, `${name}.json`), JSON.stringify({ tiles, envelope, payload: Buffer.from(payload).toString("base64") }));
  const city = town.view.city();
  console.log(`${name}: year ${String(yearIndex + 1)}, month ${String(monthIndex + 1)}, day ${String(dayIndex + 1)}, ${String(city.population)} people, ${String(city.funds)} rings, hands ${String(city.employed)} of ${String(city.workforce)}`);
}

/** The town of `from` with troubles of wear and sickness, played to the evening before a month ends. */
async function writeCare(from: SaveDoc): Promise<void> {
  const rules = content.townRisk;
  if (rules === null) return;
  // What is worn out comes down at the next check, and nothing else happens by chance.
  const sure = { ...content, townRisk: { ...rules, wear: { ...rules.wear, collapseChancePercent: 100 }, health: { ...rules.health, sickChancePercent: 0 } } };
  const month = ticksPerDay * daysPerMonth;
  const homes = (of: Sim): number[] => {
    const { buildings } = of.view;
    return Array.from({ length: buildings.slots }, (_, slot) => slot).filter((slot) => buildings.alive[slot] === 1 && (buildings.residents[slot] ?? 0) > 0);
  };
  const column = (doc: SaveDoc, name: string): { [slot: number]: number } => doc.buildings.columns[name] as unknown as { [slot: number]: number };
  const tileOf = (of: Sim, slot: number) => ({ x: of.view.buildings.x[slot] ?? 0, y: of.view.buildings.y[slot] ?? 0 });
  /** To the last evening of the month: the town's mender has no time left to mend what is set then. */
  const evening = (of: Sim): void => { while (of.view.tick % month !== month - ticksPerDay) of.step(); };
  const first = loadSim(content, from);
  evening(first);
  const lived = homes(first);
  /** The town two days later, with this house worn out on the last evening. */
  const wornOut = (slot: number): Sim => {
    const worn = first.serialize();
    column(worn, "wear")[slot] = content.risk.eventAt;
    const next = loadSim(sure, worn);
    for (let tick = 0; tick < 2 * ticksPerDay; tick++) next.step();
    return next;
  };
  // The house in the middle of the list, or the next one that no mender passes on that evening.
  const at = lived.length >> 1;
  const fallen = [...lived.slice(at), ...lived.slice(0, at)].find((slot) => wornOut(slot).view.buildings.rubbleFrom(slot) !== null);
  if (fallen === undefined) throw new Error("care: every worn house still stands");
  const falls = wornOut(fallen);
  const ruins = tileOf(first, fallen);
  evening(falls);
  const doc = falls.serialize();
  const now = homes(falls);
  // Two houses wall to wall, the farther from the fallen one the better.
  const { x, y, w, h } = falls.view.buildings;
  const touch = (a: number, b: number): boolean => a !== b && (x[a] ?? 0) <= (x[b] ?? 0) + (w[b] ?? 0) && (x[b] ?? 0) <= (x[a] ?? 0) + (w[a] ?? 0) && (y[a] ?? 0) <= (y[b] ?? 0) + (h[b] ?? 0) && (y[b] ?? 0) <= (y[a] ?? 0) + (h[a] ?? 0);
  const ill = now.find((slot) => now.some((other) => touch(slot, other))) ?? now[0] ?? 0;
  const beside = now.find((other) => touch(ill, other)) ?? ill;
  column(doc, "sickDays")[ill] = rules.health.sickDays - 6;
  column(doc, "sickDays")[beside] = rules.health.sickDays - 2;
  const old = now.filter((slot) => slot !== ill && slot !== beside).slice(-4);
  old.forEach((slot, i) => { column(doc, "wear")[slot] = content.risk.markerAt + (i === 0 ? 24 : i === 1 ? 6 : -1); });
  const set = loadSim(content, doc);
  await write("care", set, { worn: tileOf(set, old[0] ?? 0), fallen: ruins, sick: tileOf(set, ill) });
}

const { sim, decide } = town(seed);
const { view } = sim;
const written = new Set<string>();
const once = async (name: string, now: boolean): Promise<void> => {
  if (!now || written.has(name)) return;
  written.add(name);
  await write(name, sim);
};

await once("letter", true);
let before = sim.serialize();
let won = false;
const lastTick = Number(values.years) * months.length * daysPerMonth * ticksPerDay;
while (!won && view.tick < lastTick) {
  if (view.tick % ticksPerDay === 0) {
    const order = view.mission.order();
    const hall = view.treasury()?.lastMonth?.tax ?? 0;
    await once("hamlet", view.city().employed > 0);
    await once("order", order !== null && !order.answered);
    await once("sending", order !== null && order.answered && order.taken > 0 && order.sent < order.taken && view.mission.canSendOrder() === null);
    // The evening before as well: opened and let run, that town hears of the families while it is watched.
    if (view.mission.wave() !== null && !written.has("families")) await write("families-eve", loadSim(content, before));
    await once("families", view.mission.wave() !== null);
    await once("knots", view.mission.strands().some((strand) => strand.knots.some((knot) => knot.tied && knot.frayed)));
    const tiles = standing(sim);
    await once("town", hall > 0 && KINDS.every((id) => tiles[id] !== undefined));
    if (written.has("town") && !written.has("care")) {
      written.add("care");
      await writeCare(sim.serialize());
    }
    before = sim.serialize();
    decide();
  }
  const events: readonly SimEvent[] = sim.step().events;
  await once("basket", view.goodsBook().some((row) => row.usedNow > 0 && content.goods[row.good]?.category === "crafted"));
  won = events.some((event) => event.kind === "missionWon");
}
if (!won) throw new Error(`the settler did not win in ${values.years} years`);
await write("victory", loadSim(content, before));

// The purse in trouble: in a town that keeps too few lots, because the shipped plan pays its wages in every
// seed. Which town meets it changes with every rule, so they are asked in turn.
let found = false;
const fewLots = crownVariant(plan, "no-room");
for (let next = 1; !found && next <= DEBT_SEEDS; next++) {
  const poor = town(next, fewLots);
  while (!found && poor.sim.view.tick < lastTick) {
    if (poor.sim.view.tick % ticksPerDay === 0) poor.decide();
    poor.sim.step();
    found = (poor.sim.view.treasury()?.lastMonth?.wagesUnpaid ?? 0) > 0;
  }
  if (found) await write("debt", poor.sim);
}
if (!found) throw new Error(`the towns of seeds 1 to ${String(DEBT_SEEDS)} always paid their wages`);
