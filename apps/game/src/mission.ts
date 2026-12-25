// A mission as the game opens it: its data set, its frozen map from the game's own files, and
// a new city on it. Mission 1 is part of the first download; every later mission is fetched
// when it is opened.

import { loadContentFor, type ContentDb, type MissionSpec } from "@rc/content";
import { decodeMap, joinMapForSim, type MapData } from "@rc/map-tools";
import { MissionFilesError } from "@rc/save";
import { createSim, type Sim } from "@rc/sim-core";

import layersUrl from "../../../packages/content/data/missions/m01_first_furrow/layers.bin?url";
import mapText from "../../../packages/content/data/missions/m01_first_furrow/map.json?raw";
import { SECOND_MISSION, knownMission } from "./campaign";

export interface LoadedMission {
  readonly content: ContentDb;
  readonly mission: MissionSpec;
  readonly map: MapData;
  /** Founds a new city that stands at the mission's start date. */
  found(seed: number): Sim;
}

interface MissionFiles {
  readonly base: ContentDb;
  readonly mapText: string;
  readonly layers: Uint8Array;
}

async function filesOf(id: string): Promise<MissionFiles> {
  try {
    const [base, map] = await Promise.all([loadContentFor(id), id === SECOND_MISSION ? import("./mission2Files") : { layersUrl, mapText }]);
    const response = await fetch(map.layersUrl);
    if (!response.ok) throw new Error(`map layers: HTTP ${String(response.status)}`);
    return { base, mapText: map.mapText, layers: new Uint8Array(await response.arrayBuffer()) };
  } catch (error) {
    throw new MissionFilesError(`${id}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function readMission(id: string): Promise<LoadedMission> {
  const { base, layers, ...files } = await filesOf(id);
  const mission = base.missions.find((found) => found.id === id);
  if (mission === undefined) throw new Error(`the content has no mission ${id}`);
  const decoded = decodeMap(files.mapText, layers, mission.mapHash === null ? {} : { expectedHash: mission.mapHash });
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

const read = new Map<string, Promise<LoadedMission>>();

/**
 * The mission, fetched once for the page. What could not be fetched is asked for anew the next
 * time (`MissionFilesError`).
 */
export function loadMission(id: string): Promise<LoadedMission> {
  if (knownMission(id) === null) return Promise.reject(new Error(`the game has no mission ${id}`));
  const known = read.get(id);
  if (known !== undefined) return known;
  const loading = readMission(id);
  read.set(id, loading);
  loading.catch(() => read.delete(id));
  return loading;
}
