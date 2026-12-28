// @vitest-environment happy-dom
// The settings: the list with what each page stands at, a change that reaches the shell and
// comes back, "the usual values" only where something differs, what needs a mouse only where
// there is one, the two questions before all data goes, and the offer of the fast picture.
import { h, render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectControls, type ControlsSnapshot } from "../controls";
import { connectMapScroll } from "../mapScroll";
import { connectMusic, type MusicSnapshot } from "../music";
import { closeSettingsLayer, connectSettings, settingsPage, type SettingsBridge, type SettingsSnapshot } from "../settings";
import { uiScale } from "../store";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { SlowOffer } from "./GameMenu";
import { SettingsSheet } from "./SettingsSheet";

let root: HTMLElement;
let calls: string[];
let now: SettingsSnapshot;
let tell: ((now: SettingsSnapshot) => void) | null;
let closed: number;

const query = (id: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const find = (id: string): HTMLElement => {
  const element = query(id);
  if (element === null) throw new Error(`no element with data-testid ${id}`);
  return element;
};
const click = (id: string): void => act(() => (find(id).querySelector<HTMLElement>("input") ?? find(id)).click()) as unknown as void;
const change = (patch: Partial<SettingsSnapshot>): void => {
  now = { ...now, ...patch };
  act(() => tell?.(now));
};
const pages = (): (string | undefined)[] => [...find("settings-list").querySelectorAll<HTMLElement>("li button")].map((row) => row.dataset["testid"]?.replace("settings-open-", ""));

const USUAL: SettingsSnapshot = {
  preset: "balanced", calm: false, fullScreen: false, scale: 100, shownScale: 100, roomFor: [100, 115, 130], language: "ru", finePointer: true, homeScreen: null,
  changed: { picture: false, interface: false, messages: false, controls: false }, hints: { on: true, seen: [] },
  messages: [{ id: "fire", danger: true, shows: "card" }, { id: "purse", danger: false, shows: "card" }, { id: "daily", danger: false, shows: "log" }], soundDefaults: { musicPercent: 50, voicePercent: 80 }, kept: null, clearing: "no", offerFast: false,
};

function connect(patch: Partial<SettingsSnapshot> = {}): void {
  now = { ...USUAL, ...patch };
  const bridge: SettingsBridge = {
    subscribe(listener) {
      tell = listener;
      listener(now);
      return () => {
        tell = null;
      };
    },
    setPreset: (preset) => change({ preset, changed: { ...now.changed, picture: preset !== "balanced" } }),
    setCalm: (calm) => change({ calm }),
    setFullScreen: (on) => void calls.push(`full ${on}`),
    setScale: (scale) => change({ scale, shownScale: scale }),
    setLanguage: (language) => change({ language }),
    setSubjectShows: (id, shows) => change({ messages: now.messages.map((subject) => (subject.id === id ? { ...subject, shows } : subject)) }),
    setHintsOn: (on) => change({ hints: { ...now.hints, on } }),
    hintSeen: () => undefined,
    hintsAgain: () => change({ hints: { on: true, seen: [] } }),
    reset: (page) => void calls.push(`reset ${page}`),
    putOnHomeScreen: () => void calls.push("home"),
    readData: () => void calls.push("count"),
    clearData: () => void calls.push("clear"),
    answerFast: (take) => void calls.push(`fast ${take}`),
  };
  act(() => connectSettings(bridge));
}

const steps = (): number => find("settings-home-steps").querySelectorAll("li").length;

beforeEach(() => {
  document.body.innerHTML = '<div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  calls = [];
  closed = 0;
  setLanguage("ru");
  setCatalogueOverride(null);
  takeMissingKeys();
  act(() => render(h("div", null, h(SlowOffer, null), h(SettingsSheet, { inTown: true, onClose: () => void (closed += 1) })), root));
});

afterEach(() => {
  expect(takeMissingKeys()).toEqual([]);
  act(() => {
    connectSettings(null);
    connectControls(null);
    connectMapScroll(null);
    connectMusic(null);
    render(null, root);
  });
  uiScale.value = 100;
  setLanguage("ru");
});

describe("the settings", () => {
  it("are not there without a shell, and list only pages with something behind them", () => {
    expect(query("settings-list")).toBeNull();
    connect();
    expect(pages()).toEqual(["picture", "interface", "messages", "language", "data"]);
    expect(find("settings-open-picture").textContent).toContain("Обычная");
    click("settings-back");
    expect(closed).toBe(1);
  });

  it("change the picture at once, and offer the usual values only when something differs", () => {
    connect();
    click("settings-open-picture");
    expect(find("settings-preset").dataset["value"]).toBe("balanced");
    expect(query("settings-reset")).toBeNull();
    click("settings-preset-fast");
    expect(find("settings-preset").dataset["value"]).toBe("fast");
    click("settings-calm");
    expect(find("settings-calm").dataset["on"]).toBe("yes");
    click("settings-full");
    click("settings-reset");
    expect(calls).toEqual(["full true", "reset picture"]);
    change({ fullScreen: null });
    expect(query("settings-full")).toBeNull();
    // Escape goes to the list first, and only then closes the sheet.
    expect(closeSettingsLayer()).toBe(true);
    expect(settingsPage.value).toBe("list");
    expect(closeSettingsLayer()).toBe(false);
  });

  it("set how each subject of the messages comes, a danger never quite silent, and bring the hints back", () => {
    connect({ hints: { on: true, seen: ["turn"] } });
    expect(find("settings-open-messages").textContent).toContain("2 из 3");
    click("settings-open-messages");
    expect(find("settings-subject-daily").textContent).toContain("Только в журнале");
    click("settings-subject-purse");
    expect(find("settings-subject-purse").textContent).toContain("Только в журнале");
    click("settings-subject-fire");
    expect(find("settings-subject-fire").dataset["on"]).toBe("no");
    expect(find("settings-subject-fire").textContent).toContain("знак беды на колоколе остаётся");
    click("settings-hints");
    expect(find("settings-hints").dataset["on"]).toBe("no");
    click("settings-hints-again");
    expect(find("settings-hints").dataset["on"]).toBe("yes");
    expect(query("settings-hints-again")).toBeNull();
  });

  it("set the size of the interface and leave out the one there is no room for", () => {
    connect({ roomFor: [100, 115] });
    click("settings-open-interface");
    expect(find("settings-scale-130").dataset["off"]).toBe("yes");
    expect(find("settings-scale").textContent).toContain("130");
    click("settings-scale-115");
    expect(uiScale.value).toBe(115);
  });

  it("show the scroll, the edge, the pace and the keys only to a player with a mouse", () => {
    let input: ControlsSnapshot = { edgeScroll: true, pace: "usual" };
    let push: ((next: ControlsSnapshot) => void) | null = null;
    const set = (patch: Partial<ControlsSnapshot>): void => {
      input = { ...input, ...patch };
      act(() => push?.(input));
    };
    const chosen: string[] = [];
    act(() => {
      connectControls({
        keys: [{ labelKey: "ui.keys.move", caps: ["W", "A"] }, { labelKey: "ui.keys.category", caps: ["1", "9"], range: true }],
        subscribe(listener) {
          push = listener;
          listener(input);
          return () => {
            push = null;
          };
        },
        setEdgeScroll: (edgeScroll) => set({ edgeScroll }),
        setPace: (pace) => set({ pace }),
      });
      connectMapScroll({
        subscribe(listener) {
          listener("auto");
          return () => undefined;
        },
        set: (choice) => void chosen.push(choice),
      });
    });
    connect();
    expect(pages()).toContain("controls");
    click("settings-open-interface");
    click("settings-scroll-pan");
    expect(chosen).toEqual(["pan"]);
    click("settings-edge");
    expect(find("settings-edge").dataset["on"]).toBe("no");
    click("settings-back");
    click("settings-open-controls");
    click("settings-pace-quick");
    expect(find("settings-pace").dataset["value"]).toBe("quick");
    expect([...find("menu-keys").querySelectorAll("kbd")].map((cap) => cap.textContent)).toEqual(["W", "A", "1", "9"]);
    click("settings-back");
    change({ finePointer: false });
    expect(pages()).not.toContain("controls");
    click("settings-open-interface");
    expect(query("settings-scroll")).toBeNull();
    expect(query("settings-edge")).toBeNull();
  });

  it("carry the music: a slider that is off with its switch, and the way back to the usual sound", () => {
    let setting: MusicSnapshot = { volumePercent: 50, muted: false };
    let push: ((next: MusicSnapshot) => void) | null = null;
    const set = (patch: Partial<MusicSnapshot>): void => {
      setting = { ...setting, ...patch };
      push?.(setting);
    };
    act(() =>
      connectMusic({
        subscribe(listener) {
          push = listener;
          listener(setting);
          return () => {
            push = null;
          };
        },
        setVolume: (volumePercent) => set({ volumePercent }),
        setMuted: (muted) => set({ muted }),
      }),
    );
    connect();
    click("settings-open-sound");
    expect(query("settings-reset")).toBeNull();
    const slider = find("music-volume") as HTMLInputElement;
    act(() => {
      slider.value = "35";
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => find("music-mute").click());
    expect(setting).toEqual({ volumePercent: 35, muted: true });
    expect((find("music-volume") as HTMLInputElement).disabled).toBe(true);
    click("settings-reset");
    expect(setting).toEqual({ volumePercent: 50, muted: false });
  });

  it("tell a player in the browser's tab how to put the game on the Home Screen, with the copy when there is a town", () => {
    connect({ homeScreen: "share" });
    expect(pages()).toContain("home");
    click("settings-open-home");
    // What is kept is counted first: only then is it known whether a town has to go along.
    expect(calls).toEqual(["count"]);
    expect(steps()).toBe(3);
    change({ kept: { towns: 1, saves: 4, protected: false } });
    expect(steps()).toBe(5);
  });

  it("offer the browser's own question about the icon, and leave the page out where there is no way", () => {
    connect({ homeScreen: "ask" });
    click("settings-open-home");
    click("settings-home-ask");
    expect(calls).toEqual(["count", "home"]);
    change({ homeScreen: null });
    expect(query("settings-home-ask")).toBeNull();
    click("settings-back");
    expect(pages()).not.toContain("home");
  });

  it("speak the chosen language at once", () => {
    connect();
    click("settings-open-language");
    click("settings-language-en");
    expect(find("settings-language").textContent).toContain("Русский");
    expect(root.querySelector("h2")?.textContent).toContain("Language");
  });

  it("clear all data only after two answers, say what is lost, and say when it did not work", () => {
    connect();
    click("settings-open-data");
    expect(calls).toEqual(["count"]);
    expect((find("settings-clear") as HTMLButtonElement).disabled).toBe(true);
    change({ kept: { towns: 2, saves: 7, protected: false } });
    click("settings-clear");
    expect(find("settings-clear-first").textContent).toContain("7");
    expect(document.activeElement).toBe(find("settings-clear-keep"));
    click("settings-clear-keep");
    expect(query("settings-data")).not.toBeNull();
    click("settings-clear");
    click("settings-clear-next");
    // Two presses on one place never clear: "keep" stands where "go on" stood.
    expect([...find("settings-clear-second").querySelectorAll("button")].map((answer) => answer.dataset["testid"])).toEqual(["settings-clear-yes", "settings-clear-keep"]);
    expect(document.activeElement).toBe(find("settings-clear-keep"));
    expect(calls).toEqual(["count"]);
    click("settings-clear-yes");
    expect(calls).toEqual(["count", "clear"]);
    change({ clearing: "working" });
    expect((find("settings-clear-yes") as HTMLButtonElement).disabled).toBe(true);
    const during = find("settings-clear-second").textContent;
    change({ clearing: "failed" });
    expect(find("settings-clear-second").textContent).not.toBe(during);
  });
});

describe("the offer of the fast picture", () => {
  it("is there while the shell offers it, and takes yes or no", () => {
    connect();
    expect(query("slow-offer")).toBeNull();
    change({ offerFast: true });
    click("slow-offer-take");
    click("slow-offer-leave");
    expect(calls).toEqual(["fast true", "fast false"]);
  });
});
