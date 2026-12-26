// The copper hills as data (D_hill_rules; hillsSet.ts): what they add to a set, that missions 1 and 2 know nothing of it, and that
// numbers which contradict each other are refused.
import { describe, expect, it } from "vitest";
import { ContentError, compileContent, contentTextKeys, givesService, loadContentFor, missingTextKeys, textCatalogues } from "./index";
import type { ContentDb, RawContent } from "./index";
import { hillTexts, withHills } from "./hillsSet";
import { withKeepers } from "./keepersSet";
import { loadMission2Content, rawMission2Content } from "./mission2";

type Row = Record<string, unknown>;
const IDS = ["copper_diggings", "coppersmith", "granite_quarry", "wood_camp", "cord_maker", "name_cord_workshop", "cord_school", "healing_house", "block_yard"];
function hillsBy(change: (raw: Row, kind: (id: string) => Row) => void = () => undefined, base: RawContent = rawMission2Content): ContentDb {
  const raw = JSON.parse(JSON.stringify(withHills(base))) as RawContent;
  const mission = raw.missions[0] as Row;
  mission["allowedBuildings"] = [...(mission["allowedBuildings"] as string[]), ...IDS];
  mission["knots"] = [...(mission["knots"] as string[]), "many_crafts"];
  const kinds = (raw.buildingRules.at(-1) as { kinds: Row[] }).kinds;
  change(raw as unknown as Row, (id) => kinds.find((kind) => kind["id"] === id) as Row);
  return compileContent(raw);
}

describe("missions 1 and 2", () => {
  it("know nothing that runs out, no upkeep, no beds and none of the kinds", async () => {
    for (const mission of ["m01_first_furrow", "m02_clay_and_reed"]) {
      const content = await loadContentFor(mission);
      expect(content.deposits).toBeNull();
      expect(content.buildings.filter((kind) => IDS.includes(kind.id) || kind.consumes !== null || kind.beds > 0 || kind.alsoServes.length > 0 || (kind.producer?.upkeep ?? null) !== null)).toEqual([]);
      expect(content.strands?.knots.some(({ id }) => id === "many_crafts") ?? false).toBe(false);
    }
  });
});

describe("the hills laid over a set", () => {
  const content = hillsBy();
  const set2 = loadMission2Content();

  it("stand behind everything the set has, so that no kind there changes its number", () => {
    for (const [mine, theirs] of [[content.buildings, set2.buildings], [content.walkers.kinds, set2.walkers.kinds], [content.services, set2.services]] as const) {
      expect(mine.slice(0, theirs.length).map(({ id }) => id)).toEqual(theirs.map(({ id }) => id));
    }
    expect(content.buildings.slice(set2.buildings.length).map(({ id }) => id).sort()).toEqual([...IDS].sort());
    expect(content.dataVersion).not.toBe(set2.dataVersion);
  });

  it("go together with the Keepers, and leave a kind alone that the set has already", () => {
    const both = hillsBy(() => undefined, withKeepers(rawMission2Content));
    expect(both.strands?.knots.map(({ id }) => id)).toEqual(expect.arrayContaining(["heard", "many_crafts"]));
    const twice = withHills(withHills(rawMission2Content));
    expect((twice.buildingRules.at(-1) as { kinds: unknown[] }).kinds).toEqual([]);
  });

  it("the House of healing gives the healer's care with its own, and the School names its plainer service", () => {
    const kind = (id: string) => content.buildings.find((one) => one.id === id);
    const service = (id: string): number => content.services.findIndex((one) => one.id === id);
    const house = kind("healing_house");
    expect(house !== undefined && ["healing", "advanced_healing"].every((id) => givesService(house, service(id)))).toBe(true);
    expect(kind("cord_school")?.consumes).toMatchObject({ units: 1, without: service("learning") });
  });

  it("every text is there in both languages, and none of them in the shared catalogues", () => {
    const known = contentTextKeys(set2);
    const keys = [...contentTextKeys(content).filter((key) => !known.includes(key)), ...IDS.map((id) => `building.${id}.purpose`)];
    for (const language of ["ru", "en"] as const) {
      expect(missingTextKeys({ ...textCatalogues[language], ...hillTexts[language] }, keys)).toEqual([]);
      expect(Object.keys(hillTexts[language]).filter((key) => key in textCatalogues[language])).toEqual([]);
    }
    expect(Object.keys(hillTexts.ru).sort()).toEqual(Object.keys(hillTexts.en).sort());
  });

  it.each<[string, (raw: Row, kind: (id: string) => Row) => void]>([
    ["a bed that holds nothing", (raw) => { ((raw["deposits"] as Row)["kinds"] as Row[])[0]!["perTile"] = 0; }],
    ["a good that is not there as upkeep", (_, kind) => { ((kind("granite_quarry")["producer"] as Row)["upkeep"] as Row)["good"] = "no_such_good"; }],
    ["a School whose room is smaller than a round needs", (_, kind) => { Object.assign(kind("cord_school")["consumes"] as Row, { units: 5, room: 4 }); }],
    ["a service beside the own one that is not there", (_, kind) => { kind("healing_house")["alsoServes"] = ["no_such_service"]; }],
    ["more crafts than there are", (raw) => {
      for (const { knots } of (raw["strands"] as { strands: { knots: Row[] }[] }).strands) for (const knot of knots) if (knot["id"] === "many_crafts") (knot["condition"] as Row)["kinds"] = 99;
    }],
  ])("%s is refused", (_, change) => {
    expect(() => hillsBy(change)).toThrow(ContentError);
  });
});
