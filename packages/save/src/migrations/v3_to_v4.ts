// Save version 3 -> 4 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 4 ADDED: four city fields of the Council's purse (the owner's decision "debt
// with a safety net", PRD FR-ECON-06).
//   - `yearlyAllowance`: rings the Council sends at each turn of the year while the mission
//     is being played;
//   - `lowFunds`: rings below which the purse is called low;
//   - `debtFails`: 1 when years at the debt limit can end the mission;
//   - `rescueGiftSent`: 1 once the one rescue gift of the mission has been sent.
// A version 3 save holds its mission's values nowhere (a loaded city needs no mission
// file), so they are written out here as they stood when version 4 was released:
//   - a city of mission 1 ("m01_first_furrow") that is held to a purse: 130, 100, 0;
//   - any other city: 0 and 0 (no allowance, the purse is never called low), and
//     `debtFails` 1 when it is held to a purse (`sandbox` 0), which is what the core gives
//     a mission that does not switch the failure off, else 0.
// `rescueGiftSent` is 0 for every city: no version 3 build ever sent the gift. A city
// whose purse already stands below zero therefore receives it in the first tick it plays.
// Everything else is carried over as it is. The ledger's new line "ledger.allowance" needs
// nothing here: the core matches ledger lines by name and starts a missing one at 0.
//
// The values are written out here and not taken from the content: a released migration
// must keep producing version 4 when the mission's file has long moved on. NEVER EDIT once
// released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

/** Mission 1's purse as it stood at version 4: the yearly allowance and the low-funds line. */
const FIRST_MISSION = "m01_first_furrow";
const FIRST_MISSION_ALLOWANCE = 130;
const FIRST_MISSION_LOW_FUNDS = 100;

export const v3ToV4: SaveMigration = {
  from: 3,
  migrate(given) {
    if (given["saveVersion"] !== 3) throw new Error("not a version 3 document");
    const city = given["city"];
    if (typeof city !== "object" || city === null || Array.isArray(city) || ArrayBuffer.isView(city)) throw new Error("no section city");
    const sandbox = (city as Bag)["sandbox"];
    if (sandbox !== 0 && sandbox !== 1) throw new Error("city.sandbox");
    const first = sandbox === 0 && given["missionId"] === FIRST_MISSION;
    return {
      ...given,
      city: {
        ...(city as Bag),
        yearlyAllowance: first ? FIRST_MISSION_ALLOWANCE : 0,
        lowFunds: first ? FIRST_MISSION_LOW_FUNDS : 0,
        debtFails: sandbox === 0 && !first ? 1 : 0,
        rescueGiftSent: 0,
      },
    };
  },
};
