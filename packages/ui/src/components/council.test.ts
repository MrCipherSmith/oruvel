// @vitest-environment happy-dom
// The town that pays its own way (mission 2; D_m2_panels): the strip, the sheet and its pages.
import { textCatalogues } from "@rc/content";
import { keeperTexts } from "@rc/content/keepers";
import { routeTexts } from "@rc/content/routes";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { closeTopLayer, connectBridge, openCouncil } from "../actions";
import { createMockBridge, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mockOrder, mockOverview, mockStores, mockTown } from "../mock/mockTown";
import { mountUi, type UiHandle } from "../mount";
import { connectOverview, type OverviewBridge, type OverviewSample } from "../overview";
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
    expect(page()).toBe("overview");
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

describe("the overview of the town", () => {
  const advice = (id: string, page: "stores" | "hands" | "order", opens: boolean) => ({ id, page, opens, line: { key: `council.advice.${id}`, params: { value: 4 }, showMe: { page } } }) as const;
  const openByKey = (): void => {
    act(() => ui?.toggleCouncil());
  };

  it("is where the sheet opens while nothing may not wait; else it opens at the most urgent matter", () => {
    show(mockTown({ overview: mockOverview({ advice: [advice("vacant", "hands", false)] }) }));
    openByKey();
    expect(page()).toBe("overview");
    click("advice-vacant");
    expect(page()).toBe("hands");
    openByKey();
    show(mockTown({ overview: mockOverview({ advice: [advice("vacant", "hands", false), advice("famine", "stores", true)] }) }));
    openByKey();
    expect(page()).toBe("stores");
    openByKey();
    // An order that is not there any more has no page to open.
    show(mockTown({ overview: mockOverview({ advice: [advice("orderAsked", "order", true)] }) }));
    openByKey();
    expect(page()).toBe("overview");
  });

  it("says that nothing is urgent, what holds a goal back, and what lifts the mood and weighs on it", () => {
    act(() => {
      bridge.set({
        goals: [
          { id: "population-0", kind: "population", labelKey: "goal.population.label", value: 190, target: 600, met: false },
          { id: "strand-1", kind: "strand", labelKey: "goal.strand.label", labelParams: { strand: { key: "strand.hearth.name" } }, value: 1, target: 2, met: false },
        ],
      });
    });
    show(mockTown({ overview: mockOverview({ holds: [{ goal: "strand-1", line: { key: "council.hold.knot", params: { knot: { key: "knot.tended.name" } }, showMe: { page: "crown" } } }] }) }));
    openByKey();
    expect(text(id("overview-calm"))).toContain("Ничего срочного");
    expect(text('[data-overview-goal="population-0"]')).toContain("190 из 600");
    expect(text(id("mood-tax"))).toMatch(/Огорчает: налог\s?[-−]10/);
    expect(text(id("overview-tiers"))).toContain("жителей: 150");
    expect(text('[data-year-row="harvest"]')).toContain("не было");
    click("hold-strand-1");
    expect(page()).toBe("crown");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("has nothing to compare in a town younger than a year", () => {
    show(mockTown({ overview: mockOverview({ years: null, lastMonth: null }) }));
    openByKey();
    expect(root.querySelector(id("overview-years"))).toBeNull();
    expect(text(id("council"))).toContain("Городу меньше года");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("offers that the town raises its own, says what it asks, and shows the ages after the yes (D_families_and_ages)", () => {
    show(mockTown());
    act(() => openCouncil("overview"));
    expect(root.querySelector(id("families-offer"))).toBeNull();
    show(mockTown({ overview: mockOverview({ families: { stage: "open", won: true } }) }));
    expect(text(id("families-offer"))).toContain("Город стоит крепко");
    expect(text(id("families-offer"))).toContain("не отменить");
    click("families-raise");
    expect(bridge.commands.at(-1)).toEqual({ kind: "raiseFamilies" });
    // An old town that was not won is not told that it stands firm.
    show(mockTown({ overview: mockOverview({ families: { stage: "open", won: false } }) }));
    expect(text(id("families-offer"))).not.toContain("крепко");
    show(mockTown({ overview: mockOverview({ families: { stage: "on", children: 136, grown: 473, old: 120, seekers: 0, first: null, lastYear: null } }) }));
    expect(root.querySelector(id("families-offer"))).toBeNull();
    expect(text(id("families-ages"))).toBe("Дети136Взрослые473Пожилые120");
    show(mockTown({ overview: mockOverview({ families: { stage: "on", children: 136, grown: 473, old: 120, seekers: 23, first: null, lastYear: null } }) }));
    expect(text('[data-fact="seekers"]')).toBe("Ищут свой дом23");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("asks for the name of the first child, then says it, and adds the past year in people", () => {
    const on = { stage: "on", children: 3, grown: 40, old: 8, seekers: 0, first: null, lastYear: null } as const;
    const offered = ["families.name.lumevi", "families.name.kerantu", "families.name.oshelmi"];
    show(mockTown());
    act(() => openCouncil("overview"));
    show(mockTown({ overview: mockOverview({ families: on }) }));
    expect(root.querySelector(id("families-name"))).toBeNull();
    expect(root.querySelector(id("families-year"))).toBeNull();
    show(mockTown({ overview: mockOverview({ families: { ...on, first: { nameKey: null, offered } } }) }));
    expect(text(id("families-name-1"))).toBe("Керанту");
    click("families-name-1");
    expect(bridge.commands.at(-1)).toEqual({ kind: "nameFirstChild", choice: 1 });
    click("families-name-family");
    expect(bridge.commands.at(-1)).toEqual({ kind: "nameFirstChild", choice: 3 });
    show(mockTown({ overview: mockOverview({ families: { ...on, first: { nameKey: "families.name.kerantu", offered: [] }, lastYear: { born: 5, grown: 0, settled: 2, gone: 1, farewells: 3 } } }) }));
    expect(root.querySelector(id("families-name"))).toBeNull();
    expect(text(id("families-first"))).toContain("Керанту");
    expect([...root.querySelectorAll(`${id("families-year")} dd, ${id("families-year")} [data-fact]`)].map((e) => e.textContent).join(" ")).toMatch(/5.*0.*2.*1.*3/);
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("the stores", () => {
  /** The shell's side of the map: shows the way of a good and tells of it. */
  const map = () => {
    const asked: (string | null)[] = [];
    const steps: string[] = [];
    let tell: (now: OverviewSample) => void = () => undefined;
    const sample = (good: string | null): OverviewSample => ({
      open: false, layers: [], groups: [], layer: null, offer: null, caps: { fold: null, next: null },
      chain: good === null ? null : { good, parts: [{ role: "makes", step: { labelKey: "ui.chain.makes", colour: "#aa5533", on: "building", share: 0.7 }, count: 2 }] },
    });
    const port: OverviewBridge = {
      subscribe(listener) {
        tell = listener;
        listener(sample(null));
        return () => undefined;
      },
      watchFrame: () => () => undefined, attach: () => undefined, setOpen: () => undefined, toggleLayer: () => undefined, clearLayer: () => undefined, moveTo: () => undefined,
      showChain(good) {
        asked.push(good);
        tell(sample(good));
      },
      nextInChain: (role) => void steps.push(role),
    };
    return { asked, steps, port };
  };
  afterEach(() => {
    connectOverview(null);
  });

  it("says first whether the food lasts, then for every good what lies there, what a month does to it and what is wrong", () => {
    show(mockTown());
    click("town-hands");
    click("council-tab-stores");
    expect(text(id("food-outlook"))).toContain("Еды хватит до жатвы");
    expect(text('[data-fact="food-stores"]')).toContain("7,1 мес.");
    expect(text(id("good-barley"))).toMatch(/312.*600.*в дома 19 · последняя жатва 410.*больше чем на год/);
    expect(text(id("good-baskets"))).toMatch(/сделано 12 · в дома 5 · продано 9.*4,5 мес.*Домов без этого товара: 6/);
    expect(text(id("good-pottery"))).toContain("Никто не делает. Нужно: ");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("warns when the food ends before the harvest", () => {
    const { food } = mockStores();
    show(mockTown({ stores: mockStores({ food: { ...food, state: "short", line: { key: "council.stores.food.short", params: { month: { key: "calendar.month.sprout" } } } } }) }));
    click("town-hands");
    click("council-tab-stores");
    expect(find(id("food-outlook")).dataset["state"]).toBe("short");
    expect(text(id("food-outlook"))).toContain("Она кончится в месяце Росток");
  });

  it("a press on a good leaves the sheet for the map, and there is a way back, a way out and a way on", () => {
    const { asked, steps, port } = map();
    show(mockTown());
    act(() => {
      connectOverview(port);
    });
    click("town-hands");
    click("council-tab-stores");
    click("good-baskets");
    expect([page(), asked]).toEqual([null, ["baskets"]]);
    expect(text(id("chain-bar"))).toContain("Корзины");
    expect(text(id("chain-bar"))).toContain("За месяц: сделано 12");
    click("chain-makes");
    expect(steps).toEqual(["makes"]);
    click("chain-back");
    expect([page(), asked.at(-1)]).toEqual(["stores", null]);
    expect(root.querySelector(id("chain-bar"))).toBeNull();
    click("good-clay");
    act(() => {
      expect(closeTopLayer()).toBe(true);
    });
    expect([root.querySelector(id("chain-bar")), page()]).toEqual([null, null]);
    expect(takeMissingKeys()).toEqual([]);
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
    const words: Readonly<Record<string, string>> = { ...textCatalogues.ru, ...keeperTexts.ru, ...routeTexts.ru };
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

describe("a purse that cannot pay the wages", () => {
  it("shows what is paid of what is due (breaker D-4 of mission 2)", () => {
    const base = mockTown();
    if (base.treasury === null) throw new Error("the mock town has a purse");
    show(mockTown({ treasury: { ...base.treasury, tax: 0, wages: 0, unpaid: 43 } }));
    act(() => openCouncil("treasury"));
    expect(text('[data-fact="wages"]')).toContain("0 из 43");
    show(mockTown({ treasury: { ...base.treasury, wages: 43, unpaid: 0 } }));
    expect(text('[data-fact="wages"]')).not.toContain("из");
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("the way out of an empty purse (D_mission_2_way_out)", () => {
  it("stands on the purse's page, and the page of the hands says why they are missing", () => {
    const base = mockTown({});
    if (base.treasury === null || base.hands === null) throw new Error("the mock town has both pages");
    show(mockTown({
      treasury: { ...base.treasury, way: { key: "earn.off", params: { sector: { key: "labour.sector.workshops.name" } }, showMe: { page: "hands" } } },
      hands: { ...base.hands, manyVacant: true, helps: [{ key: "council.hands.why", params: { nth: 3, people: 260, hands: 80, jobs: 112, more: 104 } }] },
    }));
    click("town-treasury");
    expect(text(id("council-way"))).toContain("Руки");
    click("council-tab-hands");
    expect(text(id("council-hands-help"))).toContain("104");
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("Naveth's order", () => {
  it("gives three answers while it is asked, and sends what is ready once it is taken on", () => {
    show(mockTown({ order: mockOrder() }));
    click("town-order");
    expect(all("[data-testid^='order-']").map((button) => button.dataset["testid"])).toEqual(["order-all", "order-half", "order-none"]);
    // Declining is asked about first, where the bridge can ask (breaker D-5 of mission 2).
    let asked = 0;
    Object.assign(bridge, { declineOrder: () => void asked++ });
    click("order-none");
    expect([asked, bridge.commands]).toEqual([1, []]);
    click("order-half");
    show(mockTown({ order: mockOrder({ taken: 30, sent: 10, sendUnits: 14, sendRings: 89 }) }));
    expect(text('[data-fact="asked"]')).toContain("10/ 30");
    click("order-send");
    expect(bridge.commands).toEqual([{ kind: "answerWareOrder", answer: "half" }, { kind: "sendWareOrder", good: "", units: 0 }]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("leaves the homes what they wait for, says so, and still sends all when asked to (D_mission_2_way_out)", () => {
    const wares = [
      { good: "baskets", nameKey: "good.baskets.name", picture: null, rings: 6.4, ready: 20, spare: 14 },
      { good: "pottery", nameKey: "good.pottery.name", picture: null, rings: 8, ready: 4, spare: 0 },
    ];
    show(mockTown({ order: mockOrder({ taken: 60, wares, sendUnits: 14, sendRings: 89, allUnits: 24, allRings: 160, kept: { key: "council.order.kept", params: { units: 10 } } }) }));
    click("town-order");
    expect(text(id("order-kept"))).toContain("10");
    click("order-send");
    click("order-send-all");
    expect(bridge.commands).toEqual([{ kind: "sendWareOrder", good: "baskets", units: 14 }, { kind: "sendWareOrder", good: "", units: 0 }]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("says why nothing can be sent", () => {
    show(mockTown({ order: mockOrder({ taken: 60, blocked: { key: "council.order.noYard", params: { building: { key: "building.goods_yard.name" } } } }) }));
    click("town-order");
    expect(root.querySelector(id("order-send"))).toBeNull();
    expect(text(id("council-fault"))).toContain("Товарный двор");
  });
});
