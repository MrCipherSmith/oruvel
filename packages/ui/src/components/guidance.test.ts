// @vitest-environment happy-dom
// Guidance on screen: Herald cards and their log, the "what next" line, the Council's
// letter, the name of the valley's entry, and what the inspector says about a house.
import { textCatalogues } from "@rc/content";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge } from "../actions";
import { connectGuidance, type GuidanceBridge, type GuidanceSample, type GuideSample, type HeraldLine, type HouseNeedsSample, type QuestionSample } from "../guidance";
import { createMockBridge, mockBuildList, mockInspector, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import { createFormatter } from "../text/format";
import * as store from "../store";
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

const EMPTY: GuidanceSample = { herald: { card: null, log: [], unread: 0, gravest: null }, guide: null, letter: null, placeLabel: null };

const HERALD = EMPTY.herald;
/** The Herald with this card, or none. */
const carded = (card: HeraldLine | null, more: Partial<GuidanceSample["herald"]> = {}): GuidanceSample => ({ ...EMPTY, herald: { ...HERALD, card, ...more } });

/** A shell's guidance that records what the interface asked for. */
function fakeGuidance(first: GuidanceSample, needs: HouseNeedsSample | null = null) {
  let listener: ((sample: GuidanceSample) => void) | null = null;
  let current = first;
  const calls: string[] = [];
  const holds: boolean[] = [];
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
    takeUpCard: (id) => calls.push(`open ${String(id)}`),
    holdCard: (held) => holds.push(held),
    showLog: (open) => calls.push(`log ${String(open)}`),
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
    setQuestionOpen(open) {
      calls.push(`question ${String(open)}`);
      if (current.question != null) push({ ...current, question: { ...current.question, open } });
    },
  };
  return { port, calls, holds, push };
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

describe("the Herald's card", () => {
  const card = (): HTMLElement => find('[data-testid="herald-card"]');
  const text = (): string | null | undefined => card().querySelector('[data-value="text"]')?.textContent;

  it("shows what happened, why, and a way to the place; it can be closed", () => {
    const guidance = fakeGuidance(carded(line()));
    mount(guidance.port);
    expect(card().dataset["severity"]).toBe("warning");
    expect(text()).toBe("Семья ушла из долины: в её доме не было ни воды, ни еды.");
    expect(card().querySelector('[data-value="advice"]')?.textContent).toBe("Людям хватит одного из двух. Быстрее всего помочь водой: выройте колодец не дальше 5 клеток от домов.");
    // Severity is said in words too, not by colour alone.
    expect(card().querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("Предупреждение");
    click('[data-testid="herald-show"]');
    click('[data-testid="herald-dismiss"]');
    expect(guidance.calls).toEqual(["show 1", "dismiss 1"]);
  });

  it("writes merged repeats as one sentence with the count, or beside it; no \"show me\" without a place", () => {
    const guidance = fakeGuidance(carded(line({ count: 3 })));
    mount(guidance.port);
    expect(text()).toBe("3 семьи ушли из долины: в домах не было ни воды, ни еды.");
    guidance.push(carded(line({ id: 2, topic: "noRoad", severity: "notice", textKey: "herald.noRoad", textParams: { building: { key: "building.granary.name" } }, manyKey: null, count: 2, adviceKey: null, hasPlace: false })));
    expect(text()).toBe("Житница: рядом нет дороги, постройка не работает. Случаев: 2");
    expect(root.querySelector('[data-testid="herald-show"]')).toBeNull();
  });

  it("D-3: about a state it says how many are in it now, not how many 'cases' there were; over, it says that and leads nowhere", () => {
    const state = (count: number, more: Partial<HeraldLine> = {}): HeraldLine => line({ id: 3, topic: "noRoad", textKey: "herald.noRoad", textParams: { building: { key: "building.granary.name" } }, manyKey: null, count, adviceKey: "herald.noRoad.advice", standing: true, ...more });
    const guidance = fakeGuidance(carded(state(2)));
    mount(guidance.port);
    expect(text()).toBe("Житница: рядом нет дороги, постройка не работает. Сейчас таких: 2");
    guidance.push(carded(state(1)));
    expect(text()).toBe("Житница: рядом нет дороги, постройка не работает.");
    guidance.push(carded(state(1, { over: true })));
    expect(card().querySelector('[data-value="over"]')?.textContent).toBe("Уже закончилось.");
    for (const gone of ['[data-value="advice"]', '[data-testid="herald-show"]']) expect(card().querySelector(gone)).toBeNull();
  });

  it("counts what came with it, and that count opens the log; with the log open there is no card", () => {
    const guidance = fakeGuidance(carded(line({ more: 3 }), { unread: 3 }));
    mount(guidance.port);
    const more = find('[data-testid="herald-card-more"]');
    expect(more.textContent).toBe("Ещё: 3");
    click('[data-testid="herald-card-more"]');
    expect(guidance.calls).toEqual(["log true"]);
    expect(root.querySelector('[data-testid="herald-card"]')).toBeNull();
    expect(root.querySelector('[data-testid="herald-log"]')).not.toBeNull();
  });

  it("is held by a pointer that moved onto it, by a finger, by a window over the game, and let go again; not by a hand that builds there", () => {
    const guidance = fakeGuidance(carded(line()));
    mount(guidance.port);
    card().getBoundingClientRect = () => new DOMRect(10, 500, 300, 100);
    const point = (type: string, x: number, pointerType = "mouse"): void => {
      act(() => {
        const event = new Event(type, { bubbles: true });
        Object.assign(event, { clientX: x, clientY: 550, pointerType });
        document.body.dispatchEvent(event);
      });
    };
    point("pointermove", 100);
    point("pointermove", 120);
    point("pointermove", 400);
    expect(guidance.holds).toEqual([true, false]);
    point("pointerdown", 100, "touch");
    point("pointerup", 100, "touch");
    expect(guidance.holds.slice(2)).toEqual([true, false]);
    act(() => bridge.set({ tool: { choice: { kind: "building", id: "well" } } }));
    point("pointermove", 100);
    expect(guidance.holds).toHaveLength(4);
    act(() => bridge.set({ tool: null }));
    expect(guidance.holds.at(-1)).toBe(true);
    point("pointermove", 400);
    guidance.push({ ...carded(line()), letter: { open: true, titleKey: "ui.menu.title", townKey: "ui.menu.title", bodyKey: "ui.menu.title", goals: [] } });
    expect(guidance.holds.at(-1)).toBe(true);
    // The next card is another: a pointer that lies where it appears does not hold it.
    guidance.push(carded(line()));
    point("pointermove", 100);
    guidance.push(carded(line({ id: 2 })));
    expect(guidance.holds.at(-1)).toBe(false);
  });

  it("says news once, politely, and what the town can be lost by at once", () => {
    const guidance = fakeGuidance(EMPTY);
    mount(guidance.port);
    const said = (id = "herald-announcer"): string => find(`[data-testid="${id}"]`).textContent ?? "";
    expect([find('[data-testid="herald-announcer"]').getAttribute("aria-live"), find('[data-testid="herald-alarm"]').getAttribute("aria-live")]).toEqual(["polite", "assertive"]);
    expect(said()).toBe("");
    const first = line({ news: 1 });
    guidance.push(carded(first));
    expect(said()).toBe("Предупреждение. Семья ушла из долины: в её доме не было ни воды, ни еды.");
    // Its card goes: nothing is said. A repeat that joins the card is news.
    guidance.push(carded(null, { log: [first], unread: 1 }));
    expect(said()).toBe("Предупреждение. Семья ушла из долины: в её доме не было ни воды, ни еды.");
    guidance.push(carded({ ...first, count: 2, news: 3 }));
    expect(said()).toBe("Предупреждение. 2 семьи ушли из долины: в домах не было ни воды, ни еды.");
    const famine = line({ id: 5, topic: "storesEmpty", textKey: "herald.storesEmpty", manyKey: null, adviceKey: null, news: 4, pressing: true, open: true });
    guidance.push(carded(famine));
    expect([said(), said("herald-alarm")]).toEqual(["", "Предупреждение. Еда в житницах кончилась."]);
    // The window changes its arrangement and the Herald is drawn anew: what is on the screen then is not news.
    act(() => {
      windowClass.value = "tall";
    });
    expect([said(), said("herald-alarm")]).toEqual(["", ""]);
    expect(all('[data-testid="news-line"]')).toHaveLength(1);
    act(() => {
      windowClass.value = "full";
    });
  });
});

describe("the bell and the log", () => {
  const dry = line({ id: 3, topic: "houseDry", textKey: "herald.houseDry", textParams: { months: { key: "guide.span.months", count: 3 } }, manyKey: "herald.houseDry.many", count: 2, standing: true, open: true, news: 3 });
  const full = line({ id: 4, topic: "storeFull", severity: "notice", textKey: "herald.storeFull", textParams: { building: { key: "building.granary.name" } }, manyKey: null, standing: true, open: true, news: 9 });
  const came = line({ id: 2, topic: "arrived", severity: "info", textKey: "herald.arrived", manyKey: "herald.arrived.many", adviceKey: null, day: 2, news: 5 });

  it("counts what was not looked at, and shows the gravest open matter by a shape, in words for a screen reader too", () => {
    const guidance = fakeGuidance(carded(null, { unread: 2, gravest: "warning" }));
    mount(guidance.port);
    const bell = (): HTMLElement => find('[data-testid="herald-bell"]');
    expect(bell().querySelector('[data-value="count"]')?.textContent).toBe("2");
    expect(bell().getAttribute("aria-label")).toBe("Вести. 2 новые вести. В городе что-то не так");
    const shape = (): string | undefined => bell().querySelector('[data-value="gravest"]')?.innerHTML;
    const triangle = shape();
    guidance.push(carded(null, { unread: 120, gravest: "notice" }));
    expect([bell().dataset["gravest"], shape() === triangle, bell().querySelector('[data-value="count"]')?.textContent]).toEqual(["notice", false, "99+"]);
    guidance.push(carded(null, { gravest: "danger" }));
    expect([bell().dataset["gravest"], bell().getAttribute("aria-label")]).toEqual(["danger", "Вести. Городу грозит беда"]);
    guidance.push(EMPTY);
    expect([bell().dataset["gravest"], bell().querySelector('[data-value="gravest"]'), bell().getAttribute("aria-label")]).toEqual(["none", null, "Вести"]);
  });

  it("opens the log: what goes on first, the gravest at the top, and under it what has passed; an ended matter changes its place", () => {
    const guidance = fakeGuidance(carded(null, { log: [full, came, dry], unread: 2 }));
    mount(guidance.port);
    click('[data-testid="herald-bell"]');
    expect(guidance.calls).toEqual(["log true"]);
    const topics = (part: string): (string | undefined)[] => all(`[data-testid="${part}"] [data-testid="herald-line"]`).map((entry) => entry.dataset["topic"]);
    expect([topics("herald-now"), topics("herald-before")]).toEqual([["houseDry", "storeFull"], ["arrived"]]);
    expect(find('[data-testid="herald-now"]').textContent).toContain("День 9 · Стебель · год 1");
    expect(find('[data-testid="herald-now"]').textContent).toContain("2 дома без воды и еды");
    click('[data-testid="herald-line-show"]');
    expect(guidance.calls).toEqual(["log true", "show 3"]);

    guidance.push(carded(null, { log: [{ ...full, open: false, over: true }, came, { ...dry, open: false, over: true }] }));
    expect([topics("herald-now"), topics("herald-before")]).toEqual([[], ["storeFull", "arrived", "houseDry"]]);
    expect(find('[data-testid="herald-log"]').textContent).toContain("Незакрытых дел нет");
    expect(all('[data-testid="herald-log"] [data-value="over"]')).toHaveLength(2);

    // Escape closes the log before anything else.
    act(() => {
      expect(ui?.closeTopLayer()).toBe(true);
    });
    expect(root.querySelector('[data-testid="herald-log"]')).toBeNull();
    expect(guidance.calls.at(-1)).toBe("log false");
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

  it("says it for fingers once a finger has pressed", () => {
    const guidance = fakeGuidance({ ...EMPTY, guide: { ...GUIDE, hintKey: "guide.hint.moveView" } });
    mount(guidance.port);
    act(() => {
      store.pointerKind.value = "touch";
    });
    const words = find('[data-testid="guide"] [data-value="hint"]').textContent;
    expect(words).toContain("пальцем");
    expect(words).not.toContain("W, A, S, D");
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

describe("the Council's question of the year (D_council_question)", () => {
  const asked: QuestionSample = {
    taken: false, open: false, kind: "stock", picture: null, bodyKey: "question.body.stock",
    whatKey: "goal.stock.label.food", whatParams: { good: { key: "good.barley.name" } },
    current: 33, target: 160, fed: { percent: 86, needed: 60 }, holds: false, whenKey: "question.when.last", monthKey: "calendar.month.dust",
    daysLeft: 240, daysToAnswer: 24, rings: 120,
  };
  const taken: QuestionSample = { ...asked, taken: true, daysToAnswer: 0, daysLeft: 31, current: 142 };
  const card = line({ topic: "council.question.asked", severity: "notice", textKey: "herald.question.asked", manyKey: null, adviceKey: "herald.question.asked.advice", adviceParams: { days: { key: "guide.span.days", count: 24 } }, hasPlace: false });

  it("never opens by itself: a small tile and a card wait, and either opens the letter", () => {
    const guidance = fakeGuidance({ ...EMPTY, herald: { ...HERALD, card, log: [card] }, question: asked });
    mount(guidance.port);
    expect(root.querySelector('[data-testid="question-letter"]')).toBeNull();
    const tile = find('[data-testid="question-tile"]');
    expect([tile.dataset["state"], tile.textContent, tile.getAttribute("aria-label")]).toEqual(["asked", "24", "Просьба Совета ждёт ответа: 24 дня. Открыть письмо"]);
    const read = find(`[data-testid="herald-card"] button[data-testid$="-question"]`);
    act(() => read.click());
    expect(find('[data-testid="question-letter"]')).toBeDefined();
    click('[data-testid="question-later"]');
    expect(root.querySelector('[data-testid="question-letter"]')).toBeNull();
    click('[data-testid="question-tile"]');
    expect(guidance.calls).toEqual(["question true", "dismiss 1", "question false", "question true"]);
  });

  it("says what is asked, by when, what it brings, how much there is now, and that a no costs nothing", () => {
    const guidance = fakeGuidance({ ...EMPTY, question: { ...asked, open: true } });
    mount(guidance.port);
    const sheet = find('[data-testid="question-letter"]');
    // One place at a time: the tile goes while the letter lies open.
    expect(root.querySelector('[data-testid="question-tile"]')).toBeNull();
    expect(all('[data-testid="question-letter"] [data-fact]').map((fact) => fact.textContent)).toEqual([
      "33/ 160есть и просят", "86 / 60 %с едой дома", "240 днейдо срока", "+120если получится",
    ]);
    expect(sheet.querySelector('[data-value="what"]')?.textContent).toBe("В житницах: Ячмень");
    expect(sheet.querySelector('[data-value="when"]')?.textContent).toContain("Пыльник");
    expect(sheet.querySelector('[data-value="free"]')?.textContent).toContain("Отказ ничего не стоит");
    // Neither answer is given by a stray key: the letter itself has the focus.
    expect(document.activeElement).toBe(sheet);
    expect(all('[data-testid="question-letter"] footer button, [data-testid="question-decline"], [data-testid="question-take"]').map((button) => button.textContent)).toEqual(["Отказаться", "Взяться"]);
    act(() => {
      expect(ui?.closeTopLayer()).toBe(true);
    });
    expect(root.querySelector('[data-testid="question-letter"]')).toBeNull();
    expect(bridge.commands.filter((command) => command.kind === "answerQuestion")).toEqual([]);
  });

  it("sends the answer and puts the letter away", () => {
    for (const [button, take] of [["question-take", true], ["question-decline", false]] as const) {
      const guidance = fakeGuidance({ ...EMPTY, question: { ...asked, open: true } });
      mount(guidance.port);
      click(`[data-testid="${button}"]`);
      expect(bridge.commands.at(-1)).toEqual({ kind: "answerQuestion", take });
      expect(guidance.calls).toEqual(["question false"]);
      act(() => ui?.unmount());
    }
  });

  it("taken on, it is a sign, so much of so much and the days left; the words come at a press and go with the question", () => {
    const guidance = fakeGuidance({ ...EMPTY, question: taken });
    mount(guidance.port);
    const tile = find('[data-testid="question-tile"]');
    expect([tile.dataset["state"], tile.dataset["holds"], tile.textContent]).toEqual(["taken", "no", "142/ 16031"]);
    expect(tile.getAttribute("aria-label")).toBe("Просьба Совета. В житницах: Ячмень. Сейчас 142, просят 160. До срока: 31 день");
    expect(root.querySelector('[data-testid="question-words"]')).toBeNull();
    click('[data-testid="question-tile"]');
    expect(find('[data-testid="question-words"]').textContent).toContain("Кольца от Совета, если получится: 120");
    guidance.push({ ...EMPTY, question: { ...taken, current: 170, holds: true } });
    expect(find('[data-testid="question-tile"]').dataset["holds"]).toBe("yes");
    expect(find('[data-testid="question-words"]').textContent).toContain("Осталось удержать до срока");
    guidance.push({ ...EMPTY, question: { ...taken, current: 170, fed: { percent: 40, needed: 60 } } });
    expect(find('[data-testid="question-words"]').textContent).toContain("нечего есть дома");
    guidance.push(EMPTY);
    expect(root.querySelector('[data-testid="question"]')).toBeNull();
  });

  it("has a sign for every kind, and the good's picture where the kit has one", () => {
    for (const kind of ["stock", "fed", "watered", "growth", "calm"] as const) {
      const guidance = fakeGuidance({ ...EMPTY, question: { ...taken, kind, fed: null, picture: kind === "stock" ? "barley.png" : null } });
      mount(guidance.port);
      expect(find('[data-testid="question-tile"] [data-icon]').dataset["icon"]).toBe(kind === "stock" ? "picture" : kind);
      expect(find('[data-testid="question-tile"] [data-icon]').firstElementChild).not.toBeNull();
      act(() => ui?.unmount());
    }
  });

  it("stands in the arrangement of the panels in every window, and its letter waits for the Council's first one", () => {
    for (const mark of ["low", "tall", null] as const) {
      if (mark === null) document.documentElement.removeAttribute("data-rc-window");
      else document.documentElement.setAttribute("data-rc-window", mark);
      const guidance = fakeGuidance({ ...EMPTY, question: taken });
      mount(guidance.port);
      expect(all('[data-testid="question-tile"]').length, String(mark)).toBe(1);
      act(() => ui?.unmount());
    }
    const letter = { open: true, titleKey: "mission.m01_first_furrow.title", townKey: "mission.m01_first_furrow.town", bodyKey: "mission.m01_first_furrow.letter", bodyParams: { residents: 150, stock: 60 }, goals: [] };
    const guidance = fakeGuidance({ ...EMPTY, letter, question: { ...asked, open: true } });
    mount(guidance.port);
    expect(root.querySelector('[data-testid="question-letter"]')).toBeNull();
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
