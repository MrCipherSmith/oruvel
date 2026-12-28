// The canonical walk over the state for hashing. It visits exactly the fields that
// `encode.ts` writes into a SaveDoc, in the same order and from the same lists
// (CITY_SCALAR_NAMES, the undo pieces, the fresh road tiles, flood weights, the two ledger years, the
// mission's allowed kinds, the order and the switches of the sectors, goals, paid steps and questions, the annals, the book of goods, the knots, the terms of the order, the visitors, the guests, the Keepers, the families, the works, what is owed to the valley, RNG words, GRID_LAYER_NAMES,
// *_COLUMN_NAMES, the pending commands, the path queue, the side stores: goods held, policies, service
// timers, routes, traces), so
// "the hash of the state" and "the hash of the canonical serialisation" are the same
// thing, without building a document on every call. Entity columns are hashed over
// [0, highWater) only: allocated capacity is not state. Derived grid layers (`flood`,
// `desirability`, `region`) and scratch layers are not visited: they are not state.
import type { Command } from "../api/commands";
import { BUILDING_COLUMN_NAMES } from "../entities/buildings";
import type { SlotStore } from "../entities/stores";
import { hashLists, hashWide } from "../entities/tables";
import { WALKER_COLUMN_NAMES } from "../entities/walkers";
import { GRID_LAYER_NAMES } from "../grid/grid";
import { hashArray, hashFinish, hashInit, hashInt, hashString } from "../kernel/hash";
import type { IntArray } from "../kernel/hash";
import { CITY_SCALAR_NAMES } from "../kernel/state";
import { PATH_QUEUE_COLUMN_NAMES } from "../routing/queue";
import type { SimState } from "../kernel/state";
import { hashGuests } from "../systems/mission/guest-state";
import { hashFamilies } from "../systems/families/family-state";
import { hashWorks } from "../systems/works/works-state";
import { hashKeepers } from "../systems/keepers/keeper-state";
import { hashTrade } from "../systems/trade/trade-state";
import { hashValley } from "../systems/mission/valley-state";
import { hashVisitors } from "../systems/mission/visitor-state";

function hashStore(h: number, store: SlotStore, columnNames: readonly string[]): number {
  h = hashInt(h, store.highWater);
  const bag = store as unknown as Record<string, IntArray>;
  for (let c = 0; c < columnNames.length; c++) {
    h = hashArray(h, bag[columnNames[c] as string] as IntArray, store.highWater);
  }
  return h;
}

/** Feeds one command field by field in a fixed order (never by walking object keys). */
export function hashCommand(h: number, command: Command): number {
  h = hashString(h, command.kind);
  switch (command.kind) {
    case "placeRoad": {
      h = hashString(h, command.road);
      h = hashInt(h, command.path.length);
      for (let i = 0; i < command.path.length; i++) h = hashInt(h, command.path[i] as number);
      return h;
    }
    case "placeBuilding":
      h = hashString(h, command.building);
      h = hashInt(h, command.x);
      h = hashInt(h, command.y);
      return command.turn === undefined ? h : hashInt(h, command.turn);
    case "turnBuilding":
      h = hashInt(h, command.x);
      h = hashInt(h, command.y);
      return hashInt(h, command.turn);
    case "demolishArea":
      h = hashInt(h, command.x0);
      h = hashInt(h, command.y0);
      h = hashInt(h, command.x1);
      h = hashInt(h, command.y1);
      return command.monument === undefined ? h : hashInt(h, 1);
    case "placePlot":
    case "placeLots":
      h = hashString(h, command.building);
      h = hashInt(h, command.x0);
      h = hashInt(h, command.y0);
      h = hashInt(h, command.x1);
      return hashInt(h, command.y1);
    case "undoLastPlacement":
      return h;
    case "rebuild":
      h = hashInt(h, command.x);
      return hashInt(h, command.y);
    case "continueMission":
      return hashString(h, command.choice);
    case "answerQuestion":
      return hashInt(h, command.take ? 1 : 0);
    case "setTaxStep":
    case "setWageStep":
      return hashInt(h, command.step);
    case "setSectorOrder":
      h = hashInt(h, command.order.length);
      for (let i = 0; i < command.order.length; i++) h = hashString(h, command.order[i] as string);
      return h;
    case "switchSector":
      h = hashString(h, command.sector);
      return hashInt(h, command.on ? 1 : 0);
    case "setOffering":
      h = hashString(h, command.keeper);
      return hashInt(h, command.on ? 1 : 0);
    case "holdFeast":
      h = hashString(h, command.keeper);
      return command.great === true ? hashInt(h, 1) : h;
    case "switchBuilding":
      h = hashInt(h, command.x);
      h = hashInt(h, command.y);
      return hashInt(h, command.on ? 1 : 0);
    case "setGoodPolicy":
      h = hashInt(h, command.x);
      h = hashInt(h, command.y);
      h = hashString(h, command.good);
      h = hashString(h, command.policy);
      return hashInt(h, command.limit);
    case "answerWareOrder":
      return hashString(h, command.answer);
    case "answerRequest":
      return hashInt(h, command.take ? 1 : 0);
    case "openRoute":
      return hashString(h, command.partner);
    case "setTradePolicy":
      return hashInt(hashString(hashString(h, command.good), command.policy), command.units);
    case "sendRequest":
      return hashInt(h, command.units);
    case "sendWareOrder":
      h = hashString(h, command.good);
      return hashInt(h, command.units);
    case "tradeWithVisitors":
      h = hashInt(h, command.sell.length);
      for (let i = 0; i < command.sell.length; i++) h = hashInt(hashString(h, command.sell[i]?.good ?? ""), command.sell[i]?.units ?? 0);
      h = hashInt(h, command.buy.length);
      for (let i = 0; i < command.buy.length; i++) h = hashInt(hashString(h, command.buy[i]?.ware ?? ""), command.buy[i]?.units ?? 0);
      return h;
    case "admitVisitors":
      return hashString(h, command.from);
    case "letVisitorsBuy":
    case "raiseFamilies":
      return h;
    case "answerGuests":
    case "nameFirstChild":
      return hashInt(h, command.choice);
    case "setPlotCrop":
      return hashString(hashInt(hashInt(h, command.x), command.y), command.good);
    case "setRecipe":
      return hashInt(hashInt(hashInt(h, command.x), command.y), command.recipe);
    case "setLodge":
      h = hashInt(hashInt(hashInt(h, command.x), command.y), command.trades.length);
      for (let i = 0; i < command.trades.length; i++) h = hashString(h, command.trades[i] as string);
      return hashInt(h, command.fieldsFirst ? 1 : 0);
    case "pauseSite":
      return hashInt(hashInt(hashInt(h, command.x), command.y), command.paused ? 1 : 0);
    case "setReserve":
    case "setLeaves":
      return hashInt(hashInt(hashInt(h, command.x), command.y), command.units);
    case "openReserves":
      return hashInt(h, command.open ? 1 : 0);
    case "setSiltFirst":
      return hashInt(h, command.fields ? 1 : 0);
    case "setPlotSilt":
      return hashInt(hashInt(hashInt(h, command.x), command.y), command.spread ? 1 : 0);
    case "devGrantFunds":
      return hashInt(h, command.amount);
    case "devSetNextFlood":
      return hashString(h, command.strength);
    case "devFillStorage":
      h = hashInt(h, command.x);
      h = hashInt(h, command.y);
      return hashString(h, command.good);
    case "devFastForward":
      return hashInt(h, command.days);
  }
}

/** Lines of the ledger every town hashes. A line added later counts only where something stands on it, so that other towns keep their hash. */
const LEDGER_ALWAYS = 10;

function hashLedger(h: number, lines: Int32Array): number {
  h = hashArray(h, lines, LEDGER_ALWAYS);
  for (let i = LEDGER_ALWAYS; i < lines.length; i++) if (lines[i] !== 0) h = hashInt(hashInt(h, i), lines[i] as number);
  return h;
}

/** 32-bit hash of the canonical state, as an unsigned integer. */
export function hashState(state: SimState): number {
  let h = hashInit();
  for (let i = 0; i < CITY_SCALAR_NAMES.length; i++) {
    h = hashInt(h, state[CITY_SCALAR_NAMES[i] as (typeof CITY_SCALAR_NAMES)[number]]);
  }
  h = hashInt(h, state.undoPieces.length);
  h = hashArray(h, state.undoPieces, state.undoPieces.length);
  h = hashInt(h, state.freshRoads.length);
  h = hashArray(h, state.freshRoads, state.freshRoads.length);
  h = hashArray(h, state.floodWeights, state.floodWeights.length);
  h = hashLedger(h, state.ledgerThisYear);
  h = hashLedger(h, state.ledgerLastYear);
  h = hashArray(h, state.allowedBuildings, state.allowedBuildings.length);
  h = hashArray(h, state.allowedRoads, state.allowedRoads.length);
  h = hashArray(h, state.debtKinds, state.debtKinds.length);
  h = hashArray(h, state.sectorOrder, state.sectorOrder.length);
  h = hashArray(h, state.sectorsOff, state.sectorsOff.length);
  h = hashInt(h, state.goals.length);
  h = hashArray(h, state.goals, state.goals.length);
  h = hashInt(h, state.councilSteps.length);
  h = hashArray(h, state.councilSteps, state.councilSteps.length);
  h = hashInt(h, state.councilQuestions.length);
  h = hashArray(h, state.councilQuestions, state.councilQuestions.length);
  h = hashArray(h, state.questionsAsked, state.questionsAsked.length);
  h = hashInt(h, state.annals.length);
  h = hashArray(h, state.annals, state.annals.length);
  h = hashArray(h, state.annalNow, state.annalNow.length);
  h = hashArray(h, state.bookNow, state.bookNow.length);
  h = hashArray(h, state.bookLast, state.bookLast.length);
  h = hashArray(h, state.knotsOn, state.knotsOn.length);
  h = hashArray(h, state.knotsTied, state.knotsTied.length);
  h = hashArray(h, state.knotMonths, state.knotMonths.length);
  h = hashInt(h, state.orderTerms.length);
  h = hashArray(h, state.orderTerms, state.orderTerms.length);
  h = hashArray(h, state.orderGoods, state.orderGoods.length);
  h = hashKeepers(hashGuests(hashVisitors(h, state.visitors), state.guests), state.keepers, state.keepersComing);
  h = hashFamilies(h, state.families, state.buildings.highWater);
  h = hashWorks(h, state.works, state.buildings.highWater);
  h = hashTrade(hashValley(h, state.valley), state.trade);
  h = hashArray(h, state.rng, state.rng.length);
  h = hashInt(h, state.grid.width);
  h = hashInt(h, state.grid.height);
  const tiles = state.grid.width * state.grid.height;
  for (let i = 0; i < GRID_LAYER_NAMES.length; i++) {
    h = hashArray(h, state.grid.layers[GRID_LAYER_NAMES[i] as (typeof GRID_LAYER_NAMES)[number]], tiles);
  }
  h = hashStore(h, state.buildings, BUILDING_COLUMN_NAMES);
  h = hashStore(h, state.walkers, WALKER_COLUMN_NAMES);
  h = hashInt(h, state.queue.length);
  for (let i = 0; i < state.queue.length; i++) {
    const entry = state.queue[i];
    if (entry !== undefined) h = hashCommand(h, entry.command);
  }
  h = hashInt(h, state.pathQueue.count);
  for (let c = 0; c < PATH_QUEUE_COLUMN_NAMES.length; c++) {
    h = hashArray(h, state.pathQueue[PATH_QUEUE_COLUMN_NAMES[c] as (typeof PATH_QUEUE_COLUMN_NAMES)[number]], state.pathQueue.count);
  }
  h = hashWide(h, state.stock, state.buildings.highWater);
  h = hashWide(h, state.policy, state.buildings.highWater);
  h = hashWide(h, state.serviceUntil, state.buildings.highWater);
  h = hashLists(h, state.routes, state.walkers.highWater);
  h = hashLists(h, state.traces, state.buildings.highWater);
  return hashFinish(h);
}
