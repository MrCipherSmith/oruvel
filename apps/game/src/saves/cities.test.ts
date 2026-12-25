// The store's index as the list a player sees: cities, kinds, labels, the order.
import { describe, expect, it } from "vitest";

import { AUTOSAVE_RING_SIZE } from "@rc/save";

import type { SaveCity, SaveEntry } from "@rc/ui";

import { autosaveRing, checkpointRing, folderOf, freeManualSlot, goodNewestFirst, listCities, manualPrefix, newestGood, nextCityFolder, quickSaveOf, quickSlot, townsBeside } from "./cities";
import { content, damage, fromNewerVersion, missions, revive, stampOf, testStore, town } from "./testSupport";
import { SAVE_TUNABLES } from "./tunables";

const { calendar } = content;

async function indexOf(store: ReturnType<typeof testStore>) {
  const index = await store.saves.list();
  if (!index.ok) throw new Error(index.reason);
  return index.value;
}

describe("the folders of cities", () => {
  it("names the slots of a city", () => {
    expect(folderOf("city-3/auto/1")).toBe("city-3");
    expect(folderOf("lonely")).toBe("lonely");
    expect(autosaveRing("city-3")).toEqual({ prefix: "city-3/auto/", size: AUTOSAVE_RING_SIZE });
    expect(checkpointRing("city-3")).toEqual({ prefix: "city-3/year/", size: SAVE_TUNABLES.checkpointRingSize });
    expect(quickSlot("city-3")).toBe("city-3/quick/0");
    expect(manualPrefix("city-3")).toBe("city-3/manual/");
  });

  it("gives every new city the next number, and counts an older folder as the first", async () => {
    const store = testStore();
    expect(nextCityFolder(await indexOf(store))).toBe("city-1");
    const sim = town();
    await store.saves.autosave(autosaveRing("m01_first_furrow"), sim.serialize(), stampOf(sim, "auto", 10));
    expect(nextCityFolder(await indexOf(store))).toBe("city-2");
    await store.saves.save(quickSlot("city-7"), sim.serialize(), stampOf(sim, "manual", 11), { mode: "replace" });
    expect(nextCityFolder(await indexOf(store))).toBe("city-8");
  });

  it("finds a slot for a save under a name that no save has", async () => {
    const store = testStore();
    const sim = town();
    const first = freeManualSlot(await indexOf(store), "city-1");
    await store.saves.save(first, sim.serialize(), stampOf(sim, "manual", 10, "one"), { mode: "create" });
    const second = freeManualSlot(await indexOf(store), "city-1");
    expect(second).not.toBe(first);
    expect(second.startsWith("city-1/manual/")).toBe(true);
    // Another tab took the slot: the next attempt is another slot again.
    expect(freeManualSlot(await indexOf(store), "city-1", 1)).not.toBe(second);
  });
});

describe("listCities", () => {
  it("groups the saves by city and says what each one is", async () => {
    const store = testStore();
    const early = town(8, 0);
    const late = town(8, 3 * calendar.ticksPerDay);
    await store.saves.autosave(autosaveRing("city-1"), early.serialize(), stampOf(early, "auto", 100));
    await store.saves.autosave(checkpointRing("city-1"), early.serialize(), stampOf(early, "checkpoint", 200));
    await store.saves.save(quickSlot("city-1"), late.serialize(), stampOf(late, "manual", 300), { mode: "replace" });
    await store.saves.save("city-1/manual/9", late.serialize(), stampOf(late, "manual", 400, "Before the flood"), { mode: "create" });
    await store.saves.autosave(autosaveRing("city-2"), early.serialize(), stampOf(early, "auto", 50));

    const cities = listCities(await indexOf(store), calendar, missions);
    // The city with the newest save first; in a city the newest save first.
    expect(cities.map((city) => city.id)).toEqual(["city-1", "city-2"]);
    const [first, second] = cities;
    expect(first?.saves.map((save) => save.id)).toEqual(["city-1/manual/9", "city-1/quick/0", "city-1/year/0", "city-1/auto/0"]);
    expect(first?.saves.map((save) => save.kind)).toEqual(["manual", "manual", "checkpoint", "auto"]);
    expect(first?.saves.map((save) => save.quick === true)).toEqual([false, true, false, false]);
    expect(first?.saves[0]).toMatchObject({ name: "Before the flood", condition: "good", population: 0, playSeconds: 65, savedAtMs: 400, year: 1 });
    expect(first?.saves[0]?.dayOfYear).toBe((first?.saves[3]?.dayOfYear ?? 0) + 3);
    expect(first?.saves.every((save) => save.name === undefined || save.id === "city-1/manual/9")).toBe(true);
    // Two cities of one town are told apart by their numbers.
    expect([first?.townKey, first?.missionKey, first?.number]).toEqual(["mission.m01.town", "mission.m01.title", 1]);
    expect(second?.number).toBe(2);
  });

  it("gives a single city no number, and a mission it does not know a plain name", async () => {
    const store = testStore();
    const sim = town();
    await store.saves.autosave(autosaveRing("city-4"), sim.serialize(), stampOf(sim, "auto", 100));
    expect(listCities(await indexOf(store), calendar, missions)[0]?.number).toBeUndefined();
    const unknown = listCities(await indexOf(store), calendar, () => null)[0];
    expect([unknown?.townKey, unknown?.missionKey]).toEqual(["ui.saves.city.unknown", "ui.saves.mission.unknown"]);
  });

  it("labels a damaged save and a save from a newer version, and neither is the one to continue", async () => {
    const store = testStore();
    const sim = town();
    await store.saves.save("city-1/manual/1", sim.serialize(), stampOf(sim, "manual", 100, "good"), { mode: "create" });
    await store.saves.save("city-1/manual/2", sim.serialize(), stampOf(sim, "manual", 200, "broken"), { mode: "create" });
    await store.saves.save("city-1/manual/3", sim.serialize(), stampOf(sim, "manual", 300, "newer"), { mode: "create" });
    damage(store.storage, "city-1/manual/2");
    expect((await store.saves.load("city-1/manual/2", revive)).ok).toBe(false); // found out, and marked
    await fromNewerVersion(store.storage, "city-1/manual/3", "build-of-next-year");

    const cities = listCities(await indexOf(store), calendar, missions);
    const byName = new Map(cities[0]?.saves.map((save) => [save.name, save]));
    expect(byName.get("good")?.condition).toBe("good");
    expect(byName.get("broken")?.condition).toBe("damaged");
    expect(byName.get("newer")).toMatchObject({ condition: "newer", writtenBy: "build-of-next-year" });
    expect(goodNewestFirst(cities).map(({ save }) => save.id)).toEqual(["city-1/manual/1"]);
    expect(newestGood(cities)).toMatchObject({ saveId: "city-1/manual/1", townKey: "mission.m01.town", year: 1 });
  });

  it("offers nothing to continue on an empty store, and knows a city's quick save", async () => {
    const store = testStore();
    expect(newestGood(listCities(await indexOf(store), calendar, missions))).toBeNull();
    const sim = town();
    await store.saves.save(quickSlot("city-1"), sim.serialize(), stampOf(sim, "manual", 100), { mode: "replace" });
    const cities = listCities(await indexOf(store), calendar, missions);
    expect(quickSaveOf(cities, "city-1")?.id).toBe("city-1/quick/0");
    expect(quickSaveOf(cities, "city-2")).toBeNull();
  });
});

describe("townsBeside", () => {
  const save = (id: string, savedAtMs: number, condition: SaveEntry["condition"] = "good"): SaveEntry => ({ id, kind: "auto", year: 2, dayOfYear: 3, population: 40, playSeconds: 60, savedAtMs, condition });
  const one = "mission.m01_first_furrow.title";
  const two = "mission.m02_clay_and_reed.title";
  const cities: SaveCity[] = [
    { id: "city-3", townKey: "mission.m02_clay_and_reed.town", missionKey: two, saves: [save("c/2", 30, "damaged"), save("c/1", 25)] },
    { id: "city-2", townKey: "mission.m01_first_furrow.town", missionKey: one, saves: [save("b/1", 20)] },
    { id: "city-1", townKey: "mission.m01_first_furrow.town", missionKey: one, saves: [save("a/1", 10)] },
    { id: "city-0", townKey: "ui.saves.city.unknown", missionKey: "ui.saves.mission.unknown", saves: [save("z/1", 5)] },
  ];

  it("gives of every other mission the newest save that loads", () => {
    expect(townsBeside(cities, two).map((town) => town.saveId)).toEqual(["b/1"]);
    expect(townsBeside(cities, one).map((town) => town.saveId)).toEqual(["c/1"]);
    expect(townsBeside(cities, null).map((town) => town.saveId)).toEqual(["c/1", "b/1"]);
    expect(townsBeside([], null)).toEqual([]);
  });
});

describe("newestGood after a win", () => {
  const save = (id: string, savedAtMs: number): SaveEntry => ({ id, kind: "auto", year: 2, dayOfYear: 3, population: 10, playSeconds: 60, savedAtMs, condition: "good" });
  const city = (id: string, mission: "m01" | "m02", savedAtMs: number): SaveCity =>
    ({ id, townKey: `mission.${mission}.town`, missionKey: `mission.${mission}.title`, saves: [save(`${id}/auto/0`, savedAtMs)] });

  it("takes the newest town of a mission that is not won, also when the finished town was visited later (D_continue_the_story)", () => {
    const cities = [city("city-1", "m01", 900), city("city-2", "m02", 500)];
    expect(newestGood(cities)?.saveId).toBe("city-1/auto/0");
    expect(newestGood(cities, ["mission.m01.title"])?.saveId).toBe("city-2/auto/0");
    expect(newestGood(cities, ["mission.m01.title", "mission.m02.title"])).toBeNull();
  });
});
