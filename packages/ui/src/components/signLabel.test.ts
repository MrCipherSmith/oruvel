// @vitest-environment happy-dom
// The signs over buildings in the interface: the label at a sign, for a mouse and for a finger,
// the sign on a card of the Herald and in the inspector.
import { loadSignPictures } from "@rc/content";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge } from "../actions";
import { connectGuidance, type GuidanceBridge, type GuidanceSample, type HeraldLine, type SignLabelSample, type SignNote } from "../guidance";
import { createMockBridge, mockBuildList, mockInspector, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";

let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;
const one = (selector: string): HTMLElement | null => root.querySelector<HTMLElement>(selector);

const EMPTY: GuidanceSample = { herald: { card: null, log: [], unread: 0, gravest: null }, guide: null, letter: null, placeLabel: null };
const HANDS: SignNote = {
  kind: "noHands", wrong: { key: "sign.noHands.wrong", params: { staff: 0, need: 4 } },
  help: [{ key: "herald.noWorkers.advice", params: { workforce: 38, jobs: 61 } }, { key: "sign.noHands.clear" }],
};
const LABEL: SignLabelSample = { building: 5, nameKey: "building.granary.name", notes: [HANDS], pinned: false, x: 300, y: 200, top: 150, half: 20 };

function connect(first: GuidanceSample, notes: readonly SignNote[] = []) {
  const calls: string[] = [];
  let listener: ((sample: GuidanceSample) => void) | null = null;
  const nothing = (): void => undefined;
  const port: GuidanceBridge = {
    subscribe(next) {
      listener = next;
      next(first);
      return nothing;
    },
    houseNeeds: () => null, signNotes: () => notes, openSign: () => void calls.push("open"),
    showLine: nothing, dismissCard: nothing, takeUpCard: nothing, holdCard: nothing, showLog: nothing, setGuideDismissed: nothing, closeTownLetter: () => undefined, showTownLack: () => undefined, setLetterOpen: nothing,
  };
  act(() => {
    ui = mountUi(root, bridge);
    connectGuidance(port);
  });
  return { calls, push: (sample: GuidanceSample): void => void act(() => listener?.(sample)) };
}

beforeEach(() => {
  document.body.innerHTML = '<canvas id="view"></canvas><div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  bridge = createMockBridge(shippedCalendar(), { build: mockBuildList() });
  setLanguage("ru");
  setCatalogueOverride(null);
  takeMissingKeys();
});

afterEach(() => {
  act(() => {
    ui?.unmount();
    connectGuidance(null);
  });
  ui = null;
  connectBridge(null);
  expect(takeMissingKeys()).toEqual([]);
});

describe("the label at a sign over a building", () => {
  it("names the building, what is wrong and what helps, with the numbers, beside the sign's own picture", () => {
    const { push } = connect({ ...EMPTY, signLabel: LABEL });
    const label = one('[data-testid="sign-label"]');
    expect(label?.dataset["building"]).toBe("5");
    const text = label?.textContent ?? "";
    for (const part of ["Житница", "0 из 4", "38", "61", "снесите"]) expect(text).toContain(part);
    const picture = label?.querySelector('[data-building-sign="noHands"]');
    expect(picture?.querySelectorAll("polygon")).toHaveLength(loadSignPictures().pictures.noHands.full.shapes.length);
    // A mouse clicks the sign itself: nothing to press here.
    expect(label?.querySelector("button")).toBeNull();
    // The open panel of the same building says all of it; that of another does not.
    bridge.inspectorAnswer = () => mockInspector("building");
    act(() => {
      bridge.select?.({ kind: "building", id: 4 });
    });
    expect(one('[data-testid="sign-label"]')).not.toBeNull();
    act(() => {
      bridge.select?.({ kind: "building", id: 5 });
    });
    expect(one('[data-testid="sign-label"]')).toBeNull();
    push(EMPTY);
    expect(one('[data-testid="sign-label"]')).toBeNull();
  });

  it("has a way to the panel when a finger asked for it", () => {
    const { calls } = connect({ ...EMPTY, signLabel: { ...LABEL, pinned: true } });
    act(() => one('[data-testid="sign-label-open"]')?.click());
    expect(calls).toEqual(["open"]);
  });
});

describe("the signs elsewhere", () => {
  it("stand on the Herald's card about the same trouble, which explains them the first time", () => {
    const line: HeraldLine = {
      id: 1, topic: "noRoad", severity: "warning", textKey: "herald.noRoad", textParams: { building: { key: "building.granary.name" } }, manyKey: null, count: 1,
      adviceKey: "herald.noRoad.advice", noteKey: "herald.sign.noRoad", hasPlace: false, year: 1, monthKey: "calendar.month.stalk", day: 9,
    };
    connect({ ...EMPTY, herald: { card: line, log: [line], unread: 0, gravest: null } });
    expect(one('[data-testid="herald-card"] [data-building-sign="noRoad"]')).not.toBeNull();
    expect(one('[data-testid="herald-card"] [data-value="sign-note"]')?.textContent).toContain("Знак над постройкой");
  });

  it("stand in the inspector beside the reason, with what helps", () => {
    connect(EMPTY, [HANDS]);
    bridge.inspectorAnswer = () => ({ ...mockInspector("building"), reason: { key: "report.noWorkers" } });
    act(() => {
      bridge.select?.({ kind: "building", id: 7 });
    });
    const reason = one('[data-testid="inspector-reason"]');
    expect(reason?.querySelector('[data-building-sign="noHands"]')).not.toBeNull();
    expect(reason?.querySelectorAll('[data-value="sign-help"]')).toHaveLength(2);
  });
});
