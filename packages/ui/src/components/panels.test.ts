// @vitest-environment happy-dom
// The build dock, the tray, the undo chip, the refusal message, the confirmation and the
// inspector drawer (M1-35, M1-36), drawn from the mock bridge.
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge } from "../actions";
import { BUILD_CATEGORIES, type HouseInspector, type InspectorData, type InspectorSlot } from "../bridge";
import { createMockBridge, mockBuildList, mockInspector, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import { lensRequest } from "../store";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";

const calendar = shippedCalendar();

let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;

const all = (selector: string): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(selector)];
const maybe = (testId: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const find = (testId: string): HTMLElement => {
  const element = maybe(testId);
  if (element === null) throw new Error(`no control with data-testid ${testId}`);
  return element;
};
const text = (testId: string): string => find(testId).textContent ?? "";
const click = (testId: string): void => {
  act(() => {
    find(testId).click();
  });
};
const mount = (): UiHandle => {
  act(() => {
    ui = mountUi(root, bridge);
  });
  return ui as unknown as UiHandle;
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
});

describe("build dock and tray", () => {
  const chosen = (): (string | undefined)[] => all('[data-testid="build-dock"] [data-selected="yes"]').map((button) => button.dataset["testid"]);

  it("shows nine category buttons and the demolish tool; locked categories cannot be opened", () => {
    mount();
    expect(find("build-dock").getAttribute("aria-label")).toBe("Строительство");
    for (const id of BUILD_CATEGORIES) expect(maybe(`dock-category-${id}`), id).not.toBeNull();
    expect(all('[data-testid^="dock-category-"]')).toHaveLength(9);
    expect(find("dock-category-roads").getAttribute("aria-label")).toBe("Дороги");
    // Roads have one kind: no tray opens, so the hover text says what its card would.
    expect(find("dock-category-roads").title).toBe("Дороги — клавиша 1\nТропа: 3 кольца за клетку. По тропам ходят жители и возят грузы");
    expect(find("dock-category-stores_trade").title).toBe("Склады и торговля — клавиша 6");
    expect(find("dock-category-roads").getAttribute("aria-disabled")).toBe("false");
    expect(find("dock-category-worship").getAttribute("aria-disabled")).toBe("true");
    // Every sign has its word under it, for those who do not read signs (D_no_traps_in_building).
    expect(all('[data-testid="build-dock"] button').map((button) => button.querySelector("span")?.textContent)).toEqual(["Дороги", "Дома", "Вода", "Поля", "Сырьё", "Склады", "Забота", "Святыни", "Стройки", "Снос"]);
    expect(find("dock-category-worship").title).toBe("Почитание: здесь пока нечего строить");
    expect(maybe("build-tray")).toBeNull();
    click("dock-category-worship");
    expect(maybe("build-tray")).toBeNull();
    expect(maybe("dock-demolish")).not.toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("opens a tray of cards with cost, purpose and unmet requirements from the bridge (UI-S2)", () => {
    mount();
    click("dock-category-stores_trade");
    expect(find("dock-category-stores_trade").getAttribute("aria-expanded")).toBe("true");
    expect(find("build-tray").getAttribute("aria-label")).toBe("Что построить: Склады и торговля");
    expect(all('[data-testid^="build-card-"]').map((card) => card.dataset["testid"])).toEqual(["build-card-granary", "build-card-food_stall"]);
    const granary = find("build-card-granary");
    expect(granary.textContent).toContain("Житница");
    expect(granary.querySelector('[data-value="cost"]')?.textContent).toBe("80 колец");
    expect(granary.textContent).toContain("Хранит еду для лавок");
    expect(granary.dataset["unmet"]).toBe("yes");
    expect(granary.querySelector("[data-unmet-key]")?.textContent).toBe("Не хватает колец: 35");
    expect(granary.querySelector("[data-unmet-key] svg")?.getAttribute("aria-label")).toBe("Не выполнено");
    expect(find("build-card-food_stall").dataset["unmet"]).toBe("no");
    expect(find("build-card-food_stall").querySelector("kbd")?.textContent).toBe("V");

    click("dock-category-stores_trade");
    expect(maybe("build-tray")).toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("takes the only thing of a category in hand at once, and puts it down at the next press (D_one_press_tools)", () => {
    const handle = mount();
    click("dock-category-roads");
    expect(bridge.current().tool?.choice).toEqual({ kind: "road", id: "road_dirt" });
    expect(maybe("build-tray")).toBeNull();
    expect(chosen()).toEqual(["dock-category-roads"]);
    expect(find("dock-category-roads").getAttribute("aria-pressed")).toBe("true");
    expect(find("dock-category-roads").hasAttribute("aria-expanded")).toBe(false);
    expect(text("hand-chip")).toContain("3 кольца за клетку");
    click("dock-category-roads");
    expect(bridge.current().tool).toBeNull();
    // From an open tray of another category, and by the key.
    click("dock-category-water_food");
    act(() => handle.toggleCategoryAt(0));
    expect(handle.openCategory()).toBeNull();
    expect(bridge.current().tool?.choice.kind).toBe("road");
    act(() => handle.toggleCategoryAt(0));
    expect(bridge.current().tool).toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("sends the choice of a card to the bridge and marks the tool in hand", () => {
    mount();
    click("dock-category-water_food");
    click("build-card-well");
    expect(bridge.current().tool).toEqual({ choice: { kind: "building", id: "well" } });
    // The tray folds as soon as a card is taken: the category stays lit, and the bar above the dock names the tool.
    expect(maybe("build-tray")).toBeNull();
    expect(chosen()).toEqual(["dock-category-water_food"]);
    expect(text("hand-chip")).toContain("Колодец");
    expect(find("hand-chip").dataset["form"]).toBe("compact");
    // The bar's button puts the tool down.
    click("hand-put-away");
    expect(bridge.current().tool).toBeNull();
    expect(maybe("hand-bar")).toBeNull();
    expect(takeMissingKeys()).toEqual([]);

    click("dock-demolish");
    expect(bridge.current().tool).toEqual({ choice: { kind: "demolish", id: "" } });
    expect(find("dock-demolish").getAttribute("aria-pressed")).toBe("true");
    click("dock-demolish");
    expect(bridge.current().tool).toBeNull();
  });

  it("has at most one chosen button: another tray puts the tool down, demolish shuts the tray", () => {
    const handle = mount();
    expect(chosen()).toEqual([]);
    click("dock-category-water_food");
    click("build-card-well");
    // Taking the card folded the tray; the tool's category stays the chosen one.
    void handle;
    expect(maybe("build-tray")).toBeNull();
    expect(bridge.current().tool?.choice.id).toBe("well");
    expect(chosen()).toEqual(["dock-category-water_food"]);
    click("dock-category-stores_trade");
    expect(bridge.current().tool).toBeNull();
    expect(chosen()).toEqual(["dock-category-stores_trade"]);
    expect(all('[data-testid^="build-card-"][aria-pressed="true"]')).toHaveLength(0);
    click("build-card-granary");
    expect(chosen()).toEqual(["dock-category-stores_trade"]);
    click("dock-demolish");
    expect(maybe("build-tray")).toBeNull();
    expect(chosen()).toEqual(["dock-demolish"]);
    click("dock-category-water_food");
    expect(bridge.current().tool).toBeNull();
    expect(chosen()).toEqual(["dock-category-water_food"]);
  });

  it("puts the tool down with the lit category, with Escape, and by the hotkeys, one step at a time", () => {
    const handle = mount();
    click("dock-category-water_food");
    click("build-card-well");
    // A press on the lit category leads one step back, to the choice; the next press closes the tray.
    click("dock-category-water_food");
    expect(chosen()).toEqual(["dock-category-water_food"]);
    expect(bridge.current().tool).toBeNull();
    expect(maybe("build-tray")).not.toBeNull();
    click("dock-category-water_food");
    expect(chosen()).toEqual([]);
    expect(maybe("build-tray")).toBeNull();
    // By the keys: the card's letter takes the tool and folds the tray, as a press does.
    act(() => handle.toggleCategoryAt(2));
    act(() => void handle.chooseCardAt(0));
    expect(bridge.current().tool).not.toBeNull();
    expect(handle.openCategory()).toBeNull();
    expect(handle.chooseCardAt(0)).toBe(false);
    // The key of the lit category leads to its tray at once, so that the key and a letter choose again.
    act(() => handle.toggleCategoryAt(2));
    expect(bridge.current().tool).toBeNull();
    expect(handle.openCategory()).toBe("water_food");
    act(() => void handle.chooseCardAt(1));
    expect(bridge.current().tool?.choice.id).toBe("flood_plot");
    // Another category's key puts the tool down and opens that tray.
    act(() => handle.toggleCategoryAt(5));
    expect(bridge.current().tool).toBeNull();
    expect(chosen()).toEqual(["dock-category-stores_trade"]);
    // Escape steps back one level at a time: the tray alone, ...
    let closed = false;
    act(() => void (closed = handle.closeTopLayer()));
    expect(closed).toBe(true);
    expect(handle.openCategory()).toBeNull();
    // ... a tool alone, and with an inspector open the tool first and the panel after it.
    act(() => handle.toggleCategoryAt(5));
    act(() => void handle.chooseCardAt(0));
    set({ selection: { kind: "tile", x: 3, y: 4 } });
    act(() => void (closed = handle.closeTopLayer()));
    expect(bridge.current().tool).toBeNull();
    expect(bridge.current().selection).toEqual({ kind: "tile", x: 3, y: 4 });
    act(() => void (closed = handle.closeTopLayer()));
    expect(bridge.current().selection).toBeNull();
    act(() => void (closed = handle.closeTopLayer()));
    expect(closed).toBe(false);
  });

  it("shows a category's hover text only while its tray is shut", () => {
    mount();
    expect(find("dock-category-stores_trade").title).not.toBe("");
    click("dock-category-stores_trade");
    expect(find("dock-category-stores_trade").title).toBe("");
    click("dock-category-stores_trade");
    expect(find("dock-category-stores_trade").title).toBe("Склады и торговля — клавиша 6");
  });

  it("answers the router's category and card hotkeys through the handle", () => {
    const handle = mount();
    expect(handle.openCategory()).toBeNull();
    expect(handle.chooseCardAt(0)).toBe(false);
    act(() => handle.toggleCategoryAt(2));
    expect(handle.openCategory()).toBe("water_food");
    expect(handle.chooseCardAt(5)).toBe(false);
    let chosen = false;
    act(() => {
      chosen = handle.chooseCardAt(1);
    });
    expect(chosen).toBe(true);
    expect(bridge.current().tool?.choice.id).toBe("flood_plot");
    // The tray folded when the card was taken; the key of an empty category opens nothing.
    expect(handle.openCategory()).toBeNull();
    act(() => handle.toggleCategoryAt(7));
    expect(handle.openCategory()).toBeNull();
    expect(bridge.current().tool?.choice.id).toBe("flood_plot");
    act(() => handle.toggleCategoryAt(2));
    expect(handle.openCategory()).toBe("water_food");
    act(() => handle.toggleCategoryAt(2));
    expect(handle.openCategory()).toBeNull();
  });

  it("draws no dock when the bridge gives no build list", () => {
    bridge = createMockBridge(calendar);
    mount();
    expect(maybe("build-dock")).toBeNull();
    expect(maybe("undo-chip")).toBeNull();
    expect(maybe("inspector")).toBeNull();
  });
});

describe("undo chip, refusal message, confirmation", () => {
  it("shows the undo chip while the bridge offers the undo and passes the click on", () => {
    mount();
    expect(maybe("undo-chip")).toBeNull();
    set({ undo: { nameKey: "road.road_dirt.name", hotkey: "⌘Z" } });
    expect(text("undo-chip")).toBe("Вернуть: Тропа⌘Z");
    click("undo-chip");
    expect(bridge.undoRequests.count).toBe(1);
    expect(maybe("undo-chip")).toBeNull();
  });

  it("places the refusal at the given screen point with the reason's text (FR-UI-04)", () => {
    mount();
    set({ refusal: { id: 1, reasonKey: "reject.road.terrain", x: 412, y: 305 } });
    const message = find("refusal-message");
    expect(message.textContent).toBe("По этой земле дорогу не проложить.");
    expect(message.getAttribute("role")).toBe("status");
    expect(message.style.getPropertyValue("--rc-at-x")).toBe("412px");
    expect(message.style.getPropertyValue("--rc-at-y")).toBe("305px");
    set({ refusal: { id: 2, reasonKey: "ui.refuse.plotTooSmall", reasonParams: { min: 2 }, x: 10, y: 20 } });
    expect(find("refusal-message")).not.toBe(message);
    expect(text("refusal-message")).toBe("Надел слишком мал. Наименьшая сторона: 2");
    set({ refusal: null });
    expect(maybe("refusal-message")).toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("asks before a destructive action and reports the answer (FR-UI-12)", () => {
    const handle = mount();
    const confirm = {
      id: 1,
      titleKey: "ui.confirm.demolish.title",
      lines: [
        { key: "ui.confirm.demolish.buildings", params: { count: 12 } },
        { key: "ui.confirm.demolish.houses", params: { count: 3 } },
      ],
      acceptKey: "ui.confirm.demolish.accept",
      declineKey: "ui.confirm.demolish.decline",
    };
    expect(handle.modalOpen()).toBe(false);
    set({ confirm });
    expect(handle.modalOpen()).toBe(true);
    expect(find("confirm-dialog").getAttribute("role")).toBe("alertdialog");
    expect(text("confirm-dialog")).toBe("Снести всё это?Построек под снос: 12Из них домов с жителями: 3ОставитьСнести");
    click("confirm-accept");
    expect(bridge.confirmAnswers).toEqual([true]);
    expect(maybe("confirm-dialog")).toBeNull();
    set({ confirm: { ...confirm, id: 2 } });
    click("confirm-decline");
    expect(bridge.confirmAnswers).toEqual([true, false]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("closes layers from the top: confirmation, tray, inspector", () => {
    const handle = mount();
    set({ selection: { kind: "tile", x: 1, y: 1 }, confirm: { id: 5, titleKey: "ui.confirm.demolish.title", lines: [], acceptKey: "ui.confirm.demolish.accept", declineKey: "ui.confirm.demolish.decline" } });
    click("dock-category-water_food");
    const close = (): boolean => {
      let closed = false;
      act(() => {
        closed = handle.closeTopLayer();
      });
      return closed;
    };
    expect(close()).toBe(true);
    expect(bridge.confirmAnswers).toEqual([false]);
    expect(maybe("build-tray")).not.toBeNull();
    expect(close()).toBe(true);
    expect(maybe("build-tray")).toBeNull();
    expect(maybe("inspector")).not.toBeNull();
    expect(close()).toBe(true);
    expect(maybe("inspector")).toBeNull();
    expect(close()).toBe(false);
  });
});

describe("a refusal near the upper edge (round 3, first-time player D-7)", () => {
  it("stands under the pointer, in the hint's place, where the window's edge would cut it", () => {
    mount();
    const reasonKey = "reject.building.road";
    set({ hint: { x: 900, y: 90, reasonKey, cost: 3 }, refusal: { id: 901, reasonKey, x: 900, y: 90 } });
    expect(find("refusal-message").dataset["side"]).toBe("below");
    expect(maybe("pointer-hint")).toBeNull();
    set({ hint: { x: 900, y: 400, reasonKey, cost: 3 }, refusal: { id: 902, reasonKey, x: 900, y: 400 } });
    expect(find("refusal-message").dataset["side"]).toBe("above");
    expect(maybe("pointer-hint")).not.toBeNull();
  });
});

describe("the hint beside the pointer (first-time player D-1, D-10)", () => {
  it("stands beside the outline of a building in hand, on the side that has room, and else at the pointer (evening builder D-9)", () => {
    mount();
    const at = { y: 200, reasonKey: null, cost: 120 } as const;
    const wide = window.innerWidth;
    for (const [beside, side, from] of [[{ left: 200, right: 400 }, "right", "400px"], [{ left: wide - 300, right: wide - 100 }, "left", "300px"], [{ left: 40, right: wide - 40 }, "pointer", "300px"]] as const) {
      set({ hint: { ...at, x: 300, beside } });
      expect(find("pointer-hint").dataset["side"]).toBe(side);
      expect(find("pointer-hint").style.getPropertyValue("--rc-at-x")).toBe(from);
    }
  });

  it("an allowed place shows the price; a place without a road beside it shows the price and the warning with its remedy", () => {
    mount();
    set({ hint: { x: 300, y: 200, reasonKey: null, cost: 120 } });
    expect(find("pointer-hint").dataset["verdict"]).toBe("allowed");
    expect(find("pointer-hint").querySelector('[data-value="warning"]')).toBeNull();
    set({ hint: { x: 300, y: 200, reasonKey: null, cost: 120, warningKey: "warn.building.noRoadBeside", warningParams: { building: { key: "building.granary.name" } } } });
    const hint = find("pointer-hint");
    expect(hint.dataset["verdict"]).toBe("warned");
    expect(hint.dataset["warning"]).toBe("warn.building.noRoadBeside");
    expect(hint.textContent).toContain("120");
    expect(hint.querySelector('[data-value="warning"]')?.textContent).toBe(
      "Рядом нет дороги. Житница без неё не заработает: ставьте вплотную или подведите дорогу после.",
    );
    // Not by colour alone: the warning has its sign.
    expect(hint.querySelector("svg")).not.toBeNull();
    // A refusal wins over a warning.
    set({ hint: { x: 300, y: 200, reasonKey: "ui.refuse.tooFarFromRoad", reasonParams: { building: { key: "building.house_lot.name" }, reach: { key: "guide.span.tiles", count: 2 } }, cost: 30, warningKey: "warn.building.noRoadBeside" } });
    expect(find("pointer-hint").dataset["verdict"]).toBe("refused");
    expect(find("pointer-hint").textContent).toBe("Слишком далеко от дороги. Участок: не дальше 2 клеток от дороги.");
    set({ hint: { x: 300, y: 200, reasonKey: "ui.refuse.needsGround.floodplain", reasonParams: { building: { key: "building.flood_plot.name" }, where: { key: "ui.marks.where.left" } }, cost: 0 } });
    expect(find("pointer-hint").textContent).toContain("только на пойме. Пойма — ярко-зелёная земля у реки");
    // Where to go, not only where not: the marks on the ground, and the side of the screen they lie beyond.
    expect(find("pointer-hint").textContent).toContain("Где можно — отмечено на земле; ближайшее такое место — за левым краем экрана.");
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("victory card (FR-MISS-05)", () => {
  const won = { missionKey: "mission.m01_first_furrow.title", canMoveOn: false };
  it("asks how to go on; moving on is shown but switched off while there is no next mission", () => {
    const handle = mount();
    expect(maybe("victory-card")).toBeNull();
    set({ victory: won });
    expect(text("victory-card")).toContain("Миссия выполнена");
    expect(text("victory-card")).toContain("Первая борозда");
    expect(handle.modalOpen()).toBe(true);
    const moveOn = find("victory-move-on") as HTMLButtonElement;
    expect(moveOn.disabled).toBe(true);
    expect(moveOn.textContent).toContain("Пока недоступно");
    expect(handle.closeTopLayer()).toBe(true);
    expect(maybe("victory-card")).not.toBeNull();
    click("victory-stay");
    expect(bridge.commands).toEqual([{ kind: "continueMission", choice: "stayAndGovern" }]);
    set({ victory: null });
    expect(maybe("victory-card")).toBeNull();
    expect(handle.modalOpen()).toBe(false);
    expect(takeMissingKeys()).toEqual([]);
  });
  it("lets the player move on once there is a next mission", () => {
    mount();
    set({ victory: { ...won, canMoveOn: true } });
    click("victory-move-on");
    expect(bridge.commands).toEqual([{ kind: "continueMission", choice: "moveOn" }]);
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("inspector drawer", () => {
  const show = (slot: InspectorSlot, change: (data: InspectorData) => InspectorData = (data) => data): void => {
    bridge.inspectorAnswer = () => change(mockInspector(slot));
    set({ selection: { kind: "building", id: 1 } });
  };
  const value = (name: string): string => find("inspector").querySelector(`[data-value="${name}"]`)?.textContent ?? "";

  it("is closed until something is selected, and closes through the bridge", () => {
    mount();
    expect(maybe("inspector")).toBeNull();
    show("tile");
    expect(find("inspector").dataset["slot"]).toBe("tile");
    expect(find("inspector").getAttribute("aria-label")).toBe("Сведения");
    click("inspector-close");
    expect(bridge.current().selection).toBeNull();
    expect(maybe("inspector")).toBeNull();
  });

  it("house: tier, residents, the needs of this tier and exactly the bridge's next-tier list (FR-HOUS-06)", () => {
    mount();
    show("house");
    const data = mockInspector("house") as HouseInspector;
    expect(value("title")).toBe("Участок");
    expect(value("tier")).toBe("Жильё: Мазанка");
    expect(value("residents")).toBe("Жители: 7 из 8");
    const lines = (group: string): [string | undefined, string | undefined][] =>
      all(`[data-needs="${group}"] [data-need]`).map((line) => [line.dataset["need"], line.dataset["met"]]);
    // What is missing stands first (evening builder D-10).
    expect(lines("now")).toEqual([["food", "no"], ["water", "yes"]]);
    expect(data.needs).toHaveLength(2);
    expect(lines("next")).toEqual((data.next?.lines ?? []).map((line) => [line.id, line.met ? "yes" : "no"]));
    expect(find("inspector").textContent).toContain("Для следующей ступени: Кирпичный домик");
    expect(find("inspector").textContent).toContain("ПосудаНе хватает");
    // The reason is the first line of the body, with its "show me" link (FR-UI-05).
    const reason = find("inspector-reason");
    expect(reason.parentElement?.firstElementChild).toBe(reason);
    expect(reason.textContent).toBe("Дом скоро опустится на ступень. Не хватает: Ячмень. В запасе 2 месяца.Показать");
    click("inspector-show-reason");
    expect(bridge.lenses).toEqual(["food"]);
    expect(lensRequest.value).toBe("food");
    click("inspector-show-now-food");
    expect(bridge.current().selection).toEqual({ kind: "building", id: 4 });
    expect(maybe("inspector-show-next-fire_watch")).toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("house: who lives there by age, who looks for a home, and what would bring more children, without a warning", () => {
    mount();
    show("house");
    expect(root.querySelector('[data-value="family"]')).toBeNull();
    const family = { children: 1, grown: 4, old: 2, seekers: 0, places: 0, holdKey: null } as const;
    const words = (key: string): string => root.querySelector(`[data-value="${key}"]`)?.textContent ?? "";
    show("house", (data) => ({ ...data, family }));
    expect(words("family")).toMatch(/1.*4.*2/);
    expect([words("seekers"), words("births")]).toEqual(["", ""]);
    show("house", (data) => ({ ...data, family: { ...family, children: 0, old: 0, seekers: 2, places: 5, holdKey: "ui.house.family.hold.dry" } }));
    expect(words("family")).not.toMatch(/0/);
    expect(words("seekers")).toMatch(/2.*5/);
    expect(words("births")).not.toBe("");
    show("house", (data) => ({ ...data, family: { ...family, seekers: 2 } }));
    expect(words("seekers")).not.toMatch(/\{/);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("house: what the next step lacks stands above what the house has, and a need can say its own state (evening builder D-4, D-10)", () => {
    mount();
    const house = mockInspector("house") as HouseInspector;
    const met = (house.needs ?? []).map((line) => ({ ...line, met: true }));
    const order = (): (string | undefined)[] => all("[data-needs]").map((list) => list.dataset["needs"]);
    show("house", () => ({ ...house, reason: null, needs: met }));
    expect(order()).toEqual(["next", "now"]);
    // Nothing the player could bring: the present comes first again.
    show("house", () => ({ ...house, reason: null, needs: met, next: { tierKey: null, lines: [{ id: "need.tierLimit", labelKey: "need.tierLimit", met: false }] } }));
    expect(order()).toEqual(["now", "next"]);
    show("house", () => ({ ...house, reason: null, needs: [{ id: "need.water", labelKey: "service.clean_water.name", met: false, stateKey: "ui.inspector.need.failing.carried" }] }));
    expect(order()).toEqual(["now", "next"]);
    expect(find("inspector").textContent).toContain("Чистая водаНе хватает: её приносит водонос");
  });

  it("building: reason first when idle, workers, the walker it has out, footer actions", () => {
    mount();
    show("building");
    expect(value("title")).toBe("Житница");
    expect(value("state")).toBe("Простаивает");
    expect(find("inspector-reason").dataset["reason"]).toBe("route.notOnRoad");
    expect(value("workers")).toBe("Работники: 2 из 6");
    expect(value("walker")).toBe("В пути: ВозчикПоказать");
    click("inspector-action-demolish");
    expect(bridge.inspectorActions).toEqual(["demolish"]);
    click("inspector-show-walker");
    expect(bridge.current().selection).toEqual({ kind: "walker", id: 9 });
    expect(takeMissingKeys()).toEqual([]);
  });

  it("a goods yard: a limit for each good, taken back as easily, and the same limits for every yard (FR-STOR-02, 03)", () => {
    mount();
    const row = (good: string, units: number, limit: number | null, other: "refuse" | "empty" | null = null) => ({ good, goodKey: `good.${good}.name`, picture: null, units, limit, other });
    const yard = (rows: readonly ReturnType<typeof row>[], others: number, differing: number) => (data: InspectorData): InspectorData =>
      ({ ...data, store: { goods: [], units: 120, room: 400, limits: { rows, choices: [20, 40, 60], others, differing } } }) as InspectorData;
    const choice = (good: string) => find(`inspector-limit-${good}`) as HTMLSelectElement;
    const choose = (good: string, value: string): void => {
      act(() => {
        choice(good).value = value;
        choice(good).dispatchEvent(new Event("change", { bubbles: true }));
      });
    };
    show("building", yard([row("clay", 90, 60), row("baskets", 0, null), row("reeds", 30, 37), row("pottery", 0, null, "refuse")], 2, 1));
    expect(["clay", "baskets", "reeds", "pottery"].map((good) => choice(good).selectedOptions[0]?.textContent)).toEqual(["60", "без предела", "37", "не берёт"]);
    expect(choice("clay").getAttribute("aria-label")).toBe("Глина: держать не больше");
    expect(value("limit-over")).toContain("на другой двор");
    choose("baskets", "40");
    choose("clay", "none");
    click("inspector-limits-copy");
    expect(bridge.storeOrders).toEqual([["baskets", 40], ["clay", null], "copy"]);
    // Alike already: the button says so and orders nothing.
    show("building", yard([row("clay", 60, 60)], 2, 0));
    set({ funds: 2 });
    expect(find("inspector-limits-copy").getAttribute("aria-disabled")).toBe("true");
    click("inspector-limits-copy");
    expect(bridge.storeOrders).toHaveLength(3);
    // The only yard has nobody to copy to, and nowhere to send what is over.
    show("building", yard([row("clay", 90, 60)], 0, 0));
    set({ funds: 3 });
    expect(root.querySelector('[data-testid="inspector-limits-copy"]')).toBeNull();
    expect(value("limit-over")).toContain("другого двора нет");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("turns a standing building with one press, and with three actions the row says so, for a narrow window", () => {
    mount();
    show("building", (data) => ({ ...data, actions: ["turn", "demolish"] }));
    expect(find("inspector-action-turn").textContent).toBe("Повернуть");
    expect(find("inspector-action-turn").parentElement?.dataset["many"]).toBe("no");
    click("inspector-action-turn");
    click("inspector-action-turn");
    expect(bridge.inspectorActions).toEqual(["turn", "turn"]);
    show("building", (data) => ({ ...data, actions: ["switchOff", "turn", "demolish"] }));
    set({ funds: 1 });
    expect(find("inspector-action-turn").parentElement?.dataset["many"]).toBe("yes");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("rubble: offers to rebuild with the price, and says why not when it cannot be done (FR-RISK-03)", () => {
    mount();
    const rubble = (reasonKey: string | null) => (data: InspectorData): InspectorData =>
      ({ ...data, stateKey: "ui.inspector.state.ruin", reason: { key: "report.fire.rubble" }, actions: ["rebuild", "demolish"], rebuild: { cost: 5, reasonKey } });
    show("building", rubble(null));
    expect(value("state")).toBe("Руины");
    expect(value("rebuild-cost")).toBe("Восстановить: 5 колец");
    click("inspector-action-rebuild");
    expect(bridge.inspectorActions).toEqual(["rebuild"]);
    show("building", rubble("reject.funds.short"));
    set({ funds: 0 });
    expect((find("inspector-action-rebuild") as HTMLButtonElement).disabled).toBe(true);
    expect((find("inspector-action-demolish") as HTMLButtonElement).disabled).toBe(false);
    expect(value("rebuild-refused")).toBe("В казне не хватает колец.");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("fire risk: a bar, and the warning once the building shows its mark (FR-RISK-01)", () => {
    mount();
    show("house", (data) => ({ ...data, fireRisk: { percent: 40, marked: false } }));
    expect(find("inspector").querySelector('[data-bar="fireRisk"]')?.textContent).toContain("Риск пожара");
    expect(maybe("inspector-fire-mark")).toBeNull();
    show("house", (data) => ({ ...data, fireRisk: { percent: 72, marked: true } }));
    set({ funds: 1 });
    expect(text("inspector-fire-mark")).toContain("Дозорный давно здесь не проходил.");
    // The shell says what exactly the watch lacks here, and the panel says that instead (D_reference_book).
    show("house", (data) => ({
      ...data,
      fireRisk: {
        percent: 72, marked: true, causeKey: "ui.watch.cause.far",
        causeParams: { steps: { key: "book.n.tiles", count: 41 }, budget: { key: "book.n.tiles", count: 34 } },
      },
    }));
    set({ funds: 2 });
    expect(text("inspector-fire-mark")).toContain("досюда 41 клетка дороги, а он проходит только 34 клетки");
    expect(find("inspector-fire-mark").querySelector("[data-cause]")?.getAttribute("data-cause")).toBe("ui.watch.cause.far");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("plot: crop, size, expected yield and the three factors as cords (FR-FARM-07)", () => {
    mount();
    show("plot");
    expect(value("crop")).toBe("Посев: Ячмень");
    expect(value("tiles")).toBe("Клеток: 16");
    expect(value("yield")).toBe("Ожидаемый урожай: 58");
    expect(value("feeds")).toBe("Прокормит жителей на год: 14");
    const bars = all("[data-bar]").map((bar) => [bar.dataset["bar"], bar.querySelector<HTMLElement>("[data-tone]")?.style.getPropertyValue("--rc-share")]);
    expect(bars).toEqual([["fertility", "0.72"], ["staffing", "1"], ["floodReach", "0.85"]]);
    expect(maybe("inspector-reason")).toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("walker: role, home with a link, load and target (FR-WALK-05)", () => {
    mount();
    show("walker");
    expect(value("role")).toBe("Занятие: Возчик");
    expect(value("home")).toBe("Откуда: Пойменный наделПоказать");
    expect(value("load")).toBe("Несёт: Ячмень, 12");
    expect(value("target")).toBe("Цель: Житница");
    click("inspector-show-home");
    expect(bridge.current().selection).toEqual({ kind: "building", id: 3 });
    click("inspector-action-follow");
    expect(bridge.inspectorActions).toEqual(["follow"]);
    show("walker", (data) => (data.slot === "walker" ? { ...data, load: { goodKey: null, amount: 0 } } : data));
    expect(value("load")).toBe("Идёт налегке");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("tile: position, road, height, water, fertility and desirability", () => {
    mount();
    show("tile");
    expect(value("title")).toBe("Пойма");
    expect(value("position")).toBe("Клетка 41, 17");
    expect(value("road")).toBe("Дорога: Тропа");
    expect(value("height")).toBe("Высота: 2");
    expect(value("water")).toBe("Сухо");
    expect(value("fertility")).toBe("Плодородие: 64 %");
    expect(value("desirability")).toBe("Привлекательность: \u22123");
    expect(all('[data-testid^="inspector-action-"]')).toHaveLength(0);
    show("tile", (data) => (data.slot === "tile" ? { ...data, waterDepth: 2, roadKey: null } : data));
    expect(value("water")).toBe("Глубина воды: 2");
    expect(value("road")).toBe("");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("D-9: a water source says what it does and how many houses its water reaches", () => {
    mount();
    show("building");
    expect(value("purpose")).toBe("");
    expect(value("houses-served")).toBe("");
    const well = (housesServed: number) => (data: InspectorData): InspectorData =>
      data.slot === "building"
        ? { ...data, titleKey: "building.well.name", reason: null, purposeKey: "ui.inspector.building.waterSource", purposeParams: { reach: { key: "guide.span.tiles", count: 5 } }, housesServed }
        : data;
    show("building", well(3));
    expect(value("purpose")).toBe("Даёт воду домам не дальше 5 клеток от себя. Пока колодец выбран, эта земля подсвечена бирюзовым.");
    expect(value("houses-served")).toBe("Домов и участков, до которых доходит эта вода: 3");
    show("building", well(0));
    expect(value("houses-served")).toBe("В пределах колодца пока нет ни одного дома.");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("D-8: the tile of the valley's entry has its own title and note, and still says what ground it is", () => {
    mount();
    show("tile");
    expect(value("note")).toBe("");
    expect(value("terrain")).toBe("");
    show("tile", (data) => (data.slot === "tile" ? { ...data, titleKey: "guide.entry.name", noteKey: "guide.entry.note", terrainKey: "terrain.land.name" } : data));
    expect(value("title")).toBe("Вход в долину");
    expect(value("note")).toBe("Отсюда приходят семьи. Дорога им не нужна — нужен свободный участок.");
    expect(value("terrain")).toBe("Земля: Открытая земля");
    setLanguage("en");
    show("tile", (data) => (data.slot === "tile" ? { ...data, titleKey: "guide.entry.name", noteKey: "guide.entry.note", terrainKey: "terrain.land.name", x: 1 } : data));
    expect(value("title")).not.toBe("");
    expect(value("note")).not.toBe("");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("marks what the simulation does not answer yet instead of inventing a value", () => {
    mount();
    show("house", (data) => (data.slot === "house" ? { ...data, tierKey: null, residents: null, capacity: null, needs: null, next: null, reason: null } : data));
    expect(value("tier")).toBe("Жильё: \u2014");
    expect(value("residents")).toBe("Жители: \u2014 из \u2014");
    expect(all('[data-value="no-data"]').map((line) => line.textContent)).toEqual(["Сведений пока нет", "Сведений пока нет"]);
    show("plot", (data) => (data.slot === "plot" ? { ...data, cropKey: null, tiles: null, expectedYield: null, factors: null, feeds: null } : data));
    expect(value("crop")).toBe("Посев: \u2014");
    expect(value("yield")).toBe("Ожидаемый урожай: \u2014");
    expect(all("[data-bar]")).toHaveLength(0);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("asks the bridge again at every sample, so the drawer follows the town", () => {
    mount();
    let have = 2;
    bridge.inspectorAnswer = () => ({ ...mockInspector("building"), workers: { have, need: 6 } }) as InspectorData;
    set({ selection: { kind: "building", id: 1 } });
    expect(value("workers")).toBe("Работники: 2 из 6");
    have = 5;
    set({ funds: 1 });
    expect(value("workers")).toBe("Работники: 5 из 6");
    // The thing is gone: the drawer closes.
    bridge.inspectorAnswer = () => null;
    set({ funds: 2 });
    expect(maybe("inspector")).toBeNull();
  });
});

describe("values without a source in the simulation", () => {
  it("shows a mark for them and hides the mood item", () => {
    mount();
    set({ missing: ["funds", "fundsMonthlyChange", "population", "vacancy", "mood", "goals"], goals: [] });
    const cell = (name: string): string => root.querySelector(`[data-value="${name}"]`)?.textContent ?? "";
    expect(cell("funds")).toBe("\u2014");
    expect(cell("population")).toBe("\u2014");
    expect(cell("vacancy")).toBe("");
    expect(root.querySelector('[data-value="mood"]')).toBeNull();
    expect(root.querySelector("[data-trend]")?.getAttribute("data-trend")).toBe("unknown");
    expect(root.textContent).not.toContain("за месяц");
    set({ missing: [] });
    expect(cell("funds")).not.toBe("\u2014");
    expect(root.querySelector('[data-value="mood"]')).not.toBeNull();
  });
});

describe("the new panels in English", () => {
  it("find every text in the English catalogue", () => {
    setLanguage("en");
    mount();
    set({
      undo: { nameKey: "building.well.name", hotkey: null },
      refusal: { id: 1, reasonKey: "ui.refuse.cannotAfford", reasonParams: { missing: 40 }, x: 100, y: 100 },
      selection: { kind: "building", id: 1 },
    });
    click("dock-category-stores_trade");
    expect(find("build-card-granary").textContent).toContain("80 rings");
    expect(find("build-card-granary").textContent).toContain("Rings short: 35");
    expect(text("undo-chip")).toBe("Take back: Well");
    expect(text("refusal-message")).toBe("Rings short: 40");
    for (const slot of ["house", "building", "plot", "walker", "tile"] as const) {
      bridge.inspectorAnswer = () => mockInspector(slot);
      set({ selection: { kind: "building", id: slot.length } });
      expect(find("inspector").dataset["slot"]).toBe(slot);
    }
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("what browser round 1 asked of the top bar, the hint and the plot's panel", () => {
  const cluster = (name: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-value="${name}"]`);

  it("the treasury says nothing of debt while the purse is not below zero, and 'on debt' with what is left to the limit when it is (efficiency player D-2)", () => {
    mount();
    set({ funds: 40, purse: { owed: 0, limit: 2000, left: 2040, gift: 1500 } });
    expect(cluster("debt")).toBeNull();
    set({ funds: -1508, purse: { owed: 1508, limit: 2000, left: 492, gift: 0 } });
    expect(cluster("debt")?.textContent).toBe("в долг · ещё 492");
    const button = cluster("funds")?.closest("button");
    expect(button?.dataset["debt"]).toBe("true");
    expect(button?.getAttribute("title")).toContain("Совет позволяет городу задолжать до 2\u202F000 колец");
    // A press opens the note under the cluster, with the same lines; another press closes it.
    expect(maybe("status-note")).toBeNull();
    act(() => button?.click());
    expect(find("status-note").dataset["note"]).toBe("funds");
    expect(text("status-note")).toContain("Город строит в долг. Долг, колец: 1\u202F508.");
    expect(text("status-note")).toContain("Ещё можно потратить, колец: 492.");
    act(() => button?.click());
    expect(maybe("status-note")).toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("the food's cell says for how long it lasts and how far the harvest is, warns while it falls short, and explains itself when pressed (D_food_seen_ahead)", () => {
    mount();
    const line = { key: "council.stores.food.short", params: { month: { key: "calendar.month.ebb" } } };
    const goalFields = { key: "ui.status.food.goal", params: { people: 250, fields: { key: "guide.span.fields", count: 5 } } };
    set({ food: { state: "short", months: 4, harvestMonths: 7, gone: false, line, fields: { key: "council.stores.fields.none" }, goalFields } });
    expect(cluster("food")?.textContent).toBe("4 мес.");
    expect(cluster("harvest")?.textContent).toBe("до жатвы 7");
    const button = cluster("food")?.closest("button");
    expect(button?.dataset["short"]).toBe("true");
    expect(button?.getAttribute("aria-label")).toContain("Еда. Всей еды в городе хватит на 4 месяца");
    act(() => button?.click());
    expect(find("status-note").dataset["note"]).toBe("food");
    expect(text("status-note")).toContain("Еды до жатвы не хватит.");
    expect(text("status-note")).toContain("На город в 250 жителей нужно 5 наделов 4×4.");
    set({ food: { state: "short", months: 0, harvestMonths: 3, gone: true, line: { key: "council.stores.food.gone" }, fields: null } });
    expect(cluster("food")?.textContent).toBe("нет");
    expect(text("status-note")).toContain("Еды в городе нет.");
    set({ food: { state: "lasts", months: 9, harvestMonths: 0, gone: false, line: { key: "council.stores.food.lasts" }, fields: null } });
    expect(button?.dataset["short"]).toBe("false");
    expect(cluster("harvest")?.textContent).toBe("скоро жатва");
    set({ food: null });
    expect(cluster("food")).toBeNull();
    // The mood says why its word is lower than its number.
    set({ mood: { nameKey: "mood.step.2", step: 3, steps: 5, heldKey: "ui.status.mood.held.short" } });
    act(() => cluster("mood")?.closest("button")?.click());
    expect(text("status-note")).toContain("настроение не поднимется выше слова «Покой»");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("the ring says the date and the forecast in words when pressed, in every window", () => {
    mount();
    set({ funds: 40, purse: { owed: 0, limit: 2000, left: 2040, gift: 1500 } });
    const ring = (): HTMLButtonElement => root.querySelector("section svg[role=img]")?.closest("button") as HTMLButtonElement;
    const hover = ring().title.split("\n").filter((line) => line !== "");
    expect(hover.length).toBeGreaterThan(1);
    // The forecast is not drawn beside the ring any more: the note is where it is read.
    expect(hover.join(" ")).toContain("Прогноз разлива");
    for (const mark of [null, "low"]) {
      if (mark !== null) document.documentElement.setAttribute("data-rc-window", mark);
      try {
        act(() => ring().click());
        expect(find("status-note").dataset["note"]).toBe("date");
        expect([...find("status-note").querySelectorAll("p")].map((line) => line.textContent)).toEqual(hover);
        expect(ring().getAttribute("aria-expanded")).toBe("true");
        // The purse's note takes its place; a second press on the ring closes its own.
        act(() => cluster("funds")?.closest("button")?.click());
        expect(find("status-note").dataset["note"]).toBe("funds");
        act(() => ring().click());
        act(() => ring().click());
        expect(maybe("status-note")).toBeNull();
        expect(ring().getAttribute("aria-expanded")).toBe("false");
      } finally {
        document.documentElement.removeAttribute("data-rc-window");
      }
    }
    expect(takeMissingKeys()).toEqual([]);
  });

  // Until D_reference_book the gift was not named before the town was in debt. The owner asked where rings
  // come from at all (decision of 2026-12-24), so the tip now names everything that will come in and when:
  // the gift as the one rescue there is while it has not been sent, and as on its way once the town owes.
  it("the Council's gift is named as on its way only once the town is in debt; before that as the one rescue there is", () => {
    mount();
    const tip = (): string => cluster("funds")?.closest("button")?.getAttribute("title") ?? "";
    set({ funds: 40, purse: { owed: 0, limit: 2000, left: 2040, gift: 1500 } });
    expect(tip()).toContain("Если казна уйдёт ниже нуля, Совет один раз пришлёт помощь, колец: 1\u202F500");
    expect(tip()).not.toContain("как только время пойдёт");
    set({ funds: -4, purse: { owed: 4, limit: 2000, left: 1996, gift: 1500 } });
    expect(tip()).toContain("пришлёт колец: 1\u202F500");
    expect(tip()).not.toContain("Если казна уйдёт ниже нуля");
    // A gift already sent is named no more.
    set({ funds: 900, purse: { owed: 0, limit: 2000, left: 2900, gift: 0 } });
    expect(tip()).not.toContain("помощь");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("a treasury that is a stock from the Council says so, says what comes in and when, and does not read '0 a month' (owner's decision of 2026-12-24)", () => {
    mount();
    const tip = (): string => cluster("funds")?.closest("button")?.getAttribute("title") ?? "";
    set({ funds: 1200, fundsMonthlyChange: 0, purse: { owed: 0, limit: 2000, left: 3200, gift: 1500, allowance: 130, stock: true } });
    expect(tip()).toContain("город сам колец не зарабатывает");
    expect(tip()).toContain("В первый день каждого года Совет присылает 130 колец.");
    expect(cluster("funds")?.closest("button")?.textContent).toContain("запас от Совета");
    expect(cluster("funds")?.closest("button")?.textContent).not.toContain("за месяц");
    // A month in which rings went out still says how many.
    set({ funds: 1100, fundsMonthlyChange: -100, purse: { owed: 0, limit: 2000, left: 3100, gift: 1500, allowance: 130, stock: true } });
    expect(cluster("funds")?.closest("button")?.textContent).toContain("100");
    expect(cluster("funds")?.closest("button")?.textContent).toContain("за месяц");
    // A town with income of its own keeps the plain reading.
    set({ funds: 1100, fundsMonthlyChange: 0, purse: { owed: 0, limit: 2000, left: 3100, gift: 0 } });
    expect(tip()).not.toContain("сам колец не зарабатывает");
    expect(cluster("funds")?.closest("button")?.textContent).not.toContain("запас от Совета");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("the treasury's note names the deed the Council pays for next with how far the town is, and what debt is for (D_council_pays_for_deeds)", () => {
    mount();
    const tip = (): string => cluster("funds")?.closest("button")?.getAttribute("title") ?? "";
    set({ funds: 40, purse: { owed: 0, limit: 100, left: 140, gift: 0, allowance: 130, stock: true, selective: true, next: { key: "council.next.population", params: { target: 25, amount: 100 }, current: 14, target: 25 } } });
    expect(tip()).toContain("когда жителей станет: 25. Колец будет: 100. Сейчас: 14 из 25.");
    expect(tip()).toContain("только на воду и хлеб");
    expect(tip()).not.toContain("помощь");
    set({ funds: 40, purse: { owed: 0, limit: 100, left: 140, gift: 0, allowance: 130, stock: true, selective: true, next: null } });
    expect(tip()).not.toContain("Сейчас:");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("a press on the residents says who came and who left this month, what sets arrivals and the one thing that would raise them", () => {
    mount();
    set({
      goals: [], population: 36, vacancy: 80,
      people: { came: 4, left: 12, familiesOnTheWay: 0, familiesDue: 0, familiesIfMonthBegan: 0, daysToMonth: 5, mood: 38, minMood: 40, maxFamilies: 6,
        holdKey: "ui.people.hold.lowMood", holdParams: { mood: 38, min: 40 }, raiseKey: "ui.people.raise.food", raiseParams: { fed: 8, all: 36 } },
    });
    // The cell itself keeps the one fact needed most: the free places.
    expect(cluster("population")?.closest("button")?.textContent).toBe("Жители36свободно: 80");
    const button = cluster("population")?.closest("button");
    act(() => button?.click());
    const note = find("status-note");
    expect(note.dataset["note"]).toBe("people");
    expect(note.textContent).toContain("За этот месяц: пришло 4, ушло 12.");
    expect(note.textContent).toContain("В этом месяце новых семей больше не будет.");
    expect(note.textContent).toContain("До начала месяца 5 дней. Если всё останется как есть, тогда выйдет в путь семей: 0.");
    expect(note.textContent).toContain("Новые семьи не идут: настроение 38, а нужно не ниже 40.");
    expect(note.textContent).toContain("Что поможет: еда. Жителей с едой в доме: 8 из 36.");
    expect(note.textContent).not.toContain("выйдет ещё семей");
    expect(button?.getAttribute("title")).toContain("Что поможет: еда.");
    // With families on the way it says how many, and nothing of an empty month.
    set({
      population: 36, vacancy: 80,
      people: { came: 4, left: 0, familiesOnTheWay: 2, familiesDue: 3, familiesIfMonthBegan: 6, daysToMonth: 21, mood: 100, minMood: 40, maxFamilies: 6,
        holdKey: "ui.people.hold.limit", holdParams: { max: 6 }, raiseKey: "ui.people.raise.wait" },
    });
    expect(note.textContent).toContain("Семей в пути сейчас: 2.В этом месяце в путь выйдет ещё семей: 3.До начала месяца 21 день.");
    expect(note.textContent).toContain("предел 6");
    // Those who came with the founding wait for a lot, not for a month.
    set({ population: 0, vacancy: 0, people: { came: 0, left: 0, familiesOnTheWay: 0, familiesDue: 12, founders: true, familiesIfMonthBegan: 0, daysToMonth: 21, mood: 65, minMood: 40, maxFamilies: 8, holdKey: null, raiseKey: "ui.people.raise.founders" } });
    expect(note.textContent).toContain("ещё не поселились, семей: 12.");
    expect(note.textContent).toContain("Разметьте участки у дороги");
    // One time is named and not two (breaker D-11 of mission 2).
    expect(note.textContent).toContain("по одной в день");
    expect(note.textContent).not.toContain("месяца");
    expect(note.textContent).not.toContain("больше не будет");
    // The mood has a note of its own: its name, its step, and what it does.
    act(() => cluster("mood")?.closest("button")?.click());
    expect(find("status-note").dataset["note"]).toBe("mood");
    expect(find("status-note").textContent).toContain("Настроение: Довольство");
    expect(find("status-note").textContent).toContain("Ступень 4 из 5");
    expect(find("status-note").textContent).toContain("ни одной, пока настроение ниже 40");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("the hint adds a line when the price would be paid on debt, and a plain note about a plot's ground", () => {
    mount();
    set({ hint: { x: 300, y: 200, reasonKey: null, cost: 3, debt: { owed: 1508, left: 492 } } });
    expect(find("pointer-hint").querySelector('[data-value="debt"]')?.textContent).toBe("В долг: долг станет 1\u202F508; до предела останется 492");
    set({ hint: { x: 300, y: 200, reasonKey: null, cost: 48, noteKey: "ui.flood.plot.from", noteParams: { strength: { key: "flood.strength.generous.name" }, years: 3 },
      warningKey: "ui.flood.plot.year.none", warningParams: { strength: { key: "flood.strength.fair.name" }, percent: 0 } } });
    const hint = find("pointer-hint");
    expect(hint.dataset["verdict"]).toBe("warned");
    expect(hint.querySelector('[data-value="warning"]')?.textContent).toBe("Разлив этого года (Добрый) до этой земли не доходит: свежего ила здесь не будет.");
    expect(hint.querySelector('[data-value="note"]')?.textContent).toBe("Вся эта земля уходит под воду, только когда разлив Щедрый или сильнее: примерно в 3 из 10 лет.");
    expect(hint.querySelector('[data-value="debt"]')).toBeNull();
    // Browser round 2, first-time player D-1: before paying, how often the flood comes and what the plot would give.
    set({ hint: { x: 300, y: 200, reasonKey: null, cost: 8, noteKey: "ui.flood.plot.sure", moreNotes: [{ key: "ui.flood.plot.yield", params: { amount: 21 } }] } });
    const notes = [...find("pointer-hint").querySelectorAll('[data-value="note"]')].map((note) => note.textContent);
    expect(notes).toHaveLength(2);
    expect(notes[1]).toContain("21");
    expect(find("pointer-hint").dataset["verdict"]).not.toBe("warned");
    set({ hint: { x: 300, y: 200, reasonKey: null, cost: 8, warningKey: "ui.flood.plot.rare", warningParams: { strength: { key: "flood.strength.generous.name" }, years: 3 }, noteKey: "ui.flood.plot.yield", noteParams: { amount: 12 } } });
    expect(find("pointer-hint").dataset["verdict"]).toBe("warned");
    expect(find("pointer-hint").querySelector('[data-value="warning"]')?.textContent).toContain("3 из 10");
    expect(find("pointer-hint").querySelector('[data-value="note"]')?.textContent).toContain("12");
    // House lots where no well can reach (evening builder D-1): the price with a warning, not the price alone.
    set({ hint: { x: 300, y: 200, reasonKey: null, cost: 80, warningKey: "ui.hint.lot.noWell.some", warningParams: { count: 8, total: 8, reach: { key: "guide.span.tiles", count: 5 } } } });
    expect(find("pointer-hint").querySelector('[data-value="warning"]')?.textContent).toContain("До 8 из этих участков (8) не достанет ни один колодец");
    // A refusal is the only thing said.
    set({ hint: { x: 300, y: 200, reasonKey: "ui.refuse.cannotAfford", reasonParams: { missing: 9 }, cost: 3, debt: { owed: 1, left: 1 }, noteKey: "ui.flood.plot.never", moreNotes: [{ key: "ui.flood.plot.yield", params: { amount: 1 } }] } });
    expect(find("pointer-hint").querySelector('[data-value="debt"]')).toBeNull();
    expect(find("pointer-hint").querySelector('[data-value="note"]')).toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("the plot's panel names the hands the town really has, the yield of a full crew apart, and what the flood and the stores mean for it (efficiency player D-3, evening builder D-1, D-8)", () => {
    mount();
    bridge.inspectorAnswer = () => {
      const data = mockInspector("plot");
      return data.slot !== "plot" ? data : {
        ...data, expectedYield: 12, yieldAtFullCrew: 78, hands: { have: 1, need: 6, idle: true },
        notes: [
          { key: "ui.flood.plot.year.none", params: { strength: { key: "flood.strength.fair.name" }, percent: 0 }, warn: true },
          { key: "ui.flood.plot.from", params: { strength: { key: "flood.strength.generous.name" }, years: 3 } },
          { key: "ui.inspector.plot.note.noStore", warn: true },
        ],
      };
    };
    set({ selection: { kind: "building", id: 1 } });
    const value = (name: string): string => find("inspector").querySelector(`[data-value="${name}"]`)?.textContent ?? "";
    expect(value("yield")).toBe("Ожидаемый урожай: 12");
    expect(value("yield-most")).toBe("При полном числе работников: до 78");
    expect(value("hands")).toBe("Работников, которых город дал бы наделу сегодня: 1 из 6");
    const notes = [...find("inspector").querySelectorAll<HTMLElement>('[data-value="note"]')].map((note) => [note.dataset["warn"], note.textContent]);
    expect(notes).toEqual([
      ["true", "Разлив этого года (Добрый) до этой земли не доходит: свежего ила здесь не будет."],
      ["false", "Вся эта земля уходит под воду, только когда разлив Щедрый или сильнее: примерно в 3 из 10 лет."],
      ["true", "Нет житницы у дороги со свободным местом: снятый урожай останется на наделе."],
    ]);
    // Each is said once, whatever the element (browser round 3, efficiency player D-4: every one stood there twice).
    for (const [, words] of notes) expect((find("inspector").textContent ?? "").split(words ?? "").length, words ?? "").toBe(2);
    // A plot with its full crew shows one yield, not a range.
    bridge.inspectorAnswer = () => {
      const data = mockInspector("plot");
      return data.slot !== "plot" ? data : { ...data, expectedYield: 58, yieldAtFullCrew: 58, hands: { have: 4, need: 4 } };
    };
    set({ selection: { kind: "building", id: 2 } });
    expect(find("inspector").querySelector('[data-value="yield-most"]')).toBeNull();
    expect(value("hands")).toBe("Работников на наделе: 4 из 4");
    expect(takeMissingKeys()).toEqual([]);
  });
});
