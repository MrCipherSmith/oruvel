// @vitest-environment happy-dom
// Guidance on screen: Herald cards and their log, the "what next" line, the Council's
// letter, the name of the valley's entry, and what the inspector says about a house.
import { textCatalogues } from "@rc/content";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge } from "../actions";
import { connectGuidance, type GuidanceBridge, type GuidanceSample, type GuideSample, type HeraldLine, type HouseNeedsSample } from "../guidance";
import { createMockBridge, mockBuildList, mockInspector, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import { createFormatter } from "../text/format";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { windowClass } from "../windowClass";

const calendar = shippedCalendar();
let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;

const all = (selector: string): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(selector)];
const find = (selector: string): HTMLElement => {
  const element = root.querySelector<HTMLElement>(selector);
  if (element === null) throw new Error(`nothing matches ${selector}`);
  return element;
};
const click = (selector: string): void => {
  act(() => {
    find(selector).click();
  });
};

const line = (over: Partial<HeraldLine> = {}): HeraldLine => ({
  id: 1, topic: "left.noWaterNoFood", severity: "warning", textKey: "herald.left.noWaterNoFood", manyKey: "herald.left.noWaterNoFood.many", count: 1,
  adviceKey: "herald.advice.noWaterNoFood", adviceParams: { reach: { key: "guide.span.tiles", count: 5 } }, hasPlace: true,
  year: 1, monthKey: "calendar.month.stalk", day: 9, ...over,
});

const GUIDE: GuideSample = {
  steps: [
    { id: "road", nameKey: "guide.step.road.name", done: true },
    { id: "lots", nameKey: "guide.step.lots.name", done: true },
    { id: "well", nameKey: "guide.step.well.name", done: false },
    { id: "plot", nameKey: "guide.step.plot.name", done: false },
  ],
  current: "well", lineKey: "guide.step.well", lineParams: { reach: { key: "guide.span.tiles", count: 5 } }, category: "water_food", dismissed: false,
};

const EMPTY: GuidanceSample = { herald: { cards: [], log: [], unread: 0 }, guide: null, letter: null, placeLabel: null };

/** A shell's guidance that records what the interface asked for. */
function fakeGuidance(first: GuidanceSample, needs: HouseNeedsSample | null = null) {
  let listener: ((sample: GuidanceSample) => void) | null = null;
  let current = first;
  const calls: string[] = [];
  const push = (sample: GuidanceSample): void => {
    current = sample;
    act(() => listener?.(sample));
  };
  const port: GuidanceBridge = {
    subscribe(next) {
      listener = next;
      next(current);
      return () => {
        listener = null;
      };
    },
    houseNeeds: () => needs,
    showLine: (id) => calls.push(`show ${String(id)}`),
    dismissCard: (id) => calls.push(`dismiss ${String(id)}`),
    setCardFolded: (id, folded) => calls.push(`${folded ? "fold" : "open"} ${String(id)}`),
    markLogRead: () => calls.push("read"),
    setGuideDismissed(dismissed) {
      calls.push(`guide ${String(dismissed)}`);
      if (current.guide !== null) push({ ...current, guide: { ...current.guide, dismissed } });
    },
    closeTownLetter: () => calls.push("closeTownLetter"),
    showTownLack: (id) => calls.push(`showTownLack ${id}`),
    setLetterOpen(open) {
      calls.push(`letter ${String(open)}`);
      if (current.letter !== null) push({ ...current, letter: { ...current.letter, open } });
    },
  };
  return { port, calls, push };
}

const mount = (guidance: GuidanceBridge): void => {
  act(() => {
    ui = mountUi(root, bridge);
    connectGuidance(guidance);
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
  // Every text on screen came from the catalogue.
  expect(takeMissingKeys()).toEqual([]);
});

describe("counted nouns as text parameters", () => {
  it("puts a noun in the form its number asks for, in both languages", () => {
    const ru = createFormatter("ru", textCatalogues.ru);
    const en = createFormatter("en", textCatalogues.en);
    const months = (count: number) => ({ months: { key: "guide.span.months", count } });
    expect(ru.t("herald.houseDry", months(3))).toBe("В доме нет ни воды, ни еды. Через 3 месяца люди уйдут.");
    expect(ru.t("herald.houseDry", months(1))).toContain("Через 1 месяц люди");
    expect(ru.t("herald.houseDry", months(5))).toContain("Через 5 месяцев люди");
    expect(en.t("herald.houseDry", months(1))).toContain("In 1 month its");
    expect(en.t("herald.houseDry", months(3))).toContain("In 3 months its");
    expect(ru.t("guide.step.well", { reach: { key: "guide.span.tiles", count: 5 } })).toContain("не дальше 5 клеток от домов");
  });
});

describe("Herald cards", () => {
  it("shows what happened, why, and a way to the place; the warning can be dismissed", () => {
    const guidance = fakeGuidance({ ...EMPTY, herald: { cards: [line()], log: [line()], unread: 1 } });
    mount(guidance.port);
    const card = find('[data-testid="herald-card"]');
    expect(card.dataset["severity"]).toBe("warning");
    expect(card.querySelector('[data-value="text"]')?.textContent).toBe("Семья ушла из долины: в её доме не было ни воды, ни еды.");
    expect(card.querySelector('[data-value="advice"]')?.textContent).toBe("Людям хватит одного из двух. Быстрее всего помочь водой: выройте колодец не дальше 5 клеток от домов.");
    // Severity is said in words too, not by colour alone.
    expect(card.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("Предупреждение");
    click('[data-testid="herald-show"]');
    click('[data-testid="herald-dismiss"]');
    expect(guidance.calls).toEqual(["show 1", "dismiss 1"]);
  });

  it("writes merged repeats as one sentence with the count", () => {
    const guidance = fakeGuidance({ ...EMPTY, herald: { cards: [line({ count: 3 }), line({ id: 2, topic: "noRoad", severity: "notice", textKey: "herald.noRoad", textParams: { building: { key: "building.granary.name" } }, manyKey: null, count: 2, adviceKey: null, hasPlace: false })], log: [], unread: 3 } });
    mount(guidance.port);
    const cards = all('[data-testid="herald-card"]');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.querySelector('[data-value="text"]')?.textContent).toBe("3 семьи ушли из долины: в домах не было ни воды, ни еды.");
    // A message without a countable form shows its count beside the sentence, and no "show me" without a place.
    expect(cards[1]?.querySelector('[data-value="text"]')?.textContent).toBe("Житница: рядом нет дороги, постройка не работает. Случаев: 2");
    expect(cards[1]?.querySelector('[data-testid="herald-show"]')).toBeNull();
  });

  it("D-3: a card about a state says how many are in it now, not how many 'cases' there were", () => {
    const state = (count: number): HeraldLine => line({ id: 3, topic: "noRoad", severity: "warning", textKey: "herald.noRoad", textParams: { building: { key: "building.granary.name" } }, manyKey: null, count, adviceKey: "herald.noRoad.advice", standing: true });
    const guidance = fakeGuidance({ ...EMPTY, herald: { cards: [state(2), line({ id: 4, topic: "houseDry", textKey: "herald.houseDry", textParams: { months: { key: "guide.span.months", count: 3 } }, manyKey: "herald.houseDry.many", count: 2, standing: true })], log: [], unread: 2 } });
    mount(guidance.port);
    const cards = all('[data-testid="herald-card"]');
    expect(cards[0]?.querySelector('[data-value="text"]')?.textContent).toBe("Житница: рядом нет дороги, постройка не работает. Сейчас таких: 2");
    expect(cards[1]?.querySelector('[data-value="text"]')?.textContent).toBe("2 дома без воды и еды. Люди скоро уйдут.");
    // One left: the plain sentence, without a count.
    guidance.push({ ...EMPTY, herald: { cards: [state(1)], log: [], unread: 1 } });
    expect(find('[data-testid="herald-card"] [data-value="text"]').textContent).toBe("Житница: рядом нет дороги, постройка не работает.");
  });

  it("counts unread warnings on the Bell and opens the log, which marks them read", () => {
    const log = [line({ id: 3, count: 2 }), line({ id: 2, topic: "arrived", severity: "info", textKey: "herald.arrived", manyKey: "herald.arrived.many", adviceKey: null, day: 2 })];
    const guidance = fakeGuidance({ ...EMPTY, herald: { cards: [], log, unread: 2 } });
    mount(guidance.port);
    const bell = find('[data-testid="herald-bell"]');
    expect(bell.textContent).toBe("2");
    expect(bell.getAttribute("aria-label")).toBe("2 непрочитанных предупреждения");
    expect(root.querySelector('[data-testid="herald-log"]')).toBeNull();

    click('[data-testid="herald-bell"]');
    expect(guidance.calls).toEqual(["read"]);
    const lines = all('[data-testid="herald-line"]');
    expect(lines.map((entry) => entry.dataset["topic"])).toEqual(["left.noWaterNoFood", "arrived"]);
    expect(lines[0]?.textContent).toContain("День 9 · Стебель · год 1");
    expect(lines[0]?.textContent).toContain("2 семьи ушли из долины");
    click('[data-testid="herald-line-show"]');
    expect(guidance.calls).toEqual(["read", "show 3"]);

    // Escape closes the log before anything else.
    act(() => {
      expect(ui?.closeTopLayer()).toBe(true);
    });
    expect(root.querySelector('[data-testid="herald-log"]')).toBeNull();
  });

  it("draws a folded card as a chip: its sign, a few words and its count; a press opens it, the card's button folds it", () => {
    const dry = line({ id: 4, topic: "houseDry", textKey: "herald.houseDry", textParams: { months: { key: "guide.span.months", count: 3 } }, manyKey: "herald.houseDry.many", count: 2, standing: true });
    const noRoad = line({ id: 5, topic: "noRoad", severity: "notice", textKey: "herald.noRoad", textParams: { building: { key: "building.granary.name" } }, manyKey: null, count: 3, adviceKey: null, standing: true, fresh: true });
    const guidance = fakeGuidance({ ...EMPTY, herald: { cards: [line()], chips: [dry, noRoad], log: [], unread: 1 } });
    mount(guidance.port);
    expect(all('[data-testid="herald-card"]')).toHaveLength(1);
    const chips = all('[data-testid="herald-chip"]');
    expect(chips.map((chip) => chip.dataset["topic"])).toEqual(["houseDry", "noRoad"]);
    // A few words on the chip; the whole sentence, with the kind of message, is its name and its hover text.
    expect(chips[0]?.querySelector('[data-value="words"]')?.textContent).toBe("2 дома без воды и еды…");
    expect(chips[0]?.title).toBe("2 дома без воды и еды. Люди скоро уйдут.");
    expect(chips[0]?.getAttribute("aria-label")).toBe("Развернуть: Предупреждение. 2 дома без воды и еды. Люди скоро уйдут.");
    expect(chips[0]?.querySelector('[data-value="count"]')).toBeNull();
    expect(chips[0]?.dataset["fresh"]).toBe("no");
    // A sentence that does not hold its count: the number stands beside the words; news that joined a folded card is marked by a word.
    expect(chips[1]?.querySelector('[data-value="words"]')?.textContent).toBe("Житница: рядом нет дороги…");
    expect(chips[1]?.querySelector('[data-value="count"]')?.textContent).toBe("3");
    expect(chips[1]?.querySelector('[data-value="fresh"]')?.textContent).toBe("новое");
    expect(chips[1]?.title).toBe("Житница: рядом нет дороги, постройка не работает. Сейчас таких: 3");
    act(() => chips[1]?.click());
    click('[data-testid="herald-fold"]');
    expect(guidance.calls).toEqual(["open 5", "fold 1"]);
    expect(find('[data-testid="herald-fold"]').getAttribute("aria-label")).toBe("Свернуть");
    expect(find('[data-testid="herald-dismiss"]').getAttribute("aria-label")).toBe("Убрать в журнал");
  });

  it("one control folds every open card, or opens the folded ones; with nothing on the screen it is not there", () => {
    const guidance = fakeGuidance({ ...EMPTY, herald: { cards: [line()], chips: [line({ id: 2, topic: "storesEmpty" })], log: [], unread: 0 } });
    mount(guidance.port);
    const control = (): HTMLElement => find('[data-testid="herald-fold-all"]');
    expect(control().dataset["does"]).toBe("fold");
    expect(control().getAttribute("aria-label")).toBe("Свернуть все вести");
    click('[data-testid="herald-fold-all"]');
    guidance.push({ ...EMPTY, herald: { cards: [], chips: [line({ id: 2, topic: "storesEmpty" }), line()], log: [], unread: 0 } });
    expect(control().dataset["does"]).toBe("open");
    expect(control().getAttribute("aria-label")).toBe("Развернуть свёрнутые вести");
    click('[data-testid="herald-fold-all"]');
    expect(guidance.calls).toEqual(["fold all", "open all"]);
    guidance.push(EMPTY);
    expect(root.querySelector('[data-testid="herald-chips"]')).toBeNull();
    expect(root.querySelector('[data-testid="herald-fold-all"]')).toBeNull();
  });

  it("a low and a tall window draw one card, two chips, and a chip that counts the rest and opens the log", () => {
    const many = [2, 3, 4, 5].map((id) => line({ id, topic: `t${String(id)}` }));
    for (const mark of ["low", "tall"] as const) {
      const guidance = fakeGuidance({ ...EMPTY, herald: { cards: [line(), line({ id: 9, topic: "newest" })], chips: many, log: [], unread: 0 } });
      mount(guidance.port);
      act(() => {
        windowClass.value = mark;
      });
      expect(all('[data-testid="herald-card"]').map((card) => card.dataset["topic"])).toEqual(["newest"]);
      expect(all('[data-testid="herald-chip"]').map((chip) => chip.dataset["topic"])).toEqual(["t4", "t5"]);
      // The open card that has no room and two chips are behind the "more" chip.
      const more = find('[data-testid="herald-chips-more"]');
      expect(more.textContent).toBe("Ещё: 3");
      expect(more.title).toBe("Ещё свёрнутых вестей: 3. Все они есть в журнале Вестника.");
      act(() => more.click());
      expect(root.querySelector('[data-testid="herald-log"]')).not.toBeNull();
      expect(guidance.calls).toEqual(["read"]);
      act(() => {
        ui?.closeTopLayer();
        ui?.unmount();
      });
      ui = null;
    }
  });

  it("says news once: when a message comes or joins a line, not when a card is folded or opened again", () => {
    const first = line({ news: 1 });
    const guidance = fakeGuidance(EMPTY);
    mount(guidance.port);
    const said = (): string => find('[data-testid="herald-announcer"]').textContent ?? "";
    // The list of cards is no live region; one hidden line is.
    expect(find('[data-testid="herald-cards"]').getAttribute("aria-live")).toBeNull();
    expect(find('[data-testid="herald-announcer"]').getAttribute("aria-live")).toBe("polite");
    expect(said()).toBe("");
    guidance.push({ ...EMPTY, herald: { cards: [first], log: [], unread: 0 } });
    expect(said()).toBe("Предупреждение. Семья ушла из долины: в её доме не было ни воды, ни еды.");
    const second = line({ id: 2, topic: "storesEmpty", textKey: "herald.storesEmpty", manyKey: null, adviceKey: null, news: 2 });
    guidance.push({ ...EMPTY, herald: { cards: [first, second], log: [], unread: 0 } });
    expect(said()).toBe("Предупреждение. Еда в житницах кончилась.");
    // Folded, opened again, moved: the same stamp, nothing is said anew.
    const before = find('[data-testid="herald-announcer"]').firstChild;
    guidance.push({ ...EMPTY, herald: { cards: [first], chips: [second], log: [], unread: 0 } });
    guidance.push({ ...EMPTY, herald: { cards: [first, second], log: [], unread: 0 } });
    expect(said()).toBe("Предупреждение. Еда в житницах кончилась.");
    expect(find('[data-testid="herald-announcer"]').firstChild).toBe(before);
    // A repeat joins the folded line: that is news, and it is said although the card stays folded.
    guidance.push({ ...EMPTY, herald: { cards: [second], chips: [{ ...first, count: 2, news: 3, fresh: true }], log: [], unread: 1 } });
    expect(said()).toBe("Предупреждение. 2 семьи ушли из долины: в домах не было ни воды, ни еды.");
    // The window changes its arrangement and the Herald is drawn anew: what is on the screen then is not news.
    const announcer = find('[data-testid="herald-announcer"]');
    act(() => {
      windowClass.value = "tall";
    });
    expect(find('[data-testid="herald-announcer"]')).not.toBe(announcer);
    expect(said()).toBe("");
    expect(all('[data-testid="herald-card"]')).toHaveLength(1);
    act(() => {
      windowClass.value = "full";
    });
    expect(said()).toBe("");
  });

  it("says so when the log is empty", () => {
    const guidance = fakeGuidance(EMPTY);
    mount(guidance.port);
    click('[data-testid="herald-bell"]');
    expect(find('[data-testid="herald-log"]').textContent).toContain("Пока тихо.");
    click('[data-testid="herald-log-close"]');
    expect(root.querySelector('[data-testid="herald-log"]')).toBeNull();
  });
});

describe("the guide", () => {
  it("shows one line, a mark per step, and opens the dock category it speaks of", () => {
    const guidance = fakeGuidance({ ...EMPTY, guide: GUIDE });
    mount(guidance.port);
    const guide = find('[data-testid="guide"]');
    expect(guide.dataset["step"]).toBe("well");
    expect(guide.querySelector('[data-value="line"]')?.textContent).toBe("Выройте колодец не дальше 5 клеток от домов. Без воды и еды люди уходят.");
    expect(all("[data-step][data-done]").map((step) => `${step.dataset["step"] ?? ""}:${step.dataset["done"] ?? ""}:${step.dataset["current"] ?? ""}`)).toEqual([
      "road:yes:no", "lots:yes:no", "well:no:yes", "plot:no:no",
    ]);
    expect(find('[data-step="road"]').title).toBe("Дорога: сделано");
    expect(find('[data-testid="guide-open"]').title).toBe("Открыть: Вода и еда");
    click('[data-testid="guide-open"]');
    expect(ui?.openCategory()).toBe("water_food");
    // With the tray open the button has done its work.
    expect(root.querySelector('[data-testid="guide-open"]')).toBeNull();
  });

  it("says how the view is moved until the player has moved it (worst confusion 2)", () => {
    const guidance = fakeGuidance({ ...EMPTY, guide: { ...GUIDE, hintKey: "guide.hint.moveView" } });
    mount(guidance.port);
    expect(find('[data-testid="guide"] [data-value="hint"]').textContent).toContain("W, A, S, D");
    guidance.push({ ...EMPTY, guide: GUIDE });
    expect(root.querySelector('[data-testid="guide"] [data-value="hint"]')).toBeNull();
  });

  it("can be put away and called back", () => {
    const guidance = fakeGuidance({ ...EMPTY, guide: GUIDE });
    mount(guidance.port);
    click('[data-testid="guide-dismiss"]');
    expect(find('[data-testid="guide"]').dataset["state"]).toBe("away");
    expect(root.querySelector('[data-value="line"]')).toBeNull();
    click('[data-testid="guide-restore"]');
    expect(find('[data-testid="guide"]').dataset["state"]).toBe("shown");
    expect(guidance.calls).toEqual(["guide true", "guide false"]);
  });
});

describe("the guide in a low window", () => {
  // The shell marks the root element; the size alone decides (windowClass.ts).
  beforeEach(() => document.documentElement.setAttribute("data-rc-window", "low"));
  afterEach(() => document.documentElement.removeAttribute("data-rc-window"));

  it("has a switch beside the dock that calls the line and puts it away, and says which it will do", () => {
    const guidance = fakeGuidance({ ...EMPTY, guide: { ...GUIDE, dismissed: true } });
    mount(guidance.port);
    const button = find('[data-testid="guide-switch"]');
    expect([button.getAttribute("aria-expanded"), button.title]).toEqual(["false", "Что дальше?"]);
    expect(root.querySelector('[data-value="line"]')).toBeNull();
    click('[data-testid="guide-switch"]');
    expect(find('[data-testid="guide"]').dataset["state"]).toBe("shown");
    expect([find('[data-testid="guide-switch"]').getAttribute("aria-expanded"), find('[data-testid="guide-switch"]').title]).toEqual(["true", "Убрать подсказку"]);
    click('[data-testid="guide-switch"]');
    expect(find('[data-testid="guide"]').dataset["state"]).toBe("away");
    expect(guidance.calls).toEqual(["guide false", "guide true"]);
  });

  it("is put away when its button opens a dock category: the tray needs the room", () => {
    const guidance = fakeGuidance({ ...EMPTY, guide: GUIDE });
    mount(guidance.port);
    click('[data-testid="guide-open"]');
    expect(ui?.openCategory()).toBe("water_food");
    expect(find('[data-testid="guide"]').dataset["state"]).toBe("away");
    expect(guidance.calls).toEqual(["guide true"]);
  });

  it("has no switch where there is no guide", () => {
    mount(fakeGuidance(EMPTY).port);
    expect(root.querySelector('[data-testid="guide-switch"]')).toBeNull();
  });
});

describe("the guide's switch in a full window", () => {
  it("leaves a category opened from the guide's line with the line still on screen", () => {
    const guidance = fakeGuidance({ ...EMPTY, guide: GUIDE });
    mount(guidance.port);
    click('[data-testid="guide-open"]');
    expect(find('[data-testid="guide"]').dataset["state"]).toBe("shown");
    expect(guidance.calls).toEqual([]);
  });
});

describe("the Council's letter", () => {
  const letter = {
    open: true, titleKey: "mission.m01_first_furrow.title", townKey: "mission.m01_first_furrow.town", bodyKey: "mission.m01_first_furrow.letter",
    bodyParams: { residents: 150, stock: 60 },
    goals: [{ labelKey: "goal.population.label", target: 150 }, { labelKey: "goal.stock.label", labelParams: { good: { key: "good.barley.name" } }, target: 60 }],
  };

  it("names the two goals, closes at its button and at Escape, and can be read again", () => {
    const guidance = fakeGuidance({ ...EMPTY, letter });
    mount(guidance.port);
    const sheet = find('[data-testid="mission-letter"]');
    expect(sheet.querySelector('[data-value="body"]')?.textContent).toContain("Письмо вяжет Тавела");
    expect(all('[data-testid="mission-letter"] [data-goal]').map((goal) => goal.textContent)).toEqual(["Жители150", "В запасе: Ячмень60"]);
    click('[data-testid="letter-begin"]');
    expect(root.querySelector('[data-testid="mission-letter"]')).toBeNull();
    click('[data-testid="letter-reopen"]');
    expect(root.querySelector('[data-testid="mission-letter"]')).not.toBeNull();
    act(() => {
      expect(ui?.closeTopLayer()).toBe(true);
    });
    expect(root.querySelector('[data-testid="mission-letter"]')).toBeNull();
    expect(guidance.calls).toEqual(["letter false", "letter true", "letter false"]);
  });

  it("reads the same in English", () => {
    const guidance = fakeGuidance({ ...EMPTY, letter });
    mount(guidance.port);
    act(() => setLanguage("en"));
    expect(find('[data-testid="mission-letter"]').textContent).toContain("Tavela ties this letter");
    expect(find('[data-testid="letter-begin"]').textContent).toBe("To work");
  });
});

describe("the valley's entry", () => {
  it("is named at the pointer", () => {
    const guidance = fakeGuidance({ ...EMPTY, placeLabel: { x: 120, y: 80, nameKey: "guide.entry.name", noteKey: "guide.entry.note" } });
    mount(guidance.port);
    expect(find('[data-testid="place-label"]').textContent).toBe("Вход в долинуОтсюда приходят семьи. Дорога им не нужна — нужен свободный участок.");
    guidance.push(EMPTY);
    expect(root.querySelector('[data-testid="place-label"]')).toBeNull();
  });
});

describe("what a house needs, in the inspector", () => {
  const needs: HouseNeedsSample = {
    state: "warning", verdictKey: "guide.house.verdict.leaving", verdictParams: { months: { key: "guide.span.months", count: 2 } },
    sinceKey: "guide.house.since.days", sinceParams: { days: { key: "guide.span.days", count: 31 } },
    lines: [
      { id: "water", labelKey: "need.water", met: false, stateKey: "guide.house.water.no", fixKey: "guide.fix.well", fixParams: { reach: { key: "guide.span.tiles", count: 5 } } },
      { id: "food", labelKey: "need.food", met: true, stateKey: "guide.house.food.yes", stateParams: { months: { key: "guide.span.months", count: 1 } }, fixKey: null },
    ],
  };

  it("says first whether people stay, since when, and what would mend each need", () => {
    const guidance = fakeGuidance(EMPTY, needs);
    mount(guidance.port);
    bridge.inspectorAnswer = () => mockInspector("house");
    act(() => {
      bridge.select?.({ kind: "building", id: 7 });
    });
    const box = find('[data-testid="house-needs"]');
    expect(box.dataset["state"]).toBe("warning");
    expect(box.querySelector('[data-value="verdict"]')?.textContent).toBe("Ни воды, ни еды. Примерно через 2 месяца люди уйдут. Так уже 31 день.");
    const lines = all('[data-testid="house-needs"] [data-need]');
    expect(lines.map((entry) => `${entry.dataset["need"] ?? ""}:${entry.dataset["met"] ?? ""}`)).toEqual(["water:no", "food:yes"]);
    expect(lines[0]?.textContent).toBe("Вода: нетВыройте колодец не дальше 5 клеток от дома.");
    expect(lines[1]?.textContent).toBe("Еда: есть, запас на 1 месяц");
    // It stands above the figures of the house.
    expect(box.nextElementSibling).toBe(find('[data-value="tier"]'));
  });

  it("is absent for what is not a house", () => {
    const guidance = fakeGuidance(EMPTY, null);
    mount(guidance.port);
    bridge.inspectorAnswer = () => mockInspector("building");
    act(() => {
      bridge.select?.({ kind: "building", id: 7 });
    });
    expect(root.querySelector('[data-testid="house-needs"]')).toBeNull();
  });
});
