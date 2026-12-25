// Save version 14 -> 15 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 15 ADDED (decision D_naveth_caravan), all of it in the section `systems.visitors`:
//   - a third kind of ware, "good": something that goes into the stores;
//   - three more numbers for each ware: the good's index plus one, the units they carry on a visit and how
//     many of the first load are a gift. All 0 for a treat and a pack animal;
//   - two more numbers of the visit: what is left of the load, and whether the gift was given.
//
// Naveth's caravan takes nothing from a town, and nobody has to have won anything for it, so a town
// of mission 2 in progress is visited like a new one: it gets the terms the mission had when version 15
// was released, written out here because the data may change and this step may not. Its first caravan
// comes at the next month of a visit, and the gift is still to come. The walker kind `naveth_carter` is
// appended to the save's own table of walkers, where it cannot move another. Any other town keeps the
// terms it has. The book of goods has a new field, which needs nothing: fields are matched by name.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

const FROM = 14;

const SECOND_MISSION = "m02_clay_and_reed";
const WARE_KINDS = ["treat", "pack_animal", "good"];
const CARTER = "naveth_carter";
/** From year 2, Sprout; 24 days of waiting, 48 of staying; 50 residents; no purse. The walker follows. */
const TERMS = [2, 4, 24, 48, 50, 0, 0];
/** Sprout and Thresh. */
const MONTHS = [4, 8];
/** A good at 4 rings: 60 units a visit, 20 of the first a gift. */
const GOOD = 2;
const PRICE = 4;
const LOAD = 60;
const GIFT = 20;
/** Numbers of a ware before and after. */
const OLD_WIDTH = 5;
const NEW_WIDTH = 8;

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

function widened(wares: unknown): Int32Array {
  if (!(wares instanceof Int32Array) || wares.length % OLD_WIDTH !== 0) throw new Error("no list of wares");
  const rows = wares.length / OLD_WIDTH;
  const out = new Int32Array(rows * NEW_WIDTH);
  for (let row = 0; row < rows; row++) out.set(wares.subarray(row * OLD_WIDTH, (row + 1) * OLD_WIDTH), row * NEW_WIDTH);
  return out;
}

export const v14ToV15: SaveMigration = {
  from: FROM,
  migrate(given) {
    if (given["saveVersion"] !== FROM) throw new Error(`not a version ${String(FROM)} document`);
    const systems = section(given, "systems");
    const visitors = section(systems, "visitors");
    const numbers = { ...section(visitors, "numbers"), loadLeft: 0, giftGiven: 0 };
    const idTables = section(given, "idTables");
    const walkers = table(idTables, "walkers");
    const barley = table(idTables, "goods").indexOf("barley");
    const visited = given["missionId"] === SECOND_MISSION && section(given, "city")["sandbox"] === 0 && barley >= 0;
    if (!visited) return { ...given, systems: { ...systems, visitors: { ...visitors, wareKinds: [...WARE_KINDS], wares: widened(visitors["wares"]), numbers } } };
    const named = walkers.includes(CARTER) ? [...walkers] : [...walkers, CARTER];
    return {
      ...given,
      idTables: { ...idTables, walkers: named },
      systems: {
        ...systems,
        visitors: {
          wareKinds: [...WARE_KINDS],
          terms: Int32Array.from([...TERMS, named.indexOf(CARTER)]), months: Uint8Array.from(MONTHS), buys: new Int32Array(0),
          wares: Int32Array.from([GOOD, PRICE, 0, 0, 0, barley + 1, LOAD, GIFT]),
          numbers,
        },
      },
    };
  },
};
