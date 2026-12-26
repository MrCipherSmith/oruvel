// @vitest-environment happy-dom
// The voice on screen: the strip of the herald's words, "listen" of the Council's letters,
// the words of the victory letter, and the voice setting. The shell's side is a stand-in that
// records what the interface asked for.
import { textCatalogues } from "@rc/content";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge } from "../actions";
import { connectGuidance, type GuidanceBridge, type GuidanceSample } from "../guidance";
import { createMockBridge, mockBuildList, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import { pseudoLongCatalogue } from "../text/pseudoLong";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { connectVoice, type VoiceBridge, type VoiceSnapshot } from "../voice";

const calendar = shippedCalendar();
const ru = textCatalogues.ru;
const en = textCatalogues.en;

let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;

const maybe = (testId: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const find = (testId: string): HTMLElement => {
  const element = maybe(testId);
  if (element === null) throw new Error(`no control with data-testid ${testId}`);
  return element;
};
const click = (testId: string): void => {
  act(() => {
    find(testId).click();
  });
};

const QUIET: VoiceSnapshot = { strip: null, reading: null, voiced: ["letter", "victory"], victoryKey: "voice.m01.victory", letter: { textKey: null, number: 1, count: 1, unread: 0 }, volumePercent: 80, muted: false, recorded: true };
const WELL = { id: "m01.well.first", textKey: "voice.m01.well.first", spoken: true };

function fakeVoice(first: VoiceSnapshot) {
  let listener: ((snapshot: VoiceSnapshot) => void) | null = null;
  let current = first;
  const calls: string[] = [];
  const push = (snapshot: VoiceSnapshot): void => {
    current = snapshot;
    act(() => listener?.(snapshot));
  };
  const port: VoiceBridge = {
    subscribe(next) {
      listener = next;
      next(current);
      return () => {
        listener = null;
      };
    },
    setVolume(percent) {
      calls.push(`volume ${String(percent)}`);
      push({ ...current, volumePercent: percent });
    },
    setMuted(muted) {
      calls.push(`muted ${String(muted)}`);
      push({ ...current, muted });
    },
    dismissLine(id) {
      calls.push(`dismiss ${id}`);
      push({ ...current, strip: null });
    },
    listen(panel) {
      calls.push(`listen ${panel}`);
      push({ ...current, reading: panel });
    },
    hush(panel) {
      calls.push(`hush ${panel}`);
      push({ ...current, reading: null });
    },
    turnLetter(step) {
      calls.push(`turn ${String(step)}`);
    },
  };
  return { port, calls, push };
}

/** Guidance that only holds the Council's letter open. */
const letterOnly = (open = true, calls: string[] = []): GuidanceBridge => {
  const snapshot: GuidanceSample = {
    herald: { card: null, log: [], unread: 0, gravest: null }, guide: null, placeLabel: null,
    letter: { open, titleKey: "mission.m01_first_furrow.title", townKey: "mission.m01_first_furrow.town", bodyKey: "mission.m01_first_furrow.letter", goals: [] },
  };
  return {
    subscribe(listener) {
      listener(snapshot);
      return () => undefined;
    },
    houseNeeds: () => null, showLine: () => undefined, dismissCard: () => undefined, takeUpCard: () => undefined, holdCard: () => undefined, showLog: () => undefined, setGuideDismissed: () => undefined, setLetterOpen: (asked) => void calls.push(`letter ${String(asked)}`), closeTownLetter: () => undefined, showTownLack: () => undefined,
  };
};

const mount = (voice: VoiceBridge | null, guidance: GuidanceBridge | null = null): UiHandle => {
  act(() => {
    ui = mountUi(root, bridge);
    if (guidance !== null) connectGuidance(guidance);
    connectVoice(voice);
  });
  return ui as unknown as UiHandle;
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

describe("the strip of the herald's words", () => {
  it("is absent while nothing is said, and without a voice at all", () => {
    mount(null);
    expect(maybe("voice-strip")).toBeNull();
    expect(maybe("voice-control")).toBeNull();
    act(() => connectVoice(fakeVoice(QUIET).port));
    expect(maybe("voice-strip")).toBeNull();
    expect(maybe("voice-control")).not.toBeNull();
  });

  it("shows the line word for word, with who speaks, and says whether it is heard", () => {
    const voice = fakeVoice({ ...QUIET, strip: WELL });
    mount(voice.port);
    const strip = find("voice-strip");
    expect(strip.dataset["line"]).toBe("m01.well.first");
    expect(strip.dataset["spoken"]).toBe("yes");
    expect(strip.querySelector('[data-value="words"]')?.textContent).toBe(ru["voice.m01.well.first"]);
    expect(strip.textContent).toContain("Вестник");
    expect(strip.getAttribute("role")).toBe("status");
    voice.push({ ...QUIET, strip: { ...WELL, spoken: false } });
    expect(find("voice-strip").dataset["spoken"]).toBe("no");
    // The same words, heard or not.
    expect(find("voice-strip").querySelector('[data-value="words"]')?.textContent).toBe(ru["voice.m01.well.first"]);
  });

  it("is put away by its button, which names what it does", () => {
    const voice = fakeVoice({ ...QUIET, strip: WELL });
    mount(voice.port);
    expect(find("voice-dismiss").getAttribute("aria-label")).toBe(ru["voice.strip.dismiss"]);
    click("voice-dismiss");
    expect(voice.calls).toEqual(["dismiss m01.well.first"]);
    expect(maybe("voice-strip")).toBeNull();
  });

  it("follows the language at once", () => {
    const voice = fakeVoice({ ...QUIET, strip: { ...WELL, spoken: false }, voiced: [], recorded: false });
    const handle = mount(voice.port);
    act(() => handle.setLanguage("en"));
    expect(find("voice-strip").querySelector('[data-value="words"]')?.textContent).toBe(en["voice.m01.well.first"]);
    expect(find("voice-strip").textContent).toContain("The herald");
  });

  it("holds lines three times as long", () => {
    setCatalogueOverride(pseudoLongCatalogue(textCatalogues.ru));
    mount(fakeVoice({ ...QUIET, strip: WELL }).port);
    expect((find("voice-strip").querySelector('[data-value="words"]')?.textContent ?? "").length).toBeGreaterThan((ru["voice.m01.well.first"] ?? "").length);
    click("voice-open");
    expect(maybe("voice-volume")).not.toBeNull();
  });
});

describe("\"listen\" of the Council's letter", () => {
  it("asks for the letter to be read, then offers to stop it", () => {
    const voice = fakeVoice(QUIET);
    mount(voice.port, letterOnly());
    const listen = find("voice-listen");
    expect(listen.textContent).toBe(ru["voice.letter.listen"]);
    expect(listen.getAttribute("aria-pressed")).toBe("false");
    click("voice-listen");
    expect(find("voice-listen").textContent).toBe(ru["voice.letter.stop"]);
    expect(find("voice-listen").dataset["reading"]).toBe("yes");
    click("voice-listen");
    expect(voice.calls).toEqual(["listen letter", "hush letter"]);
    // The letter's own button is still there, and the letter was not closed.
    expect(maybe("letter-begin")).not.toBeNull();
  });

  it("is absent where the letter has no recording, and cannot be pressed while the voice is off", () => {
    const voice = fakeVoice({ ...QUIET, voiced: ["victory"] });
    mount(voice.port, letterOnly());
    expect(maybe("voice-listen")).toBeNull();
    expect(maybe("letter-begin")).not.toBeNull();
    voice.push({ ...QUIET, muted: true });
    const listen = find("voice-listen") as HTMLButtonElement;
    expect(listen.disabled).toBe(true);
    expect(listen.title).toBe(ru["voice.control.muted"]);
    voice.push({ ...QUIET, volumePercent: 0 });
    expect((find("voice-listen") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("the Council's letters that come during the mission", () => {
  const HUNDRED = { textKey: "voice.m01.letter.hundred.1", number: 2, count: 2, unread: 0 };

  it("mark the letter button and open nothing by themselves; the button opens the sheet", () => {
    const voice = fakeVoice(QUIET);
    const calls: string[] = [];
    mount(voice.port, letterOnly(false, calls));
    expect(find("letter-reopen").dataset["new"]).toBe("no");
    expect(find("letter-reopen").getAttribute("aria-label")).toBe(ru["guide.letter.reopen"]);
    voice.push({ ...QUIET, letter: { textKey: null, number: 1, count: 2, unread: 1 } });
    expect(find("letter-reopen").dataset["new"]).toBe("yes");
    expect(find("letter-reopen").getAttribute("aria-label")).toBe(ru["guide.letter.new"]);
    expect(maybe("mission-letter")).toBeNull();
    expect(calls).toEqual([]);
    click("letter-reopen");
    expect(calls).toEqual(["letter true"]);
  });

  it("stand in the sheet in their own words, without the goals, and are turned with two arrows", () => {
    const voice = fakeVoice({ ...QUIET, letter: HUNDRED });
    mount(voice.port, letterOnly());
    const sheet = find("mission-letter");
    expect(sheet.querySelector('[data-value="body"]')?.textContent).toBe(ru["voice.m01.letter.hundred.1"]);
    expect(sheet.textContent).not.toContain(ru["guide.letter.goals"]);
    expect(find("letter-begin").textContent).toBe(ru["guide.letter.close"]);
    expect(find("letter-turn").textContent).toContain("Письмо 2 из 2");
    expect((find("letter-later") as HTMLButtonElement).disabled).toBe(true);
    expect(find("letter-earlier").getAttribute("aria-label")).toBe(ru["guide.letter.earlier"]);
    click("letter-earlier");
    expect(voice.calls).toEqual(["turn -1"]);
    // The opening letter: the mission's words and what the Council waits for.
    voice.push({ ...QUIET, letter: { textKey: null, number: 1, count: 2, unread: 0 } });
    expect(find("mission-letter").textContent).toContain(ru["guide.letter.goals"]);
    expect(find("letter-begin").textContent).toBe(ru["guide.letter.begin"]);
    expect((find("letter-earlier") as HTMLButtonElement).disabled).toBe(true);
    click("letter-later");
    expect(voice.calls).toEqual(["turn -1", "turn 1"]);
  });

  it("have no arrows while there is one letter, or without a voice at all", () => {
    mount(fakeVoice(QUIET).port, letterOnly());
    expect(maybe("letter-turn")).toBeNull();
    act(() => connectVoice(null));
    expect(maybe("letter-turn")).toBeNull();
    expect(maybe("letter-begin")).not.toBeNull();
  });

  it("are read in English too, as words", () => {
    const voice = fakeVoice({ ...QUIET, letter: HUNDRED, voiced: [], recorded: false });
    const handle = mount(voice.port, letterOnly());
    act(() => handle.setLanguage("en"));
    expect(find("mission-letter").querySelector('[data-value="body"]')?.textContent).toBe(en["voice.m01.letter.hundred.1"]);
    expect(find("letter-turn").textContent).toContain("Letter 2 of 2");
    expect(maybe("voice-listen")).toBeNull();
  });
});

describe("the Council's letter on the victory card", () => {
  const won = { missionKey: "mission.m01_first_furrow.title", canMoveOn: false };

  it("stands on the card in words, with \"listen\" where it has a recording", () => {
    const voice = fakeVoice({ ...QUIET, reading: "victory" });
    mount(voice.port);
    act(() => bridge.set({ victory: won }));
    const card = find("victory-card");
    expect(card.querySelector('[data-value="letter"]')?.textContent).toBe(ru["voice.m01.victory"]);
    expect(card.querySelector('[data-testid="voice-listen"]')?.textContent).toBe(ru["voice.letter.stop"]);
    click("voice-listen");
    expect(voice.calls).toEqual(["hush victory"]);
    // The two answers of the card are untouched.
    expect(maybe("victory-stay")).not.toBeNull();
    expect(maybe("victory-move-on")).not.toBeNull();
  });

  it("shows the words alone in a language without recordings, and nothing without a voice", () => {
    const voice = fakeVoice({ ...QUIET, voiced: [], recorded: false });
    const handle = mount(voice.port);
    act(() => handle.setLanguage("en"));
    act(() => bridge.set({ victory: won }));
    expect(find("victory-card").querySelector('[data-value="letter"]')?.textContent).toBe(en["voice.m01.victory"]);
    expect(maybe("voice-listen")).toBeNull();
    act(() => connectVoice(null));
    expect(find("victory-card").querySelector('[data-value="letter"]')).toBeNull();
  });
});

describe("the voice setting", () => {
  it("is one button that unfolds to a slider and a switch", () => {
    const voice = fakeVoice(QUIET);
    const handle = mount(voice.port);
    expect(find("voice-open").getAttribute("aria-expanded")).toBe("false");
    expect(find("voice-open").getAttribute("aria-label")).toBe(ru["voice.control.open"]);
    expect(maybe("voice-volume")).toBeNull();
    click("voice-open");
    const slider = find("voice-volume") as HTMLInputElement;
    expect(slider.value).toBe("80");
    expect(slider.getAttribute("aria-label")).toBe(ru["voice.control.volume"]);
    expect(slider.getAttribute("aria-valuetext")).toBe("Громкость голоса: 80 %");
    expect(find("voice-control").querySelector('[data-value="volume"]')?.textContent).toBe("80 %");
    // Escape folds it before it reaches for anything else.
    act(() => {
      expect(handle.closeTopLayer()).toBe(true);
    });
    expect(maybe("voice-volume")).toBeNull();
    expect(handle.closeTopLayer()).toBe(false);
  });

  it("hands the slider's position and the switch to the shell", () => {
    const voice = fakeVoice(QUIET);
    mount(voice.port);
    click("voice-open");
    const slider = find("voice-volume") as HTMLInputElement;
    act(() => {
      slider.value = "35";
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(find("voice-control").querySelector('[data-value="volume"]')?.textContent).toBe("35 %");
    expect(find("voice-mute").textContent).toBe(ru["voice.control.mute"]);
    click("voice-mute");
    expect(voice.calls).toEqual(["volume 35", "muted true"]);
    expect(find("voice-mute").textContent).toBe(ru["voice.control.unmute"]);
    expect(find("voice-mute").getAttribute("aria-pressed")).toBe("true");
    expect(find("voice-control").dataset["muted"]).toBe("yes");
    expect(find("voice-control").querySelector('[data-value="note"]')?.textContent).toBe(ru["voice.control.muted"]);
    expect((find("voice-volume") as HTMLInputElement).disabled).toBe(true);
  });

  it("says why it is silent in a language without recordings", () => {
    mount(fakeVoice({ ...QUIET, voiced: [], recorded: false }).port);
    click("voice-open");
    expect(find("voice-control").querySelector('[data-value="note"]')?.textContent).toBe(ru["voice.control.none"]);
  });

  it("goes with the voice when the interface is taken down", () => {
    const voice = fakeVoice({ ...QUIET, strip: WELL });
    mount(voice.port);
    act(() => connectVoice(null));
    expect(maybe("voice-strip")).toBeNull();
    expect(maybe("voice-control")).toBeNull();
  });
});
