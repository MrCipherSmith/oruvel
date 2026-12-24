// Which built kit model draws which thing (REN-M4): one small table per family, keyed by the
// content's string ids. Presentation only: no rule reads this. A kind that is missing here,
// or whose file is missing or does not fit, is drawn as a plain fallback box of its footprint,
// so new content shows up at once and visibly lacks its model.
//
// File names are relative to the kit folder (`assets/built/`, served under `kit/`) and carry
// no extension.

import { PEOPLE_PROPS } from "./figure/carry.js";

export interface BuildingModelSpec {
  /** One file per stage, in order. Which stage is shown is decided by `buildingStage`. */
  readonly stages: readonly string[];
  /**
   * True for flat one-tile pieces that are repeated over the footprint (field plots); false
   * for one model that fills the footprint.
   */
  readonly perTile: boolean;
}

export const BUILDING_MODELS: Readonly<Record<string, BuildingModelSpec>> = {
  well: { stages: ["buildings/well"], perTile: false },
  watch_post: { stages: ["buildings/watch_post"], perTile: false },
  // An empty lot, one a family is walking to, then the tiers.
  house_lot: {
    stages: ["buildings/house_lot_empty", "buildings/house_lot_awaited", "buildings/house_lot_tier1", "buildings/house_lot_tier2", "buildings/house_lot_tier4"],
    perTile: false,
  },
  // By stock: nothing, some, much, full.
  granary: { stages: ["buildings/granary_empty", "buildings/granary_some", "buildings/granary_half", "buildings/granary_full"], perTile: false },
  // A bare counter, and one with goods on it.
  food_stall: { stages: ["buildings/food_stall_bare", "buildings/food_stall_stocked"], perTile: false },
  flood_plot: {
    stages: ["ground/flood_plot_bare", "ground/flood_plot_sown", "ground/flood_plot_growing", "ground/flood_plot_ripe"],
    perTile: true,
  },
};

/** Rubble by footprint "wxh": what a burnt building leaves behind, whatever kind it was. */
export const RUBBLE_MODELS: Readonly<Record<string, string>> = {
  "1x1": "buildings/rubble_1x1",
  "2x2": "buildings/rubble_2x2",
  "2x3": "buildings/rubble_2x3",
  "3x3": "buildings/rubble_3x3",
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

/** What shows that a building works, or why it stands idle (workSigns.ts). */
export const SIGN_MODELS = {
  wellJar: "props/work_well_jar",
  wellBucket: "props/work_well_bucket",
  noHands: "props/sign_no_hands",
  noRoad: "props/sign_no_road",
} as const;

/** What a yard and a gate show about the bread and water of a house, and that nobody lives there (troubleLayer.ts). */
export const HOME_MODELS = {
  hearthLit: "props/home_hearth_lit",
  hearthCold: "props/home_hearth_cold",
  jarFull: "props/home_jar_full",
  jarsDry: "props/home_jars_dry",
  barred: "props/home_closed",
} as const;

/** Every file the tables name, for the loader. */
export function allModelFiles(): string[] {
  const files = new Set<string>();
  for (const spec of Object.values(BUILDING_MODELS)) {
    for (const file of spec.stages) files.add(file);
  }
  for (const file of Object.values(RUBBLE_MODELS)) files.add(file);
  for (const pieces of Object.values(ROAD_MODELS)) {
    for (const file of pieces) files.add(file);
  }
  for (const ramps of Object.values(RAMP_MODELS)) {
    files.add(ramps.whole).add(ramps.short);
  }
  for (const variants of Object.values(PROP_MODELS)) {
    for (const file of variants) files.add(file);
  }
  for (const file of Object.values(LANDMARK_MODELS)) files.add(file); // entry marker
  for (const file of Object.values(SIGN_MODELS)) files.add(file);
  for (const file of Object.values(HOME_MODELS)) files.add(file);
  for (const file of PEOPLE_FILES) files.add(file);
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
}

/** When a plot kind is sown and cut, as months of the year. */
export interface PlotMonths {
  readonly first: number;
  readonly harvest: number;
}

/** The state value of a plot whose crop stands in the field (`PLOT_SOWN` of the simulation). */
const PLOT_STATE_SOWN = 1;

/** The first stage of `house_lot` that somebody lives in. */
const FIRST_TIER_STAGE = 2;

/**
 * The stage to draw. A lot of the lowest tier is marked out while it is empty, has its first
 * poles while a family is on the way, and is a home once somebody lives there; one that was given up
 * stands closed for some days before it is marked out again. A house shows its
 * tier: there are models for tiers 1, 2 and 4, and tier 3 uses the one below it. A store shows
 * how full it is (`storeLevels` in percent), a stall whether it has goods to hand out now. A plot is bare unless its crop stands; a standing crop is freshly
 * sown in the first month, ripe from the month before the harvest and growing in between.
 */
export function buildingStage(role: string, facts: StageFacts, plot: PlotMonths | null, storeLevels: readonly number[] = []): number {
  if (role === "house") {
    if (facts.tier <= 0) return facts.residents > 0 ? FIRST_TIER_STAGE : facts.arriving > 0 ? 1 : facts.closed === true ? FIRST_TIER_STAGE : 0;
    return FIRST_TIER_STAGE + (facts.tier < 3 ? 1 : 2);
  }
  if (role === "storage") return storeLevels.filter((level) => facts.stockPercent >= level).length;
  if (role === "vendor") return facts.works && facts.stockPercent > 0 ? 1 : 0;
  if (plot !== null) {
    if (facts.state !== PLOT_STATE_SOWN) return 0;
    if (facts.month <= plot.first) return 1;
    return facts.month >= plot.harvest - 1 ? 3 : 2;
  }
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
