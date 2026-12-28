// Compiled content types (ContentDb). Everything here is plain, read-only data: the
// simulation reads it, never writes it. Numeric indices into these tables are what the
// simulation state stores; string ids are what commands, saves (id tables) and replays use.
// Cross-references between tables are compiled to indices; -1 means "none".
import type { RouteKind, TradeDef } from "./trade";
import type { RequestsDef } from "./valley";
import type { MissionDef } from "./map";
import type {
  ClosureTownDef, FamilyWaveDef, PavingDef, ProducerDef, SiteDef, StampDef, StrandsDef, TownDef, TownRiskDef, WareOrderDef,
} from "./town";
import type { FamiliesDef, MissionFamiliesDef } from "./families";
import type { ComingKeeperDef, KeepersDef } from "./keepers";
import type { LowYearDef, MonumentDef, ThinPairDef, WorksDef } from "./works";

/** A message-catalogue key, for example "calendar.month.sprout". Never display text. */
export type TextKey = string;

// ---------------------------------------------------------------------------------------
// Calendar, terrain, roads
// ---------------------------------------------------------------------------------------

export interface MonthDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Index into `CalendarDef.seasons`. */
  readonly season: number;
}

export interface SeasonDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Index of this season's first month in `CalendarDef.months`. */
  readonly firstMonth: number;
  /** Number of months in this season (data; seasons are not of equal length). */
  readonly monthCount: number;
}

export interface CalendarDef {
  /** Real milliseconds per tick at normal speed. A shell value: the core never reads it. */
  readonly tickMs: number;
  readonly ticksPerDay: number;
  readonly daysPerMonth: number;
  readonly seasons: readonly SeasonDef[];
  /** All months of the year in order, flattened from the seasons. */
  readonly months: readonly MonthDef[];
}

export interface TerrainKindDef {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly buildable: boolean;
  readonly roadable: boolean;
}

export interface RoadKindDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Rings per tile. 0 when no rule sheet names this kind. */
  readonly cost: number;
  /** Extra walker speed on this road, in percent of the base speed. */
  readonly speedBonusPercent: number;
  /** The largest difference in ground height between two neighbouring road tiles, in height levels. 0 when no rule sheet names this kind. */
  readonly maxStep: number;
  /** What must stand near before this road may be laid over a path; null for a road that asks for nothing. */
  readonly paving: PavingDef | null;
  /** What each tile of this road gives its surroundings, or null. */
  readonly desirability: StampDef | null;
  /** The water this road is laid over, for a bridge (FR-ROAD-05); null for a road on the ground. */
  readonly bridge: BridgeDef | null;
}

/** A road over water: a straight run of tiles between two banks (decision D_footbridge). */
export interface BridgeDef {
  /** The most tiles of water one run spans. */
  readonly maxSpan: number;
  /** Terrain indices it crosses. A road of the ground is never laid on them, so a tile of theirs with a road is a bridge. */
  readonly over: readonly number[];
}

// ---------------------------------------------------------------------------------------
// Goods and services
// ---------------------------------------------------------------------------------------

/** The categories storage and vendors work by. A closed list: a new one needs a mechanism. */
export const GOOD_CATEGORIES = ["food", "material", "block", "crafted", "luxury"] as const;
export type GoodCategory = (typeof GOOD_CATEGORIES)[number];

export interface GoodDef {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly category: GoodCategory;
  /** Rings per unit before any trade partner's factor. */
  readonly basePrice: number;
}

/** A service a patrol walker gives to houses in reach; met while the house's timer runs. */
export interface ServiceDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Days a house stays served after a walker's pass. */
  readonly durationDays: number;
}

// ---------------------------------------------------------------------------------------
// Walkers
// ---------------------------------------------------------------------------------------

export const WALKER_BEHAVIOURS = ["patrol", "destination"] as const;
export type WalkerBehaviour = (typeof WALKER_BEHAVIOURS)[number];

export interface WalkerKindDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** "patrol" when no rule sheet names this kind. */
  readonly behaviour: WalkerBehaviour;
  /** Units of goods this walker carries; 0 for walkers that carry nothing. */
  readonly carry: number;
  /** Whether the walker may leave the road for the last tiles to its goal. */
  readonly offRoad: boolean;
}

export interface WalkersDef {
  /** Ticks a walker needs to cross one tile at base speed. */
  readonly ticksPerTile: number;
  readonly kinds: readonly WalkerKindDef[];
  /** Tiles around a patrol walker in which houses are served. */
  readonly serviceRadius: number;
  /** Tiles a patrol walker remembers and tries not to walk again. */
  readonly recentMemory: number;
  /** Patrol routes kept per service building for the inspector. */
  readonly traceCount: number;
  /** Road tiles a carter or buyer searches for a taker or a store. */
  readonly cartSearchLimit: number;
  /**
   * How much more likely a patrol walker is to take a road tile it has not walked lately
   * than one it remembers: a remembered tile weighs 1, any other this much.
   */
  readonly patrolFreshWeight: number;
  /** How many steps by road a family on its way takes to save one step over open ground. */
  readonly openGroundWeight: number;
  /** Path requests served per tick, in units: a road request costs 1 unit. */
  readonly pathBudgetPerTick: number;
  /** Units one request across open ground costs. */
  readonly pathLandRequestUnits: number;
}

// ---------------------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------------------

export interface PatrolDef {
  /** Index into `ContentDb.walkers.kinds`. */
  readonly walkerKind: number;
  /** Days between two walkers sent by one building. */
  readonly intervalDays: number;
  /** Tiles a walker may walk before it is done. */
  readonly stepBudget: number;
}

/** What a building does; decides which blocks its record must carry. "plain": no rule sheet. */
export const BUILDING_ROLES = ["plain", "house", "water_source", "farm_plot", "storage", "vendor", "service_post", "producer", "hall", "garden", "monument", "lodge"] as const;
export type BuildingRole = (typeof BUILDING_ROLES)[number];

/**
 * Road access (PRD FR-ROAD-03). "adjacent": a road tile touches the footprint. "within": a
 * road tile lies within `roadDistance` tiles of the footprint's edge. "none": no road needed.
 */
export const ROAD_ACCESS_RULES = ["adjacent", "within", "none"] as const;
export type RoadAccessRule = (typeof ROAD_ACCESS_RULES)[number];

export interface WaterSourceDef {
  /** Water level given to houses in reach. */
  readonly level: number;
  /** Reach in tiles from the footprint. */
  readonly radius: number;
}

export interface StorageDef {
  /** Total room in units, for any mix of accepted goods. */
  readonly capacity: number;
  readonly accepts: readonly GoodCategory[];
  /** Carters of its own, who bring workshops what they ask for; 0 for a store without. */
  readonly carters: number;
  /** Index into `ContentDb.walkers.kinds`, or -1 for a store without carters. */
  readonly carterWalker: number;
  /** Hands it needs less while a pack animal lives in its yard; 0 for a store without a yard. */
  readonly packAnimalHands: number;
  /**
   * The kind of route whose visits this building receives (PRD FR-TRAD-02), or null for an ordinary store. What it holds came with
   * a visit: nobody of the town brings anything here, and its carters take everything out to where there is room.
   */
  readonly trades: RouteKind | null;
  /** Who comes with a visit, a walker of the valley or the one that steers a boat: index into `ContentDb.walkers.kinds`, or -1 where nobody is seen and a visit stands there on its day. */
  readonly callerWalker: number;
  /** Absent for a store that cannot keep a part of its food back from the stalls (D_granary_reserve). */
  readonly reserve?: ReserveDef;
}

/** A store in which the steward may name a reserve of food (D_granary_reserve). */
export interface ReserveDef {
  /** Share of the residents with less than a month in the larder, in percent, at which the Herald asks whether to open what is held. */
  readonly askAtPercent: number;
}

/** What a field takes from the silt gathered in the valley (D_silt_on_the_fields). */
export interface SpreadDef {
  /** Index into `ContentDb.goods`. */
  readonly good: number;
  /** Units one tile takes in a year. */
  readonly unitsPerTile: number;
  /** Fertility a tile gains by them, up to `FloodDef.fertilityCap`. */
  readonly fertility: number;
  /** Indices into `CalendarDef.months`: when it may be spread. */
  readonly months: readonly number[];
}

export interface VendorDef {
  readonly sells: readonly GoodCategory[];
  /** Units the building itself holds for its vendors. */
  readonly stockRoom: number;
  /** Index into `ContentDb.walkers.kinds`: the walker that fetches stock from storage. */
  readonly buyerWalker: number;
}

export interface CropDef {
  /** Index into `ContentDb.goods`. */
  readonly good: number;
  /** Units per tile per harvest at full fertility and staffing. */
  readonly yieldPerTile: number;
  /** A crop that rests the soil: percent of its fertility the ground keeps to the next year in place of `FloodDef`'s share. Absent for every other. */
  readonly carryOverPercent?: number;
}

/** A drawn plot: the player drags a rectangle and the plot is that rectangle. */
export interface PlotDef {
  readonly minSide: number;
  readonly maxSide: number;
  /** Rings per tile. */
  readonly costPerTile: number;
  /** One worker per this many tiles, rounded up. */
  readonly tilesPerWorker: number;
  /** Index into `CalendarDef.seasons`: the season in which a staffed plot grows. */
  readonly growSeason: number;
  /** Index into `CalendarDef.months`: the month of the one harvest. */
  readonly harvestMonth: number;
  /** Index into `ContentDb.walkers.kinds`: the walker that carts the harvest away. */
  readonly carterWalker: number;
  /** One harvest carter per this many tiles, rounded up. */
  readonly tilesPerCarter: number;
  /** Share of its fertility a tile loses when its crop is cut, in percent. */
  readonly harvestSpendPercent: number;
  readonly crops: readonly CropDef[];
  /** Absent for a plot that silt cannot be spread on. */
  readonly spread?: SpreadDef;
}

export interface BuildingKindDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Footprint in tiles; for a drawn plot, the smallest rectangle. */
  readonly w: number;
  readonly h: number;
  readonly patrol: PatrolDef | null;
  readonly role: BuildingRole;
  /** Rings to place one. 0 for a plot, which is paid per tile. */
  readonly cost: number;
  /** Workers needed for full staffing. 0 for a plot, which is staffed per tile. */
  readonly workers: number;
  /** Index into `LabourDef.sectors`, or -1 for a building that employs nobody. */
  readonly sector: number;
  readonly roadAccess: RoadAccessRule;
  /** Tiles for the "within" rule; 0 otherwise. */
  readonly roadDistance: number;
  /** Terrain indices the footprint may stand on, or null: any terrain marked buildable. */
  readonly placeOn: readonly number[] | null;
  /** Whether every footprint tile must be a groundwater tile (`FloodDef.groundwater*`). */
  readonly needsGroundwater: boolean;
  /** Fire risk points added per month; 0 for a kind that does not burn. */
  readonly fireRisePerMonth: number;
  /** Index into `ContentDb.services`: the service this building's patrol gives, or -1. */
  readonly service: number;
  /** Patrol walkers one building keeps out at a time. */
  readonly patrolWalkers: number;
  readonly water: WaterSourceDef | null;
  readonly storage: StorageDef | null;
  readonly vendor: VendorDef | null;
  readonly plot: PlotDef | null;
  /** What it makes, from what (town.ts); null for a building that makes nothing. */
  readonly producer: ProducerDef | null;
  /** The stages of a monument (works.ts); null for every other building. */
  readonly monument: MonumentDef | null;
  /** What must lie near the footprint, beyond terrain and groundwater; null for no such rule. */
  readonly site: SiteDef | null;
  /** What it gives its surroundings; null for a building that leaves them as they are. */
  readonly desirability: StampDef | null;
  /** Water level a pass of its patrol walker brings to a house, while the service lasts; 0 for none. */
  readonly carriedWaterLevel: number;
  /** Whether that water is also brought to a lot nobody lives in, so that a first family may come to it (D_water_for_empty_lots). */
  readonly watersEmptyLots: boolean;
  /** Whether a town may have only one. */
  readonly onePerTown: boolean;
}

// ---------------------------------------------------------------------------------------
// Housing
// ---------------------------------------------------------------------------------------

export interface HousingTierDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Residents one lot holds at this tier. */
  readonly capacity: number;
  /** Lowest desirability of the lot's tiles, or null for "any". */
  readonly minDesirability: number | null;
  readonly waterLevel: number;
  /** Distinct food kinds the larder must hold. */
  readonly foodKinds: number;
  /** Good indices first needed at this tier. */
  readonly addsGoods: readonly number[];
  /** Service indices first needed at this tier. */
  readonly addsServices: readonly number[];
  /** Every good needed at this tier (this tier's and all lower tiers'), as good indices. */
  readonly goods: readonly number[];
  /** Every service needed at this tier, as service indices. */
  readonly services: readonly number[];
  /** Distinct Keepers whose shrine-keeper must cover the house. */
  readonly worship: number;
  /** Rings per 10 residents per month at the default tax step. */
  readonly taxPerTenResidents: number;
  /** Share of residents who work, in percent. */
  readonly workforcePercent: number;
}

export interface HousingDef {
  /** Monthly checks in a row with all next-tier needs met before a house rises. */
  readonly riseDelayMonths: number;
  /** Monthly checks in a row with a need unmet before a house falls. */
  readonly fallGraceMonths: number;
  /** Months without water and food before residents leave the lot. */
  readonly abandonMonths: number;
  /** One unit of food feeds this many residents for a month. */
  readonly foodResidentsPerUnitMonth: number;
  /** One unit of each required good serves this many residents for a month. */
  readonly goodResidentsPerUnitMonth: number;
  /** A vendor fills a larder up to this many months of the house's own use. */
  readonly larderMaxMonths: number;
  /** City mood below which no family arrives. */
  readonly migrationMinMood: number;
  readonly migrationMaxFamiliesPerMonth: number;
  /** Largest number of residents in one arriving family. */
  readonly migrationFamilySize: number;
  /** Indices into `ContentDb.walkers.kinds`: a family walking in to a lot, and one walking out. */
  readonly migrationArriveWalker: number;
  readonly migrationLeaveWalker: number;
  /** Tier 1 first. */
  readonly tiers: readonly HousingTierDef[];
}

// ---------------------------------------------------------------------------------------
// Flood and water
// ---------------------------------------------------------------------------------------

export interface FloodStrengthDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Relative chance of this strength in a year; a mission may give its own weights. */
  readonly weight: number;
  /** Height steps above low water that the peak reaches. */
  readonly peakLevelSteps: number;
}

/** One point of the yearly level curve; the level between two points is a straight line. */
export interface FloodCurvePoint {
  /** Day of the year, 0 for the first day of the first month. */
  readonly dayOfYear: number;
  /** Level as a share of the year's peak, 0 to 100. */
  readonly percentOfPeak: number;
}

export interface FloodDef {
  /** Weakest first. */
  readonly strengths: readonly FloodStrengthDef[];
  /** Ordered by day; the level is 0 before the first point and after the last. */
  readonly curve: readonly FloodCurvePoint[];
  /** Index into `CalendarDef.months`. */
  readonly forecastMonth: number;
  /** Day of that month, 0 for its first day. */
  readonly forecastDay: number;
  readonly forecastAccuracyPercent: number;
  readonly fertilityPerFloodedDay: number;
  readonly fertilityCap: number;
  /** Share of last year's fertility kept by a tile the flood did not reach. */
  readonly fertilityCarryOverPercent: number;
  /** Repair payment for a waterlogged building, as a share of its cost. */
  readonly waterlogRepairCostPercent: number;
  /** Height step of the water surface at low water; a year's peak stands above it. */
  readonly lowWaterLevel: number;
  /** Terrain indices that go under water when the level reaches their height. */
  readonly floodableTerrain: readonly number[];
  /** A tile within this many tiles of a groundwater terrain is a groundwater tile. */
  readonly groundwaterDistance: number;
  /** Terrain indices that give groundwater. */
  readonly groundwaterTerrain: readonly number[];
}

// ---------------------------------------------------------------------------------------
// Economy, labour, risk
// ---------------------------------------------------------------------------------------

export interface EconomyDef {
  /** Multipliers on a tier's tax yield, lowest step first. */
  readonly taxStepsPercent: readonly number[];
  /** Index into `taxStepsPercent`. */
  readonly defaultTaxStep: number;
  /** Mood points per step above the default (negative) and below it (positive). */
  readonly moodPerTaxStepAbove: number;
  readonly moodPerTaxStepBelow: number;
  /** Share of the cost returned by a demolition inside the refund window. */
  readonly refundPercent: number;
  /** Length of the refund window in game days. */
  readonly fullRefundDays: number;
  /** Lowest funds allowed (a negative number), in a mission that names no limit of its own. */
  readonly debtLimit: number;
  /** Rings of the one rescue gift, in a mission that names none of its own. */
  readonly rescueGift: number;
  /** Index into `goods`: what the Council sends to a town's first granary in a mission that promises grain (`MissionSpec.councilGrain`). */
  readonly councilGrainGood: number;
}

export interface SectorDef {
  readonly id: string;
  readonly nameKey: TextKey;
}

export interface LabourDef {
  /** Staffing share below which a building stands idle. */
  readonly minEfficiencyPercent: number;
  readonly unemploymentWarnPercent: number;
  readonly shortageWarnPercent: number;
  /** Rings per `wageWorkers` workers per month, lowest step first. */
  readonly wageSteps: readonly number[];
  /** Index into `wageSteps`. */
  readonly defaultWageStep: number;
  readonly wageWorkers: number;
  readonly moodPerWageStep: number;
  /** Sectors in the default priority order. */
  readonly sectors: readonly SectorDef[];
}

/**
 * City mood, first version (PRD FR-HOUS-10): a base value plus one part per input. Each part
 * runs in a straight line from its low value (nobody) to its high value (everybody).
 */
export interface MoodDef {
  readonly base: number;
  /** Part for work: from `idlePenalty` (no worker has a job) to `employedBonus` (all have). */
  readonly employedBonus: number;
  readonly idlePenalty: number;
  /** Part for food: from `hungryPenalty` (no resident's house holds food) to `fedBonus` (all do). */
  readonly fedBonus: number;
  readonly hungryPenalty: number;
  /** Part for water: from 0 (every resident's house has water) down to `dryPenalty` (none has). */
  readonly dryPenalty: number;
  /** Part for the healer: from 0 (no resident's house is in a healer's care) to this (all are). 0 in a mission without healers. */
  readonly healedBonus: number;
}

export interface RiskDef {
  /** Risk value at which a building shows a marker. */
  readonly markerAt: number;
  /** Risk value at which a fire may start. */
  readonly eventAt: number;
  /** Monthly chance of the event once the risk is at `eventAt`. */
  readonly eventChancePercentPerMonth: number;
  readonly fireBurnDays: number;
  /** Chance per touching building per day that a fire spreads to it. */
  readonly fireSpreadPercentPerDay: number;
  /** A fire spreads only to a building whose fire risk is above this. */
  readonly fireSpreadAboveRisk: number;
  /** Share of the cost that rebuilding rubble takes. */
  readonly rebuildCostPercent: number;
  /** Index into `ContentDb.services`: the service whose walker resets fire risk and puts fires out. */
  readonly fireService: number;
}

/** A want of the whole town: of food (famine) or of water (thirst). */
export interface TownWantDef {
  /** A month counts when fewer than this percent of the residents have it at home. */
  readonly townSharePercent: number;
  /** From this month in a row on, families leave. */
  readonly months: number;
  /** Chance at a house's monthly check that a house in want loses one family. */
  readonly leaveChancePercent: number;
}

/** When a town is in trouble as a whole, and when it is lost (sim-core systems/mission/trouble.ts). */
export interface TroubleDef {
  /** The rule begins once the town has had this many residents. */
  readonly stoodAt: number;
  /** Fewer residents than this at a month's end and the month counts. */
  readonly fewResidents: number;
  /** The town is lost at this many such month ends in a row. */
  readonly fewMonths: number;
  readonly famine: TownWantDef;
  readonly thirst: TownWantDef;
}

// ---------------------------------------------------------------------------------------
// Missions
// ---------------------------------------------------------------------------------------

/** Goal predicates (PRD FR-MISS-03). A named knot is tied; a named monument is complete. */
export type GoalDef =
  | { readonly kind: "population"; readonly atLeast: number }
  /** `good` is an index into `ContentDb.goods`, or -1 for all food together. */
  | { readonly kind: "stock"; readonly good: number; readonly atLeast: number }
  /** `tier` is an index into `HousingDef.tiers`: that tier or better, for `residents` people. */
  | { readonly kind: "housing_tier"; readonly tier: number; readonly residents: number }
  | { readonly kind: "funds"; readonly atLeast: number }
  | { readonly kind: "promises_kept"; readonly atLeast: number }
  /** `strand` is an index into `StrandsDef.strands`: at least so many of its knots are tied. */
  | { readonly kind: "strand"; readonly strand: number; readonly atLeast: number }
  /** `knot` is an index into `StrandsDef.knots`: it is tied. */
  | { readonly kind: "knot"; readonly knot: number }
  /** `building` is an index into `ContentDb.buildings`, a monument: one stands complete. */
  | { readonly kind: "monument"; readonly building: number };

export interface PlanPlotDef {
  /** Index into `ContentDb.buildings` (a kind with a `plot` block). */
  readonly building: number;
  readonly count: number;
  readonly w: number;
  readonly h: number;
  /** Index into `ContentDb.goods`. */
  readonly crop: number;
}

export interface PlanBuildingDef {
  /** Index into `ContentDb.buildings`. */
  readonly building: number;
  readonly count: number;
}

export interface PlanRoadDef {
  /** Index into `ContentDb.roads`. */
  readonly road: number;
  readonly tiles: number;
}

/**
 * The reference city of a mission: the town that the closure arithmetic (PRD 8.10) says
 * meets the goals. The closure test checks it; the scripted settler may build toward it.
 */
export interface ReferencePlanDef {
  readonly houseLots: number;
  /** Index into `HousingDef.tiers`: the tier the plan's lots are counted at. */
  readonly housingTier: number;
  /** So many of `houseLots` stand higher, at `betterTier`; 0 (and -1) in a plan of one tier. */
  readonly betterLots: number;
  readonly betterTier: number;
  readonly plots: readonly PlanPlotDef[];
  readonly buildings: readonly PlanBuildingDef[];
  readonly roads: readonly PlanRoadDef[];
}

/** A compiled mission file. Assignable to `MissionDef`, which is all `createSim` needs. */
/**
 * A step of a mission the Council pays for once (sim-core systems/mission/steps.ts): what the
 * town must reach, and the rings it brings.
 */
export type CouncilStepDef =
  /** People living in houses / in houses a water source reaches. */
  | { readonly kind: "population" | "watered"; readonly atLeast: number; readonly rings: number }
  /** Units lying in stores. `good` is an index into `goods`, or -1 for all food together. */
  | { readonly kind: "stock"; readonly good: number; readonly atLeast: number; readonly rings: number }
  /** Days in a row without a fire in a town that is lived in, with at least so many residents at the end of them. */
  | { readonly kind: "fire_free_days"; readonly days: number; readonly residents: number; readonly rings: number }
  /** `tier` is an index into `HousingDef.tiers`: at least so many people live in that tier or better. */
  | { readonly kind: "housing_tier"; readonly tier: number; readonly atLeast: number; readonly rings: number };

/** How a question's target follows from the residents on the day of asking: residents x percent / 100 + plus, rounded up to `step`, at most `most`. */
export interface QuestionTargetDef { readonly percent: number; readonly plus: number; readonly step: number; readonly most: number }

/**
 * A question the Council may put, once a year (sim-core systems/mission/question.ts): what the
 * town is asked for, the month at whose end it is judged, and the rings it brings. The flat
 * numbers are what the core reads; a kind leaves out those it does not use.
 */
export interface CouncilQuestionDef extends Partial<QuestionTargetDef> {
  readonly kind: "stock" | "fed" | "watered" | "growth" | "calm";
  /** "stock": an index into `goods`, or -1 for all food together. */
  readonly good?: number;
  /** Index into `CalendarDef.months`: the question runs to the end of this month. */
  readonly month: number;
  readonly rings: number;
  /** Fewest residents a town must have to be asked. */
  readonly residents: number;
  /** Whether it is put while the mission is played, to a steward who stayed to govern after the victory, or to both. */
  readonly when: "always" | "playing" | "governing";
  /** "stock": the least share of residents with food at home, so that grain is not saved out of the bowls. */
  readonly fedPercent?: number;
  /** Bounds within which it still is a question; what they count depends on the kind. */
  readonly low?: number;
  readonly high?: number;
}

/** The Council's questions of a mission. */
export interface CouncilQuestionsDef {
  /** The first year with a question, counted from 1. */
  readonly fromYear: number;
  /** Days from the first of a year in which it may be put, and days the steward has to answer. */
  readonly askDays: number;
  readonly answerDays: number;
  readonly rows: readonly CouncilQuestionDef[];
}

/** A ware a visiting caravan sells. A treat and an animal work at once; a good goes into the stores. */
export interface VisitorWareDef {
  /** "treat": a jar handed out among the residents; "pack_animal": lives in the yard of a store with `packAnimalHands`; "good": food for the stores. */
  readonly kind: "treat" | "pack_animal" | "good";
  readonly price: number;
  /** "treat": the good in the jar, the residents one treats, the mood when all were, and the days it lasts. "good": what they bring. -1 and 0 for what does not apply. */
  readonly good: number;
  readonly residents: number;
  readonly mood: number;
  readonly days: number;
  /** "good": the most units of a visit, and how many of the first load are a gift. */
  readonly load: number;
  readonly gift: number;
}

/** A caravan that visits a town by itself (PRD FR-TRAD-10; the core: systems/mission/visitors.ts). */
export interface VisitorsDef {
  /** The first visit: a calendar year from 1 and a month index. */
  readonly fromYear: number;
  readonly fromMonth: number;
  /** Month indices on whose first day a visit falls due. */
  readonly months: readonly number[];
  readonly waitDays: number;
  readonly stayDays: number;
  readonly residents: number;
  /** Index into `ContentDb.walkers.kinds`. */
  readonly walker: number;
  /** All three are 0 for a caravan that buys nothing. */
  readonly purseFirst: number;
  readonly purseStep: number;
  readonly purseMost: number;
  readonly buys: readonly { readonly good: number; readonly price: number }[];
  readonly wares: readonly VisitorWareDef[];
}

/** The caravan of a town the player finishes later: it calls here once that is won (D_soku_bend_caravan). Its first visit has no month, so `fromYear` is 1 and `fromMonth` 0. */
export interface LaterVisitorsDef extends VisitorsDef {
  /** Id of the mission of that town. */
  readonly from: string;
}

/** One thing guests from a far land can leave in a town. What a kind does is the core's (systems/mission/guests.ts). */
export interface GuestChoiceDef {
  readonly kind: "slow_fire" | "mood" | "tree" | "sell" | "harvest";
  /** "slow_fire": percent by which the risk of fire rises more slowly; "mood": points; "harvest": percent more from every plot; "tree": what it adds to its place; "sell": rings. */
  readonly amount: number;
  /** How long it lasts, 0 for what stays. */
  readonly days: number;
  /** "tree": over how many tiles. */
  readonly reach: number;
  /** "tree", "sell": the good they take for it, and how many units. -1 and 0 for the others. */
  readonly good: number;
  readonly units: number;
}

export interface GuestPeopleDef {
  /** Index into `ContentDb.walkers.kinds`: who they are, for the picture and the words. */
  readonly walker: number;
  readonly choices: readonly GuestChoiceDef[];
}

/** The peoples from far lands who come to a town once in some years (D_far_guests). */
export interface GuestsDef {
  /** The month on whose first day they fall due. */
  readonly month: number;
  /** Calendar years (from 1) between which the first of them come, and years from one visit to the next. */
  readonly firstFrom: number;
  readonly firstTo: number;
  readonly gapFrom: number;
  readonly gapTo: number;
  readonly waitDays: number;
  readonly stayDays: number;
  readonly residents: number;
  readonly peoples: readonly GuestPeopleDef[];
}

/** The middle of a first view, and its zoom step counted from the nearest; null is the game's own first step. */
export interface StartLook {
  readonly x: number;
  readonly y: number;
  readonly zoomStep: number | null;
}

export interface MissionSpec extends MissionDef {
  /** Place in the campaign, 1 for the first mission. */
  readonly order: number;
  readonly townKey: TextKey;
  readonly titleKey: TextKey;
  readonly briefingKey: TextKey;
  /** Id of the frozen map, and its hash once the map is frozen (null until then). */
  readonly mapId: string;
  readonly mapHash: string | null;
  readonly mapWidth: number;
  readonly mapHeight: number;
  /** The date the mission opens on: year (1 is the first), month index, day (0 is the first). */
  readonly startYear: number;
  readonly startMonth: number;
  readonly startDay: number;
  /**
   * What a new town's view opens on, or null: from where people walk in, some way towards the middle.
   * `tall` and `low` are the same for a phone held upright and sideways (the window classes of the interface), whose
   * windows show another part of the valley; null is the look of a full window. No rule reads it.
   */
  readonly startLook: (StartLook & { readonly tall: StartLook | null; readonly low: StartLook | null }) | null;
  readonly startFunds: number;
  /** Whether the Council pays the town's wages (PRD FR-ECON-01). */
  readonly councilPaysWages: boolean;
  /** Rings the Council sends at each turn of the year while the goals are not all met; 0 for none. */
  readonly yearlyAllowance: number;
  /** Rings below which the purse is called low; 0 for never. */
  readonly lowFunds: number;
  /** The lowest the purse may go in this mission (zero or negative), or null for `economy.debtLimit`. */
  readonly debtLimit: number | null;
  /** Building indices that may be bought on debt; everything else, roads too, needs rings in the purse. Null: anything may. */
  readonly debtOnlyFor: readonly number[] | null;
  /** Rings sent once, the first time the purse stands below zero; 0 for none, null for `economy.rescueGift`. */
  readonly rescueGift: number | null;
  /** What the Council pays for, each once, in the order in which a town is expected to reach them. Empty for nothing. */
  readonly councilSteps: readonly CouncilStepDef[];
  /** What the Council asks for, one question a year; null for a mission without questions. */
  readonly councilQuestions: CouncilQuestionsDef | null;
  /** Units of `economy.councilGrainGood` the Council sends, once, to the town's first granary with a road; 0 for none. */
  readonly councilGrain: number;
  /** Road indices the player may lay. */
  readonly allowedRoads: readonly number[];
  /** Building indices the player may place. */
  readonly allowedBuildings: readonly number[];
  /** Good indices the player may choose as a plot's crop. */
  readonly allowedCrops: readonly number[];
  /** Index into `HousingDef.tiers`: houses do not rise above this tier in this mission. */
  readonly maxHousingTier: number;
  /** One weight per entry of `FloodDef.strengths`, replacing the base weights. */
  readonly floodWeights: readonly number[];
  /**
   * Index into `FloodDef.strengths`: the strength of the mission's first flood. Absent when
   * the mission leaves it to the draw.
   */
  readonly firstFloodStrength?: number;
  readonly goals: readonly GoalDef[];
  /** Years after which the mission fails, or null for no limit. */
  readonly yearLimit: number | null;
  readonly plan: ReferencePlanDef;
  /** Families who come with the founding: they wait at the entry until a lot stands for them; 0 for none. */
  readonly foundingFamilies: number;
  /** Families a month at the most in this mission, or null for `HousingDef.migrationMaxFamiliesPerMonth`. */
  readonly maxFamiliesPerMonth: number | null;
  /** Knots this mission has, as indices into `StrandsDef.knots`. */
  readonly knots: readonly number[];
  /** The yearly order for household ware, or null. */
  readonly wareOrder: WareOrderDef | null;
  /** The share of a year's tax that goes to the valley, in percent; 0 for none (PRD FR-ECON-08). */
  readonly valleySharePercent: number;
  /** What neighbours ask for, one request a year, or null (PRD FR-MISS-07, FR-MISS-08). */
  readonly requests: RequestsDef | null;
  /** The routes to partner towns, or null (PRD FR-TRAD-01). */
  readonly trade: TradeDef | null;
  /** The caravan that visits the town by itself, or null. */
  readonly visitors: VisitorsDef | null;
  /** Caravans of others that visit the town by themselves beside that one, each in months of its own (D_imrel_in_mission_2). */
  readonly moreVisitors: readonly VisitorsDef[];
  /** Caravans of later towns of the player's that call on this one after its victory. */
  readonly laterVisitors: readonly LaterVisitorsDef[];
  /** The peoples from far lands who come now and then, or null. */
  readonly guests: GuestsDef | null;
  /** The Keepers who have arrived here, as indices into `KeepersDef.keepers`; empty in a mission without them. */
  readonly keepers: readonly number[];
  /** Those who come later. Until then their shrines cannot be built. */
  readonly keepersComing: readonly ComingKeeperDef[];
  /** The scripted low flood, or null. */
  readonly lowYear: LowYearDef | null;
  /** Two thin years on end (D_thin_pair); absent in a mission that leaves them to chance. */
  readonly thinPair?: ThinPairDef;
  /** Percent that the work a Keeper helps (output, harvest, workshops) yields less while that Keeper is silent (D_nehiru). Absent: nothing. */
  readonly silentToll?: number;
  /** Families and ages: from the founding, offered, or null for a town that never has them. */
  readonly families: MissionFamiliesDef | null;
  /**
   * When the tax hall may be placed (D_hall_after_baskets): once the Council has paid for the deed that asks for this good in the stores,
   * or once so many live in the town. Absent: from the first day.
   */
  readonly hallFrom?: { readonly residents: number; readonly good: number };
  /** The one announced coming of families, or null. */
  readonly familyWave: FamilyWaveDef | null;
}

// ---------------------------------------------------------------------------------------
// Closure test parameters
// ---------------------------------------------------------------------------------------

/** Reference values and bounds of the economy closure test (PRD 8.10, TR-09). Not game rules. */
export interface ClosureDef {
  /** Side of the reference plot, in tiles. */
  readonly referencePlotSide: number;
  /** Fertility the arithmetic assumes for a typical plot, in percent. */
  readonly typicalFertilityPercent: number;
  /** Index into `HousingDef.tiers`: the tier whose workforce share the arithmetic uses. */
  readonly referenceTier: number;
  /** A plot must feed at least this many times the residents needed to staff it. */
  readonly minEatersPerStaffingResident: number;
  /** Every food producer must feed at least this many residents per worker. */
  readonly minResidentsFedPerFoodWorker: number;
  /** Bounds for workshops and the town's money; null while the data holds neither. */
  readonly town: ClosureTownDef | null;
}

// ---------------------------------------------------------------------------------------
// ContentDb
// ---------------------------------------------------------------------------------------

export interface ContentDb {
  /**
   * Hash of the kernel tables (calendar, terrain, road kinds, building kinds, walker kinds),
   * 8 hex digits. Recorded in saves and replay headers. It does not change with a value in a
   * rule document; `dataVersion` does.
   */
  readonly version: string;
  /** Hash of every raw data document, 8 hex digits: changes with any value in any file. */
  readonly dataVersion: string;
  readonly calendar: CalendarDef;
  readonly terrain: readonly TerrainKindDef[];
  readonly roads: readonly RoadKindDef[];
  readonly buildings: readonly BuildingKindDef[];
  readonly walkers: WalkersDef;
  readonly goods: readonly GoodDef[];
  readonly services: readonly ServiceDef[];
  readonly housing: HousingDef;
  readonly flood: FloodDef;
  readonly economy: EconomyDef;
  readonly labour: LabourDef;
  readonly mood: MoodDef;
  readonly risk: RiskDef;
  readonly trouble: TroubleDef;
  /** In campaign order. */
  readonly missions: readonly MissionSpec[];
  readonly closure: ClosureDef;
  /** The rules of a town that pays its way (tax, wages, workshops); null in a set without them (mission 1). */
  readonly town: TownDef | null;
  /** Wear, health and discontent (data/risk-2.json); null in a set without them (mission 1). */
  readonly townRisk: TownRiskDef | null;
  /** The strands of the reed crown and their knots; null in a set without them. */
  readonly strands: StrandsDef | null;
  /** The Keepers (data/keepers.json); null in a set without them (missions 1 and 2). */
  readonly keepers: KeepersDef | null;
  /** Families and ages (data/families.json); null in a set without them (mission 1). */
  readonly families: FamiliesDef | null;
  /** Monument work and the hands of the fields between harvest and sowing (data/works.json); null in a set without them (missions 1 and 2). */
  readonly works: WorksDef | null;
}

/** The raw, unvalidated JSON documents that `compileContent` turns into a ContentDb. */
export interface RawContent {
  readonly calendar: unknown;
  readonly terrain: unknown;
  /** Road kinds (kernel table: ids and names). */
  readonly roads: unknown;
  /** Kernel building kinds (id, name, footprint, patrol): one entry per file. */
  readonly buildings: readonly unknown[];
  /** Kernel walker kinds and the base speed: one entry per file. */
  readonly walkers: readonly unknown[];
  /** Rule sheets for road kinds, by id. */
  readonly roadRules: unknown;
  /** Rule sheets for kernel building kinds and further kinds: one entry per file. */
  readonly buildingRules: readonly unknown[];
  /** Walker tunables, rule sheets for kernel walker kinds and further kinds: one entry per file. */
  readonly walkerRules: readonly unknown[];
  /** One entry per file under data/goods. */
  readonly goods: readonly unknown[];
  readonly services: unknown;
  readonly housing: unknown;
  readonly flood: unknown;
  /** Money and labour tunables. */
  readonly economy: unknown;
  readonly risk: unknown;
  /** When a town is in trouble as a whole, and when it is lost. */
  readonly trouble: unknown;
  /** One entry per data/missions/<id>/mission.json. */
  readonly missions: readonly unknown[];
  readonly closure: unknown;
  /**
   * What a set may add on top (data set 2 on; town.ts). A set that leaves them out, as
   * mission 1's does, has the same `dataVersion` as before they existed.
   */
  readonly moreServices?: readonly unknown[];
  readonly town?: unknown;
  /** Needs `town`: whose care the healer's is. */
  readonly townRisk?: unknown;
  readonly strands?: unknown;
  readonly closureTown?: unknown;
  /** src/keepersSet.ts lays it on, with the services, shrines and walker it names. */
  readonly keepers?: unknown;
  readonly families?: unknown;
  /** Needs `town`. */
  readonly works?: unknown;
}

/** Message catalogue: text key -> text in one language. */
export type TextCatalogue = Readonly<Record<string, string>>;

/** The same keys in every language. */
export type TextCatalogues = Readonly<Record<"en" | "ru", TextCatalogue>>;
