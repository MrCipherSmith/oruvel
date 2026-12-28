// Events: what a step or an apply reports back to the shell (API-X2: returned, never
// called back). Plain data; content is named by table index, entities by id.
import type { RouteKind } from "@rc/content";
import type { TradePolicy } from "../systems/trade/trade-state";
import type { CouncilGiftReason } from "../systems/mission/mission";
import type { QuestionKind } from "../systems/mission/question";
import type { StepKind } from "../systems/mission/steps";
import type { LeaveCause } from "../systems/mission/annals";
import type { TownWant } from "../systems/mission/trouble";
import type { RubbleCause } from "../systems/risk/rubble";

/** A rectangle of tiles (corners inclusive) whose `road` layer changed. */
export interface RoadsChangedEvent {
  readonly kind: "roadsChanged";
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface BuildingAddedEvent {
  readonly kind: "buildingAdded";
  readonly id: number;
  /** Index into ContentDb.buildings. */
  readonly building: number;
  readonly x: number;
  readonly y: number;
}

export interface BuildingRemovedEvent {
  readonly kind: "buildingRemoved";
  readonly id: number;
  /** Index into ContentDb.buildings. */
  readonly building: number;
  readonly x: number;
  readonly y: number;
}

export interface WalkerSpawnedEvent {
  readonly kind: "walkerSpawned";
  readonly id: number;
  /** Index into ContentDb.walkers.kinds. */
  readonly walker: number;
  /** Id of the building that sent the walker. */
  readonly owner: number;
  readonly x: number;
  readonly y: number;
}

export interface WalkerDespawnedEvent {
  readonly kind: "walkerDespawned";
  readonly id: number;
}

/** The Reading of the Marker: a forecast for the coming year's flood was announced (FR-FLOD-03). */
export interface FloodForecastEvent {
  readonly kind: "floodForecast";
  /** Index into the flood strengths, weakest first: what the forecast says, not the truth. */
  readonly strength: number;
  /** Year index (zero-based) of the flood the forecast is about. */
  readonly year: number;
}

/** The `flood` layer changed: tiles went under water, fell dry or changed depth. */
export interface FloodChangedEvent {
  readonly kind: "floodChanged";
  /** The water level in whole height steps that the layer now shows. */
  readonly level: number;
}

/** The residents of a house changed: a family settled, or people left. */
export interface ResidentsChangedEvent {
  readonly kind: "residentsChanged";
  readonly id: number;
  /** Residents after the change. */
  readonly residents: number;
  /** How many came (positive) or left (negative). */
  readonly change: number;
  /** Why they left: the annals' name of the cause. Absent when they came. */
  readonly cause?: LeaveCause;
}

/** A house rose or fell one tier (indices into ContentDb.housing.tiers). */
export interface HouseTierChangedEvent {
  readonly kind: "houseTierChanged";
  readonly id: number;
  readonly tier: number;
  readonly previous: number;
}

/** A house had neither water nor food for too long: its residents left and the lot stands vacant. */
export interface HouseAbandonedEvent {
  readonly kind: "houseAbandoned";
  readonly id: number;
}

/** A plot went idle (0), was sown (1) or was cut (2). */
export interface PlotChangedEvent {
  readonly kind: "plotChanged";
  readonly id: number;
  readonly state: number;
}

/** A plot's crop was cut. `amount` units of `good` (an index into ContentDb.goods) lie on the plot. */
export interface PlotHarvestedEvent {
  readonly kind: "plotHarvested";
  readonly id: number;
  readonly good: number;
  readonly amount: number;
}

/** Goods entered a storage building: a carter's load, or the Council's grain (then a "councilGrain" event stands just before it). */
export interface GoodsStoredEvent {
  readonly kind: "goodsStored";
  /** Id of the storage building. */
  readonly id: number;
  readonly good: number;
  readonly amount: number;
}

/** A building's fire risk reached the warning value (`risk.markerAt`): it shows a mark until a warden passes. */
export interface FireRiskMarkedEvent {
  readonly kind: "fireRiskMarked";
  readonly id: number;
  readonly building: number;
  readonly x: number;
  readonly y: number;
}

/** A building's wear reached the warning value (`risk.markerAt`): it shows a mark until a mender passes. */
export interface WearMarkedEvent {
  readonly kind: "wearMarked";
  readonly id: number;
  readonly building: number;
  readonly x: number;
  readonly y: number;
}

/**
 * A building came down from wear (systems/risk/wear.ts). As for "buildingBurnt", rubble of the same
 * kind covers its footprint under the new id `id`, and the two events of that change stand just before.
 */
export interface BuildingCollapsedEvent {
  readonly kind: "buildingCollapsed";
  readonly id: number;
  readonly previous: number;
  readonly building: number;
  readonly x: number;
  readonly y: number;
}

/** A house fell sick (systems/risk/health.ts). `spreadFrom` is the id of the neighbour it caught it from, or -1. */
export interface HouseSickEvent {
  readonly kind: "houseSick";
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly residents: number;
  /** Days it lasts when no healer comes. */
  readonly days: number;
  readonly spreadFrom: number;
}

/** The sickness of a house is over. `healed`: a healer came in its time; else `left` people leave. */
export interface HouseWellEvent {
  readonly kind: "houseWell";
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly healed: boolean;
  readonly left: number;
}

/**
 * The health of the town was too low at a month's end: told each month until houses may fall
 * sick, and once more, with `months` 0, when it is good enough again.
 */
export interface TownHealthEvent {
  readonly kind: "townHealth";
  readonly score: number;
  /** Month ends in a row counted so far; 0 when it is over. */
  readonly months: number;
  /** Month ends until houses may fall sick; 0 when they may already, and when it is over. */
  readonly monthsUntilSick: number;
}

/** The mood of the town was too low as a month began: told every month it counts, and once more, with `months` 0, when it is over. */
export interface TownDiscontentEvent {
  readonly kind: "townDiscontent";
  readonly mood: number;
  readonly months: number;
  /** Months until families begin to leave; 0 when they do already, and when it is over. */
  readonly monthsUntilLeaving: number;
  /** People who leave on this day. */
  readonly left: number;
}

/** A building caught fire. `spreadFrom` is the id of the burning building it caught it from, or -1. */
export interface FireStartedEvent {
  readonly kind: "fireStarted";
  readonly id: number;
  readonly building: number;
  readonly x: number;
  readonly y: number;
  readonly spreadFrom: number;
}

/** A warden (walker id `by`) put a fire out; the building stands. */
export interface FireOutEvent {
  readonly kind: "fireOut";
  readonly id: number;
  readonly by: number;
}

/**
 * A building burnt down. Rubble of the same kind covers its footprint under the new id
 * `id`; `previous` is the id the building had. "buildingRemoved" for the old id and
 * "buildingAdded" for the new one come just before this event.
 */
export interface BuildingBurntEvent {
  readonly kind: "buildingBurnt";
  readonly id: number;
  readonly previous: number;
  readonly building: number;
  readonly x: number;
  readonly y: number;
}

/** The player turned a building that stands: its front looks to `turn` now (quarter turns clockwise from the south). Its place and size are as they were. */
export interface BuildingTurnedEvent {
  readonly kind: "buildingTurned";
  readonly id: number;
  readonly building: number;
  readonly x: number;
  readonly y: number;
  readonly turn: number;
}

/** Rubble was rebuilt as the building it was, for `cost` rings. The id stays. `after`: what had left the rubble. */
export interface BuildingRebuiltEvent {
  readonly kind: "buildingRebuilt";
  readonly id: number;
  readonly building: number;
  readonly x: number;
  readonly y: number;
  readonly cost: number;
  readonly after: RubbleCause;
}

/** Goal `goal` (its index in `SimView.goals()`) began to hold, or stopped holding. */
export interface GoalChangedEvent {
  readonly kind: "goalChanged";
  readonly goal: number;
  readonly met: boolean;
}

/** All goals hold: the mission is won. Reported once, in the tick `tick` in which they first all held. */
export interface MissionWonEvent {
  readonly kind: "missionWon";
  readonly tick: number;
}

/** The player chose how to go on after the victory. */
export interface MissionContinuedEvent {
  readonly kind: "missionContinued";
  readonly choice: "stayAndGovern" | "moveOn";
}

/**
 * The Council sent rings: the one rescue gift of a mission, or the yearly allowance
 * (systems/mission/mission.ts). `funds` is the purse after they arrived.
 */
export interface CouncilGiftEvent {
  readonly kind: "councilGift";
  /** Why they were sent, as a text key. */
  readonly reason: CouncilGiftReason;
  readonly amount: number;
  readonly funds: number;
}

/**
 * The Council's grain for the town's first granary arrived (systems/mission/mission.ts): once
 * in a mission that promises it. A "goodsStored" event for the same store, good and amount
 * follows it in the same tick.
 */
export interface CouncilGrainEvent {
  readonly kind: "councilGrain";
  /** Id of the storage building that received it. */
  readonly id: number;
  readonly good: number;
  readonly amount: number;
}

/**
 * The Council paid for a step the town reached (systems/mission/steps.ts): once per step of
 * the mission, in the tick in which its condition first held.
 */
export interface CouncilStepPaidEvent {
  readonly kind: "councilStepPaid";
  /** Index of the step in the mission's list. */
  readonly step: number;
  /** What the step asked for, and how much of it. */
  readonly condition: StepKind;
  /** "stock": index into ContentDb.goods, or -1 for all food together. -1 for other conditions. */
  readonly good: number;
  /** "housing_tier": index into ContentDb.housing.tiers. -1 for other conditions. */
  readonly tier: number;
  readonly target: number;
  readonly amount: number;
  /** The purse after the rings arrived. */
  readonly funds: number;
}

/** A month of a town with town rules was settled: tax gathered, wages paid (systems/economy/month.ts). */
export interface MonthSettledEvent {
  readonly kind: "monthSettled";
  readonly tax: number;
  /** The month's wages, and what the purse could pay of them. The rest is not carried over. */
  readonly wagesDue: number;
  readonly wagesPaid: number;
  /** The purse afterwards. */
  readonly funds: number;
}

/** On the day of the Reading the stores held food for `fullStoreMonths`: more families come next year (systems/housing/migration.ts). */
export interface StoresFullEvent {
  readonly kind: "storesFull";
  /** The year (from 1) in which they come, and how many more a month. */
  readonly year: number;
  readonly families: number;
}

/** The Council put its question of the year (systems/mission/question.ts). */
export interface CouncilQuestionAskedEvent {
  readonly kind: "councilQuestionAsked";
  readonly question: QuestionKind;
  /** "stock": index into ContentDb.goods, or -1 for all food together. -1 for other kinds. */
  readonly good: number;
  /** How much is asked for, as it stands on this day. */
  readonly target: number;
  /** Rings it brings when it is met. */
  readonly amount: number;
}

/** The question was taken on or declined. `late`: nobody answered in time, which declines it. */
export interface CouncilQuestionAnsweredEvent {
  readonly kind: "councilQuestionAnswered";
  readonly question: QuestionKind;
  readonly taken: boolean;
  readonly late: boolean;
}

/** A question that was taken on is met, and the rings are in the purse. */
export interface CouncilQuestionMetEvent {
  readonly kind: "councilQuestionMet";
  readonly question: QuestionKind;
  readonly good: number;
  readonly current: number;
  readonly target: number;
  readonly amount: number;
  /** The purse after the rings arrived. */
  readonly funds: number;
}

/** A question that was taken on ran out. Nothing is taken from the town; `amount` is what does not come. */
export interface CouncilQuestionMissedEvent {
  readonly kind: "councilQuestionMissed";
  readonly question: QuestionKind;
  readonly good: number;
  readonly current: number;
  readonly target: number;
  readonly amount: number;
  /** "stock": the grain was there, but too many residents had no food at home. */
  readonly hungry: boolean;
}

/**
 * A famine or a thirst of the whole town (systems/mission/trouble.ts), told on the first tick
 * of every month in which it is counted and once more, with `months` 0, when it is over.
 */
export interface TownWantEvent {
  readonly kind: "townWant";
  readonly want: TownWant;
  /** Months in a row counted so far; 0 when it is over. */
  readonly months: number;
  /** Months until families begin to leave; 0 when they do already, and when it is over. */
  readonly monthsUntilLeaving: number;
}

/**
 * Hardly anyone lives in the town: told at every month's end that is counted, and once more,
 * with `months` 0, when enough people live there again.
 */
export interface TownFewEvent {
  readonly kind: "townFew";
  /** Month ends in a row counted so far; 0 when it is over. */
  readonly months: number;
  /** Month ends left until the town is lost. 1: this is the last month. */
  readonly monthsLeft: number;
  readonly residents: number;
}

/** The town is lost. Reported once; a "townFew" event with `monthsLeft` 0 stands just before it. */
export interface TownLostEvent {
  readonly kind: "townLost";
  readonly tick: number;
  readonly residents: number;
}

/** Naveth asked for household ware (systems/mission/order.ts). `lastDay` counts from tick 0. */
export interface WareOrderAskedEvent {
  readonly kind: "wareOrderAsked";
  readonly asked: number;
  readonly lastDay: number;
}

/** The order was answered. `late`: nobody answered while it was open, which refuses it. */
export interface WareOrderAnsweredEvent {
  readonly kind: "wareOrderAnswered";
  readonly answer: "all" | "half" | "none";
  readonly asked: number;
  readonly taken: number;
  readonly late: boolean;
}

/** Ware left for the order. `automatic`: it went by itself on the last day. */
export interface WareOrderSentEvent {
  readonly kind: "wareOrderSent";
  readonly units: number;
  /** Rings it brought, and the purse after they arrived. */
  readonly amount: number;
  /** Units sent for this order so far, of those taken on. */
  readonly sent: number;
  readonly taken: number;
  readonly automatic: boolean;
  readonly funds: number;
}

/** An order that was taken on is over: everything was sent, or its last day has passed. */
export interface WareOrderClosedEvent {
  readonly kind: "wareOrderClosed";
  readonly asked: number;
  readonly taken: number;
  readonly sent: number;
  /** Rings it brought in all, and what Naveth will ask for next. */
  readonly amount: number;
  readonly next: number;
}

/** What every event about a request says: who asks (a plain id), index of the good, units asked for, whether it is the turn of the mission. */
interface RequestNamed {
  readonly from: string;
  readonly good: number;
  readonly units: number;
  readonly turn: boolean;
}

/** The turn of the next year is foretold, a season ahead (systems/mission/requests.ts). */
export interface RequestForetoldEvent extends RequestNamed {
  readonly kind: "requestForetold";
}

/** A request was put. Days count from tick 0: the last one to answer and the last one to send. */
export interface RequestAskedEvent extends RequestNamed {
  readonly kind: "requestAsked";
  readonly amount: number;
  readonly answerBy: number;
  readonly lastDay: number;
}

/** It was taken on or declined. `late`: nobody answered in time, which declines it. */
export interface RequestAnsweredEvent extends RequestNamed {
  readonly kind: "requestAnswered";
  readonly taken: boolean;
  readonly late: boolean;
}

/** Goods left for it: `gone` now, `sent` in all. */
export interface RequestSentEvent extends RequestNamed {
  readonly kind: "requestSent";
  readonly gone: number;
  readonly sent: number;
}

/** A promise kept, with its rings, all promises kept so far and the purse after. */
export interface RequestKeptEvent extends RequestNamed {
  readonly kind: "requestKept";
  readonly amount: number;
  readonly kept: number;
  readonly funds: number;
}

/** A promise broken: its last day is over. */
export interface RequestBrokenEvent extends RequestNamed {
  readonly kind: "requestBroken";
  readonly sent: number;
  readonly broken: number;
}

/** Goods that changed hands with a partner: index of the good, units, and rings paid or taken. */
export interface TradeLine {
  readonly good: number;
  readonly units: number;
  readonly rings: number;
}

/** The route to a partner (a plain id) was opened (systems/trade/routes.ts). */
export interface RouteOpenedEvent {
  readonly kind: "routeOpened";
  readonly partner: string;
  readonly route: RouteKind;
  readonly cost: number;
  readonly funds: number;
}

/** A visit has come to stand in the town, through the day `lastDay`. `id`: the walker that came with it, or -1. */
export interface RouteArrivedEvent {
  readonly kind: "routeArrived";
  readonly partner: string;
  readonly route: RouteKind;
  readonly id: number;
  readonly lastDay: number;
}

/** A visit has done its trade at the building `id`. Both lists are empty when the rules of the goods let nothing move. */
export interface RouteTradedEvent {
  readonly kind: "routeTraded";
  readonly partner: string;
  readonly id: number;
  readonly bought: readonly TradeLine[];
  readonly sold: readonly TradeLine[];
  readonly funds: number;
}

/** A visit left without trading: no building received it, the building had no hands, or no way led to it. */
export interface RouteMissedEvent {
  readonly kind: "routeMissed";
  readonly partner: string;
  readonly reason: "noPost" | "noHands" | "noWay";
}

/** It is foretold that one kind of route will rest in these months (indices) of a calendar year (from 1). */
export interface RoutesClosingEvent {
  readonly kind: "routesClosing";
  readonly route: RouteKind;
  readonly year: number;
  readonly months: readonly number[];
}

/** It is foretold that a partner will trade a good at another price from the first day of a month (index) of a calendar year (from 1). */
export interface PriceForetoldEvent {
  readonly kind: "priceForetold";
  readonly partner: string;
  /** "buys": what they pay the town; "sells": what the town pays them. */
  readonly side: "buys" | "sells";
  readonly good: number;
  /** Names the words of why. */
  readonly why: string;
  readonly from: number;
  readonly price: number;
  readonly year: number;
  readonly month: number;
}

/** The new price holds from today on. */
export interface PriceChangedEvent {
  readonly kind: "priceChanged";
  readonly partner: string;
  readonly side: "buys" | "sells";
  readonly good: number;
  readonly why: string;
  readonly from: number;
  readonly price: number;
}

/** The steward's rule for trading a good. */
export interface TradePolicySetEvent {
  readonly kind: "tradePolicySet";
  readonly good: number;
  readonly policy: TradePolicy;
  readonly units: number;
}

/** The valley's share at the end of a year (systems/economy/share.ts): what was due, what the purse could give, and the years so far in which any went. */
export interface ValleyShareEvent {
  readonly kind: "valleyShare";
  readonly due: number;
  readonly paid: number;
  readonly years: number;
  readonly funds: number;
}

/** A knot of the crown changed at a month's turn (systems/mission/knots.ts). "frayed" is told every month it holds. */
export interface KnotChangedEvent {
  readonly kind: "knotChanged";
  /** Index into `ContentDb.strands.knots`. */
  readonly knot: number;
  readonly change: "tied" | "frayed" | "loose";
  /** "frayed": monthly checks left until it comes loose; else 0. */
  readonly monthsLeft: number;
}

/** In a month a Keeper will ask, on the first tick of `day` (counted from tick 0): the offering is fixed from now on (systems/keepers/reckoning.ts). */
export interface ReckoningNoticeEvent {
  readonly kind: "reckoningNotice";
  /** Index into `ContentDb.keepers.keepers`. */
  readonly keeper: number;
  readonly day: number;
  /** Units of its offering. */
  readonly amount: number;
}

/** A Keeper has come to the town: from today on it has a bond, and its shrine can be built (systems/keepers/feast.ts). */
export interface KeeperArrivedEvent {
  readonly kind: "keeperArrived";
  readonly keeper: number;
}

/** A Keeper has asked its three questions. */
export interface ReckoningHeldEvent {
  readonly kind: "reckoningHeld";
  readonly keeper: number;
  readonly tended: boolean;
  readonly offered: boolean;
  readonly feasted: boolean;
  /** Units of the offering taken out of the shrines; 0 when it was short. */
  readonly taken: number;
  /** Cords before and after. */
  readonly before: number;
  readonly after: number;
}

/** A feast of a Keeper was ordered and paid for (systems/keepers/feast.ts). */
export interface FeastSetEvent {
  readonly kind: "feastSet";
  /** Index into `ContentDb.keepers.keepers`. */
  readonly keeper: number;
  readonly great: boolean;
  readonly rings: number;
  readonly food: number;
  /** The day, counted from tick 0, on whose first tick the procession sets out. */
  readonly day: number;
}

/** The procession of a feast has set out. */
export interface FeastSetOutEvent {
  readonly kind: "feastSetOut";
  readonly keeper: number;
  /** Id of the walker. */
  readonly id: number;
}

/** A feast was held: from this tick on it counts for the Keeper's next day of answer and lifts the mood. */
export interface FeastHeldEvent {
  readonly kind: "feastHeld";
  readonly keeper: number;
  readonly great: boolean;
  /** False when no way led to the place any more: it was held where the way ended, and counts all the same. */
  readonly reached: boolean;
  /** Where it was held. */
  readonly tile: number;
}

/** Families will come together on `day`, counted from tick 0 (systems/mission/wave.ts). */
export interface FamilyWaveAnnouncedEvent {
  readonly kind: "familyWaveAnnounced";
  readonly families: number;
  readonly day: number;
}

/** They set out: `families` of the `announced` found a free place, the others turned back. */
export interface FamilyWaveCameEvent {
  readonly kind: "familyWaveCame";
  readonly families: number;
  readonly announced: number;
}

/** The caravan of a later town of the player's calls here from now on; the first one sets out at once. */
export interface VisitorsAdmittedEvent {
  readonly kind: "visitorsAdmitted";
  /** The mission of that town. */
  readonly from: string;
  /** Index of the walker kind that leads it, and of the month in which it comes every year. */
  readonly walkerKind: number;
  readonly month: number;
}

/** The mission's own caravan buys from now on in a town that was founded before it did, or buys on other terms than before. */
export interface VisitorsBuyEvent {
  readonly kind: "visitorsBuy";
  /** It stands in the town at this moment, by the store with this id (-1: it is not here). */
  readonly standing: boolean;
  readonly store: number;
  /** Rings it brings. */
  readonly purse: number;
  /** It bought before: its goods, prices or purse are new. */
  readonly again: boolean;
  /** Its goods and prices are the old ones: only the purse is new. */
  readonly purseOnly: boolean;
}

/** A caravan the mission has beside its own calls on a town from now on that was founded before it did (D_imrel_in_mission_2). */
export interface VisitorsJoinedEvent {
  readonly kind: "visitorsJoined";
  /** Index of the walker kind that leads it, the months in which it comes every year, and the rings it brings. */
  readonly walkerKind: number;
  readonly months: readonly number[];
  readonly purse: number;
}

/** A caravan stands by a store and can be traded with until the end of `lastDay` (systems/mission/visitors.ts). */
export interface VisitorsArrivedEvent {
  readonly kind: "visitorsArrived";
  /** Id of their walker, and of the store they stand by. */
  readonly id: number;
  readonly store: number;
  readonly purse: number;
  readonly lastDay: number;
  /** Units of their good they handed over as a gift on arriving; 0 on every visit but one. */
  readonly gift: number;
}

/** A deal was closed. */
export interface VisitorsTradedEvent {
  readonly kind: "visitorsTraded";
  /** Units we sold, the rings they brought and the rings we paid. */
  readonly units: number;
  readonly sold: number;
  readonly bought: number;
  /** Jars handed out and pack animals bought. */
  readonly jars: number;
  readonly animals: number;
  /** Units of a good that went into our stores. */
  readonly stored: number;
  /** Their purse and ours after it. */
  readonly purse: number;
  readonly funds: number;
}

/** The caravan sets out for home. */
export interface VisitorsLeftEvent {
  readonly kind: "visitorsLeft";
  /** "time": its days are over; "noStore": no store is left to stand by; "noWay": it never got there. */
  readonly reason: "time" | "noStore" | "noWay";
  /** Rings it paid out in all, and the rings the next one brings. */
  readonly paid: number;
  readonly next: number;
}

/** The town raises its own from now on (systems/families/offer.ts), in the year (from 1) `year`. */
export interface FamiliesBeganEvent {
  readonly kind: "familiesBegan";
  readonly year: number;
  readonly residents: number;
}

/** A child was born in a house. `first`: the first ever in this town. `named`: the one who gets a name (systems/families/first-child.ts). */
export interface ChildBornEvent {
  readonly kind: "childBorn";
  readonly id: number;
  readonly first: boolean;
  readonly named: boolean;
}

/**
 * The one with the name (systems/families/first-child.ts): the steward or the family has chosen it; they are grown; they have a home of their
 * own; they are old; the year's farewells were theirs too; or they moved away. `name`: its place in the data's `firstNames`, or -1.
 */
export interface FirstChildEvent {
  readonly kind: "firstChild";
  readonly step: "named" | "namedByFamily" | "grown" | "home" | "old" | "cord" | "away";
  readonly name: number;
}

/** Young people moved from one house of the town into another. */
export interface YoungSettledEvent {
  readonly kind: "youngSettled";
  readonly from: number;
  readonly to: number;
  readonly people: number;
}

/** Young people of a house had no home of their own for a whole year and went to a town that needs hands. */
export interface YoungGoneEvent {
  readonly kind: "youngGone";
  readonly id: number;
  readonly people: number;
}

/** The year turned in a town that raises its own: the counts of the year that ended, and who looks for a home now. Farewells are told here and nowhere else. */
export interface FamiliesYearEvent {
  readonly kind: "familiesYear";
  readonly born: number;
  readonly settled: number;
  readonly gone: number;
  readonly farewells: number;
  /** Who came of age at this turn. */
  readonly grown: number;
  readonly seekers: number;
}

/** Guests from a far land stand by a store until the end of `lastDay` (systems/mission/guests.ts). */
export interface GuestsArrivedEvent {
  readonly kind: "guestsArrived";
  /** Id of their walker, and of the store they stand by. */
  readonly id: number;
  readonly store: number;
  readonly walkerKind: number;
  readonly lastDay: number;
  /** How often this people has been here, with this visit. */
  readonly visits: number;
}

/** The steward chose one of the two things the guests offer. */
export interface GuestsAnsweredEvent {
  readonly kind: "guestsAnswered";
  readonly walkerKind: number;
  readonly choice: number;
  /** Id of the building the sapling was planted beside, or -1. */
  readonly place: number;
  /** Units they took and rings they paid. */
  readonly units: number;
  readonly rings: number;
}

/** The guests move on. */
export interface GuestsLeftEvent {
  readonly kind: "guestsLeft";
  readonly walkerKind: number;
  /** As for `visitorsLeft`. */
  readonly reason: "time" | "noStore" | "noWay";
  /** What was asked of them, or -1. */
  readonly choice: number;
}

/** A developer command was accepted; the city is marked from now on (`SimView.devCommandsUsed`). */
export interface DevCommandUsedEvent {
  readonly kind: "devCommandUsed";
  readonly command: string;
}

/** A stage of a monument is done (systems/works/crews.ts). */
export interface MonumentStageDoneEvent {
  readonly kind: "monumentStageDone";
  readonly id: number;
  /** Index into `content.buildings`. */
  readonly building: number;
  /** The stage that is done, from 0. */
  readonly stage: number;
  /** It was the last one: the monument stands. */
  readonly complete: boolean;
  /** It was the first stage of any monument of the town. */
  readonly first: boolean;
}

/** The moments of the one scripted flood (systems/works/low-year.ts). */
export interface LowYearEvent {
  readonly kind: "lowYear";
  /** season: the harvest month before its Reading; reading: the Reading names it; peak: the water stands highest; met, missed: how the town came through. */
  readonly moment: "season" | "reading" | "peak" | "met" | "missed";
  /** Index into the flood strengths. */
  readonly strength: number;
}

/** The moments of two thin years on end (systems/works/thin-pair.ts). */
export interface ThinPairEvent {
  readonly kind: "thinPair";
  /** first: the first low water was seen; told: the Reading names the second; council: days after it; season: the second year begins; second: its water was seen; met, missed: how the town came through; after: the water is better again. */
  readonly moment: "first" | "told" | "council" | "season" | "second" | "met" | "missed" | "after";
}

/** Many field hands stand idle while a site could use them. Once a year at the most. */
export interface HandsFreeEvent {
  readonly kind: "handsFree";
  readonly hands: number;
}

/** Fields lack hands in the growing season because a works lodge was told to keep them. Once a year at the most. */
export interface FieldsWaitEvent {
  readonly kind: "fieldsWait";
  readonly fields: number;
}

/** The reserves were open and closed again by themselves: a harvest has filled them. */
export interface ReservesClosedEvent {
  readonly kind: "reservesClosed";
  /** Units all of them keep together. */
  readonly units: number;
}

/** Homes run short while food lies in the reserves. Once a year at the most. */
export interface ReserveAskedEvent {
  readonly kind: "reserveAsked";
  readonly units: number;
  /** Residents with less than a month in the larder. */
  readonly short: number;
}

export type SimEvent =
  | ReservesClosedEvent
  | ReserveAskedEvent
  | GuestsArrivedEvent
  | GuestsAnsweredEvent
  | GuestsLeftEvent
  | FireRiskMarkedEvent
  | WearMarkedEvent
  | BuildingCollapsedEvent
  | HouseSickEvent
  | HouseWellEvent
  | TownHealthEvent
  | TownDiscontentEvent
  | FireStartedEvent
  | FireOutEvent
  | BuildingBurntEvent
  | BuildingRebuiltEvent
  | BuildingTurnedEvent
  | GoalChangedEvent
  | MissionWonEvent
  | MissionContinuedEvent
  | CouncilGiftEvent
  | CouncilGrainEvent
  | CouncilStepPaidEvent
  | CouncilQuestionAskedEvent
  | CouncilQuestionAnsweredEvent
  | CouncilQuestionMetEvent
  | CouncilQuestionMissedEvent
  | TownWantEvent
  | TownFewEvent
  | TownLostEvent
  | MonthSettledEvent
  | StoresFullEvent
  | WareOrderAskedEvent
  | WareOrderAnsweredEvent
  | WareOrderSentEvent
  | WareOrderClosedEvent
  | RequestForetoldEvent
  | RequestAskedEvent
  | RequestAnsweredEvent
  | RequestSentEvent
  | RequestKeptEvent
  | RequestBrokenEvent
  | ValleyShareEvent
  | RouteOpenedEvent
  | RouteArrivedEvent
  | RouteTradedEvent
  | RouteMissedEvent
  | RoutesClosingEvent
  | PriceForetoldEvent
  | PriceChangedEvent
  | TradePolicySetEvent
  | KnotChangedEvent
  | ReckoningNoticeEvent
  | ReckoningHeldEvent
  | KeeperArrivedEvent
  | FeastSetEvent
  | FeastSetOutEvent
  | FeastHeldEvent
  | FamilyWaveAnnouncedEvent
  | FamilyWaveCameEvent
  | VisitorsAdmittedEvent
  | FamiliesBeganEvent
  | ChildBornEvent
  | FirstChildEvent
  | YoungSettledEvent
  | YoungGoneEvent
  | FamiliesYearEvent
  | VisitorsBuyEvent
  | VisitorsJoinedEvent
  | VisitorsArrivedEvent
  | VisitorsTradedEvent
  | VisitorsLeftEvent
  | MonumentStageDoneEvent
  | LowYearEvent | ThinPairEvent
  | HandsFreeEvent
  | FieldsWaitEvent
  | DevCommandUsedEvent
  | ResidentsChangedEvent
  | HouseTierChangedEvent
  | HouseAbandonedEvent
  | PlotChangedEvent
  | PlotHarvestedEvent
  | GoodsStoredEvent
  | RoadsChangedEvent
  | BuildingAddedEvent
  | BuildingRemovedEvent
  | WalkerSpawnedEvent
  | WalkerDespawnedEvent
  | FloodForecastEvent
  | FloodChangedEvent;
export type SimEventKind = SimEvent["kind"];
