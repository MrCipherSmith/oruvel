// The way from mission 1 to mission 2 (D_m2_opens): the names the lists use are those of the
// data, a mission is offered only once the one before it is won, and a save is opened with the
// data of its own mission or not at all.
import { describe, expect, it } from "vitest";

import { CAMPAIGN, FIRST_MISSION, SECOND_MISSION, WON_META, missionAfter, missionNames, noteWin, offeredMissions, readWon } from "../apps/game/src/campaign.js";
import { loadContentFor, textCatalogues } from "../packages/content/src/index.js";
import { createMemoryStorage } from "../packages/save/src/index.js";

describe("the campaign's missions", () => {
  it("have the ids, names and order of their data", async () => {
    for (const [index, listed] of CAMPAIGN.entries()) {
      const mission = (await loadContentFor(listed.id)).missions.find((found) => found.id === listed.id);
      expect(mission).toMatchObject({ id: listed.id, townKey: listed.townKey, titleKey: listed.titleKey, order: index + 1 });
      for (const catalogue of Object.values(textCatalogues)) for (const key of [listed.townKey, listed.titleKey, ...(listed.victoryKey === undefined ? [] : [listed.victoryKey])]) expect(catalogue[key], key).toBeTruthy();
    }
    expect(missionNames(SECOND_MISSION)).toEqual({ townKey: "mission.m02_clay_and_reed.town", missionKey: "mission.m02_clay_and_reed.title" });
    expect(missionNames("m09")).toBeNull();
  });

  it("follow one another, and the last has none after it", () => {
    expect(missionAfter(FIRST_MISSION)?.id).toBe(SECOND_MISSION);
    expect(missionAfter(SECOND_MISSION)).toBeNull();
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
    await noteWin(storage, SECOND_MISSION);
    expect(offeredMissions(await readWon(storage)).map((mission) => mission.id)).toEqual([SECOND_MISSION]);
  });

  it("is not made up from anything else the store holds", async () => {
    const storage = createMemoryStorage();
    await storage.writeMeta(WON_META, ["m09", 3, null]);
    expect(await readWon(storage)).toEqual([]);
    await storage.writeMeta(WON_META, { m01_first_furrow: true });
    expect(await readWon(storage)).toEqual([]);
  });
});
