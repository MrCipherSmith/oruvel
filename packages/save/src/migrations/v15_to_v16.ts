// Save version 15 -> 16 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 16 ADDED (decision D_soku_bend_caravan), all of it in the section `systems.visitors`:
//   - a list `callers`: what was the one caravan of a town is its first row, with its terms, the rings it
//     brings next and whether its gift was given;
//   - two numbers of the visit: whose it is (`turn`), and who waits outside (`nextPlusOne`);
//   - a pending order "admitVisitors", which an old save cannot hold.
//
// Nobody has been admitted to an old town, so no town gets anything new: a finished Naveth is given its
// second caller by the page when it is opened and Soku Bend is won, as one of this version is. The
// walker kind that leads it is found by name when that happens.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

const FROM = 15;

function section(doc: Bag, name: string): Bag {
  const value = doc[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

export const v15ToV16: SaveMigration = {
  from: FROM,
  migrate(given) {
    if (given["saveVersion"] !== FROM) throw new Error(`not a version ${String(FROM)} document`);
    const systems = section(given, "systems");
    const { wareKinds, terms, months, buys, wares, numbers } = section(systems, "visitors");
    if (!(terms instanceof Int32Array)) throw new Error("no terms of the visitors");
    if (typeof numbers !== "object" || numbers === null) throw new Error("no numbers of the visitors");
    const { purseNext, giftGiven, ...visit } = numbers as Bag;
    const callers = terms.length === 0 ? [] : [{ terms, months, buys, wares, purseNext, giftGiven }];
    return { ...given, systems: { ...systems, visitors: { wareKinds, callers, numbers: { ...visit, turn: 0, nextPlusOne: 0 } } } };
  },
};
