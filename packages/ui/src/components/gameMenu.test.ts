// @vitest-environment happy-dom
// The menu of a running game: its button, its list, the name of a save, the question before
// a quick load, the notice after a save, and the entries of the front screens that changed
// with it (the title without settings, a quick save and a numbered city in the saves list).
import { h, render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { closeTopLayer } from "../actions";
import type { SaveCity, SaveEntry } from "../front";
import { askQuickLoad, connectGameMenu, menuPage, type GameMenuBridge, type GameMenuState, type SaveNoticeSample } from "../gameMenu";
import { connectControls, type ControlsSnapshot } from "../controls";
import { connectMapScroll, type MapScrollChoice } from "../mapScroll";
import { shippedCalendar } from "../mock/mockCalendar";
import { connectMusic, type MusicSnapshot } from "../music";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { GameMenu, MenuButton, SaveNotice } from "./GameMenu";
import { SavesScreen } from "./SavesScreen";
import { TitleScreen } from "./TitleScreen";

const calendar = shippedCalendar();
const quick: SaveEntry = { id: "city-1/quick/0", kind: "manual", quick: true, year: 2, dayOfYear: 40, population: 120, playSeconds: 3700, savedAtMs: 500, condition: "good" };
const named: SaveEntry = { id: "city-1/manual/7", kind: "manual", name: "Перед разливом", year: 2, dayOfYear: 41, population: 130, playSeconds: 3800, savedAtMs: 600, condition: "good" };
const city = (id: string, number: number | undefined, saves: SaveEntry[]): SaveCity => ({
  id, townKey: "mission.m01_first_furrow.town", missionKey: "mission.m01_first_furrow.title", saves, ...(number === undefined ? {} : { number }),
});

let root: HTMLElement;
let calls: string[];
let send: (patch: Partial<GameMenuState>) => void;

const query = (id: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const find = (id: string): HTMLElement => {
  const element = query(id);
  if (element === null) throw new Error(`no element with data-testid ${id}`);
  return element;
};
const click = (id: string): void => {
  act(() => {
    find(id).click();
  });
};
const press = (target: Element, key: string): boolean => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  act(() => {
    target.dispatchEvent(event);
  });
  return event.defaultPrevented;
};

/** A shell that writes down what it is asked. */
function connect(start: Partial<GameMenuState> = {}): void {
  let state: GameMenuState = {
    cities: [city("city-1", undefined, [named, quick])], storageNotice: false, quickSave: quick, notice: null, quill: false, canSave: true,
    hotkeys: { quickSave: "Ctrl+S", quickLoad: "Ctrl+L" }, maxNameLength: 12, ...start,
  };
  let listener: ((state: GameMenuState) => void) | null = null;
  const note = (name: string) => (...args: (string | number | boolean)[]): void => void calls.push([name, ...args].join(" "));
  const bridge: GameMenuBridge = {
    calendar,
    version: "0.4.2",
    subscribe(next) {
      listener = next;
      next(state);
      return () => {
        listener = null;
      };
    },
    setOpen: note("setOpen"), saveAs: note("saveAs"), quickSave: note("quickSave"), quickLoad: note("quickLoad"), keepCopy: note("keepCopy"),
    toTitle: note("toTitle"), loadSave: note("loadSave"), exportSave: note("exportSave"), deleteSave: note("deleteSave"), importSave: note("importSave"),
    dismissStorageNotice: note("dismissStorageNotice"), dismissNotice: note("dismissNotice"), noticeAction: note("noticeAction"),
  };
  send = (patch) => {
    state = { ...state, ...patch };
    act(() => {
      listener?.(state);
    });
  };
  act(() => {
    connectGameMenu(bridge);
  });
}

function Shell() {
  return h("div", null, h(MenuButton, null), h(SaveNotice, null), h(GameMenu, null));
}

beforeEach(() => {
  document.body.innerHTML = '<div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  calls = [];
  setLanguage("ru");
  setCatalogueOverride(null);
  takeMissingKeys();
  act(() => {
    render(h(Shell, null), root);
  });
});

afterEach(() => {
  act(() => {
    connectMapScroll(null);
    connectMusic(null);
    connectGameMenu(null);
    render(null, root);
  });
});

describe("the menu button", () => {
  it("is not there without a shell behind it", () => {
    expect(query("menu-button")).toBeNull();
    connect();
    expect(find("menu-button").getAttribute("aria-label")).toBe("Меню");
  });

  it("shows the quill while the game has just saved", () => {
    connect();
    expect(find("menu-button").dataset["quill"]).toBe("no");
    send({ quill: true });
    expect(find("menu-button").dataset["quill"]).toBe("yes");
    expect(find("menu-button").title).toBe("Сохранено");
  });
});

describe("the menu", () => {
  it("has the music's setting: a slider that is off with the switch, and nothing without a shell behind it", () => {
    connect();
    click("menu-button");
    expect(query("music-row")).toBeNull();
    let setting: MusicSnapshot = { volumePercent: 50, muted: false };
    let tell: ((next: MusicSnapshot) => void) | null = null;
    const change = (patch: Partial<MusicSnapshot>): void => {
      setting = { ...setting, ...patch };
      tell?.(setting);
    };
    act(() => {
      connectMusic({
        subscribe(listener) {
          tell = listener;
          listener(setting);
          return () => {
            tell = null;
          };
        },
        setVolume: (volumePercent) => change({ volumePercent }),
        setMuted: (muted) => change({ muted }),
      });
    });
    const slider = find("music-volume") as HTMLInputElement;
    expect(slider.value).toBe("50");
    expect(slider.getAttribute("aria-valuetext")).toBe("Громкость музыки: 50 %");
    act(() => {
      slider.value = "35";
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(setting.volumePercent).toBe(35);
    expect(find("music-mute").textContent).toBe("включена");
    click("music-mute");
    expect(setting).toEqual({ volumePercent: 35, muted: true });
    expect(find("music-mute").textContent).toBe("выключена");
    expect(find("music-mute").getAttribute("aria-label")).toBe("Включить музыку");
    expect((find("music-volume") as HTMLInputElement).disabled).toBe(true);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("has a row for what scrolling over the map does: it names the setting, and a press takes the next one", () => {
    connect();
    click("menu-button");
    // Without a shell behind the setting the menu has no such row.
    expect(query("menu-controls")).toBeNull();
    let choice: MapScrollChoice = "auto";
    let tell: ((choice: MapScrollChoice) => void) | null = null;
    const order: readonly MapScrollChoice[] = ["auto", "zoom", "pan"];
    act(() => {
      connectMapScroll({
        subscribe(listener) {
          tell = listener;
          listener(choice);
          return () => {
            tell = null;
          };
        },
        next() {
          choice = order[(order.indexOf(choice) + 1) % order.length] ?? "auto";
          tell?.(choice);
        },
      });
    });
    click("menu-controls");
    expect(find("menu-scroll").textContent).toBe("Прокрутка над картойПо устройству: колесо приближает, два пальца двигают карту. Нажмите, чтобы сменить");
    click("menu-scroll");
    expect(find("menu-scroll").textContent).toContain("Всегда приближает и отдаляет");
    click("menu-scroll");
    expect(find("menu-scroll").textContent).toContain("Всегда двигает карту");
    click("menu-scroll");
    expect(find("menu-scroll").textContent).toContain("По устройству");
    // The row changes a setting and leaves the page open; its way back is the list.
    expect(query("menu-controls-page")).not.toBeNull();
    click("controls-back");
    expect(query("game-menu")).not.toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("has a page of controls: the window's edge and the pace of the map, and the keys as the shell names them", () => {
    connect();
    click("menu-button");
    let now: ControlsSnapshot = { edgeScroll: true, pace: "usual" };
    let tell: ((now: ControlsSnapshot) => void) | null = null;
    const change = (patch: Partial<ControlsSnapshot>): void => {
      now = { ...now, ...patch };
      tell?.(now);
    };
    act(() => {
      connectControls({
        keys: [{ labelKey: "ui.keys.move", caps: ["W", "A"] }, { labelKey: "ui.keys.category", caps: ["1", "9"], range: true }],
        subscribe(listener) {
          tell = listener;
          listener(now);
          return () => {
            tell = null;
          };
        },
        toggleEdgeScroll: () => change({ edgeScroll: !now.edgeScroll }),
        nextPace: () => change({ pace: now.pace === "usual" ? "quick" : "calm" }),
      });
    });
    click("menu-controls");
    expect(find("menu-edge").textContent).toContain("Да, если задержать там мышь");
    click("menu-edge");
    expect(find("menu-edge").textContent).toContain("Нет");
    click("menu-pace");
    expect(find("menu-pace").textContent).toContain("Быстрая");
    expect([...find("menu-keys").querySelectorAll("kbd")].map((cap) => cap.textContent)).toEqual(["W", "A", "1", "9"]);
    expect(takeMissingKeys()).toEqual([]);
    // Escape goes the way every page of the menu goes.
    act(() => connectControls(null));
    expect(query("menu-edge")).toBeNull();
  });

  it("opens from the button with its seven entries, tells the shell, and closes with Escape", () => {
    connect();
    click("menu-button");
    expect(calls).toEqual(["setOpen true"]);
    expect([...find("game-menu").querySelectorAll("button")].map((button) => button.dataset["testid"])).toEqual([
      "menu-resume", "menu-save-as", "menu-quick-save", "menu-quick-load", "menu-saves", "menu-keep-copy", "menu-title",
    ]);
    expect(document.activeElement).toBe(find("menu-resume"));
    expect(find("menu-quick-save").textContent).toContain("Ctrl+S");
    expect(find("menu-quick-load").textContent).toContain("Ctrl+L");
    expect(press(find("menu-resume"), "Escape")).toBe(true);
    expect(query("game-menu")).toBeNull();
    expect(calls).toEqual(["setOpen true", "setOpen false"]);
  });

  it("is the top layer for the game's own Escape", () => {
    connect();
    click("menu-button");
    click("menu-save-as");
    expect(closeTopLayer()).toBe(true);
    expect(menuPage.value).toBe("menu");
    expect(closeTopLayer()).toBe(true);
    expect(menuPage.value).toBe("closed");
  });

  it("asks for a name with the in-game date in the field, and saves under what was typed", () => {
    connect();
    click("menu-button");
    click("menu-save-as");
    const field = find("save-name-field") as HTMLInputElement;
    expect(document.activeElement).toBe(field);
    expect(field.value).not.toBe("");
    expect(field.maxLength).toBe(12);
    act(() => {
      field.value = "  Перед разливом и ещё  ";
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect((find("save-name-accept") as HTMLButtonElement).type).toBe("submit");
    act(() => {
      find("save-name").querySelector("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    // Trimmed and cut to the limit the shell gave.
    expect(calls).toEqual(["setOpen true", "saveAs Перед разлив", "setOpen false"]);
    expect(query("save-name")).toBeNull();
  });

  it("goes back from the name to the list, and saves nothing", () => {
    connect();
    click("menu-button");
    click("menu-save-as");
    click("save-name-cancel");
    expect(query("game-menu")).not.toBeNull();
    expect(calls).toEqual(["setOpen true"]);
  });

  it("saves quickly, keeps a copy and goes to the title at one click each", () => {
    connect();
    click("menu-button");
    click("menu-quick-save");
    click("menu-button");
    click("menu-keep-copy");
    click("menu-button");
    click("menu-title");
    expect(calls.filter((call) => !call.startsWith("setOpen"))).toEqual(["quickSave", "keepCopy", "toTitle"]);
  });

  it("offers no saving in a town that cannot be saved, and says why", () => {
    connect({ canSave: false });
    click("menu-button");
    expect((find("menu-save-as") as HTMLButtonElement).disabled).toBe(true);
    expect((find("menu-quick-save") as HTMLButtonElement).disabled).toBe(true);
    expect(find("menu-save-as").textContent).toContain("Этот город сейчас не сохраняется");
    expect(find("menu-title").textContent).toContain("Этот город не сохраняется");
    expect((find("menu-keep-copy") as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("the quick load", () => {
  it("asks first, with the date of the quick save, and stays by default", () => {
    connect();
    act(() => {
      askQuickLoad();
    });
    expect(find("quick-load-confirm").getAttribute("role")).toBe("alertdialog");
    expect(find("quick-load-confirm").querySelector('[data-value="quick-date"]')?.textContent).toContain("год 2");
    expect(document.activeElement).toBe(find("quick-load-stay"));
    click("quick-load-stay");
    expect(calls).toEqual(["setOpen true", "setOpen false"]);
    act(() => {
      askQuickLoad();
    });
    click("quick-load-accept");
    expect(calls.slice(2)).toEqual(["setOpen true", "quickLoad", "setOpen false"]);
  });

  it("says how to make a quick save when there is none, and offers nothing to load", () => {
    connect({ quickSave: null });
    click("menu-button");
    expect((find("menu-quick-load") as HTMLButtonElement).disabled).toBe(true);
    expect(find("menu-quick-load").textContent).toContain("Быстрого сохранения пока нет");
    click("menu-resume");
    act(() => {
      askQuickLoad();
    });
    expect(find("quick-load-confirm").textContent).toContain("Ctrl+S");
    expect(query("quick-load-accept")).toBeNull();
  });
});

describe("the saves list of the menu", () => {
  it("loads, copies and deletes through the shell, and Escape goes back to the list of the menu", () => {
    connect();
    click("menu-button");
    click("menu-saves");
    expect(query("menu-saves-screen")).not.toBeNull();
    click("save-load-city-1/manual/7");
    click("save-export-city-1/quick/0");
    click("save-delete-city-1/quick/0");
    // Escape answers the question first, then closes the list; the menu itself stays.
    press(find("saves-confirm-keep"), "Escape");
    expect(query("saves-confirm")).toBeNull();
    expect(query("menu-saves-screen")).not.toBeNull();
    click("save-delete-city-1/quick/0");
    click("saves-confirm-delete");
    expect(calls).toEqual(["setOpen true", "loadSave city-1/manual/7", "exportSave city-1/quick/0", "deleteSave city-1/quick/0"]);
    press(find("saves-close"), "Escape");
    expect(query("menu-saves-screen")).toBeNull();
    expect(query("game-menu")).not.toBeNull();
  });
});

describe("the notice after a save", () => {
  const done: SaveNoticeSample = { id: 4, tone: "done", textKey: "ui.save.done.named", textParams: { name: "Перед разливом" } };
  const failed: SaveNoticeSample = { id: 5, tone: "failed", textKey: "save.quota.full", nextKey: "save.next.freeSpace", actionKey: "ui.saves.openOlder" };

  it("says what was written, quietly", () => {
    connect({ notice: done });
    expect(find("save-notice").getAttribute("role")).toBe("status");
    expect(find("save-notice").querySelector('[data-value="text"]')?.textContent).toBe("Сохранено: «Перед разливом».");
    expect(find("save-notice").querySelector('[data-value="next"]')).toBeNull();
    click("save-notice-close");
    expect(calls).toEqual(["dismissNotice 4"]);
  });

  it("says what failed and the one next step, as an alert, with the step it offers", () => {
    connect({ notice: failed });
    expect(find("save-notice").getAttribute("role")).toBe("alert");
    expect(find("save-notice").dataset["tone"]).toBe("failed");
    expect(find("save-notice").querySelector('[data-value="text"]')?.textContent).toBe("На диске не хватило места, сохранение не записано.");
    expect(find("save-notice").querySelector('[data-value="next"]')?.textContent).toBe("Стоит освободить место или удалить ненужные сохранения и сохранить снова.");
    click("save-notice-action");
    expect(calls).toEqual(["noticeAction 5"]);
    send({ notice: null });
    expect(query("save-notice")).toBeNull();
  });
});

describe("every text of the menu", () => {
  it.each(["ru", "en"] as const)("is in the %s catalogue", (language) => {
    setLanguage(language);
    connect({ notice: { id: 1, tone: "failed", textKey: "ui.save.notLeft", nextKey: "save.next.exportCopy" } });
    click("menu-button");
    click("menu-save-as");
    click("save-name-cancel");
    click("menu-saves");
    click("saves-close");
    click("menu-resume");
    act(() => {
      askQuickLoad();
    });
    send({ quickSave: null, canSave: false });
    click("quick-load-stay");
    click("menu-button");
    expect(takeMissingKeys()).toEqual([]);
    if (language === "en") expect(root.textContent?.replace("Перед разливом", "")).not.toMatch(/[\u0400-\u04FF]/);
  });
});

describe("the front screens beside the menu", () => {
  it("offers no settings on the title until there are settings", () => {
    const props = { calendar, version: "0.4.2", continueSave: null, onContinue: () => undefined, onNewGame: () => undefined, onLoad: () => undefined };
    act(() => {
      render(h(TitleScreen, props), root);
    });
    expect([...root.querySelectorAll("button")].map((button) => button.dataset["testid"])).toEqual(["title-new", "title-load"]);
  });

  it("calls a quick save by its name and tells two cities of one town apart by their numbers", () => {
    act(() => {
      render(
        h(SavesScreen, {
          calendar, currentVersion: "0.4.2", storageNotice: false, timeZone: "UTC",
          cities: [city("city-1", 1, [quick]), city("city-2", 2, [named])],
          onLoad: () => undefined, onExport: () => undefined, onDelete: () => undefined, onImport: () => undefined,
          onNewGame: () => undefined, onDismissNotice: () => undefined, onClose: () => undefined,
        }),
        root,
      );
    });
    expect(find("save-row-city-1/quick/0").textContent).toContain("Быстрое сохранение");
    expect(find("saves-city-city-1").querySelector("h2, h3")?.textContent).toMatch(/, город 1$/);
    expect(find("saves-city-city-2").querySelector("h2, h3")?.textContent).toMatch(/, город 2$/);
    expect(takeMissingKeys()).toEqual([]);
  });
});
