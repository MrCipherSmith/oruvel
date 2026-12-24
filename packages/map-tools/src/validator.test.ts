import { describe, expect, it } from "vitest";
import { TERRAIN } from "./model";
import type { MapData } from "./model";
import type { ValidationRules } from "./params";
import { HAND_RULES, HAND_SIDE, copyMap, handMap } from "./test-support";
import { VALIDATION_CODES, validateMap } from "./validator";
import type { ValidationCode } from "./validator";

const at = (x: number, y: number): number => y * HAND_SIDE + x;

/** The hand-written map with one thing broken by hand. */
function broken(change: (map: MapData) => MapData | void): MapData {
  const map = copyMap(handMap());
  return change(map) ?? map;
}

function codes(map: MapData, rules: ValidationRules = HAND_RULES): ValidationCode[] {
  return validateMap(map, rules).problems.map((problem) => problem.code);
}

function rock(map: MapData, x: number, y: number): void {
  map.layers.terrain[at(x, y)] = TERRAIN.rock;
  map.layers.height[at(x, y)] = 10;
  map.layers.resource[at(x, y)] = 0;
}

/** One hand-broken map per rule. `only` marks breaks that trip exactly their own rule. */
const BREAKS: readonly { code: ValidationCode; only: boolean; what: string; map: () => MapData; rules?: ValidationRules }[] = [
  {
    code: "map.layers.invalid", only: true, what: "a terrain value outside the id table",
    map: () => broken((map) => { map.layers.terrain[7] = 9; }),
  },
  {
    code: "map.size.outOfRange", only: true, what: "a map smaller than the campaign allows",
    map: handMap, rules: { ...HAND_RULES, size: [96, 160] },
  },
  {
    code: "map.heights.inconsistent", only: true, what: "a floodplain tile that stands above every flood",
    map: () => broken((map) => { map.layers.height[at(8, 8)] = 12; }),
  },
  {
    code: "map.buildable.tooSmall", only: true, what: "a wall of rock that cuts the building land in two",
    map: () => broken((map) => { for (let y = 0; y < HAND_SIDE; y++) rock(map, 19, y); }),
  },
  {
    code: "map.floodplain.outOfRange", only: true, what: "six rows of floodplain turned into dry land",
    map: () => broken((map) => {
      for (let y = 0; y < 6; y++) for (let x = 6; x < 16; x++) {
        map.layers.terrain[at(x, y)] = TERRAIN.land;
        map.layers.height[at(x, y)] = 10;
      }
    }),
  },
  {
    code: "map.floodplain.bandTooSmall", only: true, what: "half of the highest band raised out of the flood",
    map: () => broken((map) => {
      for (let y = 0; y < 16; y++) for (let x = 14; x < 16; x++) {
        map.layers.terrain[at(x, y)] = TERRAIN.land;
        map.layers.height[at(x, y)] = 10;
      }
    }),
  },
  {
    code: "map.resource.unreachable", only: true, what: "the clay ringed by rock",
    map: () => broken((map) => {
      for (let x = 19; x <= 23; x++) { rock(map, x, 9); rock(map, x, 12); }
      for (let y = 10; y <= 11; y++) { rock(map, 19, y); rock(map, 23, y); }
    }),
  },
  {
    code: "map.resource.unreachable", only: true, what: "the clay dug away",
    map: () => broken((map) => { map.layers.resource.fill(0); }),
  },
  {
    code: "map.river.notContinuous", only: true, what: "a dam of rock across the river",
    map: () => broken((map) => { for (let x = 2; x < 6; x++) rock(map, x, 10); }),
  },
  {
    code: "map.river.notContinuous", only: false, what: "a river that stops short of the south edge",
    map: () => broken((map) => { for (let y = 20; y < HAND_SIDE; y++) for (let x = 2; x < 6; x++) rock(map, x, y); }),
  },
  {
    code: "map.monument.noFit", only: true, what: "a rock in the monument rectangle",
    map: () => broken((map) => { rock(map, 21, 21); }),
  },
  {
    code: "map.monument.noFit", only: true, what: "a step in the monument rectangle",
    map: () => broken((map) => { map.layers.height[at(21, 21)] = 11; }),
  },
  {
    code: "map.monument.noFit", only: true, what: "a monument rectangle on the low bank",
    map: () => broken((map) => ({ ...map, monument: { x: 16, y: 20, w: 4, h: 3 } })),
  },
  {
    code: "map.entryExit.misplaced", only: true, what: "an entry point in the middle of the map",
    map: () => broken((map) => ({ ...map, entry: { x: 24, y: 5 } })),
  },
  {
    code: "map.entryExit.misplaced", only: false, what: "an exit point in the river",
    map: () => broken((map) => ({ ...map, exit: { x: 3, y: HAND_SIDE - 1 } })),
  },
  {
    code: "map.entryExit.notConnected", only: false, what: "a marsh from the floodplain to the east edge",
    map: () => broken((map) => {
      for (let x = 16; x < HAND_SIDE; x++) {
        map.layers.terrain[at(x, 16)] = TERRAIN.marsh;
        map.layers.height[at(x, 16)] = 5;
      }
    }),
  },
  {
    code: "map.pockets.tooMany", only: true, what: "two single tiles of land walled in by rock",
    map: () => broken((map) => {
      for (const cx of [26, 29]) {
        rock(map, cx - 1, 5); rock(map, cx + 1, 5); rock(map, cx, 4); rock(map, cx, 6);
      }
    }),
  },
];

describe("static map validator", () => {
  it("passes the hand-written map", () => {
    const report = validateMap(handMap(), HAND_RULES);
    expect(report.problems).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.analysis).toMatchObject({
      largestBuildable: 512, floodplainTiles: 320, bandTiles: [64, 64, 64, 64, 64], lowBankTiles: 32,
      floodReach: [128, 192, 256, 320, 352], riverTiles: 128, riverEdges: ["north", "south"], entryToExit: 31, entryToFields: 8,
    });
  });

  for (const entry of BREAKS) {
    it(`fails with ${entry.code} on ${entry.what}`, () => {
      const found = codes(entry.map(), entry.rules);
      if (entry.only) expect(found).toEqual([entry.code]);
      else expect(found).toContain(entry.code);
    });
  }

  it("has a hand-broken map for every rule", () => {
    const covered = new Set(BREAKS.map((entry) => entry.code));
    expect([...covered].sort()).toEqual([...VALIDATION_CODES].sort());
  });

  it("reports every failed rule at once, each with the numbers behind it", () => {
    const map = broken((m) => {
      for (let x = 2; x < 6; x++) rock(m, x, 10);
      rock(m, 21, 21);
    });
    const report = validateMap(map, HAND_RULES);
    expect(report.ok).toBe(false);
    expect(report.problems.map((problem) => problem.code)).toEqual(["map.river.notContinuous", "map.monument.noFit"]);
    for (const problem of report.problems) expect(problem.detail.length).toBeGreaterThan(0);
  });

  it("looks for a monument site itself when the map records none", () => {
    const none = broken((map) => ({ ...map, monument: null }));
    expect(codes(none)).toEqual([]);
    expect(codes(none, { ...HAND_RULES, monument: { w: 20, h: 3 } })).toEqual(["map.monument.noFit"]);
    expect(codes(none, { ...HAND_RULES, monument: null })).toEqual([]);
  });

  it("counts a resource spot as reachable when a camp can stand at its edge", () => {
    // Reeds on a marsh pocket in the floodplain: no road enters the marsh, the bed is still in reach.
    const map = broken((m) => {
      for (let y = 20; y <= 22; y++) for (let x = 8; x <= 10; x++) {
        m.layers.terrain[at(x, y)] = TERRAIN.marsh;
        m.layers.resource[at(x, y)] = 2;
      }
      return { ...m, resourceIds: ["clay", "reeds"] };
    });
    const rules: ValidationRules = { ...HAND_RULES, requiredResources: [{ id: "reeds", minTiles: 9 }], floodplainTiles: [250, 340] };
    const report = validateMap(map, rules);
    expect(report.problems).toEqual([]);
    expect(report.analysis?.resources).toEqual([{ id: "clay", tiles: 6, reachable: 6 }, { id: "reeds", tiles: 9, reachable: 9 }]);
  });
});
