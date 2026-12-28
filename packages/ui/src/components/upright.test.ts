// @vitest-environment happy-dom
// The upright arrangement and what fingers changed in every arrangement: the shell of a tall
// window, the one speed button, the camera buttons, the draft's bar, the bar above the dock
// (what is in hand, the notes), and the tray that folds for a finger.
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge, nextSpeed } from "../actions";
import type { UiBridge } from "../bridge";
import { createMockBridge, mockBuildList, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import * as store from "../store";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { windowClass } from "../windowClass";

const calendar = shippedCalendar();

let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;
/** What the interface asked of the shell through the bridge's optional members. */
let asked: string[];

const id = (name: string): string => `[data-testid="${name}"]`;
const maybe = (selector: string): HTMLElement | null => root.querySelector<HTMLElement>(selector);
const find = (selector: string): HTMLElement => {
  const element = maybe(selector);
  if (element === null) throw new Error(`nothing matches ${selector}`);
  return element;
};
const click = (selector: string): void => {
  act(() => {
    find(selector).click();
  });
};
/** A press of a finger or of a mouse somewhere on the page, as the browser reports it before the click. */
const press = (kind: "touch" | "mouse", target: Element = document.body): void => {
  act(() => {
    const event = new Event("pointerdown", { bubbles: true });
    Object.defineProperty(event, "pointerType", { value: kind });
    target.dispatchEvent(event);
  });
};
const mount = (mark: "tall" | "low" | null = null): void => {
  if (mark === null) document.documentElement.removeAttribute("data-rc-window");
  else document.documentElement.setAttribute("data-rc-window", mark);
  act(() => {
    ui = mountUi(root, bridge);
  });
};
const set = (patch: Parameters<MockBridge["set"]>[0]): void => {
  act(() => {
    bridge.set(patch);
  });
};

beforeEach(() => {
  document.body.innerHTML = '<canvas id="view"></canvas><div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  bridge = createMockBridge(calendar, { build: mockBuildList() });
  asked = [];
  const shell: Pick<UiBridge, "turnView" | "zoomView" | "confirmDraft" | "discardDraft" | "turnTool" | "dismissRefusal"> = {
    turnView: (direction) => void asked.push(`turn ${String(direction)}`),
    zoomView: (direction) => void asked.push(`zoom ${String(direction)}`),
    confirmDraft: () => void asked.push("confirm"),
    discardDraft: () => void asked.push("discard"),
    turnTool: () => void asked.push("turn building"),
    dismissRefusal: () => void asked.push("dismiss refusal"),
  };
  Object.assign(bridge, shell);
  setLanguage("ru");
  setCatalogueOverride(null);
  takeMissingKeys();
});

afterEach(() => {
  act(() => {
    ui?.unmount();
  });
  ui = null;
  connectBridge(null);
  document.documentElement.removeAttribute("data-rc-window");
});

describe("the window class of the interface", () => {
  it("follows the page's mark while an interface is mounted", async () => {
    mount();
    expect(windowClass.value).toBe("full");
    document.documentElement.setAttribute("data-rc-window", "tall");
    await act(async () => {
      await Promise.resolve();
    });
    expect(windowClass.value).toBe("tall");
    expect(maybe(id("camera-cluster"))).not.toBeNull();
    document.documentElement.setAttribute("data-rc-window", "low");
    await act(async () => {
      await Promise.resolve();
    });
    expect(windowClass.value).toBe("low");
    document.documentElement.removeAttribute("data-rc-window");
    await act(async () => {
      await Promise.resolve();
    });
    expect(windowClass.value).toBe("full");
    expect(maybe(id("camera-cluster"))).toBeNull();
  });
});

describe("the shell of a tall window", () => {
  it("has the one speed button, the four camera buttons and the goals on their plate; the full window has not these buttons", () => {
    mount("tall");
    expect(maybe('[data-time="step"]')).not.toBeNull();
    expect(maybe('[data-time="1"]')).toBeNull();
    expect([...root.querySelectorAll(`${id("camera-cluster")} button`)].map((button) => (button as HTMLElement).dataset["testid"])).toEqual([
      "view-turn-counter", "view-turn-clockwise", "view-zoom-out", "view-zoom-in",
    ]);
    // Nothing has a width here, so everything fits; that the plate folds where it does not is walked in the browser.
    expect(find('[data-goals="plate"]').querySelectorAll("[data-goal]")).toHaveLength(3);
    expect(maybe(id("build-dock"))).not.toBeNull();
    expect(takeMissingKeys()).toEqual([]);
    act(() => ui?.unmount());
    mount();
    expect(maybe('[data-time="step"]')).toBeNull();
    expect(maybe('[data-time="1"]')).not.toBeNull();
    expect(maybe(id("camera-cluster"))).toBeNull();
    expect(maybe('[data-goals="summary"]')).toBeNull();
  });

  it("the low window has the one speed button, the goals on their plate and the two zoom buttons", () => {
    mount("low");
    expect(maybe('[data-time="step"]')).not.toBeNull();
    expect(maybe('[data-time="1"]')).toBeNull();
    expect(maybe('[data-goals="plate"]')).not.toBeNull();
    expect([...root.querySelectorAll(`${id("camera-cluster")} button`)].map((button) => (button as HTMLElement).dataset["testid"])).toEqual(["view-zoom-out", "view-zoom-in"]);
  });
});

describe("the one speed button", () => {
  it("steps 1, 2, 4 and round again", () => {
    expect([1, 2, 4].map((speed) => nextSpeed(speed as 1 | 2 | 4))).toEqual([2, 4, 1]);
  });

  it("shows the speed, names the next one, and leaves a pause as it is", () => {
    mount("tall");
    set({ speed: 1, paused: true, effectiveSpeed: 0 });
    const button = find('[data-time="step"]');
    expect(button.textContent).toBe("1×");
    expect(button.getAttribute("aria-label")).toBe("Скорость 1×. Следующая: 2×");
    click('[data-time="step"]');
    expect(bridge.current().speed).toBe(2);
    expect(find('[data-time="step"]').textContent).toBe("2×");
    click('[data-time="step"]');
    click('[data-time="step"]');
    expect(bridge.current().speed).toBe(1);
    expect(bridge.current().paused).toBe(true);
    click('[data-time="pause"]');
    expect(bridge.current().paused).toBe(false);
  });
});

describe("the camera buttons", () => {
  it("ask the shell for a quarter turn either way and for a zoom step, and have their names", () => {
    mount("tall");
    for (const name of ["view-turn-counter", "view-turn-clockwise", "view-zoom-out", "view-zoom-in"]) click(id(name));
    expect(asked).toEqual(["turn -1", "turn 1", "zoom -1", "zoom 1"]);
    expect(find(id("view-turn-clockwise")).getAttribute("aria-label")).toBe("Повернуть вид по часовой стрелке");
    expect(find(id("view-zoom-in")).getAttribute("aria-label")).toBe("Приблизить");
    // The two turn glyphs are not one glyph mirrored by a style: each is its own drawing.
    const glyphs = ["view-turn-counter", "view-turn-clockwise"].map((name) => find(`${id(name)} path`).getAttribute("d"));
    expect(glyphs[0]).not.toBe(glyphs[1]);
  });

  it("the button of the way two fingers turned the view blinks, anew at every turn", () => {
    mount("tall");
    expect(maybe("[data-twist]")).toBeNull();
    act(() => ui?.viewTwisted(1));
    expect(find(`${id("view-turn-clockwise")} [data-twist]`).dataset["twist"]).toBe("1");
    expect(maybe(`${id("view-turn-counter")} [data-twist]`)).toBeNull();
    act(() => ui?.viewTwisted(1));
    expect(find(`${id("view-turn-clockwise")} [data-twist]`).dataset["twist"]).toBe("2");
    act(() => ui?.viewTwisted(-1));
    expect(maybe(`${id("view-turn-clockwise")} [data-twist]`)).toBeNull();
    expect(maybe(`${id("view-turn-counter")} [data-twist]`)).not.toBeNull();
  });
});

describe("the draft's bar", () => {
  const road = { choice: { kind: "road", id: "road_dirt" } } as const;

  it("is not there without a draft; with one it says the price, what the next tap does, and has its two answers", () => {
    mount();
    expect(maybe(id("draft-bar"))).toBeNull();
    set({ tool: road, draft: { stretches: true, points: 1 }, hint: { x: 10, y: 10, reasonKey: null, cost: 3 } });
    const bar = find(id("draft-bar"));
    expect(bar.dataset["verdict"]).toBe("allowed");
    expect(bar.textContent).toContain("3 кольца");
    expect(find(`${id("draft-bar")} [data-value="next"]`).textContent).toBe("Коснитесь карты ещё раз: там будет другой конец");
    // The words are in the bar, not beside a pointer that is not there.
    expect(maybe(id("pointer-hint"))).toBeNull();
    set({ draft: { stretches: true, points: 2 }, hint: { x: 10, y: 10, reasonKey: null, cost: 12 } });
    expect(find(`${id("draft-bar")} [data-value="next"]`).textContent).toBe("Касание карты переносит конец");
    click(id("draft-confirm"));
    click(id("draft-discard"));
    expect(asked).toEqual(["confirm", "discard"]);
    set({ draft: null, hint: null });
    expect(maybe(id("draft-bar"))).toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("says why a draft would be refused, and its \"build\" is drawn as not ready", () => {
    mount("tall");
    set({ tool: { choice: { kind: "building", id: "well" } }, draft: { stretches: false, points: 1 }, hint: { x: 10, y: 10, cost: 20, reasonKey: "reject.building.occupied" } });
    expect(find(id("draft-bar")).dataset["verdict"]).toBe("refused");
    expect(find(id("draft-confirm")).dataset["ready"]).toBe("no");
    expect(find(`${id("draft-bar")} [data-value="next"]`).textContent).toBe("Касание карты переносит место");
    // A refusal the town gave takes the hint's place, and is not drawn a second time beside the pointer.
    set({ hint: null, refusal: { id: 1, reasonKey: "reject.road.terrain", x: 10, y: 10 } });
    expect(find(id("draft-bar")).dataset["verdict"]).toBe("refused");
    expect(maybe(id("refusal-message"))).toBeNull();
  });

  it("has a turn button beside the cross for a building that can be turned, usable while the draft is refused", () => {
    mount("tall");
    press("touch");
    const store2x3 = { choice: { kind: "building", id: "granary" }, turn: { hotkey: "R" } } as const;
    set({ tool: store2x3, draft: { stretches: false, points: 1 }, hint: { x: 10, y: 10, cost: 90, reasonKey: null } });
    const answers = (): string[] => [...root.querySelectorAll<HTMLElement>(`${id("draft-bar")} button`)].map((button) => button.dataset["testid"] ?? "");
    expect(answers()).toEqual(["draft-discard", "draft-turn", "draft-confirm"]);
    const button = find(id("draft-turn"));
    expect([button.getAttribute("aria-label"), button.title]).toEqual(["Повернуть", "Повернуть"]);
    // Its sign is its own, not one of the two that turn the view.
    expect(find(`${id("draft-turn")} svg`).dataset["glyph"]).toBe("turn-building");
    expect(["view-turn-counter", "view-turn-clockwise"].map((name) => find(`${id(name)} svg`).dataset["glyph"])).toEqual(["turn-counter", "turn-clockwise"]);
    click(id("draft-turn"));
    set({ hint: { x: 10, y: 10, cost: 90, reasonKey: "reject.building.occupied" } });
    expect(find(id("draft-bar")).dataset["verdict"]).toBe("refused");
    // The same element, so that a finger that presses again finds it where it was.
    expect(find(id("draft-turn"))).toBe(button);
    click(id("draft-turn"));
    expect(asked.filter((what) => what === "turn building")).toHaveLength(2);
    set({ tool: { choice: { kind: "building", id: "house_lot" } }, draft: { stretches: true, points: 1 } });
    expect(answers()).toEqual(["draft-discard", "draft-confirm"]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("a mouse has the button beside what is in hand, with the key in its note; a finger has it with its draft", () => {
    for (const mark of [null, "tall"] as const) {
      mount(mark);
      press("mouse");
      set({ tool: { choice: { kind: "building", id: "well" }, turn: { hotkey: "R" } } });
      expect(find(id("hand-turn")).title).toBe("Повернуть постройку: R");
      click(id("hand-turn"));
      press("touch");
      expect(maybe(id("hand-turn"))).toBeNull();
      press("mouse");
      set({ tool: { choice: { kind: "road", id: "road_dirt" } } });
      expect(maybe(id("hand-turn"))).toBeNull();
      act(() => ui?.unmount());
    }
    expect(asked.filter((what) => what === "turn building")).toHaveLength(2);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("names the clearing's answer \"demolish\"", () => {
    mount();
    set({ tool: { choice: { kind: "demolish", id: "" } }, draft: { stretches: true, points: 2 }, hint: null });
    expect(find(id("draft-confirm")).textContent).toBe("Снести");
  });
});

describe("a finger and the tray", () => {
  it("the tray folds as soon as a finger takes a card; the bar above the dock names the tool and its price", () => {
    mount("low");
    press("touch");
    click(id("dock-category-water_food"));
    expect(maybe(id("build-tray"))).not.toBeNull();
    click(id("build-card-well"));
    expect(bridge.current().tool).toEqual({ choice: { kind: "building", id: "well" } });
    expect(maybe(id("build-tray"))).toBeNull();
    expect(find(id("dock-category-water_food")).dataset["selected"]).toBe("yes");
    const chip = find(id("hand-chip"));
    expect(chip.textContent).toContain("Колодец");
    expect(chip.textContent).toContain("20 колец");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("a press on the lit category leads back to its tray; the next press closes the tray", () => {
    mount("tall");
    press("touch");
    click(id("dock-category-water_food"));
    click(id("build-card-well"));
    click(id("dock-category-water_food"));
    expect(bridge.current().tool).toBeNull();
    expect(maybe(id("build-tray"))).not.toBeNull();
    expect(maybe(id("hand-bar"))).toBeNull();
    click(id("dock-category-water_food"));
    expect(maybe(id("build-tray"))).toBeNull();
  });

  it("the bar's own button puts the tool away; another category's tray opens, and one with a single thing gives it at once", () => {
    mount("tall");
    press("touch");
    click(id("dock-category-water_food"));
    click(id("build-card-well"));
    click(id("hand-put-away"));
    expect(bridge.current().tool).toBeNull();
    click(id("dock-category-water_food"));
    click(id("build-card-well"));
    click(id("dock-category-stores_trade"));
    expect(bridge.current().tool).toBeNull();
    expect(find(id("build-tray")).dataset["category"]).toBe("stores_trade");
    click(id("dock-category-roads"));
    expect(bridge.current().tool?.choice).toEqual({ kind: "road", id: "road_dirt" });
    expect(maybe(id("build-tray"))).toBeNull();
  });

  it("a mouse player's tray folds as well when a card is taken, and the bar names the tool in its compact form", () => {
    mount();
    press("mouse");
    click(id("dock-category-water_food"));
    click(id("build-card-well"));
    expect(bridge.current().tool).toEqual({ choice: { kind: "building", id: "well" } });
    expect(maybe(id("build-tray"))).toBeNull();
    expect(find(id("dock-category-water_food")).dataset["selected"]).toBe("yes");
    const chip = find(id("hand-chip"));
    expect(chip.dataset["form"]).toBe("compact");
    expect(chip.textContent).toContain("Колодец");
    expect(chip.textContent).toContain("20 колец");
    // The words on tapping are a finger's; the button's note names the mouse's other ways.
    expect(chip.textContent).not.toContain("Коснитесь");
    expect(find(id("hand-put-away")).title).toBe("Убрать из руки: Esc или правый щелчок");
    // In a full window the bar takes its own presses and holds no note: the price of what is aimed at stays beside the pointer.
    set({ hint: { x: 10, y: 10, reasonKey: null, cost: 20 } });
    expect(find(id("pointer-hint")).closest(id("hand-bar"))).toBeNull();
    expect(find(id("hand-bar")).dataset["pass"]).toBe("no");
    // A press on the lit category leads back to the tray, as for a finger.
    click(id("dock-category-water_food"));
    expect(bridge.current().tool).toBeNull();
    expect(maybe(id("build-tray"))).not.toBeNull();
    expect(maybe(id("hand-bar"))).toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("notes above the dock", () => {
  const refusal = { id: 7, reasonKey: "reject.building.occupied", x: 300, y: 300 } as const;

  it("a mouse player in a full window reads the refusal beside the pointer, as before", () => {
    mount();
    press("mouse");
    set({ refusal });
    expect(find(id("refusal-message")).closest(id("hand-bar"))).toBeNull();
    expect(store.notesAboveDock.value).toBe(false);
  });

  it("for a finger, and in the low and the tall window, the refusal stands in the bar above the dock", () => {
    mount();
    press("touch");
    set({ refusal });
    expect(find(id("refusal-message")).closest(id("hand-bar"))).not.toBeNull();
    expect(root.querySelectorAll(id("refusal-message"))).toHaveLength(1);
    act(() => ui?.unmount());
    for (const mark of ["low", "tall"] as const) {
      mount(mark);
      press("mouse");
      set({ refusal });
      expect(find(id("refusal-message")).closest(id("hand-bar"))).not.toBeNull();
      expect(find(id("hand-bar")).dataset["verdict"]).toBe("refused");
      // The bar is in the bottom rows, before the dock in the document: it stands above it.
      expect(find(id("hand-bar")).compareDocumentPosition(find(id("build-dock"))) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      set({ refusal: null });
      act(() => ui?.unmount());
    }
  });

  it("the hint of a mouse's tool stands there too in a low window", () => {
    mount("low");
    press("mouse");
    set({ tool: { choice: { kind: "building", id: "well" } }, hint: { x: 10, y: 10, reasonKey: null, cost: 20 } });
    expect(find(id("pointer-hint")).closest(id("hand-bar"))).not.toBeNull();
    expect(find(id("pointer-hint")).dataset["verdict"]).toBe("allowed");
    // What is in hand is named under the note, in the compact form for a mouse and with the words on tapping for a finger.
    expect(find(id("hand-chip")).dataset["form"]).toBe("compact");
    // With the tool in it the bar takes its presses; a note alone lets the pointer through to the map under it.
    expect(find(id("hand-bar")).dataset["pass"]).toBe("no");
    press("touch");
    expect(find(id("hand-chip")).dataset["form"]).toBe("full");
    set({ tool: null });
    expect(find(id("hand-bar")).dataset["pass"]).toBe("yes");
  });

  it("the next touch takes a shown refusal away, and a touch with none shown asks nothing", () => {
    mount("tall");
    press("touch");
    expect(asked).toEqual([]);
    set({ refusal });
    press("touch");
    expect(asked).toEqual(["dismiss refusal"]);
    press("mouse");
    expect(asked).toEqual(["dismiss refusal"]);
  });

  it("a mouse that moves is a mouse again", () => {
    mount();
    press("touch");
    expect(store.pointerKind.value).toBe("touch");
    act(() => {
      const event = new Event("pointermove", { bubbles: true });
      Object.defineProperty(event, "pointerType", { value: "mouse" });
      document.body.dispatchEvent(event);
    });
    expect(store.pointerKind.value).toBe("mouse");
  });
});

describe("a tablet", () => {
  const time = (): Element | null => root.querySelector('[data-time="pause"]');
  const beforeDock = (): boolean => ((time() as Element).compareDocumentPosition(find(id("build-dock"))) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  afterEach(() => {
    document.documentElement.removeAttribute("data-rc-held");
  });

  it("held upright has pause and one speed button beside the dock, and one time control in all", () => {
    document.documentElement.setAttribute("data-rc-held", "upright");
    document.documentElement.setAttribute("data-rc-window", "full");
    act(() => {
      ui = mountUi(root, bridge);
    });
    expect(root.querySelectorAll('[data-time="pause"]').length).toBe(1);
    expect(root.querySelector('[data-time="step"]')).not.toBeNull();
    expect(time()?.closest("section")?.parentElement?.parentElement?.querySelector(id("build-dock"))).not.toBeNull();
    expect(beforeDock()).toBe(true);
  });

  it("held sideways keeps the three speeds at the top", () => {
    mount();
    expect(root.querySelectorAll("[data-time]").length).toBe(4);
  });

  it("is marked for the style sheets while a finger is what pressed last", () => {
    mount();
    const mark = (): string | undefined => document.documentElement.dataset["rcFinger"];
    expect(mark()).toBe("no");
    press("touch");
    expect(mark()).toBe("yes");
    press("mouse");
    expect(mark()).toBe("no");
  });
});
