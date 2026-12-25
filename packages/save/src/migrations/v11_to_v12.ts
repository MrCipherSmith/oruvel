// Save version 11 -> 12 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value the new field gets in an old save.
//
// WHAT VERSION 12 ADDED (decision D_turn_buildings): the building column `turnPlusOne`, the
// heading a player gave a building. A pending order "placeBuilding" may carry a `turn`; one of an
// old save has none, and that is a valid order still.
//
// Nobody could choose a heading before, so the column is zero for every building: it goes on
// looking at the road beside it, and its footprint is its kind's own. Everything else is carried
// over as it is.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

function section(doc: Bag, name: string): Bag {
  const value = doc[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

export const v11ToV12: SaveMigration = {
  from: 11,
  migrate(given) {
    if (given["saveVersion"] !== 11) throw new Error("not a version 11 document");
    const buildings = section(given, "buildings");
    const columns = section(buildings, "columns");
    const slots = buildings["slots"];
    if (typeof slots !== "number" || !Number.isInteger(slots) || slots < 0) throw new Error("no count of buildings");
    return { ...given, buildings: { ...buildings, columns: { ...columns, turnPlusOne: new Uint8Array(slots) } } };
  },
};
