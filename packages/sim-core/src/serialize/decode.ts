// SaveDoc of the current version -> state. Nothing in the document is trusted: shapes,
// sizes, ids and cross-references are checked, and stored content indices are remapped to
// the current content through the id tables (SAV-M2). Every failure is a SimLoadError
// with a text-key code. Older versions are migrated by the save package before this runs
// (packages/save/src/migrations).
import type { ContentDb } from "@rc/content";
import { normalizeCommand } from "../api/commands";
import { BUILDING_COLUMN_NAMES, RUIN_REBUILT, RUIN_RUBBLE, createBuildingStore, swapsSides } from "../entities/buildings";
import { MAX_SLOTS, NO_ENTITY, idOfSlot, recountSlots, resolveId } from "../entities/stores";
import type { SlotStore } from "../entities/stores";
import { createLists, createWide, listAt, listLength, unpackPaths } from "../entities/tables";
import type { SlotLists } from "../entities/tables";
import { WALKER_COLUMN_NAMES, createWalkerStore } from "../entities/walkers";
import { GRID_LAYER_NAMES, MAX_MAP_SIDE, createGrid } from "../grid/grid";
import { INITIAL_STORE_CAPACITY } from "../kernel/context";
import { SimLoadError } from "../kernel/errors";
import type { IntArray } from "../kernel/hash";
import { MAX_PATH_REQUESTS, PATH_QUEUE_COLUMN_NAMES, createPathQueue, pathQueueInOrder } from "../routing/queue";
import { MODE_LAND } from "../routing/route";
import { startFlood } from "../systems/flood/flood";
import { floodRulesFor } from "../systems/flood/params";
import type { FloodStrengthDef } from "../systems/flood/params";
import { BOOK_FIELDS } from "../systems/goods/book";
import { ANNAL_FIELDS, ANNAL_WIDTH } from "../systems/mission/annals";
import { GOAL_FIELDS, GOAL_KINDS, LEDGER_LINES, MAX_COUNCIL_GRAIN, MAX_GOALS, MISSION_LOST, MISSION_PLAYING, MISSION_STATUSES } from "../systems/mission/mission";
import {
  MAX_QUESTIONS, QUESTION_FIELDS, QUESTION_KINDS, QUESTION_NONE, QUESTION_SUBJECT, QUESTION_TAKEN, questionRowsFit,
} from "../systems/mission/question";
import { ORDER_NONE, ORDER_TAKEN, orderTermsFit } from "../systems/mission/order";
import { decodeGuests } from "../systems/mission/guest-state";
import { decodeFamilies } from "../systems/families/family-state";
import { decodeWorks } from "../systems/works/works-state";
import { decodeTrade } from "../systems/trade/trade-state";
import { decodeValley } from "../systems/mission/valley-state";
import { decodeComing, decodeKeepers } from "../systems/keepers/keeper-state";
import { decodeVisitors } from "../systems/mission/visitor-state";
import { WAVE_ANNOUNCED, WAVE_OVER, WAVE_WAITING } from "../systems/mission/wave";
import { MAX_STEPS, STEP_FIELDS, STEP_KINDS } from "../systems/mission/steps";
import { RNG_STREAMS, RNG_WORDS_PER_STREAM, createRngState } from "../kernel/rng";
import type { QueuedCommand, SimState } from "../kernel/state";
import { SAVE_VERSION } from "./savedoc";
import type { SaveDoc } from "./savedoc";

function bad(detail: string): never {
  throw new SimLoadError("load.badShape", detail);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function requireInt(value: unknown, min: number, max: number, what: string): number {
  if (typeof value !== "number" || (value | 0) !== value || value < min || value > max) bad(what);
  return value as number;
}

function requireStrings(value: unknown, what: string): string[] {
  if (!Array.isArray(value)) bad(what);
  const list = value as unknown[];
  for (let i = 0; i < list.length; i++) if (typeof list[i] !== "string") bad(what);
  return list as string[];
}

/** For each index of a saved id table, the index of the same id in the current table, or -1. */
function remapTable(saved: readonly string[], current: readonly { readonly id: string }[]): Int32Array {
  const map = new Int32Array(saved.length).fill(-1);
  for (let i = 0; i < saved.length; i++) {
    for (let j = 0; j < current.length; j++) {
      if ((current[j] as { id: string }).id === saved[i]) {
        map[i] = j;
        break;
      }
    }
  }
  return map;
}

function remapped(map: Int32Array, saved: readonly string[], index: number, table: string): number {
  const current = index < map.length ? (map[index] as number) : -1;
  if (current < 0) {
    throw new SimLoadError("load.unknownContentId", `${table} "${String(saved[index])}" (index ${String(index)})`);
  }
  return current;
}

/** Copies saved columns into a fresh store after checking names, array types and lengths. */
function fillStore(store: SlotStore, columnNames: readonly string[], section: unknown, what: string): void {
  if (!isObject(section) || !isObject(section["columns"])) bad(what);
  const slots = requireInt(section["slots"], 0, MAX_SLOTS, `${what}.slots`);
  const saved = section["columns"] as Record<string, unknown>;
  const bag = store as unknown as Record<string, IntArray>;
  for (let c = 0; c < columnNames.length; c++) {
    const name = columnNames[c] as string;
    const target = bag[name] as IntArray;
    const source = saved[name];
    if (!(source instanceof (target.constructor as new () => IntArray)) || source.constructor !== target.constructor) {
      bad(`${what}.columns.${name}`);
    }
    if ((source as IntArray).length !== slots) bad(`${what}.columns.${name} length`);
    target.set(source as IntArray);
  }
  store.highWater = slots;
  // A free slot must read zero in every column except its generation.
  for (let i = 0; i < slots; i++) {
    const alive = store.alive[i] as number;
    if (alive > 1) bad(`${what}.columns.alive`);
    if (alive === 1) continue;
    const generation = store.gen[i] as number;
    for (let c = 0; c < columnNames.length; c++) (bag[columnNames[c] as string] as IntArray)[i] = 0;
    store.gen[i] = generation;
  }
  recountSlots(store);
}

/** Reads one section of saved paths for `keys` slots into lists allocated for `capacity` slots. */
function readPaths(section: unknown, keys: number, capacity: number, width: number, what: string): SlotLists {
  if (!isObject(section) || !(section["keys"] instanceof Int32Array) || !(section["sizes"] instanceof Int32Array) || !(section["bytes"] instanceof Uint8Array)) bad(what);
  const lists = createLists(capacity);
  const saved = section as { keys: Int32Array; sizes: Int32Array; bytes: Uint8Array };
  if (!unpackPaths(lists, saved, keys, width)) bad(`${what} items`);
  return lists;
}

/**
 * Checks one section of saved cells and returns its three arrays: `width` cells per slot
 * as the save has them, cells of live slots only, in ascending order, none zero.
 */
function readCells<T extends Uint16Array | Int32Array>(
  section: unknown, make: new (n: number) => T, width: number, store: SlotStore, what: string,
): { slots: Int32Array; columns: Uint8Array; values: T } {
  if (!isObject(section) || section["width"] !== width || !(section["slots"] instanceof Int32Array) || !(section["columns"] instanceof Uint8Array)
    || !(section["values"] instanceof make)) bad(what);
  const cells = section as { slots: Int32Array; columns: Uint8Array; values: T };
  if (cells.slots.length !== cells.columns.length || cells.slots.length !== cells.values.length) bad(`${what} lengths`);
  let previous = -1;
  for (let i = 0; i < cells.slots.length; i++) {
    const slot = cells.slots[i] as number;
    const column = cells.columns[i] as number;
    const at = slot * width + column;
    if (slot < 0 || slot >= store.highWater || column >= width || at <= previous || cells.values[i] === 0) bad(`${what} cells`);
    if (store.alive[slot] !== 1) throw new SimLoadError("load.inconsistent", `${what}: free slot ${String(slot)} holds a value`);
    previous = at;
  }
  return cells;
}

function capacityFor(section: unknown): number {
  const slots = isObject(section) && typeof section["slots"] === "number" ? section["slots"] : 0;
  let capacity = INITIAL_STORE_CAPACITY;
  while (capacity < slots && capacity < MAX_SLOTS) capacity *= 2;
  return capacity;
}

export function decodeState(doc: SaveDoc, content: ContentDb): SimState {
  const given: unknown = doc;
  if (!isObject(given)) bad("document");
  const version = requireInt(given["saveVersion"], 0, 0x7fffffff, "saveVersion");
  if (version > SAVE_VERSION) throw new SimLoadError("load.versionTooNew", `save version ${String(version)}`);
  if (version < SAVE_VERSION) throw new SimLoadError("load.versionTooOld", `save version ${String(version)}`);
  const raw = given;
  if (typeof raw["mapId"] !== "string" || typeof raw["missionId"] !== "string") bad("mapId, missionId");

  const tables = raw["idTables"];
  if (!isObject(tables)) bad("idTables");
  const savedTerrain = requireStrings(tables["terrain"], "idTables.terrain");
  const savedRoads = requireStrings(tables["roads"], "idTables.roads");
  const savedBuildings = requireStrings(tables["buildings"], "idTables.buildings");
  const savedWalkers = requireStrings(tables["walkers"], "idTables.walkers");
  const savedStreams = requireStrings(tables["rngStreams"], "idTables.rngStreams");
  const savedStrengths = requireStrings(tables["floodStrengths"], "idTables.floodStrengths");
  const savedGoods = requireStrings(tables["goods"], "idTables.goods");
  const savedServices = requireStrings(tables["services"], "idTables.services");
  const resourceIds = requireStrings(tables["resources"], "idTables.resources");
  const savedLines = requireStrings(tables["ledgerLines"], "idTables.ledgerLines");
  const savedGoalKinds = requireStrings(tables["goalKinds"], "idTables.goalKinds");
  const savedStepKinds = requireStrings(tables["stepKinds"], "idTables.stepKinds");
  const savedQuestionKinds = requireStrings(tables["questionKinds"], "idTables.questionKinds");
  const savedAnnalFields = requireStrings(tables["annalFields"], "idTables.annalFields");
  const savedBookFields = requireStrings(tables["bookFields"], "idTables.bookFields");
  const savedSectors = requireStrings(tables["sectors"], "idTables.sectors");
  const savedStrands = requireStrings(tables["strands"], "idTables.strands");
  const savedKnots = requireStrings(tables["knots"], "idTables.knots");
  const goodMap = remapTable(savedGoods, content.goods);
  const serviceMap = remapTable(savedServices, content.services);
  const terrainMap = remapTable(savedTerrain, content.terrain);
  const roadMap = remapTable(savedRoads, content.roads);
  const buildingMap = remapTable(savedBuildings, content.buildings);
  const walkerMap = remapTable(savedWalkers, content.walkers.kinds);

  // --- city ---
  const city = raw["city"];
  if (!isObject(city)) bad("city");
  // A town is held to the data set it was founded on: asked first, before any id is looked up.
  const townRules = requireInt(city["townRules"], 0, 1, "city.townRules");
  if (townRules !== (content.town === null ? 0 : 1)) {
    throw new SimLoadError("load.otherContent", `mission "${raw["missionId"] as string}" was founded ${townRules === 1 ? "with" : "without"} the town rules, this content is ${townRules === 1 ? "without" : "with"} them`);
  }
  const seed = requireInt(city["seed"], -0x80000000, 0x7fffffff, "city.seed");
  const tick = requireInt(city["tick"], 0, 0x7fffffff, "city.tick");
  const today = (tick / content.calendar.ticksPerDay) | 0;
  const seqInTick = requireInt(city["seqInTick"], 0, 0x7fffffff, "city.seqInTick");
  const lowWaterLevel = requireInt(city["lowWaterLevel"], 0, 255, "city.lowWaterLevel");
  const sandbox = requireInt(city["sandbox"], 0, 1, "city.sandbox");
  const funds = requireInt(city["funds"], -0x80000000, 0x7fffffff, "city.funds");
  const maxTierPlusOne = requireInt(city["maxTierPlusOne"], 0, content.housing.tiers.length, "city.maxTierPlusOne");
  const migrantsDue = requireInt(city["migrantsDue"], 0, 0x7fffffff, "city.migrantsDue");
  const undoKind = requireInt(city["undoKind"], 0, 2, "city.undoKind");
  const undoRefund = requireInt(city["undoRefund"], 0, 0x7fffffff, "city.undoRefund");
  const undoUsed = requireInt(city["undoUsed"], 0, 1, "city.undoUsed");
  const startTick = requireInt(city["startTick"], 0, tick, "city.startTick");
  const startFunds = requireInt(city["startFunds"], -0x80000000, 0x7fffffff, "city.startFunds");
  const councilPaysWages = requireInt(city["councilPaysWages"], 0, 1, "city.councilPaysWages");
  const missionLimits = requireInt(city["missionLimits"], 0, 1, "city.missionLimits");
  const missionStatus = requireInt(city["missionStatus"], 0, MISSION_STATUSES.length - 1, "city.missionStatus");
  const wonTickPlusOne = requireInt(city["wonTickPlusOne"], 0, tick + 1, "city.wonTickPlusOne");
  if (missionStatus !== MISSION_LOST && (missionStatus === MISSION_PLAYING) !== (wonTickPlusOne === 0)) throw new SimLoadError("load.inconsistent", "the mission's status and the tick of its victory disagree");
  const devCommandsUsed = requireInt(city["devCommandsUsed"], 0, 1, "city.devCommandsUsed");
  const yearlyAllowance = requireInt(city["yearlyAllowance"], 0, 0x7fffffff, "city.yearlyAllowance");
  const lowFunds = requireInt(city["lowFunds"], 0, 0x7fffffff, "city.lowFunds");
  const rescueGiftSent = requireInt(city["rescueGiftSent"], 0, 1, "city.rescueGiftSent");
  const councilGrainDue = requireInt(city["councilGrainDue"], 0, MAX_COUNCIL_GRAIN, "city.councilGrainDue");
  const debtLimit = requireInt(city["debtLimit"], -0x80000000, 0, "city.debtLimit");
  const debtSelective = requireInt(city["debtSelective"], 0, 1, "city.debtSelective");
  const rescueGift = requireInt(city["rescueGift"], 0, 0x7fffffff, "city.rescueGift");
  const fireFreeDays = requireInt(city["fireFreeDays"], 0, 0x7fffffff, "city.fireFreeDays");
  const townStood = requireInt(city["townStood"], 0, 1, "city.townStood");
  const famineMonths = requireInt(city["famineMonths"], 0, 0x7fffffff, "city.famineMonths");
  const thirstMonths = requireInt(city["thirstMonths"], 0, 0x7fffffff, "city.thirstMonths");
  const fewMonths = requireInt(city["fewMonths"], 0, 0x7fffffff, "city.fewMonths");
  const lowHealthMonths = requireInt(city["lowHealthMonths"], 0, 0x7fffffff, "city.lowHealthMonths");
  const discontentMonths = requireInt(city["discontentMonths"], 0, 0x7fffffff, "city.discontentMonths");
  if (townStood === 0 && (famineMonths !== 0 || thirstMonths !== 0 || fewMonths !== 0 || lowHealthMonths !== 0 || discontentMonths !== 0 || missionStatus === MISSION_LOST)) {
    throw new SimLoadError("load.inconsistent", "a town that never stood is counted as failing");
  }
  // The annals: fields are matched by name, so a build with more fields reads an older save.
  const savedAnnals = city["annals"];
  const savedNow = city["annalNow"];
  const fields = savedAnnalFields.length;
  if (!(savedAnnals instanceof Int32Array) || !(savedNow instanceof Int32Array) || savedNow.length !== fields
    || (fields === 0 ? savedAnnals.length !== 0 : savedAnnals.length % fields !== 0)) bad("city.annals");
  const rows = fields === 0 ? 0 : ((savedAnnals as Int32Array).length / fields) | 0;
  const annals = new Int32Array(rows * ANNAL_WIDTH);
  const annalNow = new Int32Array(ANNAL_WIDTH);
  for (let i = 0; i < fields; i++) {
    const field = (ANNAL_FIELDS as readonly string[]).indexOf(savedAnnalFields[i] as string);
    if (field < 0) throw new SimLoadError("load.unknownContentId", `annals field "${String(savedAnnalFields[i])}"`);
    annalNow[field] = (savedNow as Int32Array)[i] as number;
    for (let r = 0; r < rows; r++) annals[r * ANNAL_WIDTH + field] = (savedAnnals as Int32Array)[r * fields + i] as number;
  }
  // The book of goods: fields by name, goods by id. What a good did that the content no longer has is forgotten.
  const readBook = (name: string): Int32Array => {
    const saved = city[name];
    if (!(saved instanceof Int32Array) || saved.length !== savedBookFields.length * savedGoods.length) bad(`city.${name}`);
    const book = new Int32Array(BOOK_FIELDS.length * content.goods.length);
    for (let f = 0; f < savedBookFields.length; f++) {
      const field = (BOOK_FIELDS as readonly string[]).indexOf(savedBookFields[f] as string);
      if (field < 0) throw new SimLoadError("load.unknownContentId", `field "${String(savedBookFields[f])}" of the book of goods`);
      for (let g = 0; g < savedGoods.length; g++) {
        const units = (saved as Int32Array)[f * savedGoods.length + g] as number;
        if (units < 0) bad(`city.${name}`);
        if ((goodMap[g] as number) >= 0) book[field * content.goods.length + (goodMap[g] as number)] = units;
      }
    }
    return book;
  };
  const bookNow = readBook("bookNow");
  const bookLast = readBook("bookLast");
  // The ledger: lines are matched by name, so a build with more lines reads an older save.
  const ledgerThisYear = new Int32Array(LEDGER_LINES.length);
  const ledgerLastYear = new Int32Array(LEDGER_LINES.length);
  {
    const thisYear = city["ledgerThisYear"];
    const lastYear = city["ledgerLastYear"];
    if (!(thisYear instanceof Int32Array) || !(lastYear instanceof Int32Array) || thisYear.length !== savedLines.length || lastYear.length !== savedLines.length) bad("city.ledger");
    for (let i = 0; i < savedLines.length; i++) {
      const line = (LEDGER_LINES as readonly string[]).indexOf(savedLines[i] as string);
      if (line < 0) throw new SimLoadError("load.unknownContentId", `ledger line "${String(savedLines[i])}"`);
      ledgerThisYear[line] = (thisYear as Int32Array)[i] as number;
      ledgerLastYear[line] = (lastYear as Int32Array)[i] as number;
    }
  }
  // What the mission allows: one flag per saved kind, carried over to the kinds of this content.
  const allowedBuildings = new Uint8Array(content.buildings.length);
  const allowedRoads = new Uint8Array(content.roads.length);
  const debtKinds = new Uint8Array(content.buildings.length);
  {
    const savedAllowedBuildings = city["allowedBuildings"];
    const savedAllowedRoads = city["allowedRoads"];
    if (!(savedAllowedBuildings instanceof Uint8Array) || savedAllowedBuildings.length !== savedBuildings.length) bad("city.allowedBuildings");
    if (!(savedAllowedRoads instanceof Uint8Array) || savedAllowedRoads.length !== savedRoads.length) bad("city.allowedRoads");
    for (let i = 0; i < savedBuildings.length; i++) {
      const flag = (savedAllowedBuildings as Uint8Array)[i] as number;
      if (flag > 1) bad("city.allowedBuildings");
      // A kind the content no longer has cannot be placed anyway: its flag is dropped.
      if (flag === 1 && (buildingMap[i] as number) >= 0) allowedBuildings[buildingMap[i] as number] = 1;
    }
    for (let i = 0; i < savedRoads.length; i++) {
      const flag = (savedAllowedRoads as Uint8Array)[i] as number;
      if (flag > 1) bad("city.allowedRoads");
      if (flag === 1 && (roadMap[i] as number) >= 0) allowedRoads[roadMap[i] as number] = 1;
    }
    const savedDebtKinds = city["debtKinds"];
    if (!(savedDebtKinds instanceof Uint8Array) || savedDebtKinds.length !== savedBuildings.length) bad("city.debtKinds");
    for (let i = 0; i < savedBuildings.length; i++) {
      const flag = (savedDebtKinds as Uint8Array)[i] as number;
      if (flag > 1) bad("city.debtKinds");
      if (flag === 1 && (buildingMap[i] as number) >= 0) debtKinds[buildingMap[i] as number] = 1;
    }
    if (debtSelective === 0) debtKinds.fill(1);
    // Without limits every kind may be placed, also one this build added since the save.
    if (missionLimits === 0) {
      allowedBuildings.fill(1);
      allowedRoads.fill(1);
    }
  }
  // Tax, wages and the order of hands. Sectors by id: one the save does not know is served last, one the content lost is left out.
  const taxStep = requireInt(city["taxStep"], 0, content.economy.taxStepsPercent.length - 1, "city.taxStep");
  const wageStep = requireInt(city["wageStep"], 0, content.labour.wageSteps.length - 1, "city.wageStep");
  const maxFamilies = requireInt(city["maxFamilies"], 0, 0x7fffffff, "city.maxFamilies");
  const fullStoreYear = requireInt(city["fullStoreYear"], 0, 0x7fffffff, "city.fullStoreYear");
  const sectorCount = content.labour.sectors.length;
  const sectorOrder = new Uint8Array(sectorCount);
  const sectorsOff = new Uint8Array(sectorCount);
  {
    const savedOrder = city["sectorOrder"];
    const savedOff = city["sectorsOff"];
    if (!(savedOrder instanceof Uint8Array) || savedOrder.length !== savedSectors.length) bad("city.sectorOrder");
    if (!(savedOff instanceof Uint8Array) || savedOff.length !== savedSectors.length) bad("city.sectorsOff");
    const sectorMap = remapTable(savedSectors, content.labour.sectors);
    const savedSeen = new Uint8Array(savedSectors.length);
    const placed = new Uint8Array(sectorCount);
    let next = 0;
    for (let i = 0; i < savedSectors.length; i++) {
      const saved = (savedOrder as Uint8Array)[i] as number;
      const flag = (savedOff as Uint8Array)[i] as number;
      if (saved >= savedSectors.length || savedSeen[saved] === 1) bad("city.sectorOrder");
      if (flag > 1) bad("city.sectorsOff");
      savedSeen[saved] = 1;
      if (flag === 1 && (sectorMap[i] as number) >= 0) sectorsOff[sectorMap[i] as number] = 1;
      const sector = sectorMap[saved] as number;
      if (sector < 0 || placed[sector] === 1) continue;
      placed[sector] = 1;
      sectorOrder[next++] = sector;
    }
    for (let s = 0; s < sectorCount; s++) if (placed[s] === 0) sectorOrder[next++] = s;
  }
  // Goals: kinds by name, goods by id.
  const savedGoals = city["goals"];
  if (!(savedGoals instanceof Int32Array) || savedGoals.length % GOAL_FIELDS !== 0 || savedGoals.length > MAX_GOALS * GOAL_FIELDS) bad("city.goals");
  const goals = (savedGoals as Int32Array).slice();
  for (let k = 0; k < goals.length; k += GOAL_FIELDS) {
    const savedKind = goals[k] as number;
    const kind = savedKind >= 0 && savedKind < savedGoalKinds.length ? (GOAL_KINDS as readonly string[]).indexOf(savedGoalKinds[savedKind] as string) : -1;
    if (kind < 0) throw new SimLoadError("load.unknownContentId", `goal kind "${String(savedGoalKinds[savedKind])}" (index ${String(savedKind)})`);
    goals[k] = kind;
    const subject = goals[k + 1] as number;
    if (GOAL_KINDS[kind] === "stock") {
      if (subject < 0) bad("city.goals");
      if (subject > 0) goals[k + 1] = remapped(goodMap, savedGoods, subject - 1, "good") + 1;
    } else if (GOAL_KINDS[kind] === "housing_tier") {
      if (subject < 0 || subject >= content.housing.tiers.length) throw new SimLoadError("load.inconsistent", "a goal names a housing tier the content does not have");
    } else if (GOAL_KINDS[kind] === "strand") {
      goals[k + 1] = remapped(remapTable(savedStrands, content.strands?.strands ?? []), savedStrands, subject, "strand");
    } else if (GOAL_KINDS[kind] === "knot") {
      goals[k + 1] = remapped(remapTable(savedKnots, content.strands?.knots ?? []), savedKnots, subject, "knot");
    } else if (GOAL_KINDS[kind] === "monument") {
      goals[k + 1] = remapped(buildingMap, savedBuildings, subject, "building");
    } else if (subject !== 0) bad("city.goals");
  }
  const goalsMet = requireInt(city["goalsMet"], 0, 0x7fffffff, "city.goalsMet");
  if (goalsMet >= 2 ** (goals.length / GOAL_FIELDS)) throw new SimLoadError("load.inconsistent", "more goals are marked as met than the city has");
  // The Council's steps: kinds by name, goods by id, as for the goals.
  const savedSteps = city["councilSteps"];
  if (!(savedSteps instanceof Int32Array) || savedSteps.length % STEP_FIELDS !== 0 || savedSteps.length > MAX_STEPS * STEP_FIELDS) bad("city.councilSteps");
  const councilSteps = (savedSteps as Int32Array).slice();
  for (let k = 0; k < councilSteps.length; k += STEP_FIELDS) {
    const savedKind = councilSteps[k] as number;
    const kind = savedKind >= 0 && savedKind < savedStepKinds.length ? (STEP_KINDS as readonly string[]).indexOf(savedStepKinds[savedKind] as string) : -1;
    if (kind < 0) throw new SimLoadError("load.unknownContentId", `step kind "${String(savedStepKinds[savedKind])}" (index ${String(savedKind)})`);
    councilSteps[k] = kind;
    const subject = councilSteps[k + 1] as number;
    if (STEP_KINDS[kind] === "stock") {
      if (subject < 0) bad("city.councilSteps");
      if (subject > 0) councilSteps[k + 1] = remapped(goodMap, savedGoods, subject - 1, "good") + 1;
    } else if (STEP_KINDS[kind] === "housing_tier") {
      if (subject < 0 || subject >= content.housing.tiers.length) throw new SimLoadError("load.inconsistent", "a step names a housing tier the content does not have");
    } else if (STEP_KINDS[kind] === "fire_free_days" ? subject < 1 : subject !== 0) bad("city.councilSteps");
    if ((councilSteps[k + 2] as number) < 1 || (councilSteps[k + 3] as number) < 1) bad("city.councilSteps");
  }
  const councilStepsPaid = requireInt(city["councilStepsPaid"], 0, 0x7fffffff, "city.councilStepsPaid");
  if (councilStepsPaid >= 2 ** (councilSteps.length / STEP_FIELDS)) throw new SimLoadError("load.inconsistent", "more steps are marked as paid than the city has");
  // The Council's questions: kinds by name, goods by id.
  const savedQuestions = city["councilQuestions"];
  if (!(savedQuestions instanceof Int32Array) || savedQuestions.length % QUESTION_FIELDS !== 0 || savedQuestions.length > MAX_QUESTIONS * QUESTION_FIELDS) bad("city.councilQuestions");
  const councilQuestions = (savedQuestions as Int32Array).slice();
  for (let k = 0; k < councilQuestions.length; k += QUESTION_FIELDS) {
    const savedKind = councilQuestions[k] as number;
    const kind = savedKind >= 0 && savedKind < savedQuestionKinds.length ? (QUESTION_KINDS as readonly string[]).indexOf(savedQuestionKinds[savedKind] as string) : -1;
    if (kind < 0) throw new SimLoadError("load.unknownContentId", `question kind "${String(savedQuestionKinds[savedKind])}" (index ${String(savedKind)})`);
    councilQuestions[k] = kind;
    const subject = councilQuestions[k + QUESTION_SUBJECT] as number;
    if (subject > 0) councilQuestions[k + QUESTION_SUBJECT] = remapped(goodMap, savedGoods, subject - 1, "good") + 1;
  }
  if (!questionRowsFit(content, councilQuestions)) bad("city.councilQuestions");
  const rowsOfQuestions = councilQuestions.length / QUESTION_FIELDS;
  const savedAsked = city["questionsAsked"];
  if (!(savedAsked instanceof Int32Array) || savedAsked.length !== rowsOfQuestions) bad("city.questionsAsked");
  const questionsAsked = (savedAsked as Int32Array).slice();
  for (let i = 0; i < questionsAsked.length; i++) if ((questionsAsked[i] as number) < 0) bad("city.questionsAsked");
  const count = (name: string, high = 0x7fffffff): number => requireInt(city[name], 0, high, `city.${name}`);
  const questionFromYear = count("questionFromYear");
  const questionAskDays = count("questionAskDays");
  const questionAnswerDays = count("questionAnswerDays");
  const questionYear = count("questionYear");
  const questionStage = count("questionStage", QUESTION_TAKEN);
  const questionRowPlusOne = count("questionRowPlusOne", rowsOfQuestions);
  const questionTarget = count("questionTarget");
  const questionSinceDay = count("questionSinceDay", today);
  const questionAnswerBy = count("questionAnswerBy");
  const questionLastDay = count("questionLastDay");
  const questionBroken = count("questionBroken", 1);
  const questionsMet = count("questionsMet");
  const questionsMissed = count("questionsMissed");
  const questionsDeclined = count("questionsDeclined");
  if ((questionStage === QUESTION_NONE) !== (questionRowPlusOne === 0) || (questionStage !== QUESTION_NONE && questionLastDay < questionSinceDay)) {
    throw new SimLoadError("load.inconsistent", "the Council's open question does not fit its table");
  }
  // The reed crown: knots by id. One the content no longer has is dropped, one this build added is not of this mission.
  const knots = content.strands?.knots ?? [];
  const knotsOn = new Uint8Array(knots.length);
  const knotsTied = new Uint8Array(knots.length);
  const knotMonths = new Int32Array(knots.length);
  {
    const [on, tied, months] = [city["knotsOn"], city["knotsTied"], city["knotMonths"]];
    if (!(on instanceof Uint8Array) || !(tied instanceof Uint8Array) || !(months instanceof Int32Array)
      || on.length !== savedKnots.length || tied.length !== savedKnots.length || months.length !== savedKnots.length) bad("city.knots");
    const knotMap = remapTable(savedKnots, knots);
    for (let i = 0; i < savedKnots.length; i++) {
      const [isOn, isTied, count] = [(on as Uint8Array)[i] as number, (tied as Uint8Array)[i] as number, (months as Int32Array)[i] as number];
      if (isOn > 1 || isTied > isOn || count < 0 || (isOn === 0 && count !== 0)) bad("city.knots");
      const knot = knotMap[i] as number;
      if (knot < 0) continue;
      knotsOn[knot] = isOn;
      knotsTied[knot] = isTied;
      knotMonths[knot] = count;
    }
  }
  // Naveth's order and the families who come together.
  const savedTerms = city["orderTerms"];
  if (!(savedTerms instanceof Int32Array) || !orderTermsFit(content, savedTerms)) bad("city.orderTerms");
  const orderTerms = (savedTerms as Int32Array).slice();
  const orderGoods = new Uint8Array(content.goods.length);
  {
    const flags = city["orderGoods"];
    if (!(flags instanceof Uint8Array) || flags.length !== savedGoods.length) bad("city.orderGoods");
    for (let g = 0; g < savedGoods.length; g++) {
      if (((flags as Uint8Array)[g] as number) > 1) bad("city.orderGoods");
      if ((flags as Uint8Array)[g] === 1) orderGoods[remapped(goodMap, savedGoods, g, "good")] = 1;
    }
  }
  const orderNext = count("orderNext");
  const orderStage = count("orderStage", ORDER_TAKEN);
  const orderAsked = count("orderAsked");
  const orderTaken = count("orderTaken", orderAsked);
  const orderSent = count("orderSent", orderTaken);
  const orderValue = count("orderValue");
  const orderLastDay = count("orderLastDay");
  if ((orderNext === 0) !== (orderTerms.length === 0) || (orderStage === ORDER_NONE) !== (orderAsked === 0) || (orderStage === ORDER_TAKEN) !== (orderTaken > 0)) {
    throw new SimLoadError("load.inconsistent", "the open order does not fit its terms");
  }
  const waveFamilies = count("waveFamilies");
  const waveAtResidents = count("waveAtResidents");
  const waveLeadMonths = count("waveLeadMonths");
  const waveStage = count("waveStage", WAVE_OVER);
  const waveDay = count("waveDay");
  if ((waveFamilies === 0 && waveStage !== WAVE_WAITING) || (waveStage === WAVE_ANNOUNCED) !== (waveDay > 0) || (waveFamilies > 0 && waveLeadMonths < 1)) {
    throw new SimLoadError("load.inconsistent", "the families who come together do not fit their terms");
  }
  const savedPieces = city["undoPieces"];
  if (!(savedPieces instanceof Int32Array)) bad("city.undoPieces");
  const undoPieces = (savedPieces as Int32Array).slice();
  const savedFresh = city["freshRoads"];
  if (!(savedFresh instanceof Int32Array) || savedFresh.length % 2 !== 0) bad("city.freshRoads");
  const freshRoads = (savedFresh as Int32Array).slice();
  const savedRng = city["rng"];
  if (!(savedRng instanceof Uint32Array) || savedRng.length !== savedStreams.length * RNG_WORDS_PER_STREAM) {
    bad("city.rng");
  }
  // Streams are matched by name. A stream this build added since the save starts from the seed.
  const rng = createRngState(seed);
  for (let s = 0; s < RNG_STREAMS.length; s++) {
    const from = savedStreams.indexOf(RNG_STREAMS[s] as string);
    if (from < 0) continue;
    for (let w = 0; w < RNG_WORDS_PER_STREAM; w++) {
      rng[s * RNG_WORDS_PER_STREAM + w] = (savedRng as Uint32Array)[from * RNG_WORDS_PER_STREAM + w] as number;
    }
  }

  // --- flood: strengths are content indices, remapped by id like every other table ---
  const savedWeights = city["floodWeights"];
  if (!(savedWeights instanceof Int32Array) || savedWeights.length !== savedStrengths.length) bad("city.floodWeights");
  const strengthLimit = savedStrengths.length === 0 ? 0 : savedStrengths.length - 1;
  let floodStrength = requireInt(city["floodStrength"], 0, strengthLimit, "city.floodStrength");
  let floodNextPlusOne = requireInt(city["floodNextPlusOne"], 0, savedStrengths.length, "city.floodNextPlusOne");
  let floodForecastPlusOne = requireInt(city["floodForecastPlusOne"], 0, savedStrengths.length, "city.floodForecastPlusOne");
  let floodPresetPlusOne = requireInt(city["floodPresetPlusOne"], 0, savedStrengths.length, "city.floodPresetPlusOne");
  const floodRules = floodRulesFor(content, null);
  let floodWeights = new Int32Array(0);
  let adoptFlood = false;
  if (floodRules === null) {
    if (savedStrengths.length !== 0) {
      throw new SimLoadError("load.unknownContentId", `flood strength "${String(savedStrengths[0])}" (this content has no flood)`);
    }
  } else if (savedStrengths.length === 0) {
    // A city saved before it had a flood starts with the content's values: see the end.
    adoptFlood = true;
  } else {
    const strengthMap = remapTable(savedStrengths, floodRules.params.strengths);
    floodWeights = new Int32Array(floodRules.strengthCount);
    for (let i = 0; i < floodRules.strengthCount; i++) floodWeights[i] = (floodRules.params.strengths[i] as FloodStrengthDef).weight;
    let total = 0;
    for (let i = 0; i < savedStrengths.length; i++) {
      const weight = (savedWeights as Int32Array)[i] as number;
      if (weight < 0) bad("city.floodWeights");
      floodWeights[remapped(strengthMap, savedStrengths, i, "flood strength")] = weight;
    }
    for (let i = 0; i < floodWeights.length; i++) total += floodWeights[i] as number;
    if (total < 1 || total > 0x7fffffff) bad("city.floodWeights sum");
    floodStrength = remapped(strengthMap, savedStrengths, floodStrength, "flood strength");
    if (floodNextPlusOne > 0) floodNextPlusOne = remapped(strengthMap, savedStrengths, floodNextPlusOne - 1, "flood strength") + 1;
    if (floodForecastPlusOne > 0) floodForecastPlusOne = remapped(strengthMap, savedStrengths, floodForecastPlusOne - 1, "flood strength") + 1;
    if (floodPresetPlusOne > 0) floodPresetPlusOne = remapped(strengthMap, savedStrengths, floodPresetPlusOne - 1, "flood strength") + 1;
  }

  // --- grid ---
  const savedGrid = raw["grid"];
  if (!isObject(savedGrid) || !isObject(savedGrid["layers"])) bad("grid");
  const width = requireInt(savedGrid["width"], 1, MAX_MAP_SIDE, "grid.width");
  const height = requireInt(savedGrid["height"], 1, MAX_MAP_SIDE, "grid.height");
  const tiles = width * height;
  const grid = createGrid(width, height);
  const savedLayers = savedGrid["layers"] as Record<string, unknown>;
  for (let i = 0; i < GRID_LAYER_NAMES.length; i++) {
    const name = GRID_LAYER_NAMES[i] as (typeof GRID_LAYER_NAMES)[number];
    const target = grid.layers[name];
    const source = savedLayers[name];
    if (!(source instanceof (target.constructor as new () => IntArray)) || source.constructor !== target.constructor) {
      bad(`grid.layers.${name}`);
    }
    if ((source as IntArray).length !== tiles) bad(`grid.layers.${name} length`);
    target.set(source as IntArray);
  }
  const { terrain, road, occupant } = grid.layers;
  for (let t = 0; t < tiles; t++) {
    terrain[t] = remapped(terrainMap, savedTerrain, terrain[t] as number, "terrain");
    const roadValue = road[t] as number;
    if (roadValue !== 0) road[t] = remapped(roadMap, savedRoads, roadValue - 1, "road") + 1;
    if ((grid.layers.resource[t] as number) > resourceIds.length) throw new SimLoadError("load.inconsistent", `tile ${String(t)} names a resource the save does not list`);
  }
  const entryPlusOne = requireInt(city["entryPlusOne"], 0, tiles, "city.entryPlusOne");
  const exitPlusOne = requireInt(city["exitPlusOne"], 0, tiles, "city.exitPlusOne");

  // --- stores ---
  const buildings = createBuildingStore(capacityFor(raw["buildings"]));
  fillStore(buildings, BUILDING_COLUMN_NAMES, raw["buildings"], "buildings");
  for (let i = 0; i < buildings.highWater; i++) {
    if (buildings.alive[i] !== 1) continue;
    buildings.kind[i] = remapped(buildingMap, savedBuildings, buildings.kind[i] as number, "building");
    if ((buildings.tier[i] as number) >= content.housing.tiers.length) throw new SimLoadError("load.inconsistent", `building ${String(i)} has a housing tier the content does not have`);
    const crop = buildings.cropPlusOne[i] as number;
    if (crop !== 0) buildings.cropPlusOne[i] = remapped(goodMap, savedGoods, crop - 1, "good") + 1;
    if ((buildings.builtDay[i] as number) > today) throw new SimLoadError("load.inconsistent", `building ${String(i)} was built in the future`);
    // A risk above the present cap (the data lowered it since the save) stands at the cap.
    if ((buildings.fireRisk[i] as number) > content.risk.eventAt) buildings.fireRisk[i] = content.risk.eventAt;
    if ((buildings.wear[i] as number) > content.risk.eventAt) buildings.wear[i] = content.risk.eventAt;
    // So does a sickness; content without these rules knows none.
    const longest = content.townRisk?.health.sickDays ?? 0;
    if ((buildings.sickDays[i] as number) > longest) buildings.sickDays[i] = longest;
    if ((buildings.sickDays[i] as number) > 0 && buildings.residents[i] === 0) throw new SimLoadError("load.inconsistent", `building ${String(i)} is sick and nobody lives in it`);
    if ((buildings.off[i] as number) > 1) bad("buildings.columns.off");
    if ((buildings.turnPlusOne[i] as number) > 4) bad("buildings.columns.turnPlusOne");
    const yard = content.buildings[buildings.kind[i] as number]?.storage?.packAnimalHands ?? 0;
    if ((buildings.packAnimal[i] as number) > (yard > 0 ? 1 : 0)) bad("buildings.columns.packAnimal");
    const ruin = buildings.ruin[i] as number;
    if (ruin > RUIN_REBUILT || (ruin === RUIN_RUBBLE && (buildings.burnDays[i] !== 0 || buildings.sickDays[i] !== 0))) throw new SimLoadError("load.inconsistent", `building ${String(i)} is rubble in a way the rules do not know`);
  }
  const walkers = createWalkerStore(capacityFor(raw["walkers"]));
  fillStore(walkers, WALKER_COLUMN_NAMES, raw["walkers"], "walkers");
  for (let i = 0; i < walkers.highWater; i++) {
    if (walkers.alive[i] !== 1) continue;
    walkers.kind[i] = remapped(walkerMap, savedWalkers, walkers.kind[i] as number, "walker");
    const from = walkers.fromTile[i] as number;
    const to = walkers.toTile[i] as number;
    if (from < 0 || from >= tiles || to < 0 || to >= tiles) {
      throw new SimLoadError("load.inconsistent", `walker ${String(i)} stands outside the map`);
    }
    const carried = walkers.goodPlusOne[i] as number;
    if (carried !== 0) walkers.goodPlusOne[i] = remapped(goodMap, savedGoods, carried - 1, "good") + 1;
  }

  // --- side stores: goods held and service timers per building, lists per walker and building ---
  const sections = raw["stores"];
  if (!isObject(sections)) bad("stores");
  const stock = createWide(Uint16Array, content.goods.length, buildings.capacity);
  const savedStock = readCells(sections["stock"], Uint16Array, savedGoods.length, buildings, "stores.stock");
  for (let i = 0; i < savedStock.slots.length; i++) {
    const good = remapped(goodMap, savedGoods, savedStock.columns[i] as number, "good");
    stock.data[(savedStock.slots[i] as number) * stock.width + good] = savedStock.values[i] as number;
  }
  const policy = createWide(Uint16Array, content.goods.length, buildings.capacity);
  const savedPolicy = readCells(sections["policy"], Uint16Array, savedGoods.length, buildings, "stores.policy");
  for (let i = 0; i < savedPolicy.slots.length; i++) {
    const good = goodMap[savedPolicy.columns[i] as number] as number;
    // A rule about a good the content no longer has says nothing.
    if (good >= 0) policy.data[(savedPolicy.slots[i] as number) * policy.width + good] = savedPolicy.values[i] as number;
  }
  const serviceUntil = createWide(Int32Array, content.services.length, buildings.capacity);
  const savedTimers = readCells(sections["serviceUntil"], Int32Array, savedServices.length, buildings, "stores.serviceUntil");
  for (let i = 0; i < savedTimers.slots.length; i++) {
    const service = remapped(serviceMap, savedServices, savedTimers.columns[i] as number, "service");
    serviceUntil.data[(savedTimers.slots[i] as number) * serviceUntil.width + service] = savedTimers.values[i] as number;
  }
  const routes = readPaths(sections["routes"], walkers.highWater, walkers.capacity, width, "stores.routes");
  const traces = readPaths(sections["traces"], buildings.highWater, buildings.capacity, width, "stores.traces");
  for (let i = 0; i < walkers.highWater; i++) {
    const length = listLength(routes, i);
    if (walkers.alive[i] !== 1) {
      if (length !== 0) throw new SimLoadError("load.inconsistent", `free walker slot ${String(i)} has a route`);
      continue;
    }
    if ((walkers.routePos[i] as number) < 0 || (walkers.routePos[i] as number) > length) throw new SimLoadError("load.inconsistent", `walker ${String(i)} is off its route`);
    for (let k = 0; k < length; k++) {
      const t = listAt(routes, i, k);
      if (t < 0 || t >= tiles) throw new SimLoadError("load.inconsistent", `walker ${String(i)} has a route outside the map`);
    }
  }
  for (let i = 0; i < buildings.highWater; i++) {
    const length = listLength(traces, i);
    if (buildings.alive[i] !== 1 && length !== 0) throw new SimLoadError("load.inconsistent", `free building slot ${String(i)} has a trace`);
    for (let k = 0; k < length; k++) {
      const t = listAt(traces, i, k);
      if (t < -1 || t >= tiles) throw new SimLoadError("load.inconsistent", `building ${String(i)} has a trace outside the map`);
    }
  }
  // Fresh road tiles: each a road tile, each once, laid on a day that has come, oldest first.
  {
    const seen = new Uint8Array(tiles);
    let previousDay = 0;
    for (let k = 0; k < freshRoads.length; k += 2) {
      const t = freshRoads[k] as number;
      const day = freshRoads[k + 1] as number;
      if (t < 0 || t >= tiles || road[t] === 0 || seen[t] === 1 || day < previousDay || day > today) {
        throw new SimLoadError("load.inconsistent", "the list of fresh road tiles does not fit the map");
      }
      seen[t] = 1;
      previousDay = day;
    }
  }
  // The undo record names road tiles or buildings that exist.
  if (undoKind === 0 ? undoPieces.length !== 0 : undoPieces.length === 0 || (undoKind === 1 && undoPieces.length % 2 !== 0)) bad("city.undoPieces");
  for (let k = 0; k < undoPieces.length; k++) {
    const piece = undoPieces[k] as number;
    if (undoKind === 1) {
      if (k % 2 === 0 ? piece < 0 || piece >= tiles || road[piece] === 0 : piece < 0 || piece > content.roads.length) {
        throw new SimLoadError("load.inconsistent", "the undo record names a road tile that does not exist");
      }
      if (k % 2 === 1 && piece !== 0) undoPieces[k] = remapped(roadMap, savedRoads, piece - 1, "road") + 1;
    } else if (resolveId(buildings, piece) < 0) {
      throw new SimLoadError("load.inconsistent", "the undo record names a building that does not exist");
    }
  }

  // --- cross-checks: the occupant layer and the building store must agree ---
  let covered = 0;
  for (let i = 0; i < buildings.highWater; i++) {
    if (buildings.alive[i] !== 1) continue;
    const kind = content.buildings[buildings.kind[i] as number];
    const x = buildings.x[i] as number;
    const y = buildings.y[i] as number;
    const w = buildings.w[i] as number;
    const h = buildings.h[i] as number;
    if (kind === undefined || w < 1 || h < 1 || x + w > width || y + h > height) {
      throw new SimLoadError("load.inconsistent", `building ${String(i)} lies outside the map`);
    }
    // Only a drawn plot has a footprint of its own; an odd quarter turn changes the sides over.
    const swapped = swapsSides(buildings.turnPlusOne[i] as number);
    if (kind.plot === null ? w !== (swapped ? kind.h : kind.w) || h !== (swapped ? kind.w : kind.h) : w > kind.plot.maxSide || h > kind.plot.maxSide) {
      throw new SimLoadError("load.inconsistent", `building ${String(i)} has a footprint its kind does not allow`);
    }
    const id = idOfSlot(buildings, i);
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        if (occupant[ty * width + tx] !== id) {
          throw new SimLoadError("load.inconsistent", `building ${String(i)} is missing from the occupant layer`);
        }
        covered++;
      }
    }
  }
  for (let t = 0; t < tiles; t++) {
    const id = occupant[t] as number;
    if (id === NO_ENTITY) continue;
    if (resolveId(buildings, id) < 0) {
      throw new SimLoadError("load.inconsistent", `tile ${String(t)} names a building that does not exist`);
    }
    covered--;
  }
  if (covered !== 0) throw new SimLoadError("load.inconsistent", "occupant layer and buildings disagree");

  // --- path queue ---
  const savedQueue = raw["pathQueue"];
  if (!isObject(savedQueue) || !isObject(savedQueue["columns"])) bad("pathQueue");
  const queueCount = requireInt(savedQueue["count"], 0, MAX_PATH_REQUESTS, "pathQueue.count");
  const pathQueue = createPathQueue(queueCount);
  const queueColumns = savedQueue["columns"] as Record<string, unknown>;
  for (let c = 0; c < PATH_QUEUE_COLUMN_NAMES.length; c++) {
    const name = PATH_QUEUE_COLUMN_NAMES[c] as (typeof PATH_QUEUE_COLUMN_NAMES)[number];
    const target = pathQueue[name];
    const source = queueColumns[name];
    if (!(source instanceof (target.constructor as new () => IntArray)) || source.constructor !== target.constructor) {
      bad(`pathQueue.columns.${name}`);
    }
    if ((source as IntArray).length !== queueCount) bad(`pathQueue.columns.${name} length`);
    target.set(source as IntArray);
  }
  pathQueue.count = queueCount;
  for (let i = 0; i < queueCount; i++) {
    const from = pathQueue.from[i] as number;
    const to = pathQueue.to[i] as number;
    if (from < 0 || from >= tiles || to < 0 || to >= tiles || (pathQueue.walker[i] as number) < 0
      || (pathQueue.mode[i] as number) > MODE_LAND || (pathQueue.tick[i] as number) < 0 || (pathQueue.tick[i] as number) > tick) {
      throw new SimLoadError("load.inconsistent", `path request ${String(i)} is out of range`);
    }
  }
  if (!pathQueueInOrder(pathQueue)) throw new SimLoadError("load.inconsistent", "the path queue is out of order");

  // --- per-system sections ---
  const systems = raw["systems"];
  if (!isObject(systems)) bad("systems");
  const visitors = decodeVisitors((systems as Record<string, unknown>)["visitors"], content,
    (index) => remapped(goodMap, savedGoods, index, "good"), (index) => remapped(walkerMap, savedWalkers, index, "walker"));
  const guests = decodeGuests((systems as Record<string, unknown>)["guests"], content, visitors, buildings, (index) => remapped(goodMap, savedGoods, index, "good"));
  const keepers = decodeKeepers((systems as Record<string, unknown>)["keepers"], content);
  const keepersComing = decodeComing((systems as Record<string, unknown>)["keepers"], content, keepers);
  const families = decodeFamilies((systems as Record<string, unknown>)["families"], content, buildings, (section, columns, what) => readCells(section, Uint16Array, columns, buildings, what));
  const works = decodeWorks((systems as Record<string, unknown>)["works"], content, buildings,
    (section, columns, what) => readCells(section, Uint16Array, columns, buildings, what), (index) => index < 0 ? -1 : remapped(goodMap, savedGoods, index, "good"));
  const valley = decodeValley((systems as Record<string, unknown>)["valley"], content);
  const trade = decodeTrade((systems as Record<string, unknown>)["trade"], content);

  // --- pending commands ---
  const pending = raw["pendingCommands"];
  if (!Array.isArray(pending)) bad("pendingCommands");
  const queue: QueuedCommand[] = [];
  for (let i = 0; i < (pending as unknown[]).length; i++) {
    const command = normalizeCommand((pending as unknown[])[i]);
    if (typeof command === "string") bad(`pendingCommands[${String(i)}]`);
    else queue.push({ ticket: i, command });
  }

  const state: SimState = {
    seed, tick, seqInTick, floodStrength, floodNextPlusOne, floodForecastPlusOne,
    lowWaterLevel, sandbox, funds, maxTierPlusOne, entryPlusOne, exitPlusOne, migrantsDue,
    undoKind, undoRefund, undoUsed,
    floodPresetPlusOne, startTick, startFunds, councilPaysWages, missionLimits, missionStatus, wonTickPlusOne, goalsMet, devCommandsUsed,
    yearlyAllowance, lowFunds, rescueGiftSent, councilGrainDue,
    debtLimit, debtSelective, rescueGift, councilStepsPaid, fireFreeDays,
    townStood, famineMonths, thirstMonths, fewMonths, lowHealthMonths, discontentMonths,
    questionFromYear, questionAskDays, questionAnswerDays, questionYear, questionStage, questionRowPlusOne, questionTarget,
    questionSinceDay, questionAnswerBy, questionLastDay, questionBroken, questionsMet, questionsMissed, questionsDeclined,
    townRules, taxStep, wageStep, maxFamilies, fullStoreYear,
    orderNext, orderStage, orderAsked, orderTaken, orderSent, orderValue, orderLastDay, waveFamilies, waveAtResidents, waveLeadMonths, waveStage, waveDay,
    floodWeights, ledgerThisYear, ledgerLastYear, allowedBuildings, allowedRoads, debtKinds, sectorOrder, sectorsOff, goals, councilSteps, councilQuestions, questionsAsked, annals, annalNow, bookNow, bookLast,
    knotsOn, knotsTied, knotMonths, orderTerms, orderGoods, visitors, guests, keepers, keepersComing, families, works, valley, trade,
    rng, grid, buildings, walkers, queue, pathQueue, undoPieces, freshRoads, stock, policy, serviceUntil, routes, traces,
    mapId: raw["mapId"] as string,
    missionId: raw["missionId"] as string,
    resourceIds,
    log: [],
  };
  // The base weights, and a first strength drawn from the saved `flood` stream: the same
  // document always loads to the same city.
  if (adoptFlood) startFlood(state, floodRules, content.calendar);
  return state;
}
