// Which built kit model draws which thing (REN-M4): one small table per family, keyed by the
// content's string ids. Presentation only: no rule reads this. A kind that is missing here,
// or whose file is missing or does not fit, is drawn as a plain fallback box of its footprint,
// so new content shows up at once and visibly lacks its model.
//
// File names are relative to the kit folder (`assets/built/`, served under `kit/`) and carry
// no extension.

import type { ContentDb } from "@rc/content";

import { CART_LOADS, PEOPLE_PROPS } from "./figure/carry.js";

export interface BuildingModelSpec {
  /** One file per stage, in order. Which stage is shown is decided by `buildingStage`. */
  readonly stages: readonly string[];
  /**
   * True for flat one-tile pieces that are repeated over the footprint (field plots); false
   * for one model that fills the footprint.
   */
  readonly perTile: boolean;
  /** True for a kind with two looks, nobody at work and hands at work, in that order. */
  readonly byHands?: boolean;
}

/** One look for every state. */
const one = (file: string): BuildingModelSpec => ({ stages: [`buildings/${file}`], perTile: false });
/** Idle and working. */
const idleAndWorking = (file: string): BuildingModelSpec => ({ stages: [`buildings/${file}_idle`, `buildings/${file}_working`], perTile: false, byHands: true });

export const BUILDING_MODELS: Readonly<Record<string, BuildingModelSpec>> = {
  well: { stages: ["buildings/well"], perTile: false },
  watch_post: { stages: ["buildings/watch_post"], perTile: false },
  // An empty lot, one a family is walking to, then the tiers; tiers 3 and 4 have two builds each.
  house_lot: {
    stages: [
      "buildings/house_lot_empty", "buildings/house_lot_awaited", "buildings/house_lot_tier1", "buildings/house_lot_tier2",
      "buildings/house_lot_tier3", "buildings/house_lot_tier3b", "buildings/house_lot_tier4", "buildings/house_lot_tier4b",
    ],
    perTile: false,
  },
  // By stock: nothing, some, much, full.
  granary: { stages: ["buildings/granary_empty", "buildings/granary_some", "buildings/granary_half", "buildings/granary_full"], perTile: false },
  // A bare counter, and one with goods on it.
  food_stall: { stages: ["buildings/food_stall_bare", "buildings/food_stall_stocked"], perTile: false },
  flood_plot: {
    // Bare, sown, growing, ripe; then the tiles of a field at the harvest (harvest.ts): cut, and half cut along the rows or across them.
    stages: ["ground/flood_plot_bare", "ground/flood_plot_sown", "ground/flood_plot_growing", "ground/flood_plot_ripe", "ground/flood_plot_cut", "ground/flood_plot_half_along", "ground/flood_plot_half_across"],
    perTile: true,
  },
  // Mission 2.
  carrier_station: one("carrier_station"),
  clay_pit: one("clay_pit"),
  reed_camp: one("reed_camp"),
  basket_weaver: one("basket_weaver"),
  garden_bed: one("garden_bed"),
  palm_row: one("palm_row"),
  kiln: idleAndWorking("kiln"),
  healer_hut: idleAndWorking("healer_hut"),
  steward_hall: idleAndWorking("steward_hall"),
  reckoner_office: idleAndWorking("reckoner_office"),
  mender_yard: idleAndWorking("mender_yard"),
  // By stock, as the granary.
  goods_yard: { stages: ["buildings/goods_yard_empty", "buildings/goods_yard_some", "buildings/goods_yard_half", "buildings/goods_yard_full"], perTile: false },
  // Bare and stocked, as the stall.
  trading_court: { stages: ["buildings/trading_court_bare", "buildings/trading_court_stocked"], perTile: false },
};

/** Rubble by footprint "wxh": what a burnt building leaves behind, whatever kind it was. */
export const RUBBLE_MODELS: Readonly<Record<string, string>> = {
  "1x1": "buildings/rubble_1x1",
  "2x2": "buildings/rubble_2x2",
  "2x3": "buildings/rubble_2x3",
  "3x3": "buildings/rubble_3x3",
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
  return modelFiles(Object.keys(BUILDING_MODELS), Object.keys(ROAD_MODELS), Object.keys(RUBBLE_MODELS), Object.keys(CART_LOADS), true);
}

/**
 * The files the game can show with a content: the buildings and roads its missions allow, the
 * rubble of their footprints, the loads of their producers, and what every town has. A mission
 * that is not in the content costs no download.
 */
export function modelFilesFor(content: ContentDb): string[] {
  const kinds = content.missions.flatMap((mission) => mission.allowedBuildings.flatMap((index) => content.buildings[index] ?? []));
  const roads = content.missions.flatMap((mission) => mission.allowedRoads.flatMap((index) => content.roads[index]?.id ?? []));
  const made = kinds.flatMap((kind) => kind.producer?.recipes.map((recipe) => content.goods[recipe.output.good]?.id ?? "") ?? []);
  return modelFiles(kinds.map((kind) => kind.id), [FALLBACK_ROAD, ...roads], kinds.map((kind) => `${String(kind.w)}x${String(kind.h)}`), made, content.townRisk !== null);
}

function modelFiles(kinds: readonly string[], roads: readonly string[], rubble: readonly string[], goods: readonly string[], falls: boolean): string[] {
  const files = new Set<string>();
  const add = (names: readonly (string | undefined)[]): void => {
    for (const name of names) if (name !== undefined) files.add(name);
  };
  for (const id of kinds) add(BUILDING_MODELS[id]?.stages ?? []);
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
 * tier, and from tier 3 one of two builds; tiers above 4 have no model yet and look like 4. A store shows
 * how full it is (`storeLevels` in percent), a stall whether it has goods to hand out now. A plot is bare unless its crop stands; a standing crop is freshly
 * sown in the first month, ripe from the month before the harvest and growing in between; what the
 * harvest makes of its single tiles is in harvest.ts.
 * A kind with an idle and a working look (`byHands`) works when it has the hands to.
 */
export function buildingStage(role: string, facts: StageFacts, plot: PlotMonths | null, storeLevels: readonly number[] = [], byHands = false): number {
  if (role === "house") {
    if (facts.tier <= 0) return facts.residents > 0 ? FIRST_TIER_STAGE : facts.arriving > 0 ? 1 : facts.closed === true ? FIRST_TIER_STAGE : 0;
    if (facts.tier === 1) return FIRST_TIER_STAGE + 1;
    // The pairs of tier 3 and tier 4 follow one another.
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
  return facts.state;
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
