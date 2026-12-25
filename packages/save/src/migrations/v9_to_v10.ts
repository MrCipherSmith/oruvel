// Save version 9 -> 10 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 10 ADDED (decision D_m2_chains): a town that makes things, from mission 2 on.
//   - `stores.policy`: what the steward told a store or a court to do with a good;
//   - `city.bookNow`, `city.bookLast` with the id table `bookFields`: units of every good made,
//     used, burnt and cleared in the running month and in the month closed last.
// The cycle of a workshop needs nothing new: it is counted in the columns `work` and `state`,
// which every version has and which were 0 for every building that is not a plot.
//
// No version 9 save has any of this: no mission that uses it could be played. So every old
// town gets what a new town has: no policy (a store takes everything its kind takes), an empty
// book. The names of the fields are written out here because the core may
// add to them and this step may not. Everything else is carried over as it is.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

const BOOK_FIELDS = ["made", "used", "burnt", "cleared"];

function section(doc: Bag, name: string): Bag {
  const value = doc[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

export const v9ToV10: SaveMigration = {
  from: 9,
  migrate(given) {
    if (given["saveVersion"] !== 9) throw new Error("not a version 9 document");
    const city = section(given, "city");
    const idTables = section(given, "idTables");
    const stores = section(given, "stores");
    const goods = idTables["goods"];
    if (!Array.isArray(goods)) throw new Error("no table of goods");
    const cells = BOOK_FIELDS.length * goods.length;
    return {
      ...given,
      idTables: { ...idTables, bookFields: [...BOOK_FIELDS] },
      city: { ...city, bookNow: new Int32Array(cells), bookLast: new Int32Array(cells) },
      stores: { ...stores, policy: { width: goods.length, slots: new Int32Array(0), columns: new Uint8Array(0), values: new Uint16Array(0) } },
    };
  },
};
