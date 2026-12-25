// Save version 8 -> 9 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 9 ADDED (decision D_m2_purse): a town that pays its own way, from mission 2 on.
//   - `townRules`: 1 for a town founded on content that has the rules of such a town;
//   - `taxStep`, `wageStep`: the steward's choice of tax and wages;
//   - `maxFamilies`: the mission's own ceiling of families a month, 0 for the housing table's;
//   - `fullStoreYear`: the year in which a full store brings more families, 0 for none;
//   - `sectorOrder`, `sectorsOff`, the building column `off`: the order in which the nine
//     sectors are given hands, and what the steward has switched off;
//   - the id table `sectors`, which names the nine.
//
// No version 8 save has any of this: no mission that uses it could be played. So every old
// town gets what a new town without these rules has: none of them, the default steps, the
// default order, nothing switched off. The steps, the ids and their order are written out
// here because the data may change and this step may not. Everything else is carried over as
// it is; new ledger lines, annal fields and step kinds need nothing here, because the core
// matches them by name.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

const DEFAULT_TAX_STEP = 2;
const DEFAULT_WAGE_STEP = 2;
const SECTORS = [
  "water_food", "safety_health", "storage_trade", "raw_materials", "workshops", "administration", "learning_leisure", "worship", "monument_works",
];

function section(doc: Bag, name: string): Bag {
  const value = doc[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

export const v8ToV9: SaveMigration = {
  from: 8,
  migrate(given) {
    if (given["saveVersion"] !== 8) throw new Error("not a version 8 document");
    const city = section(given, "city");
    const idTables = section(given, "idTables");
    const buildings = section(given, "buildings");
    const columns = section(buildings, "columns");
    const slots = buildings["slots"];
    if (typeof slots !== "number" || !Number.isInteger(slots) || slots < 0) throw new Error("no count of buildings");
    return {
      ...given,
      idTables: { ...idTables, sectors: [...SECTORS] },
      buildings: { ...buildings, columns: { ...columns, off: new Uint8Array(slots) } },
      city: {
        ...city,
        townRules: 0, taxStep: DEFAULT_TAX_STEP, wageStep: DEFAULT_WAGE_STEP, maxFamilies: 0, fullStoreYear: 0,
        sectorOrder: Uint8Array.from(SECTORS, (_, index) => index), sectorsOff: new Uint8Array(SECTORS.length),
      },
    };
  },
};
