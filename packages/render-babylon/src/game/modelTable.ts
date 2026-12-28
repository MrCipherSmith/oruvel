// Which built kit model draws which thing (REN-M4): one small table per family, keyed by the
// content's string ids. Presentation only: no rule reads this. A kind that is missing here,
// or whose file is missing or does not fit, is drawn as a plain fallback box of its footprint,
// so new content shows up at once and visibly lacks its model.
//
// File names are relative to the kit folder (`assets/built/`, served under `kit/`) and carry
// no extension.

import { loadBuildingModels, type BuildingKindDef, type BuildingModelsDef, type ContentDb } from "@rc/content";

import { CART_LOADS, PEOPLE_PROPS } from "./figure/carry.js";

/** Every building's models, by its id: data (packages/content/data/building-models.json). Which look is shown is decided by `buildingStage`. */
export const BUILDING_MODELS: BuildingModelsDef = loadBuildingModels();

/** Rubble by footprint "wxh": what a burnt building leaves behind, whatever kind it was. */
export const RUBBLE_MODELS: Readonly<Record<string, string>> = {
  "1x1": "buildings/rubble_1x1",
  "1x2": "buildings/rubble_1x2",
  "2x2": "buildings/rubble_2x2",
  "2x3": "buildings/rubble_2x3",
  "3x2": "buildings/rubble_3x2",
  "3x3": "buildings/rubble_3x3",
  "4x2": "buildings/rubble_4x2",
  "4x3": "buildings/rubble_4x3",
  "4x4": "buildings/rubble_4x4",
};

/** The rubble file for a footprint, or null: then the fallback box is drawn. */
export function rubbleModelFile(w: number, h: number): string | null {
  return RUBBLE_MODELS[`${String(w)}x${String(h)}`] ?? null;
}

/**
 * Path piece files per road kind id, in the order of `PATH_PIECE_ORDER` (single, end,
 * straight, corner, tee, cross). A road kind without an entry is drawn with `FALLBACK_ROAD`.
 */
export const ROAD_MODELS: Readonly<Record<string, readonly string[]>> = {
  road_dirt: [
    "ground/road_dirt_single",
    "ground/road_dirt_end",
    "ground/road_dirt_straight",
    "ground/road_dirt_corner",
    "ground/road_dirt_tee",
    "ground/road_dirt_cross",
  ],
  road_paved: [
    "ground/road_paved_single",
    "ground/road_paved_end",
    "ground/road_paved_straight",
    "ground/road_paved_corner",
    "ground/road_paved_tee",
    "ground/road_paved_cross",
  ],
  // A bridge runs straight. Where another meets it from the side its rail is open.
  road_footbridge: [
    "buildings/road_footbridge_straight",
    "buildings/road_footbridge_straight",
    "buildings/road_footbridge_straight",
    "buildings/road_footbridge_open",
    "buildings/road_footbridge_open",
    "buildings/road_footbridge_open",
  ],
};

export const FALLBACK_ROAD = "road_dirt";

/** Where a road climbs a level: a ramp over a whole straight tile, and a short one on one arm. */
export interface RampModels {
  readonly whole: string;
  readonly short: string;
}

/** Ramp files per road kind id; a road kind without an entry uses those of `FALLBACK_ROAD`. */
export const RAMP_MODELS: Readonly<Record<string, RampModels>> = {
  road_dirt: { whole: "ground/road_dirt_ramp", short: "ground/road_dirt_ramp_short" },
  road_paved: { whole: "ground/road_paved_ramp", short: "ground/road_paved_ramp_short" },
  // Only where a bank stands higher than the planks: the path goes on up from the bridge.
  road_footbridge: { whole: "ground/road_dirt_ramp", short: "ground/road_dirt_ramp_short" },
};

/** Variants per decor id of the map's decor layer. A decor id without an entry gets a small box. */
export const PROP_MODELS: Readonly<Record<string, readonly string[]>> = {
  palm: ["props/palm_a", "props/palm_b"],
  reed_clump: ["props/reed_clump_a", "props/reed_clump_b"],
  boulder: ["props/rock_a", "props/rock_b"],
};

// --- entry marker: begin ---
/** Landmarks of the map that are no decor and no building: the waymark at the valley's entry. */
export const LANDMARK_MODELS = { entry: "props/waymark" } as const;
// --- entry marker: end ---

/** Walker kinds that are drawn as a boat on the water and as no person (boatLayer.ts). */
export const BOAT_MODELS: Readonly<Record<string, string>> = { river_boat: "figures/river_boat_laden" };

/** Headwear and carried things of the people (roles.ts). */
const PEOPLE_FILES: readonly string[] = Object.values(PEOPLE_PROPS);

/** What shows that a building works (workSigns.ts). The signs over idle buildings are flat pictures and no models (buildingSigns.ts). */
export const SIGN_MODELS = {
  wellJar: "props/work_well_jar",
  wellBucket: "props/work_well_bucket",
} as const;

/** What a yard and a gate show about the bread and water of a house, that nobody lives there, and that somebody is ill (troubleLayer.ts). */
export const HOME_MODELS = {
  hearthLit: "props/home_hearth_lit",
  hearthCold: "props/home_hearth_cold",
  jarFull: "props/home_jar_full",
  jarsDry: "props/home_jars_dry",
  barred: "props/home_closed",
  bed: "props/home_sickbed",
} as const;

/** Every file the tables name. */
export function allModelFiles(): string[] {
  return modelFiles(Object.keys(BUILDING_MODELS), Object.keys(ROAD_MODELS), Object.keys(RUBBLE_MODELS), Object.keys(CART_LOADS), true, BUILDING_MODELS, Object.keys(BOAT_MODELS));
}

const allowedKinds = (content: ContentDb): readonly BuildingKindDef[] => content.missions.flatMap((mission) => mission.allowedBuildings.flatMap((index) => content.buildings[index] ?? []));

/** Buildings and roads the content's missions allow and no table has a model for: they would stand as plain boxes, or as the plainest road. */
export function withoutModel(content: ContentDb, models: BuildingModelsDef = BUILDING_MODELS): string[] {
  const roads = content.missions.flatMap((mission) => mission.allowedRoads.flatMap((index) => content.roads[index]?.id ?? []));
  return [...new Set([...allowedKinds(content).map(({ id }) => id).filter((id) => models[id] === undefined), ...roads.filter((id) => ROAD_MODELS[id] === undefined || RAMP_MODELS[id] === undefined)])];
}

/**
 * The files the game can show with a content: the buildings and roads its missions allow, the
 * rubble of their footprints, the loads of their producers, and what every town has; the house with
 * terraces only where houses may rise so far. A mission
 * that is not in the content costs no download.
 */
export function modelFilesFor(content: ContentDb, models: BuildingModelsDef = BUILDING_MODELS): string[] {
  const kinds = allowedKinds(content);
  const roads = content.missions.flatMap((mission) => mission.allowedRoads.flatMap((index) => content.roads[index]?.id ?? []));
  const made = kinds.flatMap((kind) => kind.producer?.recipes.map((recipe) => content.goods[recipe.output.good]?.id ?? "") ?? []);
  const terraces = content.missions.some((mission) => mission.maxHousingTier >= TERRACES);
  return modelFiles(kinds.map((kind) => kind.id), [FALLBACK_ROAD, ...roads], kinds.map((kind) => `${String(kind.w)}x${String(kind.h)}`), made, content.townRisk !== null, models, content.walkers.kinds.map(({ id }) => id)).filter((file) => terraces || file !== TERRACE_MODEL);
}

function modelFiles(kinds: readonly string[], roads: readonly string[], rubble: readonly string[], goods: readonly string[], falls: boolean, models: BuildingModelsDef, walkers: readonly string[]): string[] {
  const files = new Set<string>();
  const add = (names: readonly (string | undefined)[]): void => {
    for (const name of names) if (name !== undefined) files.add(name);
  };
  for (const id of kinds) add(models[id]?.stages ?? []);
  add(walkers.map((id) => BOAT_MODELS[id]));
  for (const size of rubble) add([RUBBLE_MODELS[size]]);
  for (const id of roads) add([...(ROAD_MODELS[id] ?? []), RAMP_MODELS[id]?.whole, RAMP_MODELS[id]?.short]);
  for (const variants of Object.values(PROP_MODELS)) add(variants);
  add(Object.values(LANDMARK_MODELS)); // entry marker
  add(Object.values(SIGN_MODELS));
  // A bed for somebody who is ill is fetched only where houses can fall ill.
  add(Object.values(HOME_MODELS).filter((file) => file !== HOME_MODELS.bed || falls));
  // The cart of a good is fetched only where somebody makes that good; grain comes off the fields.
  const unused = new Set<string>(Object.entries(CART_LOADS).flatMap(([good, cart]) => (good === "barley" || goods.includes(good) ? [] : [PEOPLE_PROPS[cart]])));
  add(PEOPLE_FILES.filter((file) => !unused.has(file)));
  return [...files].sort();
}

/** What the simulation says about a building that its look depends on. */
export interface StageFacts {
  readonly state: number;
  readonly tier: number;
  /** Month of the year, 0-based. */
  readonly month: number;
  /** House: who lives there, and who is on the way. */
  readonly residents: number;
  readonly arriving: number;
  /** House: its people gave it up a few days ago, and it still stands closed (homeLook.ts). */
  readonly closed?: boolean;
  /** Store and stall: how full it is, 0 to 100 (above 0 for the last unit), and whether it works. */
  readonly stockPercent: number;
  readonly works: boolean;
  /** Enough hands to work at all. Read only for a kind with an idle and a working look. */
  readonly hands?: boolean;
  /** Monument: the stage its crews are at, the number of stages when it is complete. */
  readonly siteStage?: number;
  /** House: its tile takes the second of the two builds of a tier. */
  readonly secondBuild?: boolean;
}

/** When a plot kind is sown and cut, as months of the year. */
export interface PlotMonths {
  readonly first: number;
  readonly harvest: number;
}

/** The state value of a plot whose crop stands in the field (`PLOT_SOWN` of the simulation). */
export const PLOT_STATE_SOWN = 1;
/** The state value of a plot whose harvest is being carted away (`PLOT_CUT`). */
export const PLOT_STATE_CUT = 2;

/**
 * Whether a standing crop is ripe: from the month before the harvest until it is cut. In that time
 * the picture shows its harvest (harvest.ts).
 */
export const cropIsRipe = (state: number, month: number, harvestMonth: number): boolean => state === PLOT_STATE_SOWN && month >= harvestMonth - 1;
/** Whether cut grain lies on a plot and waits for its carters. */
export const harvestLies = (state: number, stock: number): boolean => state !== PLOT_STATE_SOWN && stock > 0;

/** The first stage of `house_lot` that somebody lives in. */
const FIRST_TIER_STAGE = 2;
/** The housing tier (0-based) from which a house has its terraces, and their model. */
const TERRACES = 6;
const TERRACE_MODEL = "buildings/house_tier7";

/**
 * Which of the two builds a house of tier 3 or 4 has, by the north-west tile of its lot: always
 * the same on the same tile, and mixed along a street. No rule and no chance is in it.
 */
export function secondBuild(x: number, y: number): boolean {
  let mixed = Math.imul(x, 0x2c1b3c6d) ^ Math.imul(y, 0x297a2d39);
  mixed = Math.imul(mixed ^ (mixed >>> 16), 0x85ebca6b);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
  return ((mixed ^ (mixed >>> 16)) & 1) === 1;
}

/**
 * The stage to draw. A lot of the lowest tier is marked out while it is empty, has its first
 * poles while a family is on the way, and is a home once somebody lives there; one that was given up
 * stands closed for some days before it is marked out again. A house shows its
 * tier, tiers 3 and 4 in one of two builds; tier 6 has no model yet and looks like 5, and the highest looks like 7. A monument shows the stage of its work (`siteStage`). A store shows
 * how full it is (`storeLevels` in percent), a stall whether it has goods to hand out now. A plot is bare unless its crop stands; a standing crop is freshly
 * sown in the first month, ripe from the month before the harvest and growing in between; what the
 * harvest makes of its single tiles is in harvest.ts.
 * A kind with an idle and a working look (`byHands`) works when it has the hands to.
 */
export function buildingStage(role: string, facts: StageFacts, plot: PlotMonths | null, storeLevels: readonly number[] = [], byHands = false): number {
  if (role === "house") {
    if (facts.tier <= 0) return facts.residents > 0 ? FIRST_TIER_STAGE : facts.arriving > 0 ? 1 : facts.closed === true ? FIRST_TIER_STAGE : 0;
    if (facts.tier === 1) return FIRST_TIER_STAGE + 1;
    // The pairs of tier 3 and tier 4 follow one another, then tier 5, which tier 6 shares, then tier 7.
    if (facts.tier >= TERRACES) return FIRST_TIER_STAGE + 7;
    if (facts.tier >= 4) return FIRST_TIER_STAGE + 6;
    return FIRST_TIER_STAGE + (facts.tier === 2 ? 2 : 4) + (facts.secondBuild === true ? 1 : 0);
  }
  if (role === "storage") return storeLevels.filter((level) => facts.stockPercent >= level).length;
  if (role === "vendor") return facts.works && facts.stockPercent > 0 ? 1 : 0;
  if (plot !== null) {
    if (facts.state !== PLOT_STATE_SOWN) return 0;
    if (facts.month <= plot.first) return 1;
    return cropIsRipe(facts.state, facts.month, plot.harvest) ? 3 : 2;
  }
  if (byHands) return facts.hands === true ? 1 : 0;
  if (facts.siteStage !== undefined) return facts.siteStage;
  return facts.state;
}

/** Months before the picking in which a grove hangs full: from the month the grain stands high until the fruit is down. */
const FRUIT_MONTHS = 2;

/** The look of a kind that grows (`byAge`): young until its second year, then grown, with fruit in the months up to the picking once it bears. */
export function groveStage(grove: { readonly age: number; readonly bears: boolean; readonly nextMonth: number }, month: number): number {
  if (grove.age === 0) return 0;
  const wait = grove.nextMonth - month;
  return grove.bears && wait >= 0 && wait <= FRUIT_MONTHS ? 2 : 1;
}

/** The stage file for a building kind and stage, or null when the kind has no model. */
export function buildingModelFile(kindId: string, stageIndex: number): { readonly file: string; readonly perTile: boolean } | null {
  const spec = BUILDING_MODELS[kindId];
  if (!spec || spec.stages.length === 0) {
    return null;
  }
  const stage = Math.min(spec.stages.length - 1, Math.max(0, stageIndex | 0));
  return { file: spec.stages[stage] ?? spec.stages[0] ?? "", perTile: spec.perTile };
}
