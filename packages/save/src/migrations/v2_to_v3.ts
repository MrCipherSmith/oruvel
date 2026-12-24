// Save version 2 -> 3 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new part gets in an old save.
//
// TWO SHAPES OF VERSION 2 EXIST. The number 2 was kept while the city gained people, goods
// and money (the core then completed such a document on load, in its `serialize/compat.ts`,
// which this step replaces). A version 2 document WITHOUT the section `stores` is of the
// older shape, and it is completed first:
//   - building columns `w`, `h`: the footprint of the building's kind, from the table of
//     the kinds that existed then (below); every other missing building column and every
//     missing walker column: zero for every slot;
//   - id tables `goods`, `services`, `resources`: empty (such a city held no goods, timed no
//     service, and its map named no resource);
//   - city: `lowWaterLevel` 0 (the flood table's value then), `sandbox` 1 (no purse to be
//     held to), `funds`, `maxTierPlusOne`, `entryPlusOne`, `exitPlusOne`, `migrantsDue`,
//     `undoKind`, `undoRefund`, `undoUsed` 0, `undoPieces` and `freshRoads` empty;
//   - `stores`: no goods held, no service timers, no routes, no traces.
//
// WHAT VERSION 3 ADDED, for both shapes:
//   - building columns `fireRisk`, `burnDays`, `ruin`: zero (no risk gathered yet, nothing
//     burns, nothing is rubble);
//   - city: `floodPresetPlusOne` 0 (no strength waits), `startTick` 0 and `startFunds` 0 (a
//     version 2 city began on the first day of year 1; what its purse began with was never
//     stored), `councilPaysWages` 1 (every mission of version 2 had the Council pay),
//     `missionLimits` 0 with all-zero lists (nothing is refused; the core reads the lists
//     only while the flag is 1), `missionStatus` 0, `wonTickPlusOne` 0, `goalsMet` 0 and no
//     goals (the city plays on without goals), `devCommandsUsed` 0, both ledger years empty;
//   - id tables `ledgerLines` and `goalKinds`: empty.
// Everything else is carried over as it is.
//
// The shapes are written out here and not taken from the core: a released migration must
// keep producing version 3 when the core has long moved on. NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;
type Column = Uint8Array | Uint16Array | Int32Array;
type ColumnType = new (length: number) => Column;

function section(holder: Bag, name: string): Bag {
  const value = holder[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

/** The columns version 2 gained after its first shape, with their array types. */
const OLDER_BUILDING_COLUMNS: readonly (readonly [string, ColumnType])[] = [
  ["w", Uint8Array], ["h", Uint8Array], ["builtDay", Uint16Array], ["staff", Uint8Array], ["walkersOut", Uint8Array],
  ["report", Uint8Array], ["tier", Uint8Array], ["residents", Uint8Array], ["arriving", Uint8Array], ["riseCount", Uint8Array],
  ["fallCount", Uint8Array], ["failCode", Uint8Array], ["vacantMonths", Uint8Array], ["cropPlusOne", Uint8Array], ["work", Uint16Array],
];
const OLDER_WALKER_COLUMNS: readonly (readonly [string, ColumnType])[] = [
  ["targetPlusOne", Int32Array], ["goodPlusOne", Uint8Array], ["amount", Uint16Array], ["routePos", Int32Array], ["waiting", Uint8Array],
];
const V3_BUILDING_COLUMNS: readonly (readonly [string, ColumnType])[] = [
  ["fireRisk", Uint8Array], ["burnDays", Uint8Array], ["ruin", Uint8Array],
];

/** Footprints (w, h) of the building kinds a document of the older shape can hold. */
const OLDER_FOOTPRINTS: Readonly<Record<string, readonly [number, number]>> = {
  well: [1, 1],
  watch_post: [1, 1],
  house_lot: [2, 2],
  granary: [2, 3],
  food_stall: [1, 1],
  flood_plot: [2, 2],
};

/**
 * A copy of a store section with a zeroed column for every listed name it lacks. The
 * length comes from the `alive` column that is really there, never from the count the
 * document claims: an untrusted file cannot make this step allocate more than it holds.
 */
function withColumns(store: Bag, wanted: readonly (readonly [string, ColumnType])[]): Bag {
  const columns = section(store, "columns");
  const alive = columns["alive"];
  if (!(alive instanceof Uint8Array)) throw new Error("no alive column");
  const out: Bag = { ...columns };
  for (const [name, type] of wanted) if (out[name] === undefined) out[name] = new type(alive.length);
  return { ...store, columns: out };
}

const emptyPaths = (): Bag => ({ keys: new Int32Array(0), sizes: new Int32Array(0), bytes: new Uint8Array(0) });

function strings(value: unknown, what: string): string[] {
  if (!Array.isArray(value)) throw new Error(`no list ${what}`);
  for (const item of value as unknown[]) if (typeof item !== "string") throw new Error(`${what} holds something that is no id`);
  return value as string[];
}

/** Completes a version 2 document of the older shape to the later shape of version 2. */
function completeOlderShape(doc: Bag): Bag {
  const idTables = section(doc, "idTables");
  const city = section(doc, "city");
  const givenColumns = section(section(doc, "buildings"), "columns");
  const hadFootprints = givenColumns["w"] !== undefined || givenColumns["h"] !== undefined;
  const buildings = withColumns(section(doc, "buildings"), OLDER_BUILDING_COLUMNS);
  if (!hadFootprints) {
    const { alive, kind, w, h } = buildings["columns"] as { alive: unknown; kind: unknown; w: unknown; h: unknown };
    const ids = strings(idTables["buildings"], "idTables.buildings");
    if (!(alive instanceof Uint8Array) || !(kind instanceof Uint16Array) || !(w instanceof Uint8Array) || !(h instanceof Uint8Array) || kind.length !== alive.length) {
      throw new Error("building columns of the wrong kind");
    }
    for (let i = 0; i < alive.length; i++) {
      if (alive[i] !== 1) continue;
      const id = ids[kind[i] as number];
      const footprint = id !== undefined && Object.prototype.hasOwnProperty.call(OLDER_FOOTPRINTS, id) ? OLDER_FOOTPRINTS[id] : undefined;
      if (footprint === undefined) throw new Error(`building ${String(i)} is of a kind no version 2 save could hold`);
      w[i] = footprint[0];
      h[i] = footprint[1];
    }
  }
  return {
    ...doc,
    idTables: { goods: [], services: [], resources: [], ...idTables },
    buildings,
    walkers: withColumns(section(doc, "walkers"), OLDER_WALKER_COLUMNS),
    city: {
      lowWaterLevel: 0,
      sandbox: 1,
      funds: 0,
      maxTierPlusOne: 0,
      entryPlusOne: 0,
      exitPlusOne: 0,
      migrantsDue: 0,
      undoKind: 0,
      undoRefund: 0,
      undoUsed: 0,
      undoPieces: new Int32Array(0),
      freshRoads: new Int32Array(0),
      ...city,
    },
    stores: {
      stock: { width: 0, slots: new Int32Array(0), columns: new Uint8Array(0), values: new Uint16Array(0) },
      serviceUntil: { width: 0, slots: new Int32Array(0), columns: new Uint8Array(0), values: new Int32Array(0) },
      routes: emptyPaths(),
      traces: emptyPaths(),
    },
  };
}

export const v2ToV3: SaveMigration = {
  from: 2,
  migrate(given) {
    // Run on anything but a version 2 document, the step would wipe a ledger, goals and
    // rubble that are already there. It refuses instead (`save.corrupt.migrationFailed`).
    if (given["saveVersion"] !== 2) throw new Error("not a version 2 document");
    const doc = given["stores"] === undefined ? completeOlderShape(given) : given;
    const idTables = section(doc, "idTables");
    const city = section(doc, "city");
    const buildingIds = strings(idTables["buildings"], "idTables.buildings");
    const roadIds = strings(idTables["roads"], "idTables.roads");
    return {
      ...doc,
      idTables: { ...idTables, ledgerLines: [], goalKinds: [] },
      buildings: withColumns(section(doc, "buildings"), V3_BUILDING_COLUMNS),
      city: {
        ...city,
        floodPresetPlusOne: 0,
        startTick: 0,
        startFunds: 0,
        councilPaysWages: 1,
        missionLimits: 0,
        missionStatus: 0,
        wonTickPlusOne: 0,
        goalsMet: 0,
        devCommandsUsed: 0,
        ledgerThisYear: new Int32Array(0),
        ledgerLastYear: new Int32Array(0),
        allowedBuildings: new Uint8Array(buildingIds.length),
        allowedRoads: new Uint8Array(roadIds.length),
        goals: new Int32Array(0),
      },
    };
  },
};
