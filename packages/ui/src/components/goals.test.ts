// @vitest-environment happy-dom
// The goals' plate (D_compact_top_bar): a sign for every kind of goal, the words behind the
// signs, and what stands there after the victory.
import { GOAL_KINDS } from "@rc/sim-core";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { chooseTool, closeTopLayer } from "../actions";
import type { DoneFigure, GoalSample } from "../bridge";
import { createMockBridge, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import { statusNote } from "../store";
import { setLanguage, takeMissingKeys } from "../text/runtime";

let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;

const all = (selector: string): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(selector)];
const find = (selector: string): HTMLElement => {
  const element = root.querySelector<HTMLElement>(selector);
  if (element === null) throw new Error(`nothing matches ${selector}`);
  return element;
};
const press = (selector: string): void => {
  act(() => find(selector).click());
};
const set = (patch: Parameters<MockBridge["set"]>[0]): void => {
  act(() => bridge.set(patch));
};

const people: GoalSample = { id: "population-0", kind: "population", labelKey: "goal.population.label", value: 112, target: 250, met: false };
const barley: GoalSample = {
  id: "stock-1", kind: "stock", picture: "/kit/barley.png", labelKey: "goal.stock.label.food", labelParams: { good: { key: "good.barley.name" } },
  value: 61, target: 60, met: true, noteKey: "goal.stock.note", noteParams: { stalls: 14 },
};

beforeEach(() => {
  document.body.innerHTML = '<div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  bridge = createMockBridge(shippedCalendar());
  setLanguage("ru");
  takeMissingKeys();
  act(() => {
    ui = mountUi(root, bridge);
  });
});

afterEach(() => {
  act(() => ui?.unmount());
  ui = null;
});

describe("the goals' plate", () => {
  it("has a sign of its own for every kind of goal the core knows", () => {
    set({ goals: GOAL_KINDS.map((kind, index) => ({ ...people, id: `${kind}-${String(index)}`, kind })) });
    expect(all("[data-goal] [data-icon]").map((icon) => icon.dataset["icon"])).toEqual([...GOAL_KINDS]);
    const signs = all("[data-goal] [data-icon] svg").map((sign) => sign.innerHTML);
    expect(signs).toHaveLength(GOAL_KINDS.length);
    expect(new Set(signs).size).toBe(GOAL_KINDS.length);
  });

  it("shows a good by its own picture, and by the drawn sign when the picture does not come", () => {
    set({ goals: [people, barley] });
    const icon = (): HTMLElement => find('[data-goal="stock-1"] [data-icon]');
    expect(icon().dataset["icon"]).toBe("picture");
    expect(icon().querySelector("img")?.getAttribute("src")).toBe("/kit/barley.png");
    act(() => {
      icon().querySelector("img")?.dispatchEvent(new Event("error"));
    });
    expect(icon().dataset["icon"]).toBe("stock");
    expect(icon().querySelector("svg")).not.toBeNull();
  });

  it("says in words what the signs stand for: in the tip, to a screen reader, and in the note a press opens", () => {
    set({ goals: [people, barley] });
    const goal = find('[data-goal="stock-1"]');
    expect(goal.title).toContain("В житницах: Ячмень: 61 из 60. Достигнуто");
    expect(goal.title).toContain("14");
    expect(goal.getAttribute("aria-label")).toBe(goal.title);
    press('[data-goal="stock-1"]');
    const note = find('[data-testid="goals-note"]');
    expect(note.textContent).toContain("Жители");
    expect(note.textContent).toContain("112 из 250");
    expect(note.textContent).toContain("В житницах: Ячмень");
    // One note at a time: the purse's takes the place of the goals'.
    act(() => find('[data-value="funds"]').closest("button")?.click());
    expect(root.querySelector('[data-testid="goals-note"]')).toBeNull();
    expect(statusNote.value).toBe("funds");
    press('[data-goal="stock-1"]');
    expect(root.querySelector('[data-testid="status-note"]')).toBeNull();
    press('[data-goal="stock-1"]');
    expect(root.querySelector('[data-testid="goals-note"]')).toBeNull();
    // Escape closes the note, and a tool taken in hand does: it lies over the guide's line.
    press('[data-goal="stock-1"]');
    act(() => void expect(closeTopLayer()).toBe(true));
    expect(statusNote.value).toBeNull();
    expect(closeTopLayer()).toBe(false);
    press('[data-goal="stock-1"]');
    act(() => chooseTool({ kind: "demolish", id: "demolish" }));
    expect(statusNote.value).toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("says the residents once: while a goal shows them the bar has no cell for them, and the goal opens their note", () => {
    const cells = (): HTMLElement[] => all('[data-value="population"]');
    set({ goals: [people, barley], population: 112, vacancy: 7 });
    expect(cells().map((cell) => cell.closest("[data-goal]")?.getAttribute("data-goal"))).toEqual(["population-0"]);
    press('[data-goal="population-0"]');
    const note = find('[data-testid="status-note"]');
    expect(note.dataset["note"]).toBe("people");
    expect(note.textContent).toContain("Жители: 112 из 250. Ещё нет");
    expect(note.textContent).toContain("7 свободных мест");
    expect(root.querySelector('[data-testid="goals-note"]')).toBeNull();
    press('[data-goal="population-0"]');
    expect(root.querySelector('[data-testid="status-note"]')).toBeNull();
    // After the victory the plate keeps the number, so the bar still leaves it to the plate.
    set({ goals: [], missionDone: { figures: [{ id: "population-0", kind: "population", labelKey: "goal.population.label", value: 251 }] } });
    expect(cells().map((cell) => cell.textContent)).toEqual(["251"]);
    // No goal about residents: the bar says it itself.
    set({ goals: [barley], missionDone: null });
    expect(cells()).toHaveLength(1);
    expect(cells()[0]?.closest("[data-goal]")).toBeNull();
  });

  it("closes an open note by its cross and by a press anywhere outside it, after the victory too", () => {
    set({ goals: [], missionDone: { figures: [{ id: "population-0", kind: "population", labelKey: "goal.population.label", value: 251 }] } });
    const touch = (target: Element): void => void act(() => void target.dispatchEvent(new Event("pointerdown", { bubbles: true })));
    for (const [opener, note] of [["[data-goals-done]", "goals-note"], ['[data-goal="population-0"]', "status-note"]] as const) {
      press(opener);
      touch(find(`[data-testid="${note}"]`));
      expect(statusNote.value).not.toBeNull();
      press('[data-testid="note-close"]');
      expect(statusNote.value).toBeNull();
      press(opener);
      // What opened the note closes it with its own click: the press before it leaves the note alone.
      touch(find(opener));
      expect(statusNote.value).not.toBeNull();
      expect(ui?.pressClosedNote()).toBe(false);
      touch(document.body);
      expect(ui?.pressClosedNote()).toBe(true);
      expect(root.querySelector(`[data-testid="${note}"]`)).toBeNull();
    }
  });

  it("keeps the room of the target's digits free, so that a growing number moves nothing", () => {
    set({ goals: [{ ...people, value: 3 }] });
    expect(find('[data-goal="population-0"] [data-room]').dataset["room"]).toBe("250");
  });

  it("after the victory says that the mission is done and keeps both numbers, without a target", () => {
    set({ goals: [people, barley] });
    const figures: DoneFigure[] = [
      { id: "population-0", kind: "population", labelKey: "goal.population.label", value: 112 },
      {
        id: "stock-1", kind: "stock", picture: "/kit/barley.png", labelKey: "goal.stock.label.food", labelParams: { good: { key: "good.barley.name" } },
        value: 61, noteKey: "goal.stock.note", noteParams: { stalls: 14 },
      },
    ];
    set({ goals: [], missionDone: { figures } });
    expect(find("[data-goals-done]").textContent).toContain("Миссия выполнена");
    expect(all("[data-goal]").map((goal) => goal.textContent)).toEqual(["112", "61"]);
    expect(find('[data-goal="stock-1"]').title).toMatch(/^В житницах: Ячмень: 61\. /);
    press("[data-goals-done]");
    const note = find('[data-testid="goals-note"]').textContent ?? "";
    expect(note).toContain("Новых целей нет");
    expect(note).not.toContain(" из ");
    // The numbers go on with the town.
    set({ missionDone: { figures: figures.map((figure) => ({ ...figure, value: figure.value + 1 })) } });
    expect(all("[data-goal]").map((goal) => goal.textContent)).toEqual(["113", "62"]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("draws nothing where there is neither a goal nor a finished mission", () => {
    set({ goals: [], missionDone: null });
    expect(root.querySelector("[data-goals-box]")).toBeNull();
  });
});
