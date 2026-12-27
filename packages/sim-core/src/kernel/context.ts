// Building a SimContext: the state of a new city from a map, and the derived data that
// goes with any state, new or loaded. `api/sim.ts` wraps a context in the public Sim.
import type { ContentDb, MapDoc, MissionDef } from "@rc/content";
import { createBuildingStore } from "../entities/buildings";
import { createLists, createWide } from "../entities/tables";
import { createWalkerStore } from "../entities/walkers";
import { MAX_MAP_SIDE, createGrid } from "../grid/grid";
import type { Grid } from "../grid/grid";
import { walkableTerrain } from "../grid/regions";
import { createPathQueue } from "../routing/queue";
import { startFlood } from "../systems/flood/flood";
import { BOOK_FIELDS } from "../systems/goods/book";
import { ANNAL_WIDTH } from "../systems/mission/annals";
import { LEDGER_LINES, MISSION_PLAYING, readMissionStart } from "../systems/mission/mission";
import { knotsOfMission } from "../systems/mission/knots";
import { readWareOrder } from "../systems/mission/order";
import { QUESTION_FIELDS, readCouncilQuestions } from "../systems/mission/question";
import { readCouncilSteps } from "../systems/mission/steps";
import { readGuests } from "../systems/mission/guest-state";
import { readFamilies } from "../systems/families/family-state";
import { readWorks } from "../systems/works/works-state";
import { readTrade } from "../systems/trade/trade-state";
import { readValley } from "../systems/mission/valley-state";
import { readComing, readKeepers } from "../systems/keepers/keeper-state";
import { moreCallers, readVisitors } from "../systems/mission/visitor-state";
import { readFamilyWave } from "../systems/mission/wave";
import { createDerived, rebuildDerivedLayers } from "./derived";
import { SimLoadError } from "./errors";
import { createRngState } from "./rng";
import type { SimContext, SimState } from "./state";

export const INITIAL_STORE_CAPACITY = 64;

/**
 * The first tile on the map's edge whose terrain can be walked, going round clockwise from
 * the north-west corner, or -1. Used when a map names no entry or exit point.
 */
export function firstEdgeTile(grid: Grid, walkable: Uint8Array): number {
  const { width, height } = grid;
  const terrain = grid.layers.terrain;
  for (let x = 0; x < width; x++) if (walkable[terrain[x] as number] === 1) return x;
  for (let y = 1; y < height; y++) if (walkable[terrain[y * width + width - 1] as number] === 1) return y * width + width - 1;
  for (let x = width - 2; x >= 0; x--) if (walkable[terrain[(height - 1) * width + x] as number] === 1) return (height - 1) * width + x;
  for (let y = height - 2; y >= 1; y--) if (walkable[terrain[y * width] as number] === 1) return y * width;
  return -1;
}

function pointTile(point: unknown, width: number, height: number, what: string): number {
  const p = point as { readonly x?: unknown; readonly y?: unknown } | null;
  if (typeof p !== "object" || p === null || typeof p.x !== "number" || typeof p.y !== "number"
    || (p.x | 0) !== p.x || (p.y | 0) !== p.y || p.x < 0 || p.y < 0 || p.x >= width || p.y >= height) {
    throw new SimLoadError("load.badShape", what);
  }
  return p.y * width + p.x;
}

/**
 * The state of a new city on a map, before any derived data exists. Throws SimLoadError
 * when the map document is not usable with this content.
 */
export function newState(content: ContentDb, map: MapDoc, mission: MissionDef, seed: number): SimState {
  const { width, height } = map;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > MAX_MAP_SIDE || height > MAX_MAP_SIDE) {
    throw new SimLoadError("load.badShape", "map size");
  }
  const tiles = width * height;
  if (map.layers.terrain.length !== tiles || map.layers.height.length !== tiles) {
    throw new SimLoadError("load.badShape", "map layer length");
  }
  if (!Number.isInteger(seed)) throw new SimLoadError("load.badShape", "seed must be an integer");
  const grid = createGrid(width, height);
  const terrainMap = new Int32Array(map.terrainIds.length).fill(-1);
  for (let i = 0; i < map.terrainIds.length; i++) {
    for (let j = 0; j < content.terrain.length; j++) {
      if (content.terrain[j]?.id === map.terrainIds[i]) terrainMap[i] = j;
    }
  }
  for (let t = 0; t < tiles; t++) {
    const saved = map.layers.terrain[t] as number;
    const current = saved < terrainMap.length ? (terrainMap[saved] as number) : -1;
    if (current < 0) {
      throw new SimLoadError("load.unknownContentId", `map terrain "${String(map.terrainIds[saved])}" (index ${String(saved)})`);
    }
    grid.layers.terrain[t] = current;
  }
  grid.layers.height.set(map.layers.height);
  if (map.layers.fertility !== undefined) {
    if (map.layers.fertility.length !== tiles) throw new SimLoadError("load.badShape", "map fertility layer length");
    grid.layers.fertility.set(map.layers.fertility);
  }
  const resourceIds = map.resourceIds === undefined ? [] : [...map.resourceIds];
  if (map.layers.resource !== undefined) {
    if (map.layers.resource.length !== tiles) throw new SimLoadError("load.badShape", "map resource layer length");
    for (let t = 0; t < tiles; t++) {
      if ((map.layers.resource[t] as number) > resourceIds.length) throw new SimLoadError("load.badShape", "map resource layer names no resource id");
    }
    grid.layers.resource.set(map.layers.resource);
  }
  // Where families walk in and out: the map's own points, else the first edge tile.
  const edge = firstEdgeTile(grid, walkableTerrain(content));
  const entry = map.entry === undefined ? edge : pointTile(map.entry, width, height, "map entry point");
  const exit = map.exit === undefined ? edge : pointTile(map.exit, width, height, "map exit point");
  // The map's low water wins over the flood table's (each map is cut for its own level).
  const tableLow = (content as { readonly flood?: { readonly lowWaterLevel?: number } | null }).flood?.lowWaterLevel ?? 0;
  const lowWaterLevel = map.lowWaterLevel === undefined ? tableLow : map.lowWaterLevel;
  if ((lowWaterLevel | 0) !== lowWaterLevel || lowWaterLevel < 0 || lowWaterLevel > 255) throw new SimLoadError("load.badShape", "map low water level");
  // A mission with start values is a real one; a bare id is a sandbox (kernel/state.ts).
  const spec = mission as MissionDef & { readonly maxHousingTier?: unknown };
  const start = readMissionStart(content, mission);
  const questions = readCouncilQuestions(content, mission);
  const order = readWareOrder(content, mission);
  const wave = readFamilyWave(mission);
  const knotsOn = knotsOfMission(content, mission);
  const maxTier = typeof spec.maxHousingTier === "number" && (spec.maxHousingTier | 0) === spec.maxHousingTier
    && spec.maxHousingTier >= 0 && spec.maxHousingTier < content.housing.tiers.length ? spec.maxHousingTier + 1 : 0;
  const visitors = readVisitors(content, mission);
  const guests = readGuests(content, mission, visitors);
  visitors.callers.push(...moreCallers(content, mission));
  return {
    seed: seed | 0,
    tick: start.startTick,
    seqInTick: 0,
    floodStrength: 0,
    floodNextPlusOne: 0,
    floodForecastPlusOne: 0,
    lowWaterLevel,
    sandbox: start.sandbox,
    funds: start.startFunds,
    maxTierPlusOne: maxTier,
    entryPlusOne: entry + 1,
    exitPlusOne: exit + 1,
    migrantsDue: start.founders,
    undoKind: 0,
    undoRefund: 0,
    undoUsed: 0,
    floodPresetPlusOne: 0,
    startTick: start.startTick,
    startFunds: start.startFunds,
    councilPaysWages: start.councilPaysWages,
    missionLimits: start.missionLimits,
    missionStatus: MISSION_PLAYING,
    wonTickPlusOne: 0,
    goalsMet: 0,
    devCommandsUsed: 0,
    yearlyAllowance: start.yearlyAllowance,
    lowFunds: start.lowFunds,
    rescueGiftSent: 0,
    councilGrainDue: start.councilGrain,
    debtLimit: start.debtLimit,
    debtSelective: start.debtSelective,
    rescueGift: start.rescueGift,
    councilStepsPaid: 0,
    fireFreeDays: 0,
    townStood: 0,
    famineMonths: 0,
    thirstMonths: 0,
    fewMonths: 0,
    lowHealthMonths: 0,
    discontentMonths: 0,
    questionFromYear: questions.fromYear,
    questionAskDays: questions.askDays,
    questionAnswerDays: questions.answerDays,
    questionYear: 0,
    questionStage: 0,
    questionRowPlusOne: 0,
    questionTarget: 0,
    questionSinceDay: 0,
    questionAnswerBy: 0,
    questionLastDay: 0,
    questionBroken: 0,
    questionsMet: 0,
    questionsMissed: 0,
    questionsDeclined: 0,
    townRules: content.town === null ? 0 : 1,
    taxStep: content.economy.defaultTaxStep,
    wageStep: content.labour.defaultWageStep,
    maxFamilies: start.maxFamilies,
    fullStoreYear: 0,
    orderNext: order.next,
    orderStage: 0,
    orderAsked: 0,
    orderTaken: 0,
    orderSent: 0,
    orderValue: 0,
    orderLastDay: 0,
    waveFamilies: wave.families,
    waveAtResidents: wave.atResidents,
    waveLeadMonths: wave.leadMonths,
    waveStage: 0,
    waveDay: 0,
    floodWeights: new Int32Array(0),
    ledgerThisYear: new Int32Array(LEDGER_LINES.length),
    ledgerLastYear: new Int32Array(LEDGER_LINES.length),
    allowedBuildings: start.allowedBuildings,
    allowedRoads: start.allowedRoads,
    debtKinds: start.debtKinds,
    sectorOrder: Uint8Array.from(content.labour.sectors, (_, index) => index),
    sectorsOff: new Uint8Array(content.labour.sectors.length),
    goals: start.goals,
    councilSteps: readCouncilSteps(content, mission),
    councilQuestions: questions.rows,
    questionsAsked: new Int32Array(questions.rows.length / QUESTION_FIELDS),
    annals: new Int32Array(0),
    annalNow: new Int32Array(ANNAL_WIDTH),
    bookNow: new Int32Array(BOOK_FIELDS.length * content.goods.length),
    bookLast: new Int32Array(BOOK_FIELDS.length * content.goods.length),
    knotsOn,
    knotsTied: new Uint8Array(knotsOn.length),
    knotMonths: new Int32Array(knotsOn.length),
    orderTerms: order.terms,
    orderGoods: order.goods,
    visitors,
    guests,
    keepers: readKeepers(content, mission),
    keepersComing: readComing(content, mission),
    families: readFamilies(content, mission, seed | 0, INITIAL_STORE_CAPACITY),
    works: readWorks(content, INITIAL_STORE_CAPACITY),
    valley: readValley(content, mission),
    trade: readTrade(content, mission),
    rng: createRngState(seed | 0),
    grid,
    buildings: createBuildingStore(INITIAL_STORE_CAPACITY),
    walkers: createWalkerStore(INITIAL_STORE_CAPACITY),
    queue: [],
    pathQueue: createPathQueue(INITIAL_STORE_CAPACITY),
    undoPieces: new Int32Array(0),
    freshRoads: new Int32Array(0),
    stock: createWide(Uint16Array, content.goods.length, INITIAL_STORE_CAPACITY),
    policy: createWide(Uint16Array, content.goods.length, INITIAL_STORE_CAPACITY),
    serviceUntil: createWide(Int32Array, content.services.length, INITIAL_STORE_CAPACITY),
    routes: createLists(INITIAL_STORE_CAPACITY),
    traces: createLists(INITIAL_STORE_CAPACITY),
    mapId: map.id,
    missionId: mission.id,
    resourceIds,
    log: [],
  };
}

/**
 * The context of a state. For a new city pass its mission: the mission's start values
 * are written into the state first. For a loaded state pass null. All derived data,
 * the derived grid layers included, is built from scratch.
 */
export function contextFor(state: SimState, content: ContentDb, mission: MissionDef | null): SimContext {
  const derived = createDerived(state, content, mission);
  if (mission !== null) startFlood(state, derived.flood, content.calendar);
  rebuildDerivedLayers(state, derived, content);
  return { state, content, events: [], derived, pathResults: [] };
}

/** A new city and its context. */
export function newCity(content: ContentDb, map: MapDoc, mission: MissionDef, seed: number): SimContext {
  return contextFor(newState(content, map, mission, seed), content, mission);
}
