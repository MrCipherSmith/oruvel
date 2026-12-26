// Save version 16 -> 17 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 17 ADDED (decision D_far_guests):
//   - in `systems.visitors` the one caller who waits outside (`nextPlusOne`) became a list, `waiting`;
//   - a section `systems.guests`: the peoples from far lands, when they come, what each leaves and has left;
//   - a pending order "answerGuests", which an old save cannot hold.
//
// Guests ask for nothing a town must have done before, so a town of mission 2 in progress is found by them like a
// new one: it gets the terms the mission had when version 17 was released, written out here because the data
// may change and this step may not. No year is drawn yet: the core does that on the first day of their next month,
// from the town's own seed, and what a new town would have drawn is what this one draws. A town that is
// older than that year is visited in the next such month. The three walker kinds are appended to the save's own
// table of walkers, where they cannot move another. Any other town gets an empty section.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

const FROM = 16;

const SECOND_MISSION = "m02_clay_and_reed";
const GIFTS = ["slow_fire", "mood", "tree", "sell", "harvest"];
const [SLOW_FIRE, MOOD, TREE, SELL, HARVEST] = [0, 1, 2, 3, 4];
/** Firstwater; the first in year 3 or 4; 3 to 5 years from one visit to the next. */
const CALENDAR = [0, 3, 4, 3, 5];
/** From year 3, Firstwater; 12 days of waiting, 24 of staying; 50 residents; no purse. The walker follows. */
const TERMS = [3, 0, 12, 24, 50, 0, 0];
/** Who, and the two things they leave: gift, amount, days, reach, barley or not, units. */
const PEOPLES: readonly { readonly walker: string; readonly choices: readonly (readonly [number, number, number, number, boolean, number])[] }[] = [
  { walker: "ilmeshta", choices: [[SLOW_FIRE, 25, 240, 0, false, 0], [MOOD, 5, 96, 0, false, 0]] },
  { walker: "dorruvan", choices: [[TREE, 12, 0, 5, true, 20], [SELL, 80, 0, 0, true, 20]] },
  { walker: "berrolum", choices: [[HARVEST, 5, 240, 0, false, 0], [MOOD, 5, 96, 0, false, 0]] },
];

function section(doc: Bag, name: string): Bag {
  const value = doc[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

function table(idTables: Bag, name: string): string[] {
  const list = idTables[name];
  if (!Array.isArray(list)) throw new Error(`no table of ${name}`);
  return list as string[];
}

export const v16ToV17: SaveMigration = {
  from: FROM,
  migrate(given) {
    if (given["saveVersion"] !== FROM) throw new Error(`not a version ${String(FROM)} document`);
    const systems = section(given, "systems");
    const { numbers, callers, ...visitors } = section(systems, "visitors");
    if (!Array.isArray(callers) || typeof numbers !== "object" || numbers === null) throw new Error("no callers or no numbers of the visitors");
    const { nextPlusOne, ...visit } = numbers as Bag;
    if (typeof nextPlusOne !== "number") throw new Error("nobody says who waits outside");
    const waiting = nextPlusOne > 0 ? Int32Array.of(nextPlusOne - 1) : new Int32Array(0);
    const guests = {
      gifts: [...GIFTS], calendar: new Int32Array(0), peoples: [] as Bag[], trees: [],
      numbers: { year: 0, lastPlusOne: 0, answered: 0, giftPlusOne: 0, giftAmount: 0, giftUntil: 0 },
    };
    const idTables = section(given, "idTables");
    const barley = table(idTables, "goods").indexOf("barley");
    const found = given["missionId"] === SECOND_MISSION && section(given, "city")["sandbox"] === 0 && barley >= 0;
    if (!found) return { ...given, systems: { ...systems, visitors: { ...visitors, callers, waiting, numbers: visit }, guests } };
    const walkers = [...table(idTables, "walkers")];
    const more: Bag[] = [];
    for (const { walker, choices } of PEOPLES) {
      if (!walkers.includes(walker)) walkers.push(walker);
      guests.peoples.push({ caller: callers.length + more.length, visits: 0, choices: Int32Array.from(choices.flatMap(([gift, amount, days, reach, takes, units]) => [gift, amount, days, reach, takes ? barley + 1 : 0, units])) });
      more.push({ terms: Int32Array.from([...TERMS, walkers.indexOf(walker)]), months: new Uint8Array(0), buys: new Int32Array(0), wares: new Int32Array(0), purseNext: 0, giftGiven: 0 });
    }
    return {
      ...given,
      idTables: { ...idTables, walkers },
      systems: { ...systems, visitors: { ...visitors, callers: [...(callers as Bag[]), ...more], waiting, numbers: visit }, guests: { ...guests, calendar: Int32Array.from(CALENDAR) } },
    };
  },
};
