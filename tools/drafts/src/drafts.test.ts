// Every draft under `missions/` compiles on the core as it is, says everything in both languages and
// founds a town on its map. And the frame itself: what is laid over mission 2 is what is meant.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { compileContent, type ContentDb } from "@rc/content";
import { rawMission2Content } from "@rc/content/mission-2";
import { joinKinds, missionSet } from "@rc/content/mission-set";
import { createSim } from "@rc/sim-core";
import { REPO_ROOT, STAND_IN, contentOf, draftIds, later, missingTexts, overlayOf, rawDraft, readDraft, withKeepersInSource } from "./draft";
import type { Draft, Json } from "./draft";
import { hasMap, worldOf } from "./world";

/** Mission 2 itself, handed in as if it were a draft. */
const itself: Draft = { id: "m99_itself", folder: "", mission: rawMission2Content.missions[0] as Json, own: {}, text: { ru: {}, en: {} } };

describe("the frame for draft missions", () => {
  it("leaves mission 2's kinds in their places and adds the later ones behind them", () => {
    const set2 = compileContent(rawMission2Content);
    const drafted = compileContent(rawDraft(itself));
    expect(drafted.buildings.slice(0, set2.buildings.length).map((kind) => kind.id)).toEqual(set2.buildings.map((kind) => kind.id));
    expect(drafted.buildings.length).toBeGreaterThan(set2.buildings.length);
    expect(drafted.missions.map((mission) => mission.id)).toEqual([STAND_IN]);
  });

  it("gives a draft the kinds it will have once its folder has joined the game", () => {
    const press = later.buildings.find((kind) => kind["id"] === "oil_press");
    const own = { buildings: [{ ...press, id: "test_press" }, { ...press, id: "brickyard", cost: 9 }], crops: [{ good: "flax", yieldPerTile: 9 }], changes: { well: { cost: 3 }, test_press: { workers: 1 } } };
    // The shared stand-ins a mission uses go into its own file when it joins.
    const shipped = compileContent(missionSet(rawMission2Content, itself.mission, {
      own: { _note: "test", ...own, buildings: joinKinds(later.buildings, own.buildings), walkers: later.walkers, crops: [...later.crops, ...own.crops] },
    }));
    const told = (content: ContentDb) => content.buildings.map(({ id, w, h, role, cost, workers, plot }) => ({ id, w, h, role, cost, workers, crops: plot?.crops }));
    const drafted = contentOf({ ...itself, own });
    expect(told(shipped)).toEqual(told(drafted));
    expect(told(shipped).map(({ id }) => id)).toContain("test_press");
    // Only the place of its own walkers differs: behind the callers there, before them here.
    expect(shipped.walkers.kinds.map(({ id }) => id).sort()).toEqual(drafted.walkers.kinds.map(({ id }) => id).sort());
  });

  it("replaces a kind, changes a field and adds a crop", () => {
    const own = { buildings: [{ id: "loom", cost: 1 }], changes: { kiln: { cost: 2 } }, crops: [{ good: "flax", yieldPerTile: 9 }] };
    const overlay = overlayOf({ ...itself, own });
    const kinds = (overlay["data/buildings/set-2.json"] as { kinds: Json[] }).kinds;
    expect(kinds.filter((kind) => kind["id"] === "loom")).toEqual([{ id: "loom", cost: 1 }]);
    expect(kinds.find((kind) => kind["id"] === "kiln")?.["cost"]).toBe(2);
    const plot = (overlay["data/buildings/set-1.json"] as { kinds: Json[] }).kinds.find((kind) => kind["plot"] !== undefined)?.["plot"] as { crops: Json[] };
    expect(plot.crops.filter((crop) => crop["good"] === "flax")).toEqual([{ good: "flax", yieldPerTile: 9 }]);
  });
});

describe("a draft with Keepers (D_keepers)", () => {
  const { mission } = itself;
  const list = (name: string, ...more: string[]): Json => ({ [name]: [...(mission[name] as string[]), ...more] });
  const kept: Draft = { ...itself, mission: { ...mission, ...list("allowedBuildings", "shrine_ummelu", "shrine_kesti"), ...list("knots", "heard"), keepers: { arrived: ["ummelu", "kesti"] } } };

  it("has them, their shrines, their knot and their words as soon as mission.json names them, and its houses ask for them", () => {
    const [content, plain] = [contentOf(kept), contentOf(itself)];
    expect(content.missions[0]).toMatchObject({ keepers: [0, 1] });
    expect(content.buildings.map(({ id }) => id)).toEqual(expect.arrayContaining(["shrine_ummelu", "shrine_kesti"]));
    expect(content.housing.tiers.some(({ worship }) => worship > 0)).toBe(true);
    expect(missingTexts(kept, content).filter((key) => /shrine|worship|keeper|heard/.test(key))).toEqual([]);
    expect(plain.keepers).toBeNull();
    expect(plain.housing.tiers.every(({ worship }) => worship === 0)).toBe(true);
  });

  it("the page's mission 2 takes them on too", () => {
    const source = withKeepersInSource(readFileSync(resolve(REPO_ROOT, "packages/content/src/mission2.ts"), "utf8"));
    expect(source).toContain("export const rawMission2Content: RawContent = withKeepers(plainContent);");
    expect(() => withKeepersInSource("something else")).toThrow("mission2.ts");
  });
});

describe.each(draftIds())("draft %s", (id) => {
  it("compiles, and every text is there in both languages", () => {
    const draft = readDraft(id);
    expect(missingTexts(draft, contentOf(draft))).toEqual([]);
  });

  it("founds a town on its map, when it has one, and the town lives through a month", () => {
    const draft = readDraft(id);
    if (!hasMap(draft)) return;
    const { content, map, mission } = worldOf(draft).start;
    const sim = createSim(content, map, mission, 1);
    const from = sim.view.tick;
    for (let tick = 0; tick < content.calendar.ticksPerDay * content.calendar.daysPerMonth; tick++) sim.step();
    expect(sim.view.tick - from).toBe(content.calendar.ticksPerDay * content.calendar.daysPerMonth);
  });
});
