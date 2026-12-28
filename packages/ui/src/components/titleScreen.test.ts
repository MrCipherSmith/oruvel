// @vitest-environment happy-dom
import { h, render } from "preact";
import { act } from "preact/test-utils";
import { textCatalogues } from "@rc/content";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { ContinueSave } from "../front";
import { shippedCalendar } from "../mock/mockCalendar";
import { pseudoLongCatalogue } from "../text/pseudoLong";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { TitleScreen, type TitleScreenProps } from "./TitleScreen";

const calendar = shippedCalendar();
const latest: ContinueSave = {
  saveId: "naveth-auto-1",
  townKey: "mission.m01_first_furrow.town",
  year: 6,
  dayOfYear: 4 * calendar.daysPerMonth + 13,
};

let root: HTMLElement;
let calls: string[];

const find = (id: string): HTMLElement => {
  const element = root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  if (element === null) throw new Error(`no element with data-testid ${id}`);
  return element;
};
const text = (id: string): string => find(id).textContent ?? "";
const buttons = (): string[] => [...root.querySelectorAll("button")].map((button) => button.dataset.testid ?? "");

function show(patch: Partial<TitleScreenProps> = {}): void {
  const props: TitleScreenProps = {
    calendar,
    version: "0.4.2",
    continueSave: latest,
    onContinue: (saveId) => calls.push(`continue ${saveId}`),
    onNewGame: () => calls.push("new"),
    onLoad: () => calls.push("load"),
    onSettings: () => calls.push("settings"),
    ...patch,
  };
  act(() => {
    render(h(TitleScreen, props), root);
  });
}

beforeEach(() => {
  document.body.innerHTML = '<div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  calls = [];
  setLanguage("ru");
  setCatalogueOverride(null);
  takeMissingKeys();
});

afterEach(() => {
  act(() => {
    render(null, root);
  });
});

describe("title screen", () => {
  it("shows the game's name as text, in Russian and in English", () => {
    show();
    expect(find("title-name").tagName).toBe("H1");
    expect(text("title-name")).toBe("Ил и Солнце");
    expect(root.querySelector("img")).toBeNull();
    act(() => {
      setLanguage("en");
    });
    expect(text("title-name")).toBe("Silt and Sun");
    expect(root.textContent).not.toMatch(/[\u0400-\u04FF]/);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("puts Continue first, with the city and the in-game date of the latest save (FR-SAVE-01)", () => {
    show();
    expect(buttons()).toEqual(["title-continue", "title-new", "title-load", "title-settings"]);
    expect(find("title-continue").textContent).toContain("Продолжить");
    expect(text("title-continue-town")).toBe("Навеф");
    expect(text("title-continue-date")).toBe("День 14 · Росток · год 6");
    expect(find("title-continue").querySelector("[data-dial-day]")?.getAttribute("data-dial-day")).toBe(String(latest.dayOfYear));
    act(() => {
      setLanguage("en");
    });
    expect(text("title-continue-town")).toBe("Naveth");
    expect(text("title-continue-date")).toBe("Day 14 · Sprout · year 6");
  });

  it("gives Continue the focus, so that Enter alone continues", () => {
    show();
    expect(document.activeElement).toBe(find("title-continue"));
  });

  it("answers each action through its callback", () => {
    show();
    for (const id of ["title-continue", "title-new", "title-load", "title-settings"]) {
      act(() => {
        find(id).click();
      });
    }
    expect(calls).toEqual(["continue naveth-auto-1", "new", "load", "settings"]);
  });

  it("offers the Home Screen last, and only where there is a way to it", () => {
    show({ homeScreen: "share", onHomeScreen: () => calls.push("home") });
    expect(buttons()).toEqual(["title-continue", "title-new", "title-load", "title-settings", "title-home"]);
    act(() => find("title-home").click());
    expect(calls).toEqual(["home"]);
  });

  it("leaves Continue out when no save can be loaded: New game is first", () => {
    show({ continueSave: null });
    expect(buttons()).toEqual(["title-new", "title-load", "title-settings"]);
    expect(root.querySelector('[data-testid="title-continue"]')).toBeNull();
    expect(document.activeElement).toBe(find("title-new"));
    act(() => {
      find("title-new").click();
    });
    expect(calls).toEqual(["new"]);
  });

  it("shows the build version", () => {
    show({ version: "1.2.0" });
    expect(text("title-version")).toBe("Версия 1.2.0");
    act(() => {
      setLanguage("en");
    });
    expect(text("title-version")).toBe("Version 1.2.0");
  });

  it("offers the town of every other mission, a mission that waits, and one to begin again", () => {
    show({
      towns: [{ saveId: "city-2/auto/0", townKey: "mission.m02_clay_and_reed.town", year: 2, dayOfYear: 0 }],
      offered: [{ id: "m02_clay_and_reed", titleKey: "mission.m02_clay_and_reed.title", begun: true }],
      onNewGame: (id) => calls.push(`new ${id ?? ""}`),
    });
    expect(buttons()).toEqual(["title-continue", "title-town-0", "title-mission-m02_clay_and_reed", "title-new", "title-load", "title-settings"]);
    expect(text("title-town-0")).toMatch(/^Город .*год 2$/);
    expect(text("title-mission-m02_clay_and_reed")).toMatch(/^«.*» заново$/);
    act(() => find("title-town-0").click());
    act(() => find("title-mission-m02_clay_and_reed").click());
    expect(calls).toEqual(["continue city-2/auto/0", "new m02_clay_and_reed"]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("goes on with the story when the mission before is won and the next has no town yet (D_continue_the_story)", () => {
    show({
      continueSave: null,
      nextMission: { id: "m02_clay_and_reed", titleKey: "mission.m02_clay_and_reed.title" },
      towns: [{ saveId: "city-1/auto/0", townKey: "mission.m01_first_furrow.town", year: 7, dayOfYear: 0 }],
      offered: [{ id: "m02_clay_and_reed", titleKey: "mission.m02_clay_and_reed.title" }],
      onNewGame: (id) => calls.push(`new ${id ?? ""}`),
    });
    expect(buttons()).toEqual(["title-continue-story", "title-town-0", "title-new", "title-load", "title-settings"]);
    expect(text("title-continue-story")).toBe("ПродолжитьМиссия «Глина и тростник»");
    act(() => find("title-continue-story").click());
    act(() => find("title-town-0").click());
    expect(calls).toEqual(["new m02_clay_and_reed", "continue city-1/auto/0"]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("holds no picture of its own: that stands under the root and outlives the screen (title/titlePicture.ts)", () => {
    show();
    expect(root.querySelector("img, picture, canvas, image")).toBeNull();
    // The ornament under the name is drawn in code, and holds no text.
    expect(root.querySelector('header svg[aria-hidden="true"]')?.querySelector("text, use")).toBeNull();
    expect(root.innerHTML).not.toMatch(/url\(|\.png|\.jpg|\.webp|data:image/);
  });

  it("names every control and keeps the menu labelled", () => {
    show();
    for (const button of root.querySelectorAll("button")) {
      expect(button.dataset.testid, button.textContent ?? "").toBeTruthy();
      expect(button.getAttribute("type")).toBe("button");
    }
    expect(root.querySelector("nav")?.getAttribute("aria-label")).toBe("Главное меню");
  });

  it("finds every text in the pseudo-long catalogue too", () => {
    setCatalogueOverride(pseudoLongCatalogue(textCatalogues.ru));
    show();
    expect(text("title-name").startsWith("Ил и Солнце ")).toBe(true);
    expect(text("title-continue-date").startsWith("День 14 · Росток")).toBe(true);
    expect(takeMissingKeys()).toEqual([]);
  });
});
