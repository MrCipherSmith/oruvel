// The join of a frozen map with the simulation (M1-11; MAP-M4): from a decoded map, the
// compiled content and the mission that names the map, the three things `createSim` takes.
//
//   const start = joinMapForSim(content, decoded, mission);
//   if (start.ok) createSim(start.value.content, start.value.map, start.value.mission, seed);
//
// JOIN NOTE. `MapDoc`, the simulation's map type, holds terrain and height today. This
// module hands over everything a map says about the simulation's own state, under the
// names below, in a document that IS a `MapDoc` (so `createSim` takes it as it is):
//
//   layers.fertility   read by nobody yet: the grid layer `fertility` starts at 0
//   layers.resource    read by nobody yet: the grid layer `resource` stays 0
//   resourceIds        the map's own id table for `layers.resource`
//   entry, exit        read by nobody yet: no system sends anyone in or out
//   lowWaterLevel      NOT read from the map: the flood system takes it from the content's
//                      flood table. Until `createSim` reads it here, the join returns a
//                      copy of the content whose flood table carries the map's level; a
//                      city saved from that content must be loaded with it too
//                      (`contentForMap`).
//
// When `MapDoc` gains these fields, `SimMapDoc` becomes an alias and `contentForMap`
// goes away; nothing else here changes.
import type { ContentDb, MapDoc, MissionSpec } from "@rc/content";
import type { DecodedMap } from "./codec";
import type { MapData, MapPoint } from "./model";
import { mapFail, mapOk } from "./result";
import type { MapResult } from "./result";

/** A map as the simulation should receive it: `MapDoc` and the fields it does not have yet. */
export interface SimMapDoc extends MapDoc {
  /** Resource string ids in the index order used by `layers.resource` (value = index + 1). */
  readonly resourceIds: readonly string[];
  /** Height step of the water surface at low water on this map: river tiles lie at or below it. */
  readonly lowWaterLevel: number;
  /** Tile on a map edge where migrants and caravans walk in. */
  readonly entry: MapPoint;
  /** Tile on a map edge where they leave. */
  readonly exit: MapPoint;
  readonly layers: MapDoc["layers"] & {
    /** Row-major starting value of the grid layer `fertility`, 0..255. */
    readonly fertility: Uint8Array;
    /** Row-major; 0 = nothing, else index into `resourceIds` plus one. */
    readonly resource: Uint8Array;
  };
}

/** The arguments of `createSim` for a mission on its frozen map (the seed is the caller's). */
export interface SimStart {
  /** The content with the map's low-water level in its flood table. Load saves of this city with it. */
  readonly content: ContentDb;
  readonly map: SimMapDoc;
  readonly mission: MissionSpec;
}

/** The simulation's view of a map. The layers are shared with `map`, not copied. */
export function toSimMapDoc(map: MapData): SimMapDoc {
  return {
    id: map.id,
    width: map.width,
    height: map.height,
    terrainIds: map.terrainIds,
    resourceIds: map.resourceIds,
    lowWaterLevel: map.water.lowWaterLevel,
    entry: map.entry,
    exit: map.exit,
    layers: {
      terrain: map.layers.terrain,
      height: map.layers.height,
      fertility: map.layers.fertility,
      resource: map.layers.resource,
    },
  };
}

/**
 * The content as a city on this map needs it today: the same tables, with the map's
 * low-water level in the flood table. `version` and `dataVersion` are unchanged.
 */
export function contentForMap(content: ContentDb, map: Pick<MapData, "water">): ContentDb {
  if (content.flood.lowWaterLevel === map.water.lowWaterLevel) return content;
  return { ...content, flood: { ...content.flood, lowWaterLevel: map.water.lowWaterLevel } };
}

/**
 * Joins a decoded frozen map with the mission that names it. Fails with a reason code
 * when the mission names another map (id, hash or size; a mission whose map hash is still
 * null names no frozen map), when the map uses a terrain the content does not have, or
 * when the map was shaped for other flood peaks than the content's flood table gives.
 */
export function joinMapForSim(content: ContentDb, decoded: DecodedMap, mission: MissionSpec): MapResult<SimStart> {
  const { map, hash } = decoded;
  if (mission.mapId !== map.id) {
    return mapFail("map.join.missionMismatch", `mission ${mission.id} names map "${mission.mapId}", this is "${map.id}"`);
  }
  if (mission.mapHash !== hash) {
    return mapFail("map.join.missionMismatch", `mission ${mission.id} names map hash ${String(mission.mapHash)}, this map is ${hash}`);
  }
  if (mission.mapWidth !== map.width || mission.mapHeight !== map.height) {
    return mapFail(
      "map.join.missionMismatch",
      `mission ${mission.id} names a ${String(mission.mapWidth)}x${String(mission.mapHeight)} map, this one is ${String(map.width)}x${String(map.height)}`,
    );
  }
  for (const id of map.terrainIds) {
    if (!content.terrain.some((kind) => kind.id === id)) return mapFail("map.join.unknownTerrain", id);
  }
  // The map's height bands were cut for these peaks, one band per strength.
  const peaks = content.flood.strengths.map((strength) => strength.peakLevelSteps);
  const shaped = map.water.floodSteps;
  if (peaks.length !== shaped.length || peaks.some((steps, i) => steps !== shaped[i])) {
    return mapFail("map.join.floodMismatch", `map is shaped for peaks ${shaped.join(" ")}, content gives ${peaks.join(" ")}`);
  }
  return mapOk({ content: contentForMap(content, map), map: toSimMapDoc(map), mission });
}
