// Where the towns of the valley stand on the Valley Map (data/valley-map.json; D_valley_map). For the interface only, so it is
// kept apart from ContentDb, and it comes with the set of the routes: a mission without partner towns has no such map.

import raw from "../data/valley-map.json";
import { asArray, asId, asInt, asObject, ContentError, rejectUnknownKeys, requireNote, requireUniqueIds } from "./schema/validate";

/** A point of the picture: along the river from its upper end to the sea, and across the valley; each 0 to 100. */
export type ValleyPoint = readonly [along: number, across: number];

export interface ValleyPlaceDef {
  /** The plain id by which a mission names a partner or a neighbour who asks. */
  readonly id: string;
  /** The mission in which the player governs it; null for a town that is never the player's. */
  readonly mission: string | null;
  readonly at: ValleyPoint;
}

export interface ValleyMapDef {
  /** The middle of the water, from the upper end to the sea. */
  readonly river: readonly ValleyPoint[];
  /** Where a town stands that the map does not know. */
  readonly elsewhere: ValleyPoint;
  readonly places: readonly ValleyPlaceDef[];
}

function point(value: unknown, path: string): ValleyPoint {
  const pair = asArray(value, path, 2);
  if (pair.length !== 2) throw new ContentError(path, "two numbers");
  return [asInt(pair[0], `${path}[0]`, 0, 100), asInt(pair[1], `${path}[1]`, 0, 100)];
}

export function compileValleyMap(value: unknown): ValleyMapDef {
  const path = "valley-map";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "river", "elsewhere", "places"]);
  const river = asArray(doc["river"], `${path}.river`, 2).map((one, i) => point(one, `${path}.river[${String(i)}]`));
  river.forEach(([along], i) => {
    const before = river[i - 1];
    if (before !== undefined && along <= before[0]) throw new ContentError(`${path}.river[${String(i)}]`, "further down the river than the point before");
  });
  if (river[0]?.[0] !== 0 || river.at(-1)?.[0] !== 100) throw new ContentError(`${path}.river`, "a river from 0 to 100");
  const places = asArray(doc["places"], `${path}.places`, 1).map((entry, i): ValleyPlaceDef => {
    const at = `${path}.places[${String(i)}]`;
    const row = asObject(entry, at);
    rejectUnknownKeys(row, at, ["id", "mission", "at"]);
    return { id: asId(row["id"], `${at}.id`), mission: row["mission"] === undefined ? null : asId(row["mission"], `${at}.mission`), at: point(row["at"], `${at}.at`) };
  });
  requireUniqueIds(places.map((place) => place.id), `${path}.places`);
  return { river, elsewhere: point(doc["elsewhere"], `${path}.elsewhere`), places };
}

let compiled: ValleyMapDef | null = null;
export const loadValleyMap = (): ValleyMapDef => (compiled ??= compileValleyMap(raw));
