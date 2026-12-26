// @vitest-environment happy-dom
import { textCatalogues } from "@rc/content";
import { h, render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { SaveCity, SaveEntry } from "../front";
import { shippedCalendar } from "../mock/mockCalendar";
import { createMockFrontBridge, latestGoodSave, mockSaveCities, type MockFrontBridge } from "../mock/mockFront";
import { mountFront, type FrontHandle } from "../mountFront";
import { pseudoLongCatalogue } from "../text/pseudoLong";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { SavesScreen, type SavesScreenProps } from "./SavesScreen";

const calendar = shippedCalendar();
const names = { beforeBuild: "Перед большой стройкой", laptopCopy: "Копия с ноутбука", firstHarvest: "Первый урожай" };
const cities = mockSaveCities(calendar, names);

let root: HTMLElement;
let calls: string[];

const query = (id: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const find = (id: string): HTMLElement => {
  const element = query(id);
  if (element === null) throw new Error(`no element with data-testid ${id}`);
  return element;
};
const text = (id: string): string => find(id).textContent ?? "";
const value = (row: string, name: string): string => find(row).querySelector(`[data-value="${name}"]`)?.textContent ?? "";
const click = (id: string): void => {
  act(() => {
    find(id).click();
  });
};
const press = (target: Element, key: string): void => {
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
};

function show(patch: Partial<SavesScreenProps> = {}): void {
  const props: SavesScreenProps = {
    calendar,
    currentVersion: "0.4.2",
    cities,
    storageNotice: false,
    timeZone: "UTC",
    onLoad: (id) => calls.push(`load ${id}`),
    onExport: (id) => calls.push(`export ${id}`),
    onDelete: (id) => calls.push(`delete ${id}`),
    onImport: () => calls.push("import"),
    onNewGame: () => calls.push("new"),
    onDismissNotice: () => calls.push("dismiss"),
    onClose: () => calls.push("close"),
    ...patch,
  };
  act(() => {
    render(h(SavesScreen, props), root);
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

describe("saves screen: the list (FR-SAVE-05)", () => {
  it("groups saves by city, in the order it was given, with the mission and a count", () => {
    show();
    const groups = [...root.querySelectorAll<HTMLElement>('[data-testid^="saves-city-"]')];
    expect(groups.map((group) => group.dataset.testid)).toEqual(["saves-city-tehal", "saves-city-soku", "saves-city-naveth"]);
    expect(groups.map((group) => group.querySelector("h2")?.textContent)).toEqual(["Техал", "Излучина Соку", "Навеф"]);
    expect(text("saves-city-naveth")).toContain("Миссия: Первая борозда");
    expect(text("saves-city-naveth")).toContain("2 сохранения");
    expect(text("saves-city-tehal")).toContain("3 сохранения");
    const rows = [...find("saves-city-tehal").querySelectorAll<HTMLElement>("li[data-kind]")];
    expect(rows.map((row) => row.dataset.testid)).toEqual(["save-row-tehal-auto-2", "save-row-tehal-manual-1", "save-row-tehal-year-6"]);
    expect(text("saves-summary")).toBe("3 города · 8 сохранений");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("shows the kind by glyph and word, the in-game date, residents, play time and the real date", () => {
    show();
    const auto = "save-row-tehal-auto-2";
    expect(find(auto).dataset.kind).toBe("auto");
    expect(find(auto).querySelector('svg[data-glyph="auto"]')).not.toBeNull();
    expect(value(auto, "kind")).toBe("Автосохранение");
    expect(value(auto, "game-day")).toBe("День 14 · Росток");
    expect(value(auto, "game-season")).toBe("Зеленя · год 6");
    expect(value(auto, "population")).toBe("742");
    expect(value(auto, "play-time")).toBe("6 ч 12 мин");
    expect(value(auto, "saved-at")).toMatch(/^22 дек\. 2026 г\.,? 21:47$/);
    expect(find(auto).querySelector("time")?.getAttribute("datetime")).toBe("2026-12-22T21:47:00.000Z");

    const manual = "save-row-tehal-manual-1";
    expect(find(manual).querySelector('svg[data-glyph="manual"]')).not.toBeNull();
    expect(value(manual, "kind")).toBe("Ручное сохранение");
    expect(value(manual, "name")).toBe("«Перед большой стройкой»");

    const checkpoint = "save-row-tehal-year-6";
    expect(find(checkpoint).querySelector('svg[data-glyph="checkpoint"]')).not.toBeNull();
    expect(value(checkpoint, "kind")).toBe("Годовая отметка");
    expect(value(checkpoint, "game-day")).toBe("День 1 · Первовод");
    expect(value(checkpoint, "game-season")).toBe("Половодье · год 6");
    expect(value("save-row-naveth-year-3", "play-time")).toBe("58 мин");
  });

  it("follows the language: words, plural forms, number and date formats", () => {
    show();
    act(() => {
      setLanguage("en");
    });
    expect(text("saves-summary")).toBe("3 towns · 8 saves");
    expect(value("save-row-tehal-auto-2", "kind")).toBe("Autosave");
    expect(value("save-row-tehal-auto-2", "game-day")).toBe("Day 14 · Sprout");
    expect(value("save-row-tehal-auto-2", "play-time")).toBe("6 h 12 min");
    expect(value("save-row-tehal-auto-2", "saved-at")).toMatch(/^Dec 22, 2026,? 0?9:47\sPM$/);
    expect(value("save-row-tehal-manual-1", "name")).toBe("“Перед большой стройкой”");
    expect(text("save-load-tehal-auto-2")).toBe("Load");
    expect(text("save-export-tehal-auto-2")).toBe("Keep a copy");
    expect(text("saves-import")).toBe("Bring a copy back");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("writes a dash for what a record does not hold", () => {
    const bare: SaveEntry = {
      id: "bare", kind: "auto", year: null, dayOfYear: null, population: null, playSeconds: null,
      savedAtMs: Date.UTC(2026, 0, 5, 8, 3), condition: "damaged",
    };
    const city: SaveCity = { id: "one", townKey: "mission.m01_first_furrow.town", missionKey: "mission.m01_first_furrow.title", saves: [bare] };
    show({ cities: [city] });
    expect(value("save-row-bare", "game-day")).toBe("—");
    expect(value("save-row-bare", "population")).toBe("—");
    expect(value("save-row-bare", "play-time")).toBe("—");
    expect(find("save-row-bare").querySelector("[data-dial-day]")?.getAttribute("data-dial-day")).toBe("none");
    expect(text("saves-summary")).toBe("1 город · 1 сохранение");
  });

  it("formats large numbers and long play times", () => {
    const big: SaveEntry = {
      id: "big", kind: "checkpoint", year: 31, dayOfYear: 0, population: 3512, playSeconds: 43_500, savedAtMs: 0, condition: "good",
    };
    const city: SaveCity = { id: "one", townKey: "mission.m01_first_furrow.town", missionKey: "mission.m01_first_furrow.title", saves: [big] };
    show({ cities: [city] });
    expect(value("save-row-big", "population")).toBe("3\u202F512");
    expect(value("save-row-big", "play-time")).toBe("12 ч 05 мин");
  });
});

describe("saves screen: knots on a cord", () => {
  const knot = (row: string): HTMLElement => {
    const found = find(row).querySelector<HTMLElement>("[data-knot]");
    if (found === null) throw new Error(`no knot in ${row}`);
    return found;
  };

  const kindSign = (where: HTMLElement, kind: string): HTMLElement | null => where.querySelector(`svg[data-glyph="${kind}"]`)?.closest<HTMLElement>("[title]") ?? null;

  it("gives every save one knot, and beside it the sign of its kind with the kind's tip", () => {
    show();
    const rows = [...root.querySelectorAll<HTMLElement>("li[data-kind]")];
    expect(rows.length).toBe(8);
    for (const row of rows) {
      const knots = row.querySelectorAll<HTMLElement>("[data-knot]");
      expect(knots.length).toBe(1);
      expect(kindSign(row, row.dataset.kind ?? "")).not.toBeNull();
    }
    expect(kindSign(find("save-row-tehal-auto-2"), find("save-row-tehal-auto-2").dataset.kind ?? "")?.title).toBe("Игра записала его сама, пока вы играли");
    expect(kindSign(find("save-row-tehal-manual-1"), find("save-row-tehal-manual-1").dataset.kind ?? "")?.title).toBe("Вы записали его сами");
    expect(kindSign(find("save-row-tehal-year-6"), find("save-row-tehal-year-6").dataset.kind ?? "")?.title).toBe("Игра записывает её в начале каждого года");
  });

  it("ties the knot of a save that loads and leaves loose the knot of one that does not", () => {
    show();
    expect(knot("save-row-tehal-auto-2").dataset.knot).toBe("tied");
    expect(knot("save-row-soku-year-8").dataset.knot).toBe("tied");
    expect(knot("save-row-soku-auto-3").dataset.knot).toBe("loose");
    expect(knot("save-row-soku-copy").dataset.knot).toBe("loose");
    // Developer commands are a mark of the city, not a fault of the save.
    expect(knot("save-row-naveth-manual-1").dataset.knot).toBe("tied");
  });

  it("strings the knots of one city as one list, the first cell of every row", () => {
    show();
    for (const city of ["tehal", "soku", "naveth"]) {
      const lists = find(`saves-city-${city}`).querySelectorAll("ul");
      const rows = [...(lists[0]?.children ?? [])].filter((row) => row.matches("li[data-kind]"));
      expect(rows.length).toBeGreaterThan(1);
      for (const row of rows) expect(row.firstElementChild?.querySelector("[data-knot]")).not.toBeNull();
    }
  });

  it("shows the knot of the save in the question before a delete", () => {
    show();
    click("save-delete-soku-auto-3");
    const asked = find("saves-confirm").querySelector<HTMLElement>("[data-knot]");
    expect(asked?.dataset.knot).toBe("loose");
    expect(kindSign(find("saves-confirm"), "auto")).not.toBeNull();
  });
});

describe("saves screen: saves that cannot be loaded, and marks", () => {
  it("keeps a damaged save listed and labelled, with loading off and 'keep a copy' on (FR-SAVE-07)", () => {
    show();
    const row = find("save-row-soku-auto-3");
    expect(row.dataset.condition).toBe("damaged");
    expect(row.querySelector('[data-mark="damaged"]')?.textContent).toBe("Повреждено");
    expect(text("save-notes-soku-auto-3")).toContain("Это сохранение не удалось прочесть, поэтому загрузить его нельзя.");
    const load = find("save-load-soku-auto-3") as HTMLButtonElement;
    expect(load.disabled).toBe(true);
    expect(load.getAttribute("aria-describedby")).toContain(find("save-notes-soku-auto-3").id);
    click("save-load-soku-auto-3");
    click("save-export-soku-auto-3");
    expect(calls).toEqual(["export soku-auto-3"]);
    expect((find("save-export-soku-auto-3") as HTMLButtonElement).disabled).toBe(false);
    expect((find("save-delete-soku-auto-3") as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows a save from a newer version as not loadable, with the reason (FR-SAVE-08)", () => {
    show();
    const row = find("save-row-soku-copy");
    expect(row.dataset.condition).toBe("newer");
    expect(row.querySelector('[data-mark="newer"]')?.textContent).toBe("Из новой версии");
    expect(text("save-notes-soku-copy")).toContain("Записано версией 0.5.0, а у вас версия 0.4.2. Обновите игру, чтобы загрузить его.");
    expect((find("save-load-soku-copy") as HTMLButtonElement).disabled).toBe(true);
    click("save-load-soku-copy");
    expect(calls).toEqual([]);
    act(() => {
      setLanguage("en");
    });
    expect(text("save-notes-soku-copy")).toContain("Saved by version 0.5.0; you have version 0.4.2.");
  });

  it("marks a save made with developer commands, and still loads it (FR-SAVE-16)", () => {
    show();
    const row = find("save-row-naveth-manual-1");
    expect(row.dataset.dev).toBe("yes");
    expect(row.querySelector('[data-mark="dev"]')?.textContent).toBe("Команды разработчика");
    expect(text("save-notes-naveth-manual-1")).toContain("В этом городе применяли команды разработчика.");
    expect((find("save-load-naveth-manual-1") as HTMLButtonElement).disabled).toBe(false);
    click("save-load-naveth-manual-1");
    expect(calls).toEqual(["load naveth-manual-1"]);
  });

  it("puts no mark and no note on an ordinary save", () => {
    show();
    const row = find("save-row-tehal-auto-2");
    expect(row.dataset.condition).toBe("good");
    expect(row.dataset.dev).toBe("no");
    expect(row.querySelector("[data-mark]")).toBeNull();
    expect(query("save-notes-tehal-auto-2")).toBeNull();
  });
});

describe("saves screen: actions", () => {
  it("loads and keeps a copy through the callbacks", () => {
    show();
    click("save-load-tehal-year-6");
    click("save-export-tehal-manual-1");
    expect(calls).toEqual(["load tehal-year-6", "export tehal-manual-1"]);
  });

  it("keeps the word of every action in its button, and a tip on the two that may show a glyph alone", () => {
    show();
    for (const id of ["tehal-auto-2", "soku-auto-3"]) {
      expect(text(`save-export-${id}`)).toBe("Копия в файл");
      expect(text(`save-delete-${id}`)).toBe("Удалить");
      expect(find(`save-export-${id}`).title).toBe("Записать копию этого сохранения в файл, который вы выберете");
      expect(find(`save-delete-${id}`).title).toBe("Удалить это сохранение. Игра сначала спросит.");
      expect(find(`save-export-${id}`).querySelector('svg[data-glyph="export"]')?.getAttribute("aria-hidden")).toBe("true");
      expect(find(`save-delete-${id}`).querySelector('svg[data-glyph="delete"]')?.getAttribute("aria-hidden")).toBe("true");
    }
    act(() => {
      setLanguage("en");
    });
    expect(find("save-delete-tehal-auto-2").title).toBe("Delete this save. The game asks first.");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("asks before a delete; 'Keep' has the focus and nothing is deleted by it (FR-UI-12)", () => {
    show();
    expect(query("saves-confirm")).toBeNull();
    find("save-delete-tehal-manual-1").focus();
    click("save-delete-tehal-manual-1");
    expect(calls).toEqual([]);
    const dialog = find("saves-confirm");
    expect(dialog.getAttribute("role")).toBe("alertdialog");
    expect(dialog.textContent).toContain("Удалить это сохранение?");
    expect(dialog.textContent).toContain("Техал");
    expect(dialog.textContent).toContain("«Перед большой стройкой»");
    expect(dialog.textContent).toContain("День 20 · Грязник · год 6");
    expect(document.activeElement).toBe(find("saves-confirm-keep"));
    expect(root.querySelector("section[inert]")).not.toBeNull();
    click("saves-confirm-keep");
    expect(query("saves-confirm")).toBeNull();
    expect(calls).toEqual([]);
    expect(document.activeElement).toBe(find("save-delete-tehal-manual-1"));
    expect(root.querySelector("section[inert]")).toBeNull();
  });

  it("deletes once after the confirmation", () => {
    show();
    click("save-delete-soku-auto-3");
    click("saves-confirm-delete");
    expect(calls).toEqual(["delete soku-auto-3"]);
    expect(query("saves-confirm")).toBeNull();
  });

  it("keeps the focus between the two answers, and Escape keeps the save", () => {
    show();
    click("save-delete-tehal-auto-2");
    press(find("saves-confirm-keep"), "Tab");
    expect(document.activeElement).toBe(find("saves-confirm-delete"));
    press(find("saves-confirm-delete"), "Tab");
    expect(document.activeElement).toBe(find("saves-confirm-keep"));
    press(find("saves-confirm-keep"), "Escape");
    expect(query("saves-confirm")).toBeNull();
    expect(calls).toEqual([]);
  });

  it("brings a copy back and closes through the callbacks; Escape closes too", () => {
    show();
    click("saves-import");
    click("saves-close");
    press(find("saves-screen"), "Escape");
    expect(calls).toEqual(["import", "close", "close"]);
    expect(find("saves-close").getAttribute("aria-label")).toBe("Закрыть");
  });

  it("gives every control a data-testid of its own", () => {
    show({ storageNotice: true });
    click("save-delete-tehal-auto-2");
    const ids = [...root.querySelectorAll("button")].map((button) => button.dataset.testid ?? "");
    expect(ids.every((id) => id !== "")).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("saves-confirm-keep");
    expect(ids.filter((id) => id.startsWith("save-load-")).length).toBe(8);
    expect(ids.filter((id) => id.startsWith("save-export-")).length).toBe(8);
    expect(ids.filter((id) => id.startsWith("save-delete-")).length).toBe(8);
  });
});

describe("saves screen: the layout of a row", () => {
  // happy-dom does no layout, so the widths the component measures are given here: the
  // list is `needs[layout]` wide in each layout, and the sheet has room for `room`.
  function measured(needs: Readonly<Record<string, number>>, room: number): string | undefined {
    show();
    const table = find("saves-table");
    const box = table.parentElement as HTMLElement;
    Object.defineProperty(box, "clientWidth", { configurable: true, get: () => room });
    Object.defineProperty(box, "scrollWidth", { configurable: true, get: () => needs[table.dataset.layout ?? ""] ?? 0 });
    show();
    return table.dataset.layout;
  }

  it("keeps everything on one line when it fits", () => {
    expect(measured({ wide: 900, tight: 800, compact: 600 }, 900)).toBe("wide");
  });

  it("shows 'keep a copy' and 'delete' by glyph when the words do not fit on the line", () => {
    expect(measured({ wide: 900, tight: 800, compact: 600 }, 820)).toBe("tight");
    expect(text("save-export-tehal-auto-2")).toBe("Копия в файл");
    expect(text("save-delete-tehal-auto-2")).toBe("Удалить");
  });

  it("moves the actions to a line of their own when even that does not fit", () => {
    expect(measured({ wide: 900, tight: 800, compact: 600 }, 700)).toBe("compact");
    expect(measured({ wide: 900, tight: 800, compact: 600 }, 300)).toBe("compact");
  });
});

describe("saves screen: the empty state and the notice", () => {
  it("offers a new game and 'bring a copy back' right in the empty state", () => {
    show({ cities: [] });
    expect(text("saves-empty")).toContain("Сохранений пока нет");
    expect(text("saves-empty")).toContain("Игра сохраняется сама, пока вы играете.");
    expect(text("saves-empty")).toContain("Если у вас есть копия в файле, её можно добавить сюда.");
    expect(root.querySelector("li[data-kind]")).toBeNull();
    expect(query("saves-summary")).toBeNull();
    expect(query("saves-table")).toBeNull();
    expect(root.querySelector("section")?.dataset.empty).toBe("yes");
    const actions = [...find("saves-empty").querySelectorAll("button")].map((found) => found.dataset.testid);
    expect(actions).toEqual(["saves-new", "saves-import"]);
    expect(text("saves-new")).toBe("Новая игра");
    expect(text("saves-import")).toBe("Добавить из файла");
    // One "bring a copy back" on the screen: with no list, it stands among the first steps.
    expect(root.querySelectorAll('[data-testid="saves-import"]').length).toBe(1);
    click("saves-new");
    click("saves-import");
    click("saves-close");
    expect(calls).toEqual(["new", "import", "close"]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("names the empty state's actions in the other language too", () => {
    show({ cities: [] });
    act(() => {
      setLanguage("en");
    });
    expect(text("saves-new")).toBe("New game");
    expect(text("saves-import")).toBe("Bring a copy back");
    expect(text("saves-empty")).toContain("If you have a copy in a file, you can bring it back here.");
    expect(takeMissingKeys()).toEqual([]);
  });

  it("keeps 'bring a copy back' in the head, and offers no new game, when there are saves", () => {
    show();
    expect(query("saves-empty")).toBeNull();
    expect(query("saves-new")).toBeNull();
    expect(root.querySelector("section")?.dataset.empty).toBe("no");
    expect(find("saves-import").closest("header")).not.toBeNull();
  });

  it("shows the notice about browser storage only when asked, and reports the dismissal (FR-SAVE-11)", () => {
    show();
    expect(query("saves-notice")).toBeNull();
    show({ storageNotice: true });
    expect(text("saves-notice")).toContain("Где лежат сохранения");
    expect(text("saves-notice")).toContain("Установите игру как приложение и время от времени записывайте копию в файл.");
    click("saves-notice-dismiss");
    expect(calls).toEqual(["dismiss"]);
  });

  it("finds every text in the pseudo-long catalogue too", () => {
    setCatalogueOverride(pseudoLongCatalogue(textCatalogues.ru));
    show({ storageNotice: true });
    click("save-delete-tehal-auto-2");
    expect(value("save-row-soku-copy", "kind").startsWith("Ручное сохранение ")).toBe(true);
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("front screens over the mock bridge", () => {
  let bridge: MockFrontBridge;
  let ui: FrontHandle | null = null;

  beforeEach(() => {
    bridge = createMockFrontBridge(calendar, { cities, continueSave: latestGoodSave(cities) });
    act(() => {
      ui = mountFront(root, bridge, { language: "ru", timeZone: "UTC" });
    });
  });

  afterEach(() => {
    act(() => {
      ui?.unmount();
    });
    ui = null;
  });

  it("continues the newest good save, and opens and closes the saves screen", () => {
    expect(root.lang).toBe("ru");
    expect(text("title-continue-town")).toBe("Техал");
    click("title-continue");
    click("title-new");
    // Without the shell's settings behind it the title has no such entry.
    expect(query("title-settings")).toBeNull();
    expect(bridge.calls).toEqual(["continue tehal-auto-2", "new"]);
    click("title-load");
    expect(query("title-screen")).toBeNull();
    expect(text("saves-summary")).toBe("3 города · 8 сохранений");
    click("saves-close");
    expect(query("saves-screen")).toBeNull();
    expect(query("title-screen")).not.toBeNull();
  });

  it("follows the bridge: a deleted save leaves the list, a dismissed notice does not return", () => {
    click("title-load");
    expect(query("saves-notice")).not.toBeNull();
    click("saves-notice-dismiss");
    expect(query("saves-notice")).toBeNull();
    click("save-load-tehal-year-6");
    click("save-export-soku-auto-3");
    click("saves-import");
    for (const id of ["naveth-manual-1", "naveth-year-3"]) {
      click(`save-delete-${id}`);
      click("saves-confirm-delete");
    }
    expect(bridge.calls).toEqual([
      "dismiss-notice", "load tehal-year-6", "export soku-auto-3", "import", "delete naveth-manual-1", "delete naveth-year-3",
    ]);
    expect(query("saves-city-naveth")).toBeNull();
    expect(text("saves-summary")).toBe("2 города · 6 сохранений");
  });

  it("shows the title without Continue when the last good save is gone", () => {
    act(() => {
      bridge.set({ cities: [], continueSave: null });
    });
    expect(query("title-continue")).toBeNull();
    act(() => {
      ui?.show("saves");
    });
    expect(query("saves-empty")).not.toBeNull();
    click("saves-new");
    click("saves-import");
    expect(bridge.calls).toEqual(["new", "import"]);
    act(() => {
      ui?.setScale(130);
    });
    expect(document.documentElement.style.fontSize).toBe("130%");
  });
});
