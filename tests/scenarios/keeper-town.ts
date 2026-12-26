// The small town with Keepers of the scenarios keepers.test.ts and keepers-day.test.ts (decision D_keepers): the town of
// purse-town.ts with the documents of @rc/content/keepers laid over its data. No mission of the game has Keepers yet.
import { compileContent } from "../../packages/content/src/index";
import type { ContentDb } from "../../packages/content/src/index";
import { loadSim } from "../../packages/sim-core/src/index";
import type { Command, KeeperAnswer, SimView } from "../../packages/sim-core/src/index";
import { rawKeepersContent } from "../../tools/settler/src/keepers";
import { placeBuilding } from "./dsl";
import { fillGranary, purseTown } from "./purse-town";
import { TICKS_PER_MONTH, tierIndex, townOf } from "./town";
import type { Town } from "./town";

const compiled = compileContent(rawKeepersContent());
export const PAINTED = tierIndex("painted_house");
/**
 * The town's data with calm houses (see quiet2) whose tiers ask for water, food and what the data says of the
 * Keepers, and for nothing else: these scenarios are not about pots, oil and tutors.
 */
export const kept: ContentDb = {
  ...compiled,
  townRisk: compiled.townRisk === null ? null : {
    ...compiled.townRisk, wear: { ...compiled.townRisk.wear, collapseChancePercent: 0 }, health: { ...compiled.townRisk.health, sickChancePercent: 0 },
  },
  housing: { ...compiled.housing, tiers: compiled.housing.tiers.map((tier) => ({ ...tier, minDesirability: null, waterLevel: Math.min(1, tier.waterLevel), foodKinds: Math.min(1, tier.foodKinds), goods: [], services: [] })) },
};
export const allowedBuildings = kept.missions[0]?.allowedBuildings;
export const table = kept.keepers?.keepers ?? [];
export const [UMMELU, KESTI] = [0, 1];
export const SHRINE = { ummelu: [12, 8], kesti: [13, 8] } as const;
export const first = (sector: string): Command => {
  const order = kept.labour.sectors.map(({ id }) => id);
  return { kind: "setSectorOrder", order: [sector, ...order.filter((id) => id !== sector)] };
};
/** `arrived`: who is there. `shrines`: whose shrine stands from the first day, with hands before all others. */
export function keptTown(arrived: readonly number[], shrines: readonly (keyof typeof SHRINE)[], more: object = {}, db: ContentDb = kept): Town {
  const town = purseTown({ allowedBuildings, keepers: arrived, maxHousingTier: PAINTED, startFunds: 30000, ...more }, {}, 11, db);
  const refused = town.order(first("worship"), ...shrines.map((name) => placeBuilding(`shrine_${name}`, ...SHRINE[name])));
  if (refused.length > 0) throw new Error(`keptTown: refused ${refused.join(", ")}`);
  return town;
}
export const keepers = (town: Town): KeeperAnswer[] => town.view.mission.keepers();
export const houses = (view: SimView): number[] => {
  const slots: number[] = [];
  for (let i = 0; i < view.buildings.slots; i++) if (view.buildings.alive[i] === 1 && kept.buildings[view.buildings.kind[i] as number]?.role === "house") slots.push(i);
  return slots;
};
export const highest = (town: Town): number => Math.max(...houses(town.view).map((slot) => town.view.buildings.tier[slot] as number));
/** Plays on to the first tick of so many months later, with a full granary at the turn of each. */
export function months(town: Town, count: number, each: () => void = () => undefined): void {
  for (let m = 0; m < count; m++) {
    fillGranary(town);
    town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH);
    each();
  }
}
/** Residents whose house still has a Keeper's visit, and all: counted here, from the view alone. */
export function counted(town: Town, keeper: number): { served: number; all: number } {
  const b = town.view.buildings;
  let [served, all] = [0, 0];
  for (const slot of houses(town.view)) {
    const residents = b.residents[slot] as number;
    all += residents;
    if (b.serviceTicksLeft(slot, table[keeper]?.service ?? -1) > 0) served += residents;
  }
  return { served, all };
}

export type Doc = ReturnType<Town["sim"]["serialize"]>;
type Saved = Doc["systems"]["keepers"];
/** The same town with some of its saved numbers changed. */
export function changed(town: Town, change: (doc: Doc) => void, db: ContentDb = kept): Town {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(db, doc), db);
}
export function setNumber(saved: Saved, name: string, value: number, row = 0): void {
  const at = saved.names.indexOf(name);
  if (at < 0) throw new Error(`no number ${name}`);
  (saved.rows[row]?.numbers as Int32Array)[at] = value;
}
/** Puts so many units of a good into a building and nothing else. */
export function setStock({ stores: { stock: cells } }: Doc, slot: number, good: number, units: number): void {
  const rows = Array.from(cells.slots, (at, i) => [at, cells.columns[i] as number, cells.values[i] as number]).filter(([at]) => at !== slot);
  if (units > 0) rows.push([slot, good, units]);
  rows.sort((a, b) => (a[0] as number) - (b[0] as number) || (a[1] as number) - (b[1] as number));
  cells.slots = Int32Array.from(rows, (row) => row[0] as number);
  cells.columns = Uint8Array.from(rows, (row) => row[1] as number);
  cells.values = Uint16Array.from(rows, (row) => row[2] as number);
}
