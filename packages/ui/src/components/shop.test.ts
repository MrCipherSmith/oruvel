// @vitest-environment happy-dom
// The caravan's shop and its plate (D_visiting_caravan): amounts, limits and their sentences, what
// closes the deal and what does not, the keyboard, and where the plate stands.
import { quoteDeal, type Command, type VisitorOffer } from "@rc/sim-core";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { connectBridge } from "../actions";
import { connectGuidance, type GuidanceBridge, type GuidanceSample, type HeraldLine } from "../guidance";
import { createMockBridge, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import type { VisitorsSample } from "../shop";
import { setLanguage, takeMissingKeys } from "../text/runtime";

const OFFER: VisitorOffer = {
  theirs: 150, ours: 100, owed: 0,
  sells: [{ good: 0, price: 3, food: true, inStore: 300, at: [300, 0, 0], carried: false, homes: 0, forOrder: false, eaten: 200, beyond: 0, goal: 60, question: 0 }],
  buys: [
    { ware: "treat", price: 10, room: 13, residents: 20, mood: 10, days: 48, handsWithout: 0, handsWith: 0, good: -1, load: 0, need: 0 },
    { ware: "pack_animal", price: 60, room: 2, residents: 0, mood: 0, days: 0, handsWithout: 6, handsWith: 4, good: -1, load: 0, need: 0 },
  ],
};
const HERE: VisitorsSample = {
  stage: "standing", daysLeft: 37, open: false, fromKey: "shop.from", face: null, offer: OFFER, goods: [{ id: "barley", nameKey: "good.barley.name", picture: null }],
  wares: [{ nameKey: "shop.ware.treat", picture: null }, { nameKey: "shop.ware.pack_animal", picture: null }], treatLasts: { key: "guide.span.months", count: 2 }, treatedDays: 0, lowPurse: 0,
};
/** Naveth's caravan: barley, no purse of its own, nothing it wants (D_naveth_caravan). */
const NAVETH: VisitorOffer = {
  theirs: 0, ours: 300, owed: 0, sells: [],
  buys: [{ ware: "good", price: 4, room: 60, residents: 0, mood: 0, days: 0, handsWithout: 0, handsWith: 0, good: 0, load: 60, need: 25 }],
};
const FROM_HOME: Partial<VisitorsSample> = { fromKey: "shop.from.naveth", goods: [], wares: [{ nameKey: "good.barley.name", picture: null }] };
/** The same caravan once it buys household ware (D_naveth_buys_wares), in a town in debt whose baskets lie at the weaver's. */
const WARE: VisitorOffer["sells"][number] = { good: 17, price: 5, food: false, inStore: 24, at: [0, 24, 0], carried: false, homes: 0, forOrder: false, eaten: 0, beyond: 0, goal: 0, question: 0 };
const WARES: VisitorOffer = { ...NAVETH, theirs: 120, ours: -300, sells: [WARE, { ...WARE, good: 18, price: 6, inStore: 0, at: [0, 0, 0] }] };
const BUYING: Partial<VisitorsSample> = {
  ...FROM_HOME, goods: [{ id: "baskets", nameKey: "good.baskets.name", picture: null }, { id: "pottery", nameKey: "good.pottery.name", picture: null }],
};
/** And once it pays more and buys grain as well (D_fair_caravan_prices): barley has a row on either side. */
const GRAIN: VisitorOffer["sells"][number] = { good: 0, price: 3, food: true, inStore: 90, at: [90, 0, 0], carried: false, homes: 0, forOrder: false, eaten: 40, beyond: 20, goal: 0, question: 0 };
const BOTH: VisitorOffer = {
  ...WARES, ours: 100, sells: [{ ...WARE, price: 7 }, { ...WARE, good: 18, price: 8, inStore: 0, at: [0, 0, 0] }, GRAIN], buys: NAVETH.buys.map((ware) => ({ ...ware, need: 0 })),
};
const TRADING: Partial<VisitorsSample> = { ...BUYING, goods: [...(BUYING.goods ?? []), { id: "barley", nameKey: "good.barley.name", picture: null }] };
const CARD: HeraldLine = {
  id: 1, topic: "caravan.here", severity: "notice", textKey: "herald.caravan.here", manyKey: null, count: 1, adviceKey: "herald.caravan.here.advice",
  adviceParams: { days: { key: "guide.span.days", count: 48 } }, hasPlace: true, year: 2, monthKey: "calendar.month.thresh", day: 1, news: 1,
};

let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;
let sent: Command[];
let sample: GuidanceSample;
let listener: ((sample: GuidanceSample) => void) | null = null;

const id = (name: string): string => `[data-testid="${name}"]`;
const maybe = (name: string): HTMLElement | null => root.querySelector<HTMLElement>(id(name));
const find = (name: string): HTMLElement => {
  const element = maybe(name);
  if (element === null) throw new Error(`nothing is marked ${name}`);
  return element;
};
/** `act` for the synchronous work these tests do. */
const doing = (work: () => void): void => {
  void act(work);
};
const click = (name: string): void => doing(() => find(name).click());
const box = (row: string): HTMLInputElement => find(`shop-${row}-amount`) as HTMLInputElement;
const type = (row: string, text: string): void =>
  doing(() => {
    box(row).value = text;
    box(row).dispatchEvent(new Event("input", { bubbles: true }));
  });
const key = (row: string, name: string): void => doing(() => void box(row).dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));
const note = (row: string): string => maybe(`shop-${row}-note`)?.textContent ?? "";
const words = (name: string): string => (find(name).textContent ?? "").replace(/\s+/g, " ").trim();
const shut = (name: string): boolean => (find(name) as HTMLButtonElement).disabled;
const push = (visitors: VisitorsSample | null, cards: readonly HeraldLine[] = []): void => {
  sample = { ...sample, visitors, herald: { card: cards[0] ?? null, log: cards, unread: 0, gravest: null } };
  doing(() => listener?.(sample));
};
const open = (offer: VisitorOffer = OFFER, more: Partial<VisitorsSample> = {}): void => push({ ...HERE, ...more, offer, open: true });

const mount = (mark: "tall" | null = "tall"): void => {
  if (mark === null) document.documentElement.removeAttribute("data-rc-window");
  else document.documentElement.setAttribute("data-rc-window", mark);
  ui = mountUi(root, bridge);
  const guidance: Partial<GuidanceBridge> = {
    subscribe(next) {
      listener = next;
      next(sample);
      return () => {
        listener = null;
      };
    },
    houseNeeds: () => null,
    holdCard: () => undefined,
    dismissCard: () => undefined,
    setShopOpen: (wanted) => push(sample.visitors == null ? null : { ...sample.visitors, open: wanted }, sample.herald.log),
    quoteDeal,
  };
  doing(() => connectGuidance(guidance as GuidanceBridge));
};

beforeEach(() => {
  sent = [];
  sample = { herald: { card: null, log: [], unread: 0, gravest: null }, guide: null, letter: null, placeLabel: null };
  bridge = createMockBridge(shippedCalendar());
  const enqueue = bridge.enqueueCommand.bind(bridge);
  bridge.enqueueCommand = (command) => {
    sent.push(command);
    return enqueue(command);
  };
  root = document.createElement("div");
  document.body.append(root);
  setLanguage("en");
  takeMissingKeys();
});

afterEach(() => {
  expect(takeMissingKeys()).toEqual([]);
  doing(() => ui?.unmount());
  ui = null;
  connectBridge(null);
  root.remove();
  document.documentElement.removeAttribute("data-rc-window");
  vi.useRealTimers();
});

describe("the plate of the caravan", () => {
  it("stands only while they stand, and leads to the shop", () => {
    mount();
    expect(maybe("caravan-plate")).toBeNull();
    push({ ...HERE, stage: "coming", offer: null });
    expect(maybe("caravan-plate")).toBeNull();
    push(HERE);
    expect(words("caravan-plate")).toBe("37");
    expect(maybe("shop")).toBeNull(); // nothing opens by itself
    click("caravan-plate");
    expect(maybe("shop")).not.toBeNull();
    push({ ...HERE, stage: "leaving", offer: null });
    expect(maybe("caravan-plate")).toBeNull();
    expect(maybe("shop")).toBeNull();
  });

  it("steps back in a tall window while something is built, as the question's tile does", () => {
    mount();
    push(HERE);
    doing(() => bridge.set({ tool: { choice: { kind: "building", id: "well" }, nameKey: "building.well.name" } } as Parameters<MockBridge["set"]>[0]));
    expect(maybe("caravan-plate")).toBeNull();
  });

  it("the Herald's card leads to the shop too, and to nothing once they are gone", () => {
    mount(null);
    push(HERE, [CARD]);
    click("herald-show-shop");
    expect(maybe("shop")).not.toBeNull();
    push(null, [CARD]);
    expect(maybe("herald-show-shop")).toBeNull();
  });
});

describe("the caravan's shop", () => {
  it("starts with nothing chosen, both purses as they are, and no deal to close", () => {
    mount();
    open();
    expect([box("barley").value, box("treat").value, box("pack_animal").value]).toEqual(["0", "0", "0"]);
    expect(words("shop-purse-ours")).toBe("Our purse100");
    expect(shut("shop-deal")).toBe(true);
    expect(shut("shop-barley-less")).toBe(true);
    expect(ui?.modalOpen()).toBe(true);
  });

  it("has arrows for ten only where more than twenty can be traded", () => {
    mount();
    open();
    expect(maybe("shop-barley-more-ten")).not.toBeNull();
    expect(maybe("shop-treat-more-ten")).toBeNull();
    expect(maybe("shop-pack_animal-more-ten")).toBeNull();
  });

  it("sells, buys, shows both purses after it, and sends one command with everything", () => {
    mount();
    open();
    click("shop-barley-more-ten");
    click("shop-barley-more");
    click("shop-barley-less");
    click("shop-treat-more");
    click("shop-pack_animal-more");
    expect(words("shop-purse-ours")).toBe("Our purse10060");
    expect(words("shop-purse-theirs")).toBe("The caravan's150190");
    expect(words("shop-deal")).toBe("Shake on it: −40");
    expect(sent).toEqual([]);
    click("shop-deal");
    expect(sent).toEqual([{ kind: "tradeWithVisitors", sell: [{ good: "barley", units: 10 }], buy: [{ ware: "treat", units: 1 }, { ware: "pack_animal", units: 1 }] }]);
    expect(maybe("shop")).toBeNull();
  });

  it("\"all\" stops at what the town needs; one can go further and is told what is missing, the bread first", () => {
    mount();
    open();
    click("shop-barley-all");
    expect(box("barley").value).toBe("40");
    expect(note("barley")).toBe("That is all the town can spare.");
    expect(shut("shop-barley-all")).toBe(true);
    click("shop-barley-more");
    expect(note("barley")).toContain("259 left: 1 short of the food store");
    expect(shut("shop-deal")).toBe(false); // a warning, not a bar
    open({ ...OFFER, theirs: 600 });
    type("barley", "150");
    expect(note("barley")).toBe("150 left: 50 short until the next harvest.");
  });

  it("their purse holds a sale, and what we buy fills it", () => {
    mount();
    open({ ...OFFER, sells: [{ ...(OFFER.sells[0] as VisitorOffer["sells"][number]), eaten: 0, goal: 0 }] });
    type("barley", "47");
    expect(note("barley")).toBe("The caravan has rings for 3 more.");
    click("shop-barley-more-ten"); // ten do not fit: the three do
    expect(box("barley").value).toBe("50");
    expect(note("barley")).toBe("The caravan has no rings for more.");
    expect([shut("shop-barley-more"), shut("shop-barley-more-ten")]).toEqual([true, true]);
    click("shop-pack_animal-more");
    expect(shut("shop-barley-more")).toBe(false);
  });

  it("a number that does not fit stays as it was typed, is explained, and holds the deal", () => {
    mount();
    open();
    type("barley", "9999");
    expect(box("barley").value).toBe("9999");
    expect(note("barley")).toBe("The caravan has rings for 50 at most.");
    expect(shut("shop-deal")).toBe(true);
    // The foot promises nothing: no purse of 30,000 rings, and none below zero.
    expect([words("shop-purse-ours"), words("shop-purse-theirs"), words("shop-deal")]).toEqual(["Our purse100–", "The caravan's150–", "Shake on it: –"]);
    type("barley", "50");
    expect([words("shop-purse-ours"), words("shop-purse-theirs"), words("shop-deal")]).toEqual(["Our purse100250", "The caravan's1500", "Shake on it: +150"]);
    type("barley", "9999");
    click("shop-barley-less"); // one can always come down
    expect(box("barley").value).toBe("9998");
    type("barley", "4a");
    expect(box("barley").value).toBe("4");
    type("barley", "");
    expect(box("barley").value).toBe("0");
  });

  it("says how many rings we are short, and how many granaries are without a donkey", () => {
    mount();
    open();
    expect(note("pack_animal")).toBe("Granaries without a donkey: 2.");
    click("shop-pack_animal-more");
    expect(note("pack_animal")).toBe("The purse is 20 short for one more.");
    type("pack_animal", "2");
    expect(note("pack_animal")).toBe("The purse is 20 rings short.");
    expect(shut("shop-deal")).toBe(true);
    type("barley", "10"); // what is sold pays for it
    expect(shut("shop-deal")).toBe(false);
    expect(note("pack_animal")).toBe("Then every granary has a donkey.");
  });

  it("warns, and does not forbid, when buying leaves less than the Council calls a low purse; once, under the last ware", () => {
    mount();
    open({ ...OFFER, ours: 170 }, { lowPurse: 100 });
    click("shop-treat-more");
    expect(note("treat")).toBe(""); // 160 are left
    click("shop-pack_animal-more"); // exactly 100
    expect(note("pack_animal")).toBe("Granaries without a donkey: 1 more.");
    click("shop-treat-more");
    expect([note("treat"), note("pack_animal")]).toEqual(["", "90 left in the purse: little for repairs after a fire."]);
    expect(find("shop-pack_animal-note").dataset["tone"]).toBe("warn");
    expect(shut("shop-deal")).toBe(false);
    type("barley", "40"); // the sale pays for it
    expect(note("pack_animal")).toBe("Granaries without a donkey: 1 more.");
    open({ ...OFFER, ours: 40 }, { lowPurse: 100 });
    click("shop-barley-more"); // a poor town that only sells is not warned
    expect([note("treat"), note("pack_animal")].join()).not.toContain("repairs");
  });

  it("everyone who had some needs no more, nor does a granary that has its donkey", () => {
    mount();
    open({ ...OFFER, buys: OFFER.buys.map((ware) => ({ ...ware, room: 0 })) }, { treatedDays: 30 });
    expect(note("treat")).toBe("Everyone has had some: 30 days left of it.");
    expect(note("pack_animal")).toBe("Every granary has a donkey.");
    expect([shut("shop-treat-more"), shut("shop-pack_animal-more")]).toEqual([true, true]);
  });

  it("\"not now\", the cross and Escape change nothing, and what was chosen is forgotten", () => {
    mount();
    for (const leave of [() => click("shop-later"), () => click("shop-close"), () => doing(() => void ui?.closeTopLayer()), () => key("barley", "Escape")]) {
      open();
      click("shop-barley-more");
      leave();
      expect(maybe("shop")).toBeNull();
      expect(sent).toEqual([]);
      click("caravan-plate");
      expect(box("barley").value).toBe("0");
      click("shop-later");
    }
  });

  it("the keyboard has one stop a row, and a sentence for a screen reader", () => {
    mount();
    open();
    for (const [name, value] of [["PageUp", "10"], ["ArrowRight", "11"], ["ArrowLeft", "10"], ["PageDown", "0"], ["End", "40"], ["Home", "0"]] as const) {
      key("barley", name);
      expect(box("barley").value, name).toBe(value);
    }
    key("barley", "End");
    expect(box("barley").getAttribute("aria-valuetext")).toBe("40, rings +120. That is all the town can spare.");
    expect([...find("shop").querySelectorAll<HTMLElement>("button")].filter((one) => one.tabIndex >= 0).map((one) => one.dataset["testid"])).toEqual(["shop-close", "shop-later", "shop-deal"]);
  });

  it("an arrow that is held goes on until it is let go, and its release is no further press", () => {
    vi.useFakeTimers();
    mount();
    open();
    const arrow = find("shop-barley-more");
    const pointer = (type: string): void => doing(() => void arrow.dispatchEvent(new Event(type, { bubbles: true })));
    const down = new Event("pointerdown", { bubbles: true });
    Object.defineProperty(down, "button", { value: 0 });
    doing(() => void arrow.dispatchEvent(down));
    doing(() => void vi.advanceTimersByTime(420 + 130 * 3 + 10));
    const held = box("barley").value;
    expect(held).toBe("4");
    pointer("pointerup");
    doing(() => arrow.click());
    doing(() => void vi.advanceTimersByTime(2000));
    expect(box("barley").value).toBe(held);
    doing(() => arrow.click());
    expect(box("barley").value).toBe("5");
  });

  it("of a caravan that only sells has one side, no purse of theirs and sends the good that was bought", () => {
    mount();
    open(NAVETH, FROM_HOME);
    expect([...find("shop").querySelectorAll("h3")].map((one) => one.textContent)).toEqual(["We buy"]);
    expect([maybe("shop-purse-theirs"), find("shop").dataset["sides"]]).toEqual([null, "one"]);
    expect(words("shop")).toContain("Caravan from Naveth");
    expect(words("shop-row-good")).toContain("25 short until the next harvest. They have 60 with them.");
    click("shop-good-all");
    expect([box("good").value, note("good"), shut("shop-good-all")]).toEqual(["25", "Now it lasts until the next harvest.", true]);
    click("shop-deal");
    expect(sent).toEqual([{ kind: "tradeWithVisitors", sell: [], buy: [{ ware: "good", units: 25 }] }]);
  });

  it("\"what is needed\" stops at the need; more is allowed and said, beyond the load and the room it is not", () => {
    mount();
    open(NAVETH, FROM_HOME);
    type("good", "40");
    expect(note("good")).toBe("15 too many: the bread lasts until the next harvest without them.");
    expect([find("shop-good-note").dataset["tone"], shut("shop-deal")]).toEqual(["warn", false]);
    type("good", "61");
    expect([note("good"), shut("shop-deal")]).toEqual(["They did not bring that much: only 60.", true]);
    const ware = NAVETH.buys[0] as VisitorOffer["buys"][number];
    open({ ...NAVETH, buys: [{ ...ware, room: 10 }] }, FROM_HOME);
    click("shop-good-all");
    expect([box("good").value, note("good")]).toEqual(["10", "The granaries take no more."]);
    type("good", "11");
    expect([note("good"), shut("shop-deal")]).toEqual(["The granaries have room for only 10.", true]);
    type("good", "");
    open({ ...NAVETH, buys: [{ ...ware, need: 0 }] }, FROM_HOME);
    expect(words("shop-row-good")).toContain("The bread lasts until the next harvest.");
    expect(shut("shop-good-all")).toBe(true);
    open({ ...NAVETH, buys: [{ ...ware, load: 0, room: 0 }] }, FROM_HOME);
    expect(note("good")).toBe("All they brought is bought already.");
  });

  it("where no granary stands it says so, and not that the granaries are full or each has its donkey (breaker D-9 of mission 2)", () => {
    mount();
    const ware = NAVETH.buys[0] as VisitorOffer["buys"][number];
    open({ ...NAVETH, buys: [{ ...ware, room: 0 }] }, { ...FROM_HOME, noGranary: true });
    expect(note("good")).toBe("There is no granary in the town: nowhere to put the bread.");
    type("good", "3");
    expect([note("good"), find("shop-good-note").dataset["tone"]]).toEqual(["There is no granary in the town: nowhere to put the bread.", "over"]);
    type("good", "");
    open({ ...NAVETH, buys: [{ ...ware, room: 0 }] }, FROM_HOME);
    expect(note("good")).toBe("The granaries have no room.");
    open({ ...OFFER, buys: OFFER.buys.map((entry) => ({ ...entry, room: 0 })) }, { noGranary: true });
    expect([note("treat"), note("pack_animal")]).toEqual(["There is nobody to give it to now.", "There is no granary in the town to keep a donkey at."]);
  });

  it("a purse in debt buys no bread and is called what it is, not a few rings short", () => {
    mount();
    open({ ...NAVETH, ours: -120 }, FROM_HOME);
    expect([note("good"), shut("shop-good-more"), shut("shop-good-all")]).toEqual(["The purse is in debt: there is nothing to buy with.", true, true]);
    type("good", "5");
    expect([find("shop-good-note").dataset["tone"], shut("shop-deal")]).toEqual(["over", true]);
    open({ ...NAVETH, ours: 41 }, FROM_HOME);
    click("shop-good-all");
    expect([box("good").value, note("good")]).toEqual(["10", "The purse is 3 short for one more."]);
  });

  it("a town in debt sells what lies at the weaver's, and the words say what that does to the debt", () => {
    mount();
    open(WARES, BUYING);
    expect([...find("shop").querySelectorAll("h3")].map((one) => one.textContent)).toEqual(["We sell", "We buy"]);
    expect(words("shop-row-baskets")).toContain("24 ready: all in the workshops. Nobody takes them to the homes: there is no trading court.");
    expect(words("shop-purse-ours")).toBe("Purse in debt−300");
    expect(note("good")).toBe("The purse is in debt: you can buy with what you sell.");
    expect(note("pottery")).toBe("What is on the road or in the homes is not for sale.");
    click("shop-baskets-all");
    expect(box("baskets").value).toBe("24");
    expect(words("shop-purse-ours")).toBe("Less debt−300−180");
    click("shop-deal");
    expect(sent).toEqual([{ kind: "tradeWithVisitors", sell: [{ good: "baskets", units: 24 }], buy: [] }]);
    open({ ...WARES, ours: -100 }, BUYING);
    click("shop-baskets-all");
    expect(words("shop-purse-ours")).toBe("Out of debt−10020");
    click("shop-later");
    open({ ...WARES, sells: WARES.sells.map((sell) => ({ ...sell, inStore: 0, at: [0, 0, 0] as const })) }, BUYING);
    expect(note("good")).toBe("The purse is in debt, and nothing is ready to sell. Baskets, pottery or spare barley would bring rings.");
  });

  it("barley goes one way in a deal: \"all\" leaves the bread, and the other row is shut and says why (D_fair_caravan_prices)", () => {
    mount();
    open(BOTH, TRADING);
    expect(words("shop-row-barley")).toContain("90 in the granaries. The town eats 40 until the next harvest and should keep 20 more.");
    click("shop-barley-all");
    expect([box("barley").value, note("barley")]).toEqual(["30", "That is all the town can spare."]);
    expect([note("good"), shut("shop-good-more"), shut("shop-good-all")]).toEqual(["We are selling this good now. It can be bought in another deal.", true, true]);
    type("barley", "33");
    expect([note("barley"), find("shop-barley-note").dataset["tone"], shut("shop-deal")]).toEqual(["57 left: enough until the next harvest, but 3 short if that one fails.", "warn", false]);
    type("barley", "40");
    expect(note("barley")).toBe("50 left: enough until the next harvest, but 10 short if that one fails.");
    open({ ...BOTH, theirs: 999 }, TRADING);
    type("barley", "52");
    expect(note("barley")).toBe("38 left: 2 short until the next harvest.");
    open(BOTH, TRADING);
    // Typed into the shut row it stands there, is named, and no deal is closed.
    type("good", "2");
    expect([find("shop-good-note").dataset["tone"], find("shop-barley-note").dataset["tone"], shut("shop-deal")]).toEqual(["over", "over", true]);
    type("barley", "0");
    expect([note("barley"), shut("shop-barley-more"), shut("shop-deal")]).toEqual(["We are buying this good now. It can be sold in another deal.", true, false]);
    type("good", "0");
    click("shop-barley-all");
    click("shop-deal");
    expect(sent).toEqual([{ kind: "tradeWithVisitors", sell: [{ good: "barley", units: 30 }], buy: [] }]);
  });

  it("a good of which there is none has a row that says so, without arrows or a sum", () => {
    mount();
    open(BOTH, TRADING);
    expect(words("shop-row-pottery")).toContain("None are ready now.");
    expect([maybe("shop-pottery-amount"), maybe("shop-pottery-all"), note("pottery")]).toEqual([null, null, "What is on the road or in the homes is not for sale."]);
    // What there is stands above what there is none of.
    expect([...find("shop").querySelectorAll("li")].map((one) => one.dataset["testid"])).toEqual(["shop-row-baskets", "shop-row-barley", "shop-row-pottery", "shop-row-good"]);
    // An empty granary stays empty in words also while bread is bought.
    open({ ...BOTH, sells: [{ ...GRAIN, inStore: 0, at: [0, 0, 0] }], buys: NAVETH.buys }, { ...TRADING, goods: [{ id: "barley", nameKey: "good.barley.name", picture: null }] });
    click("shop-good-all");
    expect([note("barley"), maybe("shop-barley-amount")]).toEqual(["The granaries are empty: nothing to sell.", null]);
  });

  it("a town in debt with grain alone is shown the way out, and a caravan that buys only grain is spoken of as before", () => {
    mount();
    open({ ...BOTH, ours: -200, sells: BOTH.sells.map((sell) => (sell.food ? sell : { ...sell, inStore: 0, at: [0, 0, 0] as const })) }, TRADING);
    expect(note("good")).toBe("The purse is in debt: you can buy with what you sell.");
    click("shop-barley-all");
    expect(words("shop-purse-ours")).toBe("Less debt−200−110");
    click("shop-later");
    open({ ...BOTH, sells: BOTH.sells.map((sell) => (sell.food ? { ...sell, inStore: 50, at: [50, 0, 0] as const } : sell)) }, TRADING);
    expect([note("barley"), shut("shop-barley-more"), shut("shop-barley-all")]).toEqual(["Enough until the next harvest, but nothing put by for a bad year: better to keep it. You may still sell.", false, true]);
    open({ ...NAVETH, theirs: 120, ours: -200, sells: [{ ...GRAIN, inStore: 0, at: [0, 0, 0] }] }, { ...FROM_HOME, goods: [{ id: "barley", nameKey: "good.barley.name", picture: null }] });
    expect(note("good")).toBe("The purse is in debt: there is nothing to buy with.");
  });

  it("household ware: where it lies, what the homes and the order keep back, and who pays more", () => {
    const ours = (more: Partial<typeof WARE>, owed = 0, good: Partial<VisitorsSample["goods"][number]> = {}): void =>
      open({ ...WARES, ours: 50, owed, sells: [{ ...WARE, inStore: 40, at: [40, 0, 0], carried: true, forOrder: true, ...more }] }, { ...BUYING, goods: [{ id: "baskets", nameKey: "good.baskets.name", picture: null, ...good }] });
    mount();
    ours({ at: [20, 15, 5], homes: 30 }, 6);
    expect(words("shop-row-baskets")).toContain("40 ready: 20 in the goods yard, 15 in workshops, 5 in the trading court. The homes need 30. The order waits for 6 more.");
    click("shop-baskets-all");
    expect([box("baskets").value, note("baskets")]).toEqual(["4", "That is all the town can spare."]);
    type("baskets", "7");
    expect(note("baskets")).toBe("33 left: 3 short of the order.");
    type("baskets", "12");
    expect([note("baskets"), shut("shop-deal")]).toEqual(["28 left: 2 short of what the homes need.", false]);
    ours({ at: [0, 35, 5], homes: 0 });
    expect(words("shop-row-baskets")).toContain("40 ready: 35 in workshops, 5 in the trading court. The homes have enough for now.");
    type("baskets", "0");
    ours({ homes: 60 });
    expect(note("baskets")).toBe("Nothing to spare: the homes can use it all. You may still sell.");
    ours({ inStore: 15, at: [15, 0, 0], goal: 20 });
    expect(note("baskets")).toBe("Better to wait: for 20 in the goods yard the Council pays more.");
    ours({}, 0, { orderPays: 9.6, orderWaits: true });
    expect(note("baskets")).toBe("Naveth's order is still open: it pays 9.6 for each.");
    ours({}, 40, { orderPays: 8, orderWaits: false });
    expect(note("baskets")).toBe("Naveth's order is still open: it pays 8 for each.");
  });

  it("speaks Russian with the forms of the number", () => {
    setLanguage("ru");
    mount();
    open({ ...OFFER, ours: 39 });
    type("pack_animal", "1");
    expect(note("pack_animal")).toBe("В казне не хватает 21 кольца.");
    expect(words("shop-row-treat")).toContain("На 20 жителей: 2 месяца настроение выше. На всех хватит 13.");
    expect(words("shop-row-pack_animal")).toContain("В житнице с ослом хватает 4 работников вместо 6.");
  });
});
