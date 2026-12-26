// Save version 19 -> 20 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 20 ADDED (decision D_hill_rules): a section `systems.hills`: the tiles that are no longer full, with what is left in
// them, and for every good the month in which it was made last. In no town of version 19 did anything in the ground run out, and no
// mission had the knot that asks for crafts, so every one of them gets a section that is empty, and goes on as it was.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

const FROM = 19;

export const v19ToV20: SaveMigration = {
  from: FROM,
  migrate(given) {
    if (given["saveVersion"] !== FROM) throw new Error(`not a version ${String(FROM)} document`);
    const systems = given["systems"];
    if (typeof systems !== "object" || systems === null || Array.isArray(systems) || ArrayBuffer.isView(systems)) throw new Error("no section systems");
    return { ...given, systems: { ...systems, hills: { ground: new Int32Array(0), made: new Int32Array(0) } } };
  },
};
