// Save version 6 -> 7 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 7 ADDED (decision D_town_lost): a town can be lost, and it keeps annals.
//   - `townStood`: 1 once a month ended with enough residents for the rule to hold;
//   - `famineMonths`, `thirstMonths`, `fewMonths`: months counted in a row;
//   - `annals`, `annalNow`: one row of numbers per closed month, and the running month;
//   - the id table `annalFields`, which names the numbers of a row;
//   - the mission status 4, lost, which no old save has.
// WHAT IT TOOK AWAY: `debtFails`. Debt ends no mission, and nothing ever read the switch.
//
// A version 6 save starts with a clean slate, whatever state its town is in: nothing is
// counted, and the town has not "stood" yet. So nobody opens an old save to find the town
// lost or its last months running: a town of 60 or more begins to count at its first month's
// end, with every warning from the first on; a town that had emptied under the old rules
// may lie there as long as its steward likes, and the rule holds only once 60 people live
// in it again. What happened before cannot be told: events were never kept. The annals begin
// with the month in which the save is opened.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

function section(doc: Bag, name: string): Bag {
  const value = doc[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

export const v6ToV7: SaveMigration = {
  from: 6,
  migrate(given) {
    if (given["saveVersion"] !== 6) throw new Error("not a version 6 document");
    const city = { ...section(given, "city") };
    delete city["debtFails"];
    return {
      ...given,
      idTables: { ...section(given, "idTables"), annalFields: [] },
      city: { ...city, townStood: 0, famineMonths: 0, thirstMonths: 0, fewMonths: 0, annals: new Int32Array(0), annalNow: new Int32Array(0) },
    };
  },
};
