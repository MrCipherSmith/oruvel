// Save version 12 -> 13 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 13 ADDED (decision D_m2_risks): the building columns `wear` and `sickDays`, and the
// city fields `lowHealthMonths` and `discontentMonths`. The annals gained counters for wear,
// collapse, sickness and discontent; they are matched by name (id table `annalFields`), so the
// rows of an old save read 0 there.
//
// An old town starts whole and well: no building is worn, no house is sick, no month is counted.
// In a town of mission 2 wear begins with the first month after the load, which leaves
// the mender twenty months before the first sign.
//
// ONE LIST CHANGES. A save carries what its mission lets the player build. Mission 2 left out the
// mender's yard while nothing wore. Buildings wear only in a town that may build one (`wearOn` in the
// core), so without this step an old town of mission 2 would be spared the wear and never see
// the yard. A town whose list holds the healer's hut gets the yard, and the Council lends for
// it when it lends for the hut, as in a town founded today.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

function section(doc: Bag, name: string): Bag {
  const value = doc[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

/** A list with one flag per building kind, with the yard's flag set to the hut's. */
function withYard(value: unknown, name: string, buildings: readonly unknown[]): Uint8Array {
  if (!(value instanceof Uint8Array)) throw new Error(`no list ${name}`);
  const hut = buildings.indexOf("healer_hut");
  const yard = buildings.indexOf("mender_yard");
  const out = value.slice();
  if (hut >= 0 && yard >= 0 && hut < out.length && yard < out.length && out[hut] === 1) out[yard] = 1;
  return out;
}

export const v12ToV13: SaveMigration = {
  from: 12,
  migrate(given) {
    if (given["saveVersion"] !== 12) throw new Error("not a version 12 document");
    const stores = section(given, "buildings");
    const columns = section(stores, "columns");
    const slots = stores["slots"];
    if (typeof slots !== "number" || !Number.isInteger(slots) || slots < 0) throw new Error("no count of buildings");
    const kinds = section(given, "idTables")["buildings"];
    if (!Array.isArray(kinds)) throw new Error("no names of buildings");
    const city = section(given, "city");
    return {
      ...given,
      buildings: { ...stores, columns: { ...columns, wear: new Uint8Array(slots), sickDays: new Uint8Array(slots) } },
      city: {
        ...city, lowHealthMonths: 0, discontentMonths: 0,
        allowedBuildings: withYard(city["allowedBuildings"], "allowedBuildings", kinds),
        debtKinds: withYard(city["debtKinds"], "debtKinds", kinds),
      },
    };
  },
};
