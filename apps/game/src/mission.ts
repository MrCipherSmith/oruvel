// Mission 1: its frozen map from the game's own files, and a new city on it.

import { loadContentFor, type ContentDb, type MissionSpec } from "@rc/content";
import { decodeMap, joinMapForSim, type MapData } from "@rc/map-tools";
import { createSim, type Sim } from "@rc/sim-core";

import layersUrl from "../../../packages/content/data/missions/m01_first_furrow/layers.bin?url";
import mapText from "../../../packages/content/data/missions/m01_first_furrow/map.json?raw";

export const FIRST_MISSION = "m01_first_furrow";

export interface LoadedMission {
  readonly content: ContentDb;
  readonly mission: MissionSpec;
  readonly map: MapData;
  /** Founds a new city that stands at the mission's start date. */
  found(seed: number): Sim;
}

export async function loadFirstMission(): Promise<LoadedMission> {
  const response = await fetch(layersUrl);
  if (!response.ok) throw new Error(`map layers: HTTP ${String(response.status)}`);
  const layers = new Uint8Array(await response.arrayBuffer());
  const base = await loadContentFor(FIRST_MISSION);
  const mission = base.missions.find((found) => found.id === FIRST_MISSION);
  if (mission === undefined) throw new Error(`the content has no mission ${FIRST_MISSION}`);
  const decoded = decodeMap(mapText, layers, mission.mapHash === null ? {} : { expectedHash: mission.mapHash });
  if (!decoded.ok) throw new Error(`${decoded.reason}: ${decoded.detail}`);
  const joined = joinMapForSim(base, decoded.value, mission);
  if (!joined.ok) throw new Error(`${joined.reason}: ${joined.detail}`);
  const start = joined.value;
  return {
    content: start.content,
    mission,
    map: decoded.value.map,
    found: (seed) => createSim(start.content, start.map, start.mission, seed),
  };
}
