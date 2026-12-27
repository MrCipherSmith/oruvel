// @vitest-environment happy-dom
// The Valley Map (D_valley_map): it opens from the trade page and with the key's call, holds the clock, shows one town's words, opens
// a route, and goes when the player is led to another place.
import { textCatalogues } from "@rc/content";
import { routeTexts } from "@rc/content/routes";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { connectBridge } from "../actions";
import { createMockBridge, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mockTown } from "../mock/mockTown";
import { mountUi, type UiHandle } from "../mount";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { openPartner, type PartnerSample, type TradeSample } from "../trade";
import { connectValleyMap, riverAt, stretchOf, type MapPlaceSample, type MapPoint, type ValleyMapSample } from "../valleyMap";

let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;
const setOpen = vi.fn<(open: boolean) => void>();

const id = (name: string): string => `[data-testid="${name}"]`;
const has = (name: string): boolean => root.querySelector(id(name)) !== null;
const click = (name: string): void => {
  const element = root.querySelector<HTMLElement>(id(name));
  if (element === null) throw new Error(`nothing matches ${name}`);
  act(() => element.click());
};
const partner = (name: string, patch: Partial<PartnerSample> = {}): PartnerSample => ({
  id: name, nameKey: `place.${name}.name`, kind: "land", open: false, cost: 300, state: { key: "council.trade.state.closed", params: { rings: { key: "ui.status.rings", count: 300 } } }, here: false,
  months: ["calendar.month.sprout"], load: 60, sells: [], buys: [], hold: null, build: null, ...patch,
});
const dock = { choice: { kind: "building", id: "river_dock" }, nameKey: "building.river_dock.name" } as const;
const trade: TradeSample = {
  partners: [partner("karsh_heights"), partner("upper_nabet", { kind: "river", hold: { key: "council.trade.hold.none", params: { building: { key: "building.river_dock.name" } } }, build: dock })],
  next: "karsh_heights", goods: [], sold: 0, bought: 0, faults: [], gift: null, step: 20,
};
const RIVER: readonly MapPoint[] = [[0, 40], [50, 60], [100, 40]];
const place = (name: string, patch: Partial<MapPlaceSample> = {}): MapPlaceSample => ({ id: name, nameKey: `place.${name}.name`, at: [20, 20], here: false, partner: false, asks: false, won: null, ...patch });
const map: ValleyMapSample = {
  river: RIVER,
  places: [place("karsh_heights", { partner: true }), place("upper_nabet", { partner: true }), place("soku_bend", { here: true }), place("naveth", { won: { year: 4, residents: 410, kept: 2 } })],
};
const show = (patch: Partial<Parameters<typeof mockTown>[0]> = {}): void => void act(() => bridge.set({ town: mockTown({ trade, map, ...patch }) }));
const key = (): void => void act(() => ui?.toggleValleyMap());
const shown = (): string | undefined => root.querySelector<HTMLElement>(id("map-card"))?.dataset["place"];

beforeEach(() => {
  document.body.innerHTML = '<div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  bridge = createMockBridge(shippedCalendar());
  setLanguage("ru");
  setCatalogueOverride({ ...textCatalogues.ru, ...routeTexts.ru });
  openPartner.value = null;
  setOpen.mockClear();
  takeMissingKeys();
  act(() => {
    ui = mountUi(root, bridge);
  });
  connectValleyMap({ hotkey: "M", hotkeyCode: "KeyM", setOpen });
});
afterEach(() => {
  expect(takeMissingKeys()).toEqual([]);
  act(() => ui?.unmount());
  ui = null;
  setCatalogueOverride(null);
  connectBridge(null);
});

describe("the Valley Map", () => {
  it("opens from the trade page in the sheet's place, holds the clock, and Escape closes it", () => {
    show();
    click("town-crown");
    click("council-tab-trade");
    click("trade-map");
    expect([has("valley-map"), has("council"), ui?.modalOpen()]).toEqual([true, false, true]);
    act(() => void ui?.closeTopLayer());
    expect([has("valley-map"), ui?.modalOpen()]).toEqual([false, false]);
    expect(setOpen.mock.calls).toEqual([[true], [false]]);
  });

  it("does not open where the mission has none, and leaves the clock alone", () => {
    show({ map: null });
    key();
    expect(has("valley-map")).toBe(false);
    expect(setOpen).not.toHaveBeenCalled();
    click("town-crown");
    click("council-tab-trade");
    expect(has("trade-map")).toBe(false);
  });

  it("closes with the key that opened it", () => {
    show();
    key();
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM", cancelable: true })));
    expect(has("valley-map")).toBe(false);
  });

  it("begins at the partner the trade page would open, and shows the town that is pressed", () => {
    show();
    key();
    expect(shown()).toBe("karsh_heights");
    click("partner-open-karsh_heights");
    expect(bridge.commands).toEqual([{ kind: "openRoute", partner: "karsh_heights" }]);
    click("map-naveth");
    expect(shown()).toBe("naveth");
    expect(root.querySelector(id("map-won"))?.textContent).toMatch(/4.*410.*2/);
    click("map-soku_bend");
    expect(root.querySelector(id("map-routes"))?.textContent).toMatch(/0.*2/);
  });

  it("names the dock that a river partner needs, and leads to it in the build bar", () => {
    show();
    key();
    click("map-upper_nabet");
    expect(root.querySelector<HTMLElement>(id("partner-hold-upper_nabet"))?.textContent).toContain(routeTexts.ru["building.river_dock.name"]);
    click("partner-build-upper_nabet");
    expect(has("valley-map")).toBe(false);
    expect(setOpen).toHaveBeenLastCalledWith(false);
  });

  it("begins at a neighbour who asks, and leads to the page of requests", () => {
    const open = { fromKey: "place.tehal.name", goodKey: "good.barley.name", picture: null, units: 100, sent: 0, stored: 60, ready: 60, rings: 200, taken: false, daysToAnswer: 20, daysLeft: 190, blocked: null };
    show({ map: { ...map, places: [...map.places, place("tehal", { asks: true })] }, requests: { open, kept: 0, broken: 0, withheld: false } });
    key();
    expect(shown()).toBe("tehal");
    click("map-to-requests");
    expect([has("valley-map"), has("request-take")]).toEqual([false, true]);
  });

  it("has a knot on the cord for each finished town, and no cord without one", () => {
    show();
    key();
    expect([...root.querySelectorAll<HTMLElement>(`${id("map-cord")} li`)].map((knot) => knot.dataset["knot"])).toEqual(["naveth"]);
    show({ map: { ...map, places: map.places.filter((one) => one.won === null) } });
    expect(has("map-cord")).toBe(false);
  });
});

it("the river passes through its points, and a stretch of it ends where it should", () => {
  expect([0, 25, 50, 100].map((along) => riverAt(RIVER, along))).toEqual([40, 50, 60, 40]);
  const stretch = stretchOf(RIVER, 50, 0);
  expect([stretch[0], stretch.at(-1)]).toEqual([[50, 60], [0, 40]]);
});
