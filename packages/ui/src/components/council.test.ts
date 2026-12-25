// @vitest-environment happy-dom
// The town that pays its own way (mission 2; D_m2_panels): the strip, the sheet and its pages.
import { textCatalogues } from "@rc/content";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { closeTopLayer, connectBridge } from "../actions";
import { createMockBridge, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mockOrder, mockTown } from "../mock/mockTown";
import { mountUi, type UiHandle } from "../mount";
import { selection } from "../store";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { COUNCIL_PAGES, orderWithRaised, type TownSample } from "../town";

const calendar = shippedCalendar();
let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;

const id = (name: string): string => `[data-testid="${name}"]`;
const all = (selector: string): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(selector)];
const find = (selector: string): HTMLElement => {
  const element = root.querySelector<HTMLElement>(selector);
  if (element === null) throw new Error(`nothing matches ${selector}`);
  return element;
};
const text = (selector: string): string => (find(selector).textContent ?? "").replace(/\s+/g, " ");
const click = (name: string): void => {
  act(() => {
    find(id(name)).click();
  });
};
const show = (town: TownSample | null): void => {
  act(() => {
    bridge.set({ town });
  });
};
const page = (): string | null => root.querySelector(id("council"))?.getAttribute("data-page") ?? null;

beforeEach(() => {
  document.body.innerHTML = '<div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  bridge = createMockBridge(calendar);
  setLanguage("ru");
  setCatalogueOverride(null);
  takeMissingKeys();
  act(() => {
    ui = mountUi(root, bridge);
  });
});
afterEach(() => {
  act(() => ui?.unmount());
  ui = null;
  connectBridge(null);
});

describe("the strip", () => {
  it("shows what the month brings, the hands, the knots and the order, and marks what wants mending", () => {
    expect(root.querySelector(id("town-strip"))).toBeNull();
    show(mockTown());
    expect(text(id("town-treasury"))).toContain("15");
    expect(text(id("town-hands"))).toBe("82/ 86");
    expect(text(id("town-crown"))).toBe("1/ 3");
    expect(root.querySelector(id("town-order"))).toBeNull();
    expect(all("[data-testid^='town-'][data-warn='yes']").map((cell) => cell.dataset["testid"])).toEqual(["town-hands", "town-crown"]);
    show(mockTown({ order: mockOrder() }));
    expect(find(id("town-order")).dataset["asked"]).toBe("yes");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("opens the sheet at its page and closes it again; nothing opens by itself, and Escape takes the sheet first", () => {
    show(mockTown());
    expect(page()).toBeNull();
    click("town-hands");
    expect(page()).toBe("hands");
    click("town-crown");
    expect(page()).toBe("crown");
    click("town-crown");
    expect(page()).toBeNull();
    act(() => ui?.toggleCouncil());
    expect(page()).toBe("treasury");
    act(() => {
      expect(closeTopLayer()).toBe(true);
    });
    expect(page()).toBeNull();
  });

  it("takes the order's page away with the order, and does not bring it back by itself", () => {
    show(mockTown({ order: mockOrder() }));
    click("town-order");
    show(mockTown());
    expect(page()).toBeNull();
    show(mockTown({ order: mockOrder() }));
    expect(page()).toBeNull();
  });
});

describe("the purse", () => {
  beforeEach(() => {
    show(mockTown());
    click("town-treasury");
  });

  it("says before a press what each step will bring, and sends the step that was pressed", () => {
    const step = (name: string, row: string): string => text(`${id(name)} [data-row="${row}"]`);
    expect(step("tax-step-1", "rings")).toContain("25");
    expect(step("tax-step-1", "mood")).toBe("66");
    expect(step("tax-step-3", "rise")).toBe("нет");
    expect(find(id("tax-step-3")).getAttribute("aria-label")).toContain("Дома не растут");
    expect(find(`${id("wages-step-2")} [data-row="rings"]`).dataset["warn"]).toBe("yes");
    click("tax-step-2");
    expect(bridge.commands).toEqual([]);
    click("tax-step-1");
    click("wages-step-0");
    expect(bridge.commands).toEqual([{ kind: "setTaxStep", step: 1 }, { kind: "setWageStep", step: 0 }]);
  });

  it("names what is wrong with the way to it, and leaves the wages out where the Council pays", () => {
    const { treasury } = mockTown();
    if (treasury === null) throw new Error("the mock has a purse");
    show(mockTown({ treasury: { ...treasury, faults: [{ key: "council.fault.idleHall", params: { building: { key: "building.steward_hall.name" } }, showMe: { select: { kind: "building", id: 5 } } }] } }));
    expect(text(id("council-fault"))).toContain("Палата управителя");
    click("council-show-fault");
    expect(page()).toBeNull();
    expect(selection.value).toEqual({ kind: "building", id: 5 });
    show(mockTown({ treasury: { ...treasury, paysWages: false, year: [], byTier: [] } }));
    click("town-treasury");
    expect(root.querySelector(id("wages-step-0"))).toBeNull();
    expect(text(id("council"))).toContain("Казна ещё не менялась");
    // A loan that is paid back is a word and not a fault.
    show(mockTown({ treasury: { ...treasury, loan: { key: "council.loan", params: { rings: { key: "ui.status.rings", count: 220 } } } } }));
    expect(text(id("council-loan"))).toContain("220 колец");
    expect(root.querySelector(id("council-fault"))).toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("the hands", () => {
  it("lists the kinds of work that stand, raises one over the shown one above it and switches one off", () => {
    show(mockTown());
    click("town-hands");
    expect(all("[data-sector]").map((row) => row.dataset["sector"])).toEqual(["water_food", "storage_trade", "workshops"]);
    expect((find(id("sector-raise-water_food")) as HTMLButtonElement).disabled).toBe(true);
    click("sector-raise-storage_trade");
    click("sector-switch-workshops");
    expect(bridge.commands).toEqual([
      { kind: "setSectorOrder", order: ["storage_trade", "water_food", "safety_health", "workshops"] }, { kind: "switchSector", sector: "workshops", on: false },
    ]);
    click("sector-show-storage_trade");
    expect(selection.value).toEqual({ kind: "building", id: 3 });
  });

  it("keeps the places of the kinds that are not shown", () => {
    const { sectors } = mockTown().hands;
    expect(orderWithRaised(sectors, "workshops")).toEqual(["water_food", "safety_health", "workshops", "storage_trade"]);
    expect(orderWithRaised(sectors, "water_food")).toBeNull();
    expect(orderWithRaised(sectors, "safety_health")).toBeNull();
  });

  it("says what to do in a town without work, and tells of families who come", () => {
    const { hands } = mockTown();
    show(mockTown({ hands: { ...hands, sectors: [], manyIdle: false }, wave: { families: 10, days: 61, places: 4 } }));
    click("town-hands");
    expect(text(id("council"))).toContain("Работать пока негде");
    expect(find(id("council-wave")).dataset["short"]).toBe("yes");
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("health and safety", () => {
  it("says how the town is, who is looked after and what the years brought, and leads to the place that needs it", () => {
    show(mockTown());
    click("town-hands");
    click("council-tab-care");
    expect(page()).toBe("care");
    expect(text('[data-fact="health"]')).toContain("41/ 100");
    expect(text(id("care-health"))).toContain("Через 1 месяц");
    expect(all("[data-measure]").map((row) => [row.dataset["measure"], row.dataset["lacks"]])).toEqual([["fire", "no"], ["wear", "yes"], ["healer", "no"], ["water", "no"], ["food", "no"], ["room", "no"]]);
    expect(text('[data-year-row="left"]')).toMatch(/0\s*4$/);
    expect(root.querySelector(id("care-unhappy"))).toBeNull();
    click("care-show-wear");
    expect([page(), selection.value]).toEqual([null, { kind: "building", id: 12 }]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("every page has its words, and so has the link to it from a building's panel", () => {
    const words: Readonly<Record<string, string>> = textCatalogues.ru;
    for (const name of COUNCIL_PAGES) for (const key of [`council.page.${name}`, `council.page.${name}.title`, `council.link.${name}`]) expect(words[key], key).toBeTruthy();
  });

  it("is not there in a town without these rules", () => {
    show(mockTown({ care: null }));
    click("town-hands");
    expect(root.querySelector(id("council-tab-care"))).toBeNull();
  });
});

describe("the crown", () => {
  it("opens the knot worth looking at, another one on a press, and leads to the place", () => {
    show(mockTown());
    click("town-crown");
    expect(find(id("knot-words")).dataset["knot"]).toBe("clean_cups");
    expect(text(id("knot-words"))).toContain("Развяжется через 2 месяца");
    click("knot-full_larders");
    expect(find(id("knot-words")).dataset["state"]).toBe("tying");
    expect(text(id("knot-words"))).toContain("Завяжется через 1 месяц");
    click("knot-show");
    expect([page(), selection.value]).toEqual([null, { kind: "building", id: 7 }]);
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("Naveth's order", () => {
  it("gives three answers while it is asked, and sends what is ready once it is taken on", () => {
    show(mockTown({ order: mockOrder() }));
    click("town-order");
    expect(all("[data-testid^='order-']").map((button) => button.dataset["testid"])).toEqual(["order-all", "order-half", "order-none"]);
    click("order-half");
    show(mockTown({ order: mockOrder({ taken: 30, sent: 10, sendUnits: 14, sendRings: 89 }) }));
    expect(text('[data-fact="asked"]')).toContain("10/ 30");
    click("order-send");
    expect(bridge.commands).toEqual([{ kind: "answerWareOrder", answer: "half" }, { kind: "sendWareOrder", good: "", units: 0 }]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("says why nothing can be sent", () => {
    show(mockTown({ order: mockOrder({ taken: 60, blocked: { key: "council.order.noYard", params: { building: { key: "building.goods_yard.name" } } } }) }));
    click("town-order");
    expect(root.querySelector(id("order-send"))).toBeNull();
    expect(text(id("council-fault"))).toContain("Товарный двор");
  });
});
