// The settler with the footbridge and Dovar (newWays.ts). The table over twenty towns is `pnpm --filter @rc/settler dalmuth-ways`.
import type { SimView } from "@rc/sim-core";
import { describe, expect, it } from "vitest";
import { newWayPlan } from "./newWays";
import { runSettler } from "./run";
import { loadWorld } from "./world";

const world = await loadWorld("m04_road_keepers_port");
const { content } = world.start;

describe("the settler and what came to Dalmuth last", () => {
  it("each way adds its own part to the plan and nothing else", () => {
    expect(newWayPlan(world.plan, "shipped")).toEqual(world.plan);
    expect(newWayPlan(world.plan, "bridge")).toMatchObject({ chains: world.plan.chains, bridge: { road: "road_footbridge" } });
    const great = newWayPlan(world.plan, "bridge-great");
    expect(great).toMatchObject({ bridge: { road: "road_footbridge" }, feasts: { great: true } });
    expect(great.chains?.slice(-2).map(({ building }) => building)).toEqual(["shrine_dovar", "brewery"]);
    expect(newWayPlan(world.plan, "great").bridge).toBeUndefined();
  });

  it("lays a bridge out of its own purse and sows on the other bank", () => {
    let view: SimView | null = null;
    const { report } = runSettler(world, 5, { years: 6, plan: newWayPlan(world.plan, "bridge"), onStep: (_events, now) => { view = now; } });
    if (view === null) throw new Error("nothing was played");
    const { grid, buildings: b } = view as SimView;
    const [river, bridge] = [content.terrain.findIndex(({ id }) => id === "river"), content.roads.findIndex(({ id }) => id === "road_footbridge") + 1];
    expect(report.invariantProblems).toEqual([]);
    expect(Array.from(grid.layers.road).filter((road) => road === bridge).length).toBeGreaterThan(0);
    let west = 0;
    for (let i = 0; i < b.slots; i++) {
      if (b.alive[i] !== 1 || content.buildings[b.kind[i] ?? -1]?.plot == null) continue;
      const row = (b.y[i] ?? 0) * grid.width;
      let beyond = false;
      for (let x = b.x[i] ?? 0; x < grid.width; x++) if (grid.layers.terrain[row + x] === river) beyond = true;
      if (beyond) west++;
    }
    expect(west).toBeGreaterThan(0);
  }, 120_000);
});
