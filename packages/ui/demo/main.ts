// Demo page of the interface shell (M1-33, M1-34): the shell over a plain surface, fed by
// the mock bridge. Query parameters:
//   lang=ru|en        language (default ru)
//   long=1            the pseudo-long catalogue of the chosen language (FR-I18N-06)
//   scale=100|115|130 interface scale (FR-A11Y-01)
//   goals=N           number of goal pills, 0 to 6 (default: the mock's three)
//   paused=1          start paused
//   fail=goals        make the goals panel throw, to see its fallback
//   dock=0            no build dock (default: the mock's dock, as in the first mission)
//   tray=<category>   open the tray of a dock category (for example stores_trade)
//   tool=<id>         hold the tool of a building or road id; tool=demolish for the demolish tool
//   inspect=<slot>    open the inspector with the mock answer for house, building, plot, walker or tile
//   undo=1            show the undo chip
//   refuse=<x>,<y>    show a refusal message at that screen point
//   confirm=1         show the demolish confirmation
//   gaps=1            mark the values the simulation does not provide yet
//   screen=title|saves the front screens instead of the in-game shell, fed by the mock
//                     front bridge; with it:
//   saves=mixed|none  the mock's mixed list (default) or no saves at all
//   art=a|b|c         a candidate picture of the title
//   notice=0          without the one-time notice about browser storage
// `window.__uiDemo` gives the page's bridge and handle to the screenshot script.

import { textCatalogues } from "@rc/content";

import {
  BUILD_CATEGORIES, LANGUAGES, UI_SCALES, mountFront, mountTitlePicture, mountUi, pseudoLongCatalogue, setCatalogueOverride,
  type FrontHandle, type GoalSample, type InspectorSlot, type Language, type TextParams, type UiHandle, type UiScale,
} from "../src/index";
import { createMockBridge, mockBuildList, mockInspector, type MockBridge } from "../src/mock/mockBridge";
import { shippedCalendar } from "../src/mock/mockCalendar";
import { createMockFrontBridge, latestGoodSave, mockSaveCities, type MockFrontBridge, type MockSaveNames } from "../src/mock/mockFront";

declare global {
  interface Window {
    __uiDemo?: { readonly ready: boolean; readonly bridge: MockBridge; readonly ui: UiHandle; readonly mapClicks: number };
    __uiFront?: { readonly ready: boolean; readonly bridge: MockFrontBridge; readonly ui: FrontHandle };
  }
}

/** Names a player might have typed for manual saves, in the page's language. */
const SAVE_NAMES: Readonly<Record<Language, MockSaveNames>> = {
  ru: { beforeBuild: "Перед большой стройкой", laptopCopy: "Копия с ноутбука", firstHarvest: "Первый урожай" },
  en: { beforeBuild: "Before the big build", laptopCopy: "Copy from the laptop", firstHarvest: "First harvest" },
};

const query = new URLSearchParams(window.location.search);
const language = LANGUAGES.find((id) => id === query.get("lang")) ?? ("ru" satisfies Language);
const scale = UI_SCALES.find((step) => String(step) === query.get("scale")) ?? (100 satisfies UiScale);

const root = document.getElementById("ui-root");
const map = document.getElementById("map");
if (root === null || map === null) throw new Error("demo page is missing #ui-root or #map");

if (query.get("long") === "1") setCatalogueOverride(pseudoLongCatalogue(textCatalogues[language]));

const frontScreen = (["title", "saves"] as const).find((id) => id === query.get("screen"));
if (frontScreen !== undefined) {
  const calendar = shippedCalendar();
  const cities = query.get("saves") === "none" ? [] : mockSaveCities(calendar, SAVE_NAMES[language]);
  const front = createMockFrontBridge(calendar, {
    cities,
    continueSave: latestGoodSave(cities),
    storageNotice: query.get("notice") !== "0",
  });
  // The demo shows real dates in one fixed zone, so that screenshots do not depend on the machine.
  const backdrop = document.getElementById("picture");
  if (backdrop === null) throw new Error("demo page is missing #picture");
  // Painted once unless the address asks for the living picture: the demo's pictures are then the same each time.
  const picture = mountTitlePicture(backdrop, { kitUrl: new URL("kit/", document.baseURI).href, asked: query.get("picture") === "living" ? "living" : "still" });
  const ui = mountFront(root, front, { language, scale, screen: frontScreen, timeZone: "Europe/Moscow", picture });
  window.__uiFront = { ready: true, bridge: front, ui };
} else {
  mountShell(root, map);
}

function mountShell(root: HTMLElement, map: HTMLElement): void {
  const bridge = createMockBridge(shippedCalendar());

  const extraGoals: readonly GoalSample[] = [
    { id: "funds", labelKey: "goal.funds.label", value: 1240, target: 2000, met: false },
    { id: "population2", labelKey: "goal.population.label", value: 312, target: 1500, met: false },
    { id: "food2", labelKey: "goal.foodStock.label", value: 340, target: 900, met: false },
  ];
  const wanted = query.get("goals");
  if (wanted !== null) {
    bridge.set({ goals: [...bridge.current().goals, ...extraGoals].slice(0, Math.max(0, Number(wanted) || 0)) });
  }
  if (query.get("paused") === "1") bridge.setPaused(true);

  let mapClicks = 0;
  map.addEventListener("pointerdown", () => {
    mapClicks += 1;
  });

  const ui = mountUi(root, bridge, { language, scale });

  // The build dock, the tray, the tool in hand, the undo chip, the refusal, the inspector.
  const build = mockBuildList();
  if (query.get("dock") !== "0") bridge.set({ build });
  const tray = BUILD_CATEGORIES.indexOf(query.get("tray") as (typeof BUILD_CATEGORIES)[number]);
  if (tray >= 0) ui.toggleCategoryAt(tray);
  const tool = query.get("tool");
  if (tool === "demolish") {
    bridge.set({ tool: { choice: { kind: "demolish", id: "" } } });
  } else if (tool !== null) {
    const entry = build.categories.flatMap((category) => category.entries).find((found) => found.choice.id === tool);
    if (entry !== undefined) bridge.set({ tool: { choice: entry.choice } });
  }
  if (query.get("undo") === "1") bridge.set({ undo: { nameKey: "building.food_stall.name", hotkey: "\u2318Z" } });
  const refuseAt = (query.get("refuse") ?? "").split(",").map(Number);
  if (refuseAt.length === 2 && refuseAt.every(Number.isFinite)) {
    bridge.set({ refusal: { id: 1, reasonKey: "reject.building.road", x: refuseAt[0] ?? 0, y: refuseAt[1] ?? 0 } });
  }
  const SLOTS: readonly InspectorSlot[] = ["house", "building", "plot", "walker", "tile"];
  const slot = SLOTS.find((id) => id === query.get("inspect"));
  if (slot !== undefined) {
    bridge.inspectorAnswer = () => mockInspector(slot);
    bridge.set({ selection: { kind: "building", id: 1 } });
  }
  if (query.get("confirm") === "1") {
    bridge.set({
      confirm: {
        id: 1,
        titleKey: "ui.confirm.demolish.title",
        lines: [
          { key: "ui.confirm.demolish.buildings", params: { count: 12 } },
          { key: "ui.confirm.demolish.houses", params: { count: 3 } },
        ],
        acceptKey: "ui.confirm.demolish.accept",
        declineKey: "ui.confirm.demolish.decline",
      },
    });
  }
  if (query.get("gaps") === "1") {
    bridge.set({ missing: ["funds", "fundsMonthlyChange", "population", "vacancy", "mood", "goals"], goals: [] });
  }

  if (query.get("fail") === "goals") {
    const broken = new Proxy({}, {
      get(): never {
        throw new Error("demo: broken goal data");
      },
    }) as TextParams;
    bridge.set({ goals: [{ id: "broken", labelKey: "goal.knot.label", labelParams: broken, value: 0, target: 1, met: false }] });
  }

  window.__uiDemo = {
    ready: true,
    bridge,
    ui,
    get mapClicks() {
      return mapClicks;
    },
  };
}
