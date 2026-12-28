// @vitest-environment happy-dom
// The parts of the inspector for great works and for fields that take turns (D_works), and the question that wants a word
// typed before a finished monument comes down (FR-MONU-09). Drawn from the mock bridge; every choice is one order.
import { loadAllTexts } from "@rc/content";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge } from "../actions";
import type { BuildingInspector, InspectorData, PlotInspector } from "../bridge";
import { createMockBridge, mockInspector, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { tradesAfter, type CrewSample, type LodgeSample, type SiteSample } from "../works";

const texts = await loadAllTexts();
const at = { x: 7, y: 9 };
let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;

const maybe = (testId: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const find = (testId: string): HTMLElement => {
  const element = maybe(testId);
  if (element === null) throw new Error(`no control with data-testid ${testId}`);
  return element;
};
const value = (name: string): string => root.querySelector(`[data-value="${name}"]`)?.textContent ?? "";
const click = (testId: string): void => void act(() => find(testId).click());
const choose = (testId: string, choice: string): void => void act(() => {
  const list = find(testId) as HTMLSelectElement;
  list.value = choice;
  list.dispatchEvent(new Event("change", { bubbles: true }));
});
const show = (inspector: InspectorData): void => {
  act(() => {
    ui ??= mountUi(root, bridge);
    bridge.inspectorAnswer = () => inspector;
    bridge.set({ selection: { kind: "building", id: 1 } });
  });
};
const building = (parts: Partial<BuildingInspector>): BuildingInspector => ({ ...(mockInspector("building") as BuildingInspector), ...parts });
const crew = (parts: Partial<CrewSample> = {}): CrewSample => ({ trade: "earth", named: null, learning: 0, seasonal: false, ready: true, out: false, ...parts });
const lodge = (parts: Partial<LodgeSample> = {}): LodgeSample => ({ at, crews: [crew(), crew({ trade: "lift" }), crew({ trade: null })], size: 6, fieldsFirst: true, asked: "lift", ...parts });
const site = (parts: Partial<SiteSample> = {}): SiteSample => ({
  at, complete: false, paused: false, behind: "labour", crews: 3, daysLeft: 12,
  stages: [
    { trade: "earth", state: "done", percent: 100, labour: 120, labourDone: 120, materials: [] },
    { trade: "lift", state: "now", percent: 40, labour: 80, labourDone: 32, materials: [{ goodKey: "good.chalk_block.name", picture: null, held: 12, needed: 24, underWay: 2 }] },
    { trade: "finish", state: "next", percent: 0, labour: 40, labourDone: 0, materials: [{ goodKey: "good.bricks.name", picture: null, held: 0, needed: 30, underWay: 0 }] },
  ],
  ...parts,
});

beforeEach(() => {
  document.body.innerHTML = '<canvas id="view"></canvas><div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  bridge = createMockBridge(shippedCalendar(), {});
  setLanguage("ru");
  setCatalogueOverride(texts.ru);
  takeMissingKeys();
});

afterEach(() => {
  expect(takeMissingKeys()).toEqual([]);
  act(() => {
    ui?.unmount();
  });
  ui = null;
  connectBridge(null);
  setCatalogueOverride(null);
});

describe("the panel of a plot", () => {
  it("offers the crops and sends the choice as one order", () => {
    show({ ...(mockInspector("plot") as PlotInspector), crop: { at, now: "barley", next: "barley", choices: [{ id: "barley", nameKey: "good.barley.name" }, { id: "lentils", nameKey: "good.lentils.name" }] } });
    choose("inspector-crop-next", "lentils");
    expect(bridge.commands).toEqual([{ kind: "setPlotCrop", ...at, good: "lentils" }]);
  });

  it("has no such choice where the town has one crop", () => {
    show(mockInspector("plot"));
    expect(maybe("inspector-crop")).toBeNull();
  });
});

describe("silt on the fields and the reserve of a granary (D_silt_on_the_fields, D_granary_reserve)", () => {
  const press = (testId: string): void => void act(() => find(testId).click());

  it("a plot says what the flood left dry and turns the silt on and off", () => {
    const spread = { at, on: false, byTown: true, line: { key: "ui.inspector.spread.dry", params: { dry: 12, tiles: 16, done: 0 } }, wants: null };
    show({ ...(mockInspector("plot") as PlotInspector), spread });
    expect(value("spread")).toMatch(/12[^]*16/);
    press("inspector-spread-switch");
    show({ ...(mockInspector("plot") as PlotInspector), spread: { ...spread, on: true, wants: { key: "ui.inspector.spread.wants", params: { left: 12, coming: 4, stored: 30 } } } });
    expect(value("spread-wants")).toMatch(/12[^]*4[^]*30/);
    expect(value("spread-town")).not.toBe("");
    press("inspector-spread-switch");
    expect(bridge.commands).toEqual([{ kind: "setPlotSilt", ...at, spread: true }, { kind: "setPlotSilt", ...at, spread: false }]);
  });

  it("a silt yard has the choice for the whole town", () => {
    show(building({ silt: { gathered: 30, left: 12, inSeason: true, fieldsFirst: false, from: 20, to: 90 } }));
    press("silt-first-switch");
    expect(bridge.commands).toEqual([{ kind: "setSiltFirst", fields: true }]);
  });

  it("a granary names its reserve, and the same panel opens all of them", () => {
    show(building({ store: { goods: [], units: 90, room: 600, reserve: { at, units: 75, held: 75, open: false, choices: [50, 100] } } }));
    expect(value("reserve-held")).toContain("75");
    choose("inspector-reserve-units", "100");
    press("reserves-open");
    expect(bridge.commands).toEqual([{ kind: "setReserve", ...at, units: 100 }, { kind: "openReserves", open: true }]);
  });

  it("a workshop with a season names its months and what it leaves to the stalls (D_dry_season)", () => {
    const leaves = { goodKey: "good.fish.name", units: 20, stored: 15, choices: [0, 10, 40] };
    show(building({ season: { at, months: { from: "calendar.month.stalk", to: "calendar.month.dust" }, leaves } }));
    expect(value("season-months")).toMatch(/Стебель[^]*Пыльник/);
    expect(value("leaves-waits")).toContain("15");
    choose("inspector-leaves-units", "0");
    expect(bridge.commands).toEqual([{ kind: "setLeaves", ...at, units: 0 }]);
  });
});

describe("the panel of a workshop and of a silt yard", () => {
  it("offers the recipes by what they are made from, with a word about the other one when it could go on", () => {
    show(building({ recipe: { at, now: 0, better: 1, choices: [{ inputKey: "good.silt.name" }, { inputKey: "good.clay.name" }] } }));
    expect(value("recipe-better")).toContain("Глина");
    choose("inspector-recipe-choice", "1");
    expect(bridge.commands).toEqual([{ kind: "setRecipe", ...at, recipe: 1 }]);
  });

  it("says what was gathered, and out of season why nothing is", () => {
    show(building({ silt: { gathered: 30, left: 12, inSeason: false, fieldsFirst: null, from: 20, to: 90 } }));
    expect(value("gathered")).toMatch(/30[^]*12/);
    expect(value("silt-range")).toMatch(/20[^]*90/);
    expect(value("silt-season")).not.toBe("");
  });
});

describe("the panel of a works lodge", () => {
  it("names a trade for one crew and leaves the others with the one they know", () => {
    show(building({ lodge: lodge() }));
    choose("inspector-crew-1", "finish");
    // Crew 3 knows none yet: it takes the one the site asks for.
    expect(bridge.commands).toEqual([{ kind: "setLodge", ...at, trades: ["finish", "lift", "lift"], fieldsFirst: true }]);
  });

  it("lets all of them follow the site again, and keeps the hands or lets them go to the fields", () => {
    const named = lodge({ crews: [crew({ named: "lift" }), crew({ named: "lift" }), crew({ named: "lift" }), crew({ seasonal: true })] });
    expect(tradesAfter(named, 0, null)).toEqual([]);
    show(building({ lodge: named }));
    expect(value("seasonal")).toContain("1");
    click("inspector-fields-first");
    expect(bridge.commands).toEqual([{ kind: "setLodge", ...at, trades: ["lift", "lift", "lift"], fieldsFirst: false }]);
  });
});

describe("the panel of a site", () => {
  it("shows the running stage in full, what comes after it, and the days that are left", () => {
    show(building({ site: site() }));
    const states = [...find("inspector-site").querySelectorAll<HTMLElement>("[data-stage]")].map((stage) => stage.dataset["state"]);
    expect(states).toEqual(["done", "now", "next"]);
    expect(find("inspector-site").querySelector('[data-stage="2"]')?.textContent).toMatch(/40[^]*12 \/ 24[^]*32 \/ 80/);
    expect(value("site-days")).toContain("12 дней");
  });

  it("is stopped and goes on by one button; a complete one has none", () => {
    show(building({ site: site() }));
    click("inspector-site-pause");
    show(building({ site: site({ paused: true }) }));
    click("inspector-site-pause");
    expect(bridge.commands).toEqual([{ kind: "pauseSite", ...at, paused: true }, { kind: "pauseSite", ...at, paused: false }]);
    show(building({ site: site({ complete: true, behind: null, daysLeft: null }) }));
    expect(maybe("inspector-site-pause")).toBeNull();
    expect(value("site-complete")).not.toBe("");
  });
});

describe("the question before a finished monument comes down", () => {
  const ask = (id: number): void => void act(() => {
    ui ??= mountUi(root, bridge);
    bridge.set({ confirm: { id, titleKey: "ui.confirm.demolish.titleOne", lines: [{ key: "ui.confirm.demolish.monument", params: { building: { key: "building.marker_stair.name" } } }], acceptKey: "ui.confirm.demolish.accept", declineKey: "ui.confirm.demolish.decline", typeKey: "building.marker_stair.name" } });
  });
  const type = (word: string): void => void act(() => {
    const input = find("confirm-word") as HTMLInputElement;
    input.value = word;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const accept = (): HTMLButtonElement => find("confirm-accept") as HTMLButtonElement;

  it("is answered with yes only when its name is typed, in letters of any size", () => {
    ask(1);
    expect(accept().disabled).toBe(true);
    type("Мерная");
    expect(accept().disabled).toBe(true);
    type(" мерная лестница ");
    expect(accept().disabled).toBe(false);
    click("confirm-accept");
    expect(bridge.confirmAnswers).toEqual([true]);
  });

  it("forgets the word when it is asked anew, and no needs no word", () => {
    ask(1);
    type("Мерная лестница");
    ask(2);
    expect(accept().disabled).toBe(true);
    click("confirm-decline");
    expect(bridge.confirmAnswers).toEqual([false]);
  });
});
