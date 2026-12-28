// SimView: read-only access to live state for the renderer and the interface (API-M3).
// Everything read from the view is valid only until the next step() or applyCommands();
// adapters copy what they keep. Arrays are the simulation's own typed arrays, typed
// read-only: an adapter must never write to them (API-X1).
import type { ContentDb } from "@rc/content";
import { RUIN_RUBBLE, buildingWalker } from "../entities/buildings";
import { idOfSlot, resolveId } from "../entities/stores";
import { walkerOwner } from "../entities/walkers";
import { dateAtTick } from "../kernel/calendar";
import type { CalendarDate } from "../kernel/calendar";
import type { SimContext } from "../kernel/state";
import { routeOnLand } from "../routing/landroute";
import { routeOnRoads } from "../routing/roadroute";
import { routeFailReason } from "../routing/route";
import type { RouteFailReason } from "../routing/route";
import { listAt, listLength, wideRowSum } from "../entities/tables";
import {
  checkDemolish, checkPlaceBuilding, checkPlaceLots, checkPlacePlot, checkTurn, hasFront, placeableCells, placedH, placedW, checkPlaceRoad, checkUndo, isBridge, neighbourTile, placementCost, purseFloor, refundOf, ROAD_PURCHASE,
} from "../systems/build/build";
import { emptyCensus, moodOf, takeCensus } from "../systems/city/census";
import {
  BUILDING_REPORTS, REPORT_BURNING, REPORT_CART_NOWHERE, REPORT_HANDS_AT_SITE, REPORT_OUT_OF_SEASON, REPORT_SEASON_DONE, REPORT_NO_INPUT, REPORT_OUTPUT_FULL, REPORT_YARD_NOWHERE, REPORT_IDLE, REPORT_NO_ROAD, REPORT_NO_WORKERS, REPORT_RUBBLE, REPORT_RUBBLE_WORN, REPORT_STORE_HELD, REPORT_STORE_NOTHING, REPORT_SWITCHED_OFF, accessTileOf,
  dayOfTick, efficiencyPercent, hasGroundwater, hasRoadAccess, houseWater, housesServedBy, isSwitchedOff, kindOf, placementWarningAt, staffOf, waterReachRect, workersNeededBy,
} from "../systems/city/rules";
import type { BuildingReport, PlacementWarning, ReachRect } from "../systems/city/rules";
import { plotForecast, plotGround } from "../systems/farm/farm";
import type { PlotForecast, PlotGroundAnswer } from "../systems/farm/farm";
import { createSupply } from "../systems/goods/supply";
import type { CartBlockReason, HaulBlock, InputBlockReason, OutputBlockReason, RoadGapAnswer, SupplyBlockReason } from "../systems/goods/supply";
import { housesOnRounds, patrolOf, roadStepsFrom, stepsToFootprint } from "../systems/walkers/round";
import type { PatrolAnswer, RoundHouse } from "../systems/walkers/round";
import { arrivalsOf } from "../systems/housing/arrivals";
import type { ArrivalsAnswer } from "../systems/housing/arrivals";
import { HOUSE_NEEDS, desirabilityOf, houseNeeds, riseDelay } from "../systems/housing/housing";
import type { HouseNeed, NeedLine } from "../systems/housing/housing";
import { familiesForMonth } from "../systems/housing/migration";
import { buildFloodReach, floodLevelFp } from "../systems/flood/flood";
import type { FloodStrengthDef } from "../systems/flood/params";
import {
  GOAL_FIELDS, GOAL_KINDS, LEDGER_LINES, rescueWithheld, MISSION_LOST, MISSION_MOVED_ON, MISSION_PLAYING, MISSION_STATUSES, buildingAllowed, checkContinue, fundsStateOf, goalCount,
  goalTarget, goalValue, roadAllowed,
} from "../systems/mission/mission";
import { annalMonths } from "../systems/mission/annals";
import type { AnnalMonth } from "../systems/mission/annals";
import {
  QUESTION_NONE, QUESTION_TAKEN, questionCount, questionGood, questionHolds, questionJudgedLast, questionKind, questionRings, questionStand,
} from "../systems/mission/question";
import type { QuestionKind } from "../systems/mission/question";
import { checkSendOrder } from "../systems/mission/order";
import { checkAdmit, checkLetBuy } from "../systems/mission/visitors";
import { STEP_FIELDS, STEP_KINDS, hallOpen, stepCount, stepPaid, stepValue } from "../systems/mission/steps";
import type { StepKind } from "../systems/mission/steps";
import { townHasFood, townHasWater, townStage } from "../systems/mission/trouble";
import type { TownStage } from "../systems/mission/trouble";
import type { FundsState, GoalKind, LedgerLine, MissionStatus } from "../systems/mission/mission";
import { canCatchFire, checkRebuild } from "../systems/risk/fire";
import { inCare } from "../systems/risk/health";
import type { RubbleCause } from "../systems/risk/rubble";
import { wearRise } from "../systems/risk/wear";
import { careAnswer } from "./care";
import type { CareAnswer } from "./care";
import type { LoggedCommand, RejectReason } from "./commands";
import { cordTicksLeft, houseTaxParts } from "../systems/economy/month";
import { underWayTo } from "../systems/goods/cartage";
import { producerIdle } from "../systems/goods/production";
import { tradeAnswer } from "./trade";
import type { TradeAnswer } from "./trade";
import { requestAnswer, shareAnswer, wordAnswer } from "./valley";
import type { RequestAnswer, ShareAnswer, WordAnswer } from "./valley";
import { checkSendRequest } from "../systems/mission/requests";
import { familyWaveAnswer, goodPolicyAnswer, goodsBookAnswer, handsOf, labourAnswer, producerAnswer, stampAnswer, strandAnswers, treasuryAnswer, wareOrderAnswer } from "./town";
import { giftAnswer, guestsAnswer, peopleAnswers, saplingAnswers } from "./guests";
import type { GiftAnswer, GuestsAnswer, PeopleAnswer, SaplingAnswer } from "./guests";
import { familiesAnswer, houseFamilyAnswer } from "./families";
import type { FamiliesAnswer, HouseFamilyAnswer } from "./families";
import { keeperAnswers } from "./keepers";
import type { KeeperAnswer } from "./keepers";
import { worksView } from "./works";
import type { WorksView } from "./works";
import { handsKeptFromFields } from "../systems/works/seasonal";
import { fallGrace, readingAccuracy } from "../systems/keepers/boons";
import { checkHoldFeast } from "../systems/keepers/feast";
import { feastRings } from "../systems/keepers/feasts-past";
import { checkSetOffering } from "../systems/keepers/offering";
import { callerAnswers, callerKind, treatAnswer, visitorsAnswer } from "./visitors";
import type { CallerAnswer, TreatAnswer, VisitorsAnswer } from "./visitors";
import type { FamilyWaveAnswer, GoodFlowAnswer, GoodPolicyAnswer, LabourAnswer, ProducerAnswer, ProducerIdle, RiseHold, StampAnswer, StrandAnswer, TreasuryAnswer, WareOrderAnswer } from "./town";

const untilLeaving = (counted: number, from: number): number => (counted === 0 || counted >= from ? 0 : from - counted);

/** A typed array that may be read but not written. */
export interface ReadonlyIntArray {
  readonly length: number;
  readonly [index: number]: number;
}

export interface GridView {
  readonly width: number;
  readonly height: number;
  /** Row-major layers, `index = y * width + x`. */
  readonly layers: {
    /** Index into ContentDb.terrain. */
    readonly terrain: ReadonlyIntArray;
    /** Elevation in steps. */
    readonly height: ReadonlyIntArray;
    /** 0 = no road, else index into ContentDb.roads plus one. */
    readonly road: ReadonlyIntArray;
    /** Building id covering the tile, or -1. */
    readonly occupant: ReadonlyIntArray;
    /** 0 = nothing, else a resource kind plus one. */
    readonly resource: ReadonlyIntArray;
    /** Silt left by the river, 0 .. 255. */
    readonly fertility: ReadonlyIntArray;
    /** 0 = dry, else the water depth step on the tile. Derived by the core, never stored in a map. */
    readonly flood: ReadonlyIntArray;
    /** Sum of the desirability stamps of all buildings. */
    readonly desirability: ReadonlyIntArray;
    /** 0 = cannot be walked now, else the id of the connected piece of ground. */
    readonly region: ReadonlyIntArray;
  };
}

/** The river and its year. All strengths are indices into `strengths`, weakest first. */
export interface FloodView {
  /** False when the content carries no flood data: the river then never moves. */
  readonly active: boolean;
  /** Strength ids and name keys, weakest first. Empty when not active. */
  readonly strengths: readonly { readonly id: string; readonly nameKey: string }[];
  /** This year's strength. */
  readonly strength: number;
  /** What the last Reading announced, or -1 when there was none yet. */
  readonly forecast: number;
  /**
   * True from the Reading until the year turns: the forecast is about the coming year.
   * False afterwards: it was about this year, and `forecast === strength` says whether it
   * was right.
   */
  readonly forecastIsForNextYear: boolean;
  /** How often in a hundred a Reading is right in this town now: the usual chance, or more by the boon of a Keeper. */
  readonly accuracyPercent: number;
  /** Height step of the water surface at low water. */
  readonly lowWaterLevel: number;
  /** The water level now, in 1/1024 of a height step. The renderer moves the surface between ticks. */
  readonly levelFp: number;
  /** The level at any tick for a strength (default: this year's), for the Year Ring's curve. */
  levelFpAt(tick: number, strength?: number): number;
  /** 1 for each tile under water at the peak of a year of the given strength, else 0. A new array per call. */
  reach(strength: number): Uint8Array;
  /**
   * The weights of the yearly draw of a strength, one per strength (a new array per call;
   * empty when not active): a strength with weight 0 never comes in this city, and the
   * weight over the sum is how often a strength comes in the long run.
   */
  weights(): number[];
}

/** The answer to "is there a way from here to there, and how long". */
export interface RouteAnswer {
  /** Null when a route exists, else why not (a text key). */
  readonly reason: RouteFailReason | null;
  /** Number of steps of the shortest route, or -1. */
  readonly steps: number;
}

/** The answer to "may this be placed, and what does it cost" for a road drag, a plot or a rectangle of lots. */
export interface PlacementAnswer {
  /** Null when the placement would be accepted now, else the reason code. */
  readonly reason: RejectReason | null;
  /** The tile the reason is about (for a road: the first blocked tile of the path), or -1, -1. */
  readonly x: number;
  readonly y: number;
  /** Rings it would cost; 0 when refused. */
  readonly cost: number;
  /** Road tiles that would change, or buildings that would be placed; 0 when refused. */
  readonly count: number;
}

/** Why no load goes between a building and a store, and the store at fault (FR-UI-05). */
export interface HaulBlockAnswer<R extends string> {
  /** The one cause that holds, as a text key (systems/goods/supply.ts has the order in which they are ruled out). */
  readonly reason: R;
  /** Id of the store at fault, or -1 when the town has no store that would do. */
  readonly store: number;
  /** Only when the store is joined by road and too far away: the road steps to it, and the most a load is carried. */
  readonly steps?: number;
  readonly limit?: number;
}
/** Why a crop cannot leave its plot. */
export type CartBlockAnswer = HaulBlockAnswer<CartBlockReason>;
/** Why a stall gets nothing from the stores. */
export type SupplyBlockAnswer = HaulBlockAnswer<SupplyBlockReason>;

/** Why what a producer made, or what a yard is to send away, finds no taker. */
export type OutputBlockAnswer = HaulBlockAnswer<OutputBlockReason>;
/** Why the input a workshop lacks does not come. */
export type InputBlockAnswer = HaulBlockAnswer<InputBlockReason>;

/** What clearing an area would do (FR-ROAD-07). */
export interface DemolishAnswer {
  readonly reason: RejectReason | null;
  readonly buildings: number;
  readonly roadTiles: number;
  /** Rings the clearing would pay back now. */
  readonly refund: number;
  /** Slot of a complete monument among them, or -1: it goes only with a word of its own (`monument` in the command). */
  readonly monument: number;
}

/**
 * Where the road on a tile changes level: for each side, the ground height of the road tile
 * beside it minus this tile's own, in height levels. 0 on a side with no road, on a level
 * joint, and on every side of a tile without a road. The renderer draws a ramp where a
 * value is not 0.
 */
export interface RoadStepAnswer {
  readonly north: number;
  readonly east: number;
  readonly south: number;
  readonly west: number;
}

/** What rebuilding the rubble on a tile would cost (FR-RISK-03). */
export interface RebuildAnswer {
  /** Null when "rebuild" would be accepted now. */
  readonly reason: RejectReason | null;
  /** Rings the rebuilding costs; 0 when refused. */
  readonly cost: number;
}

/** One line of the yearly ledger (FR-ECON-01). Income is positive, spending negative. */
export interface LedgerLineAnswer {
  /** The line's name as a text key. */
  readonly line: LedgerLine | "ledger.feasts";
  readonly thisYear: number;
  readonly lastYear: number;
}

/** The ledger of this calendar year and the one before. The lines of a year sum to what the purse changed by in it. */
export interface LedgerAnswer {
  readonly lines: readonly LedgerLineAnswer[];
  readonly thisYearTotal: number;
  readonly lastYearTotal: number;
}

/** One goal with its live progress (FR-MISS-03): a goal pill. */
export interface GoalAnswer {
  readonly kind: GoalKind;
  /** "stock": index into ContentDb.goods, or -1 for all food together. -1 for other kinds. */
  readonly good: number;
  /** "housing_tier": index into ContentDb.housing.tiers (that tier or better). -1 for other kinds. */
  readonly tier: number;
  /** "strand": index into ContentDb.strands.strands. -1 for other kinds. */
  readonly strand: number;
  /** "knot": index into ContentDb.strands.knots; `current` is 1 while it is tied. -1 for other kinds. */
  readonly knot: number;
  /** "monument": index into ContentDb.buildings; `current` is 1 while one stands complete. -1 for other kinds. */
  readonly building: number;
  /** What the city has now, and what the goal asks for. */
  readonly current: number;
  readonly target: number;
  readonly met: boolean;
}

/** One step the Council pays for (decision D_council_pays_for_deeds), with the town's progress towards it. */
export interface CouncilStepAnswer {
  readonly condition: StepKind;
  /** "stock": index into ContentDb.goods, or -1 for all food together. -1 for other conditions. */
  readonly good: number;
  /** "fire_free_days": the residents the town must have beside the days. 0 for other conditions. */
  readonly residents: number;
  /** "housing_tier": index into ContentDb.housing.tiers (that tier or better). -1 for other conditions. */
  readonly tier: number;
  /** What the town has now (people, units or days), and what the step asks for. */
  readonly current: number;
  readonly target: number;
  /** Rings it brings. */
  readonly rings: number;
  readonly paid: boolean;
  /** True while it can still be earned: not paid yet, and the mission is being played. */
  readonly open: boolean;
}

/** The question the Council has put, or that the steward has taken on (decision D_council_question). */
export interface CouncilQuestionAnswer {
  /** True once it was taken on; false while the Council waits for the answer. */
  readonly taken: boolean;
  readonly kind: QuestionKind;
  /** "stock": index into ContentDb.goods, or -1 for all food together. -1 for other kinds. */
  readonly good: number;
  /** What the town has now (units, residents or days), and what is asked for. The target of "fed" and "watered" grows with the town. */
  readonly current: number;
  readonly target: number;
  /** Percent of the residents with food at home, and the least that counts beside the grain ("stock"; else 0). */
  readonly fedPercent: number;
  readonly fedNeeded: number;
  /** True while everything asked for holds. */
  readonly holds: boolean;
  /** True when it is judged at the end of its last day; false when it is met as soon as it holds. */
  readonly judgedLast: boolean;
  readonly rings: number;
  /** Days left to answer / to meet it, today counted; `daysToAnswer` is 0 once taken on. */
  readonly daysToAnswer: number;
  readonly daysLeft: number;
  /** Index of the month whose last day is the question's last day. */
  readonly month: number;
}

/** Where the mission stands (FR-MISS-02, FR-MISS-05). */
export interface MissionView {
  /** "playing"; "won" once all goals held and until the player chooses; then "governing" or "movedOn". "lost" once the town has emptied, before or after a victory (`wonTick` tells). */
  readonly status: MissionStatus;
  /** The tick in which all goals held, or -1 before the victory. */
  readonly wonTick: number;
  /** True while the Council pays the workers' wages. */
  readonly councilPaysWages: boolean;
  /** Rings the Council sends at each turn of the year while the mission is being played; 0 for none or once it is won. */
  readonly yearlyAllowance: number;
  /** Rings of the one rescue gift the Council still holds for the first time the purse goes below zero; 0 once sent, while it is held back for broken promises, and in a mission without one. */
  readonly rescueGiftWaiting: number;
  /** The steps the Council pays for, in the order of the mission's list; empty when it pays for none. */
  councilSteps(): CouncilStepAnswer[];
  /** The question of the year, put or taken on; null when none is open. */
  question(): CouncilQuestionAnswer | null;
  /** Whether this mission's Council asks questions at all, and how the questions so far ended. */
  readonly questions: { readonly any: boolean; readonly fromYear: number; readonly met: number; readonly missed: number; readonly declined: number };
  /** Units of grain the Council still holds for the town's first granary with a road; 0 when none was promised and once it arrived. */
  readonly councilGrainWaiting: number;
  /** Index of the good the Council's grain is (`economy.councilGrainGood`). */
  readonly councilGrainGood: number;
  /** True when the Council lends for some kinds of building only; `spendable` says for each. */
  readonly debtSelective: boolean;
  /** True when the mission lists what may be placed; without lists everything may. */
  readonly limited: boolean;
  /** Whether the mission lets the player place a building kind / a road kind (by id). False for an unknown id. */
  allowsBuilding(building: string): boolean;
  allowsRoad(road: string): boolean;
  /** Null while "continueMission" with this choice would be accepted, else the reason code. */
  canContinue(choice: "stayAndGovern" | "moveOn"): RejectReason | null;
  /** Whether the tax hall may be placed yet: true in a mission that does not hold it back (D_hall_after_baskets). */
  hallOpen(): boolean;
  /** The strands of the reed crown with their knots; empty in a mission without them. */
  strands(): StrandAnswer[];
  /** The order for household ware that is open now, or null. */
  order(): WareOrderAnswer | null;
  /** The caravan that is in the valley, or null. */
  visitors(): VisitorsAnswer | null;
  /** Index of the walker kind of the caravan that is here, or was here last; before any visit the mission's own; -1 where none calls. */
  caller(): number;
  /** Every caravan that calls on this town: the mission's own first, then those admitted later. */
  callers(): CallerAnswer[];
  /** Null while "admitVisitors" with the caravan of that mission's town would be accepted, else the reason code. */
  canAdmit(from: string): RejectReason | null;
  /** Null while "letVisitorsBuy" would be accepted, else the reason code. */
  canLetBuy(): RejectReason | null;
  /** The guests from a far land who are on their way, here or leaving; null otherwise. */
  guests(): GuestsAnswer | null;
  /** The peoples who may come to this town, and how often each has been here. Empty where none comes. */
  peoples(): PeopleAnswer[];
  /** What guests left that lasts for a time, or null. */
  guestGift(): GiftAnswer | null;
  /** The saplings that grow in the town. */
  saplings(): SaplingAnswer[];
  /** The Keepers who have arrived, in the order of the mission: cords, shrines, the three questions and the next day. Empty where none has. */
  keepers(): KeeperAnswer[];
  /** Null while "setOffering" for the Keeper with this id would be accepted, else the reason code. */
  canSetOffering(keeper: string): RejectReason | null;
  /** Null while "holdFeast" for the Keeper with this id would be accepted, else the reason code. */
  canHoldFeast(keeper: string, great?: boolean): RejectReason | null;
  /** Keepers who will come, and the day (counted from tick 0) on whose first tick each does. */
  keepersComing(): readonly { readonly keeper: number; readonly day: number }[];
  /** The valley's share of the tax, or null in a mission without one. */
  share(): ShareAnswer | null;
  /** The request that is open, put or taken on, or null. */
  request(): RequestAnswer | null;
  /** The Kept Word: promises kept and broken; null in a mission in which nobody asks. */
  word(): WordAnswer | null;
  /** Null while "sendRequest" would be accepted, else the reason code. */
  canSendRequest(): RejectReason | null;
  /** The routes to partner towns and the rules of the goods, or null in a mission without routes. */
  trade(): TradeAnswer | null;
  /** The treat that lasts, or null. */
  treat(): TreatAnswer | null;
  /** The families who are announced to come together, or null. */
  wave(): FamilyWaveAnswer | null;
  /** Null while "sendWareOrder" with this good (an id; none = any of the order) would be accepted, else the reason code. */
  canSendOrder(good?: string): RejectReason | null;
}

/** The trouble of the whole town as it stands now (systems/mission/trouble.ts). */
export interface TroubleView {
  /** How the town stands, in one word (TOWN_STAGES): the one value music and lights may follow. */
  readonly stage: TownStage;
  /** True once the town has had enough residents for the rule to hold. */
  readonly stood: boolean;
  /** Months in a row counted as famine and as thirst, and the months until families leave (0 when they do, or when nothing is counted). */
  readonly famineMonths: number;
  readonly famineUntilLeaving: number;
  readonly thirstMonths: number;
  readonly thirstUntilLeaving: number;
  /** Month ends in a row with too few residents, and those left until the town is lost (the whole count while nothing is counted). */
  readonly fewMonths: number;
  readonly fewMonthsLeft: number;
  /** Whether food and water reach the town if a month began now: what a rescue needs. */
  hasFood(): boolean;
  hasWater(): boolean;
}

/**
 * The values the city was created with. They never change; the shell records them in the
 * save envelope and in a replay header.
 */
export interface StartParameters {
  readonly missionId: string;
  readonly mapId: string;
  readonly seed: number;
  /** The first tick of the city: the mission's start date. */
  readonly startTick: number;
  readonly startFunds: number;
  readonly sandbox: boolean;
  readonly councilPaysWages: boolean;
}

/** The city's people and purse in numbers, counted when asked. */
export interface CitySummary {
  /** Rings in the purse; may be negative down to the debt limit. */
  readonly funds: number;
  /** How the purse stands: fine, low (under `lowFundsBelow`) or in debt (under zero). */
  readonly fundsState: FundsState;
  /** Rings below which the purse is called low (mission data); 0 for never. */
  readonly lowFundsBelow: number;
  /** The lowest the purse may go: placements that would take it below are refused. */
  readonly debtLimit: number;
  /** True for a city made from a bare mission id: no purse limit, no groundwater rule, labour not counted. */
  readonly sandbox: boolean;
  /** Residents of all houses. */
  readonly population: number;
  /** Places in all houses at their present tier. */
  readonly capacity: number;
  /** Free places in lots with road access, not counting families on their way. */
  readonly vacancy: number;
  /** Residents who work. */
  readonly workforce: number;
  /** Workers all buildings with road access need. */
  readonly jobs: number;
  /** Workers at work. */
  readonly employed: number;
  /**
   * City mood, 0..100, and its parts as signed numbers: `mood` is the sum of `moodBase`, `moodWork`,
   * `moodFood`, `moodWater`, `moodTax`, `moodWage`, `moodUnpaid`, `moodHealer`, `moodTreat`, `moodGuests`, `moodFeast`, `moodSilence` and `moodCut`. Those
   * from `moodTax` to `moodHealer` and `moodCut` are 0 in a town without town rules.
   */
  readonly mood: number;
  readonly moodBase: number;
  readonly moodWork: number;
  readonly moodFood: number;
  /** The part for water: 0 when every resident's house has water, down to `mood.dryPenalty` when none has. */
  readonly moodWater: number;
  /** The parts for the tax step and for the wage step. */
  readonly moodTax: number;
  readonly moodWage: number;
  /** In place of the part for wages while the last month's were not paid in full. */
  readonly moodUnpaid: number;
  readonly moodHealer: number;
  /** What a treat bought from a visiting caravan adds while it lasts. */
  readonly moodTreat: number;
  /** What guests from a far land showed or told, while it lasts. */
  readonly moodGuests: number;
  /** A feast of a Keeper, while it is remembered. */
  readonly moodFeast: number;
  /** The silence of a Keeper: 0 or less, once, however many are silent. */
  readonly moodSilence: number;
  /** What the ends of the scale take off (below 0) or add. */
  readonly moodCut: number;
  /** Residents of houses whose larder holds some food, and of houses no water source reaches. */
  readonly fedResidents: number;
  readonly dryResidents: number;
  /** Residents of houses in a healer's care; 0 in a town without town rules. */
  readonly healedResidents: number;
  /** Field hands between harvest and sowing: neither at work nor unemployed; 0 in a town without town rules. */
  readonly seasonalHands: number;
  /** Workers with nothing to do, and jobs nobody fills; as shares of the workforce and of the jobs, in percent rounded down. */
  readonly unemployed: number;
  readonly unemployedPercent: number;
  readonly openJobs: number;
  readonly shortagePercent: number;
  /** Families still to arrive this month. */
  readonly familiesDue: number;
  /**
   * Families that would set out if a month began now: the rule of the month's first day
   * (by the mood, never more than the vacant places take) with the city as it stands.
   * How many of them would find a lot is `SimView.arrivals()`.
   */
  readonly familiesIfMonthBegan: number;
}

/** The inspector's answer for a house (FR-HOUS-05, 06, 07; SIM-M15). */
export interface HouseAnswer {
  /** Index into ContentDb.housing.tiers. */
  readonly tier: number;
  readonly residents: number;
  readonly capacity: number;
  /** Residents on their way to the house. */
  readonly arriving: number;
  /** True while a need of the present tier fails: the house falls when `checksUntilFall` reaches 0. */
  readonly warning: boolean;
  /** The need that fails, or null. */
  readonly failingNeed: HouseNeed | null;
  /** Monthly checks left before the house falls; 0 when there is no warning. */
  readonly checksUntilFall: number;
  /** How many such checks in a row it takes: the number of the data, and more while a Keeper adds to it. */
  readonly fallGrace: number;
  /** Monthly checks in a row that met the next tier, and how many it takes to rise. */
  readonly riseChecks: number;
  /** -1 while the tax lets no house rise. */
  readonly riseChecksNeeded: number;
  /** Why it does not rise now. */
  readonly riseHold: RiseHold;
  /** True while the reckoner has passed it lately enough to pay, for how many ticks more, and what it owes a month, in thousandths of a ring. */
  readonly onCord: boolean;
  readonly cordTicksLeft: number;
  readonly taxThousandths: number;
  /** Water level the house gets now. */
  readonly waterLevel: number;
  /** Months of supply per good in the larder, in tenths of a month, for the goods it holds. */
  readonly larder: readonly { readonly good: number; readonly monthsTenths: number }[];
  /** Days the sickness of the house still lasts; 0 = its people are well. */
  readonly sickDays: number;
  /** True while the house is in a healer's care: it does not fall sick, and a sickness ends with nobody leaving. */
  readonly inCare: boolean;
  /** Checklist of the present tier. */
  readonly needs: readonly NeedLine[];
  /** Checklist of the next tier ("missing for next tier"), or null at the highest tier. */
  readonly nextNeeds: readonly NeedLine[] | null;
}

/** Building columns by slot index; only slots below `slots` with `alive[i] == 1` hold a building. */
export interface BuildingsView {
  /** Upper bound of slot indices in use. */
  readonly slots: number;
  /** Number of buildings. */
  readonly count: number;
  readonly alive: ReadonlyIntArray;
  /** Index into ContentDb.buildings. */
  readonly kind: ReadonlyIntArray;
  /** North-west corner of the footprint. */
  readonly x: ReadonlyIntArray;
  readonly y: ReadonlyIntArray;
  readonly state: ReadonlyIntArray;
  /** Footprint of this instance (a drawn plot has its own size; an odd quarter turn changes the kind's sides over). */
  readonly w: ReadonlyIntArray;
  readonly h: ReadonlyIntArray;
  /** Day (counted from the city's first) on which the building was placed. */
  readonly builtDay: ReadonlyIntArray;
  /** Workers the daily labour round gave it. */
  readonly staff: ReadonlyIntArray;
  /** House: tier index, residents, residents on their way. */
  readonly tier: ReadonlyIntArray;
  readonly residents: ReadonlyIntArray;
  readonly arriving: ReadonlyIntArray;
  /** House: monthly checks in a row failing the present tier (above 0: the warning marker). */
  readonly fallCount: ReadonlyIntArray;
  /** Destination walkers (carters, a buyer) the building has out. */
  readonly walkersOut: ReadonlyIntArray;
  /** Fire risk, 0 up to ContentDb.risk.eventAt (the risk lens). */
  readonly fireRisk: ReadonlyIntArray;
  /** Day changes the building still burns; 0 = it does not burn. */
  readonly burnDays: ReadonlyIntArray;
  /** Wear, 0 up to ContentDb.risk.eventAt; on rubble left by a collapse the full value. */
  readonly wear: ReadonlyIntArray;
  /** House: day changes its people are still sick; 0 = well. */
  readonly sickDays: ReadonlyIntArray;
  /** 0 = sound, 1 = rubble of its kind (the footprint is kept, nothing works), 2 = rebuilt from rubble. */
  readonly ruin: ReadonlyIntArray;
  /** The heading the player chose, in quarter turns clockwise from the south PLUS ONE (1 to 4); 0 = none: it looks at a road beside it. */
  readonly turnPlusOne: ReadonlyIntArray;
  /** 1 while a pack animal lives in the yard of the store. */
  readonly packAnimal: ReadonlyIntArray;
  /** False for what cannot burn as it stands now: a kind that never burns, a plot, rubble, and a house nobody lives in. */
  canCatchFire(slot: number): boolean;
  /** True while the building shows the fire warning mark: its risk is at ContentDb.risk.markerAt or above. */
  fireMarked(slot: number): boolean;
  /** False for what does not wear as it stands now: a plot, a garden, a well, rubble, a house nobody lives in, and everything in a mission without a mender's yard. */
  canWear(slot: number): boolean;
  /** True while a building that stands shows the wear warning mark: its wear is at ContentDb.risk.markerAt or above. */
  wearMarked(slot: number): boolean;
  /** What brought down the building whose rubble lies in a slot; null when no rubble lies there. */
  rubbleFrom(slot: number): RubbleCause | null;
  /** Whether the building in a slot is switched off: by its own switch ("building", which counts first), with its sector, or not (null). */
  switchedOff(slot: number): "building" | "sector" | null;
  /** The producer in a slot, or null for any other building, and until line 2 fills it. */
  producer(slot: number): ProducerAnswer | null;
  /** Workers the building in a slot needs now (none while switched off), and has now (all it needs in a sandbox city with road access). */
  workersNeeded(slot: number): number;
  workers(slot: number): number;
  /** Staffed / needed in percent; 100 when it needs nobody, 0 when it is switched off. */
  efficiency(slot: number): number;
  /** Road access as its kind needs it (FR-ROAD-03). */
  hasRoadAccess(slot: number): boolean;
  /** What the building has to say about itself (a text key), or null: no road, no workers, idle, nowhere to deliver ... */
  report(slot: number): BuildingReport | null;
  /**
   * Why the goods the building in a slot holds are not carted to a store, and which store is
   * at fault; null when they can be carted now (or it holds none). It is the answer behind
   * "report.cart.nowhere", so the inspector and the Herald name one and the same cause.
   */
  cartBlock(slot: number): CartBlockAnswer | null;
  /**
   * Why the buyer of the stall in a slot has no store to go to, and which store is at fault;
   * null when a store would serve it now, and for any other kind. It is the answer behind
   * "report.store.nothing": grain in a store that no road joins is not an empty store.
   */
  supplyBlock(slot: number): SupplyBlockAnswer | null;
  /** Why the goods yard in a slot cannot send away what it is told to, behind "report.yard.nowhere"; else null. */
  sendBlock(slot: number): OutputBlockAnswer | null;
  /** What a store or a trading court does with a good (index into ContentDb.goods); null when it does not keep that good. */
  goodPolicy(slot: number, good: number): GoodPolicyAnswer | null;
  /** Units of a good that carters are bringing to the building in a slot now (FR-STOR-03). */
  incoming(slot: number, good: number): number;
  /**
   * The cheapest way between the roads of two buildings that no road joins: the first tile
   * without a road, how many are missing, and the building that stands in the street when
   * moving it costs less than going round it (-1: open ground). Null when they are joined,
   * when one has no road, or when nothing would join them.
   */
  roadGap(slot: number, other: number): RoadGapAnswer | null;
  /** Houses the water source in a slot reaches now; 0 for any other building. */
  housesServed(slot: number): number;
  /** The ground the building in a slot serves by its reach (a well: where houses get its water), or null. */
  reach(slot: number): ReachRect | null;
  /** Units of a good (index into ContentDb.goods) a storage, stall or plot holds. For a house use `house()`. */
  stock(slot: number, good: number): number;
  /** All units a storage, stall or plot holds. */
  stockTotal(slot: number): number;
  /** Ticks a house's timer for a service (index into ContentDb.services) still runs; 0 = not served. */
  serviceTicksLeft(slot: number, service: number): number;
  /** The last patrols of a building, oldest first, each as the tile indices its walker stood on, out and home (FR-WALK-04). */
  traces(slot: number): number[][];
  /**
   * The lived-in houses of the town as the rounds of the building in a slot meet them: which of
   * the last patrols (`traces`) came by, and whether its walker can come by at all. Empty for a
   * kind that sends no patrol walker. One pass over houses and traces per call. Read-only, no rule.
   */
  roundHouses(slot: number): RoundHouse[];
  /** How wanted the ground of the building in a slot is, as a house counts it: its best tile. 0 for an empty slot. */
  desirability(slot: number): number;
  /**
   * The round of a building that sends a patrol walker (a watchman, a vendor): how far and how
   * often it goes and what holds it at home; null for any other kind. Read-only, no rule.
   */
  patrol(slot: number): PatrolAnswer | null;
  /**
   * Road steps from the building's road tile to every tile, along roads that are not under
   * water: -1 where none leads, and all -1 for a building without a road tile. One array per
   * view, filled anew by each call: copy what is kept.
   */
  roundSteps(slot: number): ReadonlyIntArray;
  /**
   * The fewest road steps from the road tile of `slot` at which its walker stands within the
   * service radius of the building in `target`; -1 when no road leads that near.
   */
  roundStepsTo(slot: number, target: number): number;
  /** Rings that clearing the building would pay back now. */
  refund(slot: number): number;
  /** The id of the building in a slot. */
  idAt(slot: number): number;
  /** The slot of a building id, or -1 if that building no longer exists. */
  slotOf(id: number): number;
  /** Id of the walker the building in a slot has out, or -1. */
  walkerOf(slot: number): number;
}

/** Walker columns by slot index. A walker is `progress / ticksPerTile` of the way from one tile to the next. */
export interface WalkersView {
  readonly slots: number;
  readonly count: number;
  readonly alive: ReadonlyIntArray;
  /** Index into ContentDb.walkers.kinds. */
  readonly kind: ReadonlyIntArray;
  readonly state: ReadonlyIntArray;
  /** Tile indices. Equal while the walker stands. */
  readonly fromTile: ReadonlyIntArray;
  readonly toTile: ReadonlyIntArray;
  /** Ticks into the current move, 0 .. ContentDb.walkers.ticksPerTile - 1. */
  readonly progress: ReadonlyIntArray;
  readonly stepsLeft: ReadonlyIntArray;
  /** Units carried (a vendor: units it may still hand out; a family: its people). */
  readonly amount: ReadonlyIntArray;
  /** 1 while the walker stands and waits for a route. */
  readonly waiting: ReadonlyIntArray;
  /** The good a walker carries as an index into ContentDb.goods, or -1. */
  goodOf(slot: number): number;
  /** Id of the building a walker is going to, or -1. */
  targetOf(slot: number): number;
  /** The tiles of the route a destination walker follows, start to goal; empty for a wandering patrol walker. */
  routeOf(slot: number): number[];
  idAt(slot: number): number;
  slotOf(id: number): number;
  /** Id of the home building of the walker in a slot, or -1. */
  ownerOf(slot: number): number;
}

export interface SimView {
  /** Number of completed ticks. */
  readonly tick: number;
  readonly seed: number;
  readonly mapId: string;
  readonly missionId: string;
  /**
   * `ContentDb.dataVersion`: the hash of every data document. The rule data (the flood
   * table, placement lists) decides what a tick does, so this is the version that saves and
   * replays record.
   */
  readonly contentVersion: string;
  readonly grid: GridView;
  readonly buildings: BuildingsView;
  readonly walkers: WalkersView;
  readonly flood: FloodView;
  /** The current date as zero-based indices; names come from ContentDb.calendar text keys. */
  date(): CalendarDate;
  /**
   * Null when the building could be placed there now, else the reason code (SIM-M15). `turn` here and in
   * the questions below: the heading it would be placed with, 0 to 3 quarter turns clockwise from
   * the south; an odd one lays the footprint's width along the other side. Left out: none chosen.
   */
  canPlaceBuilding(building: string, x: number, y: number, turn?: number): RejectReason | null;
  /**
   * What a building of a kind would lack to WORK with its north-west corner on a tile,
   * although it may be built there (a kind that needs a road beside it, placed away from
   * every road), or null. The same rule as `buildings.hasRoadAccess` (FR-ROAD-03).
   */
  placementWarning(building: string, x: number, y: number, turn?: number): PlacementWarning | null;
  /** The ground a building of a kind would serve by its reach from a tile (see `buildings.reach`), or null. */
  reachAt(building: string, x: number, y: number, turn?: number): ReachRect | null;
  /**
   * The shortest way between two tiles as walkers find it now: along usable roads, or with
   * `onLand` on foot across open ground around buildings. Answers the "why is there no
   * route" question for the interface (FR-ROAD-04, FR-WALK-07).
   */
  route(fromX: number, fromY: number, toX: number, toY: number, onLand?: boolean): RouteAnswer;
  /** Rings in the purse. */
  readonly funds: number;
  /** People, work and mood, counted now (one pass over the buildings per call). */
  city(): CitySummary;
  /** Families on their way and expected, and the one thing that keeps more from coming, counted now. */
  arrivals(): ArrivalsAnswer;
  /** Families and ages (D_families_and_ages): children, grown and old, the hands of this year and the next two, who seeks a home; or that it is offered. Null where it never is. */
  families(): FamiliesAnswer | null;
  /** The people of one house by age; null for anything else, and in a town that does not raise its own. */
  houseFamily(slot: number): HouseFamilyAnswer | null;
  /** The inspector's answer for the house in a slot, or null when the slot holds no house. */
  house(slot: number): HouseAnswer | null;
  /** The inspector's answer for the plot in a slot (expected yield and its three factors), or null. */
  plot(slot: number): PlotForecast | null;
  /**
   * What a plot of a kind marked out on a rectangle today would give with a full crew, from
   * the fertility the ground has now: the plot tool asks before the player pays. Null for a
   * kind that is no plot or a rectangle off the map. It does not ask whether the plot may
   * be placed (`canPlacePlot` does).
   */
  plotGround(building: string, x0: number, y0: number, x1: number, y1: number): PlotGroundAnswer | null;
  /**
   * Where a building kind may stand now, one entry per tile, by the placement check itself
   * (a new array per call; one pass over the map, so ask when the tool is taken or the town
   * changed, not per frame): 1 on every tile that a footprint which would be accepted now
   * covers, 2 on a tile that only footprints too far from a road cover (the ground takes
   * the kind; a road must come first), else 0. A plot kind is asked at its smallest size.
   * The purse is not asked.
   */
  placeable(building: string, turn?: number): Uint8Array;
  /**
   * What a building kind or a road kind (by id) does to how wanted the ground around it is: the
   * preview while it is in hand. Null when it changes nothing. The value of the ground now is
   * the layer `grid.layers.desirability`; a house counts its best tile.
   */
  stamp(kind: string): StampAnswer | null;
  /** Whether a road could be laid along a path now, the first blocked tile and why, and the cost (FR-ROAD-01). */
  canPlaceRoad(road: string, path: readonly number[]): PlacementAnswer;
  /** The same for a drawn plot and for a rectangle of house lots (the commands "placePlot" and "placeLots"). */
  canPlacePlot(building: string, x0: number, y0: number, x1: number, y1: number): PlacementAnswer;
  canPlaceLots(building: string, x0: number, y0: number, x1: number, y1: number): PlacementAnswer;
  /** What clearing an area would remove and pay back. */
  canDemolish(x0: number, y0: number, x1: number, y1: number): DemolishAnswer;
  /** Null while "undoLastPlacement" would be accepted, else the reason code (FR-ROAD-08). */
  canUndo(): RejectReason | null;
  /** The level changes of the road on a tile toward its four neighbours. A new object per call; all 0 outside the valley. */
  roadStep(x: number, y: number): RoadStepAnswer;
  /** Whether a building kind (by id) has a front, so that it can be placed with a heading and be turned. */
  hasFront(building: string): boolean;
  /** Null when the building covering a tile could be turned to a heading now ("turnBuilding"), else the reason code. */
  canTurn(x: number, y: number, turn: number): RejectReason | null;
  /** Whether the rubble covering a tile could be rebuilt now, and for how much. */
  canRebuild(x: number, y: number): RebuildAnswer;
  /** The yearly ledger: one sum per named line for this calendar year and the last. A new object per call. */
  ledger(): LedgerAnswer;
  /** The mission's goals with live progress, in the mission's order. Empty for a city without goals. A new array per call. */
  goals(): GoalAnswer[];
  /** Crops, silt yards, works lodges and the sites of monuments. */
  readonly works: WorksView;
  readonly mission: MissionView;
  readonly trouble: TroubleView;
  /** Tax, wages and what they do; null in a town without town rules. A new object per call. */
  treasury(): TreasuryAnswer | null;
  /** The sectors in the order in which they are given hands, and the hands of the town. A new object per call. */
  labour(): LabourAnswer;
  /** What the town makes, uses and stores, good by good; empty in a town without town rules. */
  goodsBook(): GoodFlowAnswer[];
  /** Fire, wear, health and discontent on one page; null in a town without these rules. A new object per call. */
  care(): CareAnswer | null;
  /** The annals: one entry per closed month, oldest first (systems/mission/annals.ts). A new list per call. */
  annals(): AnnalMonth[];
  readonly start: StartParameters;
  /** True once a developer command was accepted. It never turns false again; the save envelope carries it (FR-SAVE-16). */
  readonly devCommandsUsed: boolean;
  /**
   * Rings that may still be spent on a building kind, or on a road for null: the purse and as
   * much debt as the Council lends for it. Negative when nothing may be bought until rings come.
   */
  spendable(building: string | null): number;
  /** Rings a building kind costs; for a drawn plot give its size. -1 for an unknown kind. */
  placementCost(building: string, w?: number, h?: number): number;
  /** 1 for each tile where a well may be dug (within the groundwater distance of river, floodplain or marsh). A new array per call. */
  groundwater(): Uint8Array;
  /** The tiles where families walk in and out, or -1. */
  readonly entryTile: number;
  readonly exitTile: number;
  /** The map's ids for the `resource` layer (value = index + 1). */
  readonly resourceIds: readonly string[];
  /** Number of commands queued and not yet applied. */
  readonly pendingCommands: number;
  /** Accepted commands since this Sim was created or loaded, in (tick, seq) order. */
  readonly commandLog: readonly LoggedCommand[];
}

export function createView(ctx: SimContext): SimView {
  const state = ctx.state;
  const content: ContentDb = ctx.content;
  const derived = ctx.derived;
  const rules = derived.flood;
  const strengths = rules === null ? [] : rules.params.strengths.map((s: FloodStrengthDef) => ({ id: s.id, nameKey: s.nameKey }));
  const flood: FloodView = {
    active: rules !== null,
    strengths,
    get strength() { return state.floodStrength; },
    get forecast() { return state.floodForecastPlusOne - 1; },
    get forecastIsForNextYear() { return state.floodNextPlusOne > 0; },
    get accuracyPercent() { return rules === null ? 0 : readingAccuracy(ctx, rules.params.forecastAccuracyPercent); },
    lowWaterLevel: rules === null ? 0 : rules.lowWaterLevel,
    get levelFp() { return rules === null ? 0 : floodLevelFp(rules, content.calendar, state.tick, state.floodStrength); },
    levelFpAt: (tick, strength) => (rules === null ? 0 : floodLevelFp(rules, content.calendar, tick, strength ?? state.floodStrength)),
    reach: (strength) => {
      const out = new Uint8Array(state.grid.width * state.grid.height);
      if (rules !== null) buildFloodReach(state.grid, rules, strength, out);
      return out;
    },
    weights: () => (rules === null ? [] : Array.from(state.floodWeights)),
  };
  const grid: GridView = {
    width: state.grid.width,
    height: state.grid.height,
    layers: state.grid.layers,
  };
  const live = (slot: number): boolean => slot >= 0 && slot < state.buildings.highWater && state.buildings.alive[slot] === 1;
  const liveWalker = (slot: number): boolean => slot >= 0 && slot < state.walkers.highWater && state.walkers.alive[slot] === 1;
  const census = emptyCensus();
  const indexOf = (building: string): number => {
    for (let i = 0; i < content.buildings.length; i++) if (content.buildings[i]?.id === building) return i;
    return -1;
  };
  const supply = createSupply(ctx);
  const blockAnswer = <R extends string>(prefix: string, block: HaulBlock | null): HaulBlockAnswer<R> | null =>
    block === null ? null : {
      reason: `${prefix}${block.fault}` as R,
      store: block.store < 0 ? -1 : idOfSlot(state.buildings, block.store),
      ...(block.steps < 0 ? {} : { steps: block.steps, limit: content.walkers.cartSearchLimit }),
    };
  const cartBlock = (slot: number): CartBlockAnswer | null => blockAnswer("report.cart.", supply.cart(slot));
  const supplyBlock = (slot: number): SupplyBlockAnswer | null => blockAnswer("report.supply.", supply.buy(slot));
  const producerBlock = (slot: number, idle: ProducerIdle | null): InputBlockAnswer | OutputBlockAnswer | null =>
    idle === "noInput" ? blockAnswer("report.input.", supply.input(slot)) : blockAnswer("report.output.", supply.output(slot));
  // Scratch of the round answers: never part of state, never hashed.
  const stepField = new Int16Array(state.grid.width * state.grid.height);
  const stepQueue = new Int32Array(state.grid.width * state.grid.height);
  const roundSteps = (slot: number): Int16Array => {
    roadStepsFrom(ctx, live(slot) ? accessTileOf(ctx, slot) : -1, stepField, stepQueue);
    return stepField;
  };
  // Store columns are replaced when a store grows, so they are read through getters.
  const buildings: BuildingsView = {
    get slots() { return state.buildings.highWater; },
    get count() { return state.buildings.count; },
    get alive() { return state.buildings.alive; },
    get kind() { return state.buildings.kind; },
    get x() { return state.buildings.x; },
    get y() { return state.buildings.y; },
    get state() { return state.buildings.state; },
    get w() { return state.buildings.w; },
    get h() { return state.buildings.h; },
    get builtDay() { return state.buildings.builtDay; },
    get staff() { return state.buildings.staff; },
    get tier() { return state.buildings.tier; },
    get residents() { return state.buildings.residents; },
    get arriving() { return state.buildings.arriving; },
    get fallCount() { return state.buildings.fallCount; },
    get walkersOut() { return state.buildings.walkersOut; },
    get fireRisk() { return state.buildings.fireRisk; },
    get burnDays() { return state.buildings.burnDays; },
    get ruin() { return state.buildings.ruin; },
    get turnPlusOne() { return state.buildings.turnPlusOne; },
    get wear() { return state.buildings.wear; },
    get sickDays() { return state.buildings.sickDays; },
    canWear: (slot) => live(slot) && wearRise(ctx, slot) > 0,
    wearMarked: (slot) => live(slot) && state.buildings.ruin[slot] !== RUIN_RUBBLE && (state.buildings.wear[slot] as number) >= content.risk.markerAt,
    rubbleFrom: (slot) => (!live(slot) || state.buildings.ruin[slot] !== RUIN_RUBBLE ? null : state.buildings.wear[slot] === 0 ? "fire" : "wear"),
    get packAnimal() { return state.buildings.packAnimal; },
    canCatchFire: (slot) => live(slot) && canCatchFire(content, state.buildings, slot),
    fireMarked: (slot) => live(slot) && (state.buildings.fireRisk[slot] as number) >= content.risk.markerAt,
    switchedOff: (slot) => (!live(slot) || !isSwitchedOff(ctx, slot) ? null : state.buildings.off[slot] === 1 ? "building" : "sector"),
    producer: (slot) => (live(slot) ? producerAnswer(ctx, slot, producerBlock) : null),
    workersNeeded: (slot) => (live(slot) ? workersNeededBy(ctx, slot) : 0),
    workers: (slot) => (live(slot) ? staffOf(ctx, slot) : 0),
    efficiency: (slot) => (live(slot) ? efficiencyPercent(ctx, slot) : 0),
    hasRoadAccess: (slot) => live(slot) && hasRoadAccess(ctx, slot),
    report: (slot) => {
      if (!live(slot)) return null;
      let code = state.buildings.report[slot] as number;
      // The plot's word is a day old at most: a store that was joined to the road since takes it back.
      if (code === REPORT_CART_NOWHERE && supply.cart(slot) === null) code = 0;
      // So does a stall's: a road was joined, or grain came in, since its buyer last looked.
      if ((code === REPORT_STORE_NOTHING || code === REPORT_STORE_HELD) && supply.buy(slot) === null) code = 0;
      if (state.buildings.ruin[slot] === RUIN_RUBBLE) code = state.buildings.wear[slot] === 0 ? REPORT_RUBBLE : REPORT_RUBBLE_WORN;
      else if (state.buildings.burnDays[slot] !== 0) code = REPORT_BURNING;
      else if (isSwitchedOff(ctx, slot)) code = REPORT_SWITCHED_OFF;
      else if (!hasRoadAccess(ctx, slot)) code = REPORT_NO_ROAD;
      else {
        const needed = workersNeededBy(ctx, slot);
        if (needed > 0) {
          const staff = staffOf(ctx, slot);
          if (staff === 0) code = REPORT_NO_WORKERS;
          else if (((staff * 100) / needed | 0) < content.labour.minEfficiencyPercent) code = REPORT_IDLE;
          // The hands are there, and stay at the site because the steward said so.
          if ((code === REPORT_NO_WORKERS || code === REPORT_IDLE) && kindOf(content, state.buildings, slot).plot !== null && handsKeptFromFields(ctx)) code = REPORT_HANDS_AT_SITE;
        }
      }
      if (code === 0 && content.town !== null) {
        const kind = kindOf(content, state.buildings, slot);
        const idle = kind.producer === null ? null : producerIdle(ctx, slot, kind.producer);
        if (idle === "noInput") code = REPORT_NO_INPUT;
        else if (idle === "outOfSeason") code = REPORT_OUT_OF_SEASON;
        else if (idle === "nothingLeft") code = REPORT_SEASON_DONE;
        else if (idle === "outputFull") code = REPORT_OUTPUT_FULL;
        else if (kind.storage !== null && supply.send(slot) !== null) code = REPORT_YARD_NOWHERE;
      }
      return code === 0 ? null : (BUILDING_REPORTS[code - 1] ?? null);
    },
    cartBlock: (slot) => (live(slot) ? cartBlock(slot) : null),
    supplyBlock: (slot) => (live(slot) ? supplyBlock(slot) : null),
    sendBlock: (slot) => (live(slot) ? blockAnswer("report.output.", supply.send(slot)) : null),
    goodPolicy: (slot, good) => (live(slot) ? goodPolicyAnswer(ctx, slot, good) : null),
    incoming: (slot, good) => (live(slot) ? underWayTo(ctx, slot, good) : 0),
    roadGap: (slot, other) => (live(slot) && live(other) ? supply.gap(slot, other) : null),
    housesServed: (slot) => (live(slot) ? housesServedBy(ctx, slot) : 0),
    reach: (slot) => {
      if (!live(slot) || state.buildings.ruin[slot] === RUIN_RUBBLE) return null;
      const b = state.buildings;
      return waterReachRect(state.grid, kindOf(content, b, slot), b.x[slot] as number, b.y[slot] as number, b.w[slot] as number, b.h[slot] as number);
    },
    stock: (slot, good) => (live(slot) && good >= 0 && good < state.stock.width ? (state.stock.data[slot * state.stock.width + good] as number) : 0),
    stockTotal: (slot) => (live(slot) ? wideRowSum(state.stock, slot) : 0),
    serviceTicksLeft: (slot, service) => {
      if (!live(slot) || service < 0 || service >= state.serviceUntil.width) return 0;
      const left = (state.serviceUntil.data[slot * state.serviceUntil.width + service] as number) - state.tick;
      return left > 0 ? left : 0;
    },
    traces: (slot) => {
      const out: number[][] = [];
      if (!live(slot)) return out;
      const length = listLength(state.traces, slot);
      for (let k = 0; k < length; k++) {
        const tile = listAt(state.traces, slot, k);
        if (tile === -1) out.push([]);
        else out[out.length - 1]?.push(tile);
      }
      return out;
    },
    roundHouses: (slot) => (live(slot) ? housesOnRounds(ctx, slot, roundSteps(slot)) : []),
    desirability: (slot) => (live(slot) ? desirabilityOf(ctx, slot) : 0),
    patrol: (slot) => (live(slot) ? patrolOf(ctx, slot) : null),
    roundSteps,
    roundStepsTo: (slot, target) => {
      if (!live(target)) return -1;
      const b = state.buildings;
      const grid = state.grid;
      return stepsToFootprint(
        roundSteps(slot) as Int16Array, grid.width, grid.height,
        b.x[target] as number, b.y[target] as number, b.w[target] as number, b.h[target] as number, content.walkers.serviceRadius,
      );
    },
    refund: (slot) => (live(slot) ? refundOf(state, content, slot) : 0),
    idAt: (slot) => idOfSlot(state.buildings, slot),
    slotOf: (id) => resolveId(state.buildings, id),
    walkerOf: (slot) => buildingWalker(state.buildings, slot),
  };
  const walkers: WalkersView = {
    get slots() { return state.walkers.highWater; },
    get count() { return state.walkers.count; },
    get alive() { return state.walkers.alive; },
    get kind() { return state.walkers.kind; },
    get state() { return state.walkers.state; },
    get fromTile() { return state.walkers.fromTile; },
    get toTile() { return state.walkers.toTile; },
    get progress() { return state.walkers.progress; },
    get stepsLeft() { return state.walkers.stepsLeft; },
    get amount() { return state.walkers.amount; },
    get waiting() { return state.walkers.waiting; },
    goodOf: (slot) => (liveWalker(slot) ? (state.walkers.goodPlusOne[slot] as number) - 1 : -1),
    targetOf: (slot) => (liveWalker(slot) ? (state.walkers.targetPlusOne[slot] as number) - 1 : -1),
    routeOf: (slot) => {
      const out: number[] = [];
      if (!liveWalker(slot)) return out;
      for (let k = 0; k < listLength(state.routes, slot); k++) out.push(listAt(state.routes, slot, k));
      return out;
    },
    idAt: (slot) => idOfSlot(state.walkers, slot),
    slotOf: (id) => resolveId(state.walkers, id),
    ownerOf: (slot) => walkerOwner(state.walkers, slot),
  };
  const counted = emptyCensus();
  const trouble: TroubleView = {
    get stage() { return townStage(ctx); },
    get stood() { return state.townStood === 1; },
    get famineMonths() { return state.famineMonths; },
    get famineUntilLeaving() { return untilLeaving(state.famineMonths, content.trouble.famine.months); },
    get thirstMonths() { return state.thirstMonths; },
    get thirstUntilLeaving() { return untilLeaving(state.thirstMonths, content.trouble.thirst.months); },
    get fewMonths() { return state.fewMonths; },
    get fewMonthsLeft() { return Math.max(0, content.trouble.fewMonths - state.fewMonths); },
    hasFood: () => townHasFood(ctx, takeCensus(ctx, counted)),
    hasWater: () => townHasWater(ctx, takeCensus(ctx, counted)),
  };
  const mission: MissionView = {
    get status() { return MISSION_STATUSES[state.missionStatus] as MissionStatus; },
    get wonTick() { return state.wonTickPlusOne - 1; },
    get councilPaysWages() { return state.councilPaysWages === 1; },
    get yearlyAllowance() { return state.sandbox === 0 && state.missionStatus === MISSION_PLAYING ? state.yearlyAllowance : 0; },
    get rescueGiftWaiting() { return state.sandbox === 0 && state.rescueGiftSent === 0 && !rescueWithheld(state) ? state.rescueGift : 0; },
    councilSteps: () => {
      const out: CouncilStepAnswer[] = [];
      const steps = state.councilSteps;
      for (let i = 0; i < stepCount(state); i++) {
        const condition = STEP_KINDS[steps[i * STEP_FIELDS] as number] as StepKind;
        const subject = steps[i * STEP_FIELDS + 1] as number;
        const paid = stepPaid(state, i);
        out.push({
          condition, good: condition === "stock" ? subject - 1 : -1, residents: condition === "fire_free_days" ? subject : 0,
          tier: condition === "housing_tier" ? subject : -1,
          current: stepValue(ctx, i), target: steps[i * STEP_FIELDS + 2] as number, rings: steps[i * STEP_FIELDS + 3] as number,
          paid, open: !paid && state.missionStatus === MISSION_PLAYING,
        });
      }
      return out;
    },
    question: () => {
      if (state.questionStage === QUESTION_NONE || state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return null;
      const stand = questionStand(ctx);
      const today = dayOfTick(content, state.tick);
      const taken = state.questionStage === QUESTION_TAKEN;
      return {
        taken, kind: questionKind(state), good: questionGood(state), ...stand, holds: questionHolds(ctx, stand),
        judgedLast: questionJudgedLast(state), rings: questionRings(state),
        daysToAnswer: taken ? 0 : state.questionAnswerBy - today + 1, daysLeft: state.questionLastDay - today + 1,
        month: dateAtTick(content.calendar, state.questionLastDay * content.calendar.ticksPerDay).monthIndex,
      };
    },
    get questions() {
      return {
        any: questionCount(state) > 0, fromYear: state.questionFromYear,
        met: state.questionsMet, missed: state.questionsMissed, declined: state.questionsDeclined,
      };
    },
    get councilGrainWaiting() { return state.councilGrainDue; },
    get councilGrainGood() { return content.economy.councilGrainGood; },
    get debtSelective() { return state.debtSelective === 1; },
    get limited() { return state.missionLimits === 1; },
    allowsBuilding: (building) => {
      const index = indexOf(building);
      return index >= 0 && buildingAllowed(state, index);
    },
    allowsRoad: (road) => {
      for (let i = 0; i < content.roads.length; i++) if (content.roads[i]?.id === road) return roadAllowed(state, i);
      return false;
    },
    hallOpen: () => hallOpen(state, content),
    canContinue: (choice) => {
      const refused = checkContinue(state, choice);
      return refused === null ? null : refused.reason;
    },
    strands: () => strandAnswers(ctx),
    order: () => wareOrderAnswer(ctx),
    wave: () => familyWaveAnswer(ctx),
    visitors: () => visitorsAnswer(ctx),
    caller: () => callerKind(ctx),
    callers: () => callerAnswers(ctx),
    canAdmit: (from) => checkAdmit(ctx, from)?.reason ?? null,
    canLetBuy: () => checkLetBuy(ctx)?.reason ?? null,
    guests: () => guestsAnswer(ctx),
    peoples: () => peopleAnswers(ctx),
    guestGift: () => giftAnswer(ctx),
    saplings: () => saplingAnswers(ctx),
    keepers: () => keeperAnswers(ctx),
    canSetOffering: (keeper) => checkSetOffering(ctx, keeper)?.reason ?? null,
    keepersComing: () => state.keepersComing.map((row) => ({ ...row })),
    canHoldFeast: (keeper, great) => checkHoldFeast(ctx, keeper, great)?.reason ?? null,
    share: () => shareAnswer(ctx),
    request: () => requestAnswer(ctx),
    word: () => wordAnswer(ctx),
    canSendRequest: () => checkSendRequest(ctx)?.reason ?? null,
    trade: () => tradeAnswer(ctx),
    treat: () => treatAnswer(ctx),
    canSendOrder: (good) => checkSendOrder(ctx, good ?? "")?.reason ?? null,
  };
  return {
    get tick() { return state.tick; },
    get seed() { return state.seed; },
    get mapId() { return state.mapId; },
    get missionId() { return state.missionId; },
    contentVersion: content.dataVersion,
    grid,
    buildings,
    walkers,
    flood,
    date: () => dateAtTick(content.calendar, state.tick),
    canPlaceBuilding: (building, x, y, turn) => {
      const refused = checkPlaceBuilding(state, content, derived, building, x, y, turn);
      return refused === null ? null : refused.reason;
    },
    placementWarning: (building, x, y, turn) => {
      const kind = content.buildings[indexOf(building)];
      if (kind === undefined) return null;
      const w = placedW(kind, turn);
      const h = placedH(kind, turn);
      return x < 0 || y < 0 || x + w > state.grid.width || y + h > state.grid.height ? null : placementWarningAt(state.grid, kind, x, y, w, h);
    },
    reachAt: (building, x, y, turn) => {
      const kind = content.buildings[indexOf(building)];
      return kind === undefined ? null : waterReachRect(state.grid, kind, x, y, placedW(kind, turn), placedH(kind, turn));
    },
    route: (fromX, fromY, toX, toY, onLand) => {
      const { width, height } = state.grid;
      const from = fromX >= 0 && fromY >= 0 && fromX < width && fromY < height ? fromY * width + fromX : -1;
      const to = toX >= 0 && toY >= 0 && toX < width && toY < height ? toY * width + toX : -1;
      const out = derived.route;
      const status = onLand === true
        ? routeOnLand(derived.land, state.grid, from, to, true, out, false)
        : routeOnRoads(derived.roads, state.grid, from, to, out, false);
      return { reason: routeFailReason(status), steps: out.cost };
    },
    get funds() { return state.funds; },
    spendable: (building) => state.funds - purseFloor(state, content, building === null ? ROAD_PURCHASE : indexOf(building)),
    city: () => {
      takeCensus(ctx, census);
      const mood = moodOf(ctx, census);
      return {
        funds: state.funds, sandbox: state.sandbox === 1,
        fundsState: fundsStateOf(state), lowFundsBelow: state.lowFunds, debtLimit: state.debtLimit,
        population: census.residents, capacity: census.capacity, vacancy: census.vacancy,
        workforce: census.workforce, jobs: census.jobs, employed: census.employed,
        mood: mood.total, moodBase: mood.base, moodWork: mood.work, moodFood: mood.food, moodWater: mood.water,
        moodTax: mood.tax, moodWage: mood.wage, moodUnpaid: mood.unpaid, moodHealer: mood.healer, moodTreat: mood.treat, moodGuests: mood.guests, moodFeast: mood.feast, moodSilence: mood.silence, moodCut: mood.cut,
        fedResidents: census.fedResidents, dryResidents: census.dryResidents, healedResidents: census.healedResidents,
        seasonalHands: census.seasonal, ...handsOf(census),
        familiesDue: state.migrantsDue,
        familiesIfMonthBegan: familiesForMonth(ctx, census, mood.total),
      };
    },
    arrivals: () => arrivalsOf(ctx),
    families: () => familiesAnswer(ctx),
    houseFamily: (slot) => houseFamilyAnswer(ctx, slot),
    house: (slot) => {
      if (!live(slot) || kindOf(content, state.buildings, slot).role !== "house") return null;
      const b = state.buildings;
      const housing = content.housing;
      const tier = b.tier[slot] as number;
      const residents = b.residents[slot] as number;
      const failCode = b.failCode[slot] as number;
      const fallCount = b.fallCount[slot] as number;
      const larder: { good: number; monthsTenths: number }[] = [];
      for (let g = 0; g < state.stock.width; g++) {
        const held = state.stock.data[slot * state.stock.width + g] as number;
        if (held > 0) larder.push({ good: g, monthsTenths: residents === 0 ? 0 : ((held * 10) / residents) | 0 });
      }
      const delay = riseDelay(ctx);
      const nextNeeds = tier + 1 < housing.tiers.length ? houseNeeds(ctx, slot, tier + 1, true) : null;
      const needs = houseNeeds(ctx, slot, tier, false);
      const riseHold: RiseHold = residents === 0 ? "empty" : needs.some((line) => !line.met) ? "falling" : nextNeeds === null ? "highest"
        : nextNeeds.some((line) => !line.met) ? "needs" : delay < 0 ? "tax" : "months";
      return {
        tier, residents,
        capacity: housing.tiers[tier]?.capacity ?? 0,
        arriving: b.arriving[slot] as number,
        warning: fallCount > 0,
        failingNeed: failCode === 0 ? null : (HOUSE_NEEDS[failCode - 1] ?? null),
        checksUntilFall: fallCount === 0 ? 0 : fallGrace(ctx) - fallCount > 0 ? fallGrace(ctx) - fallCount : 0,
        fallGrace: fallGrace(ctx),
        riseChecks: b.riseCount[slot] as number,
        riseChecksNeeded: delay,
        riseHold,
        onCord: cordTicksLeft(ctx, slot) > 0, cordTicksLeft: cordTicksLeft(ctx, slot), taxThousandths: houseTaxParts(ctx, slot),
        waterLevel: houseWater(ctx, slot),
        larder,
        sickDays: b.sickDays[slot] as number,
        inCare: inCare(ctx, slot),
        needs,
        nextNeeds,
      };
    },
    plot: (slot) => plotForecast(ctx, slot),
    placeable: (building, turn) => {
      const out = new Uint8Array(state.grid.width * state.grid.height);
      placeableCells(state, content, derived, building, out, turn);
      return out;
    },
    plotGround: (building, x0, y0, x1, y1) => {
      const kind = content.buildings[indexOf(building)];
      if (kind === undefined) return null;
      return plotGround(ctx, kind, x0 < x1 ? x0 : x1, y0 < y1 ? y0 : y1, (x0 < x1 ? x1 - x0 : x0 - x1) + 1, (y0 < y1 ? y1 - y0 : y0 - y1) + 1);
    },
    stamp: (kind) => stampAnswer(ctx, kind),
    canPlaceRoad: (road, path) => {
      const check = checkPlaceRoad(state, content, derived, road, path);
      const refused = check.failure;
      return refused === null
        ? { reason: null, x: -1, y: -1, cost: check.cost, count: check.changes }
        : { reason: refused.reason, x: refused.x, y: refused.y, cost: 0, count: 0 };
    },
    canPlacePlot: (building, x0, y0, x1, y1) => {
      const refused = checkPlacePlot(state, content, derived, building, { x0, y0, x1, y1 });
      if (refused !== null) return { reason: refused.reason, x: refused.x, y: refused.y, cost: 0, count: 0 };
      const kind = content.buildings[indexOf(building)];
      const w = (x0 < x1 ? x1 - x0 : x0 - x1) + 1;
      const h = (y0 < y1 ? y1 - y0 : y0 - y1) + 1;
      return { reason: null, x: -1, y: -1, cost: kind === undefined ? 0 : placementCost(kind, w, h), count: 1 };
    },
    canPlaceLots: (building, x0, y0, x1, y1) => {
      const check = checkPlaceLots(state, content, derived, building, { x0, y0, x1, y1 });
      const refused = check.failure;
      return refused === null
        ? { reason: null, x: -1, y: -1, cost: check.cost, count: check.count }
        : { reason: refused.reason, x: refused.x, y: refused.y, cost: 0, count: 0 };
    },
    canDemolish: (x0, y0, x1, y1) => {
      const check = checkDemolish(state, content, { x0, y0, x1, y1 });
      return { reason: check.failure === null ? null : check.failure.reason, buildings: check.buildings, roadTiles: check.roadTiles, refund: check.refund, monument: check.monument };
    },
    canUndo: () => {
      const refused = checkUndo(state);
      return refused === null ? null : refused.reason;
    },
    roadStep: (x, y) => {
      const grid = state.grid;
      const { road, height } = grid.layers;
      const steps = [0, 0, 0, 0];
      // A bridge lies level with its banks: no ramp leads to it.
      const onGround = (tile: number): boolean => road[tile] !== 0 && !isBridge(content, road[tile] as number);
      if (x >= 0 && y >= 0 && x < grid.width && y < grid.height && onGround(y * grid.width + x)) {
        const here = height[y * grid.width + x] as number;
        for (let side = 0; side < 4; side++) {
          const n = neighbourTile(grid, x, y, side);
          if (n >= 0 && onGround(n)) steps[side] = (height[n] as number) - here;
        }
      }
      return { north: steps[0] as number, east: steps[1] as number, south: steps[2] as number, west: steps[3] as number };
    },
    hasFront: (building) => {
      const kind = content.buildings[indexOf(building)];
      return kind !== undefined && hasFront(kind);
    },
    canTurn: (x, y, turn) => {
      const refused = checkTurn(state, content, x, y, turn);
      return refused === null ? null : refused.reason;
    },
    canRebuild: (x, y) => {
      const check = checkRebuild(ctx, x, y);
      return check.failure === null ? { reason: null, cost: check.cost } : { reason: check.failure.reason, cost: 0 };
    },
    ledger: () => {
      const lines: LedgerLineAnswer[] = [];
      let thisYearTotal = 0;
      let lastYearTotal = 0;
      for (let i = 0; i < LEDGER_LINES.length; i++) {
        const thisYear = state.ledgerThisYear[i] as number;
        const lastYear = state.ledgerLastYear[i] as number;
        lines.push({ line: LEDGER_LINES[i] as LedgerLine, thisYear, lastYear });
        thisYearTotal += thisYear;
        lastYearTotal += lastYear;
      }
      if (state.keepers.length > 0) {
        // Kept beside the ledger, whose length is in the hash of every town (systems/keepers/feast.ts).
        const { thisYear, lastYear } = feastRings(state.keepers);
        lines.push({ line: "ledger.feasts", thisYear, lastYear });
        thisYearTotal += thisYear;
        lastYearTotal += lastYear;
      }
      return { lines, thisYearTotal, lastYearTotal };
    },
    goals: () => {
      const out: GoalAnswer[] = [];
      const count = goalCount(state);
      for (let i = 0; i < count; i++) {
        const kind = GOAL_KINDS[state.goals[i * GOAL_FIELDS] as number] as GoalKind;
        const subject = state.goals[i * GOAL_FIELDS + 1] as number;
        const current = goalValue(ctx, i);
        const target = goalTarget(state, i);
        out.push({
          kind, good: kind === "stock" ? subject - 1 : -1, tier: kind === "housing_tier" ? subject : -1, strand: kind === "strand" ? subject : -1, knot: kind === "knot" ? subject : -1, building: kind === "monument" ? subject : -1,
          current, target, met: current >= target,
        });
      }
      return out;
    },
    mission,
    works: worksView(ctx),
    trouble,
    treasury: () => treasuryAnswer(ctx),
    labour: () => labourAnswer(ctx),
    goodsBook: () => goodsBookAnswer(ctx),
    care: () => careAnswer(ctx),
    annals: () => annalMonths(state),
    start: {
      missionId: state.missionId, mapId: state.mapId, seed: state.seed, startTick: state.startTick,
      startFunds: state.startFunds, sandbox: state.sandbox === 1, councilPaysWages: state.councilPaysWages === 1,
    },
    get devCommandsUsed() { return state.devCommandsUsed === 1; },
    placementCost: (building, w, h) => {
      const kind = content.buildings[indexOf(building)];
      return kind === undefined ? -1 : placementCost(kind, w ?? kind.w, h ?? kind.h);
    },
    groundwater: () => {
      const { width, height } = state.grid;
      const out = new Uint8Array(width * height);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (hasGroundwater(state.grid, content, x, y)) out[y * width + x] = 1;
      return out;
    },
    get entryTile() { return state.entryPlusOne - 1; },
    get exitTile() { return state.exitPlusOne - 1; },
    get resourceIds() { return state.resourceIds; },
    get pendingCommands() { return state.queue.length; },
    get commandLog() { return state.log; },
  };
}
