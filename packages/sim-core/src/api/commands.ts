// Commands: the only way to change simulation state (API-M1). A command is a plain,
// JSON-serialisable object `{ kind, ...payload }`. Content is named by string id, so a
// command log survives a reordering of content tables.
import { TRADES } from "@rc/content";
import type { TextKey, Trade } from "@rc/content";
import { TRADE_POLICIES } from "../systems/trade/trade-state";
import type { TradePolicy } from "../systems/trade/trade-state";

/** Lays a road of one kind along a path of tiles. */
export interface PlaceRoadCommand {
  readonly kind: "placeRoad";
  /** Road kind id, for example "road_dirt". */
  readonly road: string;
  /**
   * The path as x,y pairs: [x0, y0, x1, y1, ...]. Each tile must touch the one before it
   * by an edge. Tiles that already carry this road are left as they are; tiles with
   * another road kind are changed to this one.
   */
  readonly path: readonly number[];
}

/** Places one building with its footprint's north-west corner on (x, y). */
export interface PlaceBuildingCommand {
  readonly kind: "placeBuilding";
  /** Building kind id, for example "house_lot". */
  readonly building: string;
  readonly x: number;
  readonly y: number;
  /**
   * The way its front looks, in quarter turns clockwise from the south, 0 to 3. An odd one lays the
   * footprint's width along the other side. Left out: nobody chose, and it looks at a road beside it.
   */
  readonly turn?: number;
}

/**
 * Turns the building that covers tile (x, y) to a heading (quarter turns as in "placeBuilding").
 * It costs nothing and changes nothing else. One whose footprint is not square keeps its ground,
 * so it can only be turned by half.
 */
export interface TurnBuildingCommand {
  readonly kind: "turnBuilding";
  readonly x: number;
  readonly y: number;
  readonly turn: number;
}

/**
 * Clears a rectangle (corners inclusive, in any order): removes its road tiles and every
 * building whose footprint touches it.
 */
export interface DemolishAreaCommand {
  readonly kind: "demolishArea";
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** Said by a steward who named the monument that stands there: without it an area with a complete monument is refused (FR-MONU-09). */
  readonly monument?: true;
}

/**
 * A rectangle of tiles (corners inclusive, in any order) for a building kind:
 *  - "placePlot": one drawn plot covering the rectangle (a kind with a `plot` entry, for
 *    example "flood_plot"); each side must lie between the kind's smallest and largest;
 *  - "placeLots": house lots filling the rectangle in a grid from its north-west corner
 *    (a kind with the role "house"). Lots that cannot stand are left out; the command is
 *    refused only when none can.
 */
export interface PlaceRectCommand {
  readonly kind: "placePlot" | "placeLots";
  readonly building: string;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}
export type PlacePlotCommand = PlaceRectCommand & { readonly kind: "placePlot" };
export type PlaceLotsCommand = PlaceRectCommand & { readonly kind: "placeLots" };

/**
 * Takes the last placement back with its whole cost (one road drag, one building, one plot
 * or one rectangle of lots). Accepted only while nothing has used what was placed and no
 * later command touched it (FR-ROAD-08).
 */
export interface UndoLastPlacementCommand {
  readonly kind: "undoLastPlacement";
}

/**
 * Rebuilds the rubble that covers tile (x, y) as the building it was, for the share of its
 * cost that `risk.rebuildCostPercent` names (FR-RISK-03).
 */
export interface RebuildCommand {
  readonly kind: "rebuild";
  readonly x: number;
  readonly y: number;
}

/**
 * The player's answer once all goals are met (FR-MISS-05): "stayAndGovern" keeps the city
 * playable with no goals; "moveOn" ends the mission. Moving on is also accepted later,
 * while governing.
 */
export interface ContinueMissionCommand {
  readonly kind: "continueMission";
  readonly choice: "stayAndGovern" | "moveOn";
}

/** The answer to the question the Council has put (systems/mission/question.ts): take it on, or decline without harm. */
export interface AnswerQuestionCommand {
  readonly kind: "answerQuestion";
  readonly take: boolean;
}

/** The tax step: an index into `economy.taxStepsPercent`. It counts for the month that is running (systems/economy/). */
export interface SetTaxStepCommand {
  readonly kind: "setTaxStep";
  readonly step: number;
}

/** The wage step: an index into `labour.wageSteps`. It counts for the month that is running. */
export interface SetWageStepCommand {
  readonly kind: "setWageStep";
  readonly step: number;
}

/** The order in which the sectors are given hands: every sector id of the content once, the first served first (FR-LABR-05). */
export interface SetSectorOrderCommand {
  readonly kind: "setSectorOrder";
  readonly order: readonly string[];
}

/** Switches a whole sector off, or on again. */
export interface SwitchSectorCommand {
  readonly kind: "switchSector";
  /** Sector id, for example "workshops". */
  readonly sector: string;
  readonly on: boolean;
}

/** Switches the building that covers tile (x, y) off, or on again. */
export interface SwitchBuildingCommand {
  readonly kind: "switchBuilding";
  readonly x: number;
  readonly y: number;
  readonly on: boolean;
}

/** What a store may be told to do with a good (PRD FR-STOR-02): take it, take no more, keep at most `limit`, or send all of it elsewhere. */
export const GOOD_POLICIES = ["take", "refuse", "limit", "empty"] as const;
export type GoodPolicy = (typeof GOOD_POLICIES)[number];

/**
 * Sets the rule for one good in the store that covers tile (x, y), or in a trading court, which
 * takes a good (it fetches and sells it) or refuses it. `limit` counts for "limit" only.
 */
export interface SetGoodPolicyCommand {
  readonly kind: "setGoodPolicy";
  readonly x: number;
  readonly y: number;
  /** Good id, for example "baskets". */
  readonly good: string;
  readonly policy: GoodPolicy;
  readonly limit: number;
}

/**
 * The answer to Naveth's yearly order for household ware (systems/mission/order.ts): all of it,
 * half of it, or none. Given once a year.
 */
export interface AnswerWareOrderCommand {
  readonly kind: "answerWareOrder";
  readonly answer: "all" | "half" | "none";
}

/** Sends what the stores hold for the order that was taken on, up to what is still owed. */
export interface SendWareOrderCommand {
  readonly kind: "sendWareOrder";
  /** Good id, for example "baskets"; "" sends every good of the order, in the order of the goods. */
  readonly good: string;
  /** The most units to send; 0 = as many as there are. */
  readonly units: number;
}

/**
 * Closes a deal with the caravan that stands by a granary (systems/mission/visitors.ts): all of it or
 * none. It takes effect in the tick of the command. `good` and `ware` are ids; each at most once.
 */
export interface TradeWithVisitorsCommand {
  readonly kind: "tradeWithVisitors";
  readonly sell: readonly { readonly good: string; readonly units: number }[];
  readonly buy: readonly { readonly ware: string; readonly units: number }[];
}

/**
 * Lets the caravan of a later, finished town call here (systems/mission/visitors.ts, "A second caller").
 * `from` is that town's mission id. The page gives it when it knows that mission won; the terms are
 * this mission's own data. Accepted once, in a town that has won.
 */
export interface AdmitVisitorsCommand {
  readonly kind: "admitVisitors";
  readonly from: string;
}

/**
 * Lets the mission's own caravan buy on the terms of today in a town founded on others, or before it bought at all
 * (systems/mission/visitors.ts, "A caravan that buys anew"). The page gives it when it opens such a town; the goods, the prices
 * and the purse are this mission's own data. Refused when there is nothing to change.
 */
export interface LetVisitorsBuyCommand {
  readonly kind: "letVisitorsBuy";
}

/**
 * The town raises its own from now on: children are born, grow up and grow old in it (systems/families/offer.ts). Accepted
 * once, in a town whose mission offers it: when it is won, or when the years the mission names are over.
 */
export interface RaiseFamiliesCommand {
  readonly kind: "raiseFamilies";
}

/** The name of the first child born in the town (systems/families/first-child.ts). Accepted once, while the child has none. */
export interface NameFirstChildCommand {
  readonly kind: "nameFirstChild";
  /** 0 to 2: one of the three names offered. 3: the family chooses. */
  readonly choice: number;
}

/**
 * What the steward asks of the guests from a far land who stand by a granary (systems/mission/guests.ts):
 * the first or the second of the two things they offer. Accepted once in a visit; letting them rest needs no command.
 */
export interface AnswerGuestsCommand {
  readonly kind: "answerGuests";
  /** 0 or 1. */
  readonly choice: number;
}

/** The answer to a neighbour's request (systems/mission/requests.ts): `take` makes it a promise, else it is declined, which costs nothing. */
export interface AnswerRequestCommand {
  readonly kind: "answerRequest";
  readonly take: boolean;
}

/** Opens the trade route to a partner of the mission (systems/trade/routes.ts). */
export interface OpenRouteCommand {
  readonly kind: "openRoute";
  /** Plain id of the partner. */
  readonly partner: string;
}

/** The town's rule for trading a good, for all partners together. */
export interface SetTradePolicyCommand {
  readonly kind: "setTradePolicy";
  /** Id of the good. */
  readonly good: string;
  readonly policy: TradePolicy;
  /** "import": up to so many units in the stores. "export": what lies above so many. Not used by "none". */
  readonly units: number;
}

/** Sends goods out of the stores for the request that was taken on, up to what is still missing. */
export interface SendRequestCommand {
  readonly kind: "sendRequest";
  /** The most units to send; 0 = as many as there are. */
  readonly units: number;
}

/** Has the offering for a Keeper gathered, or not (systems/keepers/offering.ts). What lies in its shrines stays there. */
export interface SetOfferingCommand {
  readonly kind: "setOffering";
  /** Keeper id, for example "ummelu". */
  readonly keeper: string;
  readonly on: boolean;
}

/** Orders a feast for a Keeper and pays for it at once (systems/keepers/feast.ts). */
export interface HoldFeastCommand {
  readonly kind: "holdFeast";
  /** Keeper id, for example "ummelu". */
  readonly keeper: string;
  /** The great feast (`FeastDef.great`). Left out for a small one. */
  readonly great?: true;
}

/** Chooses what the plot that covers tile (x, y) is sown with, from the next sowing on (systems/works/orders.ts). */
export interface SetPlotCropCommand {
  readonly kind: "setPlotCrop";
  readonly x: number;
  readonly y: number;
  /** Good id, for example "lentils". */
  readonly good: string;
}

/** Chooses the recipe of the workshop that covers tile (x, y), by its place in the kind's list. */
export interface SetRecipeCommand {
  readonly kind: "setRecipe";
  readonly x: number;
  readonly y: number;
  readonly recipe: number;
}

/** The orders for the works lodge that covers tile (x, y): both of them, every time. */
export interface SetLodgeCommand {
  readonly kind: "setLodge";
  readonly x: number;
  readonly y: number;
  /** The trade of each of its own crews, or none: then they follow the site. */
  readonly trades: readonly Trade[];
  /** True: in the growing season the fields are given hands before this lodge. */
  readonly fieldsFirst: boolean;
}

/** Stops the work on the site that covers tile (x, y), or lets it go on. Nothing that lies there or was done is lost. */
export interface PauseSiteCommand {
  readonly kind: "pauseSite";
  readonly x: number;
  readonly y: number;
  readonly paused: boolean;
}

/** Names how many units of food the store that covers tile (x, y) keeps back from the stalls; 0 for none (systems/works/reserve.ts). */
export interface SetReserveCommand {
  readonly kind: "setReserve";
  readonly x: number;
  readonly y: number;
  readonly units: number;
}

/** Names how many units of its food the workshop that covers tile (x, y) leaves to the stalls before it asks for any (systems/works/leave.ts). */
export interface SetLeavesCommand {
  readonly kind: "setLeaves";
  readonly x: number;
  readonly y: number;
  readonly units: number;
}

/** Opens every reserve of the town at once, or closes them. */
export interface OpenReservesCommand {
  readonly kind: "openReserves";
  readonly open: boolean;
}

/** Who gets silt first, for the whole town: the fields, or the workshops (systems/works/spread.ts). */
export interface SetSiltFirstCommand {
  readonly kind: "setSiltFirst";
  readonly fields: boolean;
}

/** Whether silt is spread on the plot that covers tile (x, y), whatever the town's choice. */
export interface SetPlotSiltCommand {
  readonly kind: "setPlotSilt";
  readonly x: number;
  readonly y: number;
  readonly spread: boolean;
}

// Developer commands (FR-SAVE-16). They exist for tests and developer builds and are not
// reachable from the release interface. The first one a city accepts marks its state for
// good: `SimView.devCommandsUsed` is true from then on and nothing clears it.

/** Developer: puts `amount` rings (1 or more) into the purse, booked as a gift. */
export interface DevGrantFundsCommand {
  readonly kind: "devGrantFunds";
  readonly amount: number;
}

/** Developer: the next flood takes this strength (a strength id of the flood table) instead of a drawn one. */
export interface DevSetNextFloodCommand {
  readonly kind: "devSetNextFlood";
  readonly strength: string;
}

/** Developer: fills the storage building that covers tile (x, y) to its capacity with a good it accepts. */
export interface DevFillStorageCommand {
  readonly kind: "devFillStorage";
  readonly x: number;
  readonly y: number;
  /** Good id, for example "barley". */
  readonly good: string;
}

/**
 * Developer: moves the date on by whole days, at most one year at a time, by running
 * every tick of them at once with all their rules. Commands queued behind it are applied
 * on the day it ends.
 */
export interface DevFastForwardCommand {
  readonly kind: "devFastForward";
  readonly days: number;
}

export type DevCommand = DevGrantFundsCommand | DevSetNextFloodCommand | DevFillStorageCommand | DevFastForwardCommand;

export type Command =
  | PlaceRoadCommand | PlaceBuildingCommand | DemolishAreaCommand
  | PlacePlotCommand | PlaceLotsCommand | UndoLastPlacementCommand
  | RebuildCommand | TurnBuildingCommand | ContinueMissionCommand | AnswerQuestionCommand
  | SetTaxStepCommand | SetWageStepCommand | SetSectorOrderCommand | SwitchSectorCommand | SwitchBuildingCommand
  | SetGoodPolicyCommand
  | AnswerWareOrderCommand | SendWareOrderCommand | TradeWithVisitorsCommand | AdmitVisitorsCommand | LetVisitorsBuyCommand | AnswerGuestsCommand | RaiseFamiliesCommand | NameFirstChildCommand | SetOfferingCommand | HoldFeastCommand
  | AnswerRequestCommand | SendRequestCommand | OpenRouteCommand | SetTradePolicyCommand
  | SetPlotCropCommand | SetRecipeCommand | SetLodgeCommand | PauseSiteCommand
  | SetReserveCommand | SetLeavesCommand | OpenReservesCommand | SetSiltFirstCommand | SetPlotSiltCommand
  | DevCommand;
export type CommandKind = Command["kind"];

/** The kinds of the developer command group. */
export const DEV_COMMAND_KINDS = ["devGrantFunds", "devSetNextFlood", "devFillStorage", "devFastForward"] as const satisfies readonly CommandKind[];

/** True for a command of the developer group. */
export function isDevCommand(command: Command): command is DevCommand {
  for (let i = 0; i < DEV_COMMAND_KINDS.length; i++) if (DEV_COMMAND_KINDS[i] === command.kind) return true;
  return false;
}

/** Reason codes for rejected commands. Each is a text key in the message catalogues. */
export const REJECT_REASONS = [
  "reject.command.malformed",
  "reject.command.unknownKind",
  "reject.content.unknownRoad",
  "reject.content.unknownBuilding",
  "reject.place.outOfBounds",
  "reject.road.pathBroken",
  "reject.road.terrain",
  "reject.road.occupied",
  "reject.road.nothingToDo",
  "reject.building.terrain",
  "reject.building.road",
  "reject.building.occupied",
  "reject.building.limit",
  "reject.demolish.nothingThere",
  "reject.building.tooFarFromRoad",
  "reject.building.groundwater",
  "reject.building.wrongKind",
  "reject.plot.size",
  "reject.funds.short",
  "reject.undo.nothing",
  "reject.undo.used",
  "reject.building.uneven",
  "reject.road.tooSteep",
  "reject.bridge.tooWide",
  "reject.bridge.noBanks",
  "reject.bridge.notStraight",
  "reject.bridge.noWater",
  "reject.mission.buildingNotAllowed",
  "reject.mission.roadNotAllowed",
  "reject.mission.notWon",
  "reject.rebuild.nothingThere",
  "reject.dev.badValue",
  "reject.dev.unknownStrength",
  "reject.dev.unknownGood",
  "reject.dev.notStorage",
  "reject.mission.lost",
  "reject.mission.hallTooSoon",
  "reject.question.none",
  "reject.building.onePerTown",
  "reject.town.noRules",
  "reject.town.badStep",
  "reject.town.badOrder",
  "reject.town.unknownSector",
  "reject.town.nothingToSwitch",
  "reject.building.site",
  "reject.building.siteClay",
  "reject.building.siteReeds",
  "reject.building.siteRiver",
  "reject.building.siteWater",
  "reject.policy.noStore",
  "reject.policy.notKept",
  "reject.policy.badLimit",
  "reject.policy.noCarters",
  "reject.road.pavingNeedsRoad",
  "reject.road.pavingNeedsHouses",
  "reject.order.none",
  "reject.order.notAsked",
  "reject.order.nothingInStore",
  "reject.request.none",
  "reject.request.nothingInStore",
  "reject.route.unknown",
  "reject.route.open",
  "reject.route.noRest",
  "reject.route.noDock",
  "reject.route.bank",
  "reject.route.closedWater",
  "reject.trade.nobody",
  "reject.funds.lentByRoad",
  "reject.turn.nothingThere",
  "reject.turn.noFront",
  "reject.turn.rubble",
  "reject.turn.quarter",
  "reject.visitors.none",
  "reject.visitors.notTraded",
  "reject.visitors.nothing",
  "reject.visitors.stores",
  "reject.visitors.load",
  "reject.visitors.otherWay",
  "reject.visitors.room",
  "reject.visitors.theirPurse",
  "reject.visitors.ourPurse",
  "reject.visitors.admitted",
  "reject.visitors.buying",
  "reject.guests.none",
  "reject.guests.answered",
  "reject.guests.stores",
  "reject.guests.noPlace",
  "reject.families.none",
  "reject.families.notYet",
  "reject.families.already",
  "reject.families.noName",
  "reject.keepers.notHere",
  "reject.feast.noGreat",
  "reject.feast.goods",
  "reject.feast.running",
  "reject.feast.noShrine",
  "reject.feast.noPlace",
  "reject.feast.noRoute",
  "reject.feast.food",
  "reject.site.bank",
  "reject.site.uneven",
  "reject.site.second",
  "reject.site.notAllowed",
  "reject.site.none",
  "reject.demolish.monument",
  "reject.crop.noPlot",
  "reject.crop.notHere",
  "reject.recipe.none",
  "reject.lodge.none",
  "reject.lodge.badTrades",
] as const;
export type RejectReason = (typeof REJECT_REASONS)[number] & TextKey;

/** Returned by `enqueue`. */
export interface CommandReceipt {
  /** Number of this command among all commands given to this Sim object; ties a later Rejection to it. */
  readonly ticket: number;
  /** False when the command could not even be read; it was then not queued. */
  readonly queued: boolean;
  /** Set when `queued` is false. World rules are checked later, when the command is applied. */
  readonly reason: RejectReason | null;
}

/** A command that was applied and refused. Nothing in the state changed. */
export interface Rejection {
  readonly ticket: number;
  readonly commandKind: string;
  readonly reason: RejectReason;
  /** The tile the reason refers to, or -1, -1 when it is not about one tile. */
  readonly x: number;
  readonly y: number;
}

/** One accepted command in the command log (API-M2). */
export interface LoggedCommand {
  /** The tick at which the command was applied. */
  readonly tick: number;
  /** Order of application among the accepted commands of that tick, from 0. */
  readonly seq: number;
  readonly command: Command;
}

function isInt32(value: unknown): value is number {
  return typeof value === "number" && (value | 0) === value;
}

/** A heading in quarter turns. */
/** The lines of one side of a deal: each id once, one unit or more. Null when they are not that. */
function tradeLines(given: unknown, key: "good" | "ware"): { id: string; units: number }[] | null {
  if (!Array.isArray(given)) return null;
  const lines: { id: string; units: number }[] = [];
  for (let i = 0; i < given.length; i++) {
    const line = given[i] as Readonly<Record<string, unknown>> | null;
    if (typeof line !== "object" || line === null) return null;
    const id = line[key];
    const units = line["units"];
    // A million units bound every sum far inside 32 bits.
    if (typeof id !== "string" || !isInt32(units) || units < 1 || units > 1000000) return null;
    for (let k = 0; k < lines.length; k++) if (lines[k]?.id === id) return null;
    lines.push({ id, units });
  }
  return lines;
}

function isTurn(value: unknown): value is number {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

/**
 * Checks the shape of a command and returns a fresh, frozen copy holding only the known
 * fields in a fixed order, or a reason code. It never throws, whatever it is given.
 */
export function normalizeCommand(input: unknown): Command | RejectReason {
  if (typeof input !== "object" || input === null) return "reject.command.malformed";
  const raw = input as Readonly<Record<string, unknown>>;
  switch (raw["kind"]) {
    case "placeRoad": {
      const road = raw["road"];
      const path = raw["path"];
      if (typeof road !== "string" || !Array.isArray(path)) return "reject.command.malformed";
      if (path.length < 2 || path.length % 2 !== 0) return "reject.command.malformed";
      const copy: number[] = [];
      for (let i = 0; i < path.length; i++) {
        const value: unknown = path[i];
        if (!isInt32(value)) return "reject.command.malformed";
        copy.push(value);
      }
      return Object.freeze({ kind: "placeRoad", road, path: Object.freeze(copy) });
    }
    case "placeBuilding": {
      const building = raw["building"];
      const x = raw["x"];
      const y = raw["y"];
      if (typeof building !== "string" || !isInt32(x) || !isInt32(y)) return "reject.command.malformed";
      // Without a heading the command is what it was before there were any: old logs stay the same.
      const turn = raw["turn"];
      if (turn === undefined) return Object.freeze({ kind: "placeBuilding", building, x, y });
      return isTurn(turn) ? Object.freeze({ kind: "placeBuilding", building, x, y, turn }) : "reject.command.malformed";
    }
    case "turnBuilding": {
      const x = raw["x"];
      const y = raw["y"];
      const turn = raw["turn"];
      if (!isInt32(x) || !isInt32(y) || !isTurn(turn)) return "reject.command.malformed";
      return Object.freeze({ kind: "turnBuilding", x, y, turn });
    }
    case "demolishArea": {
      const x0 = raw["x0"];
      const y0 = raw["y0"];
      const x1 = raw["x1"];
      const y1 = raw["y1"];
      if (!isInt32(x0) || !isInt32(y0) || !isInt32(x1) || !isInt32(y1)) return "reject.command.malformed";
      // Left out it is what it was before there were monuments: old logs stay the same.
      const monument = raw["monument"];
      if (monument === undefined) return Object.freeze({ kind: "demolishArea", x0, y0, x1, y1 });
      return monument === true ? Object.freeze({ kind: "demolishArea", x0, y0, x1, y1, monument }) : "reject.command.malformed";
    }
    case "placePlot":
    case "placeLots": {
      const building = raw["building"];
      const x0 = raw["x0"];
      const y0 = raw["y0"];
      const x1 = raw["x1"];
      const y1 = raw["y1"];
      if (typeof building !== "string" || !isInt32(x0) || !isInt32(y0) || !isInt32(x1) || !isInt32(y1)) return "reject.command.malformed";
      return raw["kind"] === "placePlot"
        ? Object.freeze({ kind: "placePlot", building, x0, y0, x1, y1 })
        : Object.freeze({ kind: "placeLots", building, x0, y0, x1, y1 });
    }
    case "setPlotCrop": {
      const x = raw["x"];
      const y = raw["y"];
      const good = raw["good"];
      if (!isInt32(x) || !isInt32(y) || typeof good !== "string") return "reject.command.malformed";
      return Object.freeze({ kind: "setPlotCrop", x, y, good });
    }
    case "setRecipe": {
      const x = raw["x"];
      const y = raw["y"];
      const recipe = raw["recipe"];
      if (!isInt32(x) || !isInt32(y) || !isInt32(recipe)) return "reject.command.malformed";
      return Object.freeze({ kind: "setRecipe", x, y, recipe });
    }
    case "setLodge": {
      const x = raw["x"];
      const y = raw["y"];
      const trades = raw["trades"];
      const fieldsFirst = raw["fieldsFirst"];
      if (!isInt32(x) || !isInt32(y) || !Array.isArray(trades) || typeof fieldsFirst !== "boolean") return "reject.command.malformed";
      const copy: Trade[] = [];
      for (let i = 0; i < trades.length; i++) {
        const trade = TRADES.indexOf(trades[i] as Trade);
        if (trade < 0) return "reject.command.malformed";
        copy.push(TRADES[trade] as Trade);
      }
      return Object.freeze({ kind: "setLodge", x, y, trades: Object.freeze(copy), fieldsFirst });
    }
    case "pauseSite": {
      const x = raw["x"];
      const y = raw["y"];
      const paused = raw["paused"];
      if (!isInt32(x) || !isInt32(y) || typeof paused !== "boolean") return "reject.command.malformed";
      return Object.freeze({ kind: "pauseSite", x, y, paused });
    }
    case "setReserve": {
      const { x, y, units } = raw;
      if (!isInt32(x) || !isInt32(y) || !isInt32(units)) return "reject.command.malformed";
      return Object.freeze({ kind: "setReserve", x, y, units });
    }
    case "setLeaves": {
      const { x, y, units } = raw;
      if (!isInt32(x) || !isInt32(y) || !isInt32(units)) return "reject.command.malformed";
      return Object.freeze({ kind: "setLeaves", x, y, units });
    }
    case "openReserves": {
      const { open } = raw;
      return typeof open === "boolean" ? Object.freeze({ kind: "openReserves", open }) : "reject.command.malformed";
    }
    case "setSiltFirst": {
      const { fields } = raw;
      return typeof fields === "boolean" ? Object.freeze({ kind: "setSiltFirst", fields }) : "reject.command.malformed";
    }
    case "setPlotSilt": {
      const { x, y, spread } = raw;
      if (!isInt32(x) || !isInt32(y) || typeof spread !== "boolean") return "reject.command.malformed";
      return Object.freeze({ kind: "setPlotSilt", x, y, spread });
    }
    case "undoLastPlacement":
      return Object.freeze({ kind: "undoLastPlacement" });
    case "rebuild": {
      const x = raw["x"];
      const y = raw["y"];
      if (!isInt32(x) || !isInt32(y)) return "reject.command.malformed";
      return Object.freeze({ kind: "rebuild", x, y });
    }
    case "continueMission": {
      const choice = raw["choice"];
      if (choice !== "stayAndGovern" && choice !== "moveOn") return "reject.command.malformed";
      return Object.freeze({ kind: "continueMission", choice });
    }
    case "answerQuestion": {
      const take = raw["take"];
      if (typeof take !== "boolean") return "reject.command.malformed";
      return Object.freeze({ kind: "answerQuestion", take });
    }
    case "setTaxStep":
    case "setWageStep": {
      const step = raw["step"];
      if (!isInt32(step)) return "reject.command.malformed";
      return raw["kind"] === "setTaxStep" ? Object.freeze({ kind: "setTaxStep", step }) : Object.freeze({ kind: "setWageStep", step });
    }
    case "setSectorOrder": {
      const order = raw["order"];
      if (!Array.isArray(order)) return "reject.command.malformed";
      const copy: string[] = [];
      for (let i = 0; i < order.length; i++) {
        const id: unknown = order[i];
        if (typeof id !== "string") return "reject.command.malformed";
        copy.push(id);
      }
      return Object.freeze({ kind: "setSectorOrder", order: Object.freeze(copy) });
    }
    case "switchSector": {
      const sector = raw["sector"];
      const on = raw["on"];
      if (typeof sector !== "string" || typeof on !== "boolean") return "reject.command.malformed";
      return Object.freeze({ kind: "switchSector", sector, on });
    }
    case "setOffering": {
      const keeper = raw["keeper"];
      const on = raw["on"];
      if (typeof keeper !== "string" || typeof on !== "boolean") return "reject.command.malformed";
      return Object.freeze({ kind: "setOffering", keeper, on });
    }
    case "holdFeast": {
      const keeper = raw["keeper"];
      if (typeof keeper !== "string") return "reject.command.malformed";
      const great = raw["great"];
      if (great !== undefined && typeof great !== "boolean") return "reject.command.malformed";
      return Object.freeze(great === true ? { kind: "holdFeast", keeper, great } : { kind: "holdFeast", keeper });
    }
    case "switchBuilding": {
      const x = raw["x"];
      const y = raw["y"];
      const on = raw["on"];
      if (!isInt32(x) || !isInt32(y) || typeof on !== "boolean") return "reject.command.malformed";
      return Object.freeze({ kind: "switchBuilding", x, y, on });
    }
    case "setGoodPolicy": {
      const x = raw["x"];
      const y = raw["y"];
      const good = raw["good"];
      const policy = raw["policy"];
      const limit = raw["limit"];
      if (!isInt32(x) || !isInt32(y) || typeof good !== "string") return "reject.command.malformed";
      if (policy !== "take" && policy !== "refuse" && policy !== "limit" && policy !== "empty") return "reject.command.malformed";
      if (policy === "limit" && !isInt32(limit)) return "reject.command.malformed";
      return Object.freeze({ kind: "setGoodPolicy", x, y, good, policy, limit: policy === "limit" ? (limit as number) : 0 });
    }
    case "openRoute": {
      const partner = raw["partner"];
      return typeof partner === "string" ? Object.freeze({ kind: "openRoute", partner }) : "reject.command.malformed";
    }
    case "setTradePolicy": {
      const { good, policy, units = 0 } = raw;
      if (typeof good !== "string" || !TRADE_POLICIES.includes(policy as TradePolicy) || !isInt32(units) || units < 0) return "reject.command.malformed";
      return Object.freeze({ kind: "setTradePolicy", good, policy: policy as TradePolicy, units });
    }
    case "answerRequest": {
      const take = raw["take"];
      return typeof take === "boolean" ? Object.freeze({ kind: "answerRequest", take }) : "reject.command.malformed";
    }
    case "sendRequest": {
      const units = raw["units"] ?? 0;
      return isInt32(units) && units >= 0 ? Object.freeze({ kind: "sendRequest", units }) : "reject.command.malformed";
    }
    case "answerWareOrder": {
      const answer = raw["answer"];
      if (answer !== "all" && answer !== "half" && answer !== "none") return "reject.command.malformed";
      return Object.freeze({ kind: "answerWareOrder", answer });
    }
    case "sendWareOrder": {
      const good = raw["good"] ?? "";
      const units = raw["units"] ?? 0;
      if (typeof good !== "string" || !isInt32(units) || units < 0) return "reject.command.malformed";
      return Object.freeze({ kind: "sendWareOrder", good, units });
    }
    case "tradeWithVisitors": {
      const sell = tradeLines(raw["sell"], "good");
      const buy = tradeLines(raw["buy"], "ware");
      if (sell === null || buy === null) return "reject.command.malformed";
      return Object.freeze({
        kind: "tradeWithVisitors",
        sell: Object.freeze(sell.map(({ id, units }) => Object.freeze({ good: id, units }))), buy: Object.freeze(buy.map(({ id, units }) => Object.freeze({ ware: id, units }))),
      });
    }
    case "answerGuests": {
      const choice = raw["choice"];
      return choice === 0 || choice === 1 ? Object.freeze({ kind: "answerGuests", choice }) : "reject.command.malformed";
    }
    case "admitVisitors": {
      const from = raw["from"];
      return typeof from === "string" ? Object.freeze({ kind: "admitVisitors", from }) : "reject.command.malformed";
    }
    case "letVisitorsBuy":
      return Object.freeze({ kind: "letVisitorsBuy" });
    case "raiseFamilies":
      return Object.freeze({ kind: "raiseFamilies" });
    case "nameFirstChild": {
      const choice = raw["choice"];
      return isInt32(choice) && choice >= 0 && choice <= 3 ? Object.freeze({ kind: "nameFirstChild", choice }) : "reject.command.malformed";
    }
    case "devGrantFunds": {
      const amount = raw["amount"];
      if (!isInt32(amount)) return "reject.command.malformed";
      return Object.freeze({ kind: "devGrantFunds", amount });
    }
    case "devSetNextFlood": {
      const strength = raw["strength"];
      if (typeof strength !== "string") return "reject.command.malformed";
      return Object.freeze({ kind: "devSetNextFlood", strength });
    }
    case "devFillStorage": {
      const x = raw["x"];
      const y = raw["y"];
      const good = raw["good"];
      if (!isInt32(x) || !isInt32(y) || typeof good !== "string") return "reject.command.malformed";
      return Object.freeze({ kind: "devFillStorage", x, y, good });
    }
    case "devFastForward": {
      const days = raw["days"];
      if (!isInt32(days)) return "reject.command.malformed";
      return Object.freeze({ kind: "devFastForward", days });
    }
    default:
      return typeof raw["kind"] === "string" ? "reject.command.unknownKind" : "reject.command.malformed";
  }
}
