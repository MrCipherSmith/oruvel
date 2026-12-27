// @vitest-environment happy-dom
// The Keepers' page of the town's sheet (D_keepers_page): one Keeper's words open at a time, three questions, the switch
// of the offering, the order of a feast, and no page in a town without Keepers.
import { textCatalogues } from "@rc/content";
import { dovarTexts } from "@rc/content/dovar";
import { keeperTexts } from "@rc/content/keepers";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge } from "../actions";
import { openKeeper, type KeeperSample, type KeepersSample } from "../keepers";
import { createMockBridge, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mockTown } from "../mock/mockTown";
import { mountUi, type UiHandle } from "../mount";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";

let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;

const id = (name: string): string => `[data-testid="${name}"]`;
const has = (name: string): boolean => root.querySelector(id(name)) !== null;
const click = (name: string): void => {
  const element = root.querySelector<HTMLElement>(id(name));
  if (element === null) throw new Error(`nothing matches ${name}`);
  act(() => element.click());
};
const keeper = (name: "ummelu" | "kesti", patch: Partial<KeeperSample> = {}): KeeperSample => ({
  id: name, nameKey: `keeper.${name}.name`, aboutKey: `keeper.${name}.about`, bond: 2, most: 5, daysLeft: 18, day: { key: "council.keepers.day", params: { keeper: { key: `keeper.${name}.name` }, month: { key: "calendar.month.ebb" } } },
  tended: { yes: true, percent: 71, need: 60, when: { key: "council.keepers.tended.counting", params: { last: { key: "calendar.month.ebb" } } }, hold: null },
  offered: { yes: false, goodKey: "good.baskets.name", picture: null, held: 4, amount: 6, on: true, state: { key: "council.keepers.offering.noGoods", params: { good: { key: "good.baskets.name" } } }, warn: true },
  feasted: { yes: false, rings: 60, food: 15, can: true, state: { key: "council.keepers.feast.left", params: { days: { key: "guide.span.days", count: 6 } } }, warn: false, mood: null, great: null },
  outcome: { kind: "hold", line: { key: "council.keepers.outcome.hold" } }, last: null, boons: [], silent: null, warning: null, ...patch,
});
const show = (keepers: KeepersSample | null): void => {
  act(() => bridge.set({ town: mockTown({ keepers }) }));
};

beforeEach(() => {
  document.body.innerHTML = '<div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  bridge = createMockBridge(shippedCalendar());
  setLanguage("ru");
  setCatalogueOverride({ ...textCatalogues.ru, ...keeperTexts.ru, ...dovarTexts.ru });
  openKeeper.value = null;
  takeMissingKeys();
  act(() => {
    ui = mountUi(root, bridge);
  });
});
afterEach(() => {
  act(() => ui?.unmount());
  ui = null;
  setCatalogueOverride(null);
  connectBridge(null);
});

describe("the Keepers' page", () => {
  it("opens at the one that asks next, and a press opens another or closes it", () => {
    show({ keepers: [keeper("ummelu", { daysLeft: 200 }), keeper("kesti")], next: "kesti" });
    click("town-crown");
    click("council-tab-keepers");
    expect([has("keeper-words-ummelu"), has("keeper-words-kesti")]).toEqual([false, true]);
    click("keeper-ummelu");
    expect([has("keeper-words-ummelu"), has("keeper-words-kesti")]).toEqual([true, false]);
    click("keeper-ummelu");
    expect([has("keeper-words-ummelu"), has("keeper-words-kesti")]).toEqual([false, false]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("has three questions, switches the offering and orders a feast", () => {
    show({ keepers: [keeper("ummelu")], next: "ummelu" });
    click("town-crown");
    click("council-tab-keepers");
    expect([...root.querySelectorAll<HTMLElement>("[data-question]")].map((row) => [row.dataset["question"], row.dataset["yes"]])).toEqual([["tended", "yes"], ["offered", "no"], ["feasted", "no"]]);
    click("keeper-gather-ummelu");
    // The price is part of the button's name: nothing takes a feast back.
    expect(root.querySelector(id("keeper-feast-ummelu"))?.getAttribute("aria-label")).toMatch(/60.*15/);
    click("keeper-feast-ummelu");
    expect(bridge.commands).toEqual([{ kind: "setOffering", keeper: "ummelu", on: false }, { kind: "holdFeast", keeper: "ummelu" }]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("has a second, great feast with a price of its own, and says why it cannot be held", () => {
    const [plain] = [keeper("ummelu").feasted];
    if (plain === null) throw new Error("test: no feast");
    const great = { rings: 400, food: 60, goods: [{ nameKey: "good.beer.name", units: 15 }, { nameKey: "good.resin.name", units: 4 }], prepDays: 24, mood: 7, moodDays: 120, can: true, state: null };
    show({ keepers: [keeper("ummelu", { feasted: { ...plain, great } })], next: "ummelu" });
    click("town-crown");
    click("council-tab-keepers");
    expect(root.querySelector('[data-value="great-price"]')?.textContent).toMatch(/400.*60.*15.*4.*7.*120.*24/);
    click("keeper-great-order-ummelu");
    expect(bridge.commands).toEqual([{ kind: "holdFeast", keeper: "ummelu", great: true }]);
    show({ keepers: [keeper("ummelu", { feasted: { ...plain, great: { ...great, can: false, state: { key: "reject.feast.goods" } } } })], next: "ummelu" });
    expect([has("keeper-great-order-ummelu"), root.querySelector(id("keeper-great-state-ummelu"))?.getAttribute("data-state")]).toEqual([false, "reject.feast.goods"]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("goes along with a procession on its way", () => {
    const feasted = { yes: false, rings: 60, food: 15, can: false, state: { key: "council.keepers.feast.walking", showMe: { select: { kind: "walker", id: 9 } } } as const, warn: false, mood: null, great: null };
    show({ keepers: [keeper("ummelu", { feasted })], next: "ummelu" });
    click("town-crown");
    click("council-tab-keepers");
    click("keeper-feast-show-ummelu");
    expect(bridge.inspectorActions).toEqual(["follow"]);
  });

  it("has no button for a feast that cannot be ordered, and says why", () => {
    const feasted = { yes: false, rings: 60, food: 15, can: false, state: { key: "council.keepers.feast.funds" }, warn: true, mood: null, great: null };
    show({ keepers: [keeper("ummelu", { feasted })], next: "ummelu" });
    click("town-crown");
    click("council-tab-keepers");
    expect([has("keeper-feast-ummelu"), root.querySelector(id("keeper-feast-state-ummelu"))?.getAttribute("data-state")]).toEqual([false, "council.keepers.feast.funds"]);
  });

  it("is not there in a town without Keepers", () => {
    show(null);
    click("town-crown");
    expect(has("council-tab-keepers")).toBe(false);
  });
});
