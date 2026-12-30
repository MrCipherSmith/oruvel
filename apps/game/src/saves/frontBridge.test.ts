// The front bridge over a save store in memory: the list, "Continue", what is refused and
// why, copies out and back, deleting, the notice about where the saves are kept.
import type { LoadedSave } from "@rc/save";
import type { Sim } from "@rc/sim-core";
import type { FrontState, OfferedMission } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { autosaveRing, checkpointRing, quickSlot } from "./cities";
import { PROTECTION_META, copyFileName, createFrontBridge, openNewest, type CityStart, type FrontBridgeOptions, type FrontNotice } from "./frontBridge";
import { MISSION, content, damage, fromNewerVersion, memoryFiles, missions, revive, stampOf, testStore, town, type TestStore } from "./testSupport";

const { calendar } = content;

function setup(store: TestStore = testStore(), protect?: () => Promise<boolean | null>, later: Partial<Pick<FrontBridgeOptions<Sim>, "offered" | "prepare" | "renewal" | "won">> = {}) {
  const files = memoryFiles();
  const opened: CityStart<Sim>[] = [];
  const notices: (FrontNotice | null)[] = [];
  const states: FrontState[] = [];
  const bridge = createFrontBridge<Sim>({
    saves: store.saves, storage: store.storage, calendar, version: "test-build", missions, revive, files,
    ...(protect === undefined ? {} : { protect }),
    ...later,
    open: (start) => void opened.push(start),
    notify: (notice) => void notices.push(notice),
  });
  bridge.subscribe((state) => void states.push(state));
  const lastNotice = (): FrontNotice | null => notices[notices.length - 1] ?? null;
  const ids = (): string[] => bridge.state().cities.flatMap((city) => city.saves.map((save) => save.id));
  const condition = (id: string): string | undefined => bridge.state().cities.flatMap((city) => city.saves).find((save) => save.id === id)?.condition;
  return { store, files, opened, notices, states, bridge, lastNotice, ids, condition };
}

/** A city with three saves: an autosave, a save under a name, and a newer autosave. */
async function played(store: TestStore): Promise<{ early: Sim; late: Sim }> {
  const early = town(6, 5);
  const late = town(9, 40);
  await store.saves.autosave(autosaveRing("city-1"), early.serialize(), stampOf(early, "auto", 100));
  await store.saves.save("city-1/manual/5", early.serialize(), stampOf(early, "manual", 200, "First road"), { mode: "create" });
  await store.saves.autosave(autosaveRing("city-1"), late.serialize(), stampOf(late, "auto", 300));
  return { early, late };
}

const loadedOf = (start: CityStart<Sim> | undefined): LoadedSave<Sim> => {
  if (start?.kind !== "loaded") throw new Error("no city was opened from a save");
  return start.loaded;
};

describe("the list of the front bridge", () => {
  it("is empty on an empty store and offers nothing to continue", async () => {
    const f = setup();
    await f.bridge.idle();
    expect(f.bridge.state()).toEqual({ continueSave: null, cities: [], storageNotice: false });
    expect(f.notices).toEqual([]);
  });

  it("shows every save of the store and the newest good one to continue", async () => {
    const store = testStore();
    const { late } = await played(store);
    const f = setup(store);
    await f.bridge.idle();
    expect(f.ids()).toEqual(["city-1/auto/1", "city-1/manual/5", "city-1/auto/0"]);
    const { yearIndex, monthIndex, dayIndex } = late.view.date();
    expect(f.bridge.state().continueSave).toEqual({
      saveId: "city-1/auto/1", townKey: "mission.m01.town", year: yearIndex + 1, dayOfYear: monthIndex * calendar.daysPerMonth + dayIndex,
    });
    expect(f.states[f.states.length - 1]).toBe(f.bridge.state());
  });

  it("keeps the limits of the rotation: three autosaves, three checkpoints, every save under a name", async () => {
    const store = testStore();
    const sim = town();
    for (let i = 0; i < 5; i++) {
      await store.saves.autosave(autosaveRing("city-1"), sim.serialize(), stampOf(sim, "auto", 100 + i));
      await store.saves.autosave(checkpointRing("city-1"), sim.serialize(), stampOf(sim, "checkpoint", 200 + i));
      await store.saves.save(`city-1/manual/${String(i)}`, sim.serialize(), stampOf(sim, "manual", 300 + i, `save ${String(i)}`), { mode: "create" });
      await store.saves.save(quickSlot("city-1"), sim.serialize(), stampOf(sim, "manual", 400 + i), { mode: "replace" });
    }
    const f = setup(store);
    await f.bridge.idle();
    const saves = f.bridge.state().cities.flatMap((city) => city.saves);
    const count = (test: (save: (typeof saves)[number]) => boolean): number => saves.filter(test).length;
    expect(count((save) => save.kind === "auto")).toBe(3);
    expect(count((save) => save.kind === "checkpoint")).toBe(3);
    expect(count((save) => save.quick === true)).toBe(1);
    expect(count((save) => save.kind === "manual" && save.quick !== true)).toBe(5);
    // The three newest of each ring are the ones that stayed.
    expect(saves.filter((save) => save.kind === "auto").map((save) => save.savedAtMs)).toEqual([104, 103, 102]);
    expect(saves.filter((save) => save.kind === "checkpoint").map((save) => save.savedAtMs)).toEqual([204, 203, 202]);
  });
});

describe("Continue", () => {
  it("opens the newest save as it was written", async () => {
    const store = testStore();
    const { late } = await played(store);
    const f = setup(store);
    await f.bridge.idle();
    f.bridge.continueGame("city-1/auto/1");
    await f.bridge.idle();
    expect(f.opened).toHaveLength(1);
    expect(f.opened[0]).toMatchObject({ kind: "loaded", folder: "city-1", skipped: 0 });
    const loaded = loadedOf(f.opened[0]);
    expect(loaded.slotId).toBe("city-1/auto/1");
    expect(loaded.value.hash()).toBe(late.hash());
    // What is not the town comes back with it: the view and the Herald's log.
    expect(loaded.ui).toEqual({ camera: { x: 12, y: 5, zoom: 1.5 }, guidance: { log: ["herald.test"], guide: { step: 2 } } });
  });

  it("steps over a damaged newest save, marks it, and says that an older one was opened", async () => {
    const store = testStore();
    const { early } = await played(store);
    const f = setup(store);
    await f.bridge.idle();
    damage(store.storage, "city-1/auto/1");
    const kept = store.storage.records.get("city-1/auto/1");
    f.bridge.continueGame("city-1/auto/1");
    await f.bridge.idle();
    expect(f.opened[0]).toMatchObject({ kind: "loaded", folder: "city-1", skipped: 1 });
    expect(loadedOf(f.opened[0]).slotId).toBe("city-1/manual/5");
    expect(loadedOf(f.opened[0]).value.hash()).toBe(early.hash());
    // The damaged save is still there, byte for byte, and the list says what it is.
    expect(store.storage.records.get("city-1/auto/1")).toBe(kept);
    await f.bridge.refresh();
    expect(f.condition("city-1/auto/1")).toBe("damaged");
    expect(f.bridge.state().continueSave?.saveId).toBe("city-1/manual/5");
  });

  it("opens nothing older in silence when the newest save is from a newer version", async () => {
    const store = testStore();
    await played(store);
    await fromNewerVersion(store.storage, "city-1/auto/1", "build-of-next-year");
    const opened = await openNewest(store.saves, [], revive, "city-1/auto/1");
    expect(opened.loaded).toBeNull();
    expect(opened.failure?.reason).toBe("save.unsupported.versionTooNew");
    expect(opened.skipped).toBe(0);
  });

  it("says so when no save opens at all", async () => {
    const store = testStore();
    const sim = town();
    await store.saves.autosave(autosaveRing("city-1"), sim.serialize(), stampOf(sim, "auto", 100));
    const f = setup(store);
    await f.bridge.idle();
    damage(store.storage, "city-1/auto/0");
    f.bridge.continueGame("city-1/auto/0");
    await f.bridge.idle();
    expect(f.opened).toEqual([]);
    expect(f.lastNotice()).toMatchObject({ tone: "failed", textKey: "ui.saves.noneLoads", nextKey: "save.next.exportCopy" });
    expect(f.bridge.state().continueSave).toBeNull();
  });
});

describe("loading one save", () => {
  it("refuses a damaged save, keeps it, and offers the older good save of its city", async () => {
    const store = testStore();
    const { early } = await played(store);
    const f = setup(store);
    await f.bridge.idle();
    damage(store.storage, "city-1/auto/1");
    f.bridge.loadSave("city-1/auto/1");
    await f.bridge.idle();
    expect(f.opened).toEqual([]);
    expect(f.condition("city-1/auto/1")).toBe("damaged");
    const notice = f.lastNotice();
    expect(notice?.tone).toBe("failed");
    expect(notice?.textKey.startsWith("save.corrupt.")).toBe(true);
    expect(notice?.action?.labelKey).toBe("ui.saves.openOlder");
    // The offer is taken only when the player takes it.
    notice?.action?.run();
    await f.bridge.idle();
    expect(loadedOf(f.opened[0]).slotId).toBe("city-1/manual/5");
    expect(loadedOf(f.opened[0]).value.hash()).toBe(early.hash());
  });

  it("refuses a save from a newer version with the reason and one next step, and leaves it as it is", async () => {
    const store = testStore();
    await played(store);
    await fromNewerVersion(store.storage, "city-1/manual/5", "build-of-next-year");
    const before = store.storage.records.get("city-1/manual/5");
    const f = setup(store);
    await f.bridge.idle();
    expect(f.condition("city-1/manual/5")).toBe("newer");
    f.bridge.loadSave("city-1/manual/5");
    await f.bridge.idle();
    expect(f.opened).toEqual([]);
    expect(f.lastNotice()).toMatchObject({ tone: "failed", textKey: "save.unsupported.versionTooNew", nextKey: "save.next.updateGame" });
    expect(store.storage.records.get("city-1/manual/5")).toBe(before);
    expect(f.condition("city-1/manual/5")).toBe("newer");
  });

  it("still hands out a copy of a damaged save and of a newer one", async () => {
    const store = testStore();
    await played(store);
    await fromNewerVersion(store.storage, "city-1/manual/5", "build-of-next-year");
    damage(store.storage, "city-1/auto/1");
    const f = setup(store);
    await f.bridge.idle();
    f.bridge.loadSave("city-1/auto/1");
    f.bridge.exportSave("city-1/auto/1");
    f.bridge.exportSave("city-1/manual/5");
    await f.bridge.idle();
    expect(f.files.kept).toHaveLength(2);
    expect(f.files.kept.every((file) => file.bytes.byteLength > 100 && file.fileName.endsWith(".rcsave"))).toBe(true);
    expect(f.lastNotice()).toEqual({ tone: "done", textKey: "ui.saves.exported" });
  });

  it("opens one city only, until that one is let go", async () => {
    const store = testStore();
    await played(store);
    const f = setup(store);
    await f.bridge.idle();
    f.bridge.loadSave("city-1/manual/5");
    f.bridge.loadSave("city-1/auto/0");
    f.bridge.newGame();
    f.bridge.continueGame("city-1/auto/1");
    await f.bridge.idle();
    expect(f.opened.map((start) => (start.kind === "loaded" ? start.loaded.slotId : "new"))).toEqual(["city-1/manual/5"]);
    f.bridge.release();
    f.bridge.loadSave("city-1/auto/0");
    await f.bridge.idle();
    expect(f.opened).toHaveLength(2);
  });
});

describe("a new city", () => {
  it("gets a folder of its own beside the cities that are there", async () => {
    const empty = setup();
    empty.bridge.newGame();
    await empty.bridge.idle();
    expect(empty.opened).toEqual([{ kind: "new", folder: "city-1" }]);

    const store = testStore();
    await played(store);
    const f = setup(store);
    f.bridge.newGame();
    await f.bridge.idle();
    expect(f.opened).toEqual([{ kind: "new", folder: "city-2" }]);
    expect(f.ids()).toHaveLength(3); // nothing was replaced
  });
});

describe("a copy in a file", () => {
  it("comes back into an empty store as the same town: the state hash, the name, the view and the log", async () => {
    const store = testStore();
    const { early } = await played(store);
    const f = setup(store);
    await f.bridge.idle();
    f.bridge.exportSave("city-1/manual/5");
    await f.bridge.idle();
    const [file] = f.files.kept;
    expect(file?.fileName).toBe(copyFileName({ missionKey: "mission.m01.title" }, { year: 1, dayOfYear: f.bridge.state().cities[0]?.saves[1]?.dayOfYear ?? -1 }));
    expect(file?.fileName).toMatch(/^silt-and-sun-m01-year-1-day-\d+\.rcsave$/);

    // Another computer: nothing in its store.
    const other = setup();
    await other.bridge.idle();
    other.files.offered = file?.bytes ?? null;
    other.bridge.importSave();
    await other.bridge.idle();
    expect(other.lastNotice()).toEqual({ tone: "done", textKey: "ui.saves.imported" });
    const [imported] = other.ids();
    expect(imported?.startsWith("city-1/manual/")).toBe(true);
    expect(other.bridge.state().cities[0]?.saves[0]).toMatchObject({ name: "First road", kind: "manual", condition: "good" });
    other.bridge.loadSave(imported ?? "");
    await other.bridge.idle();
    const loaded = loadedOf(other.opened[0]);
    expect(loaded.value.hash()).toBe(early.hash());
    expect(loaded.value.view.tick).toBe(early.view.tick);
    expect(loaded.ui).toEqual({ camera: { x: 12, y: 5, zoom: 1.5 }, guidance: { log: ["herald.test"], guide: { step: 2 } } });
  });

  it("becomes a city of its own in a store that has cities, and replaces nothing", async () => {
    const store = testStore();
    await played(store);
    const f = setup(store);
    await f.bridge.idle();
    f.bridge.exportSave("city-1/auto/1");
    await f.bridge.idle();
    f.files.offered = f.files.kept[0]?.bytes ?? null;
    f.bridge.importSave();
    await f.bridge.idle();
    const cities = f.bridge.state().cities.map((city) => [city.id, city.saves.length, city.number]);
    expect(cities.sort()).toEqual([["city-1", 3, 1], ["city-2", 1, 2]]);
  });

  it("refuses a file that is no save, a damaged copy and a copy from a newer version, and stores none of them", async () => {
    const store = testStore();
    await played(store);
    const f = setup(store);
    await f.bridge.idle();
    f.bridge.exportSave("city-1/manual/5");
    await f.bridge.idle();
    const good = f.files.kept[0]?.bytes ?? new Uint8Array();

    const other = setup();
    await other.bridge.idle();
    other.files.offered = new TextEncoder().encode("this is a letter, not a save");
    other.bridge.importSave();
    await other.bridge.idle();
    expect(other.lastNotice()).toMatchObject({ tone: "failed", textKey: "save.corrupt.badMagic", nextKey: "save.next.otherFile" });

    const broken = good.slice();
    for (let i = broken.length - 40; i < broken.length - 24; i++) broken[i] = (broken[i] ?? 0) ^ 0xff;
    other.files.offered = broken;
    other.bridge.importSave();
    await other.bridge.idle();
    expect(other.lastNotice()?.tone).toBe("failed");
    expect(other.lastNotice()?.textKey.startsWith("save.corrupt.")).toBe(true);

    await fromNewerVersion(store.storage, "city-1/manual/5", "build-of-next-year");
    f.bridge.exportSave("city-1/manual/5");
    await f.bridge.idle();
    other.files.offered = f.files.kept[1]?.bytes ?? null;
    other.bridge.importSave();
    await other.bridge.idle();
    expect(other.lastNotice()).toMatchObject({ tone: "failed", textKey: "save.unsupported.versionTooNew", nextKey: "save.next.updateGame" });

    expect(other.ids()).toEqual([]);
    expect(other.store.storage.records.size).toBe(0);
  });

  it("does nothing when the chooser is closed, and says so when the file could not be handed over", async () => {
    const store = testStore();
    await played(store);
    const f = setup(store);
    await f.bridge.idle();
    f.bridge.importSave();
    await f.bridge.idle();
    expect(f.notices).toEqual([]);
    f.files.accepts = false;
    f.bridge.exportSave("city-1/manual/5");
    await f.bridge.idle();
    expect(f.lastNotice()).toEqual({ tone: "failed", textKey: "ui.saves.exportFailed", nextKey: "save.next.tryAgain" });
  });

  it("says nothing when the player closed the sheet instead of choosing a place for the copy", async () => {
    const store = testStore();
    await played(store);
    const f = setup(store);
    await f.bridge.idle();
    f.files.accepts = null;
    f.bridge.exportSave("city-1/manual/5");
    await f.bridge.idle();
    expect(f.notices).toEqual([]);
  });
});

describe("a file chooser that never answers", () => {
  it("does not hold up what is asked for after it", async () => {
    const store = testStore();
    await played(store);
    const f = setup(store);
    await f.bridge.idle();
    // An older browser does not say that the chooser was closed without a file.
    f.files.pick = () => new Promise(() => undefined);
    f.bridge.importSave();
    f.bridge.deleteSave("city-1/auto/0");
    f.bridge.loadSave("city-1/manual/5");
    await f.bridge.refresh(); // the store's own work; `idle` would wait for the chooser as well
    expect(f.ids()).toEqual(["city-1/auto/1", "city-1/manual/5"]);
    expect(f.opened).toHaveLength(1);
  });
});

describe("deleting", () => {
  it("removes the one save, and a save that is gone already is no failure", async () => {
    const store = testStore();
    await played(store);
    const f = setup(store);
    await f.bridge.idle();
    f.bridge.deleteSave("city-1/auto/1");
    f.bridge.deleteSave("city-1/auto/1");
    await f.bridge.idle();
    expect(f.ids()).toEqual(["city-1/manual/5", "city-1/auto/0"]);
    expect(f.notices).toEqual([]);
    expect(f.bridge.state().continueSave?.saveId).toBe("city-1/manual/5");
  });
});

describe("the notice about where the saves are kept (FR-SAVE-11)", () => {
  it("asks the browser once, shows the notice when the answer is no, and remembers that it was put away", async () => {
    const store = testStore();
    let asked = 0;
    const protect = (): Promise<boolean | null> => {
      asked++;
      return Promise.resolve(false);
    };
    const f = setup(store, protect);
    await f.bridge.idle();
    expect(f.bridge.state().storageNotice).toBe(true);
    const again = setup(store, protect);
    await again.bridge.idle();
    expect(again.bridge.state().storageNotice).toBe(true);
    expect(asked).toBe(1);
    again.bridge.dismissStorageNotice();
    await again.bridge.idle();
    expect(again.bridge.state().storageNotice).toBe(false);
    const later = setup(store, protect);
    await later.bridge.idle();
    expect(later.bridge.state().storageNotice).toBe(false);
    expect(asked).toBe(1);
    expect((await store.storage.readMeta(PROTECTION_META))).toMatchObject({ ok: true, value: { granted: false, dismissed: true } });
  });

  it("does not wait for the browser's answer: it may be a question the player has not seen", async () => {
    let answer: (granted: boolean) => void = () => undefined;
    const asked = new Promise<boolean>((done) => (answer = done));
    const store = testStore();
    const f = setup(store, () => asked);
    f.bridge.newGame();
    await f.bridge.idle();
    expect(f.opened).toEqual([{ kind: "new", folder: "city-1" }]);
    expect(f.bridge.state().storageNotice).toBe(false);
    expect((await store.storage.readMeta(PROTECTION_META))).toMatchObject({ ok: true, value: null });

    answer(false);
    // A few turns of the queue, until the answer has asked for its own step.
    for (let turn = 0; turn < 5; turn++) await asked;
    await f.bridge.idle();
    expect(f.bridge.state().storageNotice).toBe(true);
    expect((await store.storage.readMeta(PROTECTION_META))).toMatchObject({ ok: true, value: { granted: false, dismissed: false } });
  });

  it("shows no notice when the browser protects the saves, and none when nobody can ask", async () => {
    const granted = setup(testStore(), () => Promise.resolve(true));
    await granted.bridge.idle();
    expect(granted.bridge.state().storageNotice).toBe(false);
    const silent = setup();
    await silent.bridge.idle();
    expect(silent.bridge.state().storageNotice).toBe(false);
  });
});

describe("a later mission of the front bridge", () => {
  const second: OfferedMission = { id: "m02_clay_and_reed", titleKey: "mission.m02_clay_and_reed.title" };

  it("is offered once it is reached, and opens a folder of its own", async () => {
    const f = setup(testStore(), undefined, { offered: () => Promise.resolve([second]) });
    await f.bridge.idle();
    expect(f.bridge.state().offered).toEqual([second]);
    f.bridge.newGame(second.id);
    await f.bridge.idle();
    expect(f.opened).toEqual([{ kind: "new", folder: "city-1", mission: second.id }]);
  });

  it("is what goes on after a win, and the finished town stands beside it (D_continue_the_story)", async () => {
    const store = testStore();
    await played(store);
    const won = (): Promise<readonly string[]> => Promise.resolve([MISSION]);
    const f = setup(store, undefined, { won, offered: () => Promise.resolve([second]) });
    await f.bridge.idle();
    expect(f.bridge.state()).toMatchObject({ continueSave: null, nextMission: second, offered: [second], towns: [{ saveId: "city-1/auto/1", townKey: "mission.m01.town" }] });
    // Nothing waits: the story has come to its end, and the newest town is what there is.
    const last = setup(store, undefined, { won });
    await last.bridge.idle();
    expect(last.bridge.state().continueSave?.saveId).toBe("city-1/auto/1");
    expect(last.bridge.state().nextMission).toBeUndefined();
    // Nothing won yet: a mission that is offered for trying does not push the town aside, nor "New game".
    const trying = setup(store, undefined, { won: () => Promise.resolve([]), offered: () => Promise.resolve([second]) });
    await trying.bridge.idle();
    expect(trying.bridge.state().continueSave?.saveId).toBe("city-1/auto/1");
    const empty = setup(testStore(), undefined, { won: () => Promise.resolve([]), offered: () => Promise.resolve([second]) });
    await empty.bridge.idle();
    expect(empty.bridge.state().nextMission).toBeUndefined();
  });

  it("says of a mission with a town among the saves that it was begun", async () => {
    const store = testStore();
    await played(store);
    const first: OfferedMission = { id: "m01", titleKey: "mission.m01.title" };
    const f = setup(store, undefined, { offered: () => Promise.resolve([first, second]) });
    await f.bridge.idle();
    expect(f.bridge.state().offered).toEqual([{ ...first, begun: true }, second]);
  });

  it("that cannot be fetched is said, and nothing is opened", async () => {
    const f = setup(testStore(), undefined, { prepare: () => Promise.reject(new Error("no network")) });
    f.bridge.newGame(second.id);
    await f.bridge.idle();
    expect(f.opened).toEqual([]);
    expect(f.lastNotice()).toMatchObject({ tone: "failed", textKey: "ui.title.mission.notFetched", nextKey: "save.next.connect" });
  });

  it("that the site has only in a newer version is begun there; a lost network is told as such (D_new_version_by_itself)", async () => {
    const begun: string[] = [];
    const press = async (needed: boolean, works: boolean): Promise<unknown> => {
      const f = setup(testStore(), undefined, {
        prepare: () => Promise.reject(new Error("404")),
        renewal: { needed: () => Promise.resolve(needed), begin: (mission) => (begun.push(mission), Promise.resolve(works)) },
      });
      f.bridge.newGame(second.id);
      await f.bridge.idle();
      expect(f.opened).toEqual([]);
      return f.lastNotice();
    };
    expect(await press(false, true)).toMatchObject({ textKey: "ui.title.mission.notFetched" });
    expect(begun).toEqual([]);
    expect(await press(true, true)).toMatchObject({ tone: "done", textKey: "ui.title.mission.renewing" });
    expect(begun).toEqual([second.id]);
    expect(await press(true, false)).toMatchObject({ tone: "failed", textKey: "ui.title.mission.notRenewed", nextKey: "save.next.reloadPage" });
  });
});
