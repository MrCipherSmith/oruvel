// @vitest-environment happy-dom
// The Keepers' page of the town's sheet (D_keepers_page): one Keeper's words open at a time, two questions and never a
// third, the switch of the offering, and no page in a town without Keepers.
import { textCatalogues } from "@rc/content";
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
  id: name, nameKey: `keeper.${name}.name`, aboutKey: `keeper.${name}.about`, bond: 2, most: 5, daysLeft: 18, day: { key: "council.keepers.day", params: { month: { key: "calendar.month.ebb" } } },
  tended: { yes: true, percent: 71, need: 60, when: { key: "council.keepers.tended.counting", params: { last: { key: "calendar.month.ebb" } } }, hold: null },
  offered: { yes: false, goodKey: "good.baskets.name", picture: null, held: 4, amount: 6, on: true, state: { key: "council.keepers.offering.noGoods", params: { good: { key: "good.baskets.name" } } }, warn: true },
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
  setCatalogueOverride({ ...textCatalogues.ru, ...keeperTexts.ru });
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

  it("has two questions and switches the offering", () => {
    show({ keepers: [keeper("ummelu")], next: "ummelu" });
    click("town-crown");
    click("council-tab-keepers");
    expect([...root.querySelectorAll<HTMLElement>("[data-question]")].map((row) => [row.dataset["question"], row.dataset["yes"]])).toEqual([["tended", "yes"], ["offered", "no"]]);
    click("keeper-gather-ummelu");
    expect(bridge.commands).toEqual([{ kind: "setOffering", keeper: "ummelu", on: false }]);
  });

  it("is not there in a town without Keepers", () => {
    show(null);
    click("town-crown");
    expect(has("council-tab-keepers")).toBe(false);
  });
});
