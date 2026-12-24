// @vitest-environment happy-dom
import type { CalendarDef } from "@rc/content";
import { h, render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createMockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { applySample, calendar as calendarSignal } from "../store";
import { YearRing } from "./YearRing";
import { RING, levelRadius, monthTicks, seasonArcs } from "./yearRingGeometry";

const shipped = shippedCalendar();

/** A calendar unlike the shipped one: two seasons of one and five months. */
const lopsided: CalendarDef = {
  tickMs: 100,
  ticksPerDay: 40,
  daysPerMonth: 10,
  seasons: [
    { id: "short", nameKey: "calendar.season.swell", firstMonth: 0, monthCount: 1 },
    { id: "long", nameKey: "calendar.season.greening", firstMonth: 1, monthCount: 5 },
  ],
  months: [0, 1, 1, 1, 1, 1].map((season, index) => ({ id: `m${index}`, nameKey: "calendar.month.brim", season })),
};

/** Clock angle of a point in degrees: 0 at the top, growing clockwise. */
const clock = (x: number, y: number): number => ((Math.atan2(y, x) * 180) / Math.PI + 90 + 360) % 360;

interface Arc {
  readonly from: number;
  readonly sweep: number;
  readonly radius: number;
  readonly large: boolean;
}

function readArc(d: string): Arc {
  const match = /^M (\S+) (\S+) A (\S+) \S+ 0 ([01]) 1 (\S+) (\S+)/.exec(d);
  if (match === null) throw new Error(`not an arc: ${d}`);
  const [x1, y1, radius, large, x2, y2] = match.slice(1).map(Number);
  const from = clock(x1 ?? 0, y1 ?? 0);
  return { from, sweep: (clock(x2 ?? 0, y2 ?? 0) - from + 360) % 360, radius: radius ?? 0, large: large === 1 };
}

let root: HTMLElement;

function draw(calendar: CalendarDef, patch: Parameters<ReturnType<typeof createMockBridge>["set"]>[0] = {}): void {
  act(() => {
    calendarSignal.value = calendar;
    applySample({ ...createMockBridge(calendar).current(), ...patch });
    render(h(YearRing, null), root);
  });
}

const seasonPaths = (): Element[] => [...root.querySelectorAll("path[data-season]")];

beforeEach(() => {
  document.body.innerHTML = '<div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
});

afterEach(() => {
  act(() => {
    render(null, root);
  });
});

describe("Year Ring", () => {
  it("is a vector element with one arc per season, in calendar order", () => {
    draw(shipped);
    expect(root.querySelector("svg")?.getAttribute("role")).toBe("img");
    expect(root.querySelector("canvas")).toBeNull();
    expect(seasonPaths().map((path) => path.getAttribute("data-season"))).toEqual(shipped.seasons.map((season) => season.id));
  });

  it.each([
    ["the shipped calendar", shipped],
    ["a calendar of one and five months", lopsided],
  ])("draws arcs whose lengths match the season lengths of %s", (_name, calendar) => {
    draw(calendar);
    const months = calendar.months.length;
    const arcs = seasonPaths().map((path) => readArc(path.getAttribute("d") ?? ""));
    expect(arcs).toHaveLength(calendar.seasons.length);
    calendar.seasons.forEach((season, index) => {
      const arc = arcs[index];
      const expected = (season.monthCount / months) * 360 - RING.gapDegrees;
      expect(arc?.sweep).toBeCloseTo(expected, 0);
      expect(arc?.from).toBeCloseTo((season.firstMonth / months) * 360 + RING.gapDegrees / 2, 0);
      expect(arc?.radius).toBe(RING.rim);
      expect(arc?.large).toBe(expected > 180);
    });
    // The arcs and their gaps make the whole year.
    expect(arcs.reduce((sum, arc) => sum + arc.sweep + RING.gapDegrees, 0)).toBeCloseTo(360, 0);
  });

  it("has unequal arcs for the shipped seasons, in the ratio of their months", () => {
    const spans = seasonArcs(shipped).map((arc) => arc.end - arc.start);
    expect(new Set(shipped.seasons.map((season) => season.monthCount)).size).toBeGreaterThan(1);
    shipped.seasons.forEach((season, index) => {
      expect(spans[index]).toBeCloseTo(season.monthCount / shipped.months.length, 10);
    });
  });

  it("ticks every month start that is not a season start", () => {
    draw(shipped);
    expect(monthTicks(shipped)).toHaveLength(shipped.months.length - shipped.seasons.length);
    expect(root.querySelectorAll("line").length - 2).toBe(shipped.months.length - shipped.seasons.length);
  });

  it("points today's hand at the day of the year", () => {
    const days = shipped.months.length * shipped.daysPerMonth;
    for (const day of [0, days / 4, days / 2, days - 1]) {
      draw(shipped, { dayOfYear: day });
      const hand = root.querySelector("g[data-hand-day] line");
      const angle = clock(Number(hand?.getAttribute("x2")), Number(hand?.getAttribute("y2")));
      const expected = (day / days) * 360;
      expect(Math.min(Math.abs(angle - expected), 360 - Math.abs(angle - expected))).toBeLessThan(0.01);
      expect(root.querySelector("g[data-hand-day]")?.getAttribute("data-hand-day")).toBe(String(day));
    }
  });

  it("shows the forecast band only after the Reading, on the forecast season's arc, thicker for a stronger flood", () => {
    const river = createMockBridge(shipped).current().river;
    draw(shipped, { river: { ...river, forecast: null } });
    expect(root.querySelector("path[data-forecast-step]")).toBeNull();

    const widths: number[] = [];
    for (const step of [1, 5]) {
      draw(shipped, { river: { ...river, forecast: { nameKey: "flood.strength.fair.name", step, steps: 5, seasonIndex: 0, confidencePercent: 70 } } });
      const band = root.querySelector("path[data-forecast-step]");
      expect(band?.getAttribute("data-forecast-step")).toBe(String(step));
      const d = band?.getAttribute("d") ?? "";
      const outer = readArc(d);
      const season = shipped.seasons[0];
      expect(outer.sweep).toBeCloseTo(((season?.monthCount ?? 0) / shipped.months.length) * 360 - RING.gapDegrees, 0);
      const inner = /L \S+ \S+ A (\S+)/.exec(d);
      widths.push(outer.radius - Number(inner?.[1]));
    }
    expect(widths[0]).toBeCloseTo(RING.bandStep, 5);
    expect(widths[1]).toBeCloseTo(RING.bandStep * 5, 5);
    expect(RING.bandOuter - RING.bandStep * 5).toBeGreaterThan(RING.levelFull);
  });

  it("draws the level curve from the sample, between low water and full scale", () => {
    const river = createMockBridge(shipped).current().river;
    draw(shipped, { river: { ...river, levels: [0, 6, 3, 0], levelMax: 6 } });
    const d = root.querySelector("path:not([data-season]):not([data-forecast-step])")?.getAttribute("d") ?? "";
    const radii = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Math.hypot(Number(m[1]), Number(m[2])));
    expect(radii).toHaveLength(4);
    expect(radii[0]).toBeCloseTo(RING.levelLow, 1);
    expect(radii[1]).toBeCloseTo(RING.levelFull, 1);
    expect(radii[2]).toBeCloseTo(levelRadius(3, 6), 1);
    expect(levelRadius(99, 6)).toBe(RING.levelFull);
  });

  it("marks sowing and harvest at their days, by shape", () => {
    draw(shipped);
    const river = createMockBridge(shipped).current().river;
    const days = shipped.months.length * shipped.daysPerMonth;
    const sowing = root.querySelector('[data-mark="sowing"]');
    expect(sowing?.tagName.toLowerCase()).toBe("circle");
    expect(clock(Number(sowing?.getAttribute("cx")), Number(sowing?.getAttribute("cy")))).toBeCloseTo(((river.sowingDay ?? 0) / days) * 360, 1);
    expect(root.querySelector('[data-mark="harvest"]')?.tagName.toLowerCase()).toBe("rect");
    expect(sowing?.querySelector("title")?.textContent).toBe("Сев");
  });
});
