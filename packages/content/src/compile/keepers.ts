// data/keepers.json, and the block `keepers` of a mission file: which of them have arrived there.
import type { BoonDef, FeastDef, FeastPlaceDef, KeeperDef, KeepersDef, OfferingDef } from "../schema/keepers";
import { BOON_KINDS, MOST_CORDS } from "../schema/keepers";
import type { BuildingKindDef, CalendarDef, GoodDef, ServiceDef, TerrainKindDef, WalkerKindDef } from "../schema/types";
import { ContentError, asArray, asEnum, asId, asInt, asObject, asTextKey, refIndex, refIndices, rejectUnknownKeys, requireNote, requireUniqueIds } from "../schema/validate";
import { carterIn } from "./town";

const MOST_UNITS = 1000;

/** The tables data/keepers.json refers to. */
interface KeeperRefs { readonly calendar: CalendarDef; readonly services: readonly ServiceDef[]; readonly goods: readonly GoodDef[]; readonly walkers: readonly WalkerKindDef[]; readonly terrain: readonly TerrainKindDef[]; readonly buildings: readonly BuildingKindDef[] }

function compileOffering(raw: unknown, path: string, { calendar, walkers }: KeeperRefs): OfferingDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["perHundred", "least", "box", "fixedDaysBefore", "gatherPercent", "carter"]);
  const year = calendar.daysPerMonth * calendar.months.length;
  const fixedDaysBefore = asInt(doc["fixedDaysBefore"], `${path}.fixedDaysBefore`, calendar.daysPerMonth, year);
  // The Keepers are looked at on the first tick of a month, so that is when the notice comes.
  if (fixedDaysBefore % calendar.daysPerMonth !== 0) throw new ContentError(`${path}.fixedDaysBefore`, "expected whole months");
  return {
    perHundred: asInt(doc["perHundred"], `${path}.perHundred`, 0, MOST_UNITS), least: asInt(doc["least"], `${path}.least`, 1, MOST_UNITS),
    box: asInt(doc["box"], `${path}.box`, 1, MOST_UNITS), fixedDaysBefore,
    gatherPercent: asInt(doc["gatherPercent"], `${path}.gatherPercent`, 100, 200), carter: carterIn(walkers, doc["carter"], `${path}.carter`),
  };
}

function compileBoon(raw: unknown, path: string, goods: readonly GoodDef[]): BoonDef {
  const doc = asObject(raw, path);
  const what = asEnum(doc["what"], `${path}.what`, BOON_KINDS);
  rejectUnknownKeys(doc, path, ["what", "amount", "cords", ...(what === "output" ? ["good"] : [])]);
  return {
    what, good: what === "output" ? refIndex(goods, doc["good"], `${path}.good`, "good") : -1,
    amount: asInt(doc["amount"], `${path}.amount`, 1, 100), cords: asInt(doc["cords"], `${path}.cords`, 1, MOST_CORDS),
  };
}

function compileFeast(raw: unknown, path: string, { walkers }: KeeperRefs): FeastDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["walker", "ringsPerHundred", "foodPerHundred", "leastHundreds", "prepDays", "standDays", "mood", "moodDays"]);
  const walker = refIndex(walkers, doc["walker"], `${path}.walker`, "walker");
  if (walkers[walker]?.behaviour !== "destination") throw new ContentError(`${path}.walker`, "expected a destination walker");
  const whole = (name: string, most: number): number => asInt(doc[name], `${path}.${name}`, 1, most);
  return {
    walker, ringsPerHundred: whole("ringsPerHundred", MOST_UNITS), foodPerHundred: whole("foodPerHundred", MOST_UNITS), leastHundreds: whole("leastHundreds", 100),
    prepDays: whole("prepDays", 1000), standDays: whole("standDays", 100), mood: whole("mood", 100), moodDays: whole("moodDays", 1000),
  };
}

function compilePlace(raw: unknown, path: string, { terrain, buildings }: KeeperRefs): FeastPlaceDef {
  const doc = asObject(raw, path);
  const at = asEnum(doc["at"], `${path}.at`, ["water", "building"] as const);
  rejectUnknownKeys(doc, path, at === "water" ? ["at", "terrain", "reach"] : ["at", "building"]);
  return at === "water"
    ? { at, terrain: refIndex(terrain, doc["terrain"], `${path}.terrain`, "terrain"), reach: asInt(doc["reach"], `${path}.reach`, 1, 10) }
    : { at, building: refIndex(buildings, doc["building"], `${path}.building`, "building") };
}

export function compileKeepers(raw: unknown, refs: KeeperRefs): KeepersDef {
  const { calendar, services, goods } = refs;
  const doc = asObject(raw, "keepers");
  requireNote(doc, "keepers");
  rejectUnknownKeys(doc, "keepers", ["_note", "bondStart", "tendedPercent", "firstAskAfterDays", "silentMood", "offering", "feast", "keepers"]);
  const keepers = asArray(doc["keepers"], "keepers.keepers", 1).map((entry, i): KeeperDef => {
    const path = `keepers.keepers[${String(i)}]`;
    const row = asObject(entry, path);
    rejectUnknownKeys(row, path, ["id", "nameKey", "service", "months", "offering", "boons", "feastPlace"]);
    const months = refIndices(calendar.months, row["months"], `${path}.months`, "month", 1);
    months.forEach((month, k) => {
      if (k > 0 && month !== ((months[k - 1] as number) + 1) % calendar.months.length) throw new ContentError(`${path}.months`, "expected months that follow one another");
    });
    const boons = asArray(row["boons"], `${path}.boons`, 1).map((boon, k) => compileBoon(boon, `${path}.boons[${String(k)}]`, goods));
    boons.forEach((boon, k) => {
      for (const other of boons.slice(0, k)) {
        if (other.what === boon.what && other.good === boon.good && (other.cords >= boon.cords || other.amount >= boon.amount)) throw new ContentError(`${path}.boons[${String(k)}]`, "expected more cords and more of it than the line before");
      }
    });
    return {
      id: asId(row["id"], `${path}.id`), nameKey: asTextKey(row["nameKey"], `${path}.nameKey`), service: refIndex(services, row["service"], `${path}.service`, "service"), months,
      offering: refIndex(goods, row["offering"], `${path}.offering`, "good"), boons, feastPlace: compilePlace(row["feastPlace"], `${path}.feastPlace`, refs),
    };
  });
  requireUniqueIds(keepers.map((keeper) => keeper.id), "keepers.keepers");
  requireUniqueIds(keepers.map((keeper) => services[keeper.service]?.id ?? ""), "keepers.keepers");
  return {
    bondStart: asInt(doc["bondStart"], "keepers.bondStart", 1, MOST_CORDS), tendedPercent: asInt(doc["tendedPercent"], "keepers.tendedPercent", 1, 100),
    firstAskAfterDays: asInt(doc["firstAskAfterDays"], "keepers.firstAskAfterDays", 0, 1000), silentMood: asInt(doc["silentMood"], "keepers.silentMood", -100, 0),
    offering: compileOffering(doc["offering"], "keepers.offering", refs), feast: compileFeast(doc["feast"], "keepers.feast", refs), keepers,
  };
}

/** The Keepers who have arrived in a mission, as indices. Each needs a shrine the mission allows, and nobody may build one of a Keeper who is not there. */
export function compileArrived(raw: unknown, path: string, keepers: KeepersDef | null, allowed: readonly BuildingKindDef[]): number[] {
  const table = keepers?.keepers ?? [];
  let arrived: number[] = [];
  if (raw !== undefined) {
    const doc = asObject(raw, path);
    rejectUnknownKeys(doc, path, ["arrived"]);
    arrived = refIndices(table, doc["arrived"], `${path}.arrived`, "Keeper", 1);
  }
  table.forEach((keeper, k) => {
    const shrine = allowed.some((kind) => kind.service === keeper.service);
    if (arrived.includes(k) && !shrine) throw new ContentError(`${path}.arrived`, `the mission allows no shrine of "${keeper.id}"`);
    if (!arrived.includes(k) && shrine) throw new ContentError(`${path}.arrived`, `the mission allows a shrine of "${keeper.id}", who has not arrived`);
  });
  return arrived;
}
