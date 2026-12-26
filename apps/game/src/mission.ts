// A mission as the game opens it: its data set, its frozen map from the game's own files, and
// a new city on it. Mission 1 is part of the first download; every later mission is fetched
// when it is opened.

import { loadContentFor, loadTextsFor, type ContentDb, type MissionSpec, type TextCatalogues, type ValleyMapDef } from "@rc/content";
import { decodeMap, joinMapForSim, type MapData } from "@rc/map-tools";
import { MissionFilesError } from "@rc/save";
import { createSim, type Sim } from "@rc/sim-core";

import layersUrl from "../../../packages/content/data/missions/m01_first_furrow/layers.bin?url";
import mapText from "../../../packages/content/data/missions/m01_first_furrow/map.json?raw";
import { FIRST_MISSION, knownMission } from "./campaign";

/**
 * The maps of the later missions, by folder. The text is a file of its own for each, fetched when
 * the mission is opened; of the layers only the address is here. The build names both files after
 * their mission and keeps them out of the first download (build/laterMissions.ts).
 */
const LATER_MAPS = import.meta.glob<string>(["../../../packages/content/data/missions/*/map.json", "!**/m01_first_furrow/**"], { query: "?raw", import: "default" });
const LATER_LAYERS = import.meta.glob<string>(["../../../packages/content/data/missions/*/layers.bin", "!**/m01_first_furrow/**"], { query: "?url", import: "default", eager: true });

/** The map's files of a mission. One without a map of its own is refused: it must not be played on another's. */
async function mapOf(id: string): Promise<{ readonly layersUrl: string; readonly mapText: string }> {
  if (id === FIRST_MISSION) return { layersUrl, mapText };
  const folder = `../../../packages/content/data/missions/${id}`;
  const text = LATER_MAPS[`${folder}/map.json`];
  const layers = LATER_LAYERS[`${folder}/layers.bin`];
  if (text === undefined || layers === undefined) throw new Error("the build has no map of this mission");
  return { layersUrl: layers, mapText: await text() };
}

export interface LoadedMission {
  readonly content: ContentDb;
  readonly mission: MissionSpec;
  readonly map: MapData;
  /** What only this mission says, fetched with it: to be made known to the interface before its town is shown. */
  readonly texts: TextCatalogues;
  /** Where the towns stand on the Valley Map (D_valley_map); null in a mission without partner towns. */
  readonly valleyMap: ValleyMapDef | null;
  /** Founds a new city that stands at the mission's start date. */
  found(seed: number): Sim;
}

interface MissionFiles {
  readonly base: ContentDb;
  readonly mapText: string;
  readonly layers: Uint8Array;
  readonly texts: TextCatalogues;
  readonly valleyMap: ValleyMapDef | null;
}

/**
 * What a mission with Keepers says of them (D_keepers_page): one file for all such missions, fetched with the first of
 * them. A mission without Keepers never asks for it.
 */
async function withKeeperTexts(content: ContentDb, own: TextCatalogues): Promise<TextCatalogues> {
  if (content.keepers === null) return own;
  const { keeperTexts } = await import("@rc/content/keepers");
  return { ru: { ...keeperTexts.ru, ...own.ru }, en: { ...keeperTexts.en, ...own.en } };
}

/** The same for partner towns, for neighbours who ask and for the valley's share (D_trade_pages); with partner towns the Valley Map comes too. */
async function withRoutes(content: ContentDb, id: string, own: TextCatalogues): Promise<{ readonly texts: TextCatalogues; readonly valleyMap: ValleyMapDef | null }> {
  const mission = content.missions.find((one) => one.id === id);
  if (mission === undefined || (mission.trade === null && mission.requests === null && mission.valleySharePercent === 0)) return { texts: own, valleyMap: null };
  const { loadValleyMap, routeTexts } = await import("@rc/content/routes");
  return { texts: { ru: { ...routeTexts.ru, ...own.ru }, en: { ...routeTexts.en, ...own.en } }, valleyMap: mission.trade === null ? null : loadValleyMap() };
}

async function filesOf(id: string): Promise<MissionFiles> {
  try {
    const [base, own, map] = await Promise.all([loadContentFor(id), loadTextsFor(id), mapOf(id)]);
    const routes = await withRoutes(base, id, own);
    const texts = await withKeeperTexts(base, routes.texts);
    const response = await fetch(map.layersUrl);
    if (!response.ok) throw new Error(`map layers: HTTP ${String(response.status)}`);
    return { base, texts, valleyMap: routes.valleyMap, mapText: map.mapText, layers: new Uint8Array(await response.arrayBuffer()) };
  } catch (error) {
    throw new MissionFilesError(`${id}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function readMission(id: string): Promise<LoadedMission> {
  const { base, layers, texts, valleyMap, ...files } = await filesOf(id);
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
    texts,
    valleyMap,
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
