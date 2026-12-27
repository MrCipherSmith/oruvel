// The whole simulation state. Everything that can influence a later tick is in this object
// and in nothing else; serialisation and the hash walk it in one canonical order
// (serialize/canonical.ts, docs/state-field-checklist.md).
import type { ContentDb } from "@rc/content";
import type { Command, LoggedCommand } from "../api/commands";
import type { SimEvent } from "../api/events";
import type { BuildingStore } from "../entities/buildings";
import type { SlotLists, WideTable } from "../entities/tables";
import type { WalkerStore } from "../entities/walkers";
import type { Grid } from "../grid/grid";
import type { PathQueue } from "../routing/queue";
import type { PathResult } from "../routing/serve";
import type { GuestState } from "../systems/mission/guest-state";
import type { FamilyState } from "../systems/families/family-state";
import type { WorksState } from "../systems/works/works-state";
import type { ComingKeeper, KeeperRow } from "../systems/keepers/keeper-state";
import type { TradeState } from "../systems/trade/trade-state";
import type { ValleyState } from "../systems/mission/valley-state";
import type { VisitorState } from "../systems/mission/visitor-state";
import type { Derived } from "./derived";
import type { RngState } from "./rng";

export interface QueuedCommand {
  /** Shell-side ticket (not state: tickets restart after a load). */
  ticket: number;
  command: Command;
}

export interface SimState {
  // --- city scalars (canonical list: CITY_SCALAR_NAMES) ---
  /** Master seed as a signed 32-bit integer. */
  seed: number;
  /** Number of completed ticks. */
  tick: number;
  /** Commands accepted so far during the current tick; the next log sequence number. */
  seqInTick: number;
  /** Index (into the flood strengths, weakest first) of this year's flood. */
  floodStrength: number;
  /** Next year's strength PLUS ONE once the Reading has drawn it; 0 before. */
  floodNextPlusOne: number;
  /** The strength the last Reading announced PLUS ONE; 0 when there was none yet. */
  floodForecastPlusOne: number;
  /** Height step of the water surface at low water: the map's own value, else the flood table's. */
  lowWaterLevel: number;
  /**
   * 1 for a city made from a bare mission (an id and nothing else: tests, the development
   * city): the purse never refuses, wells need no groundwater and every building with road
   * access counts as fully staffed. 0 for a city of a real mission: every rule holds.
   */
  sandbox: number;
  /** The purse, in rings. May go below zero down to the debt limit. */
  funds: number;
  /** The highest housing tier the mission allows PLUS ONE; 0 = no limit. */
  maxTierPlusOne: number;
  /** Tile where migrant families walk in PLUS ONE, and where leaving families walk out; 0 = the map has none. */
  entryPlusOne: number;
  exitPlusOne: number;
  /** Families still to be sent this month. */
  migrantsDue: number;
  /** The last placement, for "undo": UNDO_NONE, UNDO_ROAD or UNDO_BUILDINGS (systems/build/undo.ts). */
  undoKind: number;
  /** What that placement cost. */
  undoRefund: number;
  /** 1 once a walker stepped on, or a route crossed, a road tile of that placement. */
  undoUsed: number;
  /**
   * A strength PLUS ONE that the next flood to be drawn must take instead of a draw; 0 = none.
   * Set by a mission whose city is founded after the year's water has gone (its
   * `firstFloodStrength` is then the first flood the city meets) and by a developer command.
   */
  floodPresetPlusOne: number;
  /** The tick the city began at: the mission's start date. Never changes. */
  startTick: number;
  /** The purse the city began with. Never changes. */
  startFunds: number;
  /** 1 while the Council pays the workers' wages (mission 1, and every sandbox city). */
  councilPaysWages: number;
  /** 1 when the mission's lists of allowed roads and buildings hold (`allowedRoads`, `allowedBuildings`). */
  missionLimits: number;
  /** MISSION_PLAYING, MISSION_WON, MISSION_GOVERNING, MISSION_MOVED_ON or MISSION_LOST (systems/mission/mission.ts). */
  missionStatus: number;
  /** The tick in which all goals held PLUS ONE; 0 before the victory. */
  wonTickPlusOne: number;
  /** One bit per goal (bit i for goal i): 1 while the goal held at the last check. */
  goalsMet: number;
  /** 1 once a developer command was accepted. Nothing sets it back to 0 (FR-SAVE-16). */
  devCommandsUsed: number;
  /** Rings the Council sends at each turn of the year while the mission is being played; 0 = none. Never changes. */
  yearlyAllowance: number;
  /** Rings below which the purse is called low; 0 = never. Never changes. */
  lowFunds: number;
  /** 1 once the Council has sent its one rescue gift of the mission (PRD FR-ECON-06). */
  rescueGiftSent: number;
  /**
   * Units of grain the Council still owes the town's first granary (systems/mission/mission.ts);
   * 0 when the mission promises none and from the day it was delivered.
   */
  councilGrainDue: number;
  /** The lowest the purse may go: the mission's own limit, else the economy's. Zero or negative. Never changes. */
  debtLimit: number;
  /** 1 when only the kinds of `debtKinds` may take the purse below zero; 0 when everything may. Never changes. */
  debtSelective: number;
  /** Rings of the one rescue gift of this mission; 0 = none. Never changes; `rescueGiftSent` says whether it went out. */
  rescueGift: number;
  /** One bit per step of `councilSteps`: 1 once the Council has paid it. */
  councilStepsPaid: number;
  /** Days in a row, up to today, on which somebody lived in the town and no fire started (systems/mission/steps.ts). */
  fireFreeDays: number;
  /** 1 once a month ended with `trouble.stoodAt` residents: from then on the town can be lost (systems/mission/trouble.ts). */
  townStood: number;
  /** Months in a row in which too few had food, and water, for a town as a whole. */
  famineMonths: number;
  thirstMonths: number;
  /** Month ends in a row with too few residents; one in which the town grew, or for which families set out, is passed over. */
  fewMonths: number;
  /** Months in a row that ended with the town's health too low (systems/risk/health.ts), and that began with its mood too low (systems/risk/discontent.ts). */
  lowHealthMonths: number;
  discontentMonths: number;
  /** The Council's questions (systems/mission/question.ts): first year with one (from 1), days of a year in which it may be put, days to answer. Never change. */
  questionFromYear: number;
  questionAskDays: number;
  questionAnswerDays: number;
  /** The last year (from 1) in which a question was put; 0 before the first. */
  questionYear: number;
  /** QUESTION_NONE, QUESTION_ASKED or QUESTION_TAKEN. The next six are 0 while it is QUESTION_NONE. */
  questionStage: number;
  /** Row of `councilQuestions` that is open, PLUS ONE. */
  questionRowPlusOne: number;
  /** What it asks for, where that was fixed on the day of asking; else 0. */
  questionTarget: number;
  /** Days counted from tick 0: the day it was put or, once taken on, that day; the last day to answer; its own last day. */
  questionSinceDay: number;
  questionAnswerBy: number;
  questionLastDay: number;
  /** 1 once a fire started while a question about days without one was taken on. */
  questionBroken: number;
  /** How the questions so far ended. */
  questionsMet: number;
  questionsMissed: number;
  questionsDeclined: number;
  /** 1 for a town founded on content with town rules (`ContentDb.town`): it can be opened only with such content. Never changes. */
  townRules: number;
  /** The steward's choice of tax and wages: indices into `economy.taxStepsPercent` and `labour.wageSteps`. */
  taxStep: number;
  wageStep: number;
  /** Families a month at the most in this mission; 0 = the housing table's own number. Never changes. */
  maxFamilies: number;
  /** The year (from 1) in which a full store lets more families come (systems/housing/migration.ts); 0 = none so far. */
  fullStoreYear: number;
  /** Naveth's order (systems/mission/order.ts): what it asks for next in units, 0 in a mission without orders. */
  orderNext: number;
  /** ORDER_NONE, ORDER_ASKED or ORDER_TAKEN. The next five are 0 while it is ORDER_NONE. */
  orderStage: number;
  /** Units asked for, taken on (all or half of them) and sent so far; what was sent is worth, in hundredths of a ring; the last day it can be sent. */
  orderAsked: number;
  orderTaken: number;
  orderSent: number;
  orderValue: number;
  orderLastDay: number;
  /** Families who come together once (systems/mission/wave.ts): how many, from how many residents on, months of notice. Never change; 0 = none. */
  waveFamilies: number;
  waveAtResidents: number;
  waveLeadMonths: number;
  /** WAVE_WAITING, WAVE_ANNOUNCED or WAVE_OVER, and the day they come while it is announced, counted from tick 0. */
  waveStage: number;
  waveDay: number;

  /** Weights of the yearly strength draw, one per strength; empty when the content has no flood. */
  floodWeights: Int32Array;
  /** Rings booked this calendar year and in the one before, one sum per ledger line (LEDGER_LINES). Income is positive. */
  ledgerThisYear: Int32Array;
  ledgerLastYear: Int32Array;
  /** Per building kind and per road kind: 1 when the mission lets the player place it. Read only while `missionLimits` is 1. */
  allowedBuildings: Uint8Array;
  allowedRoads: Uint8Array;
  /** Per building kind: 1 when it may be bought on debt. Read only while `debtSelective` is 1; roads then never may. */
  debtKinds: Uint8Array;
  /** The nine sectors in the order in which they are given hands: position to index into `labour.sectors`. */
  sectorOrder: Uint8Array;
  /** Per sector: 1 while the steward keeps it switched off. A single building's switch is the column `off`. */
  sectorsOff: Uint8Array;
  /**
   * The mission's goals as triples (kind, subject, target): the kind is an index into
   * GOAL_KINDS; the subject is a good index plus one (0 = all food) for "stock", a tier index
   * for "housing_tier", else 0. Empty for a city without goals.
   */
  goals: Int32Array;
  /**
   * The steps the Council pays for, as fours (kind, subject, target, rings): the kind is an
   * index into STEP_KINDS; the subject is a good index plus one (0 = all food) for "stock",
   * the residents asked for beside the days for "fire_free_days", a tier index for
   * "housing_tier", else 0. Empty without steps.
   */
  councilSteps: Int32Array;
  /** The questions the Council may ask, QUESTION_FIELDS numbers each. Never changes. Empty without questions. */
  councilQuestions: Int32Array;
  /** How often each of them was asked. */
  questionsAsked: Int32Array;
  /** The annals: one row of ANNAL_FIELDS per closed month, oldest first (systems/mission/annals.ts). */
  annals: Int32Array;
  /** The counters of the running month, in the order of ANNAL_FIELDS. */
  annalNow: Int32Array;
  /**
   * The town's book of goods (systems/goods/book.ts): for every one of BOOK_FIELDS one number per
   * good, field after field; of the running month and of the month closed last. All 0 in a town without town rules.
   */
  bookNow: Int32Array;
  bookLast: Int32Array;
  /**
   * The reed crown (systems/mission/knots.ts), one entry per knot of the content: 1 when this
   * mission has the knot (never changes), 1 while it is tied, and the monthly checks in a row
   * towards being tied (while loose) or towards coming loose (while tied).
   */
  knotsOn: Uint8Array;
  knotsTied: Uint8Array;
  knotMonths: Int32Array;
  /** The terms of Naveth's order, ORDER_TERMS numbers; empty in a mission without orders. Never changes. */
  orderTerms: Int32Array;
  /** Per good: 1 when it can fill an order. Never changes. */
  orderGoods: Uint8Array;
  /** The caravans that visit the town: a section of its own (systems/mission/visitor-state.ts). */
  visitors: VisitorState;
  /** The guests from far lands and what they left (systems/mission/guest-state.ts). */
  guests: GuestState;
  /** The Keepers who have arrived (systems/keepers/keeper-state.ts); empty in a town without them. */
  keepers: KeeperRow[];
  /** Those who come on a later day. */
  keepersComing: ComingKeeper[];
  /** Who of a house is a child, grown or old, and what the year counts (systems/families/family-state.ts); off in a town without the rule. */
  families: FamilyState;
  /** Crops to come, hands the fields can spare, silt yards, crews, monuments and the scripted flood (systems/works/works-state.ts); off in a town without the rules. */
  works: WorksState;
  /** The valley's share, the requests and the Kept Word (systems/mission/valley-state.ts); empty in a town that owes nothing. */
  valley: ValleyState;
  /** The routes to partner towns and the rules of the goods (systems/trade/trade-state.ts); empty in a town without routes. */
  trade: TradeState;
  rng: RngState;
  grid: Grid;
  buildings: BuildingStore;
  walkers: WalkerStore;
  /** Commands waiting for the next apply, in arrival order. */
  queue: QueuedCommand[];
  /** Path requests waiting to be served (routing/queue.ts). */
  pathQueue: PathQueue;
  /**
   * The pieces of the last placement. For a road: pairs (tile, the road value the tile held
   * before). For buildings: their ids. Exactly as long as its content.
   */
  undoPieces: Int32Array;
  /**
   * Road tiles laid within the refund window, oldest first, as pairs (tile, the day it was
   * laid). Pruned once a day. Exactly as long as its content.
   */
  freshRoads: Int32Array;
  /**
   * Goods held, per building slot and good. Storage, stalls and plots count whole units. A
   * house's larder counts resident-months: one unit of a good feeds
   * `housing.foodResidentsPerUnitMonth` (food) or `goodResidentsPerUnitMonth` residents for a month.
   */
  stock: WideTable<Uint16Array>;
  /**
   * What the steward lets a store do with each good, per building slot and good
   * (systems/goods/policy.ts): 0 takes it, POLICY_REFUSE, POLICY_EMPTY, or POLICY_LIMIT plus the
   * most units it keeps. A trading court knows the first two. Only a town with town rules sets it.
   */
  policy: WideTable<Uint16Array>;
  /**
   * Per house slot and service: the tick at which the service runs out (0 = not given). A
   * house's monthly check clears the timers that ran out, so a stale value is never older
   * than a month.
   */
  serviceUntil: WideTable<Int32Array>;
  /** Per walker slot: the tiles of the route it follows, start to goal. */
  routes: SlotLists;
  /**
   * Per building slot: the last patrols' tiles in walking order; each patrol starts with -1.
   * The tail of the list is also the memory of the walker that is out: the tiles it walked lately.
   */
  traces: SlotLists;

  // --- carried along, not hashed ---
  mapId: string;
  missionId: string;
  /** The map's id table for the `resource` layer (value = index + 1). */
  resourceIds: string[];
  /** Accepted commands since this Sim object was created or loaded. */
  log: LoggedCommand[];
}

export const CITY_SCALAR_NAMES = [
  "seed", "tick", "seqInTick", "floodStrength", "floodNextPlusOne", "floodForecastPlusOne",
  "lowWaterLevel", "sandbox", "funds", "maxTierPlusOne", "entryPlusOne", "exitPlusOne", "migrantsDue",
  "undoKind", "undoRefund", "undoUsed",
  "floodPresetPlusOne", "startTick", "startFunds", "councilPaysWages", "missionLimits", "missionStatus", "wonTickPlusOne",
  "goalsMet", "devCommandsUsed", "yearlyAllowance", "lowFunds", "rescueGiftSent",
  "councilGrainDue", "debtLimit", "debtSelective", "rescueGift", "councilStepsPaid", "fireFreeDays",
  "townStood", "famineMonths", "thirstMonths", "fewMonths", "lowHealthMonths", "discontentMonths",
  "questionFromYear", "questionAskDays", "questionAnswerDays", "questionYear", "questionStage", "questionRowPlusOne", "questionTarget",
  "questionSinceDay", "questionAnswerBy", "questionLastDay", "questionBroken", "questionsMet", "questionsMissed", "questionsDeclined",
  "townRules", "taxStep", "wageStep", "maxFamilies", "fullStoreYear",
  "orderNext", "orderStage", "orderAsked", "orderTaken", "orderSent", "orderValue", "orderLastDay",
  "waveFamilies", "waveAtResidents", "waveLeadMonths", "waveStage", "waveDay",
] as const;
export type CityScalarName = (typeof CITY_SCALAR_NAMES)[number];

/** What systems and command handlers receive. One object per Sim, reused every tick. */
export interface SimContext {
  readonly state: SimState;
  readonly content: ContentDb;
  /** Output list of the current step or apply. */
  events: SimEvent[];
  /** Everything rebuilt from the state: caches, graphs, rules resolved from content. Not state. */
  readonly derived: Derived;
  /** Answers of "paths.serve" for the systems that follow it in the same tick. Not state. */
  readonly pathResults: PathResult[];
}
