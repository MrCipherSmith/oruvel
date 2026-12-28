// @vitest-environment happy-dom
// The pages of trade and of requests in the town's sheet (D_trade_pages): one partner's words open at a time, a route opened only
// when nothing stands in its way, a rule set and changed by steps, the answer to a neighbour, and no pages in a town without them.
import { textCatalogues } from "@rc/content";
import { routeTexts } from "@rc/content/routes";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge } from "../actions";
import { createMockBridge, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mockTown } from "../mock/mockTown";
import { mountUi, type UiHandle } from "../mount";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { openPartner, type OpenRequestSample, type PartnerSample, type RequestsSample, type TradeGoodSample, type TradeSample } from "../trade";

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
const ware = (good: string, left = 60) => ({ good, nameKey: `good.${good}.name`, picture: null, price: 3, next: null, left, quota: 120 });
const partner = (name: string, patch: Partial<PartnerSample> = {}): PartnerSample => ({
  id: name, nameKey: `place.${name}.name`, kind: "land", open: false, cost: 300, state: { key: "council.trade.state.closed", params: { rings: { key: "ui.status.rings", count: 300 } } }, here: false,
  months: ["calendar.month.sprout"], load: 60, sells: [ware("dates")], buys: [ware("barley", 0)], hold: null, build: null, ...patch,
});
const good = (patch: Partial<TradeGoodSample> = {}): TradeGoodSample => ({
  good: "barley", nameKey: "good.barley.name", picture: null, stored: 130, promised: 0, choices: ["none", "export"], rule: "none", units: 0, first: { import: 60, export: 140 }, now: null, ...patch,
});
const trade = (patch: Partial<TradeSample> = {}): TradeSample => ({ partners: [partner("karsh_heights"), partner("upper_nabet", { kind: "river" })], next: null, goods: [good()], sold: 0, bought: 0, faults: [], gift: null, step: 20, ...patch });
const request = (patch: Partial<OpenRequestSample> = {}): OpenRequestSample => ({
  fromKey: "place.tehal.name", goodKey: "good.barley.name", picture: null, units: 100, sent: 0, stored: 60, ready: 60, rings: 200, taken: false, daysToAnswer: 20, daysLeft: 190, blocked: null, ...patch,
});
const asked = (open: OpenRequestSample | null, patch: Partial<RequestsSample> = {}): RequestsSample => ({ open, kept: 0, broken: 0, withheld: false, ...patch });
const show = (patch: { trade?: TradeSample | null; requests?: RequestsSample | null }, page?: "trade" | "requests"): void => {
  act(() => bridge.set({ town: mockTown(patch) }));
  if (page === undefined) return;
  if (!has("council")) click("town-crown");
  click(`council-tab-${page}`);
};

beforeEach(() => {
  document.body.innerHTML = '<div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  bridge = createMockBridge(shippedCalendar());
  setLanguage("ru");
  setCatalogueOverride({ ...textCatalogues.ru, ...routeTexts.ru });
  openPartner.value = null;
  takeMissingKeys();
  act(() => {
    ui = mountUi(root, bridge);
  });
});
afterEach(() => {
  expect(takeMissingKeys()).toEqual([]);
  act(() => ui?.unmount());
  ui = null;
  setCatalogueOverride(null);
  connectBridge(null);
});

describe("the page of trade", () => {
  it("opens at the first partner, and a press opens another or closes it", () => {
    show({ trade: trade() }, "trade");
    const open = (): boolean[] => ["karsh_heights", "upper_nabet"].map((name) => has(`partner-words-${name}`));
    expect(open()).toEqual([true, false]);
    click("partner-upper_nabet");
    expect(open()).toEqual([false, true]);
    click("partner-upper_nabet");
    expect(open()).toEqual([false, false]);
  });

  it("says how much a partner will trade next year only where that is known to change", () => {
    const words = (): string => root.querySelector('[data-value="next-quota"]')?.textContent ?? "";
    show({ trade: trade() }, "trade");
    expect(words()).toBe("");
    show({ trade: trade({ partners: [partner("upper_nabet", { sells: [{ ...ware("barley", 450), nextQuota: 60 }] })] }) });
    expect(words()).toContain("60");
  });

  it("offers the route only while nothing stands in its way", () => {
    show({ trade: trade() }, "trade");
    click("partner-open-karsh_heights");
    expect(bridge.commands).toEqual([{ kind: "openRoute", partner: "karsh_heights" }]);
    const hold = { key: "council.trade.hold.none", params: { building: { key: "building.caravan_rest.name" } } };
    show({ trade: trade({ partners: [partner("karsh_heights", { hold, build: { choice: { kind: "building", id: "caravan_rest" }, nameKey: "building.caravan_rest.name" } })] }) });
    expect([has("partner-open-karsh_heights"), has("partner-hold-karsh_heights")]).toEqual([false, true]);
    // What is missing is one press away, and the sheet does not stand over the place for it.
    click("partner-build-karsh_heights");
    expect(has("council")).toBe(false);
  });

  it("has no button for a route that is open", () => {
    show({ trade: trade({ partners: [partner("karsh_heights", { open: true })] }) }, "trade");
    expect(has("partner-open-karsh_heights")).toBe(false);
  });

  it("starts a rule with the number of the sample, changes it by steps and never below none", () => {
    show({ trade: trade() }, "trade");
    expect(has("trade-import-barley")).toBe(false);
    click("trade-none-barley");
    click("trade-export-barley");
    show({ trade: trade({ goods: [good({ rule: "export", units: 10 })] }) });
    click("trade-less-barley");
    click("trade-more-barley");
    click("trade-none-barley");
    expect(bridge.commands).toEqual([["export", 140], ["export", 0], ["export", 30], ["none", 0]].map(([policy, units]) => ({ kind: "setTradePolicy", good: "barley", policy, units })));
  });
});

describe("the page of requests", () => {
  it("takes a request on or declines it, and sends once it is taken on", () => {
    show({ requests: asked(request()) }, "requests");
    expect(has("request-send")).toBe(false);
    click("request-take");
    click("request-decline");
    show({ requests: asked(request({ taken: true, sent: 40 })) });
    expect([has("request-take"), has("request-decline")]).toEqual([false, false]);
    click("request-send");
    expect(bridge.commands).toEqual([{ kind: "answerRequest", take: true }, { kind: "answerRequest", take: false }, { kind: "sendRequest", units: 0 }]);
  });

  it("says why nothing can be sent in place of the button", () => {
    show({ requests: asked(request({ taken: true, stored: 0, ready: 0, blocked: { key: "reject.request.nothingInStore" } })) }, "requests");
    expect(has("request-send")).toBe(false);
    expect(root.querySelector<HTMLElement>(id("council-fault"))?.dataset["fault"]).toBe("reject.request.nothingInStore");
  });

  it("is there between two requests as well, with the words that were kept", () => {
    show({ requests: asked(null, { kept: 2, broken: 3, withheld: true }) }, "requests");
    expect(has("request-none")).toBe(true);
    expect(["word-kept", "word-broken"].map((name) => /\d+/.exec(root.querySelector(`[data-fact="${name}"]`)?.textContent ?? "")?.[0])).toEqual(["2", "3"]);
    expect(root.querySelector<HTMLElement>(id("word-says"))?.dataset["withheld"]).toBe("yes");
  });
});

it("a town without partners, requests and a share has nothing of it", () => {
  show({});
  click("town-crown");
  expect([has("council-tab-trade"), has("council-tab-requests")]).toEqual([false, false]);
  click("council-tab-treasury");
  expect(has("council-share")).toBe(false);
});
