// @vitest-environment happy-dom
// The menu of a running game: its button, its list, the name of a save, the question before
// a quick load, the notice after a save, and the entries of the front screens that changed
// with it (a quick save and a numbered city in the saves list).
import { h, render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { closeTopLayer } from "../actions";
import type { SaveCity, SaveEntry } from "../front";
import { askQuickLoad, connectGameMenu, menuPage, quickSaveKey, type GameMenuBridge, type GameMenuState, type SaveNoticeSample } from "../gameMenu";
import { connectNewVersion, type NewVersionState } from "../newVersion";
import { shippedCalendar } from "../mock/mockCalendar";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { GameMenu, MenuButton, NewVersionCard, SaveNotice } from "./GameMenu";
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
    toTitle: note("toTitle"), beginMission: note("beginMission"), loadSave: note("loadSave"), exportSave: note("exportSave"), deleteSave: note("deleteSave"), importSave: note("importSave"),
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
  return h("div", null, h(MenuButton, null), h(SaveNotice, null), h(NewVersionCard, null), h(GameMenu, null));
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
    connectGameMenu(null);
    render(null, root);
  });
});

describe("the card of a new version", () => {
  it("offers to save and reload, says when the town was not saved, gives way to a word about a save, and can be put away", () => {
    connect();
    let tell: ((state: NewVersionState | null) => void) | null = null;
    const say = (state: NewVersionState | null): void => act(() => tell?.(state)) as unknown as void;
    act(() =>
      connectNewVersion({
        subscribe(listener) {
          tell = listener;
          listener(null);
          return () => undefined;
        },
        apply: () => void calls.push("apply"),
      }),
    );
    expect(query("update-card")).toBeNull();
    say("ready");
    click("update-apply");
    expect(calls).toEqual(["apply"]);
    say("saving");
    expect((find("update-apply") as HTMLButtonElement).disabled).toBe(true);
    say("failed");
    expect(find("update-card").textContent).toContain("не сохранился");
    send({ notice: { id: 1, tone: "done", textKey: "ui.save.done.quick" } });
    expect(query("update-card")).toBeNull();
    send({ notice: null });
    click("update-close");
    expect(query("update-card")).toBeNull();
    act(() => connectNewVersion(null));
    expect(takeMissingKeys()).toEqual([]);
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

  it("saves at the quick save's key from any page, and closes so that the word about the save is seen", () => {
    connect();
    act(() => quickSaveKey());
    for (const entry of ["menu-resume", "menu-saves"]) {
      click("menu-button");
      if (entry !== "menu-resume") click(entry);
      act(() => quickSaveKey());
      expect(menuPage.value).toBe("closed");
    }
    // Over a name it saves under that name, as the page's own button does.
    click("menu-button");
    click("menu-save-as");
    const field = find("save-name-field") as HTMLInputElement;
    act(() => {
      field.value = "Перед";
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => quickSaveKey());
    expect(calls.filter((call) => !call.startsWith("setOpen"))).toEqual(["quickSave", "quickSave", "quickSave", "saveAs Перед"]);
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
    // A bare "4 мин" said nothing (browser round 2, evening builder D-9).
    expect(find("quick-load-confirm").querySelector('[data-value="quick-date"]')?.textContent).toMatch(/ · сыграно .*мин$/);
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

describe("the other towns in the menu", () => {
  it("goes on with another town, begins a mission that waits, and does not offer to begin a town anew", () => {
    connect({
      towns: [{ saveId: "city-1/auto/1", townKey: "mission.m01_first_furrow.town", year: 5, dayOfYear: 3 }],
      offered: [
        { id: "m02_clay_and_reed", titleKey: "mission.m02_clay_and_reed.title" },
        { id: "m01_first_furrow", titleKey: "mission.m01_first_furrow.title", begun: true },
      ],
    });
    click("menu-button");
    expect(find("menu-town-0").textContent).toMatch(/^Продолжить: Навеф.*год 5$/);
    expect(query("menu-mission-m01_first_furrow")).toBeNull();
    calls = [];
    click("menu-mission-m02_clay_and_reed");
    click("menu-town-0");
    expect(calls).toEqual(["beginMission m02_clay_and_reed", "loadSave city-1/auto/1"]);
    expect(takeMissingKeys()).toEqual([]);
  });
});
