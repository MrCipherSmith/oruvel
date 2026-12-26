// Save version 17 -> 18 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 18 ADDED (decision D_keepers): a section `systems.keepers`, with a row for each Keeper who has
// arrived in the town. No mission released with version 17 had Keepers, so every town of it
// gets a section without rows and goes on as it was.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

const FROM = 17;
/** What a row says of a Keeper, in the words of version 18. */
const NAMES = ["bond", "served", "all", "servedLast", "allLast"];

export const v17ToV18: SaveMigration = {
  from: FROM,
  migrate(given) {
    if (given["saveVersion"] !== FROM) throw new Error(`not a version ${String(FROM)} document`);
    const systems = given["systems"];
    if (typeof systems !== "object" || systems === null || Array.isArray(systems) || ArrayBuffer.isView(systems)) throw new Error("no section systems");
    return { ...given, systems: { ...systems, keepers: { names: [...NAMES], rows: [] } } };
  },
};
