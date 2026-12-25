// Save version 10 -> 11 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 11 ADDED (decision D_m2_streets_and_crown): the crown, the order and the families
// who come together, from mission 2 on.
//   - `city.knotsOn`, `city.knotsTied`, `city.knotMonths` with the id tables `strands` and `knots`;
//   - `city.orderTerms`, `city.orderGoods` and the seven numbers `orderNext` to `orderLastDay`;
//   - the five numbers `waveFamilies` to `waveDay`.
// The new ledger line, the new field of the book of goods and the new kind of goal need nothing
// here: all three are matched by name, and one a save does not have is empty.
//
// No version 10 save has any of this: no mission that uses it could be played. So every old
// town gets what a new town of mission 1 has: no knots, no order, no families. Everything else is
// carried over as it is.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

function section(doc: Bag, name: string): Bag {
  const value = doc[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

export const v10ToV11: SaveMigration = {
  from: 10,
  migrate(given) {
    if (given["saveVersion"] !== 10) throw new Error("not a version 10 document");
    const city = section(given, "city");
    const idTables = section(given, "idTables");
    const goods = idTables["goods"];
    if (!Array.isArray(goods)) throw new Error("no table of goods");
    return {
      ...given,
      idTables: { ...idTables, strands: [], knots: [] },
      city: {
        ...city,
        orderNext: 0, orderStage: 0, orderAsked: 0, orderTaken: 0, orderSent: 0, orderValue: 0, orderLastDay: 0,
        waveFamilies: 0, waveAtResidents: 0, waveLeadMonths: 0, waveStage: 0, waveDay: 0,
        knotsOn: new Uint8Array(0), knotsTied: new Uint8Array(0), knotMonths: new Int32Array(0),
        orderTerms: new Int32Array(0), orderGoods: new Uint8Array(goods.length),
      },
    };
  },
};
