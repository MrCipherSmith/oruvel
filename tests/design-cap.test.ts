// NFR-PERF-06, TR-10: the caps the scripted runs are held to are those of the specification. The
// table of PRD 6.2 is read here, so that neither it nor the data can change alone.

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { loadDesignCap } from "../packages/content/src/index.js";

const prd = readFileSync(new URL("../docs/planning/prd.md", import.meta.url), "utf8");

/** The value of a tunable's row, "| `key` | 1,000 | note |". */
function valueOf(key: string): number {
  const row = prd.split("\n").find((line) => line.startsWith(`| \`${key}\` |`));
  if (row === undefined) throw new Error(`the specification has no row for ${key}`);
  return Number((row.split("|")[2] ?? "").replace(/[ ,%]/g, ""));
}

describe("the size of town the game is designed for", () => {
  it("is the same in the data and in the specification", () => {
    expect(loadDesignCap()).toEqual({
      buildingInstances: valueOf("city.designCap.buildingInstances"),
      figuresRendered: valueOf("city.designCap.figuresRendered"),
      goalRunSharePercent: valueOf("city.designCap.goalRunShare"),
    });
  });
});
