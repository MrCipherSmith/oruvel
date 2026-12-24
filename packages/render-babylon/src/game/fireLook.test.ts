import { loadBaseContent, loadTroubleLook } from "@rc/content";
import { describe, expect, it } from "vitest";

import {
  curveAt, drawFire, drawLeap, drawRubble, drawSteam, FIRE_STAGES, fireAmounts, fireShare, fireStage, kept, noFire, puffThick, sizeAt,
  drawFall, drawHearth, hearthStrength, type FirePlace, type FrameLook, type LookSink, type Puff,
} from "./fireLook.js";
import type { Rgb } from "./look.js";

const look = loadTroubleLook();
const { calendar, risk } = loadBaseContent();
const DAY = calendar.ticksPerDay;
const grey: Rgb = [0.5, 0.5, 0.5];

const house: FirePlace = {
  seed: 4711, ground: 3.5, scale: 1, middle: { x: 10, z: 20 },
  roof: [[10, 1.2, 20], [10.4, 0.9, 20.3], [9.5, 0.9, 19.7], [10.5, 0.8, 19.5]].map(([x = 0, y = 0, z = 0]) => ({ x, y, z, outX: 0, outZ: 0 })),
  openings: [{ x: 10, y: 0.3, z: 19.2, outX: 0, outZ: -1 }],
};
const frameAt = (clock: number, more: Partial<FrameLook> = {}): FrameLook => ({
  look, tones: { pale: grey, dark: grey, ash: grey, steam: grey, hearth: grey, dust: grey, ember: grey }, clock, size: 1, still: false, light: false, ...more,
});

/** Keeps what is drawn, as plain rows. */
class Paper implements LookSink {
  readonly flames: number[][] = [];
  readonly puffs: number[][] = [];
  flame(...row: [number, number, number, number, number, number, number, number]): void {
    this.flames.push(row);
  }
  puff({ x, y, z, radius, own, torn, thick }: Puff): void {
    this.puffs.push([x, y, z, radius, own, torn, thick]);
  }
}
const drawn = (draw: (paper: Paper) => void): Paper => {
  const paper = new Paper();
  draw(paper);
  return paper;
};
/** A fire that broke out at tick 1000, the first of a day, so many ticks later. */
const fireAfter = (ticks: number, more: Partial<FrameLook> = {}): Paper => {
  const amounts = noFire();
  fireAmounts(look, ticks / (risk.fireBurnDays * DAY), amounts);
  return drawn((paper) => { drawFire(house, amounts, 1000, frameAt(1000 + ticks, more), paper); });
};

describe("the stages of a fire", () => {
  it("follow the days the simulation counts, in order and without a step back", () => {
    let last = -1;
    const seen = new Set<string>();
    for (let days = risk.fireBurnDays; days >= 1; days--) {
      for (let tick = 0; tick < DAY; tick++) {
        const share = fireShare(days, tick, risk.fireBurnDays, DAY);
        expect(share).toBeGreaterThan(last);
        last = share;
        const stage = fireStage(look, share);
        expect(FIRE_STAGES.indexOf(stage)).toBeGreaterThanOrEqual(seen.size - 1);
        seen.add(stage);
      }
    }
    expect([...seen]).toEqual([...FIRE_STAGES]);
  });

  it("begin with smoke alone, then the door, then the roof, and end with sinking walls", () => {
    const first = fireAfter(20);
    expect(first.flames).toHaveLength(0);
    expect(first.puffs.length).toBeGreaterThan(0);
    const amounts = noFire();
    fireAmounts(look, 0.3, amounts);
    expect(amounts.openings).toBeGreaterThan(0.5);
    expect(amounts.roof).toBe(0);
    expect(amounts.sink).toBe(0);
    fireAmounts(look, 0.7, amounts);
    expect(amounts.roof).toBe(1);
    fireAmounts(look, 1, amounts);
    expect(amounts.sink).toBeGreaterThan(0.3);
  });

  it("only add soot, never take it off", () => {
    let soot = 0;
    for (let percent = 0; percent <= 100; percent++) {
      const now = curveAt(look.curves.soot, percent);
      expect(now).toBeGreaterThanOrEqual(soot);
      soot = now;
    }
    expect(soot).toBe(1);
  });
});

describe("the look of a fire", () => {
  it("is the same for the same building and tick, and another for another building", () => {
    expect(fireAfter(120.5)).toEqual(fireAfter(120.5));
    const amounts = noFire();
    fireAmounts(look, 0.6, amounts);
    const at = (seed: number): Paper => drawn((paper) => { drawFire({ ...house, seed }, amounts, 1000, frameAt(1120), paper); });
    expect(at(1)).not.toEqual(at(2));
  });

  it("has no smoke that is older than the fire", () => {
    const most = (ticks: number): number => fireAfter(ticks).puffs.length;
    expect(most(4)).toBeLessThanOrEqual(3);
    expect(most(100)).toBeGreaterThan(8);
  });

  it("never jumps: at the fastest speed no tongue changes its height by a third within a tenth of a second", () => {
    for (let ticks = 100; ticks < 160; ticks += 4) {
      const now = fireAfter(ticks).flames.slice(0, 5);
      const next = fireAfter(ticks + 4).flames.slice(0, 5);
      now.forEach((row, i) => { expect(Math.abs((next[i]?.[4] ?? 0) / (row[4] ?? 1) - 1)).toBeLessThan(0.34); });
    }
  });

  it("stands still in the still form, and still shows flames and smoke", () => {
    const amounts = noFire();
    fireAmounts(look, 0.6, amounts);
    const at = (clock: number): Paper => drawn((paper) => { drawFire(house, amounts, 1000, frameAt(clock, { still: true }), paper); });
    expect(at(1121)).toEqual(at(1137.4));
    expect(at(1121).flames.length).toBeGreaterThan(3);
    expect(at(1121).puffs.length).toBeGreaterThan(5);
  });

  it("draws less in the light form, evenly spread", () => {
    const full = fireAfter(140);
    const light = fireAfter(140, { light: true });
    expect(light.flames.length).toBeLessThan(full.flames.length);
    expect(light.puffs.length).toBeLessThan(full.puffs.length);
    expect(light.flames.length).toBeGreaterThan(1);
    expect(Array.from({ length: 300 }, (_, i) => kept(true, 67, i)).filter(Boolean)).toHaveLength(201);
    for (let i = 1; i < 300; i++) expect(kept(true, 67, i) || kept(true, 67, i - 1)).toBe(true);
  });

  it("carries brands from one house to the next and is done", () => {
    const from = { x: 10, y: 5, z: 20, outX: 0, outZ: 0 };
    const to = { x: 12, y: 5, z: 20, outX: 0, outZ: 0 };
    const at = (since: number): Paper => drawn((paper) => { drawLeap(from, to, 7, since, frameAt(1000 + since), paper); });
    expect(at(look.leap.ticks / 2).flames.length).toBeGreaterThan(0);
    for (const row of at(look.leap.ticks / 2).flames) expect(row[0]).toBeGreaterThan(9.7);
    expect(at(look.leap.ticks * 2).flames).toHaveLength(0);
  });
});

describe("a column of smoke", () => {
  const { puffs } = fireAfter(150);

  it("is connected: every puff overlaps the next, which are of very different sizes", () => {
    for (let i = 1; i < puffs.length; i++) {
      const [a = [], b = []] = [puffs[i - 1], puffs[i]];
      const apart = Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (a[2] ?? 0) - (b[2] ?? 0));
      expect(apart).toBeLessThan((a[3] ?? 0) + (b[3] ?? 0));
    }
    const radii = puffs.map((row) => row[3] ?? 0);
    expect(Math.max(...radii)).toBeGreaterThan(2 * Math.min(...radii));
  });

  it("begins with the oldest puff, which is the highest, leans with the wind and has nearly dissolved", () => {
    const [oldest = [], youngest = []] = [puffs[0], puffs.at(-1)];
    expect(oldest[1]).toBeGreaterThan((youngest[1] ?? 0) + 3);
    expect(oldest[0]).toBeGreaterThan((youngest[0] ?? 0) + 1);
    expect(oldest[5]).toBeGreaterThan(0.7);
    expect(oldest[6]).toBeLessThan(0.05);
  });

  it("and the dust of falling walls is gone once they have settled", () => {
    const dust = (since: number): number => drawn((paper) => { drawFall(house, since, frameAt(1000 + since), paper); }).puffs.length;
    expect(dust(look.fall.ticks / 2)).toBe(look.fall.puffs);
    expect(dust(look.fall.ticks)).toBe(0);
  });
});

describe("the hearths of a street", () => {
  const seeds = Array.from({ length: 200 }, (_, i) => i * 733 + 11);

  it("smoke at hours of their own, only some at a time, and each of them some time", () => {
    for (const tick of [0, 300, 7000]) {
      const smoking = seeds.filter((seed) => hearthStrength(look, seed, tick) > 0).length / seeds.length;
      expect(smoking).toBeGreaterThan(look.home.smokingPercent / 100 - 0.15);
      expect(smoking).toBeLessThan(look.home.smokingPercent / 100 + 0.15);
    }
    for (const seed of seeds) {
      expect(Array.from({ length: 20 }, (_, i) => hearthStrength(look, seed, (i * look.home.smokingTicks) / 20)).some((strength) => strength > 0.5)).toBe(true);
    }
  });

  it("show the same thread for the same house and tick, and nothing moves in the still form", () => {
    const at = (clock: number, still: boolean): Paper => drawn((paper) => {
      for (const seed of seeds.slice(0, 10)) drawHearth(1, 1, 1, seed, frameAt(clock, { still }), paper);
    });
    expect(at(500.5, false)).toEqual(at(500.5, false));
    expect(at(500, true)).toEqual(at(530, true));
    expect(at(500, true).puffs.length).toBeGreaterThan(0);
  });
});

describe("after a fire", () => {
  const ruin = (days: number): Paper => drawn((paper) => { drawRubble(house, days, 1000, frameAt(1000 + days * DAY), paper); });

  it("smokes for some days, less and less, and is cold then", () => {
    const largest = (paper: Paper): number => Math.max(0, ...paper.puffs.map((row) => row[3] ?? 0));
    expect(ruin(2).puffs.length).toBeGreaterThan(8);
    expect(largest(ruin(2))).toBeGreaterThan(largest(ruin(6)));
    expect(ruin(look.rubble.smokeDays)).toEqual(new Paper());
    expect(ruin(look.rubble.emberDays + 0.1).flames).toHaveLength(0);
  });

  it("steams where it was put out, and stops", () => {
    const steam = (since: number): number => drawn((paper) => { drawSteam(house, 1000, frameAt(1000 + since), paper); }).puffs.length;
    expect(steam(30)).toBeGreaterThan(3);
    expect(steam(look.putOut.steamTicks + look.smoke.lifeTicks)).toBe(0);
  });
});

describe("sizes", () => {
  it("are larger from far away, and a puff gathers and thins out to nothing", () => {
    expect(sizeAt(look, 16)).toBeGreaterThan(sizeAt(look, 36));
    expect(sizeAt(look, 36)).toBeGreaterThan(sizeAt(look, 120));
    expect(puffThick(0)).toBe(0);
    expect(puffThick(0.2)).toBeGreaterThan(0.8);
    expect(puffThick(0.99)).toBeLessThan(0.02);
  });
});
