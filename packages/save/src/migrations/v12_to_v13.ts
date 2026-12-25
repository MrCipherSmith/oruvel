// Save version 12 -> 13 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 13 ADDED (decision D_visiting_caravan):
//   - the section `systems.visitors`: what the mission says of its caravan, and the visit;
//   - the building column `packAnimal`: no store has an animal yet, so it is zero;
//   - a pending order "tradeWithVisitors", which an old save cannot hold.
//
// A caravan takes nothing from a town and pays for nothing it has done already, so a town of
// mission 1 in progress is visited like a new one: it gets the terms the mission had when version
// 13 was released, written out here because the data may change and this step may not. Its first
// caravan comes at the next month of a visit. The walker kind `drover` is appended to the save's
// own table of walkers, where it cannot move another. Any other town, and one that is not held to
// a purse, gets an empty section. The ledger's new line needs nothing: lines are matched by name.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

const FROM = 12;

const FIRST_MISSION = "m01_first_furrow";
const WARE_KINDS = ["treat", "pack_animal"];
const DROVER = "drover";
/** From year 2, Thresh; 24 days of waiting, 48 of staying; 50 residents; 50 rings more, 300 at most. The walker follows. */
const TERMS = [2, 8, 24, 48, 50, 50, 300];
const PURSE_FIRST = 150;
/** Thresh and Sprout. */
const MONTHS = [8, 4];
const BARLEY_PRICE = 3;
/** Kind, price, residents, mood, days. */
const WARES = [0, 10, 20, 10, 48, 1, 60, 0, 0, 0];

function section(doc: Bag, name: string): Bag {
  const value = doc[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

function table(idTables: Bag, name: string): string[] {
  const list = idTables[name];
  if (!Array.isArray(list)) throw new Error(`no table of ${name}`);
  return list as string[];
}

/** The section of a town that is visited (`barley` and `drover` are indices into the save's tables), or of one that is not. */
function visitorsSection(visit: { readonly barley: number; readonly drover: number } | null): Bag {
  return {
    wareKinds: [...WARE_KINDS],
    terms: Int32Array.from(visit === null ? [] : [...TERMS, visit.drover]),
    months: Uint8Array.from(visit === null ? [] : MONTHS),
    buys: Int32Array.from(visit === null ? [] : [visit.barley, BARLEY_PRICE]),
    wares: Int32Array.from(visit === null ? [] : WARES),
    numbers: {
      stage: 0, sinceDay: 0, walkerPlusOne: 0, storePlusOne: 0, lastDay: 0, purse: 0, purseNext: visit === null ? 0 : PURSE_FIRST, paid: 0,
      treated: 0, treatMood: 0, treatUntil: 0,
    },
  };
}

export const v12ToV13: SaveMigration = {
  from: FROM,
  migrate(given) {
    if (given["saveVersion"] !== FROM) throw new Error(`not a version ${String(FROM)} document`);
    const buildings = section(given, "buildings");
    const columns = section(buildings, "columns");
    const slots = buildings["slots"];
    if (typeof slots !== "number" || !Number.isInteger(slots) || slots < 0) throw new Error("no count of buildings");
    const idTables = section(given, "idTables");
    const walkers = table(idTables, "walkers");
    const barley = table(idTables, "goods").indexOf("barley");
    const visited = given["missionId"] === FIRST_MISSION && section(given, "city")["sandbox"] === 0 && barley >= 0;
    const known = walkers.indexOf(DROVER);
    const named = !visited || known >= 0 ? [...walkers] : [...walkers, DROVER];
    return {
      ...given,
      idTables: { ...idTables, walkers: named },
      buildings: { ...buildings, columns: { ...columns, packAnimal: new Uint8Array(slots) } },
      systems: { ...section(given, "systems"), visitors: visitorsSection(visited ? { barley, drover: named.indexOf(DROVER) } : null) },
    };
  },
};
