// Saving and loading in a running game, on a save store in memory: saves under a name, the
// quick save and load, the yearly checkpoint, and leaving the town for another save.
import { describe, expect, it } from "vitest";

import type { Sim } from "@rc/sim-core";

import { autosaveRing, checkpointRing, quickSlot } from "./cities";
import { createSaveSession } from "./session";
import type { OfferedMission } from "@rc/ui";
import type { StartIntent } from "./startPlan";
import { MISSION, content, damage, fakeTimer, memoryFiles, missions, revive, stampOf, testStore, town, type TestStore } from "./testSupport";
import { SAVE_TUNABLES } from "./tunables";

const FOLDER = "city-1";

function setup(options: { store?: TestStore; openedFrom?: string | null; sim?: Sim; missionId?: string; offered?: readonly OfferedMission[] } = {}) {
  const store = options.store ?? testStore();
  const files = memoryFiles();
  const time = fakeTimer();
  const sim = options.sim ?? town(8, 10);
  const world = {
    /** The test's own count of "now": every save gets the next number. */
    written: 1000,
    yearIndex: 0,
    paused: false,
    maySave: true,
    /** What the autosave of the shell does when it is asked to write the town out. */
    flushWorks: true,
    canLeave: true,
    dirty: true,
  };
  const steps: string[] = [];
  const left: StartIntent[] = [];
  const session = createSaveSession<Sim>({
    saves: store.saves, storage: store.storage, calendar: content.calendar, version: "test-build", missions, revive, files,
    folder: FOLDER,
    missionId: options.missionId ?? MISSION,
    offered: () => Promise.resolve(options.offered ?? []),
    openedFrom: options.openedFrom ?? null,
    snapshot: (slotKind, name) => ({ doc: sim.serialize(), stamp: stampOf(sim, slotKind, world.written++, name) }),
    maySave: () => world.maySave,
    async flush() {
      steps.push(`flush while ${world.paused ? "paused" : "running"}`);
      if (!world.flushWorks) return false;
      if (!world.dirty) return true;
      const report = await store.saves.autosave(autosaveRing(FOLDER), sim.serialize(), stampOf(sim, "auto", world.written++), { keep: session.keep() });
      return report.ok;
    },
    time: {
      get paused() {
        return world.paused;
      },
      setPaused(paused) {
        world.paused = paused;
      },
    },
    yearIndex: () => world.yearIndex,
    timer: time.timer,
    hotkeys: { quickSave: "Ctrl+S", quickLoad: "Ctrl+L" },
    leave(intent) {
      steps.push(`leave for ${intent.kind}`);
      if (world.canLeave) left.push(intent);
      return world.canLeave;
    },
  });
  let state = null as ReturnType<Parameters<typeof session.menu.subscribe>[0] extends (state: infer T) => void ? () => T : never> | null;
  session.menu.subscribe((next) => {
    state = next;
  });
  const menu = () => {
    if (state === null) throw new Error("the menu was sent no state");
    return state;
  };
  const ids = (): string[] => menu().cities.flatMap((city) => city.saves.map((save) => save.id));
  return { store, files, time, sim, world, steps, left, session, menu, ids };
}

describe("a save under a name", () => {
  it("gets a slot of its own every time, carries its name, and says that it was written", async () => {
    const f = setup();
    f.session.menu.saveAs("  Before the flood  ");
    f.session.menu.saveAs("Before the flood");
    await f.session.idle();
    const saves = f.menu().cities[0]?.saves ?? [];
    expect(saves).toHaveLength(2);
    expect(new Set(saves.map((save) => save.id)).size).toBe(2);
    expect(saves.every((save) => save.id.startsWith("city-1/manual/") && save.name === "Before the flood" && save.kind === "manual")).toBe(true);
    expect(f.menu().notice).toMatchObject({ tone: "done", textKey: "ui.save.done.named", textParams: { name: "Before the flood" } });
    expect(f.menu().quill).toBe(true);
    // The saved town is the running town.
    const loaded = await f.store.saves.load(saves[0]?.id ?? "", revive);
    expect(loaded.ok && loaded.value.value.hash()).toBe(f.sim.hash());
  });

  it("cuts a long name, and a save without a name is one too", async () => {
    const f = setup();
    f.session.menu.saveAs("x".repeat(200));
    f.session.menu.saveAs("   ");
    await f.session.idle();
    const [unnamed, long] = f.menu().cities[0]?.saves ?? [];
    expect(long?.name).toBe("x".repeat(SAVE_TUNABLES.maxNameLength));
    expect(unnamed?.name).toBeUndefined();
    expect(f.menu().notice).toMatchObject({ tone: "done", textKey: "ui.save.done.manual" });
  });

  it("is the town of the moment it was asked for, whatever the store is doing", async () => {
    const f = setup();
    const asked = f.sim.hash();
    f.session.menu.saveAs("now");
    for (let i = 0; i < 20; i++) f.sim.step(); // the town runs on while the store writes
    await f.session.idle();
    const loaded = await f.store.saves.load(f.ids()[0] ?? "", revive);
    expect(loaded.ok && loaded.value.value.hash()).toBe(asked);
    expect(f.sim.hash()).not.toBe(asked);
  });

  it("fails with a reason and one next step when the town may not be written, and writes nothing", async () => {
    const f = setup();
    f.store.writable = false;
    f.session.menu.saveAs("after the error");
    f.session.quickSave();
    await f.session.idle();
    expect(f.store.storage.records.size).toBe(0);
    const notice = f.menu().notice;
    expect(notice?.tone).toBe("failed");
    expect(notice?.textKey.startsWith("save.")).toBe(true);
    expect(notice?.nextKey?.startsWith("save.next.")).toBe(true);
    expect(f.menu().quill).toBe(false);
  });
});

describe("the quick save", () => {
  it("is one save, written over by the next, and the menu knows it", async () => {
    const f = setup();
    expect(f.menu().quickSave).toBeNull();
    f.session.quickSave();
    await f.session.idle();
    const first = f.sim.hash();
    for (let i = 0; i < 30; i++) f.sim.step();
    f.session.menu.quickSave();
    await f.session.idle();
    expect(f.ids()).toEqual([quickSlot(FOLDER)]);
    expect(f.menu().quickSave).toMatchObject({ id: quickSlot(FOLDER), quick: true, condition: "good" });
    expect(f.menu().notice).toMatchObject({ tone: "done", textKey: "ui.save.done.quick" });
    const loaded = await f.store.saves.load(quickSlot(FOLDER), revive);
    expect(loaded.ok && loaded.value.value.hash()).toBe(f.sim.hash());
    expect(f.sim.hash()).not.toBe(first);
  });
});

describe("leaving the town for a save", () => {
  it("stops the clock, writes the town out, and only then starts the page on the save", async () => {
    const f = setup();
    f.session.quickSave();
    await f.session.idle();
    f.session.menu.quickLoad();
    await f.session.idle();
    expect(f.steps).toEqual(["flush while paused", "leave for load"]);
    expect(f.left).toEqual([{ kind: "load", slotId: quickSlot(FOLDER) }]);
    expect(f.session.leaving).toBe(true);
    expect(f.world.paused).toBe(true);
    // The town that was left is in an autosave beside the save that is loaded.
    expect([...f.store.storage.records.keys()].sort()).toEqual(["city-1/auto/0", "city-1/quick/0"]);
  });

  it("never writes over the save that is being loaded, nor over the save the town was opened from", async () => {
    const store = testStore();
    const old = town(5, 0);
    // A full ring: the oldest autosave is the one the rotation would take next.
    for (let i = 0; i < 3; i++) await store.saves.autosave(autosaveRing(FOLDER), old.serialize(), stampOf(old, "auto", 10 + i));
    const f = setup({ store, openedFrom: "city-1/auto/1" });
    await f.session.idle();
    const [target, openedFrom] = [store.storage.records.get("city-1/auto/0"), store.storage.records.get("city-1/auto/1")];
    expect(f.session.keep()).toEqual(["city-1/auto/1"]);

    f.session.menu.loadSave("city-1/auto/0");
    await f.session.idle();
    expect(f.left).toEqual([{ kind: "load", slotId: "city-1/auto/0" }]);
    expect(f.session.keep()).toEqual(["city-1/auto/1", "city-1/auto/0"]);
    expect(store.storage.records.get("city-1/auto/0")).toBe(target);
    expect(store.storage.records.get("city-1/auto/1")).toBe(openedFrom);
    // The running town went to the one slot that was free to take.
    const written = await store.saves.load("city-1/auto/2", revive);
    expect(written.ok && written.value.value.hash()).toBe(f.sim.hash());
    const loaded = await store.saves.load("city-1/auto/0", revive);
    expect(loaded.ok && loaded.value.value.hash()).toBe(old.hash());
  });

  it("stays in the town when it could not be written out, and can be asked again", async () => {
    const f = setup();
    f.session.quickSave();
    await f.session.idle();
    f.world.flushWorks = false;
    f.session.menu.quickLoad();
    await f.session.idle();
    expect(f.left).toEqual([]);
    expect(f.session.leaving).toBe(false);
    expect(f.menu().notice).toMatchObject({ tone: "failed", textKey: "ui.save.notLeft", nextKey: "save.next.exportCopy" });
    f.world.flushWorks = true;
    f.session.menu.quickLoad();
    await f.session.idle();
    expect(f.left).toEqual([{ kind: "load", slotId: quickSlot(FOLDER) }]);
  });

  it("stays in the town when the page cannot be told what to open", async () => {
    const f = setup();
    f.world.canLeave = false;
    f.session.menu.toTitle();
    await f.session.idle();
    expect(f.steps).toEqual(["flush while paused", "leave for title"]);
    expect(f.session.leaving).toBe(false);
    expect(f.menu().notice).toMatchObject({ tone: "failed", textKey: "ui.save.notLeft", nextKey: "save.next.reloadPage" });
  });

  it("does not open a damaged save: the town goes on, the save is labelled, an older one is offered", async () => {
    const store = testStore();
    const old = town(5, 0);
    await store.saves.autosave(autosaveRing(FOLDER), old.serialize(), stampOf(old, "auto", 10));
    await store.saves.save("city-1/manual/9", old.serialize(), stampOf(old, "manual", 20, "newer one"), { mode: "create" });
    const f = setup({ store });
    await f.session.idle();
    damage(store.storage, "city-1/manual/9");
    f.session.menu.loadSave("city-1/manual/9");
    await f.session.idle();
    expect(f.left).toEqual([]);
    expect(f.steps).toEqual([]);
    expect(f.session.leaving).toBe(false);
    expect(f.menu().cities[0]?.saves.find((save) => save.id === "city-1/manual/9")?.condition).toBe("damaged");
    const notice = f.menu().notice;
    expect(notice).toMatchObject({ tone: "failed", actionKey: "ui.saves.openOlder" });
    // The offer, taken: the older save is what the page is started on.
    f.session.menu.noticeAction(notice?.id ?? -1);
    await f.session.idle();
    expect(f.left).toEqual([{ kind: "load", slotId: "city-1/auto/0" }]);
  });

  it("leaves a town that may not be saved without writing it, and begins nothing after that", async () => {
    const f = setup();
    f.world.maySave = false;
    f.session.menu.toTitle();
    await f.session.idle();
    expect(f.steps).toEqual(["leave for title"]);
    expect(f.left).toEqual([{ kind: "title" }]);
    f.session.menu.saveAs("too late");
    f.session.quickSave();
    f.session.menu.toTitle();
    await f.session.idle();
    expect(f.store.storage.records.size).toBe(0);
    expect(f.left).toHaveLength(1);
  });
});

describe("the yearly checkpoint", () => {
  it("is written once when a year begins, three are kept, and a town that went back writes none", async () => {
    const f = setup();
    f.session.onFrame();
    await f.session.idle();
    expect(f.ids()).toEqual([]);
    for (let year = 1; year <= 5; year++) {
      f.world.yearIndex = year;
      f.session.onFrame();
      f.session.onFrame();
      await f.session.idle();
    }
    const checkpoints = f.menu().cities[0]?.saves ?? [];
    expect(checkpoints.map((save) => save.kind)).toEqual(["checkpoint", "checkpoint", "checkpoint"]);
    expect(checkpoints.every((save) => save.id.startsWith(checkpointRing(FOLDER).prefix))).toBe(true);
    expect(checkpoints.map((save) => save.savedAtMs)).toEqual([1004, 1003, 1002]);
    f.world.yearIndex = 2;
    f.session.onFrame();
    await f.session.idle();
    expect(f.ids()).toHaveLength(3);
    expect(f.world.written).toBe(1005);
  });
});

describe("the menu and its notices", () => {
  it("stops a running clock while it is open and starts it again, and leaves a paused town paused", () => {
    const f = setup();
    f.session.menu.setOpen(true);
    expect(f.world.paused).toBe(true);
    f.session.menu.setOpen(false);
    expect(f.world.paused).toBe(false);
    f.world.paused = true;
    f.session.menu.setOpen(true);
    f.session.menu.setOpen(false);
    expect(f.world.paused).toBe(true);
  });

  it("takes a notice away after a while, a failure later than a success, and at once when asked", async () => {
    const f = setup();
    f.session.quickSave();
    await f.session.idle();
    expect(f.menu().quill).toBe(true);
    f.time.pass(SAVE_TUNABLES.quillMs);
    expect(f.menu().quill).toBe(false);
    f.time.pass(SAVE_TUNABLES.doneNoticeMs - SAVE_TUNABLES.quillMs - 1);
    expect(f.menu().notice).not.toBeNull();
    f.time.pass(1);
    expect(f.menu().notice).toBeNull();

    f.store.writable = false;
    f.session.quickSave();
    await f.session.idle();
    f.time.pass(SAVE_TUNABLES.doneNoticeMs);
    expect(f.menu().notice?.tone).toBe("failed");
    f.session.menu.dismissNotice(f.menu().notice?.id ?? -1);
    expect(f.menu().notice).toBeNull();
  });

  it("shows the quill for an autosave of the shell too, and tells the menu its keys and limits", () => {
    const f = setup();
    f.session.autosaved();
    expect(f.menu()).toMatchObject({ quill: true, canSave: true, hotkeys: { quickSave: "Ctrl+S", quickLoad: "Ctrl+L" }, maxNameLength: SAVE_TUNABLES.maxNameLength });
  });

  it("keeps a copy of the town as it is now in a file, without the store", async () => {
    const f = setup();
    f.store.writable = false;
    f.session.menu.keepCopy();
    await f.session.idle();
    expect(f.files.kept).toHaveLength(1);
    expect(f.files.kept[0]?.fileName).toMatch(/^silt-and-sun-m01-year-1-day-\d+\.rcsave$/);
    expect(f.menu().notice).toEqual(expect.objectContaining({ tone: "done", textKey: "ui.saves.exported" }));
    // The file is the running town: brought back into another store it has the same state hash.
    const other = testStore();
    const back = await other.saves.importSave(f.files.kept[0]?.bytes ?? new Uint8Array(), { slotPrefix: "city-1/manual/", validate: revive });
    expect(back.ok).toBe(true);
    const index = await other.saves.list();
    const loaded = await other.saves.load((index.ok ? index.value.slots[0]?.slotId : undefined) ?? "", revive);
    expect(loaded.ok && loaded.value.value.hash()).toBe(f.sim.hash());
  });
});

describe("the way to another town", () => {
  const second: OfferedMission = { id: "m02_clay_and_reed", titleKey: "mission.m02_clay_and_reed.title" };

  it("offers a mission that was reached, and saves the town before it leaves for it", async () => {
    const f = setup({ offered: [second] });
    await f.session.idle();
    expect(f.menu().offered).toEqual([second]);
    f.session.menu.beginMission?.(second.id);
    await f.session.idle();
    expect(f.steps).toEqual(["flush while paused", "leave for new"]);
    expect(f.left).toEqual([{ kind: "new", mission: second.id }]);
  });

  it("offers no town of the running mission, and the newest of another one", async () => {
    const store = testStore();
    await store.saves.autosave(autosaveRing(FOLDER), town(8, 10).serialize(), stampOf(town(8, 10), "auto", 100));
    const same = setup({ store });
    await same.session.idle();
    expect(same.menu().towns).toBeUndefined();
    // From a town of the second mission the first one's town is there to go back to.
    const later = setup({ store, missionId: second.id, offered: [second] });
    await later.session.idle();
    expect(later.menu().towns?.map((one) => one.saveId)).toEqual([`${FOLDER}/auto/0`]);
    expect(later.menu().offered).toBeUndefined();
  });
});
