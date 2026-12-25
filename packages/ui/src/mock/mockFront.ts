// A stand-in front bridge with invented saves, for the demo page and the component tests.
// It keeps one state, sends it on every change, records what the interface asks for, and
// does what a save store would do to the list on "delete" and "dismiss". No storage here.
//
// Missions 2 and 3 are not in the content yet: their towns appear under `ui.demo.*` keys,
// placeholders of this mock only. Their texts are in demoTexts.json beside this file, not in
// the shipped catalogues, and are added when the mock saves are made.

import type { CalendarDef } from "@rc/content";

import { daysPerYear } from "../calendarDate";
import type { ContinueSave, FrontBridge, FrontState, SaveCity, SaveEntry } from "../front";
import { addTexts } from "../text/runtime";
import demoTexts from "./demoTexts.json";

export const MOCK_VERSION = "0.4.2";

/** 22 December 2026, 21:47 UTC: the newest mock save. */
const NEWEST_MS = Date.UTC(2026, 11, 22, 21, 47);
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Names "typed by the player" for the manual saves; the demo page passes its language's. */
export interface MockSaveNames {
  readonly beforeBuild: string;
  readonly laptopCopy: string;
  readonly firstHarvest: string;
}

const DEFAULT_NAMES: MockSaveNames = {
  beforeBuild: "Before the stair",
  laptopCopy: "Copy from the laptop",
  firstHarvest: "First harvest",
};

export function mockSaveCities(calendar: CalendarDef, names: MockSaveNames = DEFAULT_NAMES): SaveCity[] {
  addTexts(demoTexts);
  const days = calendar.daysPerMonth;
  const last = Math.max(0, daysPerYear(calendar) - 1);
  const day = (month: number, dayOfMonth: number): number => Math.min(last, month * days + dayOfMonth - 1);
  const good = (entry: Omit<SaveEntry, "condition">): SaveEntry => ({ ...entry, condition: "good" });
  return [
    {
      id: "tehal",
      townKey: "ui.demo.town.tehal",
      missionKey: "ui.demo.mission.tehal",
      saves: [
        good({ id: "tehal-auto-2", kind: "auto", year: 6, dayOfYear: day(4, 14), population: 742, playSeconds: 22_320, savedAtMs: NEWEST_MS }),
        good({
          id: "tehal-manual-1", kind: "manual", name: names.beforeBuild, year: 6, dayOfYear: day(3, 20), population: 718,
          playSeconds: 21_060, savedAtMs: NEWEST_MS - 21 * MINUTE_MS,
        }),
        good({
          id: "tehal-year-6", kind: "checkpoint", year: 6, dayOfYear: day(0, 1), population: 655, playSeconds: 19_860,
          savedAtMs: NEWEST_MS - 41 * MINUTE_MS,
        }),
      ],
    },
    {
      id: "soku",
      townKey: "ui.demo.town.soku",
      missionKey: "ui.demo.mission.soku",
      saves: [
        {
          id: "soku-copy", kind: "manual", name: names.laptopCopy, year: 9, dayOfYear: day(7, 6), population: 604, playSeconds: 14_700,
          savedAtMs: NEWEST_MS - 2 * DAY_MS - 5 * HOUR_MS, condition: "newer", writtenBy: "0.5.0",
        },
        {
          id: "soku-auto-3", kind: "auto", year: 8, dayOfYear: day(8, 17), population: 571, playSeconds: 13_920,
          savedAtMs: NEWEST_MS - 3 * DAY_MS + 23 * MINUTE_MS, condition: "damaged",
        },
        good({
          id: "soku-year-8", kind: "checkpoint", year: 8, dayOfYear: day(0, 1), population: 540, playSeconds: 12_660,
          savedAtMs: NEWEST_MS - 3 * DAY_MS,
        }),
      ],
    },
    {
      id: "naveth",
      townKey: "mission.m01_first_furrow.town",
      missionKey: "mission.m01_first_furrow.title",
      saves: [
        good({
          id: "naveth-manual-1", kind: "manual", name: names.firstHarvest, year: 3, dayOfYear: day(8, 3), population: 268, playSeconds: 4_320,
          savedAtMs: NEWEST_MS - 8 * DAY_MS - 2 * HOUR_MS, devCommands: true,
        }),
        good({
          id: "naveth-year-3", kind: "checkpoint", year: 3, dayOfYear: day(0, 1), population: 214, playSeconds: 3_480,
          savedAtMs: NEWEST_MS - 8 * DAY_MS - 2 * HOUR_MS - 14 * MINUTE_MS,
        }),
      ],
    },
  ];
}

/** The newest save that can be loaded, as the shell would name it for "Continue". */
export function latestGoodSave(cities: readonly SaveCity[]): ContinueSave | null {
  let found: ContinueSave | null = null;
  let newest = -Infinity;
  for (const city of cities) {
    for (const save of city.saves) {
      if (save.condition !== "good" || save.year === null || save.dayOfYear === null || save.savedAtMs <= newest) continue;
      newest = save.savedAtMs;
      found = { saveId: save.id, townKey: city.townKey, year: save.year, dayOfYear: save.dayOfYear };
    }
  }
  return found;
}

export function mockFrontState(calendar: CalendarDef, names?: MockSaveNames): FrontState {
  const cities = mockSaveCities(calendar, names);
  return { continueSave: latestGoodSave(cities), cities, storageNotice: true };
}

export interface MockFrontBridge extends FrontBridge {
  /** What the interface asked for, in order: "load tehal-auto-2", "new", "import"... */
  readonly calls: string[];
  current(): FrontState;
  set(patch: Partial<FrontState>): void;
}

export function createMockFrontBridge(calendar: CalendarDef, start: Partial<FrontState> = {}): MockFrontBridge {
  let state: FrontState = { ...mockFrontState(calendar), ...start };
  let listener: ((state: FrontState) => void) | null = null;
  const calls: string[] = [];
  const set = (patch: Partial<FrontState>): void => {
    state = { ...state, ...patch };
    listener?.(state);
  };
  return {
    calendar,
    version: MOCK_VERSION,
    calls,
    current: () => state,
    set,
    subscribe(next) {
      listener = next;
      next(state);
      return () => {
        listener = null;
      };
    },
    continueGame(saveId) {
      calls.push(`continue ${saveId}`);
    },
    newGame() {
      calls.push("new");
    },
    openSettings() {
      calls.push("settings");
    },
    loadSave(saveId) {
      calls.push(`load ${saveId}`);
    },
    exportSave(saveId) {
      calls.push(`export ${saveId}`);
    },
    deleteSave(saveId) {
      calls.push(`delete ${saveId}`);
      const cities = state.cities
        .map((city) => ({ ...city, saves: city.saves.filter((save) => save.id !== saveId) }))
        .filter((city) => city.saves.length > 0);
      set({ cities, continueSave: latestGoodSave(cities) });
    },
    importSave() {
      calls.push("import");
    },
    dismissStorageNotice() {
      calls.push("dismiss-notice");
      set({ storageNotice: false });
    },
  };
}
