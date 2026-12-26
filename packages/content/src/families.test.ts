// Families and ages as data (D_families_and_ages; compile/families.ts): mission 1 knows nothing of them, mission 2
// offers them, every number has its bounds, and a mission that asks for them wrongly is refused.
import { describe, expect, it } from "vitest";
import { ContentError, LIFE_YEARS, compileContent, loadContentFor, rawBaseContent } from "./index";
import type { ContentDb, MissionSpec, RawContent } from "./index";
import { rawMission2Content } from "./mission2";

type Row = Record<string, unknown>;
function changed(change: (families: Row, mission: Row, raw: Row) => void = () => undefined): ContentDb {
  const raw = JSON.parse(JSON.stringify(rawMission2Content)) as RawContent;
  change(raw.families as Row, raw.missions[0] as Row, raw as unknown as Row);
  return compileContent(raw);
}

describe("which mission has them", () => {
  it("mission 1 has neither the numbers nor a word of them; mission 2 offers them", async () => {
    const [one, two] = [await loadContentFor("m01_first_furrow"), await loadContentFor("m02_clay_and_reed")];
    expect([rawBaseContent.families, one.families, (one.missions[0] as MissionSpec).families]).toEqual([undefined, null, null]);
    expect((two.missions[0] as MissionSpec).families).toEqual({ from: "offer", afterYears: 12 });
    expect(two.families?.oldAt).toBeLessThan(LIFE_YEARS);
  });

  it("a mission may leave them out, or have them from its founding", () => {
    expect((changed((_, mission) => { delete mission["families"]; }).missions[0] as MissionSpec).families).toBeNull();
    expect((changed((_, mission) => { mission["families"] = { from: "founding" }; }).missions[0] as MissionSpec).families).toEqual({ from: "founding", afterYears: 0 });
  });
});

describe("the numbers", () => {
  const { families, housing } = changed();
  if (families === null) throw new Error("set 2 has no families");

  it("a life has a childhood, years to find a home and to have children, and an old age", () => {
    expect(families.grownAt).toBeLessThan(families.youngUntil);
    expect(families.youngUntil).toBeLessThanOrEqual(families.oldAt);
    expect(families.grownAt + families.seekYears).toBeLessThanOrEqual(families.youngUntil);
  });

  it("newcomers are a family as the road brings it, the grown first, and not all of one age", () => {
    for (const ages of families.newcomers) {
      expect(ages).toHaveLength(housing.migrationFamilySize);
      expect(ages[0]).toBeGreaterThanOrEqual(families.grownAt);
    }
    expect(new Set(families.newcomers.map(([first]) => first)).size).toBe(families.newcomers.length);
  });

  it.each<[string, (families: Row, mission: Row, raw: Row) => void, string]>([
    ["a life that is over before old age", (rows) => { rows["oldAt"] = LIFE_YEARS; }, "families.oldAt"],
    ["grown before born", (rows) => { rows["grownAt"] = 0; }, "families.grownAt"],
    ["a family of three", (rows) => { rows["newcomers"] = [[9, 8, 1]]; }, "families.newcomers[0]"],
    ["a family of children", (rows) => { rows["newcomers"] = [[1, 9, 9, 9]]; }, "families.newcomers[0]"],
    ["more people than all", (rows) => { rows["standing"] = { children: 60, old: 50, oldYears: 9 }; }, "families.standing.old"],
    ["hands that may fall to none", (rows) => { rows["handsLow"] = 0; }, "families.handsLow"],
    ["a number nobody knows", (rows) => { rows["songs"] = 1; }, "families"],
    ["no reasons", (rows) => { delete rows["_note"]; }, "families"],
    ["an offer without years", (_, mission) => { mission["families"] = { from: "offer" }; }, "afterYears"],
    ["a founding that is offered later", (_, mission) => { mission["families"] = { from: "founding", afterYears: 3 }; }, "afterYears"],
    ["a third way to begin", (_, mission) => { mission["families"] = { from: "someday" }; }, "from"],
    ["a mission without the numbers", (_rows, _mission, raw) => { delete raw["families"]; }, "families.json"],
  ])("refuses %s", (_name, change, where) => {
    expect(() => changed(change)).toThrow(ContentError);
    expect(() => changed(change)).toThrow(where);
  });
});
