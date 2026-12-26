// The way from mission 1 to mission 2 (D_m2_opens): the names the lists use are those of the
// data, a mission is offered only once the one before it is won, and a save is opened with the
// data of its own mission or not at all.
import { describe, expect, it } from "vitest";

import { CAMPAIGN, FIRST_MISSION, SECOND_MISSION, TOWNS_META, WON_META, missionAfter, missionNames, noteTown, noteWin, offeredMissions, readTown, readTowns, readWon, townNoteOf } from "../apps/game/src/campaign.js";
import { MISSIONS, loadContentFor, loadTextsFor, textCatalogues } from "../packages/content/src/index.js";
import { createMemoryStorage } from "../packages/save/src/index.js";

describe("the campaign's missions", () => {
  it("have the ids, names and order of their data", async () => {
    for (const [index, listed] of CAMPAIGN.entries()) {
      const mission = (await loadContentFor(listed.id)).missions.find((found) => found.id === listed.id);
      expect(mission).toMatchObject({ id: listed.id, townKey: listed.townKey, titleKey: listed.titleKey, order: index + 1 });
      for (const catalogue of Object.values(textCatalogues)) for (const key of [listed.townKey, listed.titleKey]) expect(catalogue[key], key).toBeTruthy();
      for (const catalogue of Object.values(await loadTextsFor(listed.id))) if (listed.victoryKey !== undefined) expect(catalogue[listed.victoryKey], listed.victoryKey).toBeTruthy();
    }
    expect(missionNames(SECOND_MISSION)).toEqual({ townKey: "mission.m02_clay_and_reed.town", missionKey: "mission.m02_clay_and_reed.title" });
    expect(missionNames("m09")).toBeNull();
  });

  it("name only later missions as the ones whose towns send a caravan back (D_soku_bend_caravan)", async () => {
    for (const [index, listed] of CAMPAIGN.entries()) {
      const later = CAMPAIGN.slice(index + 1).map((mission) => mission.id);
      const mission = (await loadContentFor(listed.id)).missions.find((found) => found.id === listed.id);
      expect(mission?.laterVisitors.map((terms) => terms.from)).toEqual(listed.id === FIRST_MISSION ? [SECOND_MISSION] : []);
      for (const { from } of mission?.laterVisitors ?? []) expect(later).toContain(from);
    }
  });

  it("follow one another, and the last has none after it", () => {
    const ids = MISSIONS.map(({ id }) => id);
    expect(ids.slice(0, 2)).toEqual([FIRST_MISSION, SECOND_MISSION]);
    expect(ids.map((id) => missionAfter(id)?.id ?? null)).toEqual([...ids.slice(1), null]);
  });
});

describe("a won mission", () => {
  it("opens the next one, is noted once, and the note does not depend on any save", async () => {
    const storage = createMemoryStorage();
    expect(offeredMissions(await readWon(storage))).toEqual([]);
    await noteWin(storage, FIRST_MISSION);
    await noteWin(storage, FIRST_MISSION);
    expect(await readWon(storage)).toEqual([FIRST_MISSION]);
    expect(offeredMissions(await readWon(storage)).map((mission) => mission.id)).toEqual([SECOND_MISSION]);
    for (const { id } of MISSIONS) await noteWin(storage, id);
    expect(offeredMissions(await readWon(storage)).map((mission) => mission.id)).toEqual(MISSIONS.slice(1).map(({ id }) => id));
  });

  it("is not made up from anything else the store holds", async () => {
    const storage = createMemoryStorage();
    await storage.writeMeta(WON_META, ["m09", 3, null]);
    expect(await readWon(storage)).toEqual([]);
    await storage.writeMeta(WON_META, { m01_first_furrow: true });
    expect(await readWon(storage)).toEqual([]);
  });
});

describe("how the finished town was (D_naveth_caravan)", () => {
  const NOTE = { year: 4, residents: 512 };

  it("is noted with the victory, the latest one stands, and a town opened again does not write over it", async () => {
    const storage = createMemoryStorage();
    expect(await readTown(storage, FIRST_MISSION)).toBeNull();
    await noteTown(storage, FIRST_MISSION, { year: 6, residents: 300 }, true);
    expect(await readTown(storage, FIRST_MISSION)).toEqual({ year: 6, residents: 300 });
    await noteTown(storage, FIRST_MISSION, NOTE);
    await noteTown(storage, FIRST_MISSION, { year: 9, residents: 9 }, true);
    await noteTown(storage, SECOND_MISSION, { year: 5, residents: null });
    expect([await readTown(storage, FIRST_MISSION), await readTown(storage, SECOND_MISSION)]).toEqual([NOTE, { year: 5, residents: null }]);
    await noteTown(storage, "m09", NOTE);
    expect(await readTown(storage, "m09")).toBeNull();
  });

  it("stands on the cord in the order of the missions, with the promises it kept where it was asked for any", async () => {
    const storage = createMemoryStorage();
    expect(await readTowns(storage)).toEqual([]);
    await noteTown(storage, SECOND_MISSION, { year: 5, residents: 640, kept: 2 });
    await noteTown(storage, FIRST_MISSION, NOTE);
    expect((await readTowns(storage)).map(({ mission, note }) => [mission.id, note])).toEqual([[FIRST_MISSION, NOTE], [SECOND_MISSION, { year: 5, residents: 640, kept: 2 }]]);
    await storage.writeMeta(TOWNS_META, { [SECOND_MISSION]: { year: 5, residents: 640, kept: -1 } });
    expect((await readTowns(storage)).map(({ note }) => note)).toEqual([{ year: 5, residents: 640 }]);
  });

  it("is nothing when it is broken, and a broken one is replaced", async () => {
    const storage = createMemoryStorage();
    for (const broken of [7, null, [NOTE], { [FIRST_MISSION]: 3 }, { [FIRST_MISSION]: { year: "4" } }, { [FIRST_MISSION]: { year: 0, residents: 5 } }, { [FIRST_MISSION]: { year: 2.5 } }]) {
      await storage.writeMeta(TOWNS_META, broken);
      expect(await readTown(storage, FIRST_MISSION)).toBeNull();
    }
    await storage.writeMeta(TOWNS_META, { [FIRST_MISSION]: { year: 4, residents: -1 } });
    expect(await readTown(storage, FIRST_MISSION)).toEqual({ year: 4, residents: null });
    await storage.writeMeta(TOWNS_META, { [FIRST_MISSION]: "?" });
    await noteTown(storage, FIRST_MISSION, NOTE, true);
    expect(await readTown(storage, FIRST_MISSION)).toEqual(NOTE);
  });

  it("is read from a town that was won before there was a note: the year of its victory, the residents that month", async () => {
    const { calendar } = await loadContentFor(FIRST_MISSION);
    const month = calendar.daysPerMonth * calendar.ticksPerDay;
    const town = (wonTick: number, rows: readonly { month: number; residents: number }[]) => townNoteOf({ mission: { wonTick }, annals: () => rows } as unknown as Parameters<typeof townNoteOf>[0], calendar);
    expect(town(-1, [])).toBeNull();
    expect(town(33 * month + 5, [{ month: 32, residents: 1 }, { month: 33, residents: 410 }])).toEqual({ year: 4, residents: 410 });
    expect(town(33 * month + 5, [])).toEqual({ year: 4, residents: null });
  });
});
