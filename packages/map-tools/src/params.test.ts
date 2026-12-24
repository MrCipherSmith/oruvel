import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MapParamError, parseGeneratorParams, parseMissionMapSpec } from "./params";
import { SMALL_PARAMS, missionSpec } from "./test-support";

function rawMission(): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL("../data/missions/m01-naveth.json", import.meta.url), "utf8")) as Record<string, unknown>;
}

function pathOfError(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof MapParamError) return error.path;
    throw error;
  }
  return "no error";
}

describe("map parameters as data", () => {
  it("reads the mission 1 document with the PRD's traits", () => {
    const spec = missionSpec("m01-naveth");
    expect(spec.id).toBe("m01-naveth");
    expect(spec.generator.size).toEqual({ width: 96, height: 96 });
    expect(spec.generator.river.banks).toBe("one");
    // PRD `flood.peakLevelSteps`.
    expect(spec.generator.floodSteps).toEqual([2, 3, 4, 5, 6]);
    expect(spec.rules.size).toEqual([96, 160]);
    // The validator asks for the monument the generator reserves and the resources it places.
    expect(spec.rules.monument).toEqual({ w: spec.generator.monument?.w, h: spec.generator.monument?.h });
    for (const wanted of spec.rules.requiredResources) expect(spec.generator.resources.map((r) => r.id)).toContain(wanted.id);
  });

  it("accepts a parameter set written in code as well", () => {
    expect(parseGeneratorParams(JSON.parse(JSON.stringify(SMALL_PARAMS)) as unknown)).toEqual(SMALL_PARAMS);
  });

  it("names the field that is wrong", () => {
    const change = (edit: (doc: Record<string, Record<string, unknown>>) => void): string => {
      const doc = rawMission();
      edit(doc as Record<string, Record<string, unknown>>);
      return pathOfError(() => parseMissionMapSpec(doc));
    };
    expect(change((doc) => { (doc["generator"] as Record<string, unknown>)["lowWaterLevel"] = 2.5; })).toBe("generator.lowWaterLevel");
    expect(change((doc) => { (doc["generator"] as Record<string, Record<string, unknown>>)["river"]!["side"] = "up"; })).toBe("generator.river.side");
    expect(change((doc) => { (doc["generator"] as Record<string, unknown>)["floodSteps"] = [2, 2, 4, 5, 6]; })).toBe("generator.floodSteps[1]");
    expect(change((doc) => { (doc["rules"] as Record<string, unknown>)["floodplainTiles"] = [3000, 2000]; })).toBe("rules.floodplainTiles[1]");
    expect(change((doc) => { delete (doc as Record<string, unknown>)["score"]; })).toBe("score");
  });

  it("asks for the note on how the values were chosen", () => {
    const doc = rawMission();
    delete doc["_note"];
    expect(pathOfError(() => parseMissionMapSpec(doc))).toBe("mission._note");
  });
});
