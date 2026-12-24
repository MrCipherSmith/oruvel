// The build plan of the scripted settler: which kinds to build, how large, how many, and
// when. Numbers live in the plan file beside the mission; the heuristics live in rules.ts.

export interface SettlerPlan {
  readonly version: 1;
  readonly mission: string;
  /** Content ids of the kinds the settler builds with. */
  readonly road: string;
  readonly house: string;
  readonly well: string;
  readonly granary: string;
  readonly stall: string;
  readonly post: string;
  readonly plot: string;
  /** Rings the settler never spends. */
  readonly reserveFunds: number;
  /** Placements in one decision step (one game day). */
  readonly commandsPerDay: number;
  readonly site: {
    readonly rowMin: number;
    readonly rowMax: number;
    /** How far the field road reaches into the floodplain, and how wide a strip on each side is scored. */
    readonly plainDepth: number;
    readonly plainHalfWidth: number;
    readonly pointsPerPlainTile: number;
    readonly pointsPerRoadTile: number;
    readonly pickFromBest: number;
    /** Most columns between the edge of the plain and the first homes: the land climbs in bands too narrow for a house. */
    readonly homesWithin: number;
    /** False: the street is not joined to the map's entry (families walk over open ground anyway). */
    readonly roadFromEntry: boolean;
  };
  readonly streets: {
    readonly length: number;
    /** Columns in the middle of a street kept free of lots, for granary, stalls and posts. */
    readonly civicColumns: number;
    /** Rows of the streets counted from the main street, in the order they are opened. The first is 0. */
    readonly offsets: readonly number[];
  };
  readonly lots: { readonly perStep: number; readonly max: number; readonly vacancyBelow: number };
  readonly plots: {
    readonly side: number;
    /** Plots drawn on the first day, before anyone lives in the town. */
    readonly atStart: number;
    readonly max: number;
    readonly unitsPerPlot: number;
    /** Food aimed at, in percent of what the residents eat in a year. */
    readonly foodPercent: number;
    readonly pointsPerRoadTile: number;
  };
  readonly services: {
    readonly granaryResidentsEach: number;
    readonly stallResidentsEach: number;
    readonly postLotsEach: number;
    readonly firstPostAtResidents: number;
    readonly firstStallAtResidents: number;
  };
  /** Jobs a new building may create beyond the present workforce. */
  readonly labourSlack: number;
  /**
   * Optional, and absent in a mission's plan file: how a careless town is played in the
   * balance tool's sweeps (`pnpm balance --plan`). `maxPosts` is the most watch posts ever
   * built; `postAtStreetEnd` puts a post where it watches least, at an end of a street,
   * instead of in the middle of the town; `rebuild` false leaves rubble as it lies.
   */
  readonly careless?: { readonly maxPosts?: number; readonly postAtStreetEnd?: boolean; readonly rebuild?: boolean };
}

/** The plans `pnpm balance --plan` can play, by name. */
export const PLAN_VARIANTS = ["shipped", "no-post", "bad-post"] as const;
export type PlanVariant = (typeof PLAN_VARIANTS)[number];

/** A mission's plan, played as shipped, with no watch post at all, or with one post at the end of a street. */
export function planVariant(plan: SettlerPlan, variant: PlanVariant, rebuild = true): SettlerPlan {
  const careless = {
    ...(variant === "no-post" ? { maxPosts: 0 } : variant === "bad-post" ? { maxPosts: 1, postAtStreetEnd: true } : {}),
    ...(rebuild ? {} : { rebuild: false }),
  };
  return Object.keys(careless).length === 0 ? plan : { ...plan, careless };
}

const STRINGS = ["mission", "road", "house", "well", "granary", "stall", "post", "plot"] as const;
/** Every number of the plan with its lowest and highest accepted value (guards against slips, not game rules). */
const NUMBERS: readonly (readonly [string, number, number])[] = [
  ["reserveFunds", -100000, 100000], ["commandsPerDay", 1, 1000], ["labourSlack", 0, 1000],
  ["site.rowMin", 0, 4096], ["site.rowMax", 0, 4096], ["site.plainDepth", 1, 256], ["site.plainHalfWidth", 1, 64],
  ["site.pointsPerPlainTile", 0, 1000], ["site.pointsPerRoadTile", 0, 1000], ["site.pickFromBest", 1, 1000], ["site.homesWithin", 0, 64],
  ["streets.length", 6, 256], ["streets.civicColumns", 0, 64],
  ["lots.perStep", 1, 1000], ["lots.max", 1, 1000], ["lots.vacancyBelow", 0, 100000],
  ["plots.side", 1, 64], ["plots.atStart", 0, 1000], ["plots.max", 0, 1000], ["plots.unitsPerPlot", 1, 100000],
  ["plots.foodPercent", 1, 10000], ["plots.pointsPerRoadTile", 0, 1000],
  ["services.granaryResidentsEach", 1, 100000], ["services.stallResidentsEach", 1, 100000], ["services.postLotsEach", 1, 100000],
  ["services.firstPostAtResidents", 0, 100000], ["services.firstStallAtResidents", 0, 100000],
];

function read(doc: unknown, path: string): unknown {
  let at: unknown = doc;
  for (const part of path.split(".")) {
    if (typeof at !== "object" || at === null) return undefined;
    at = (at as Record<string, unknown>)[part];
  }
  return at;
}

/** Checks a plan document. Throws an Error that names the first bad field. */
export function parsePlan(doc: unknown): SettlerPlan {
  if (read(doc, "version") !== 1) throw new Error("settler plan: version must be 1");
  for (const key of STRINGS) {
    const value = read(doc, key);
    if (typeof value !== "string" || value === "") throw new Error(`settler plan: ${key} must be an id`);
  }
  for (const [path, low, high] of NUMBERS) {
    const value = read(doc, path);
    if (typeof value !== "number" || !Number.isInteger(value) || value < low || value > high) {
      throw new Error(`settler plan: ${path} must be a whole number from ${String(low)} to ${String(high)}`);
    }
  }
  if (typeof read(doc, "site.roadFromEntry") !== "boolean") throw new Error("settler plan: site.roadFromEntry must be true or false");
  const offsets = read(doc, "streets.offsets");
  if (!Array.isArray(offsets) || offsets[0] !== 0 || !offsets.every((v) => Number.isInteger(v))) {
    throw new Error("settler plan: streets.offsets must be whole numbers, the first of them 0");
  }
  const careless = read(doc, "careless");
  if (careless !== undefined) {
    const maxPosts = read(doc, "careless.maxPosts");
    if (typeof careless !== "object" || careless === null) throw new Error("settler plan: careless must be an object");
    if (maxPosts !== undefined && (typeof maxPosts !== "number" || !Number.isInteger(maxPosts) || maxPosts < 0)) throw new Error("settler plan: careless.maxPosts must be a whole number from 0");
    for (const key of ["postAtStreetEnd", "rebuild"]) {
      const value = read(doc, `careless.${key}`);
      if (value !== undefined && typeof value !== "boolean") throw new Error(`settler plan: careless.${key} must be true or false`);
    }
  }
  const plan = doc as SettlerPlan;
  if (plan.site.rowMin > plan.site.rowMax) throw new Error("settler plan: site.rowMin is above site.rowMax");
  if (plan.streets.civicColumns > plan.streets.length - 4) throw new Error("settler plan: streets.civicColumns leaves no room for lots");
  return plan;
}
