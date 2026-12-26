// @vitest-environment happy-dom
// A tall window's one plate of news and the strip of the tool in hand (D_upright_one_line): what
// opens a line, what only counts on the bell, what comes through while the player builds, and
// that everything is in the log.
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge, connectTapHint } from "../actions";
import type { ToolChoice, UiBridge } from "../bridge";
import { connectGuidance, type GuidanceBridge, type GuidanceSample, type HeraldLine, type QuestionSample } from "../guidance";
import { hintMoments } from "../hints";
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
let holds: boolean[];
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
const plates = (): number => count([id("news-line"), id("herald-card"), id("voice-strip")].join(", "));

const line = (over: Partial<HeraldLine> = {}): HeraldLine => ({
  id: 1, topic: "left.noWaterNoFood", severity: "warning", textKey: "herald.left.noWaterNoFood", manyKey: "herald.left.noWaterNoFood.many", count: 1,
  adviceKey: "herald.advice.noWaterNoFood", adviceParams: { reach: { key: "guide.span.tiles", count: 5 } }, hasPlace: true,
  year: 1, monthKey: "calendar.month.stalk", day: 9, news: 1, ...over,
});
const ROUTINE = line({ id: 2, topic: "arrived", severity: "info", textKey: "herald.arrived", manyKey: "herald.arrived.many", adviceKey: null, news: 2 });
const FIRE = line({ id: 3, topic: "fire.burning", textKey: "herald.fire.burning", textParams: { building: { key: "building.granary.name" } }, manyKey: null, adviceKey: null, pressing: true, news: 3 });
const SAID = line({ id: 4, topic: "voice.m01.well.first", severity: "info", textKey: "voice.m01.well.first", manyKey: null, adviceKey: null, hasPlace: false, said: true, news: 4 });
const EMPTY: GuidanceSample = { herald: { card: null, log: [], unread: 0, gravest: null }, guide: null, letter: null, placeLabel: null };
/** The Herald with this card; its log holds it and the other lines, which are not read. */
const told = (card: HeraldLine | null, others: readonly HeraldLine[] = []): GuidanceSample =>
  ({ ...EMPTY, herald: { card, log: [...others, ...(card === null ? [] : [card])], unread: others.filter((other) => other.said !== true).length, gravest: card?.pressing === true ? "danger" : null } });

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
    takeUpCard: (line) => void calls.push(`open ${String(line)}`),
    holdCard: (held) => void holds.push(held),
    showLog: (open) => void calls.push(`log ${String(open)}`),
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
  holds = [];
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
  it("news that is no warning opens nothing and counts on the bell from the start; it is marked in the log", () => {
    mount("tall");
    push(told(ROUTINE));
    expect(plates()).toBe(0);
    expect(bell()).toBe("1");
    expect(find(id("herald-bell")).dataset["gravest"]).toBe("none");
    expect(find(id("herald-announcer")).textContent).not.toBe("");
    push(told(null, [{ ...ROUTINE, fresh: true }]));
    expect(bell()).toBe("1");
    click(id("herald-bell"));
    expect(calls).toEqual(["log true"]);
    expect(count(`${id("herald-line")} [data-value="fresh"]`)).toBe(1);
    escape();
    expect(calls).toEqual(["log true", "log false"]);
  });

  it("a warning is one line with the number of what came with it, whose press opens it and whose cross puts it away", () => {
    mount("tall");
    push(told(line({ id: 7, topic: "noRoad", textKey: "herald.noRoad", textParams: { building: { key: "building.granary.name" } }, manyKey: null, news: 7, more: 2 }), [line(), ROUTINE]));
    expect(plates()).toBe(1);
    expect(find(id("news-line")).dataset).toMatchObject({ topic: "noRoad", severity: "warning", pressing: "no", more: "2" });
    // The line stands before the player: the bell counts the others.
    expect(bell()).toBe("2");
    click(id("news-dismiss"));
    click(id("news-open"));
    expect(calls).toEqual(["dismiss 7", "open 7"]);
    expect(plates()).toBe(1);
    expect(maybe(id("herald-card"))).not.toBeNull();
  });

  it("the opened warning stands in full with its advice, \"show\", which takes it off the map, and the cross", () => {
    mount("tall");
    push(told(line()));
    click(id("news-open"));
    expect(find(`${id("herald-card")} [data-value="advice"]`).textContent).not.toBe("");
    expect(maybe(id("herald-dismiss"))).not.toBeNull();
    click(id("herald-show"));
    expect(calls).toEqual(["open 1", "show 1", "dismiss 1"]);
  });

  it("the voice has the place before a warning, whose time stands still meanwhile, a danger before the voice; its words are in the log", () => {
    mount("tall");
    push(told(line(), [SAID]));
    expect(holds).toEqual([]);
    speak(WORDS);
    expect(plates()).toBe(1);
    expect(find(id("voice-strip")).textContent).not.toBe("");
    expect(holds.at(-1)).toBe(true);
    push(told(FIRE, [line(), SAID]));
    expect(maybe(id("voice-strip"))).toBeNull();
    expect(find(id("news-line")).dataset).toMatchObject({ topic: "fire.burning", pressing: "yes" });
    expect(holds.at(-1)).toBe(false);
    expect(find(id("herald-alarm")).textContent).not.toBe("");
    push(told(line(), [SAID]));
    click(id("voice-whole"));
    expect(find(id("voice-strip")).dataset["whole"]).toBe("yes");
    click(id("voice-dismiss"));
    expect(calls).toContain("hush m01.well.first");
    speak(null);
    expect(find(id("news-line")).dataset["topic"]).toBe("left.noWaterNoFood");
    click(id("herald-bell"));
    expect(count(`${id("herald-line")}[data-topic="voice.m01.well.first"]`)).toBe(1);
  });

  it("other windows have the card in full, and their log is without the voice's words", () => {
    mount(null);
    push(told(ROUTINE, [line(), SAID]));
    expect(count(id("herald-card"))).toBe(1);
    expect(maybe(id("news-line"))).toBeNull();
    expect(bell()).toBe("1");
    click(id("herald-bell"));
    expect(count(id("herald-line"))).toBe(2);
    expect(count(id("herald-card"))).toBe(0);
  });

  it("the open tray of a low window has no row for a card: only a danger stands over it", () => {
    mount("low");
    push(told(line()));
    expect(count(id("herald-card"))).toBe(1);
    click(id("dock-category-water_food"));
    expect(count(id("herald-card"))).toBe(0);
    expect(find(id("herald-announcer")).textContent).not.toBe("");
    push(told(FIRE, [line()]));
    expect(count(id("herald-card"))).toBe(1);
  });

  it("a hint waits until the card has gone", () => {
    mount("low");
    set({ tool: { choice: WELL, turn: { hotkey: "R" } } });
    expect(hintMoments().due.has("turn")).toBe(true);
    push(told(line()));
    expect(hintMoments().due.size).toBe(0);
    push(told(null, [line()]));
    expect(hintMoments().due.has("turn")).toBe(true);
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

  it("warnings and the voice are not shown and are on the bell afterwards; a danger comes at once", () => {
    mount("tall");
    set({ tool: { choice: WELL } });
    push(told(line(), [ROUTINE, SAID]));
    speak(WORDS);
    expect(plates()).toBe(0);
    push(told(FIRE, [line(), ROUTINE, SAID]));
    expect(plates()).toBe(1);
    expect(find(id("news-line")).dataset).toMatchObject({ topic: "fire.burning" });
    click(id("news-dismiss"));
    speak(null);
    push(told(null, [line(), ROUTINE, SAID]));
    set({ tool: null });
    expect(plates()).toBe(0);
    expect(bell()).toBe("2");
    click(id("herald-bell"));
    expect(count(id("herald-line"))).toBe(3);
  });

  it("the open tray and an open panel hold news back too, a danger stands over the panel", () => {
    mount("tall");
    push(told(line()));
    set({ selection: { kind: "building", id: 1 } });
    expect(plates()).toBe(0);
    push(told(FIRE, [line()]));
    expect(plates()).toBe(1);
    expect(find(id("news-line")).dataset["topic"]).toBe("fire.burning");
    set({ selection: null });
    click(id("dock-category-water_food"));
    push(told(line()));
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
