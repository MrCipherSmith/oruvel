// The Keepers as data (D_keepers; keepersSet.ts, compile/keepers.ts): what they add to a set, that missions 1 and 2 know
// nothing of them, and that a mission that names them wrongly is refused.
import { describe, expect, it } from "vitest";
import { BOON_KINDS, ContentError, MOST_CORDS, compileContent, contentTextKeys, loadContentFor, missingTextKeys, rawBaseContent, textCatalogues } from "./index";
import type { ContentDb, MissionSpec, RawContent } from "./index";
import { keeperTexts, withKeepers } from "./keepersSet";
import { loadMission2Content, rawMission2Content } from "./mission2";

type Row = Record<string, unknown>;
const SHRINES = ["shrine_ummelu", "shrine_kesti"];
/** Mission 2 with the Keepers laid over it, both arrived, and with something changed. */
function keptBy(change: (keepers: Row, mission: Row) => void = () => undefined): ContentDb {
  const raw = JSON.parse(JSON.stringify(withKeepers(rawMission2Content))) as RawContent;
  const mission = raw.missions[0] as Row;
  mission["allowedBuildings"] = [...(mission["allowedBuildings"] as string[]), ...SHRINES];
  mission["keepers"] = { arrived: ["ummelu", "kesti"] };
  change(raw.keepers as Row, mission);
  return compileContent(raw);
}
const keeper = (keepers: Row, at: number): Row => (keepers["keepers"] as Row[])[at] as Row;

describe("missions 1 and 2", () => {
  it("know no Keeper, no shrine and no shrine-keeper", async () => {
    for (const mission of ["m01_first_furrow", "m02_clay_and_reed"]) {
      const content = await loadContentFor(mission);
      expect(content.keepers).toBeNull();
      for (const { keepers } of content.missions) expect(keepers).toEqual([]);
      expect([...content.buildings, ...content.walkers.kinds, ...content.services].filter(({ id }) => /shrine|worship_/.test(id))).toEqual([]);
    }
    expect([rawBaseContent.keepers, rawMission2Content.keepers]).toEqual([undefined, undefined]);
  });
});

describe("the Keepers laid over a set", () => {
  const content = keptBy();
  const set2 = loadMission2Content();
  const table = content.keepers?.keepers ?? [];

  it("stand behind everything the set has, so that no kind there changes its number", () => {
    for (const [mine, theirs] of [[content.buildings, set2.buildings], [content.walkers.kinds, set2.walkers.kinds], [content.services, set2.services]] as const) {
      expect(mine.slice(0, theirs.length).map(({ id }) => id)).toEqual(theirs.map(({ id }) => id));
      expect(mine.length).toBeGreaterThan(theirs.length);
    }
    expect(content.dataVersion).not.toBe(set2.dataVersion);
  });

  it("each has a service of its own and a shrine that brings it, and looks at months of its own", () => {
    expect(table.map(({ id }) => id)).toEqual(["ummelu", "kesti"]);
    const shrines = table.map(({ service }) => content.buildings.filter((kind) => kind.service === service));
    expect(shrines.map((kinds) => kinds.map(({ id }) => id))).toEqual(SHRINES.map((id) => [id]));
    for (const [shrine] of shrines) expect(content.labour.sectors[shrine?.sector ?? -1]?.id).toBe("worship");
    const months = table.flatMap((one) => one.months);
    expect(new Set(months).size).toBe(months.length);
    expect((content.missions[0] as MissionSpec).keepers).toEqual([0, 1]);
  });

  it("begins with a bond that is neither silent nor whole, and every text is there", () => {
    expect(content.keepers?.bondStart).toBeGreaterThan(0);
    expect(content.keepers?.bondStart).toBeLessThan(MOST_CORDS);
    // What the Keepers add to the keys of the set; the letters of a mission stand in a catalogue of its own.
    const known = contentTextKeys(set2);
    const keys = [...contentTextKeys(content).filter((key) => !known.includes(key)), ...SHRINES.map((id) => `building.${id}.purpose`)];
    expect(keys).toContain("keeper.ummelu.name");
    for (const language of ["ru", "en"] as const) {
      expect(missingTextKeys({ ...textCatalogues[language], ...keeperTexts[language] }, keys)).toEqual([]);
      // What only a town with Keepers says stays out of the shared catalogues: those are in the first download.
      expect(Object.keys(keeperTexts[language]).filter((key) => key in textCatalogues[language])).toEqual([]);
    }
    expect(Object.keys(keeperTexts.ru).sort()).toEqual(Object.keys(keeperTexts.en).sort());
  });

  it("each asks for a good of the set and has boons of the closed list, all of them additions: nothing in the data names a store, a purse or a house to take from", () => {
    for (const { offering, boons } of table) {
      expect(content.goods[offering]).toBeDefined();
      expect(boons.length).toBeGreaterThan(0);
      for (const boon of boons) {
        expect(BOON_KINDS).toContain(boon.what);
        expect(boon.amount).toBeGreaterThan(0);
        expect(boon.cords).toBeGreaterThan(content.keepers?.bondStart ?? MOST_CORDS);
      }
    }
    expect(BOON_KINDS).toEqual(["output", "reading", "harvest", "sickness", "workshops", "prices", "crews", "grace"]);
    expect(content.keepers?.silentMood).toBeLessThan(0);
  });

  it("bring the knot Heard, which a mission may ask for as a goal", () => {
    const knot = content.strands?.knots.findIndex(({ id }) => id === "heard") ?? -1;
    expect(content.strands?.knots[knot]?.condition).toEqual({ kind: "keepers_heard", cords: 2 });
    expect(set2.strands?.knots.some(({ id }) => id === "heard")).toBe(false);
    const asked = keptBy((_, mission) => { mission["knots"] = [...(mission["knots"] as string[]), "heard"]; mission["goals"] = [{ kind: "knot", knot: "heard" }]; });
    expect((asked.missions[0] as MissionSpec).goals).toEqual([{ kind: "knot", knot }]);
  });

  it("a mission may leave them all out, and then nobody has arrived", () => {
    const none = keptBy((_, mission) => { delete mission["keepers"]; mission["allowedBuildings"] = (mission["allowedBuildings"] as string[]).filter((id) => !SHRINES.includes(id)); });
    expect((none.missions[0] as MissionSpec).keepers).toEqual([]);
  });
});

describe("broken data is refused", () => {
  it.each<[string, (keepers: Row, mission: Row) => void, string]>([
    ["a Keeper nobody knows", (_, mission) => { mission["keepers"] = { arrived: ["somebody"] }; }, "somebody"],
    ["nobody in the list", (_, mission) => { mission["keepers"] = { arrived: [] }; }, "arrived"],
    ["a word too many", (_, mission) => { mission["keepers"] = { arrived: ["ummelu", "kesti"], vows: 1 }; }, "vows"],
    ["a Keeper without a shrine", (_, mission) => { mission["allowedBuildings"] = (mission["allowedBuildings"] as string[]).filter((id) => id !== "shrine_kesti"); }, "no shrine"],
    ["a shrine without its Keeper", (_, mission) => { mission["keepers"] = { arrived: ["ummelu"] }; }, "has not arrived"],
    ["months that do not follow one another", (keepers) => { keeper(keepers, 0)["months"] = ["firstwater", "ebb"]; }, "follow"],
    ["more cords than there are", (keepers) => { keepers["bondStart"] = MOST_CORDS + 1; }, "bondStart"],
    ["two Keepers with one service", (keepers) => { keeper(keepers, 1)["service"] = "worship_ummelu"; }, "keepers"],
    ["a service nobody knows", (keepers) => { keeper(keepers, 1)["service"] = "praise"; }, "praise"],
    ["an offering nobody knows", (keepers) => { keeper(keepers, 1)["offering"] = "honey"; }, "honey"],
    ["a boon nobody knows", (keepers) => { keeper(keepers, 1)["boons"] = [{ what: "luck", amount: 5, cords: 3 }]; }, "what"],
    ["a boon for more cords than there are", (keepers) => { keeper(keepers, 1)["boons"] = [{ what: "harvest", amount: 5, cords: 6 }]; }, "cords"],
    ["a notice in the middle of a month", (keepers) => { (keepers["offering"] as Row)["fixedDaysBefore"] = 30; }, "whole months"],
    ["less gathered than is owed", (keepers) => { (keepers["offering"] as Row)["gatherPercent"] = 90; }, "gatherPercent"],
    ["a goal for a knot the mission does not have", (_, mission) => { mission["goals"] = [{ kind: "knot", knot: "heard" }]; }, "does not have this knot"],
    ["the knot Heard where nobody has arrived", (_, mission) => {
      delete mission["keepers"];
      mission["allowedBuildings"] = (mission["allowedBuildings"] as string[]).filter((id) => !SHRINES.includes(id));
      mission["knots"] = [...(mission["knots"] as string[]), "heard"];
    }, "no Keeper has arrived"],
    ["no note", (keepers) => { delete keepers["_note"]; }, "_note"],
  ])("%s", (_, change, what) => {
    expect(() => keptBy(change)).toThrow(ContentError);
    expect(() => keptBy(change)).toThrow(what);
  });

  it("the turn of the year is no gap", () => {
    expect(keptBy((keepers) => { keeper(keepers, 0)["months"] = ["dust", "firstwater"]; }).keepers?.keepers[0]?.months).toEqual([9, 0]);
  });
});
