// Save version 18 -> 19 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 19 ADDED (decision D_families_and_ages): a section `systems.families`: the numbers of a town that raises
// its own, by their names, the people of every house by year of life, who of them looks for a home, and the words
// the rule draws its chance from. No town of version 18 had the rule, so every one of them gets a section
// in which it is off and empty, and goes on as it was; the steward takes the rule on by an order.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

const FROM = 18;
/** The numbers of a town, in the words of version 19. */
const NAMES = [
  "on", "sinceYear", "newcomers", "bornEver", "born", "grown", "settled", "gone", "farewells",
  "bornLast", "grownLast", "settledLast", "goneLast", "farewellsLast",
];
const YEARS_OF_LIFE = 48;
const WORDS = 4;

const noCells = (width: number): object => ({ width, slots: new Int32Array(0), columns: new Uint8Array(0), values: new Uint16Array(0) });

export const v18ToV19: SaveMigration = {
  from: FROM,
  migrate(given) {
    if (given["saveVersion"] !== FROM) throw new Error(`not a version ${String(FROM)} document`);
    const systems = given["systems"];
    if (typeof systems !== "object" || systems === null || Array.isArray(systems) || ArrayBuffer.isView(systems)) throw new Error("no section systems");
    const families = { names: [...NAMES], numbers: new Int32Array(NAMES.length), ages: noCells(YEARS_OF_LIFE), seekers: noCells(1), chance: new Uint32Array(WORDS) };
    return { ...given, systems: { ...systems, families } };
  },
};
