// Kind tables: roads, walkers and buildings.
//
// A kind's record may be spread over two documents. The kernel tables (data/roads.json,
// data/buildings/core.json, data/walkers/core.json) give each kind its id, name, footprint
// and patrol; the rule documents (data/road-rules.json, data/buildings/set-*.json,
// data/walkers/set-*.json) add rule sheets for those kinds by id and define further kinds
// in full. Index order is: kernel kinds in file order, then the rule documents' new kinds.
// A kind that no sheet names keeps neutral values (no cost, no workers, the general road rule).
import {
  BUILDING_ROLES, GOOD_CATEGORIES, ROAD_ACCESS_RULES, WALKER_BEHAVIOURS,
} from "../schema/types";
import { ROUTE_KINDS } from "../schema/trade";
import type {
  ReserveDef, SpreadDef,
  BridgeDef, BuildingKindDef, BuildingRole, CalendarDef, GoodDef, PatrolDef, PlotDef, RoadKindDef, SectorDef,
  ServiceDef, StorageDef, TerrainKindDef, VendorDef, WalkerKindDef, WalkersDef, WaterSourceDef,
} from "../schema/types";
import {
  ContentError, asArray, asEnum, asEnumList, asId, asInt, asObject, asTextKey, optBool, optInt, refIndex,
  refIndices, rejectUnknownKeys, requireNote, requireUniqueIds,
} from "../schema/validate";
import type { RawObject } from "../schema/validate";
import { compileMonument } from "./works";
import { carterIn, checkChains, compileProducer, compileSite, compileStamp } from "./town";

// Structural limits of the state encoding, not gameplay rules: tile layers and entity
// columns store kind indices in 8 or 16 bits.
const MAX_ROAD_KINDS = 255; // the road layer keeps 0 for "no road"
const MAX_ENTITY_KINDS = 65536;
// Widest values the validators accept. They catch typing slips; they are not tunables.
const MAX_AMOUNT = 1000000;
const MAX_TILES = 1000;
const MAX_FOOTPRINT = 64;

// ---------------------------------------------------------------------------------------
// Roads
// ---------------------------------------------------------------------------------------

type RoadDraft = { -readonly [K in keyof RoadKindDef]: RoadKindDef[K] };

function compileBridge(raw: unknown, path: string, terrain: readonly TerrainKindDef[]): BridgeDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["maxSpan", "over"]);
  const over = refIndices(terrain, doc["over"], `${path}.over`, "terrain", 1);
  // A terrain that takes roads needs no bridge, and a bridge there could not be told from a road.
  for (const index of over) if (terrain[index]?.roadable === true || terrain[index]?.buildable === true) throw new ContentError(`${path}.over`, `${String(terrain[index]?.id)} is ground, not water`);
  return { maxSpan: asInt(doc["maxSpan"], `${path}.maxSpan`, 1, MAX_FOOTPRINT), over };
}

export function compileRoads(raw: unknown, rawRules: unknown, terrain: readonly TerrainKindDef[]): RoadKindDef[] {
  const doc = asObject(raw, "roads");
  requireNote(doc, "roads");
  const kinds = asArray(doc["kinds"], "roads.kinds", 1).map((entry, i): RoadDraft => {
    const path = `roads.kinds[${String(i)}]`;
    const kind = asObject(entry, path);
    return { id: asId(kind["id"], `${path}.id`), nameKey: asTextKey(kind["nameKey"], `${path}.nameKey`), cost: 0, speedBonusPercent: 0, maxStep: 0, paving: null, desirability: null, bridge: null };
  });
  if (kinds.length > MAX_ROAD_KINDS) throw new ContentError("roads.kinds", "too many kinds");
  requireUniqueIds(kinds.map((k) => k.id), "roads.kinds");

  const rules = asObject(rawRules, "roadRules");
  requireNote(rules, "roadRules");
  rejectUnknownKeys(rules, "roadRules", ["_note", "kinds"]);
  const sheets = asArray(rules["kinds"], "roadRules.kinds", 0);
  const seen: string[] = [];
  for (let i = 0; i < sheets.length; i++) {
    const path = `roadRules.kinds[${String(i)}]`;
    const sheet = asObject(sheets[i], path);
    rejectUnknownKeys(sheet, path, ["id", "cost", "speedBonusPercent", "maxStep", "bridge"]);
    const kind = kinds[refIndex(kinds, sheet["id"], `${path}.id`, "road")] as RoadDraft;
    seen.push(kind.id);
    kind.cost = asInt(sheet["cost"], `${path}.cost`, 0, MAX_AMOUNT);
    kind.speedBonusPercent = optInt(sheet["speedBonusPercent"], `${path}.speedBonusPercent`, 0, 1000, 0);
    kind.maxStep = asInt(sheet["maxStep"], `${path}.maxStep`, 0, 255);
    if (sheet["bridge"] !== undefined) kind.bridge = compileBridge(sheet["bridge"], `${path}.bridge`, terrain);
  }
  requireUniqueIds(seen, "roadRules.kinds");
  return kinds;
}

// ---------------------------------------------------------------------------------------
// Walkers
// ---------------------------------------------------------------------------------------

const WALKER_GLOBALS = [
  "serviceRadius", "recentMemory", "traceCount", "cartSearchLimit", "patrolFreshWeight", "openGroundWeight", "pathBudgetPerTick", "pathLandRequestUnits",
] as const;
const WALKER_SHEET_KEYS = ["id", "nameKey", "behaviour", "carry", "offRoad"];

interface WalkerDraft { id: string; nameKey: string; behaviour: WalkerKindDef["behaviour"]; carry: number; offRoad: boolean }

export function compileWalkers(files: readonly unknown[], ruleFiles: readonly unknown[]): WalkersDef {
  let ticksPerTile = 0;
  const kinds: WalkerDraft[] = [];
  for (let f = 0; f < files.length; f++) {
    const filePath = `walkers[${String(f)}]`;
    const doc = asObject(files[f], filePath);
    requireNote(doc, filePath);
    if (doc["ticksPerTile"] !== undefined) {
      if (ticksPerTile !== 0) throw new ContentError(`${filePath}.ticksPerTile`, "defined twice");
      ticksPerTile = asInt(doc["ticksPerTile"], `${filePath}.ticksPerTile`, 1, 10000);
    }
    const rawKinds = asArray(doc["kinds"], `${filePath}.kinds`, 0);
    for (let i = 0; i < rawKinds.length; i++) {
      const path = `${filePath}.kinds[${String(i)}]`;
      const kind = asObject(rawKinds[i], path);
      kinds.push({
        id: asId(kind["id"], `${path}.id`),
        nameKey: asTextKey(kind["nameKey"], `${path}.nameKey`),
        behaviour: "patrol",
        carry: 0,
        offRoad: false,
      });
    }
  }
  if (ticksPerTile === 0) throw new ContentError("walkers", "ticksPerTile is missing");
  requireUniqueIds(kinds.map((k) => k.id), "walkers.kinds");

  const globals: Record<(typeof WALKER_GLOBALS)[number], number> = {
    serviceRadius: -1, recentMemory: -1, traceCount: -1, cartSearchLimit: -1, patrolFreshWeight: -1, openGroundWeight: -1, pathBudgetPerTick: -1, pathLandRequestUnits: -1,
  };
  const sheeted: string[] = [];
  for (let f = 0; f < ruleFiles.length; f++) {
    const filePath = `walkerRules[${String(f)}]`;
    const doc = asObject(ruleFiles[f], filePath);
    requireNote(doc, filePath);
    rejectUnknownKeys(doc, filePath, ["_note", "kinds", ...WALKER_GLOBALS]);
    for (const key of WALKER_GLOBALS) {
      if (doc[key] === undefined) continue;
      if (globals[key] >= 0) throw new ContentError(`${filePath}.${key}`, "defined twice");
      globals[key] = asInt(doc[key], `${filePath}.${key}`, 0, MAX_TILES);
    }
    const rawKinds = asArray(doc["kinds"], `${filePath}.kinds`, 0);
    for (let i = 0; i < rawKinds.length; i++) {
      const path = `${filePath}.kinds[${String(i)}]`;
      const sheet = asObject(rawKinds[i], path);
      rejectUnknownKeys(sheet, path, WALKER_SHEET_KEYS);
      const id = asId(sheet["id"], `${path}.id`);
      let kind: WalkerDraft;
      if (sheet["nameKey"] !== undefined) {
        if (kinds.some((k) => k.id === id)) throw new ContentError(`${path}.id`, `duplicate id "${id}"`);
        kind = { id, nameKey: asTextKey(sheet["nameKey"], `${path}.nameKey`), behaviour: "patrol", carry: 0, offRoad: false };
        kinds.push(kind);
      } else {
        kind = kinds[refIndex(kinds, id, `${path}.id`, "walker")] as WalkerDraft;
      }
      if (sheeted.includes(id)) throw new ContentError(`${path}.id`, `walker "${id}" has two rule sheets`);
      sheeted.push(id);
      kind.behaviour = asEnum(sheet["behaviour"], `${path}.behaviour`, WALKER_BEHAVIOURS);
      kind.carry = optInt(sheet["carry"], `${path}.carry`, 0, MAX_AMOUNT, 0);
      kind.offRoad = optBool(sheet["offRoad"], `${path}.offRoad`, false);
    }
  }
  for (const key of WALKER_GLOBALS) {
    if (globals[key] < 0) throw new ContentError("walkerRules", `${key} is missing`);
  }
  if (kinds.length > MAX_ENTITY_KINDS) throw new ContentError("walkers", "too many kinds");
  if (globals.patrolFreshWeight < 1) throw new ContentError("walkerRules.patrolFreshWeight", "expected at least 1");
  // Below 1 open ground would be better than a road; the bound keeps a search's sums far inside 32 bits.
  if (globals.openGroundWeight < 1 || globals.openGroundWeight > 100) throw new ContentError("walkerRules.openGroundWeight", "expected 1 to 100");
  if (globals.pathBudgetPerTick < 1) throw new ContentError("walkerRules.pathBudgetPerTick", "expected at least 1");
  if (globals.pathLandRequestUnits < 1 || globals.pathLandRequestUnits > globals.pathBudgetPerTick) {
    throw new ContentError("walkerRules.pathLandRequestUnits", "expected 1 up to pathBudgetPerTick: a dearer request could never be served");
  }
  return { ticksPerTile, kinds, ...globals };
}

// ---------------------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------------------

/** The tables a building record may refer to. */
export interface BuildingRefs {
  readonly walkers: WalkersDef;
  readonly terrain: readonly TerrainKindDef[];
  readonly sectors: readonly SectorDef[];
  readonly services: readonly ServiceDef[];
  readonly goods: readonly GoodDef[];
  readonly calendar: CalendarDef;
}

type Draft = { -readonly [K in keyof BuildingKindDef]: BuildingKindDef[K] };

const SHEET_KEYS = [
  "id", "nameKey", "footprint", "patrol", "role", "cost", "workers", "sector", "roadAccess", "placeOn",
  "needsGroundwater", "fireRisePerMonth", "service", "patrolWalkers", "water", "storage", "vendor", "plot",
  "producer", "monument", "site", "desirability", "carriedWaterLevel", "watersEmptyLots", "onePerTown",
];

function walkerOf(refs: BuildingRefs, value: unknown, path: string, behaviour: WalkerKindDef["behaviour"]): number {
  const index = refIndex(refs.walkers.kinds, value, path, "walker");
  const kind = refs.walkers.kinds[index] as WalkerKindDef;
  if (kind.behaviour !== behaviour) throw new ContentError(path, `walker "${kind.id}" is not a ${behaviour} walker`);
  return index;
}

function compilePatrol(raw: unknown, path: string, refs: BuildingRefs): PatrolDef | null {
  if (raw === undefined || raw === null) return null;
  const doc = asObject(raw, path);
  return {
    walkerKind: walkerOf(refs, doc["walker"], `${path}.walker`, "patrol"),
    intervalDays: asInt(doc["intervalDays"], `${path}.intervalDays`, 1, 100000),
    stepBudget: asInt(doc["stepBudget"], `${path}.stepBudget`, 1, 100000),
  };
}

function newDraft(kind: RawObject, path: string, refs: BuildingRefs): Draft {
  const footprint = asObject(kind["footprint"], `${path}.footprint`);
  return {
    id: asId(kind["id"], `${path}.id`),
    nameKey: asTextKey(kind["nameKey"], `${path}.nameKey`),
    w: asInt(footprint["w"], `${path}.footprint.w`, 1, MAX_FOOTPRINT),
    h: asInt(footprint["h"], `${path}.footprint.h`, 1, MAX_FOOTPRINT),
    patrol: compilePatrol(kind["patrol"], `${path}.patrol`, refs),
    role: "plain",
    cost: 0,
    workers: 0,
    sector: -1,
    roadAccess: "adjacent",
    roadDistance: 0,
    placeOn: null,
    needsGroundwater: false,
    fireRisePerMonth: 0,
    service: -1,
    patrolWalkers: 1,
    water: null,
    storage: null,
    vendor: null,
    plot: null,
    producer: null,
    monument: null,
    site: null,
    desirability: null,
    carriedWaterLevel: 0,
    watersEmptyLots: false,
    onePerTown: false,
  };
}

function compileWater(raw: unknown, path: string): WaterSourceDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["level", "radius"]);
  return { level: asInt(doc["level"], `${path}.level`, 1, 9), radius: asInt(doc["radius"], `${path}.radius`, 1, MAX_TILES) };
}

function compileReserve(raw: unknown, path: string): ReserveDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["askAtPercent"]);
  return { askAtPercent: asInt(doc["askAtPercent"], `${path}.askAtPercent`, 1, 100) };
}

function compileSpread(raw: unknown, path: string, refs: BuildingRefs): SpreadDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["good", "unitsPerTile", "fertility", "months"]);
  return {
    good: refIndex(refs.goods, doc["good"], `${path}.good`, "good"),
    unitsPerTile: asInt(doc["unitsPerTile"], `${path}.unitsPerTile`, 1, 100),
    fertility: asInt(doc["fertility"], `${path}.fertility`, 1, 255),
    months: refIndices(refs.calendar.months, doc["months"], `${path}.months`, "month", 1),
  };
}

function compileStorage(raw: unknown, path: string, refs: BuildingRefs): StorageDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["capacity", "accepts", "carter", "carters", "packAnimalHands", "trades", "caller", "reserve"]);
  const carters = optInt(doc["carters"], `${path}.carters`, 1, 8, 0);
  if (carters === 0 && doc["carter"] !== undefined) throw new ContentError(`${path}.carters`, "a store with a carter must say how many");
  if (doc["trades"] !== undefined && carters === 0) throw new ContentError(`${path}.carters`, "a building that receives a route needs carters: what is bought must get out of it");
  if (doc["caller"] !== undefined && doc["trades"] === undefined) throw new ContentError(`${path}.caller`, "only a building that receives a route has callers");
  const accepts = asEnumList(doc["accepts"], `${path}.accepts`, GOOD_CATEGORIES, 1);
  if (doc["reserve"] !== undefined && (!accepts.includes("food") || doc["trades"] !== undefined)) throw new ContentError(`${path}.reserve`, "only a store of the town that takes food can keep a reserve");
  return {
    ...(doc["reserve"] === undefined ? {} : { reserve: compileReserve(doc["reserve"], `${path}.reserve`) }),
    callerWalker: doc["caller"] === undefined ? -1 : walkerOf(refs, doc["caller"], `${path}.caller`, "destination"),
    trades: doc["trades"] === undefined ? null : asEnum(doc["trades"], `${path}.trades`, ROUTE_KINDS),
    capacity: asInt(doc["capacity"], `${path}.capacity`, 1, MAX_AMOUNT),
    accepts,
    carters,
    packAnimalHands: optInt(doc["packAnimalHands"], `${path}.packAnimalHands`, 1, MAX_TILES, 0),
    carterWalker: carters === 0 ? -1 : carterIn(refs.walkers.kinds, doc["carter"], `${path}.carter`),
  };
}

function compileVendor(raw: unknown, path: string, refs: BuildingRefs): VendorDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["sells", "stockRoom", "buyer"]);
  return {
    sells: asEnumList(doc["sells"], `${path}.sells`, GOOD_CATEGORIES, 1),
    stockRoom: asInt(doc["stockRoom"], `${path}.stockRoom`, 1, MAX_AMOUNT),
    buyerWalker: walkerOf(refs, doc["buyer"], `${path}.buyer`, "destination"),
  };
}

function compilePlot(raw: unknown, path: string, draft: Draft, refs: BuildingRefs): PlotDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, [
    "minSide", "maxSide", "costPerTile", "tilesPerWorker", "growSeason", "harvestMonth", "carter", "tilesPerCarter", "harvestSpendPercent", "crops", "spread",
  ]);
  const minSide = asInt(doc["minSide"], `${path}.minSide`, 1, MAX_FOOTPRINT);
  const maxSide = asInt(doc["maxSide"], `${path}.maxSide`, minSide, MAX_FOOTPRINT);
  if (draft.w !== minSide || draft.h !== minSide) {
    throw new ContentError(`${path}.minSide`, "the footprint of a plot kind must be its smallest rectangle");
  }
  const rawCrops = asArray(doc["crops"], `${path}.crops`, 1);
  const crops = rawCrops.map((entry, i) => {
    const cropPath = `${path}.crops[${String(i)}]`;
    const crop = asObject(entry, cropPath);
    rejectUnknownKeys(crop, cropPath, ["good", "yieldPerTile", "carryOverPercent"]);
    return {
      good: refIndex(refs.goods, crop["good"], `${cropPath}.good`, "good"),
      yieldPerTile: asInt(crop["yieldPerTile"], `${cropPath}.yieldPerTile`, 1, MAX_AMOUNT),
      ...(crop["carryOverPercent"] === undefined ? {} : { carryOverPercent: asInt(crop["carryOverPercent"], `${cropPath}.carryOverPercent`, 0, 100) }),
    };
  });
  requireUniqueIds(crops.map((c) => String(c.good)), `${path}.crops`);
  return {
    minSide,
    maxSide,
    costPerTile: asInt(doc["costPerTile"], `${path}.costPerTile`, 0, MAX_AMOUNT),
    tilesPerWorker: asInt(doc["tilesPerWorker"], `${path}.tilesPerWorker`, 1, MAX_TILES),
    growSeason: refIndex(refs.calendar.seasons, doc["growSeason"], `${path}.growSeason`, "season"),
    harvestMonth: refIndex(refs.calendar.months, doc["harvestMonth"], `${path}.harvestMonth`, "month"),
    carterWalker: walkerOf(refs, doc["carter"], `${path}.carter`, "destination"),
    tilesPerCarter: asInt(doc["tilesPerCarter"], `${path}.tilesPerCarter`, 1, MAX_TILES),
    harvestSpendPercent: asInt(doc["harvestSpendPercent"], `${path}.harvestSpendPercent`, 0, 100),
    crops,
    ...(doc["spread"] === undefined ? {} : { spread: compileSpread(doc["spread"], `${path}.spread`, refs) }),
  };
}

/** Which block each role needs; a block on any other role is an error. */
const ROLE_BLOCK: Readonly<Record<BuildingRole, "water" | "storage" | "vendor" | "plot" | "producer" | "monument" | null>> = {
  plain: null, house: null, water_source: "water", farm_plot: "plot", storage: "storage", vendor: "vendor", service_post: null,
  producer: "producer", hall: null, garden: null, monument: "monument", lodge: null,
};

function applySheet(draft: Draft, sheet: RawObject, path: string, refs: BuildingRefs): void {
  const role = asEnum(sheet["role"], `${path}.role`, BUILDING_ROLES);
  if (role === "plain") throw new ContentError(`${path}.role`, "a rule sheet must name what the building does");
  draft.role = role;
  draft.cost = optInt(sheet["cost"], `${path}.cost`, 0, MAX_AMOUNT, 0);
  draft.workers = optInt(sheet["workers"], `${path}.workers`, 0, MAX_AMOUNT, 0);
  draft.needsGroundwater = optBool(sheet["needsGroundwater"], `${path}.needsGroundwater`, false);
  draft.fireRisePerMonth = optInt(sheet["fireRisePerMonth"], `${path}.fireRisePerMonth`, 0, 100, 0);

  const access = asObject(sheet["roadAccess"], `${path}.roadAccess`);
  rejectUnknownKeys(access, `${path}.roadAccess`, ["rule", "distance"]);
  draft.roadAccess = asEnum(access["rule"], `${path}.roadAccess.rule`, ROAD_ACCESS_RULES);
  if (draft.roadAccess === "within") {
    draft.roadDistance = asInt(access["distance"], `${path}.roadAccess.distance`, 1, MAX_TILES);
  } else if (access["distance"] !== undefined) {
    throw new ContentError(`${path}.roadAccess.distance`, "only the \"within\" rule takes a distance");
  }

  if (sheet["placeOn"] !== undefined) {
    draft.placeOn = refIndices(refs.terrain, sheet["placeOn"], `${path}.placeOn`, "terrain", 1);
    for (const t of draft.placeOn) {
      const terrain = refs.terrain[t] as TerrainKindDef;
      if (!terrain.buildable) throw new ContentError(`${path}.placeOn`, `terrain "${terrain.id}" is not buildable`);
    }
  }

  const block = ROLE_BLOCK[role];
  for (const key of ["water", "storage", "vendor", "plot", "producer", "monument"] as const) {
    if (key === block && sheet[key] === undefined) throw new ContentError(`${path}.${key}`, `a ${role} needs this block`);
    if (key !== block && sheet[key] !== undefined) throw new ContentError(`${path}.${key}`, `a ${role} has no such block`);
  }
  if (block === "water") draft.water = compileWater(sheet["water"], `${path}.water`);
  if (block === "storage") draft.storage = compileStorage(sheet["storage"], `${path}.storage`, refs);
  if (block === "vendor") draft.vendor = compileVendor(sheet["vendor"], `${path}.vendor`, refs);
  if (block === "plot") draft.plot = compilePlot(sheet["plot"], `${path}.plot`, draft, refs);

  if (block === "producer") {
    draft.producer = compileProducer(sheet["producer"], `${path}.producer`, refs.goods, refs.calendar, refs.terrain, (value, at) => carterIn(refs.walkers.kinds, value, at));
  }
  if (block === "monument") draft.monument = compileMonument(sheet["monument"], `${path}.monument`, refs.goods);
  if (role === "lodge" && draft.workers === 0) throw new ContentError(`${path}.workers`, "a lodge needs workers");
  if (role === "monument" && draft.workers > 0) throw new ContentError(`${path}.workers`, "a monument is built by the crews of a lodge");
  if (sheet["site"] !== undefined) draft.site = compileSite(sheet["site"], `${path}.site`, refs.terrain, refs.goods);
  // The rules look for open water of the terrains its site names (sim-core systems/trade/open-water.ts).
  if (draft.storage?.trades === "river" && (draft.site === null || draft.site.terrain.length === 0 || draft.site.resources.length > 0)) {
    throw new ContentError(`${path}.site`, "a building that receives boats must stand beside water: its site names the terrain, and no resource");
  }
  if (sheet["desirability"] !== undefined) draft.desirability = compileStamp(sheet["desirability"], `${path}.desirability`);
  draft.onePerTown = optBool(sheet["onePerTown"], `${path}.onePerTown`, false);
  if (role === "producer" && draft.workers === 0) throw new ContentError(`${path}.workers`, "a producer needs workers");
  // The work of a young grove is counted in shares of the full crew (sim-core, systems/goods/grove.ts).
  const grove = draft.producer?.grove ?? null;
  if (grove !== null && draft.workers % grove.youngWorkers !== 0) throw new ContentError(`${path}.producer.grove.youngWorkers`, "the full crew must be a multiple of the young grove's");
  // A garden is there for its surroundings alone.
  if (role === "garden" && (draft.workers > 0 || draft.fireRisePerMonth > 0 || draft.desirability === null || draft.desirability.amount < 0)) {
    throw new ContentError(path, "a garden has no workers and no fire risk, and must make its surroundings better");
  }

  const employs = draft.workers > 0 || draft.plot !== null;
  if (employs) {
    draft.sector = refIndex(refs.sectors, sheet["sector"], `${path}.sector`, "sector");
  } else if (sheet["sector"] !== undefined) {
    throw new ContentError(`${path}.sector`, "a building without workers belongs to no sector");
  }
  if (draft.plot !== null && (draft.cost !== 0 || draft.workers !== 0)) {
    throw new ContentError(path, "a plot is paid and staffed per tile: leave cost and workers out");
  }

  // A building no warden can reach must not burn: wardens walk roads and reach `serviceRadius`
  // tiles from them, so a kind that needs no road, or may stand farther from one, has no fire risk.
  if (draft.fireRisePerMonth > 0) {
    if (draft.roadAccess === "none") throw new ContentError(`${path}.fireRisePerMonth`, "a building that needs no road must not burn: no warden may ever pass it");
    if (draft.roadAccess === "within" && draft.roadDistance > refs.walkers.serviceRadius) {
      throw new ContentError(`${path}.fireRisePerMonth`, "a building that may stand farther from a road than a warden reaches must not burn");
    }
  }

  if (sheet["service"] !== undefined) draft.service = refIndex(refs.services, sheet["service"], `${path}.service`, "service");
  const needsPatrol = role === "vendor" || role === "service_post";
  if (needsPatrol && draft.patrol === null) throw new ContentError(`${path}.patrol`, `a ${role} needs a patrol`);
  if (role === "service_post" && draft.service < 0) throw new ContentError(`${path}.service`, "a service_post needs a service");
  if (draft.service >= 0 && draft.patrol === null) throw new ContentError(`${path}.service`, "a service needs a patrol to give it");
  draft.carriedWaterLevel = optInt(sheet["carriedWaterLevel"], `${path}.carriedWaterLevel`, 1, 9, 0);
  if (draft.carriedWaterLevel > 0 && role !== "service_post") throw new ContentError(`${path}.carriedWaterLevel`, "only a service_post's walkers carry water to houses");
  draft.watersEmptyLots = optBool(sheet["watersEmptyLots"], `${path}.watersEmptyLots`, false);
  if (draft.watersEmptyLots && draft.carriedWaterLevel === 0) throw new ContentError(`${path}.watersEmptyLots`, "only a kind that carries water can bring it to empty lots");
  if (sheet["patrolWalkers"] !== undefined) {
    if (draft.patrol === null) throw new ContentError(`${path}.patrolWalkers`, "this kind has no patrol");
    draft.patrolWalkers = asInt(sheet["patrolWalkers"], `${path}.patrolWalkers`, 1, 8);
  }
}

export function compileBuildings(files: readonly unknown[], ruleFiles: readonly unknown[], refs: BuildingRefs): BuildingKindDef[] {
  const kinds: Draft[] = [];
  for (let f = 0; f < files.length; f++) {
    const filePath = `buildings[${String(f)}]`;
    const doc = asObject(files[f], filePath);
    requireNote(doc, filePath);
    const rawKinds = asArray(doc["kinds"], `${filePath}.kinds`, 0);
    for (let i = 0; i < rawKinds.length; i++) {
      const path = `${filePath}.kinds[${String(i)}]`;
      kinds.push(newDraft(asObject(rawKinds[i], path), path, refs));
    }
  }
  if (kinds.length === 0) throw new ContentError("buildings", "no building kinds");
  requireUniqueIds(kinds.map((k) => k.id), "buildings.kinds");

  const sheeted: string[] = [];
  for (let f = 0; f < ruleFiles.length; f++) {
    const filePath = `buildingRules[${String(f)}]`;
    const doc = asObject(ruleFiles[f], filePath);
    requireNote(doc, filePath);
    rejectUnknownKeys(doc, filePath, ["_note", "kinds"]);
    const rawKinds = asArray(doc["kinds"], `${filePath}.kinds`, 0);
    for (let i = 0; i < rawKinds.length; i++) {
      const path = `${filePath}.kinds[${String(i)}]`;
      const sheet = asObject(rawKinds[i], path);
      rejectUnknownKeys(sheet, path, SHEET_KEYS);
      const id = asId(sheet["id"], `${path}.id`);
      let draft: Draft;
      if (sheet["nameKey"] !== undefined) {
        // A further kind, defined here in full.
        if (kinds.some((k) => k.id === id)) throw new ContentError(`${path}.id`, `duplicate id "${id}"`);
        draft = newDraft(sheet, path, refs);
        kinds.push(draft);
      } else {
        // A sheet for a kernel kind: its footprint and patrol stay where they are defined.
        draft = kinds[refIndex(kinds, id, `${path}.id`, "building")] as Draft;
        for (const key of ["footprint", "patrol"]) {
          if (sheet[key] !== undefined) throw new ContentError(`${path}.${key}`, `"${id}" already has one in its kernel record`);
        }
      }
      if (sheeted.includes(id)) throw new ContentError(`${path}.id`, `building "${id}" has two rule sheets`);
      sheeted.push(id);
      applySheet(draft, sheet, path, refs);
    }
  }
  if (kinds.length > MAX_ENTITY_KINDS) throw new ContentError("buildings", "too many kinds");
  checkChains(kinds, refs.goods);
  return kinds;
}
