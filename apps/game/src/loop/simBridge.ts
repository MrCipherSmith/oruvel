// The real bridge between the game and the interface (architecture "UI", State; M1-31).
// It samples the simulation view into `UiSample` 4 to 10 times a second and whenever the
// loop routed events (UI-M5), passes speed and pause to the loop, queues the interface's
// commands through the loop, and carries the panel state that the shell owns: the tool in
// hand, the newest refusal, the undo offer, the selection and an open confirmation.
//
// Every number of the sample comes from the view (`cityReadings.ts` does the arithmetic), so
// `UiSample.missing` stays empty; a reader in `SimBridgeOptions.readings` replaces one value.
//
// Two things that content data does not carry yet are derived here and marked where used:
// the dock category of a building (from its role) and the text key of a card's purpose line
// (`<name key without ".name">.purpose`).

import { HIPPO_PEN, MOST_CORDS, loadTownSheet, type BuildingKindDef, type BuildingRole, type ContentDb, type MissionSpec, type TextKey } from "@rc/content";
import { RUIN_RUBBLE, WALKER_TASKS, type Command, type NeedLine as SimNeedLine, type SimView } from "@rc/sim-core";
import {
  BUILD_CATEGORIES,
  type BuildCategoryId, type BuildEntrySample, type BuildListSample, type ConfirmSample, type DraftSample, type FireRiskSample, type GoalSample, type HouseFamilySample, type HintSample,
  type InspectorActionId, type InspectorData, type MoodSample, type NeedLine, type PeopleSample, type PurseSample, type ReasonLine, type RefusalSample, type RiverSample,
  type SelectionRef, type ShrineSample, type SpeedStep, type TextParams, type ToolChoice, type UiBridge, type UiSample, type UndoSample, type VictorySample,
} from "@rc/ui";

import { createFloodOutlook } from "../guide/floodOutlook";
import { needWords } from "../guide/needWords";
import { callerOf } from "../guide/visitors";
import { nextStep, stepParams, stepWord } from "../guide/councilSteps";
import { orderWords } from "../guide/townSteps";
import { cutsStreet, haulWords } from "../refbook/haulFacts";
import { bookTopicOf as topicOfKind, roundNotes, roundOf, shortRoundNotes, watchCauseLine, watchOver } from "../refbook/watchFacts";
import { createDoneReader, createGoalReader, createMonthlyChange, moodSample, type GoodPicture } from "./cityReadings";
import { carriersWaterLots } from "../guide/townFacts";
import type { GameLoop, LoopClock } from "./gameLoop";
import { createTownBuildings } from "./townBuildings";
import { createTownWorks } from "./townWorks";
import type { ValleyPlaces } from "./townValley";
import { foodCell, foodOutlook } from "./foodOutlook";
import { createTownReader } from "./townSample";
import { livedHomes } from "./townStores";
import { careCause, careService } from "../refbook/careFacts";
import { handsLine, keeperOfKind, keepersHere, outcomeOf, shrinePreview, tendedPercent } from "../refbook/keeperFacts";
import { BRIDGE_TUNABLES, type BridgeTunables } from "./tunables";

/** Replaces single values of the sample; without a reader the view is read. */
export interface SimReadings {
  funds?(): number;
  fundsMonthlyChange?(): number;
  population?(): number;
  vacancy?(): number;
  mood?(): MoodSample;
  goals?(): readonly GoalSample[];
}

/** Key caps shown on the dock, the cards and the undo chip; they come from the hotkey table. */
export interface HotkeyCaps {
  /** Cap of the category at `index` (from 0), or null. */
  category(index: number): string | null;
  /** Cap of the card at `slot` (from 0) of an open tray, or null. */
  card(slot: number): string | null;
  readonly undo: string | null;
  /** Cap of the key that turns the building in hand, or null. */
  readonly turnBuilding: string | null;
}

/** What the interface asks of the shell; the tools and the selection answer (see `connectShell`). */
export interface BridgeShell {
  chooseTool(choice: ToolChoice | null): void;
  undoLast(): void;
  answerConfirm(accepted: boolean): void;
  select(selection: SelectionRef | null): void;
  inspectorAction(selection: SelectionRef, action: InspectorActionId): void;
  setStoreLimit(selection: SelectionRef, good: string, limit: number | null): void;
  copyStoreLimits(selection: SelectionRef): void;
  showLens(lens: string): void;
  /** Moves the view to a tile and rings it. */
  lookAt(x: number, y: number): void;
  /** The camera buttons (`UiBridge.turnView`, `zoomView`). */
  turnView(direction: 1 | -1): void;
  zoomView(direction: 1 | -1): void;
  /** The draft's bar (`UiBridge.confirmDraft`, `discardDraft`). */
  confirmDraft(): void;
  discardDraft(): void;
  /** Turns the building in hand, a draft of it included, by a quarter (`UiBridge.turnTool`). */
  turnTool(): void;
  /** What the map's layer and the drawn walks say of a selected thing (overview/overview.ts): laid over the answer of `inspect`. */
  layerWords(selection: SelectionRef): Pick<InspectorData, "layer" | "rounds">;
}

export interface SimBridgeOptions {
  readonly sim: { readonly view: SimView };
  readonly content: ContentDb;
  /** The mission being played: its allowed roads and buildings fill the dock. Null: everything in content. */
  readonly mission: MissionSpec | null;
  readonly loop: GameLoop;
  readonly clock: LoopClock;
  readonly tunables?: Partial<BridgeTunables>;
  readonly readings?: SimReadings;
  readonly hotkeys?: HotkeyCaps;
  /** What the drawn figure of a walker kind visibly has with it (the view's table), as a text key; null for empty hands. */
  readonly carriesKey?: (kindId: string, loaded: boolean) => TextKey | null;
  /** The title of the mission after this one: the victory card then offers to move on. */
  readonly nextMissionKey?: TextKey;
  /** The Council's letter on the victory, for a mission whose letter has no voice. */
  readonly victoryLetterKey?: TextKey;
  /** The picture of a good from the game's kit, for a goal about it; without one the goal has a drawn sign. */
  readonly goodPicture?: GoodPicture;
  /** The Valley Map and the finished towns, in a mission with partner towns (D_valley_map). */
  readonly valley?: ValleyPlaces;
}

export interface SimBridge extends UiBridge {
  /**
   * Joins the tools, the selection and the view to the interface's requests. May be called
   * again: what a later call names replaces what an earlier one named, and the rest stays
   * (the tools connect theirs, the game adds the view's and the draft's).
   */
  connectShell(shell: Partial<BridgeShell>): void;

  // The shell's side of the panel state. Each call reaches the interface at once.
  setTool(choice: ToolChoice | null): void;
  setSelection(selection: SelectionRef | null): void;
  /** Whom the view follows now, or null: that person's panel then offers to stop. */
  setFollowed(selection: SelectionRef | null): void;
  /** Shows a refusal at a screen point (CSS pixels) for `refusalSeconds` (FR-UI-04). */
  showRefusal(reasonKey: TextKey, x: number, y: number, params?: TextParams): void;
  /** Takes the refusal away before its time. */
  clearRefusal(): void;
  /** Offers the undo of the last placement, or of the last clearing, for `undoChipSeconds` (FR-ROAD-08), and no longer than `stands` says that it would be taken. */
  offerUndo(nameKey: TextKey, hintKey?: TextKey, stands?: () => boolean): void;
  clearUndo(): void;
  /** What the tool in hand would do here, shown beside the pointer; null takes it away. Sent with the next frame. */
  setHint(hint: HintSample | null): void;
  /** A draft stands on the map, or with null none does (the input router says). Reaches the interface at once. */
  setDraft(draft: DraftSample | null): void;
  askConfirm(confirm: Omit<ConfirmSample, "id">): void;
  clearConfirm(): void;

  /** Builds a sample from the view as it is now. */
  sample(): UiSample;
  /** Sends a sample now, whatever the sampling clock says. */
  sampleNow(): void;
  /** Samples sent so far; for tests and the developer overlay. */
  readonly samplesSent: number;
  dispose(): void;
}

// GAP: content has no dock category per building. Until it does, the role decides. A
// "plain" kind (no rule sheet yet) goes to Works so that it is still reachable.
const ROLE_CATEGORY: Readonly<Record<BuildingRole, BuildCategoryId>> = {
  house: "homes",
  water_source: "water_food",
  farm_plot: "fields",
  storage: "stores_trade",
  vendor: "stores_trade",
  service_post: "care",
  producer: "materials_workshops",
  hall: "works",
  garden: "works",
  monument: "works",
  lodge: "works",
  plain: "works",
};
/**
 * In a town that pays its own way the work a building does says more than its role: water is
 * carried from "Water and food", a shrine stands with worship, the hall and the reckoner stand with the other services of the
 * town, and what makes a street pleasant stands with its houses. Mission 1 has none of these.
 */
const categoryOf = (kind: BuildingKindDef, content: ContentDb): BuildCategoryId => {
  const sector = kind.role === "service_post" ? content.labour.sectors[kind.sector]?.id : undefined;
  if (sector === "water_food" || sector === "worship") return sector;
  if (kind.role === "hall") return "care";
  return kind.role === "garden" ? "homes" : ROLE_CATEGORY[kind.role];
};

// GAP: content has no purpose line per kind. The key is formed from the name key.
/**
 * The purpose line of a food store's card while the Council's grain waits for the town's first one. The text
 * names the granary, the one kind of food store the content has; a second kind needs a line of its own.
 */
const COUNCIL_GRAIN_PURPOSE: TextKey = "building.granary.purpose.councilGrain";
const purposeKeyOf = (nameKey: TextKey): TextKey => `${nameKey.endsWith(".name") ? nameKey.slice(0, -".name".length) : nameKey}.purpose`;

/** The state chip of a plot by the core's plot state: idle, sown, cut. */
const PLOT_STATE_KEYS: readonly TextKey[] = ["ui.inspector.plot.state.idle", "ui.inspector.plot.state.sown", "ui.inspector.plot.state.cut"];

const FP_ONE = 1024;
/** The top of the mood's scale (`CitySummary.mood`: 0 to 100): there the most families come. */
const MOOD_BEST = 100;

export function createSimBridge(options: SimBridgeOptions): SimBridge {
  const { sim, content, mission, loop, clock } = options;
  const view = sim.view;
  const tunables: BridgeTunables = { ...BRIDGE_TUNABLES, ...options.tunables };
  const readings = options.readings ?? {};
  const caps: HotkeyCaps = options.hotkeys ?? { category: () => null, card: () => null, undo: null, turnBuilding: null };
  const sampleIntervalMs = 1000 / tunables.sampleHz;
  const calendar = content.calendar;
  const ticksPerMonth = calendar.ticksPerDay * calendar.daysPerMonth;
  const ticksPerYear = ticksPerMonth * calendar.months.length;
  const monthlyChange = createMonthlyChange(calendar.months.length, Math.floor(view.start.startTick / ticksPerMonth));
  const readGoals = createGoalReader(view, content, options.goodPicture);
  const readDone = createDoneReader(view, content, mission, options.goodPicture);

  // The town that pays its own way (D_m2_panels): null and unasked in mission 1.
  const picture: GoodPicture = options.goodPicture ?? (() => null);
  const readTown = createTownReader({ view, content, mission, picture, ...(options.valley === undefined ? {} : { valley: options.valley }) });
  const town = content.town === null ? null : createTownBuildings(view, content, mission, picture);
  const works = createTownWorks(view, content, picture);

  const { harvestSpareTenths } = loadTownSheet();
  const goalPeople = mission?.goals.reduce((most, goal) => (goal.kind === "population" ? Math.max(most, goal.atLeast) : most), 0) ?? 0;

  const floodOutlook = createFloodOutlook(view);

  // ---- People: who came and who left in this game month, from the events the loop hands on. ----
  // Counted here, not in the core: the core settles arrivals by the month and keeps no
  // count of them. A city opened from a save starts the count in the month it is opened.
  const monthOf = (): number => Math.floor(view.tick / ticksPerMonth);
  let peopleMonth = monthOf();
  let came = 0;
  let left = 0;
  const turnMonth = (): void => {
    if (monthOf() === peopleMonth) return;
    peopleMonth = monthOf();
    came = 0;
    left = 0;
  };
  /** The part of the mood furthest below its best, in the order water, food, work, healer, Keepers when two are level; null when all are at their best. */
  const weakestPart = (city: ReturnType<SimView["city"]>): "water" | "food" | "work" | "healer" | "keepers" | null => {
    const water = -city.moodWater;
    const food = content.mood.fedBonus - city.moodFood;
    const work = city.workforce > 0 ? content.mood.employedBonus - city.moodWork : 0;
    // Where a healer lifts the mood (mission 2); elsewhere the bonus is 0 and he is never named.
    const healer = content.mood.healedBonus - city.moodHealer;
    // A silent Keeper (D_keepers_page); 0 in a town without them.
    const keepers = -city.moodSilence;
    const most = Math.max(water, food, work, healer, keepers);
    return most <= 0 ? null : water === most ? "water" : food === most ? "food" : work === most ? "work" : healer === most ? "healer" : "keepers";
  };
  type Said = Pick<PeopleSample, "holdKey" | "holdParams" | "raiseKey" | "raiseParams">;
  /** What would help, with the town's own numbers. */
  const raiseOf = (part: ReturnType<typeof weakestPart>, city: ReturnType<SimView["city"]>): Pick<Said, "raiseKey" | "raiseParams"> => {
    if (part === "water") return { raiseKey: "ui.people.raise.water", raiseParams: { count: city.dryResidents } };
    if (part === "food") return { raiseKey: "ui.people.raise.food", raiseParams: { fed: city.fedResidents, all: city.population } };
    if (part === "work") return { raiseKey: "ui.people.raise.work", raiseParams: { employed: city.employed, workforce: city.workforce } };
    if (part === "healer") return { raiseKey: "ui.people.raise.healer" };
    if (part === "keepers") return { raiseKey: "ui.people.raise.keepers" };
    return { raiseKey: "ui.people.raise.none" };
  };
  /** The one thing that keeps more families from coming, as the core names it (`SimView.arrivals`), and what would help. */
  const holdOf = (city: ReturnType<SimView["city"]>, { hold, ifMonthBegan, most: max, founders }: ReturnType<SimView["arrivals"]>): Said => {
    const { migrationMinMood: min } = content.housing;
    // Nobody holds the founders back but the want of lots, and no month has to begin for them.
    if (founders) return { holdKey: null, raiseKey: ifMonthBegan === 0 ? "ui.people.raise.founders" : "ui.people.raise.founders.go" };
    // "Nobody comes" and "no more come" are two sentences: the first is a trouble, the second is not.
    const some = ifMonthBegan > 0 ? ".some" : "";
    switch (hold) {
      case "lost":
        return { holdKey: null, raiseKey: "ui.people.hold.lost" };
      case "food":
      case "water":
        return { holdKey: `ui.people.hold.${hold}`, ...raiseOf(hold, city) };
      case "lowMood":
        return { holdKey: "ui.people.hold.lowMood", holdParams: { mood: city.mood, min }, ...raiseOf(weakestPart(city), city) };
      case "noLots":
        return { holdKey: "ui.people.hold.noLots", raiseKey: "ui.people.raise.lots" };
      case "fewLots":
        return { holdKey: "ui.people.hold.fewLots", raiseKey: "ui.people.raise.lots" };
      case "dryLots":
        return { holdKey: `ui.people.hold.dryLots${some}`, raiseKey: carriersWaterLots(view, content) ? "ui.people.raise.wetLots.carried" : "ui.people.raise.wetLots" };
      case "mood":
        // A town of nobody has a mood nothing has raised yet: what matters there is when the first come.
        // One family short of the most is no trouble: a town at 97 of 100 needs no advice about its mood.
        return city.population === 0 ? { holdKey: null, raiseKey: "ui.people.raise.noOne" }
          : ifMonthBegan >= max - 1 ? { holdKey: "ui.people.hold.near", holdParams: { max }, raiseKey: "ui.people.raise.wait" }
          : { holdKey: "ui.people.hold.mood", holdParams: { mood: city.mood, best: MOOD_BEST, max }, ...raiseOf(weakestPart(city), city) };
      case "limit":
        return { holdKey: "ui.people.hold.limit", holdParams: { max }, raiseKey: "ui.people.raise.wait" };
    }
  };
  const peopleSample = (city: ReturnType<SimView["city"]>): PeopleSample => {
    turnMonth();
    const arrivals = view.arrivals();
    const treat = view.mission.treat();
    const gift = view.mission.guestGift();
    return {
      came, left, familiesOnTheWay: arrivals.onTheWay, familiesDue: arrivals.due, founders: arrivals.founders, familiesIfMonthBegan: arrivals.ifMonthBegan,
      daysToMonth: calendar.daysPerMonth - view.date().dayIndex,
      mood: city.mood, minMood: content.housing.migrationMinMood, maxFamilies: arrivals.most,
      ...holdOf(city, arrivals),
      ...(treat === null ? {} : { treatDays: treat.daysLeft }),
      ...(gift?.gift === "mood" ? { guestDays: gift.daysLeft } : {}),
    };
  };
  /** The purse against the Council's limit; null in a city without a purse. */
  const nextDeed = (): NonNullable<PurseSample["next"]> | null => {
    const step = nextStep(view);
    return step === null ? null : { key: `council.next.${stepWord(content, step)}`, params: stepParams(content, step), current: step.current, target: step.target };
  };
  const purseSample = (city: ReturnType<SimView["city"]>): PurseSample | null =>
    city.sandbox ? null : {
      owed: Math.max(0, -city.funds), limit: -city.debtLimit, left: city.funds - city.debtLimit, gift: view.mission.rescueGiftWaiting,
      // The Council's yearly sending, and whether the town earns anything of its own (D_reference_book).
      allowance: view.mission.yearlyAllowance, stock: mission?.councilPaysWages === true,
      // What it lends for, and what the next rings are for (D_council_pays_for_deeds).
      selective: view.mission.debtSelective, next: nextDeed(),
    };

  let listener: ((sample: UiSample) => void) | null = null;
  let shell: Partial<BridgeShell> = {};
  let lastSampleMs = Number.NEGATIVE_INFINITY;
  let dirty = false;
  let samplesSent = 0;
  let nextId = 1;

  let tool: ToolChoice | null = null;
  let selection: SelectionRef | null = null;
  let followed: SelectionRef | null = null;
  let refusal: (RefusalSample & { readonly untilMs: number }) | null = null;
  let undo: (UndoSample & { readonly untilMs: number; readonly stands?: () => boolean }) | null = null;
  let confirm: ConfirmSample | null = null;
  /** What a yes to the open question does, when the bridge itself has asked it; the shell's questions are the shell's. */
  let onYes: (() => void) | null = null;
  let hint: HintSample | null = null;
  let draft: DraftSample | null = null;

  // ---- Victory: the town stands still while the card asks how to go on (FR-MISS-05). ----
  const { nextMissionKey, victoryLetterKey } = options;
  const victorySample = (): VictorySample | null =>
    mission !== null && view.mission.status === "won" ? { missionKey: mission.titleKey, canMoveOn: nextMissionKey !== undefined, ...(nextMissionKey === undefined ? {} : { nextMissionKey }), ...(victoryLetterKey === undefined ? {} : { letterKey: victoryLetterKey }) } : null;
  /** Whether time ran when the goals were met: it runs again after the choice. */
  let ranBeforeVictory = !loop.paused;
  // A save made while the card was open comes back with the card.
  if (view.mission.status === "won") loop.setPaused(true);

  // ---- River: the year's curve changes only with the year and its strength. ----
  let river: RiverSample = { levels: [], levelMax: 1, forecast: null, sowingDay: null, harvestDay: null };
  let riverKey = "";
  const levelMax = Math.max(1, ...content.flood.strengths.map((strength) => strength.peakLevelSteps));
  /** The season in which the level curve peaks: the one a forecast is about. */
  const floodSeason = ((): number => {
    let peak = content.flood.curve[0];
    for (const point of content.flood.curve) {
      if (peak === undefined || point.percentOfPeak > peak.percentOfPeak) peak = point;
    }
    const month = calendar.months[Math.floor((peak?.dayOfYear ?? 0) / calendar.daysPerMonth)];
    return month?.season ?? 0;
  })();
  // Sowing and harvest marks come from the first drawn plot kind the mission allows.
  const plotKind = content.buildings.find((kind, index) => kind.plot !== null && (mission === null || mission.allowedBuildings.includes(index)));
  const sowingDay = plotKind?.plot == null ? null : (calendar.seasons[plotKind.plot.growSeason]?.firstMonth ?? 0) * calendar.daysPerMonth;
  const harvestDay = plotKind?.plot == null ? null : plotKind.plot.harvestMonth * calendar.daysPerMonth;

  /** Whether the day of a Keeper who makes the Reading truer has been this year. */
  const readingDay = (month: number): boolean => keepersHere(view, content).some(({ def, answer }) =>
    answer.asked > 0 && def.boons.some((boon) => boon.what === "reading") && month > (def.months[def.months.length - 1] ?? month));

  const sampleRiver = (yearIndex: number): RiverSample => {
    const flood = view.flood;
    // The chance the view gives is that of the next Reading. A Keeper's boon can change it on its day, when the water of
    // this year has gone: the forecast for this year is then told without a chance (D_keepers_page).
    const changed = !flood.forecastIsForNextYear && readingDay(view.date().monthIndex);
    const key = `${yearIndex}/${flood.active ? flood.strength : -1}/${flood.forecast}/${changed ? "past" : flood.accuracyPercent}`;
    if (key === riverKey) return river;
    const levels: number[] = [];
    if (flood.active) {
      const yearStart = yearIndex * ticksPerYear;
      for (let i = 0; i < tunables.riverCurvePoints; i++) {
        const tick = yearStart + Math.floor((i * ticksPerYear) / tunables.riverCurvePoints);
        levels.push(Math.max(0, flood.levelFpAt(tick) / FP_ONE - flood.lowWaterLevel));
      }
    }
    const said = flood.active && flood.forecast >= 0 ? flood.strengths[flood.forecast] : undefined;
    riverKey = key;
    river = {
      levels,
      levelMax,
      forecast: said === undefined ? null : {
        nameKey: said.nameKey, step: flood.forecast + 1, steps: flood.strengths.length, seasonIndex: floodSeason,
        confidencePercent: changed ? null : flood.accuracyPercent,
      },
      sowingDay,
      harvestDay,
    };
    return river;
  };

  // ---- Build list: content and mission decide what is listed; funds decide what is unmet. ----
  let build: BuildListSample | null = null;
  let buildFunds: number | null | undefined;
  let buildGrain: boolean | undefined;
  let buildHall: number | undefined;
  /** The card of a store the Council's grain waits for says so, so that the player knows before building. */
  const grainStore = (kind: BuildingKindDef): boolean =>
    kind.storage !== null && kind.storage.accepts.includes(content.goods[view.mission.councilGrainGood]?.category ?? "food");
  /** What a shrine costs later and asks for, said on its card before it is built (D_keepers_page). */
  const noteOf = (kind: BuildingKindDef): Pick<BuildEntrySample, "note"> => {
    const line = shrinePreview(view, content, kind);
    return line === null ? {} : { note: { key: line.key, ...(line.params === undefined ? {} : { params: line.params }) } };
  };
  let buildNotes = "";
  const entryFor = (choice: ToolChoice, nameKey: TextKey, cost: number, costPer: "each" | "tile", funds: number | null): Omit<BuildEntrySample, "hotkey"> => ({
    choice, nameKey, purposeKey: orderWords(mission ?? undefined, purposeKeyOf(nameKey)), cost, costPer,
    unmet: funds !== null && funds < cost ? [{ key: "ui.tray.unmet.funds", params: { missing: cost - funds } }] : [],
  });
  /** `funds`: what the purse holds (null without a purse); what may be spent on a kind is then the core's answer, unless `read` says that the number was given from outside. */
  const buildList = (funds: number | null, read: boolean): BuildListSample => {
    const spendable = (building: string | null): number | null => (funds === null || read ? funds : view.spendable(building));
    const grainWaits = view.mission.councilGrainWaiting > 0;
    /** How many people the hall waits for besides the first baskets, or 0 (D_hall_after_baskets). */
    const hallWaits = mission?.hallFrom === undefined || view.mission.hallOpen() ? 0 : mission.hallFrom.residents;
    /** Services of the Keepers who come later: their shrines stand in the tray and cannot be built yet. */
    const awaited = new Set<number | null>(view.mission.keepersComing().map(({ keeper }) => content.keepers?.keepers[keeper]?.service ?? -1));
    const notes = content.keepers === null ? "" : JSON.stringify([awaited.size, content.buildings.map((kind) => shrinePreview(view, content, kind)?.params ?? null)]);
    if (build !== null && funds === buildFunds && grainWaits === buildGrain && hallWaits === buildHall && notes === buildNotes) return build;
    const byCategory = new Map<BuildCategoryId, Omit<BuildEntrySample, "hotkey">[]>();
    const put = (category: BuildCategoryId, entry: Omit<BuildEntrySample, "hotkey">): void => {
      const list = byCategory.get(category) ?? [];
      list.push(entry);
      byCategory.set(category, list);
    };
    content.roads.forEach((road, index) => {
      if (mission !== null && !mission.allowedRoads.includes(index)) return;
      put("roads", entryFor({ kind: "road", id: road.id }, road.nameKey, road.cost, "tile", spendable(null)));
    });
    content.buildings.forEach((kind: BuildingKindDef, index) => {
      if (mission !== null && !mission.allowedBuildings.includes(index)) return;
      const choice: ToolChoice = { kind: "building", id: kind.id };
      const plain = kind.plot === null
        ? entryFor(choice, kind.nameKey, kind.cost, "each", spendable(kind.id))
        : { ...entryFor(choice, kind.nameKey, kind.plot.costPerTile, "tile", spendable(kind.id)), maxSide: kind.plot.maxSide };
      const entry = kind.role === "hall" && hallWaits > 0 ? { ...plain, unmet: [{ key: "ui.tray.unmet.hall", params: { people: hallWaits } }, ...plain.unmet] }
        : awaited.has(kind.service) ? { ...plain, unmet: [{ key: "reject.keepers.notHere" }, ...plain.unmet] } : plain;
      put(categoryOf(kind, content), grainWaits && grainStore(kind) ? { ...entry, purposeKey: COUNCIL_GRAIN_PURPOSE } : { ...entry, ...noteOf(kind) });
    });
    // For the picture only, in every mission (D_hippo_pen): where nothing else stands in most towns, so that a house stays one press away.
    put("works", { choice: { kind: "fun", id: HIPPO_PEN }, nameKey: `fun.${HIPPO_PEN}.name`, purposeKey: `fun.${HIPPO_PEN}.purpose`, cost: 0, costPer: "each", unmet: [] });
    buildFunds = funds;
    buildGrain = grainWaits;
    buildHall = hallWaits;
    buildNotes = notes;
    build = {
      categories: BUILD_CATEGORIES.map((id, index) => ({
        id,
        hotkey: caps.category(index),
        entries: (byCategory.get(id) ?? []).map((entry, slot) => ({ ...entry, hotkey: caps.card(slot) })),
      })),
    };
    return build;
  };

  // ---- The sample ----
  const sample = (): UiSample => {
    const date = view.date();
    const city = view.city();
    const change = monthlyChange.note(date, view.ledger().thisYearTotal);
    const townNow = readTown();
    // The page of the stores has the same reading: it is not taken twice.
    const food = foodCell(townNow?.stores.food ?? foodOutlook(view, content, livedHomes(view, content), harvestSpareTenths), goalPeople, city.population);
    return {
      year: date.yearIndex + 1,
      dayOfYear: date.dayOfYear,
      funds: readings.funds?.() ?? city.funds,
      fundsMonthlyChange: readings.fundsMonthlyChange?.() ?? change,
      population: readings.population?.() ?? city.population,
      vacancy: readings.vacancy?.() ?? city.vacancy,
      mood: readings.mood?.() ?? moodSample(city.mood, view.trouble.stood && !(view.trouble.hasFood() && view.trouble.hasWater()), food),
      food,
      river: sampleRiver(date.yearIndex),
      paused: loop.paused,
      speed: loop.speed,
      effectiveSpeed: loop.effectiveSpeed,
      goals: readings.goals?.() ?? readGoals(),
      missionDone: readDone(),
      missing: [],
      // A sandbox city has no purse that could fall short. Elsewhere a town may build on debt
      // down to the limit, so what counts is the purse plus the debt still allowed.
      build: buildList(readings.funds?.() ?? (city.sandbox ? null : city.funds), readings.funds !== undefined),
      tool: tool === null ? null : { choice: tool, ...(turnable(tool) ? { turn: { hotkey: caps.turnBuilding } } : {}) },
      undo: undo === null ? null : { nameKey: undo.nameKey, hotkey: undo.hotkey, ...(undo.hintKey === undefined ? {} : { hintKey: undo.hintKey }) },
      refusal: refusal === null ? null : { id: refusal.id, reasonKey: refusal.reasonKey, ...(refusal.reasonParams === undefined ? {} : { reasonParams: refusal.reasonParams }), x: refusal.x, y: refusal.y },
      selection,
      confirm,
      victory: victorySample(),
      purse: purseSample(city),
      people: peopleSample(city),
      town: townNow,
      // One text at the pointer is enough: a refusal says more than the hint.
      hint: refusal === null ? hint : null,
      draft,
    };
  };

  const push = (): void => {
    lastSampleMs = clock.now();
    dirty = false;
    if (listener === null) return;
    samplesSent += 1;
    listener(sample());
  };

  /** Takes away what has had its time. True when something went. */
  const expire = (nowMs: number): boolean => {
    let changed = false;
    if (refusal !== null && nowMs >= refusal.untilMs) {
      refusal = null;
      changed = true;
    }
    if (undo !== null && (nowMs >= undo.untilMs || undo.stands?.() === false)) {
      undo = null;
      changed = true;
    }
    return changed;
  };

  const stops = [
    loop.onEvents((events) => {
      turnMonth();
      for (const event of events) {
        if (event.kind !== "residentsChanged") continue;
        if (event.change > 0) came += event.change;
        else left -= event.change;
      }
      dirty = true;
    }),
    loop.onCommandResults(() => {
      dirty = true;
    }),
    loop.onEvent("missionWon", () => {
      ranBeforeVictory = !loop.paused;
      loop.setPaused(true);
    }),
    loop.onEvent("missionContinued", () => {
      if (ranBeforeVictory) loop.setPaused(false);
    }),
    // Rubble has an id of its own: the drawer that showed the building goes on with its rubble.
    loop.onEvent("buildingBurnt", ({ id, previous }) => {
      if (selection?.kind === "building" && selection.id === previous) selection = { kind: "building", id };
    }),
    loop.onEvent("buildingCollapsed", ({ id, previous }) => {
      if (selection?.kind === "building" && selection.id === previous) selection = { kind: "building", id };
    }),
    loop.onTimeChange(push),
    loop.onFrame(({ nowMs }) => {
      if (expire(nowMs) || dirty || nowMs - lastSampleMs >= sampleIntervalMs) push();
    }),
  ];

  // ---- The inspector's query ----
  const inspectTile = (x: number, y: number): InspectorData | null => {
    const grid = view.grid;
    if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return null;
    const index = y * grid.width + x;
    const terrain = content.terrain[grid.layers.terrain[index] ?? -1];
    if (terrain === undefined) return null;
    const road = content.roads[(grid.layers.road[index] ?? 0) - 1];
    const cap = content.flood.fertilityCap;
    // The valley's entry is a landmark with a name of its own: its panel says what it is.
    const entry = index === view.entryTile;
    return {
      slot: "tile", titleKey: entry ? "guide.entry.name" : terrain.nameKey, ...(entry ? { noteKey: "guide.entry.note" as TextKey } : {}),
      stateKey: null, reason: null, actions: [], x, y,
      terrainKey: terrain.nameKey,
      roadKey: road?.nameKey ?? null,
      height: grid.layers.height[index] ?? 0,
      fertilityPercent: cap > 0 ? Math.min(100, Math.round(((grid.layers.fertility[index] ?? 0) * 100) / cap)) : null,
      waterDepth: grid.layers.flood[index] ?? 0,
      desirability: grid.layers.desirability[index] ?? 0,
    };
  };

  /** What a building reports about itself, as the first line of the drawer (FR-UI-05). */
  const reportOf = (slot: number): ReasonLine | null => {
    const report = view.buildings.report(slot);
    return report === null ? null : { key: report };
  };

  /** What rebuilding costs, also while it is refused: the core then answers with the reason alone. */
  const rebuildCost = (slot: number, kindId: string): number => {
    const { w, h } = view.buildings;
    return Math.floor((view.placementCost(kindId, w[slot] ?? 1, h[slot] ?? 1) * content.risk.rebuildCostPercent) / 100);
  };

  const inspectRubble = (slot: number, kind: BuildingKindDef): InspectorData => {
    const answer = view.canRebuild(view.buildings.x[slot] ?? 0, view.buildings.y[slot] ?? 0);
    return {
      slot: "building", titleKey: kind.nameKey, stateKey: "ui.inspector.state.ruin", reason: reportOf(slot), actions: ["rebuild", "demolish"],
      workers: { have: 0, need: 0 }, walker: null,
      rebuild: { cost: answer.reason === null ? answer.cost : rebuildCost(slot, kind.id), reasonKey: answer.reason },
    };
  };

  const burning = (slot: number): boolean => (view.buildings.burnDays[slot] ?? 0) > 0;

  /** The fire lines of a building that can burn, to be spread into its answer. */
  const fireOf = (slot: number): { fireRisk?: FireRiskSample } => {
    // Once it burns, "a fire may start" would be nonsense: the fire has its own line.
    // An empty lot has no risk at all, so it has no bar either.
    if (!view.buildings.canCatchFire(slot) || burning(slot)) return {};
    const percent = Math.round(((view.buildings.fireRisk[slot] ?? 0) * 100) / content.risk.eventAt);
    const marked = view.buildings.fireMarked(slot);
    if (!marked) return { fireRisk: { percent, marked } };
    // With the mark: what exactly the watch lacks here (refbook/watchFacts.ts).
    const cause = watchCauseLine(watchOver(view, content, slot));
    return { fireRisk: { percent, marked, causeKey: cause.key, causeParams: cause.params } };
  };

  /** And the lines of a building whose walls wear (mission 2), told in the same way. */
  const wearOf = (slot: number): { wear?: FireRiskSample } => {
    const { buildings } = view;
    if (!buildings.canWear(slot) || burning(slot)) return {};
    const percent = Math.round(((buildings.wear[slot] ?? 0) * 100) / content.risk.eventAt);
    if (!buildings.wearMarked(slot)) return { wear: { percent, marked: false } };
    const cause = careCause(view, content, slot, "wear");
    return { wear: { percent, marked: true, causeKey: cause.key, ...(cause.params === undefined ? {} : { causeParams: cause.params }) } };
  };

  /** One building with a front can be turned while it is placed; house lots are laid out many at a time. */
  const turnable = (choice: ToolChoice): boolean =>
    choice.kind === "building" && view.hasFront(choice.id) && content.buildings.find((kind) => kind.id === choice.id)?.role !== "house";
  /** The panel's "turn", for a standing building that has a front. */
  const turnAction = (kind: BuildingKindDef): readonly InspectorActionId[] => (view.hasFront(kind.id) ? ["turn"] : []);

  /** A post whose people keep the town safe and well: its panel leads to that page of the sheet. */
  const caresFor = (kind: BuildingKindDef): boolean => content.townRisk !== null && kind.service >= 0 && (["fire", "wear", "health"] as const).some((care) => careService(content, care) === kind.service);

  const bookTopicOf = (kind: BuildingKindDef): string | null => topicOfKind(kind, content);

  const needLine = (line: SimNeedLine): NeedLine => {
    const good = line.good < 0 ? undefined : content.goods[line.good];
    const service = line.service < 0 ? undefined : content.services[line.service];
    const named = good ?? service;
    return { id: named === undefined ? line.need : `${line.need}.${named.id}`, met: line.met, ...needWords(content, line) };
  };

  /** Who lives in a house by age, in a town that raises its own; the births line only while the steward can do something about it. */
  const familyOf = (slot: number): { family?: HouseFamilySample } => {
    const family = view.houseFamily(slot);
    if (family === null) return {};
    const { children, grown, old, seekers, hold, healer } = family;
    const help = hold === null ? (healer ? null : "healer") : hold === "dry" || hold === "hungry" || hold === "sick" ? hold : null;
    return { family: { children, grown, old, seekers, places: view.city().vacancy, holdKey: help === null ? null : `ui.house.family.hold.${help}` } };
  };

  const inspectHouse = (slot: number, kind: BuildingKindDef): InspectorData | null => {
    const house = view.house(slot);
    if (house === null) return null;
    return {
      slot: "house", titleKey: (house.residents > 0 ? content.housing.tiers[house.tier]?.nameKey : undefined) ?? kind.nameKey, actions: [...turnAction(kind), "demolish"], ...fireOf(slot), ...wearOf(slot),
      stateKey: burning(slot) ? "ui.inspector.state.burning" : house.sickDays > 0 ? "ui.inspector.state.sick" : house.residents > 0 ? null : house.arriving > 0 ? "ui.inspector.state.awaited" : "ui.inspector.state.vacant",
      // The sign over a sick house says the rest: for how long, and what helps. That a house is about
      // to fall is the first sentence of what the guide says about it (guide/houseNeeds.ts).
      reason: reportOf(slot) ?? (house.sickDays > 0 ? { key: "sign.sick.wrong" } : null),
      tierKey: content.housing.tiers[house.tier]?.nameKey ?? null,
      residents: house.residents,
      capacity: house.capacity,
      ...familyOf(slot),
      needs: house.needs.map(needLine),
      // The best housing has no next step: an answer, not a gap.
      next: house.nextNeeds === null ? { tierKey: null, lines: [] } : { tierKey: content.housing.tiers[house.tier + 1]?.nameKey ?? null, lines: house.nextNeeds.map(needLine) },
    };
  };

  /**
   * Why a crop stays on its plot, and why a stall gets nothing: the core's own cause, with a
   * link to where it is mended (the store at fault, or the break in the road), so that the
   * panel, the Herald's card and the sign name one cause.
   */
  const haulReason = (slot: number, side: "cart" | "supply"): ReasonLine | null => {
    const report = reportOf(slot);
    // One key opens every reserve: it stands on the page of the stores (D_granary_reserve).
    if (report?.key === "report.store.held") return { ...report, showMe: { page: "stores" } };
    if (report?.key !== (side === "cart" ? "report.cart.nowhere" : "report.store.nothing")) return report;
    const words = haulWords(view, content, slot, side);
    if (words === null) return report;
    const { building, x, y } = words.place;
    return { ...words.cause, ...(building < 0 ? { showMe: { look: { x, y } } } : building === view.buildings.idAt(slot) ? {} : { showMe: { select: { kind: "building", id: building } } }) };
  };

  const kindOfPlot = (slot: number): BuildingKindDef["plot"] => content.buildings[view.buildings.kind[slot] ?? -1]?.plot ?? null;

  /** What a Keeper adds to what is made or cut here, by name (D_keepers_page): the figures of the panel hold it already. */
  const boonNotes = (what: "harvest" | "output", good: number): { key: TextKey; params: TextParams }[] =>
    keepersHere(view, content).flatMap(({ def, answer }) => answer.boons.filter((boon) => boon.active && boon.what === what && boon.good === good)
      .map((boon) => ({ key: `ui.inspector.boon.${what}`, params: { keeper: { key: def.nameKey }, percent: boon.amount } })));

  /** What the panel of a shrine says of its Keeper: the town's own standing, and what of the offering lies in this one. */
  const shrineOf = (slot: number, here: ReturnType<typeof keeperOfKind>): ShrineSample | undefined => {
    if (here === undefined) return undefined;
    const { def, answer } = here;
    return {
      id: def.id, keeperKey: def.nameKey, bond: answer.bond, most: MOST_CORDS, outcome: outcomeOf(here)?.kind ?? null,
      percent: tendedPercent(answer), need: content.keepers?.tendedPercent ?? 0, goodKey: content.goods[def.offering]?.nameKey ?? "",
      here: view.buildings.stock(slot, def.offering), held: answer.offering.held, amount: answer.offering.amount, daysLeft: answer.next?.daysLeft ?? null,
    };
  };

  const inspectPlot = (slot: number, titleKey: TextKey): InspectorData | null => {
    const plot = view.plot(slot);
    if (plot === null) return null;
    const b = view.buildings;
    // Whether the flood reaches the plot, in words (the bar alone read as "no flood yet").
    const reason = haulReason(slot, "cart");
    // What helps against it: a building's sign says that, and a plot has no sign.
    const help = reason?.key.startsWith("report.cart.") === true ? (haulWords(view, content, slot, "cart")?.help ?? null) : null;
    const notes: { key: TextKey; params?: TextParams; warn?: boolean }[] =
      floodOutlook({ x: b.x[slot] ?? 0, y: b.y[slot] ?? 0, w: b.w[slot] ?? 1, h: b.h[slot] ?? 1 }).map((line) => ({ key: line.key, ...(line.params === undefined ? {} : { params: line.params }), warn: line.warn }));
    // A crop that no store can take stays on the plot: said before the harvest, while it can be mended.
    const category = content.goods[plot.good]?.category;
    let storeReady = false;
    for (let other = 0; other < b.slots && !storeReady; other++) {
      const storage = b.alive[other] === 1 && b.ruin[other] !== RUIN_RUBBLE ? content.buildings[b.kind[other] ?? -1]?.storage : null;
      storeReady = storage != null && category !== undefined && storage.accepts.includes(category) && b.hasRoadAccess(other) && b.stockTotal(other) < storage.capacity;
    }
    if (help !== null) notes.unshift({ key: help.key, ...(help.params === undefined ? {} : { params: help.params }) });
    if (!storeReady && plot.state !== 2) notes.push({ key: "ui.inspector.plot.note.noStore", warn: true });
    // Why the fertility falls and what to do (browser round 2, first-time player D-1: the
    // panel went 60 %, 30 %, 0 % and named no cause). The numbers are the rules' own.
    const silt = { spend: kindOfPlot(slot)?.harvestSpendPercent ?? 0, keep: content.flood.fertilityCarryOverPercent };
    const crop = works?.crop(slot);
    const spread = works?.spread(slot);
    const here = floodOutlook.chance({ x: b.x[slot] ?? 0, y: b.y[slot] ?? 0, w: b.w[slot] ?? 1, h: b.h[slot] ?? 1 });
    notes.push(...boonNotes("harvest", -1));
    if (view.flood.active) notes.push(here.sure ? { key: "ui.inspector.plot.note.silt.sure", params: silt } : { key: "ui.inspector.plot.note.silt.unsure", params: silt, warn: true });
    return {
      slot: "plot", titleKey, actions: ["demolish"], bookTopic: "plots", ...(crop === undefined ? {} : { crop }), ...(spread === undefined ? {} : { spread }),
      // The grain is cut in the month before the harvest is counted, and a crew is seen at it (evening builder D-16).
      stateKey: plot.state === 1 && plot.hands > 0 && view.date().monthIndex === (kindOfPlot(slot)?.harvestMonth ?? 0) - 1 ? "ui.inspector.plot.state.reaping" : (PLOT_STATE_KEYS[plot.state] ?? null),
      reason,
      tiles: plot.tiles,
      cropKey: content.goods[plot.good]?.nameKey ?? null,
      // What the rules will most likely give with the hands the town has; a full crew's yield beside it.
      expectedYield: plot.expected,
      yieldAtFullCrew: plot.expectedFullCrew,
      hands: plot.handsNeeded > 0 ? { have: plot.hands, need: plot.handsNeeded, idle: plot.state === 0 } : null,
      factors: { fertility: plot.fertilityPermille / 10, staffing: plot.staffingPermille / 10, floodReach: plot.floodReachPermille / 10 },
      feeds: plot.feedsResidents,
      notes,
    };
  };

  const inspectBuilding = (id: number): InspectorData | null => {
    const buildings = view.buildings;
    const slot = buildings.slotOf(id);
    if (slot < 0) return null;
    const kind = content.buildings[buildings.kind[slot] ?? -1];
    if (kind === undefined) return null;
    if (buildings.ruin[slot] === RUIN_RUBBLE) return inspectRubble(slot, kind);
    if (kind.role === "house") return inspectHouse(slot, kind);
    if (kind.role === "farm_plot") return inspectPlot(slot, kind.nameKey);
    // A stall that holds goods is not idle for want of goods: it hands out what it holds, and
    // only its buyer found the stores empty (browser round 2, breaker D-7: "idle, the stores
    // do not hold what is needed" over "in stock: barley, 16").
    const said = haulReason(slot, "supply");
    const bare = buildings.report(slot);
    const cut = (bare === "report.store.nothing" || bare === "report.store.held") && buildings.stockTotal(slot) > 0 && said !== null ? said : null;
    const own: ReasonLine | null = cut === null ? said : null;
    const keeper = keeperOfKind(view, content, kind);
    const told = town === null || burning(slot) ? own : town.reason(slot, kind, own);
    // A shrine without hands says which work got them first, and leads to the order of work (D_keepers_page).
    const reason = keeper !== undefined && (told?.key === "report.noWorkers" || told?.key === "report.idle")
      ? handsLine(view, content, kind.sector, { have: buildings.workers(slot), need: buildings.workersNeeded(slot) }) : (works?.hold(slot) ?? told);
    const [recipe, silt, season, lodge, site] = [works?.recipe(slot), works?.silt(slot), works?.season(slot), works?.lodge(slot), works?.site(slot)];
    const shrine = shrineOf(slot, keeper);
    const gifts = kind.producer == null ? [] : kind.producer.recipes.slice(0, 1).flatMap((recipe) => boonNotes("output", recipe.output.good));
    // That it is the last it will get is worth a word, and why: an empty store, or a road.
    const lastStock = cut !== null;
    const need = buildings.workersNeeded(slot);
    const walkerId = buildings.walkerOf(slot);
    const walkerSlot = walkerId < 0 ? -1 : view.walkers.slotOf(walkerId);
    const walkerKind = walkerSlot < 0 ? undefined : content.walkers.kinds[view.walkers.kind[walkerSlot] ?? -1];
    const holdsGoods = kind.role === "storage" || kind.role === "vendor";
    // A water source has no workers, no stock and no walker: without these two lines its panel would be empty.
    const water = kind.water === null
      ? {}
      : {
          purposeKey: "ui.inspector.building.waterSource" as TextKey, purposeParams: { reach: { key: "guide.span.tiles", count: kind.water.radius } },
          housesServed: buildings.housesServed(slot),
        };
    // A building that sends a patrol walker: how its round goes and what it covers (refbook/watchFacts.ts).
    // "Show" of a card about a street that is cut leads here: the panel says the same (D_families_and_waiting).
    const inTheStreet = cutsStreet(view, content, slot);
    // A pack donkey bought from the visiting caravan lives here (D_visiting_caravan).
    const donkey = buildings.packAnimal[slot] === 1;
    const making = town?.making(slot, kind);
    const store = town?.store(slot, kind);
    const switched = town?.switchOf(slot);
    // Nobody sets out from a building that is switched off.
    const round = (switched?.off ?? null) === null ? roundOf(view, content, slot) : null;
    return {
      slot: "building", titleKey: kind.nameKey, reason,
      actions: [...(switched === undefined || switched.off === "sector" ? [] : [switched.off === null ? "switchOff" as const : "switchOn" as const]), ...turnAction(kind), "demolish"],
      ...(town === null || kind.water !== null ? {} : { purposeKey: orderWords(mission ?? undefined, purposeKeyOf(kind.nameKey)) }),
      ...(making === undefined ? {} : { making }), ...(store === undefined ? {} : { store }), ...(switched === undefined ? {} : { switch: switched }), ...(shrine === undefined ? {} : { shrine }),
      ...(recipe === undefined ? {} : { recipe }), ...(silt === undefined ? {} : { silt }), ...(season === undefined ? {} : { season }), ...(lodge === undefined ? {} : { lodge }), ...(site === undefined ? {} : { site }),
      ...(shrine !== undefined ? { page: "keepers" as const } : content.town !== null && buildings.kind[slot] === content.town.taxHall ? { page: "treasury" as const } : kind.storage != null && kind.storage.trades != null ? { page: "trade" as const } : caresFor(kind) ? { page: "care" as const } : content.town !== null && kind.storage !== null ? { page: "stores" as const } : {}), ...fireOf(slot), ...wearOf(slot), ...water,
      ...(round === null && cut === null && !inTheStreet && !donkey && gifts.length === 0 ? {} : {
        notes: [
          ...gifts,
          ...(donkey ? [{ key: "ui.inspector.store.donkey", params: { hands: { key: "shop.hands", count: need }, without: need + (kind.storage?.packAnimalHands ?? 0) } }] : []),
          ...(inTheStreet ? [{ key: "herald.haul.advice.apart.building", params: { building: { key: kind.nameKey } }, warn: true }] : []),
          ...(cut === null || cut.key === "report.supply.noStore" ? [] : [{ key: cut.key, ...(cut.params === undefined ? {} : { params: cut.params }), warn: true }]),
          ...(round === null ? [] : town === null ? roundNotes(round) : shortRoundNotes(round)),
        ],
      }),
      ...(bookTopicOf(kind) === null ? {} : { bookTopic: bookTopicOf(kind) as string }),
      ...(lastStock ? { purposeKey: (cut?.key === "report.supply.noStore" ? "ui.inspector.vendor.lastStock" : "ui.inspector.vendor.lastStock.cut") as TextKey } : {}),
      stateKey: burning(slot) ? "ui.inspector.state.burning" : need === 0 ? null : buildings.efficiency(slot) > 0 && reason === null ? "ui.inspector.state.working" : reason === null ? null : "ui.inspector.state.idle",
      workers: { have: buildings.workers(slot), need },
      walker: walkerKind === undefined ? null : { nameKey: walkerKind.nameKey, ref: { kind: "walker", id: walkerId } },
      ...(holdsGoods
        ? { stock: content.goods.flatMap((good, index) => (buildings.stock(slot, index) > 0 ? [{ goodKey: good.nameKey, amount: buildings.stock(slot, index) }] : [])) }
        : {}),
    };
  };

  /** Where a walker is going, in words: a building, the round of a patrol, or out of the valley. */
  const walkerTarget = (slot: number): TextKey | null => {
    const task = WALKER_TASKS[view.walkers.state[slot] ?? -1];
    if (task === "patrol") return "ui.inspector.walker.round";
    if (task === "leave" || task === "part" || task === "sailOut") return "ui.inspector.walker.away";
    const target = view.walkers.targetOf(slot);
    const goal = view.buildings.slotOf(target >= 0 ? target : task === "return" ? view.walkers.ownerOf(slot) : -1);
    return goal < 0 ? null : (content.buildings[view.buildings.kind[goal] ?? -1]?.nameKey ?? null);
  };

  const inspectWalker = (id: number): InspectorData | null => {
    const walkers = view.walkers;
    const slot = walkers.slotOf(id);
    if (slot < 0) return null;
    const kind = content.walkers.kinds[walkers.kind[slot] ?? -1];
    if (kind === undefined) return null;
    const ownerId = walkers.ownerOf(slot);
    const ownerSlot = ownerId < 0 ? -1 : view.buildings.slotOf(ownerId);
    const owner = ownerSlot < 0 ? undefined : content.buildings[view.buildings.kind[ownerSlot] ?? -1];
    const good = content.goods[walkers.goodOf(slot)];
    const carriesKey = options.carriesKey?.(kind.id, (walkers.amount[slot] ?? 0) > 0) ?? null;
    // A caravan belongs to no building here: it comes from its own land, to the store it trades by (D_visiting_caravan).
    // So do the guests from a far land (D_far_guests).
    const guests = view.mission.guests();
    const visit = view.mission.visitors() ?? guests;
    const visitor = visit?.walker === id;
    const store = visitor && visit.stage !== "leaving" ? view.buildings.slotOf(visit.store) : -1;
    // Nor does the procession of a Keeper's feast, which comes from the Keeper's shrine (D_keepers_feast).
    const party = view.mission.keepers().find((keeper) => keeper.feast.walker === id);
    const shrine = party === undefined ? undefined : content.buildings.find((one) => one.service === content.keepers?.keepers[party.keeper]?.service);
    return {
      // GAP: generated personal names (FR-WALK-05); the title is the walker kind for now.
      slot: "walker", titleKey: kind.nameKey, stateKey: null, reason: null, actions: ["follow"], ...(followed?.kind === "walker" && followed.id === id ? { following: true } : {}), roleKey: kind.nameKey,
      home: visitor ? { nameKey: guests === null ? callerOf(content, view).homeKey : `guest.${kind.id}.home`, ref: null } : shrine !== undefined ? { nameKey: shrine.nameKey, ref: null } : owner === undefined ? null : { nameKey: owner.nameKey, ref: { kind: "building", id: ownerId } },
      load: good === undefined ? { goodKey: null, amount: 0 } : { goodKey: good.nameKey, amount: walkers.amount[slot] ?? 0 },
      ...(carriesKey === null ? {} : { carriesKey }),
      targetKey: visitor ? (store < 0 ? "ui.inspector.walker.away" : (content.buildings[view.buildings.kind[store] ?? -1]?.nameKey ?? null)) : party !== undefined ? `ui.inspector.walker.feast.${party.feast.stage}` : walkerTarget(slot),
    };
  };

  /** The panel of a house that a click on one of its people opened offers to follow that person. */
  const withResident = (data: InspectorData | null, target: SelectionRef & { readonly kind: "building" }): InspectorData | null => {
    if (data?.slot !== "house" || target.resident === undefined) return data;
    const following = followed?.kind === "building" && followed.id === target.id && followed.resident === target.resident;
    return { ...data, actions: ["follow", ...data.actions], ...(following ? { following } : {}) };
  };

  const openConfirm = (request: Omit<ConfirmSample, "id">, yes: (() => void) | null): void => {
    confirm = { ...request, id: nextId++ };
    onYes = yes;
    push();
  };
  const closeConfirm = (): void => {
    onYes = null;
    if (confirm === null) return;
    confirm = null;
    push();
  };

  return {
    calendar,
    subscribe(next) {
      listener = next;
      push();
      return () => {
        if (listener === next) listener = null;
      };
    },
    enqueueCommand(command: Command) {
      loop.enqueue(command);
    },
    setSpeed(speed: SpeedStep) {
      loop.setSpeed(speed);
    },
    setPaused(paused) {
      loop.setPaused(paused);
    },
    chooseTool(choice) {
      shell.chooseTool?.(choice);
    },
    undoLast() {
      shell.undoLast?.();
    },
    answerConfirm(accepted) {
      if (onYes !== null) {
        const yes = onYes;
        closeConfirm();
        if (accepted) yes();
        return;
      }
      shell.answerConfirm?.(accepted);
    },
    select(next) {
      shell.select?.(next);
    },
    inspect(target) {
      const data = target.kind === "tile" ? inspectTile(target.x, target.y) : target.kind === "building" ? withResident(inspectBuilding(target.id), target) : inspectWalker(target.id);
      return data === null || shell.layerWords === undefined ? data : { ...data, ...shell.layerWords(target) };
    },
    inspectorAction(target, action) {
      shell.inspectorAction?.(target, action);
    },
    setStoreLimit(target, good, limit) {
      shell.setStoreLimit?.(target, good, limit);
    },
    copyStoreLimits(target) {
      shell.copyStoreLimits?.(target);
    },
    showLens(lens) {
      shell.showLens?.(lens);
    },
    lookAt(x, y) {
      shell.lookAt?.(x, y);
    },

    turnView(direction) {
      shell.turnView?.(direction);
    },
    zoomView(direction) {
      shell.zoomView?.(direction);
    },
    confirmDraft() {
      shell.confirmDraft?.();
    },
    discardDraft() {
      shell.discardDraft?.();
    },
    turnTool() {
      shell.turnTool?.();
    },
    dismissRefusal() {
      if (refusal === null) return;
      refusal = null;
      push();
    },

    connectShell(next) {
      shell = { ...shell, ...next };
    },
    setTool(choice) {
      tool = choice;
      push();
    },
    setSelection(next) {
      selection = next;
      push();
    },
    setFollowed(next) {
      followed = next;
      push();
    },
    showRefusal(reasonKey, x, y, params) {
      refusal = {
        id: nextId++, reasonKey, x, y, untilMs: clock.now() + tunables.refusalSeconds * 1000,
        ...(params === undefined ? {} : { reasonParams: params }),
      };
      push();
    },
    clearRefusal() {
      if (refusal === null) return;
      refusal = null;
      push();
    },
    offerUndo(nameKey, hintKey, stands) {
      undo = { nameKey, hotkey: caps.undo, untilMs: clock.now() + tunables.undoChipSeconds * 1000, ...(hintKey === undefined ? {} : { hintKey }), ...(stands === undefined ? {} : { stands }) };
      push();
    },
    clearUndo() {
      if (undo === null) return;
      undo = null;
      push();
    },
    setHint(next) {
      hint = next;
      dirty = true;
    },
    setDraft(next) {
      draft = next;
      push();
    },
    declineOrder() {
      const order = view.mission.order();
      if (order === null || order.answered || confirm !== null) return;
      openConfirm({
        titleKey: "ui.confirm.order.title", lines: [{ key: "ui.confirm.order.line", params: { units: order.asked } }],
        acceptKey: "ui.confirm.order.accept", declineKey: "ui.confirm.order.decline",
      }, () => loop.enqueue({ kind: "answerWareOrder", answer: "none" }));
    },
    askConfirm: (request) => openConfirm(request, null),
    clearConfirm: closeConfirm,
    sample,
    sampleNow: push,
    get samplesSent() {
      return samplesSent;
    },
    dispose() {
      for (const stop of stops) stop();
      listener = null;
    },
  };
}
