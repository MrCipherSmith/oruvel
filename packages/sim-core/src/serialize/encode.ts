// state -> SaveDoc of the current version. Copies every array, so the document stays
// valid after the simulation moves on.
import type { ContentDb } from "@rc/content";
import { BUILDING_COLUMN_NAMES } from "../entities/buildings";
import type { SlotStore } from "../entities/stores";
import { packPaths, packWide } from "../entities/tables";
import { WALKER_COLUMN_NAMES } from "../entities/walkers";
import { GRID_LAYER_NAMES } from "../grid/grid";
import type { IntArray } from "../kernel/hash";
import { PATH_QUEUE_COLUMN_NAMES } from "../routing/queue";
import { floodStrengthIds } from "../systems/flood/params";
import { BOOK_FIELDS } from "../systems/goods/book";
import { ANNAL_FIELDS } from "../systems/mission/annals";
import { GOAL_KINDS, LEDGER_LINES } from "../systems/mission/mission";
import { QUESTION_KINDS } from "../systems/mission/question";
import { STEP_KINDS } from "../systems/mission/steps";
import { encodeGuests } from "../systems/mission/guest-state";
import { encodeFamilies } from "../systems/families/family-state";
import { encodeWorks } from "../systems/works/works-state";
import { encodeKeepers } from "../systems/keepers/keeper-state";
import { encodeTrade } from "../systems/trade/trade-state";
import { encodeValley } from "../systems/mission/valley-state";
import { encodeVisitors } from "../systems/mission/visitor-state";
import { RNG_STREAMS } from "../kernel/rng";
import type { SimState } from "../kernel/state";
import { SAVE_VERSION } from "./savedoc";
import type { ArrayTable, SaveDoc } from "./savedoc";

function encodeStore(store: SlotStore, columnNames: readonly string[]): { slots: number; columns: ArrayTable } {
  const bag = store as unknown as Record<string, IntArray>;
  const columns: ArrayTable = {};
  for (let c = 0; c < columnNames.length; c++) {
    const name = columnNames[c] as string;
    columns[name] = (bag[name] as IntArray).slice(0, store.highWater);
  }
  return { slots: store.highWater, columns };
}

export function encodeState(state: SimState, content: ContentDb): SaveDoc {
  const layers: ArrayTable = {};
  for (let i = 0; i < GRID_LAYER_NAMES.length; i++) {
    const name = GRID_LAYER_NAMES[i] as (typeof GRID_LAYER_NAMES)[number];
    layers[name] = state.grid.layers[name].slice();
  }
  const queueColumns: ArrayTable = {};
  for (let c = 0; c < PATH_QUEUE_COLUMN_NAMES.length; c++) {
    const name = PATH_QUEUE_COLUMN_NAMES[c] as (typeof PATH_QUEUE_COLUMN_NAMES)[number];
    queueColumns[name] = state.pathQueue[name].slice(0, state.pathQueue.count);
  }
  return {
    saveVersion: SAVE_VERSION,
    contentVersion: content.dataVersion,
    mapId: state.mapId,
    missionId: state.missionId,
    idTables: {
      terrain: content.terrain.map((k) => k.id),
      roads: content.roads.map((k) => k.id),
      buildings: content.buildings.map((k) => k.id),
      walkers: content.walkers.kinds.map((k) => k.id),
      rngStreams: [...RNG_STREAMS],
      // A city that never had a flood (empty weights) names no strengths.
      floodStrengths: state.floodWeights.length === 0 ? [] : floodStrengthIds(content),
      goods: content.goods.map((k) => k.id),
      services: content.services.map((k) => k.id),
      resources: [...state.resourceIds],
      ledgerLines: [...LEDGER_LINES],
      goalKinds: [...GOAL_KINDS],
      stepKinds: [...STEP_KINDS],
      questionKinds: [...QUESTION_KINDS],
      annalFields: [...ANNAL_FIELDS],
      bookFields: [...BOOK_FIELDS],
      sectors: content.labour.sectors.map((k) => k.id),
      strands: (content.strands?.strands ?? []).map((k) => k.id),
      knots: (content.strands?.knots ?? []).map((k) => k.id),
    },
    grid: { width: state.grid.width, height: state.grid.height, layers },
    buildings: encodeStore(state.buildings, BUILDING_COLUMN_NAMES),
    walkers: encodeStore(state.walkers, WALKER_COLUMN_NAMES),
    city: {
      seed: state.seed,
      tick: state.tick,
      seqInTick: state.seqInTick,
      floodStrength: state.floodStrength,
      floodNextPlusOne: state.floodNextPlusOne,
      floodForecastPlusOne: state.floodForecastPlusOne,
      lowWaterLevel: state.lowWaterLevel,
      sandbox: state.sandbox,
      funds: state.funds,
      maxTierPlusOne: state.maxTierPlusOne,
      entryPlusOne: state.entryPlusOne,
      exitPlusOne: state.exitPlusOne,
      migrantsDue: state.migrantsDue,
      undoKind: state.undoKind,
      undoRefund: state.undoRefund,
      undoUsed: state.undoUsed,
      floodPresetPlusOne: state.floodPresetPlusOne,
      startTick: state.startTick,
      startFunds: state.startFunds,
      councilPaysWages: state.councilPaysWages,
      missionLimits: state.missionLimits,
      missionStatus: state.missionStatus,
      wonTickPlusOne: state.wonTickPlusOne,
      goalsMet: state.goalsMet,
      devCommandsUsed: state.devCommandsUsed,
      yearlyAllowance: state.yearlyAllowance,
      lowFunds: state.lowFunds,
      rescueGiftSent: state.rescueGiftSent,
      councilGrainDue: state.councilGrainDue,
      debtLimit: state.debtLimit,
      debtSelective: state.debtSelective,
      rescueGift: state.rescueGift,
      councilStepsPaid: state.councilStepsPaid,
      fireFreeDays: state.fireFreeDays,
      townStood: state.townStood,
      famineMonths: state.famineMonths,
      thirstMonths: state.thirstMonths,
      fewMonths: state.fewMonths,
      lowHealthMonths: state.lowHealthMonths,
      discontentMonths: state.discontentMonths,
      questionFromYear: state.questionFromYear,
      questionAskDays: state.questionAskDays,
      questionAnswerDays: state.questionAnswerDays,
      questionYear: state.questionYear,
      questionStage: state.questionStage,
      questionRowPlusOne: state.questionRowPlusOne,
      questionTarget: state.questionTarget,
      questionSinceDay: state.questionSinceDay,
      questionAnswerBy: state.questionAnswerBy,
      questionLastDay: state.questionLastDay,
      questionBroken: state.questionBroken,
      questionsMet: state.questionsMet,
      questionsMissed: state.questionsMissed,
      questionsDeclined: state.questionsDeclined,
      townRules: state.townRules,
      taxStep: state.taxStep,
      wageStep: state.wageStep,
      maxFamilies: state.maxFamilies,
      fullStoreYear: state.fullStoreYear,
      orderNext: state.orderNext,
      orderStage: state.orderStage,
      orderAsked: state.orderAsked,
      orderTaken: state.orderTaken,
      orderSent: state.orderSent,
      orderValue: state.orderValue,
      orderLastDay: state.orderLastDay,
      waveFamilies: state.waveFamilies,
      waveAtResidents: state.waveAtResidents,
      waveLeadMonths: state.waveLeadMonths,
      waveStage: state.waveStage,
      waveDay: state.waveDay,
      ledgerThisYear: state.ledgerThisYear.slice(),
      ledgerLastYear: state.ledgerLastYear.slice(),
      allowedBuildings: state.allowedBuildings.slice(),
      allowedRoads: state.allowedRoads.slice(),
      debtKinds: state.debtKinds.slice(),
      sectorOrder: state.sectorOrder.slice(),
      sectorsOff: state.sectorsOff.slice(),
      goals: state.goals.slice(),
      councilSteps: state.councilSteps.slice(),
      councilQuestions: state.councilQuestions.slice(),
      questionsAsked: state.questionsAsked.slice(),
      annals: state.annals.slice(),
      annalNow: state.annalNow.slice(),
      bookNow: state.bookNow.slice(),
      bookLast: state.bookLast.slice(),
      knotsOn: state.knotsOn.slice(),
      knotsTied: state.knotsTied.slice(),
      knotMonths: state.knotMonths.slice(),
      orderTerms: state.orderTerms.slice(),
      orderGoods: state.orderGoods.slice(),
      undoPieces: state.undoPieces.slice(),
      freshRoads: state.freshRoads.slice(),
      floodWeights: state.floodWeights.slice(),
      rng: state.rng.slice(),
    },
    pathQueue: { count: state.pathQueue.count, columns: queueColumns },
    stores: {
      stock: packWide(state.stock, state.buildings.highWater),
      policy: packWide(state.policy, state.buildings.highWater),
      serviceUntil: packWide(state.serviceUntil, state.buildings.highWater),
      routes: packPaths(state.routes, state.walkers.highWater, state.grid.width),
      traces: packPaths(state.traces, state.buildings.highWater, state.grid.width),
    },
    systems: { visitors: encodeVisitors(state.visitors), guests: encodeGuests(state.guests), keepers: encodeKeepers(content, state.keepers, state.keepersComing), families: encodeFamilies(state.families, state.buildings.highWater), works: encodeWorks(state.works, state.buildings.highWater), valley: encodeValley(content, state.valley), trade: encodeTrade(content, state.trade) },
    pendingCommands: state.queue.map((entry) => entry.command),
  };
}
