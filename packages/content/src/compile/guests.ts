// The block `guests` of a mission file: the peoples from far lands who come once in some years
// (PRD FR-TRAD-14, D_far_guests; the core: systems/mission/guests.ts). A guest sells nothing and buys
// nothing: every people leaves the town one of two things, and the steward says which.
import type { BuildingKindDef, CalendarDef, GoodDef, GuestChoiceDef, GuestPeopleDef, GuestsDef, VisitorsDef, WalkersDef } from "../schema/types";
import { ContentError, asArray, asEnum, asInt, asObject, refIndex, rejectUnknownKeys, requireNote, requireUniqueIds } from "../schema/validate";

const MAX_AMOUNT = 1000000;
/** What a guest can leave, in the order of the core's codes. */
export const GUEST_CHOICE_KINDS = ["slow_fire", "mood", "tree", "sell", "harvest"] as const;

export interface GuestRefs {
  readonly calendar: CalendarDef;
  readonly goods: readonly GoodDef[];
  readonly walkers: WalkersDef;
}

function compileChoice(raw: unknown, path: string, refs: GuestRefs, allowed: readonly BuildingKindDef[], mostDays: number): GuestChoiceDef {
  const row = asObject(raw, path);
  const kind = asEnum(row["kind"], `${path}.kind`, GUEST_CHOICE_KINDS);
  if (kind === "slow_fire" || kind === "mood" || kind === "harvest") {
    const name = kind === "mood" ? "points" : "percent";
    rejectUnknownKeys(row, path, ["kind", name, "days"]);
    // Only one gift that lasts is kept at a time: it must be over before the next guests can come.
    return { kind, amount: asInt(row[name], `${path}.${name}`, 1, 100), days: asInt(row["days"], `${path}.days`, 1, mostDays), reach: 0, good: -1, units: 0 };
  }
  rejectUnknownKeys(row, path, kind === "tree" ? ["kind", "good", "units", "amount", "reach"] : ["kind", "good", "units", "rings"]);
  const good = refIndex(refs.goods, row["good"], `${path}.good`, "good");
  const category = (refs.goods[good] as GoodDef).category;
  if (!allowed.some((store) => store.storage?.accepts.includes(category) === true)) throw new ContentError(`${path}.good`, "no allowed store keeps it");
  const units = asInt(row["units"], `${path}.units`, 1, MAX_AMOUNT);
  if (kind === "sell") return { kind, amount: asInt(row["rings"], `${path}.rings`, 1, MAX_AMOUNT), days: 0, reach: 0, good, units };
  // The bounds of a stamp in the core (systems/desirability).
  return { kind, amount: asInt(row["amount"], `${path}.amount`, 1, 1000), days: 0, reach: asInt(row["reach"], `${path}.reach`, 1, 32), good, units };
}

export function compileGuests(raw: unknown, path: string, refs: GuestRefs, allowed: readonly BuildingKindDef[], caravan: VisitorsDef | null, more: readonly VisitorsDef[] = []): GuestsDef {
  const doc = asObject(raw, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "month", "first", "gapYears", "waitDays", "stayDays", "residents", "peoples"]);
  const { calendar, walkers } = refs;
  const daysPerYear = calendar.daysPerMonth * calendar.months.length;
  const month = refIndex(calendar.months, doc["month"], `${path}.month`, "month");
  const caravans = [...(caravan === null ? [] : [caravan]), ...more];
  if (caravans.some((one) => one.months.includes(month))) throw new ContentError(`${path}.month`, "a caravan falls due in this month");
  const first = asObject(doc["first"], `${path}.first`);
  rejectUnknownKeys(first, `${path}.first`, ["from", "to"]);
  const gap = asObject(doc["gapYears"], `${path}.gapYears`);
  rejectUnknownKeys(gap, `${path}.gapYears`, ["from", "to"]);
  const firstFrom = asInt(first["from"], `${path}.first.from`, 1, 1000);
  const gapFrom = asInt(gap["from"], `${path}.gapYears.from`, 1, 1000);
  const waitDays = asInt(doc["waitDays"], `${path}.waitDays`, 1, daysPerYear);
  const stayDays = asInt(doc["stayDays"], `${path}.stayDays`, 1, daysPerYear);
  const peoples = asArray(doc["peoples"], `${path}.peoples`, 1).map((entry, i): GuestPeopleDef => {
    const at = `${path}.peoples[${String(i)}]`;
    const row = asObject(entry, at);
    rejectUnknownKeys(row, at, ["walker", "choices"]);
    const walker = refIndex(walkers.kinds, row["walker"], `${at}.walker`, "walker");
    if (walkers.kinds[walker]?.behaviour !== "destination" || !walkers.kinds[walker].offRoad) throw new ContentError(`${at}.walker`, "expected a destination walker that may leave the road");
    const choices = asArray(row["choices"], `${at}.choices`, 2).map((choice, k) => compileChoice(choice, `${at}.choices[${String(k)}]`, refs, allowed, gapFrom * daysPerYear));
    if (choices.length !== 2) throw new ContentError(`${at}.choices`, "expected two: letting them rest is always there and is not named");
    requireUniqueIds(choices.map((choice) => choice.kind), `${at}.choices`);
    return { walker, choices };
  });
  requireUniqueIds([...caravans, ...peoples].map((row) => `walker ${String(row.walker)}`), `${path}.peoples`);
  return {
    month, firstFrom, firstTo: asInt(first["to"], `${path}.first.to`, firstFrom, 1000), gapFrom, gapTo: asInt(gap["to"], `${path}.gapYears.to`, gapFrom, 1000),
    waitDays, stayDays, residents: asInt(doc["residents"], `${path}.residents`, 1, MAX_AMOUNT), peoples,
  };
}
