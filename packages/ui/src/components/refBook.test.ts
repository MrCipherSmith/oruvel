// @vitest-environment happy-dom
// The Almanac (D_reference_book): its "?" button, its entry in the menu, its key, the
// "how it works" links of a panel, a Herald card and a house's needs, what a refusal leaves
// behind, the pages in a wide and in a tall window, and the search.
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { closeTopLayer, connectBridge } from "../actions";
import type { InspectorData, InspectorSlot } from "../bridge";
import { connectGameMenu, type GameMenuBridge, type GameMenuState } from "../gameMenu";
import { connectGuidance, type GuidanceBridge, type GuidanceSample, type HeraldLine } from "../guidance";
import { createMockBridge, mockBuildList, mockInspector, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import {
  BOOK_TOPICS, bookOpen, bookPlace, connectRefBook, heraldBookTopic, refusalBookTopic, refusedTopic, setBookClock, type BookSample, type RefBookBridge,
} from "../refbook";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";

const calendar = shippedCalendar();

/** A small book in the shape the shell builds: two sections, the entries the links lead to. */
const BOOK: BookSample = {
  sections: [
    {
      id: "fire", titleKey: "book.section.fire", noteKey: "book.section.fire.note",
      entries: [
        {
          id: "fire.risk", titleKey: "book.fire.risk", picture: null, see: ["fire.watch"],
          lines: [{ key: "book.fire.risk.4" }],
          figures: [{ labelKey: "book.fig.fireMark", value: { key: "book.val.outOf", params: { value: 60, of: 100 } } }],
        },
        {
          id: "fire.watch", titleKey: "book.fire.watch", picture: "./kit/portraits/watch.png", portrait: true, see: ["fire.risk", "treasury.rings", "nowhere"],
          lines: [{ key: "book.fire.watch.1", params: { days: { key: "guide.span.days", count: 16 }, steps: { key: "book.n.tiles", count: 34 } } }],
          figures: [{ labelKey: "book.fig.round", value: { key: "book.val.roadTiles", params: { tiles: { key: "book.n.tiles", count: 34 } } } }, { labelKey: "book.fig.workers", value: { key: "book.n.workers", count: 3 } }],
        },
      ],
    },
    {
      id: "treasury", titleKey: "book.section.treasury", noteKey: "book.section.treasury.note",
      entries: [
        { id: "treasury.rings", titleKey: "book.treasury.rings", picture: null, sign: "rings", see: [], lines: [{ key: "book.treasury.rings.5" }], figures: [] },
        { id: "houses.needs", titleKey: "book.houses.needs", picture: null, sign: "year", see: [], lines: [{ key: "book.houses.needs.1" }], figures: [] },
        { id: "buildings.well", titleKey: "building.well.name", picture: null, see: [], lines: [{ key: "book.building.well.3" }], figures: [] },
      ],
    },
  ],
};

let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;
let calls: string[];
let nowMs: number;

const maybe = (testId: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const find = (testId: string): HTMLElement => {
  const element = maybe(testId);
  if (element === null) throw new Error(`no control with data-testid ${testId}`);
  return element;
};
const all = (testId: string): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)];
const click = (target: string | HTMLElement): void => {
  act(() => {
    (typeof target === "string" ? find(target) : target).click();
  });
};
const book = (): HTMLElement => find("ref-book");
const show = (slot: InspectorSlot, change: (data: InspectorData) => InspectorData): void => {
  bridge.inspectorAnswer = () => change(mockInspector(slot));
  act(() => bridge.set({ selection: { kind: "building", id: 1 } }));
};

function shellBook(hotkey: string | null = "H"): RefBookBridge {
  return {
    hotkey,
    book: () => {
      calls.push("book");
      return BOOK;
    },
    setOpen: (open) => void calls.push(`setOpen ${String(open)}`),
  };
}

function shellMenu(): GameMenuBridge {
  const state: GameMenuState = {
    cities: [], storageNotice: false, quickSave: null, notice: null, quill: false, canSave: true, hotkeys: { quickSave: "Ctrl+S", quickLoad: "Ctrl+L" }, maxNameLength: 12,
  };
  const note = (name: string) => (...args: (string | number | boolean)[]): void => void calls.push([`menu.${name}`, ...args].join(" "));
  return {
    calendar, version: "0.0.0",
    subscribe(next) {
      next(state);
      return () => undefined;
    },
    setOpen: note("setOpen"), saveAs: note("saveAs"), quickSave: note("quickSave"), quickLoad: note("quickLoad"), keepCopy: note("keepCopy"),
    toTitle: note("toTitle"), loadSave: note("loadSave"), exportSave: note("exportSave"), deleteSave: note("deleteSave"), importSave: note("importSave"),
    dismissStorageNotice: note("dismissStorageNotice"), dismissNotice: note("dismissNotice"), noticeAction: note("noticeAction"),
  };
}

const heraldLine = (over: Partial<HeraldLine>): HeraldLine => ({
  id: 1, topic: "fire.risk", severity: "warning", textKey: "herald.fire.risk", manyKey: "herald.fire.risk.many", count: 1,
  adviceKey: "herald.fire.risk.advice.noPost", hasPlace: true, year: 1, monthKey: "calendar.month.stalk", day: 9, ...over,
});

function shellGuidance(sample: GuidanceSample): GuidanceBridge {
  return {
    subscribe(next) {
      next(sample);
      return () => undefined;
    },
    houseNeeds: () => null, showLine: () => undefined, dismissCard: () => undefined, setCardFolded: () => undefined, markLogRead: () => undefined, setGuideDismissed: () => undefined, setLetterOpen: () => undefined, closeTownLetter: () => undefined, showTownLack: () => undefined,
  };
}

const mount = (mark: "tall" | "low" | null = null, withBook = true): void => {
  if (mark === null) document.documentElement.removeAttribute("data-rc-window");
  else document.documentElement.setAttribute("data-rc-window", mark);
  act(() => {
    ui = mountUi(root, bridge);
    if (withBook) connectRefBook(shellBook());
  });
};

beforeEach(() => {
  document.body.innerHTML = '<canvas id="view"></canvas><div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  bridge = createMockBridge(calendar, { build: mockBuildList() });
  calls = [];
  nowMs = 1000;
  setBookClock(() => nowMs);
  setLanguage("ru");
  setCatalogueOverride(null);
  takeMissingKeys();
});

afterEach(() => {
  act(() => {
    connectGameMenu(null);
    connectGuidance(null);
    ui?.unmount();
  });
  ui = null;
  connectBridge(null);
  setBookClock(null);
  document.documentElement.removeAttribute("data-rc-window");
});

describe("the way into the Almanac", () => {
  it("has no button, no link and no page without a shell behind it", () => {
    mount(null, false);
    show("building", (data) => ({ ...data, bookTopic: "watch" }));
    expect(find("inspector")).toBeTruthy();
    expect(maybe("book-button")).toBeNull();
    expect(maybe("inspector-book")).toBeNull();
    expect(maybe("ref-book")).toBeNull();
  });

  it("opens from the '?' button at the contents, stops the clock through the shell, and closes with Escape", () => {
    mount();
    expect(find("book-button").getAttribute("aria-label")).toBe("Свиток знаний: как устроен город (H)");
    expect(calls).toEqual([]);
    click("book-button");
    // The book is built when it is opened, not before: its numbers are those of that moment.
    expect(calls).toEqual(["book", "setOpen true"]);
    expect(book().getAttribute("role")).toBe("dialog");
    expect(book().dataset["page"]).toBe("contents");
    expect(all("book-section").map((row) => row.dataset["section"])).toEqual(["fire", "treasury"]);
    expect(find("book-page").dataset["section"]).toBe("contents");
    expect(all("book-contents-entry").map((link) => link.dataset["entry"])).toEqual(["fire.risk", "fire.watch", "treasury.rings", "houses.needs", "buildings.well"]);
    expect(ui?.modalOpen()).toBe(true);
    act(() => void closeTopLayer());
    expect(maybe("ref-book")).toBeNull();
    expect(calls).toEqual(["book", "setOpen true", "setOpen false"]);
    expect(ui?.modalOpen()).toBe(false);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("opens and closes by its key, and by the close button and a press beside the sheet", () => {
    mount();
    act(() => ui?.toggleBook());
    expect(bookOpen()).toBe(true);
    act(() => ui?.toggleBook());
    expect(bookOpen()).toBe(false);
    click("book-button");
    click("book-close");
    expect(bookOpen()).toBe(false);
    click("book-button");
    act(() => {
      find("book-scrim").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(bookOpen()).toBe(false);
    // A press on the sheet itself is not a press beside it.
    click("book-button");
    act(() => {
      book().dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(bookOpen()).toBe(true);
  });

  it("opens from the menu: the menu closes and the book stands in its place", () => {
    mount();
    act(() => connectGameMenu(shellMenu()));
    click("menu-button");
    expect(find("menu-book").textContent).toContain("Свиток знаний");
    expect(find("menu-book").textContent).toContain("H");
    click("menu-book");
    expect(maybe("game-menu")).toBeNull();
    expect(book().dataset["page"]).toBe("contents");
    expect(calls).toContain("setOpen true");
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("'how it works' links", () => {
  it("a building's panel opens the book at its entry, and the entry is brought into view", () => {
    mount();
    show("building", (data) => ({ ...data, bookTopic: "watch", notes: [{ key: "ui.inspector.round.reachNone.watch", warn: true }] }));
    expect(find("inspector-note").textContent).toBe("В пределах его обхода нет ни одной другой постройки, которая может гореть.");
    expect(find("inspector-book").textContent).toBe("Как это устроено");
    expect(find("inspector-book").dataset["entry"]).toBe("fire.watch");
    click("inspector-book");
    expect(book().dataset["section"]).toBe("fire");
    expect(book().dataset["entry"]).toBe("fire.watch");
    expect(all("book-entry").map((entry) => `${entry.dataset["entry"] ?? ""}:${entry.dataset["lit"] ?? ""}`)).toEqual(["fire.risk:no", "fire.watch:yes"]);
    // The numbers stand in the sentence and in the figures, in the forms of the count.
    const watch = all("book-entry")[1] as HTMLElement;
    expect(watch.textContent).toContain("раз в 16 дней");
    expect(watch.textContent).toContain("34 клетки от вышки");
    expect([...watch.querySelectorAll('[data-testid="book-figure"]')].map((figure) => figure.textContent)).toEqual(["Обход34 клетки дороги", "Работники3 работника"]);
    expect(watch.querySelector("img")?.getAttribute("src")).toBe("./kit/portraits/watch.png");
    expect(watch.querySelector("img")?.getAttribute("alt")).toBe("");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("shows people as a portrait with the first sentence beside it, and an entry without a picture by its sign or the bare book", () => {
    mount();
    click("book-button");
    click(all("book-section").find((row) => row.dataset["section"] === "fire") ?? "book-section");
    const entry = (name: string): HTMLElement => all("book-entry").find((one) => one.dataset["entry"] === name) as HTMLElement;
    const watch = entry("fire.watch");
    expect(watch.querySelector("[data-picture]")?.getAttribute("data-picture")).toBe("portrait");
    expect(watch.querySelectorAll("header p").length).toBe(1);
    expect(watch.querySelectorAll('[data-value="line"]').length).toBe(1);
    expect(entry("fire.risk").querySelector("[data-sign]")).toBeNull();
    expect(entry("fire.risk").querySelectorAll("header p").length).toBe(0);
    click(all("book-section").find((row) => row.dataset["section"] === "treasury") ?? "book-section");
    expect(entry("treasury.rings").querySelector("[data-sign]")?.getAttribute("data-sign")).toBe("rings");
    expect(entry("houses.needs").querySelector("[data-sign]")?.getAttribute("data-sign")).toBe("year");
  });

  it("a house with the fire sign has the link beside the sentence that names the cause", () => {
    mount();
    show("house", (data) => ({ ...data, fireRisk: { percent: 72, marked: true, causeKey: "ui.watch.cause.noHands", causeParams: { staff: 0, need: 3 } } }));
    expect(find("inspector-fire-mark").textContent).toContain("не хватает работников (0 из 3)");
    click("inspector-book-watch");
    expect(book().dataset["entry"]).toBe("fire.watch");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("a 'see also' turns the page, and a link to an entry the book does not have is not drawn", () => {
    mount();
    click("book-button");
    click(all("book-contents-entry")[1] as HTMLElement);
    const see = all("book-see");
    expect(see.map((link) => link.dataset["entry"])).toEqual(["fire.watch", "fire.risk", "treasury.rings"]);
    click(see[2] as HTMLElement);
    expect(book().dataset["section"]).toBe("treasury");
    expect(bookPlace.value).toEqual({ section: "treasury", entry: "treasury.rings" });
    // The book was open already: it is not built again and the shell is not told twice.
    expect(calls).toEqual(["book", "setOpen true"]);
  });

  it("a Herald card about fire or the treasury has the link, a card that needs no explaining has none", () => {
    mount();
    const cards = [
      heraldLine({ id: 1 }),
      heraldLine({ id: 2, topic: "fundsDebt", textKey: "herald.fundsDebt", textParams: { debt: 281 }, manyKey: null, adviceKey: "herald.fundsDebt.advice", adviceParams: { limit: 2000 }, hasPlace: false }),
      heraldLine({ id: 3, topic: "arrived", severity: "info", textKey: "herald.arrived", manyKey: null, adviceKey: null, hasPlace: false }),
    ];
    // The column draws two cards at once.
    const linksOf = (drawn: typeof cards): (string | null)[] => {
      act(() => connectGuidance(shellGuidance({ herald: { cards: drawn, log: [], unread: 3 }, guide: null, letter: null, placeLabel: null })));
      return [...root.querySelectorAll<HTMLElement>('[data-testid="herald-card"]')].map((card) => card.querySelector<HTMLElement>('[data-testid="herald-book"]')?.dataset["entry"] ?? null);
    };
    expect(linksOf(cards.slice(2))).toEqual([null]);
    expect(linksOf(cards.slice(0, 2))).toEqual(["fire.watch", "treasury.rings"]);
    // The card about debt says that no income is expected in this mission (owner's decision of 2026-12-24).
    expect(root.querySelectorAll('[data-testid="herald-card"]')[1]?.textContent).toContain("город сам колец не зарабатывает");
    click(root.querySelectorAll<HTMLElement>('[data-testid="herald-book"]')[1] as HTMLElement);
    expect(book().dataset["entry"]).toBe("treasury.rings");
  });

  it("every topic of the Herald and every refusal the book explains leads to a topic of the book", () => {
    const topics = ["fire.risk", "fire.burning", "fire.rubble", "left.fire", "fundsDebt", "fundsLow", "council.rescue", "council.allowance", "council.grain", "houseDry", "houseFalling.water",
      "fell.food", "left.noWaterNoFood", "left.fell.water", "noWorkers", "storesEmpty", "stallEmpty", "storeFull", "harvestStuck", "flood.dryPlot", "harvest.none", "flood.forecast", "flood.soon"];
    expect(topics.map(heraldBookTopic)).toEqual(["watch", "watch", "watch", "watch", "treasury", "treasury", "treasury", "treasury", "food", "houses", "houses",
      "houses", "houses", "houses", "hands", "food", "food", "food", "food", "plots", "plots", "flood", "flood"]);
    expect(["arrived", "fire.out", "fire.rebuilt", "flood.came", "harvest", "harvest.first", "rose.1"].map(heraldBookTopic)).toEqual([null, null, null, null, null, null, null]);
    expect(["noRoad", "sign:noHands", "sign:noRoad", "sign:fireRisk"].map(heraldBookTopic)).toEqual(["signs", "signs", "signs", "signs"]);
    expect(["reject.building.groundwater", "ui.refuse.groundwater", "ui.refuse.cannotAfford", "reject.funds.short", "ui.refuse.plotTooSmall", "reject.road.terrain"].map(refusalBookTopic))
      .toEqual(["water", "water", "treasury", "treasury", "plots", null]);
    expect(Object.keys(BOOK_TOPICS).sort()).toEqual(["arrivals", "caravan", "fire", "flood", "food", "goals", "hands", "houses", "plots", "question", "signs", "treasury", "watch", "water"]);
    expect(["council.question.asked", "council.question.met", "council.question.missed"].map(heraldBookTopic)).toEqual(["question", "question", "question"]);
    expect(["caravan.here", "caravan.traded", "caravan.left"].map(heraldBookTopic)).toEqual(["caravan", "caravan", "caravan"]);
  });
});

describe("a refusal and the book", () => {
  it("a refusal the book explains says where to press, and the '?' button then opens at that entry, once and not for ever", () => {
    mount();
    act(() => bridge.set({ refusal: { id: 1, reasonKey: "reject.building.groundwater", x: 100, y: 100 } }));
    expect(find("refusal-message").textContent).toContain("Кнопка «?» или клавиша H: как это устроено.");
    expect(refusedTopic()).toBe("water");
    act(() => bridge.set({ refusal: null }));
    nowMs += 5000;
    click("book-button");
    expect(book().dataset["entry"]).toBe("buildings.well");
    click("book-close");
    // The memory is spent: the next press opens the contents.
    click("book-button");
    expect(book().dataset["page"]).toBe("contents");
    click("book-close");
    // And a refusal long gone is forgotten.
    act(() => bridge.set({ refusal: { id: 2, reasonKey: "ui.refuse.cannotAfford", reasonParams: { missing: 40 }, x: 100, y: 100 } }));
    act(() => bridge.set({ refusal: null }));
    nowMs += 60_000;
    expect(refusedTopic()).toBeNull();
    click("book-button");
    expect(book().dataset["page"]).toBe("contents");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("a refusal that says all there is to say has no note", () => {
    mount();
    act(() => bridge.set({ refusal: { id: 1, reasonKey: "reject.road.terrain", x: 100, y: 100 } }));
    expect(find("refusal-message").textContent).toBe("По этой земле дорогу не проложить.");
    expect(maybe("refusal-book-note")).toBeNull();
    expect(refusedTopic()).toBeNull();
  });
});

describe("the pages", () => {
  it("a wide window keeps the contents beside the page", () => {
    mount();
    click("book-button");
    click(all("book-section")[1] as HTMLElement);
    expect(find("book-contents")).toBeTruthy();
    expect(all("book-section")[1]?.getAttribute("aria-current")).toBe("true");
    expect(find("book-page").dataset["section"]).toBe("treasury");
    expect(maybe("book-back")).toBeNull();
  });

  it("a tall window shows one page at a time and a way back to the contents", () => {
    mount("tall");
    click("book-button");
    expect(book().dataset["page"]).toBe("contents");
    expect(maybe("book-page")).toBeNull();
    click(all("book-section")[0] as HTMLElement);
    expect(book().dataset["page"]).toBe("leaf");
    expect(maybe("book-contents")).toBeNull();
    expect(all("book-entry")).toHaveLength(2);
    expect(find("book-back").textContent).toBe("К оглавлению");
    click("book-back");
    expect(book().dataset["page"]).toBe("contents");
    expect(find("book-contents")).toBeTruthy();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("the search finds entries by any of their words and numbers, and says so when there is nothing", () => {
    mount();
    click("book-button");
    const type = (words: string): void => {
      const field = find("book-filter") as HTMLInputElement;
      act(() => {
        field.value = words;
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    type("Обход");
    expect(find("book-page").dataset["section"]).toBe("found");
    expect(all("book-entry").map((entry) => entry.dataset["entry"])).toEqual(["fire.watch"]);
    type("жалованье");
    expect(all("book-entry").map((entry) => entry.dataset["entry"])).toEqual(["treasury.rings"]);
    type("34 клетки");
    expect(all("book-entry").map((entry) => entry.dataset["entry"])).toEqual(["fire.watch"]);
    type("верблюд");
    expect(all("book-entry")).toHaveLength(0);
    expect(find("book-page").textContent).toContain("Ничего не нашлось.");
    // Escape in the field empties it first and closes the book at the second press.
    const escape = (): void => {
      act(() => {
        find("book-filter").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      });
    };
    escape();
    expect((find("book-filter") as HTMLInputElement).value).toBe("");
    expect(bookOpen()).toBe(true);
    type("обход");
    // Choosing a section ends the search.
    click(all("book-section")[0] as HTMLElement);
    expect((find("book-filter") as HTMLInputElement).value).toBe("");
    expect(find("book-page").dataset["section"]).toBe("fire");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("the key that opened the book closes it, though the game's keys rest under a dialog; in the search field it is a letter", () => {
    act(() => {
      ui = mountUi(root, bridge);
      connectRefBook({ ...shellBook(), hotkeyCode: "KeyH" });
    });
    const key = (target: EventTarget, code: string, more: KeyboardEventInit = {}): boolean => {
      const event = new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true, ...more });
      act(() => {
        target.dispatchEvent(event);
      });
      return event.defaultPrevented;
    };
    // Closed, the book hears nothing: the key is the game's.
    expect(key(document.body, "KeyH")).toBe(false);
    click("book-button");
    expect(key(find("book-filter"), "KeyH")).toBe(false);
    expect(key(document.body, "KeyH", { ctrlKey: true })).toBe(false);
    expect(key(document.body, "KeyJ")).toBe(false);
    expect(bookOpen()).toBe(true);
    expect(key(document.body, "KeyH")).toBe(true);
    expect(bookOpen()).toBe(false);
    expect(calls).toEqual(["book", "setOpen true", "setOpen false"]);
  });

  it("the second Escape in an empty search field closes the book", () => {
    mount();
    click("book-button");
    act(() => {
      find("book-filter").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(bookOpen()).toBe(false);
  });

  it("reads in English too, with nothing left in Russian and no missing key", () => {
    setLanguage("en");
    mount();
    click("book-button");
    click(all("book-section")[0] as HTMLElement);
    expect(book().textContent).toContain("A watch post sends one warden once every 16 days.");
    expect(book().textContent).not.toMatch(/[\u0400-\u04FF]/);
    expect(takeMissingKeys()).toEqual([]);
  });
});
