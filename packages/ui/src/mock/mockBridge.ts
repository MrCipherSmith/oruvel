// A stand-in bridge with invented sample values, for the demo page, the component tests and
// for mounting the shell in the game before the systems behind these values exist. It holds
// one sample, sends it to the listener on every change, and records what the interface
// asks for. The values are placeholders, not rule numbers.

import type { CalendarDef } from "@rc/content";
import type { Command } from "@rc/sim-core";

import { BUILD_CATEGORIES } from "../bridge";
import type {
  BuildCategoryId, BuildEntrySample, BuildListSample, InspectorActionId, InspectorData, InspectorSlot, SelectionRef,
  SpeedStep, ToolChoice, UiBridge, UiSample,
} from "../bridge";
import { daysPerYear } from "../calendarDate";

export interface MockBridge extends UiBridge {
  /** Commands the interface queued, in order. */
  readonly commands: Command[];
  /** Panel failures the interface reported. */
  readonly panelErrors: string[];
  /** Inspector footer actions the interface asked for. */
  readonly inspectorActions: InspectorActionId[];
  /** What a store was told: a good and its limit, or "copy". */
  readonly storeOrders: (readonly [good: string, limit: number | null] | "copy")[];
  /** Lenses that "show me" links asked for. */
  readonly lenses: string[];
  /** Undo requests, counted. */
  readonly undoRequests: { count: number };
  /** Answers to confirmations, in order. */
  readonly confirmAnswers: boolean[];
  /** What `inspect` answers per selection; set by the demo page and the tests. */
  inspectorAnswer: (selection: SelectionRef) => InspectorData | null;
  current(): UiSample;
  /** Changes some values and sends the new sample. */
  set(patch: Partial<UiSample>): void;
}

const MOCK_LEVEL_SAMPLES = 60;
const MOCK_LEVEL_MAX = 6;

/** A level curve that rises, stands and falls within the first season and is low after it. */
export function mockLevels(calendar: CalendarDef, peak: number): number[] {
  const first = calendar.seasons[0];
  const months = calendar.months.length;
  const floodShare = first === undefined || months === 0 ? 0 : first.monthCount / months;
  const levels: number[] = [];
  for (let i = 0; i < MOCK_LEVEL_SAMPLES; i++) {
    const within = floodShare > 0 ? i / MOCK_LEVEL_SAMPLES / floodShare : 2;
    const rise = Math.min(1, within / 0.4);
    const fall = Math.min(1, (1 - within) / 0.4);
    const share = within >= 1 ? 0 : Math.max(0, Math.min(rise, fall));
    levels.push(Math.round(peak * share * (3 - 2 * share) * share * 100) / 100);
  }
  return levels;
}

export function mockSample(calendar: CalendarDef): UiSample {
  const days = calendar.daysPerMonth;
  const season = (index: number): number | null => {
    const found = calendar.seasons[index];
    return found === undefined ? null : found.firstMonth * days;
  };
  return {
    year: 6,
    dayOfYear: Math.min(Math.max(0, daysPerYear(calendar) - 1), 4 * days + 13),
    funds: 1240,
    fundsMonthlyChange: 85,
    population: 312,
    vacancy: 18,
    mood: { nameKey: "mood.step.3", step: 4, steps: 5 },
    food: { state: "lasts", months: 7, harvestMonths: 3, gone: false, line: { key: "council.stores.food.lasts" }, fields: { key: "council.stores.fields", params: { feeds: { key: "council.span.people", count: 330 }, people: 312 } } },
    river: {
      levels: mockLevels(calendar, 4),
      levelMax: MOCK_LEVEL_MAX,
      forecast: { nameKey: "flood.strength.generous.name", step: 4, steps: 5, seasonIndex: 0, confidencePercent: 70 },
      sowingDay: season(1),
      harvestDay: season(2),
    },
    paused: false,
    speed: 2,
    effectiveSpeed: 2,
    goals: [
      { id: "population", kind: "population", labelKey: "goal.population.label", value: 312, target: 400, met: false },
      { id: "food", kind: "stock", labelKey: "goal.foodStock.label", value: 340, target: 300, met: true },
      { id: "knot", labelKey: "goal.knot.label", labelParams: { knot: { key: "knot.full_larders.name" } }, value: 0, target: 1, met: false, flag: true },
    ],
  };
}

const entry = (
  kind: ToolChoice["kind"], id: string, nameKey: string, cost: number, hotkey: string, more: Partial<BuildEntrySample> = {},
): BuildEntrySample => ({
  choice: { kind, id }, nameKey, purposeKey: `${nameKey.slice(0, -".name".length)}.purpose`, cost, costPer: "each", unmet: [], hotkey, ...more,
});

/** A dock like the first mission's: five categories hold something, four are still locked. The plot stands beside the well, so that there are two trays of two cards. */
export function mockBuildList(): BuildListSample {
  const entries: Partial<Record<BuildCategoryId, BuildEntrySample[]>> = {
    roads: [entry("road", "road_dirt", "road.road_dirt.name", 3, "F", { costPer: "tile" })],
    homes: [entry("building", "house_lot", "building.house_lot.name", 10, "F")],
    water_food: [
      entry("building", "well", "building.well.name", 20, "F"),
      entry("building", "flood_plot", "building.flood_plot.name", 2, "V", { costPer: "tile" }),
    ],
    stores_trade: [
      entry("building", "granary", "building.granary.name", 80, "F", {
        unmet: [{ key: "ui.tray.unmet.funds", params: { missing: 35 } }],
      }),
      entry("building", "food_stall", "building.food_stall.name", 25, "V"),
    ],
    care: [entry("building", "watch_post", "building.watch_post.name", 30, "F")],
  };
  return {
    categories: BUILD_CATEGORIES.map((id, index) => ({ id, hotkey: String(index + 1), entries: entries[id] ?? [] })),
  };
}

/** One invented answer per inspector slot, with every part of the slot filled. */
export function mockInspector(slot: InspectorSlot): InspectorData {
  switch (slot) {
    case "house":
      return {
        slot, titleKey: "building.house_lot.name", stateKey: null,
        reason: { key: "guide.house.verdict.falling", params: { need: { key: "good.barley.name" }, months: { key: "guide.span.months", count: 2 } }, showMe: { lens: "food" } },
        actions: ["demolish"], tierKey: "housing.tier.mud_hut.name", residents: 7, capacity: 8,
        needs: [
          { id: "water", labelKey: "service.clean_water.name", met: true },
          { id: "food", labelKey: "good.barley.name", met: false, showMe: { select: { kind: "building", id: 4 } } },
        ],
        next: {
          tierKey: "housing.tier.brick_cottage.name",
          lines: [
            { id: "pottery", labelKey: "good.pottery.name", met: false, showMe: { lens: "goods" } },
            { id: "fire_watch", labelKey: "service.fire_watch.name", met: true },
          ],
        },
      };
    case "building":
      return {
        slot, titleKey: "building.granary.name", stateKey: "ui.inspector.state.idle",
        reason: { key: "route.notOnRoad", showMe: { lens: "roads" } }, actions: ["demolish"],
        workers: { have: 2, need: 6 }, walker: { nameKey: "walker.carter.name", ref: { kind: "walker", id: 9 } },
      };
    case "plot":
      return {
        slot, titleKey: "building.flood_plot.name", stateKey: "ui.inspector.state.working", reason: null, actions: ["demolish"],
        tiles: 16, cropKey: "good.barley.name", expectedYield: 58, factors: { fertility: 72, staffing: 100, floodReach: 85 }, feeds: 14,
      };
    case "walker":
      return {
        slot, titleKey: "walker.carter.name", stateKey: null, reason: null, actions: ["follow"], roleKey: "walker.carter.name",
        home: { nameKey: "building.flood_plot.name", ref: { kind: "building", id: 3 } },
        load: { goodKey: "good.barley.name", amount: 12 }, targetKey: "building.granary.name",
      };
    case "tile":
      return {
        slot, titleKey: "terrain.floodplain.name", stateKey: null, reason: null, actions: [], x: 41, y: 17,
        terrainKey: "terrain.floodplain.name", roadKey: "road.road_dirt.name", height: 2, fertilityPercent: 64, waterDepth: 0, desirability: -3,
      };
  }
}

const MOCK_SLOTS: Readonly<Record<SelectionRef["kind"], InspectorSlot>> = { tile: "tile", building: "building", walker: "walker" };

export function createMockBridge(calendar: CalendarDef, start: Partial<UiSample> = {}): MockBridge {
  let sample: UiSample = { ...mockSample(calendar), ...start };
  let listener: ((sample: UiSample) => void) | null = null;
  const commands: Command[] = [];
  const panelErrors: string[] = [];
  const inspectorActions: InspectorActionId[] = [];
  const storeOrders: (readonly [good: string, limit: number | null] | "copy")[] = [];
  const lenses: string[] = [];
  const undoRequests = { count: 0 };
  const confirmAnswers: boolean[] = [];
  const set = (patch: Partial<UiSample>): void => {
    sample = { ...sample, ...patch };
    listener?.(sample);
  };
  const mock: MockBridge = {
    calendar,
    commands,
    panelErrors,
    inspectorActions,
    storeOrders,
    lenses,
    undoRequests,
    confirmAnswers,
    inspectorAnswer: (selection) => mockInspector(MOCK_SLOTS[selection.kind]),
    current: () => sample,
    set,
    subscribe(next) {
      listener = next;
      next(sample);
      return () => {
        listener = null;
      };
    },
    enqueueCommand(command) {
      commands.push(command);
    },
    setSpeed(speed: SpeedStep) {
      set({ speed, effectiveSpeed: sample.paused ? 0 : speed });
    },
    setPaused(paused) {
      set({ paused, effectiveSpeed: paused ? 0 : sample.speed });
    },
    reportPanelError(panel) {
      panelErrors.push(panel);
    },
    chooseTool(choice) {
      set({ tool: choice === null ? null : { choice } });
    },
    undoLast() {
      undoRequests.count += 1;
      set({ undo: null });
    },
    answerConfirm(accepted) {
      confirmAnswers.push(accepted);
      set({ confirm: null });
    },
    select(selection) {
      set({ selection });
    },
    inspect(selection) {
      return mock.inspectorAnswer(selection);
    },
    inspectorAction(_selection, action) {
      inspectorActions.push(action);
    },
    setStoreLimit(_selection, good, limit) {
      storeOrders.push([good, limit]);
    },
    copyStoreLimits() {
      storeOrders.push("copy");
    },
    showLens(lens) {
      lenses.push(lens);
    },
  };
  return mock;
}
