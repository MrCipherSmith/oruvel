// data/keepers.json, and the block `keepers` of a mission file: which of them have arrived there.
import type { KeeperDef, KeepersDef } from "../schema/keepers";
import { MOST_CORDS } from "../schema/keepers";
import type { BuildingKindDef, CalendarDef, ServiceDef } from "../schema/types";
import { ContentError, asArray, asId, asInt, asObject, asTextKey, refIndex, refIndices, rejectUnknownKeys, requireNote, requireUniqueIds } from "../schema/validate";

export function compileKeepers(raw: unknown, calendar: CalendarDef, services: readonly ServiceDef[]): KeepersDef {
  const doc = asObject(raw, "keepers");
  requireNote(doc, "keepers");
  rejectUnknownKeys(doc, "keepers", ["_note", "bondStart", "tendedPercent", "keepers"]);
  const keepers = asArray(doc["keepers"], "keepers.keepers", 1).map((entry, i): KeeperDef => {
    const path = `keepers.keepers[${String(i)}]`;
    const row = asObject(entry, path);
    rejectUnknownKeys(row, path, ["id", "nameKey", "service", "months"]);
    const months = refIndices(calendar.months, row["months"], `${path}.months`, "month", 1);
    months.forEach((month, k) => {
      if (k > 0 && month !== ((months[k - 1] as number) + 1) % calendar.months.length) throw new ContentError(`${path}.months`, "expected months that follow one another");
    });
    return { id: asId(row["id"], `${path}.id`), nameKey: asTextKey(row["nameKey"], `${path}.nameKey`), service: refIndex(services, row["service"], `${path}.service`, "service"), months };
  });
  requireUniqueIds(keepers.map((keeper) => keeper.id), "keepers.keepers");
  requireUniqueIds(keepers.map((keeper) => services[keeper.service]?.id ?? ""), "keepers.keepers");
  return { bondStart: asInt(doc["bondStart"], "keepers.bondStart", 0, MOST_CORDS), tendedPercent: asInt(doc["tendedPercent"], "keepers.tendedPercent", 1, 100), keepers };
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
