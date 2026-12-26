// Save version 19 -> 20 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 20 ADDED (decision D_works): a section `systems.works`: the numbers of a town with field hands to spare,
// silt yards, crews and monuments, and the numbers of its buildings, both by their names. No town of version 19 had these
// rules, so every one of them gets a section in which they are off and empty, and goes on as it was.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

const FROM = 19;
/** The numbers of a town and one of a building, in the words of version 20. The rows are empty, so one column says enough. */
const NAMES = ["on", "firstStageDay", "lastStageDay", "lowPhase", "lowYear", "lowWorst", "toldHands", "toldFields"];
const COLUMNS = ["nextCrop"];

export const v19ToV20: SaveMigration = {
  from: FROM,
  migrate(given) {
    if (given["saveVersion"] !== FROM) throw new Error(`not a version ${String(FROM)} document`);
    const systems = given["systems"];
    if (typeof systems !== "object" || systems === null || Array.isArray(systems) || ArrayBuffer.isView(systems)) throw new Error("no section systems");
    const rows = { width: COLUMNS.length, slots: new Int32Array(0), columns: new Uint8Array(0), values: new Uint16Array(0) };
    return { ...given, systems: { ...systems, works: { names: [...NAMES], numbers: new Int32Array(NAMES.length), columns: [...COLUMNS], rows } } };
  },
};
