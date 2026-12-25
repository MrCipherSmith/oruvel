// @vitest-environment happy-dom
// A tall window's one plate of news and the strip of the tool in hand (D_upright_one_line): what
// opens a line, what only counts on the bell, what comes through while the player builds, and
// that everything is in the log.
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge, connectTapHint } from "../actions";
import type { ToolChoice, UiBridge } from "../bridge";
import { connectGuidance, type GuidanceBridge, type GuidanceSample, type HeraldLine, type QuestionSample } from "../guidance";
import { createMockBridge, mockBuildList, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import { bookConnected } from "../refbook";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { connectVoice, type VoiceBridge, type VoiceSnapshot } from "../voice";

const calendar = shippedCalendar();
const WELL: ToolChoice = { kind: "building", id: "well" };
/** A refusal that has a page in the Almanac. */
const REFUSAL = { id: 1, reasonKey: "ui.refuse.plotTooSmall", reasonParams: { min: 2 }, x: 10, y: 10 } as const;

let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;
let calls: string[];
let push: (sample: GuidanceSample) => void;
let speak: (strip: VoiceSnapshot["strip"]) => void;

const id = (name: string): string => `[data-testid="${name}"]`;
const maybe = (selector: string): HTMLElement | null => root.querySelector<HTMLElement>(selector);
const count = (selector: string): number => root.querySelectorAll(selector).length;
const find = (selector: string): HTMLElement => {
  const element = maybe(selector);
  if (element === null) throw new Error(`nothing matches ${selector}`);
  return element;
};
const click = (selector: string): void => {
  act(() => find(selector).click());
};
const set = (patch: Parameters<MockBridge["set"]>[0]): void => {
  act(() => bridge.set(patch));
};
const escape = (): void => {
  act(() => void ui?.closeTopLayer());
};
const press = (kind: "touch" | "mouse", target: Element = document.body): void => {
  act(() => {
    const event = new Event("pointerdown", { bubbles: true });
    Object.defineProperty(event, "pointerType", { value: kind });
    target.dispatchEvent(event);
  });
};
/** Every plate of news there is; never more than one stands. */
const plates = (): number => count([id("news-line"), id("herald-card"), id("voice-strip"), id("herald-chip")].join(", "));

const line = (over: Partial<HeraldLine> = {}): HeraldLine => ({
  id: 1, topic: "left.noWaterNoFood", severity: "warning", textKey: "herald.left.noWaterNoFood", manyKey: "herald.left.noWaterNoFood.many", count: 1,
  adviceKey: "herald.advice.noWaterNoFood", adviceParams: { reach: { key: "guide.span.tiles", count: 5 } }, hasPlace: true,
  year: 1, monthKey: "calendar.month.stalk", day: 9, news: 1, ...over,
});
const ROUTINE = line({ id: 2, topic: "arrived", severity: "info", textKey: "herald.arrived", manyKey: "herald.arrived.many", adviceKey: null, news: 2 });
const FIRE = line({ id: 3, topic: "fire.burning", textKey: "herald.fire.burning", textParams: { building: { key: "building.granary.name" } }, manyKey: null, adviceKey: null, pressing: true, news: 3 });
const SAID = line({ id: 4, topic: "voice.m01.well.first", severity: "info", textKey: "voice.m01.well.first", manyKey: null, adviceKey: null, hasPlace: false, said: true, news: 4 });
const EMPTY: GuidanceSample = { herald: { cards: [], log: [], unread: 0 }, guide: null, letter: null, placeLabel: null };
/** The Herald with these cards; its log holds them and the other lines. */
const told = (cards: readonly HeraldLine[], others: readonly HeraldLine[] = []): GuidanceSample =>
  ({ ...EMPTY, herald: { cards, log: [...others, ...cards], unread: 0 } });

const mount = (mark: "tall" | "low" | null, first: GuidanceSample = EMPTY): void => {
  if (mark === null) document.documentElement.removeAttribute("data-rc-window");
  else document.documentElement.setAttribute("data-rc-window", mark);
  let listener: ((sample: GuidanceSample) => void) | null = null;
  push = (sample) => {
    act(() => listener?.(sample));
  };
  const guidance: GuidanceBridge = {
    subscribe(next) {
      listener = next;
      next(first);
      return () => {
        listener = null;
      };
    },
    houseNeeds: () => null,
    showLine: (line) => void calls.push(`show ${String(line)}`),
    dismissCard: (line) => void calls.push(`dismiss ${String(line)}`),
    setCardFolded: (line, folded) => void calls.push(`${folded ? "fold" : "open"} ${String(line)}`),
    markLogRead: () => void calls.push("read"),
    setGuideDismissed: () => undefined,
    setLetterOpen: () => undefined, closeTownLetter: () => undefined, showTownLack: () => undefined,
  };
  let hear: ((snapshot: VoiceSnapshot) => void) | null = null;
  const silent: VoiceSnapshot = { volumePercent: 80, muted: false, reading: null, strip: null, voiced: [], recorded: true, victoryKey: null, letter: { textKey: null, number: 1, count: 1, unread: 0 } };
  speak = (strip) => {
    act(() => hear?.({ ...silent, strip }));
  };
  const voice: VoiceBridge = {
    subscribe(next) {
      hear = next;
      next(silent);
      return () => {
        hear = null;
      };
    },
    setVolume: () => undefined, setMuted: () => undefined, listen: () => undefined, hush: () => undefined, turnLetter: () => undefined,
    dismissLine: (said) => void calls.push(`hush ${said}`),
  };
  act(() => {
    ui = mountUi(root, bridge);
    connectGuidance(guidance);
    connectVoice(voice);
  });
};
const bell = (): string | undefined => find(id("herald-bell")).dataset["unread"];
const WORDS = { id: "m01.well.first", textKey: "voice.m01.well.first", spoken: true } as NonNullable<VoiceSnapshot["strip"]>;

beforeEach(() => {
  document.body.innerHTML = '<canvas id="view"></canvas><div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  bridge = createMockBridge(calendar, { build: mockBuildList() });
  calls = [];
  Object.assign(bridge, { confirmDraft: () => void calls.push("confirm"), dismissRefusal: () => void calls.push("dismiss refusal") } satisfies Pick<UiBridge, "confirmDraft" | "dismissRefusal">);
  setLanguage("ru");
  setCatalogueOverride(null);
  takeMissingKeys();
});

afterEach(() => {
  act(() => void ui?.unmount());
  ui = null;
  connectBridge(null);
  bookConnected.value = false;
  document.documentElement.removeAttribute("data-rc-window");
  expect(takeMissingKeys()).toEqual([]);
});

describe("the one place for news in a tall window", () => {
  it("news that is no warning opens nothing, counts on the bell, and is marked in the log", () => {
    mount("tall");
    push(told([ROUTINE]));
    expect(plates()).toBe(0);
    expect(bell()).toBe("1");
    expect(find(id("herald-bell")).dataset["weight"]).toBe("news");
    expect(find(id("herald-announcer")).textContent).not.toBe("");
    click(id("herald-bell"));
    expect(count(`${id("herald-line")} [data-value="fresh"]`)).toBe(1);
    expect(bell()).toBe("0");
    escape();
    // The same news again is none; a repeat that joined the line is.
    push(told([], [ROUTINE]));
    expect(bell()).toBe("0");
    push(told([], [{ ...ROUTINE, count: 2, news: 9 }]));
    expect(bell()).toBe("1");
  });

  it("what a town was loaded with is no news, apart from warnings that were not read", () => {
    mount("tall", { ...EMPTY, herald: { cards: [], log: [ROUTINE, SAID, line({ unread: true })], unread: 1 } });
    expect(bell()).toBe("1");
    expect(find(id("herald-bell")).dataset["weight"]).toBe("warning");
  });

  it("a warning is one line with the number of further ones, whose press opens it and whose cross puts it away", () => {
    mount("tall");
    push(told([line(), ROUTINE, line({ id: 7, topic: "noRoad", textKey: "herald.noRoad", textParams: { building: { key: "building.granary.name" } }, manyKey: null, news: 7 })]));
    expect(plates()).toBe(1);
    expect(find(id("news-line")).dataset).toMatchObject({ topic: "noRoad", severity: "warning", pressing: "no", more: "1" });
    expect(count(id("herald-fold-all"))).toBe(0);
    click(id("news-open"));
    expect(calls).toEqual(["open 7"]);
    expect(bell()).toBe("3");
    click(id("news-dismiss"));
    expect(calls).toEqual(["open 7", "dismiss 7"]);
    // Put away is taken note of: the bell counts the two others.
    expect(bell()).toBe("2");
  });

  it("the opened warning stands in full with its advice, \"show\" and the cross, and is counted no more", () => {
    mount("tall");
    push(told([line({ asked: true })]));
    expect(plates()).toBe(1);
    expect(find(`${id("herald-card")} [data-value="advice"]`).textContent).not.toBe("");
    expect(maybe(id("herald-show"))).not.toBeNull();
    expect(maybe(id("herald-fold"))).toBeNull();
    expect(bell()).toBe("0");
  });

  it("the voice has the place before a warning, a danger before the voice; its words are in the log", () => {
    mount("tall");
    push(told([line()], [SAID]));
    speak(WORDS);
    expect(plates()).toBe(1);
    expect(find(id("voice-strip")).textContent).not.toBe("");
    push(told([line(), FIRE], [SAID]));
    expect(maybe(id("voice-strip"))).toBeNull();
    expect(find(id("news-line")).dataset).toMatchObject({ topic: "fire.burning", pressing: "yes", more: "1" });
    push(told([line()], [SAID]));
    click(id("voice-whole"));
    expect(find(id("voice-strip")).dataset["whole"]).toBe("yes");
    click(id("voice-dismiss"));
    expect(calls).toContain("hush m01.well.first");
    speak(null);
    expect(find(id("news-line")).dataset["topic"]).toBe("left.noWaterNoFood");
    click(id("herald-bell"));
    expect(count(`${id("herald-line")}[data-topic="voice.m01.well.first"]`)).toBe(1);
  });

  it("other windows keep their cards and chips, and their log is without the voice's words", () => {
    mount(null);
    push(told([line(), ROUTINE], [SAID]));
    expect(count(id("herald-card"))).toBe(2);
    expect(maybe(id("news-line"))).toBeNull();
    expect(bell()).toBe("0");
    click(id("herald-bell"));
    expect(count(id("herald-line"))).toBe(2);
  });

  it("time and camera stand in one row of controls", () => {
    mount("tall");
    const row = find(id("controls-row"));
    expect(row.querySelector('[data-time="pause"]')).not.toBeNull();
    expect(row.querySelector(id("undo-chip"))).toBeNull();
    // The map button comes with the shell's overview; without one the group is the camera's alone.
    expect(row.querySelector(id("view-zoom-in"))).not.toBeNull();
  });
});

describe("a tall window with a tool in hand", () => {
  it("has the tool's strip in the place of the goals and the buttons, and gives the row back", () => {
    mount("tall");
    expect(maybe("[data-goals]")).not.toBeNull();
    set({ tool: { choice: WELL } });
    expect(maybe("[data-goals]")).toBeNull();
    for (const gone of ["herald-bell", "hand-bar"]) expect(maybe(id(gone))).toBeNull();
    expect(find(id("hand-chip")).dataset).toMatchObject({ id: "well", form: "strip" });
    expect(find(id("hand-chip")).textContent).toContain("Колодец");
    click(id("hand-put-away"));
    expect(maybe(id("hand-chip"))).toBeNull();
    expect(maybe(id("herald-bell"))).not.toBeNull();
    expect(maybe("[data-goals]")).not.toBeNull();
  });

  it("Escape puts the tool away before anything else", () => {
    mount("tall");
    set({ tool: { choice: WELL } });
    escape();
    expect(maybe(id("hand-chip"))).toBeNull();
    expect(maybe(id("herald-bell"))).not.toBeNull();
  });

  it("warnings, the voice and an open card wait and are on the bell afterwards; a danger comes at once", () => {
    mount("tall");
    set({ tool: { choice: WELL } });
    push(told([line(), ROUTINE], [SAID]));
    speak(WORDS);
    expect(plates()).toBe(0);
    push(told([line(), ROUTINE, FIRE], [SAID]));
    expect(plates()).toBe(1);
    expect(find(id("news-line")).dataset).toMatchObject({ topic: "fire.burning", more: "0" });
    // The danger's card was read; the time of the warning's card ran out while the player built.
    click(id("news-dismiss"));
    speak(null);
    push(told([], [line(), ROUTINE, FIRE, SAID]));
    set({ tool: null });
    expect(plates()).toBe(0);
    expect(bell()).toBe("3");
    click(id("herald-bell"));
    expect(count(id("herald-line"))).toBe(4);
  });

  it("the open tray and an open panel hold news back too, a danger stands over the panel", () => {
    mount("tall");
    push(told([line()]));
    set({ selection: { kind: "building", id: 1 } });
    expect(plates()).toBe(0);
    push(told([line(), FIRE]));
    expect(plates()).toBe(1);
    expect(find(id("news-line")).dataset["topic"]).toBe("fire.burning");
    set({ selection: null });
    click(id("dock-category-water_food"));
    push(told([line()]));
    expect(maybe(id("build-tray"))).not.toBeNull();
    expect(plates()).toBe(0);
  });

  it("says what a tap does until something was placed by touch once, and has that kept", () => {
    mount("tall");
    act(() => connectTapHint({ known: false, keep: () => void calls.push("kept") }));
    press("touch");
    set({ tool: { choice: WELL } });
    expect(maybe('[data-value="tap"]')).not.toBeNull();
    set({ draft: { points: 1, stretches: false } });
    expect(maybe('[data-value="tap"]')).toBeNull();
    click(id("draft-confirm"));
    expect(calls).toEqual(["kept", "confirm"]);
    set({ draft: null });
    expect(maybe('[data-value="tap"]')).toBeNull();
    // Told again of the same player, the hint stays away.
    act(() => connectTapHint({ known: true, keep: () => undefined }));
    expect(maybe('[data-value="tap"]')).toBeNull();
  });

  it("\"build\" on a refused draft teaches nothing", () => {
    mount("tall");
    act(() => connectTapHint({ known: false, keep: () => void calls.push("kept") }));
    press("touch");
    set({ tool: { choice: WELL }, draft: { points: 1, stretches: false } });
    set({ refusal: REFUSAL });
    click(id("draft-confirm"));
    expect(calls).not.toContain("kept");
  });

  it("a refusal is said above the controls with a way to its page, whose touch does not take it away", () => {
    mount("tall");
    press("touch");
    set({ tool: { choice: WELL } });
    set({ refusal: REFUSAL });
    expect(find(id("hand-bar")).dataset).toMatchObject({ verdict: "refused", pass: "no" });
    act(() => {
      bookConnected.value = true;
    });
    press("touch", find(id("refusal-book")));
    expect(calls).toEqual([]);
    press("touch");
    expect(calls).toEqual(["dismiss refusal"]);
  });

  it("the question waits, answered or not, and comes back with the tool put away", () => {
    const question = (taken: boolean): QuestionSample => ({
      taken, open: false, kind: "watered", picture: null, bodyKey: "goal.population.label", whatKey: "goal.population.label", current: 60, target: 80, fed: null, holds: false,
      whenKey: "goal.population.label", monthKey: "calendar.month.stalk", daysLeft: 40, daysToAnswer: 12, rings: 100,
    });
    mount("tall");
    push({ ...EMPTY, question: question(false) });
    set({ tool: { choice: WELL } });
    expect(maybe(id("question-tile"))).toBeNull();
    push({ ...EMPTY, question: question(true) });
    expect(maybe(id("question-tile"))).toBeNull();
    set({ tool: null });
    expect(maybe(id("question-tile"))).not.toBeNull();
  });
});
