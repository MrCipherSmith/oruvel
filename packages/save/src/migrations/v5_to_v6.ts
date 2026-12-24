// Save version 5 -> 6 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 6 ADDED (decision D_council_pays_for_deeds): the terms of the purse moved from
// the content into the city, and the Council pays for steps.
//   - `debtLimit`: the lowest the purse may go;
//   - `debtSelective` and `debtKinds`: whether only some kinds of building may be bought on
//     debt, and which;
//   - `rescueGift`: rings of the one rescue gift (0 = none);
//   - `councilSteps`: the steps the Council pays for, as fours (kind, subject, target, rings);
//   - `councilStepsPaid`: one bit per step, 1 once paid;
//   - `fireFreeDays`: days in a row without a fire in a town somebody lives in;
//   - the id table `stepKinds`, which names the kinds of `councilSteps`.
//
// A version 5 save keeps the terms its town was founded on, whatever its mission: a limit of
// -2000 for everything it builds and a gift of 1500, which is what every town of versions 4 and 5 played by (the values
// of economy.json then, written out here because the data may change and this step may not),
// and no steps. A town of mission 1 that was founded with 1,500 rings has had the money the
// steps now bring in portions, so it is not paid for them a second time; and a town that
// stands at 1,800 in debt may go on building as it could the day before, where the new limit
// would have locked its purse. A gift not yet sent is still owed (`rescueGiftSent` is
// carried over). `fireFreeDays` is 0: no step of this town reads it. Everything else is
// carried over as it is.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

/** The debt limit and the rescue gift every town played by at save version 5. */
const DEBT_LIMIT = -2000;
const RESCUE_GIFT = 1500;

function section(doc: Bag, name: string): Bag {
  const value = doc[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

export const v5ToV6: SaveMigration = {
  from: 5,
  migrate(given) {
    if (given["saveVersion"] !== 5) throw new Error("not a version 5 document");
    const idTables = section(given, "idTables");
    const kinds = idTables["buildings"];
    if (!Array.isArray(kinds)) throw new Error("no table of building kinds");
    return {
      ...given,
      idTables: { ...idTables, stepKinds: [] },
      city: {
        ...section(given, "city"),
        debtLimit: DEBT_LIMIT, debtSelective: 0, debtKinds: new Uint8Array(kinds.length).fill(1), rescueGift: RESCUE_GIFT,
        councilSteps: new Int32Array(0), councilStepsPaid: 0, fireFreeDays: 0,
      },
    };
  },
};
