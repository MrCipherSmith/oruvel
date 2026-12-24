// Save version 4 -> 5 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value the new field gets in an old save.
//
// WHAT VERSION 5 ADDED: one city field, `councilGrainDue` (the owner's decision "milder fire
// and grain from the Council"): the units of grain the Council still owes the town's first
// granary; 0 when the mission promised none and from the day the grain arrived.
//
// A version 4 save gets 0, whatever its mission. Its town was founded before the Council
// promised any grain, and nothing in a version 4 save says whether a granary of that town
// ever held food: a rule that guessed it from the buildings standing now would hand the
// grain to a town in its third year that had just cleared its granary. So an old town plays
// on exactly as it did, and the grain is for towns founded from version 5 on. Everything
// else is carried over as it is.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

export const v4ToV5: SaveMigration = {
  from: 4,
  migrate(given) {
    if (given["saveVersion"] !== 4) throw new Error("not a version 4 document");
    const city = given["city"];
    if (typeof city !== "object" || city === null || Array.isArray(city) || ArrayBuffer.isView(city)) throw new Error("no section city");
    return { ...given, city: { ...(city as Bag), councilGrainDue: 0 } };
  },
};
