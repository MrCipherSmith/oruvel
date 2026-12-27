// The guide's word about the other bank (decision D_bridge_hint), in towns the scripted settler plays: it comes when bread is short and
// the good ground by the town's roads is taken, and a bridge ends it. Nothing in it is a rule: the towns are played as before.
import type { MissionSpec } from "@rc/content";
import type { SimEvent, SimView } from "@rc/sim-core";
import type { GuideSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createFloodOutlook } from "../../apps/game/src/guide/floodOutlook";
import { createGuidance } from "../../apps/game/src/guide/guidance";
import { OTHER_BANK_FROM_PEOPLE, fieldsThatFit, otherBank } from "../../apps/game/src/guide/otherBank";
import { newWayPlan } from "../../tools/settler/src/newWays";
import { runSettler } from "../../tools/settler/src/run";
import { loadWorld } from "../../tools/settler/src/world";

const KEY = "guide.step.plot.otherBank";
const world = await loadWorld("m04_road_keepers_port");
const { content } = world.start;
const mission = content.missions[0] as MissionSpec;
const bridgeIndex = content.roads.findIndex(({ bridge }) => bridge != null);
const bridgeStands = (view: SimView): boolean => Array.from(view.grid.layers.road).includes(bridgeIndex + 1);
/** Days of a town with its bridge that are listened to: a year and a half. */
const DAYS_WITH_BRIDGE = 18 * content.calendar.daysPerMonth;

/** Plays a town with the game's own guidance beside it, and hands every day's guide to `each` until that returns true. */
function guided(way: "shipped" | "bridge", seed: number, years: number, each: (guide: GuideSample, view: SimView) => boolean): void {
  let now = 0;
  let told: (events: readonly SimEvent[], tick: number) => void = () => undefined;
  let guidance: ReturnType<typeof createGuidance> | null = null;
  runSettler(world, seed, {
    years, plan: newWayPlan(world.plan, way),
    onStep: (events, view) => {
      guidance ??= createGuidance({
        view, content, mission, continued: true, clock: { now: () => now }, moveView: () => undefined, select: () => undefined,
        loop: { onEvents: (listener) => { told = listener; return () => undefined; }, onFrame: () => () => undefined },
      });
      if (events.length > 0) told(events, view.tick);
    },
    until: (view) => {
      now += 1000;
      const guide = guidance?.sample().guide;
      return guide != null && each(guide, view);
    },
  });
}

describe("the word about the other bank", () => {
  it("counts fields of 4 by 4 without overlap", () => {
    expect(fieldsThatFit(() => true, 9, 8)).toBe(4);
    expect(fieldsThatFit((x) => x !== 3, 8, 4)).toBe(1);
    expect(fieldsThatFit(() => true, 3, 40)).toBe(0);
  });

  it("comes in a grown town of Dalmuth that lacks bread and good ground by its roads, and leads to the roads of the build bar", () => {
    const early: string[] = [];
    let found: { guide: GuideSample; people: number } | null = null;
    guided("shipped", 2, 9, (guide, view) => {
      const people = view.city().population;
      if (guide.lineKey !== KEY) return false;
      if (people < OTHER_BANK_FROM_PEOPLE) early.push(String(people));
      found = { guide, people };
      return true;
    });
    expect(early).toEqual([]);
    expect(found).toMatchObject({ guide: { current: "plot", category: "roads" } });
    const { feeds, here, more, left } = (found as unknown as { guide: GuideSample }).guide.lineParams as Record<string, number>;
    expect(feeds).toBeLessThan(here ?? 0);
    expect(left).toBeLessThan(more ?? 0);
  }, 120_000);

  it("is silent once a bridge stands", () => {
    let days = 0;
    const said: number[] = [];
    guided("bridge", 2, 8, (guide, view) => {
      if (!bridgeStands(view)) return false;
      days += 1;
      if (guide.lineKey === KEY) said.push(view.tick);
      return days >= DAYS_WITH_BRIDGE;
    });
    expect(days).toBe(DAYS_WITH_BRIDGE);
    expect(said).toEqual([]);
  }, 120_000);

  it("is never said in a mission without the bridge", async () => {
    for (const id of ["m01_first_furrow", "m02_clay_and_reed", "m03_keepers_hill"]) {
      const { start, plan } = await loadWorld(id);
      let last: SimView | null = null;
      runSettler({ start, plan }, 1, { years: 1, onStep: (_events, view) => { last = view; } });
      const view = last as unknown as SimView;
      expect(otherBank(view, start.content, start.content.missions[0] ?? null, createFloodOutlook(view), 99), id).toBeNull();
    }
  }, 120_000);
});
