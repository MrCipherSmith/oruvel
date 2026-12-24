// Save version 1 -> 2 (SAV-M3). Version 2 added the yearly flood, tile fertility and
// resources, and the queue of path requests; docs/state-field-checklist.md, "Field
// inventory", names the value each of them gets in an old save:
//   - layers `resource` and `fertility`: zero on every tile;
//   - the flood scalars 0, no flood weights and no flood strength ids. The core reads the
//     empty id table as "this city never had a flood" and gives it the start values of the
//     current content, drawn from the saved `flood` random stream;
//   - an empty path queue.
// Everything else is carried over as it is.
//
// The shapes are written out here and not taken from the core: a released migration must
// keep producing version 2 when the core has long moved on. NEVER EDIT once released.
import type { SaveMigration } from "./registry";

function section(holder: Record<string, unknown>, name: string): Record<string, unknown> {
  const value = holder[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Record<string, unknown>;
}

export const v1ToV2: SaveMigration = {
  from: 1,
  migrate(doc) {
    // Run on anything but a version 1 document, the step would wipe a flood state that is
    // already there. It refuses instead (the registry reports `save.corrupt.migrationFailed`).
    if (doc["saveVersion"] !== 1) throw new Error("not a version 1 document");
    const idTables = section(doc, "idTables");
    const city = section(doc, "city");
    const grid = section(doc, "grid");
    const layers = section(grid, "layers");
    const { terrain } = layers;
    if (!(terrain instanceof Uint8Array)) throw new Error("no terrain layer");
    // The size comes from an array that is really there, never from the width and height the
    // document claims: an untrusted file cannot make this step allocate more than it holds.
    const tiles = terrain.length;
    return {
      ...doc,
      idTables: { ...idTables, floodStrengths: [] },
      grid: { ...grid, layers: { ...layers, resource: new Uint8Array(tiles), fertility: new Uint8Array(tiles) } },
      city: { ...city, floodStrength: 0, floodNextPlusOne: 0, floodForecastPlusOne: 0, floodWeights: new Int32Array(0) },
      pathQueue: {
        count: 0,
        columns: {
          walker: new Int32Array(0), from: new Int32Array(0), to: new Int32Array(0), mode: new Uint8Array(0), tick: new Int32Array(0),
        },
      },
    };
  },
};
