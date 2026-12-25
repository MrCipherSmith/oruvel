// @vitest-environment happy-dom
// The words of a sign in two steps, by pointer, finger and key; the hint card over the interface; and
// where the focus goes when a panel opens and closes by keyboard (D_hints_and_topics).
import { loadHints } from "@rc/content";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { connectBridge } from "../actions";
import { BUILD_CATEGORIES } from "../bridge";
import { heldSign, hint } from "../hints";
import { createMockBridge, mockBuildList, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";

const { holdMs, tipMs, tipMoreMs, tipStaySeconds } = loadHints();
let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;

const id = (name: string): string => `[data-testid="${name}"]`;
const maybe = (selector: string): HTMLElement | null => root.querySelector<HTMLElement>(selector);
const find = (selector: string): HTMLElement => {
  const element = maybe(selector);
  if (element === null) throw new Error(`nothing matches ${selector}`);
  return element;
};
const wait = (ms: number): void => {
  act(() => void vi.advanceTimersByTime(ms));
};
const point = (name: string, target: Element, kind: "mouse" | "touch", at = 0): void => {
  act(() => {
    const event = new Event(name, { bubbles: true, cancelable: true });
    for (const [key, value] of Object.entries({ pointerType: kind, isPrimary: true, buttons: 0, clientX: at, clientY: at, relatedTarget: null })) Object.defineProperty(event, key, { value });
    target.dispatchEvent(event);
  });
};
const press = (key: string, shiftKey = false): boolean => {
  let free = true;
  act(() => {
    free = (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));
  });
  return free;
};
/** Enter on the focused button: the browser makes a click of it. */
const enter = async (): Promise<void> => {
  if (press("Enter")) act(() => (document.activeElement as HTMLElement).click());
  await settle();
};
/** Observers and what waits for a panel to settle. */
const settle = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(200);
  });
};
const focused = (): string | undefined => (document.activeElement as HTMLElement | null)?.dataset["testid"];

beforeEach(() => {
  vi.useFakeTimers();
  document.documentElement.removeAttribute("data-rc-window");
  document.body.innerHTML = '<canvas id="view" tabindex="0"></canvas><div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  // The page has no layout here: everything that is there counts as drawn.
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  setLanguage("ru");
  setCatalogueOverride(null);
  takeMissingKeys();
  bridge = createMockBridge(shippedCalendar(), { build: mockBuildList() });
  act(() => {
    ui = mountUi(root, bridge);
  });
});

afterEach(() => {
  act(() => ui?.unmount());
  ui = null;
  connectBridge(null);
  expect(takeMissingKeys()).toEqual([]);
  vi.restoreAllMocks();
  vi.useRealTimers();
  heldSign.value = false;
});

describe("the words of a sign", () => {
  const bell = (): HTMLElement => find(id("herald-bell"));
  it("come in two steps under a resting pointer, in place of the browser's own, which it gives back", () => {
    const title = bell().getAttribute("title") ?? "";
    point("pointerover", bell(), "mouse");
    wait(tipMs - 1);
    expect(maybe(id("tip"))).toBeNull();
    wait(1);
    expect(find(id("tip")).textContent).toBe("Журнал Вестника");
    expect(bell().hasAttribute("title")).toBe(false);
    wait(tipMoreMs);
    expect(find(id("tip")).textContent).toContain("Число на колоколе");
    point("pointerout", bell(), "mouse");
    expect(maybe(id("tip"))).toBeNull();
    expect(bell().getAttribute("title")).toBe(title);
  });
  it("do not come where the name can be read on the sign itself", () => {
    const button = find(id("dock-category-roads"));
    button.title = button.textContent;
    const width = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 90, bottom: 44, width: 90, height: 44 } as DOMRect);
    point("pointerover", button, "mouse");
    wait(tipMoreMs);
    expect(maybe(id("tip"))).toBeNull();
    point("pointerout", button, "mouse");
    width.mockReturnValue({ left: 0, top: 0, right: 1, bottom: 1, width: 1, height: 1 } as DOMRect);
    point("pointerover", button, "mouse");
    wait(tipMoreMs);
    expect(maybe(id("tip"))).not.toBeNull();
    point("pointerout", button, "mouse");
  });
  it("come whole to a finger that holds the sign, and letting go presses nothing", () => {
    const clicks = vi.fn();
    bell().addEventListener("click", clicks);
    point("pointerdown", bell(), "touch");
    wait(holdMs);
    expect(find(id("tip")).textContent).toContain("Число на колоколе");
    point("pointerup", bell(), "touch");
    act(() => bell().click());
    expect(clicks).not.toHaveBeenCalled();
    expect(heldSign.value).toBe(true);
    wait(tipStaySeconds * 1000);
    expect(maybe(id("tip"))).toBeNull();
    // A tap is a tap, and a finger that moves scrolls.
    point("pointerdown", bell(), "touch");
    wait(100);
    point("pointerup", bell(), "touch");
    act(() => bell().click());
    expect(clicks).toHaveBeenCalledTimes(1);
    point("pointerdown", bell(), "touch");
    point("pointermove", bell(), "touch", 40);
    wait(holdMs);
    expect(maybe(id("tip"))).toBeNull();
  });
});

describe("a hint", () => {
  it("is a card with a cross that lies beside its thing and says it politely", () => {
    act(() => {
      hint.value = { id: "sheet", at: { left: 300, top: 100, right: 340, bottom: 300 } };
    });
    const card = find(id("hint-card"));
    expect([card.dataset["hint"], card.getAttribute("role")]).toEqual(["sheet", "status"]);
    act(() => find(id("hint-dismiss")).click());
    expect(maybe(id("hint-card"))).toBeNull();
  });
});

describe("the interface by keyboard", () => {
  it("a panel opened from a button takes the focus and gives it back when it closes", async () => {
    find(id("dock-category-water_food")).focus();
    await enter();
    expect(find(id("build-tray")).contains(document.activeElement)).toBe(true);
    act(() => void ui?.closeTopLayer());
    await settle();
    expect(focused()).toBe("dock-category-water_food");
  });
  it("a panel opened by a hotkey leaves the focus on the map, and Tab goes into it", async () => {
    (document.getElementById("view") as HTMLElement).focus();
    press("1");
    act(() => ui?.toggleCategoryAt(BUILD_CATEGORIES.indexOf("water_food")));
    await settle();
    expect(root.contains(document.activeElement)).toBe(false);
    expect(maybe(id("build-tray"))).not.toBeNull();
    expect(press("Tab")).toBe(false);
    expect(find(id("build-tray")).contains(document.activeElement)).toBe(true);
    act(() => void ui?.closeTopLayer());
    await settle();
    // Back to the map: Space is the pause again.
    expect(root.contains(document.activeElement)).toBe(false);
  });
  it("a button the mouse pressed gets no focus back from a sheet that a key opened", async () => {
    const button = find(id("herald-bell"));
    const sheet = (): HTMLElement => {
      const made = document.createElement("div");
      made.setAttribute("aria-modal", "true");
      made.innerHTML = "<button></button>";
      act(() => {
        root.append(made);
        (made.firstElementChild as HTMLElement).focus();
      });
      return made;
    };
    point("pointerdown", button, "mouse");
    button.focus();
    press("Escape");
    const first = sheet();
    await settle();
    press("Escape");
    act(() => first.remove());
    await settle();
    expect(root.contains(document.activeElement)).toBe(false);
    // Pressed with a key it was the keyboard's.
    button.focus();
    press("Enter");
    const second = sheet();
    await settle();
    press("Escape");
    act(() => second.remove());
    await settle();
    expect(focused()).toBe("herald-bell");
  });
  it("a sheet with a field at its top is not entered in the field: the next hotkey would be typed", async () => {
    const opener = find(id("herald-bell"));
    press("Tab");
    opener.focus();
    press("h");
    act(() => {
      const sheet = document.createElement("div");
      sheet.setAttribute("aria-modal", "true");
      sheet.innerHTML = '<input type="search"><button data-testid="first-button"></button>';
      root.append(sheet);
    });
    await settle();
    expect(focused()).toBe("first-button");
  });
  it("a press with the mouse moves no focus", async () => {
    point("pointerdown", find(id("herald-bell")), "mouse");
    act(() => find(id("herald-bell")).click());
    await act(async () => Promise.resolve());
    // Nor does a key that comes right after it.
    press(" ");
    await settle();
    expect(maybe(id("herald-log"))).not.toBeNull();
    expect(root.contains(document.activeElement)).toBe(false);
    // Closed by a key it gives nothing back: the button was never the keyboard's.
    press("Escape");
    act(() => void ui?.closeTopLayer());
    await settle();
    expect(maybe(id("herald-log"))).toBeNull();
    expect(root.contains(document.activeElement)).toBe(false);
  });
});
