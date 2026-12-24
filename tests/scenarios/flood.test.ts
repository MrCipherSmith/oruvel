// M1-15: the yearly flood (PRD 7.3, FR-FLOD-01..04, 06; FR-ROAD-04). The acceptance
// criteria of PRD 7.3 that are in scope of the flood system are the tests marked "PRD 7.3".
// Expected values are worked out here from the shipped flood data with whole-number
// arithmetic of the test's own, not read back from the core.
import { describe, expect, it } from "vitest";
import { loadBaseContent } from "../../packages/content/src/index";
import type { ContentDb, MapDoc, MissionDef } from "../../packages/content/src/index";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { FloodParams, MissionFloodParams, Sim, SimEvent } from "../../packages/sim-core/src/index";
import { placeBuilding, placeRoad, scenario } from "./dsl";

const content = loadBaseContent();
const flood: FloodParams = content.flood;
const calendar = content.calendar;
const TICKS_PER_DAY = calendar.ticksPerDay;
const DAYS_PER_YEAR = calendar.daysPerMonth * calendar.months.length;
const TICKS_PER_YEAR = TICKS_PER_DAY * DAYS_PER_YEAR;
const STRENGTHS = flood.strengths.length;
const LOW_WATER = flood.lowWaterLevel ?? 0;
const FAIR = flood.strengths.findIndex((s) => s.id === "fair");
const MEAGRE = 0;
const TOP_PEAK = flood.strengths[STRENGTHS - 1]?.peakLevelSteps ?? 0;

type Mission = MissionDef & MissionFloodParams;

/** A mission whose first year has the given strength and whose later years always have `later`. */
function mission(first: number, later: number = first): Mission {
  return { id: "flood-test", firstFloodStrength: first, floodWeights: flood.strengths.map((_, i) => (i === later ? 1 : 0)) };
}

/**
 * The test valley, 16 x 6: two columns of river, then one column of floodplain for every
 * height step up to the highest peak ("bands", band b at x = 1 + b, height low water + b),
 * then open land above every flood.
 */
const BANDS = TOP_PEAK;
const WIDTH = 2 + BANDS + 8;
const HEIGHT = 6;
function bandedValley(): MapDoc {
  const terrain = new Uint8Array(WIDTH * HEIGHT);
  const height = new Uint8Array(WIDTH * HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const t = y * WIDTH + x;
      if (x < 2) { terrain[t] = 2; height[t] = 0; }
      else if (x < 2 + BANDS) { terrain[t] = 1; height[t] = LOW_WATER + x - 1; }
      else { terrain[t] = 0; height[t] = LOW_WATER + BANDS + 1; }
    }
  }
  return { id: "banded-valley", width: WIDTH, height: HEIGHT, terrainIds: ["land", "floodplain", "river"], layers: { terrain, height } };
}
const bandX = (band: number): number => 1 + band;
const bandOf = (x: number): number => (x >= 2 && x < 2 + BANDS ? x - 1 : 0);

// ---- the test's own arithmetic over the shipped curve ----

/** Whole height steps the water stands above low water at the first tick of a day. */
function stepsAboveLowAtDay(day: number, strength: number): number {
  const peak = flood.strengths[strength]?.peakLevelSteps ?? 0;
  const d = day % DAYS_PER_YEAR;
  for (let i = 0; i + 1 < flood.curve.length; i++) {
    const a = flood.curve[i];
    const b = flood.curve[i + 1];
    if (a === undefined || b === undefined || d < a.dayOfYear || d > b.dayOfYear) continue;
    const span = b.dayOfYear - a.dayOfYear;
    const percentTimesSpan = a.percentOfPeak * span + (b.percentOfPeak - a.percentOfPeak) * (d - a.dayOfYear);
    return Math.floor((peak * percentTimesSpan) / (100 * span));
  }
  return 0;
}

/** Days of a year that begin with a band under water. */
function floodedDays(band: number, strength: number): number {
  let days = 0;
  for (let d = 0; d < DAYS_PER_YEAR; d++) if (stepsAboveLowAtDay(d, strength) >= band) days++;
  return days;
}

/** Fertility after one more year: the carried-over share, then the daily gain up to the cap. */
function fertilityAfterYear(before: number, band: number, strength: number, firstYear: boolean): number {
  const carried = firstYear ? before : Math.floor((before * flood.fertilityCarryOverPercent) / 100);
  return Math.min(flood.fertilityCap, carried + flood.fertilityPerFloodedDay * floodedDays(band, strength));
}

const fertilityOfBand = (sim: Sim, band: number): number => sim.view.grid.layers.fertility[2 * WIDTH + bandX(band)] ?? -1;
const floodOfBand = (sim: Sim, band: number): number => sim.view.grid.layers.flood[2 * WIDTH + bandX(band)] ?? -1;

function stepTo(sim: Sim, tick: number, each?: (events: readonly SimEvent[]) => void): void {
  while (sim.view.tick < tick) {
    const { events } = sim.step();
    if (each !== undefined) each(events);
  }
}

describe("the shipped flood data is what these tests assume", () => {
  it("five strengths, weakest first, on a curve that is low when the year turns", () => {
    expect(flood.strengths.map((s) => s.id)).toEqual(["meagre", "low", "fair", "generous", "wild"]);
    expect(stepsAboveLowAtDay(0, STRENGTHS - 1)).toBe(0);
    expect(stepsAboveLowAtDay(DAYS_PER_YEAR - 1, STRENGTHS - 1)).toBe(0);
    expect(BANDS).toBeGreaterThanOrEqual(STRENGTHS);
  });
});

describe("river level (FR-FLOD-01, FR-FLOD-02)", () => {
  it("PRD 7.3: with a fixed seed, the tiles flooded at peak equal the flood-reach layer of each strength", () => {
    for (let strength = 0; strength < STRENGTHS; strength++) {
      const peak = flood.strengths[strength]?.peakLevelSteps ?? 0;
      const run = scenario(`peak of strength ${String(strength)}`).given(bandedValley(), { mission: mission(strength), seed: 20261223 }).run(TICKS_PER_YEAR);
      // Run it again and watch every tick: which tiles were ever under water, and when the most were.
      const sim = createSim(content, bandedValley(), mission(strength), 20261223);
      const everWet = new Uint8Array(WIDTH * HEIGHT);
      let mostWet = 0;
      let atPeak: number[] = [];
      for (let tick = 0; tick < TICKS_PER_YEAR; tick++) {
        const layer = sim.view.grid.layers.flood;
        const wet: number[] = [];
        for (let t = 0; t < layer.length; t++) if (layer[t] !== 0) wet.push(t);
        for (const t of wet) everWet[t] = 1;
        if (wet.length > mostWet) {
          mostWet = wet.length;
          atPeak = wet;
        }
        sim.step();
      }
      expect(sim.hash()).toBe(run.finalHash);
      const reach = sim.view.flood.reach(strength);
      // The reach layer by the test's own rule: floodplain at or below low water + peak.
      const expected: number[] = [];
      for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (bandOf(x) >= 1 && bandOf(x) <= peak) expected.push(y * WIDTH + x);
      expect(Array.from(reach).flatMap((v, t) => (v === 1 ? [t] : [])), `reach ${String(strength)}`).toEqual(expected);
      expect(atPeak, `flooded at peak ${String(strength)}`).toEqual(expected);
      expect(Array.from(everWet).flatMap((v, t) => (v === 1 ? [t] : [])), `ever flooded ${String(strength)}`).toEqual(expected);
      expect(expected.length).toBe(peak * HEIGHT); // a weaker flood reaches fewer bands
    }
  });

  it("rises through the first month, stands highest in the second, falls through the third and stays low after", () => {
    const sim = createSim(content, bandedValley(), mission(FAIR), 5);
    const view = sim.view.flood;
    const peakFp = (LOW_WATER + (flood.strengths[FAIR]?.peakLevelSteps ?? 0)) * 1024;
    const month = TICKS_PER_DAY * calendar.daysPerMonth;
    let previous = view.levelFpAt(0);
    expect(previous).toBe(LOW_WATER * 1024);
    for (let tick = 1; tick <= month; tick++) {
      const level = view.levelFpAt(tick);
      expect(level).toBeGreaterThanOrEqual(previous);
      expect(level - previous).toBeLessThanOrEqual(8); // smooth: a few thousandths of a step per tick
      previous = level;
    }
    expect(view.levelFpAt(month)).toBe(peakFp);
    expect(view.levelFpAt(month + month / 2)).toBe(peakFp);
    for (let tick = 2 * month; tick <= 3 * month; tick++) {
      const level = view.levelFpAt(tick);
      expect(level).toBeLessThanOrEqual(previous);
      previous = level;
    }
    for (let m = 3; m < calendar.months.length; m++) expect(view.levelFpAt(m * month + 7)).toBe(LOW_WATER * 1024);
    // The view's level is the level of the current tick, and the layer follows its whole step.
    stepTo(sim, month - 100);
    expect(view.levelFp).toBe(view.levelFpAt(sim.view.tick));
    const steps = (view.levelFp >> 10) - LOW_WATER;
    for (let band = 1; band <= BANDS; band++) expect(floodOfBand(sim, band)).toBe(band <= steps ? steps - band + 1 : 0);
    expect(sim.debugCheck()).toEqual([]);
  });

  it("the flood layer is derived: it is not in the save and is rebuilt on load (MAP-M2)", () => {
    const sim = createSim(content, bandedValley(), mission(FAIR), 5);
    stepTo(sim, TICKS_PER_DAY * 30);
    expect(floodOfBand(sim, 1)).toBeGreaterThan(0);
    const doc = sim.serialize();
    expect(doc.grid.layers["flood"]).toBeUndefined();
    const loaded = loadSim(content, doc);
    expect(Array.from(loaded.view.grid.layers.flood as ArrayLike<number>)).toEqual(Array.from(sim.view.grid.layers.flood as ArrayLike<number>));
    expect(loaded.debugCheck()).toEqual([]);
    // Continuing from the save equals the uninterrupted run, through the fall of the water.
    for (let i = 0; i < TICKS_PER_DAY * 50; i++) {
      sim.step();
      loaded.step();
      if (sim.hash() !== loaded.hash()) throw new Error(`diverged at tick ${String(sim.view.tick)}`);
    }
    expect(loaded.debugCheck()).toEqual([]);
    expect(floodOfBand(loaded, 1)).toBe(0);
  });
});

describe("a save written before the city had a flood", () => {
  it("loads with the content's start values, the same city every time, and plays on", () => {
    // What a migrated version-1 save looks like: no strength table, no weights, zero scalars.
    const before = createSim({ ...content, flood: null } as unknown as ContentDb, bandedValley(), { id: "flood-test" }, 31);
    for (let i = 0; i < 100; i++) before.step();
    const doc = before.serialize();
    expect(doc.idTables.floodStrengths).toEqual([]);
    expect(doc.city.floodWeights.length).toBe(0);
    expect(before.view.flood.active).toBe(false);

    const loaded = loadSim(content, doc);
    expect(loaded.view.flood.active).toBe(true);
    expect(loaded.view.flood.strength >= 0 && loaded.view.flood.strength < STRENGTHS).toBe(true);
    expect(Array.from(loaded.serialize().city.floodWeights)).toEqual(flood.strengths.map((s) => s.weight));
    expect(loaded.debugCheck()).toEqual([]);
    expect(loadSim(content, doc).hash()).toBe(loaded.hash());
    // The other way round is refused: a flood city cannot load into content without a flood.
    expect(() => loadSim({ ...content, flood: null } as unknown as ContentDb, loaded.serialize())).toThrow(/flood strength/);
    stepTo(loaded, TICKS_PER_YEAR + 2);
    expect(loaded.debugCheck()).toEqual([]);
    expect(fertilityOfBand(loaded, 1)).toBeGreaterThan(0);
  });
});

describe("fertility (FR-FLOD-04)", () => {
  it("is refilled by the days a tile spends under water, up to the cap", () => {
    const run = scenario("a fair year").given(bandedValley(), { mission: mission(FAIR) }).run(TICKS_PER_YEAR - 1);
    const fairPeak = flood.strengths[FAIR]?.peakLevelSteps ?? 0;
    for (let band = 1; band <= BANDS; band++) {
      const days = floodedDays(band, FAIR);
      expect(days > 0, `band ${String(band)}`).toBe(band <= fairPeak);
      expect(fertilityOfBand(run.sim, band), `band ${String(band)}`).toBe(Math.min(flood.fertilityCap, flood.fertilityPerFloodedDay * days));
    }
    // Lower bands lie under water longer and end the year at least as fertile.
    for (let band = 2; band <= BANDS; band++) expect(fertilityOfBand(run.sim, band)).toBeLessThanOrEqual(fertilityOfBand(run.sim, band - 1));
    expect(Math.max(...[1, 2, 3].map((band) => fertilityOfBand(run.sim, band)))).toBeLessThanOrEqual(flood.fertilityCap);
    // Ground that is not floodplain never gains any.
    const fertility = run.view.grid.layers.fertility;
    for (let t = 0; t < fertility.length; t++) if (bandOf(t % WIDTH) === 0) expect(fertility[t]).toBe(0);
  });

  it("PRD 7.3: in a Meagre year the highest band is not flooded and keeps at most the carry-over of its Fair-year value", () => {
    const sim = scenario("fair, then meagre").given(bandedValley(), { mission: mission(FAIR, MEAGRE), derivedCheckEvery: 40 }).run(2 * TICKS_PER_YEAR - 1).sim;
    // Run again by hand to read the values at the end of each year.
    const again = createSim(content, bandedValley(), mission(FAIR, MEAGRE), 20261223);
    stepTo(again, TICKS_PER_YEAR - 1);
    expect(again.view.flood.strength).toBe(FAIR);
    const afterFair: number[] = [];
    for (let band = 1; band <= BANDS; band++) afterFair[band] = fertilityOfBand(again, band);
    const wetInMeagre = new Uint8Array(BANDS + 1);
    stepTo(again, TICKS_PER_YEAR + 1); // the first step of the new year puts the drawn strength in force
    while (again.view.tick < 2 * TICKS_PER_YEAR - 1) {
      expect(again.view.flood.strength).toBe(MEAGRE);
      for (let band = 1; band <= BANDS; band++) if (floodOfBand(again, band) !== 0) wetInMeagre[band] = 1;
      again.step();
    }
    expect(again.hash()).toBe(sim.hash());

    const fairPeak = flood.strengths[FAIR]?.peakLevelSteps ?? 0;
    const meagrePeak = flood.strengths[MEAGRE]?.peakLevelSteps ?? 0;
    expect(meagrePeak).toBeLessThan(fairPeak);
    for (let band = 1; band <= BANDS; band++) {
      expect(wetInMeagre[band] === 1, `band ${String(band)} wet in the meagre year`).toBe(band <= meagrePeak);
      expect(fertilityOfBand(again, band), `band ${String(band)}`).toBe(fertilityAfterYear(afterFair[band] ?? 0, band, MEAGRE, false));
    }
    // The highest band a Fair flood reaches: dry all year, and down to the carried-over share.
    const top = fairPeak;
    expect(afterFair[top]).toBeGreaterThan(0);
    expect(wetInMeagre[top]).toBe(0);
    expect(fertilityOfBand(again, top)).toBe(Math.floor(((afterFair[top] ?? 0) * flood.fertilityCarryOverPercent) / 100));
    expect(fertilityOfBand(again, top) * 100).toBeLessThanOrEqual((afterFair[top] ?? 0) * flood.fertilityCarryOverPercent);
  });
});

describe("the Reading of the Marker (FR-FLOD-03)", () => {
  it("PRD 7.3: the forecast is issued once a year, on the first tick of the configured day", () => {
    const sim = createSim(content, bandedValley(), { id: "flood-test" }, 77);
    const seen: { tick: number; strength: number; year: number }[] = [];
    let tick = 0;
    const years = 3;
    stepTo(sim, years * TICKS_PER_YEAR, (events) => {
      for (const event of events) if (event.kind === "floodForecast") seen.push({ tick, strength: event.strength, year: event.year });
      tick++;
    });
    const readingDay = flood.forecastMonth * calendar.daysPerMonth + flood.forecastDay;
    expect(seen.map((s) => s.tick)).toEqual(Array.from({ length: years }, (_, y) => (y * DAYS_PER_YEAR + readingDay) * TICKS_PER_DAY));
    expect(seen.map((s) => s.year)).toEqual([1, 2, 3]);
    for (const s of seen) expect(s.strength >= 0 && s.strength < STRENGTHS).toBe(true);
    expect(calendar.months[flood.forecastMonth]?.id).toBe("dust");
  });

  it("PRD 7.3: over 1,000 seeded years the forecast is right within 3 points of the tunable, and never more than one step off", () => {
    // The same rules on a calendar of one tick a day and two days a month, so that a
    // thousand years are 20,000 ticks. The curve keeps its shape; the Reading stays on the
    // first day of the last month.
    const quick: ContentDb = {
      ...content,
      calendar: { ...calendar, ticksPerDay: 1, daysPerMonth: 2 },
      flood: {
        ...content.flood,
        curve: [{ dayOfYear: 0, percentOfPeak: 0 }, { dayOfYear: 2, percentOfPeak: 100 }, { dayOfYear: 3, percentOfPeak: 100 }, { dayOfYear: 6, percentOfPeak: 0 }],
        forecastMonth: calendar.months.length - 1,
        forecastDay: 0,
      },
    };
    const perYear = 2 * calendar.months.length;
    const sim = createSim(quick, bandedValley(), { id: "flood-test" }, 20261223);
    const years = 1000;
    let right = 0;
    let readings = 0;
    let judged = 0;
    let announced = -1;
    const strengthCount = new Array<number>(STRENGTHS).fill(0);
    for (let i = 0; i <= years * perYear; i++) {
      const tickBefore = sim.view.tick;
      for (const event of sim.step().events) {
        if (event.kind !== "floodForecast") continue;
        readings++;
        announced = event.strength;
        expect(event.year).toBe(Math.floor(tickBefore / perYear) + 1);
        expect(sim.view.flood.forecastIsForNextYear).toBe(true);
      }
      if (tickBefore === 0 || tickBefore % perYear !== 0) continue;
      // This step was the first of a new year: the strength drawn at the Reading is now in force.
      const truth = sim.view.flood.strength;
      judged++;
      strengthCount[truth] = (strengthCount[truth] ?? 0) + 1;
      expect(sim.view.flood.forecast).toBe(announced);
      expect(sim.view.flood.forecastIsForNextYear).toBe(false);
      expect(Math.abs(announced - truth)).toBeLessThanOrEqual(1);
      if (announced === truth) right++;
    }
    expect(readings).toBe(years);
    expect(judged).toBe(years);
    expect(sim.debugCheck()).toEqual([]);
    const accuracyPercent = (right * 100) / judged;
    expect(Math.abs(accuracyPercent - flood.forecastAccuracyPercent)).toBeLessThanOrEqual(3);
    // The draw follows the weights: every strength within 3 points of its share.
    const total = flood.strengths.reduce((sum, s) => sum + s.weight, 0);
    flood.strengths.forEach((s, i) => {
      expect(Math.abs(((strengthCount[i] ?? 0) * 100) / judged - (s.weight * 100) / total), s.id).toBeLessThanOrEqual(3);
    });
  });

  it("a mission's weights replace the base weights, and its first strength is the first year's", () => {
    const sim = createSim(content, bandedValley(), mission(1, 3), 9);
    expect(sim.view.flood.active).toBe(true);
    expect(sim.view.flood.strengths.map((s) => s.id)).toEqual(flood.strengths.map((s) => s.id));
    expect(sim.view.flood.strength).toBe(1);
    expect(sim.view.flood.forecast).toBe(-1);
    for (let year = 1; year <= 3; year++) {
      stepTo(sim, year * TICKS_PER_YEAR + 1);
      expect(sim.view.flood.strength).toBe(3);
      expect(Math.abs(sim.view.flood.forecast - 3)).toBeLessThanOrEqual(1);
    }
    expect(Array.from(sim.serialize().city.floodWeights)).toEqual([0, 0, 0, 1, 0]);
  });

  it("uses the flood random stream and no other (SIM-M5)", () => {
    const sim = createSim(content, bandedValley(), { id: "flood-test" }, 4242);
    const names = sim.serialize().idTables.rngStreams;
    const words = (): number[][] => {
      const rng = Array.from(sim.serialize().city.rng);
      return names.map((_, s) => rng.slice(s * 4, s * 4 + 4));
    };
    const before = words();
    stepTo(sim, 2 * TICKS_PER_YEAR + 5);
    const after = words();
    names.forEach((name, s) => {
      if (name === "flood") expect(after[s]).not.toEqual(before[s]);
      else expect(after[s], name).toEqual(before[s]);
    });
  });
});

describe("roads and buildings on the floodplain (FR-ROAD-04, FR-FLOD-06)", () => {
  /** 18 x 7: land three steps above low water, a dip of floodplain (2, 1, 1, 2 steps above it) and land again: the street goes down one step at a time. */
  function dip(): MapDoc {
    const width = 18;
    const height = 7;
    const terrain = new Uint8Array(width * height);
    const elevation = new Uint8Array(width * height).fill(LOW_WATER + 3);
    const dipHeights = [2, 1, 1, 2];
    for (let y = 0; y < height; y++) {
      dipHeights.forEach((h, i) => {
        terrain[y * width + 8 + i] = 1;
        elevation[y * width + 8 + i] = LOW_WATER + h;
      });
    }
    return { id: "dip", width, height, terrainIds: ["land", "floodplain"], layers: { terrain, height: elevation } };
  }

  it("a road under water cannot be used and the route says why; it serves again when the water falls", () => {
    const peakStart = (flood.curve[1]?.dayOfYear ?? 0) * TICKS_PER_DAY;
    const dryAgain = (flood.curve[flood.curve.length - 1]?.dayOfYear ?? 0) * TICKS_PER_DAY;
    const run = scenario("street across the dip")
      .given(dip(), { mission: mission(FAIR) })
      .at(0, placeRoad("road_dirt", [1, 3], [16, 3]), placeRoad("road_dirt", [3, 1], [3, 3]))
      .expectAt(1, "a dry street is a route", (view) => {
        const answer = view.route(1, 3, 16, 3);
        return answer.reason === null && answer.steps === 15;
      })
      .expectAt(peakStart, "at the peak the street is cut, with the reason", (view) => {
        const answer = view.route(1, 3, 16, 3);
        return answer.reason === "route.flooded" && answer.steps === -1;
      })
      .expectAt(peakStart, "the dry part of the street still serves", (view) => view.route(1, 3, 7, 3).steps === 6 && view.route(3, 1, 7, 3).reason === null)
      .expectAt(peakStart, "a tile under water is no goal", (view) => view.route(1, 3, 9, 3).reason === "route.flooded")
      .expectAt(peakStart, "places without any road link say so", (view) => view.route(1, 3, 1, 5).reason === "route.notOnRoad")
      .expectAt(peakStart, "open ground is cut by the water too", (view) => view.route(1, 5, 16, 5, true).reason === "route.none" && view.route(1, 5, 7, 5, true).steps === 6)
      .expectAt(dryAgain + 1, "after the flood the street is a route again", (view) => view.route(1, 3, 16, 3).steps === 15 && view.route(1, 5, 16, 5, true).steps === 15)
      .run(dryAgain + 2);
    const changes = run.eventsOf("floodChanged").map((e) => e.level - LOW_WATER);
    expect(Math.max(...changes)).toBe(flood.strengths[FAIR]?.peakLevelSteps);
    expect(changes[changes.length - 1]).toBe(0);
  });

  it("walkers do not step onto a road tile under water", () => {
    const sim = scenario("warden by the dip")
      .given(dip(), { mission: mission(FAIR) })
      .at(0, placeRoad("road_dirt", [5, 3], [13, 3]), placeBuilding("watch_post", 6, 2), placeBuilding("watch_post", 12, 2))
      .runPrefix(1).sim;
    const view = sim.view;
    let onFloodplainDry = 0;
    let stepsWhileWet = 0;
    for (let tick = 1; tick < TICKS_PER_YEAR; tick++) {
      // What a walker sees when it chooses its next tile: the water of this tick.
      const water = Uint8Array.from(view.grid.layers.flood as ArrayLike<number>);
      sim.step();
      const wetNow = (water[3 * 18 + 9] ?? 0) !== 0;
      for (let w = 0; w < view.walkers.slots; w++) {
        if (view.walkers.alive[w] !== 1) continue;
        const to = view.walkers.toTile[w] ?? 0;
        const from = view.walkers.fromTile[w] ?? 0;
        // A walker may be caught by rising water where it stands; it never sets out onto a wet tile.
        if (to !== from && (view.walkers.progress[w] ?? 0) === 0) {
          expect(water[to], `tick ${String(tick)}`).toBe(0);
          if (wetNow) stepsWhileWet++;
          if (view.grid.layers.terrain[to] === 1) onFloodplainDry++;
        }
      }
    }
    expect(onFloodplainDry).toBeGreaterThan(0); // wardens do walk the dip while it is dry
    expect(stepsWhileWet).toBeGreaterThan(0); // and keep walking the dry part during the flood
    expect(sim.debugCheck()).toEqual([]);
  });

  it("only what bears the flood may be placed on floodplain; roads may cross it", () => {
    const floodplain = content.terrain.findIndex((t) => t.id === "floodplain");
    const run = scenario("building in the dip")
      .given(dip(), { mission: mission(FAIR) })
      .at(0, placeRoad("road_dirt", [5, 3], [13, 3]), placeBuilding("well", 9, 1), placeBuilding("house_lot", 7, 4), placeBuilding("well", 4, 1))
      .expectRejected(0, "reject.building.terrain")
      .expectRejected(0, "reject.building.terrain")
      .expectAt(1, "the road crosses the floodplain", (view) => [8, 9, 10, 11].every((x) => view.grid.layers.road[3 * 18 + x] !== 0))
      .expectAt(1, "the well on dry land stands", (view) => view.buildings.count === 1)
      .run(2);
    expect(run.rejections.map((r) => [r.rejection.x, r.rejection.y])).toEqual([[9, 1], [8, 4]]);
    expect(run.view.canPlaceBuilding("well", 10, 5)).toBe("reject.building.terrain");
    expect(run.view.canPlaceBuilding("well", 14, 5)).toBeNull();
    // A kind whose own placement list names the floodplain is allowed there.
    const tolerant = content.buildings.find((kind) => kind.placeOn?.includes(floodplain) === true);
    if (tolerant !== undefined && tolerant.w <= 2 && tolerant.h <= 2) expect(run.view.canPlaceBuilding(tolerant.id, 9, 5)).toBeNull();
  });
});
