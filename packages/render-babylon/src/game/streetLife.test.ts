import { loadBaseContent, loadStreetLife, type StreetLifeDef } from "@rc/content";
import { describe, expect, it } from "vitest";

import {
  CARRY_BASKET_EMPTY, CARRY_BASKET_FOOD, CARRY_JAR_DRY, CARRY_JAR_FULL, CARRY_HOE, CARRY_HOE_WORK, CARRY_NONE, CARRY_SHEAF, CARRY_SHEAF_WORK, CARRY_SICKLE, CARRY_SICKLE_WORK, CARRY_STICK, CARRY_STICK_SIT, emptyPerson, HAT_CLOTH, HAT_REED, PLACE_FIELD, PLACE_GARDEN, PLACE_HOUSE, PLACE_STALL, PLACE_WELL, STREET_DOINGS, StreetLife,
  type StreetCalendar, type StreetPerson, type StreetWorld,
} from "./streetLife.js";
import { columnOf, cutHalves, grainAt, plotDepth, plotFront } from "./harvest.js";

const PLACES = [PLACE_HOUSE, PLACE_WELL, PLACE_STALL, PLACE_FIELD, PLACE_GARDEN];
const HOUSE = 0;
const WELL = 1;
const STALL = 2;
const FIELD = 3;
const GARDEN = 4;
const RIVER_ROW = 18;
const CALENDAR: StreetCalendar = { ticksPerDay: 40, ticksPerMonth: 960, monthsPerYear: 10, sowMonths: [3], cutMonths: [7] };
const TUNING = loadStreetLife();

/** Tiles a well of this town serves around itself. */
const WELL_REACH = 9;

interface Thing { kind: number; x: number; y: number; w: number; h: number; residents: number; tier: number; burnDays: number; ruin: number; turnPlusOne: number; food: boolean; sown: boolean; sheaves: boolean; hands: number; carters: number; ages: { children: number; old: number } | null }

/** A small hand-made town; ids are 100 + slot. */
class Town {
  tick = 0;
  readonly width = 40;
  readonly height = 24;
  readonly things: Thing[] = [];
  readonly road = new Uint8Array(40 * 24);
  readonly occupant = new Int32Array(40 * 24).fill(-1);
  readonly region = new Uint8Array(40 * 24).fill(1);
  readonly level = new Uint8Array(40 * 24);

  /** The step of a tile a flood can cover; none unless a test gives the town a plain. */
  plain: (tile: number) => number = () => Infinity;
  surface: (tick: number, highest: boolean) => number = () => -1;

  add(kind: number, x: number, y: number, w: number, h: number, residents = 0): number {
    const slot = this.things.length;
    this.things.push({ kind, x, y, w, h, residents, tier: 0, burnDays: 0, ruin: 0, turnPlusOne: 0, food: true, sown: false, sheaves: false, hands: Math.ceil((w * h) / 4), carters: 0, ages: null });
    for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) this.occupant[ty * this.width + tx] = 100 + slot;
    return slot;
  }

  street(y: number, x0: number, x1: number): void {
    for (let x = x0; x <= x1; x++) this.road[y * this.width + x] = 1;
  }

  world(): StreetWorld {
    const { things } = this;
    const column = (read: (thing: Thing) => number): number[] => things.map(read);
    // Columns are read anew at each access, so that a test can change the town.
    const buildings = {
      get slots() { return things.length; },
      get alive() { return column(() => 1); },
      get kind() { return column((t) => t.kind); },
      get x() { return column((t) => t.x); },
      get y() { return column((t) => t.y); },
      get w() { return column((t) => t.w); },
      get h() { return column((t) => t.h); },
      get turnPlusOne() { return column((t) => t.turnPlusOne); },
      get residents() { return column((t) => t.residents); },
      get tier() { return column((t) => t.tier); },
      get burnDays() { return column((t) => t.burnDays); },
      get ruin() { return column((t) => t.ruin); },
      idAt: (slot: number) => 100 + slot,
      slotOf: (id: number) => (id >= 100 && id < 100 + things.length ? id - 100 : -1),
    };
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const town = this;
    return {
      get tick() { return town.tick; },
      grid: { width: this.width, height: this.height, layers: { road: this.road, occupant: this.occupant, region: this.region, height: this.level } },
      buildings,
      homes: {
        reach: (slot) => {
          const thing = things[slot];
          return thing?.kind !== WELL || thing.ruin === 1 ? null : { x: thing.x - WELL_REACH, y: thing.y - WELL_REACH, w: thing.w + 2 * WELL_REACH, h: thing.h + 2 * WELL_REACH };
        },
        hasFood: (slot) => things[slot]?.food === true,
        agesOf: (slot) => things[slot]?.ages ?? null,
        isWater: (tile) => Math.floor(tile / town.width) >= RIVER_ROW,
      },
      fields: {
        isSown: (slot) => things[slot]?.sown === true,
        hasSheaves: (slot) => things[slot]?.sheaves === true,
        handsOf: (slot) => things[slot]?.hands ?? 0,
        cartersOf: (slot) => things[slot]?.carters ?? 0,
      },
      flood: {
        stepOf: (tile) => town.plain(tile),
        surfaceAt: (tick, highest) => town.surface(tick, highest),
      },
    };
  }
}

/** A street with houses on its north side, a well, a stall, a plot and a river in the south. */
function town(houses = 6, residents = 5): Town {
  const made = new Town();
  made.street(10, 2, 37);
  for (let i = 0; i < houses; i++) made.add(HOUSE, 4 + i * 3, 8, 2, 2, residents);
  made.add(WELL, 12, 11, 1, 1);
  made.add(STALL, 18, 11, 2, 2);
  made.add(FIELD, 24, 12, 3, 3);
  for (let x = 0; x < made.width; x++) for (let y = RIVER_ROW; y < made.height; y++) made.region[y * made.width + x] = 0;
  return made;
}

const lifeOf = (made: Town, tuning: StreetLifeDef = TUNING): StreetLife => new StreetLife(made.world(), PLACES, tuning, CALENDAR);

function everybody(life: StreetLife, time: number): StreetPerson[] {
  const people: StreetPerson[] = [];
  life.each(time, emptyPerson(), (person) => {
    people.push({ ...person });
    return true;
  });
  return people;
}

/** Everybody at every `stride`-th tick from `from` to `to`. */
function film(made: Town, life: StreetLife, from: number, to: number, stride = 7): { tick: number; people: StreetPerson[] }[] {
  const frames = [];
  for (made.tick = from; made.tick <= to; made.tick += stride) frames.push({ tick: made.tick, people: everybody(life, made.tick) });
  return frames;
}

const doing = (person: StreetPerson): string => STREET_DOINGS[person.doing] ?? "";

const FIELD_DOINGS = ["toField", "field", "fromField", "reap", "gather"];
const RIPE = 6 * CALENDAR.ticksPerMonth;
const CUT = 7 * CALENDAR.ticksPerMonth;

/** Houses along a road, and across it a plot whose front is one of its four sides; with `corner`, a shorter road on another side too. */
function farm(w: number, h: number, front: number, corner: boolean): { made: Town; plot: Thing } {
  const made = new Town();
  const flat = front === 0 || front === 2;
  const street = front === 0 ? 12 : 6;
  if (flat) made.street(street, 6, 33);
  else for (let y = 1; y < 23; y++) made.road[y * made.width + 20] = 1;
  const px = flat ? 16 : front === 3 ? 20 - w : 21;
  const py = flat ? (front === 0 ? street - h : street + 1) : 8;
  if (corner && flat) made.road[(front === 0 ? street - 1 : street + 1) * made.width + px - 1] = 1;
  if (corner && !flat) made.street(py - 1, front === 3 ? 19 : 21, front === 3 ? 19 : 21);
  for (let i = 0; i < 6; i++) {
    if (flat) made.add(HOUSE, 8 + i * 3, front === 0 ? street + 1 : street - 2, 2, 2, 12);
    else made.add(HOUSE, front === 3 ? 21 : 18, 2 + i * 3, 2, 2, 12);
  }
  const plot = made.things[made.add(FIELD, px, py, w, h)] as Thing;
  plot.sown = true;
  return { made, plot };
}

/** How far behind the front edge of a plot a person is (less than 0 before it), and where the grain begins in their column. */
function inPlot(made: Town, plot: Thing, person: StreetPerson, tick: number): { readonly behind: number; readonly grain: number } | null {
  const { x, y, w, h } = plot;
  if (person.x < x || person.y < y || person.x >= x + w || person.y >= y + h) return null;
  const front = plotFront(made.world().grid, x, y, w, h);
  const behind = [y + h - person.y, person.x - x, person.y - y, x + w - person.x][front] ?? 0;
  const day = Math.floor((tick - RIPE) / CALENDAR.ticksPerDay);
  const halves = cutHalves(x, y, columnOf(front, Math.floor(person.x) - x, Math.floor(person.y) - y), plotDepth(front, w, h), day, CALENDAR.ticksPerMonth / CALENDAR.ticksPerDay);
  return { behind, grain: grainAt(halves) };
}

describe("the harvest", () => {
  it("is cut by people who stand on cut ground and face the grain, on plots of every size and from every side", () => {
    for (const front of [0, 1, 2, 3]) for (const w of [2, 3, 4, 6]) for (const h of [2, 3, 4, 6]) for (const corner of [false, true]) {
      const { made, plot } = farm(w, h, front, corner);
      const where = `${String(w)} by ${String(h)}, front ${String(front)}`;
      expect(plotFront(made.world().grid, plot.x, plot.y, w, h), where).toBe(front);
      const days = new Set<number>();
      for (const { tick, people } of film(made, lifeOf(made), RIPE, CUT - 1, 13)) {
        for (const person of people) {
          const at = inPlot(made, plot, person, tick);
          if (at === null) {
            expect(doing(person)).not.toBe("reap");
            continue;
          }
          // Nobody is in the standing grain: neither at work nor on the way in and out.
          expect(at.behind, `${where}: ${doing(person)} at tick ${String(tick)}`).toBeLessThan(at.grain);
          if (doing(person) !== "reap" || person.walking) continue;
          days.add(Math.floor((tick - RIPE) / CALENDAR.ticksPerDay));
          expect(person.carry).toBe(CARRY_SICKLE_WORK);
          expect(at.grain - at.behind).toBeCloseTo(TUNING.reaping.standBefore, 5);
          expect([-person.faceY, person.faceX, person.faceY, -person.faceX][front]).toBeCloseTo(1, 5);
        }
      }
      // Day by day until the last column is done.
      expect(days.size, where).toBeGreaterThanOrEqual(18);
    }
  }, 60_000);

  it("has as many people on every plot as it has hands, few or many, each in a place of their own", () => {
    for (const [w, h] of [[4, 4], [3, 6], [6, 3], [2, 2]] as const) for (let hands = 0; hands <= 5; hands++) {
      const { made, plot } = farm(w, h, 0, false);
      plot.hands = hands;
      for (const { tick, people } of film(made, lifeOf(made), RIPE + 120, CUT - 1, 40)) {
        const crew = people.filter((person) => inPlot(made, plot, person, tick) !== null);
        expect(crew.length, `${String(w)} by ${String(h)}, ${String(hands)} hands, tick ${String(tick)}`).toBe(Math.min(hands, 2 * w));
        for (const person of crew) {
          const at = inPlot(made, plot, person, tick);
          expect(at?.behind).toBeLessThan(at?.grain ?? 0);
        }
        const standing = crew.filter((person) => !person.walking);
        for (const one of standing) for (const other of standing) if (one !== other) expect(Math.hypot(one.x - other.x, one.y - other.y)).toBeGreaterThan(0.3);
      }
    }
  });

  it("is cut on a plot far from every house, by people who walk there in time and home again", () => {
    const made = new Town();
    made.street(12, 0, 39);
    for (let i = 0; i < 3; i++) made.add(HOUSE, 1 + i * 2, 13, 2, 2, 12);
    const plot = made.things[made.add(FIELD, 35, 8, 4, 4)] as Thing;
    plot.sown = true;
    const life = lifeOf(made);
    const before = film(made, life, RIPE - 280, RIPE - 1, 40).at(-1)?.people ?? [];
    // On the first day they are nearly there; nobody was put there.
    expect(before.filter((person) => doing(person) === "toField" && person.carry === CARRY_SICKLE && person.x > 24).length).toBe(4);
    for (const { tick, people } of film(made, life, RIPE + 80, CUT - 1, 40)) expect(people.filter((person) => inPlot(made, plot, person, tick) !== null).length).toBe(4);
    // The harvest: the plot is bare, and its people go home though it has no hands any more.
    made.tick = CUT + 5;
    everybody(life, made.tick);
    plot.sown = false;
    plot.hands = 0;
    const home = film(made, life, CUT + 100, CUT + 480, 20).flatMap(({ people }) => people).filter((person) => doing(person) === "fromField");
    expect(home.every((person) => person.carry === CARRY_SHEAF)).toBe(true);
    expect(Math.min(...home.map((person) => person.x))).toBeLessThan(8);
    expect(new Set(home.map((person) => person.index)).size).toBeGreaterThan(1);
  });

  it("lets those go home who have no cart to push, and shows nobody twice who has one", () => {
    const { made, plot } = farm(4, 4, 0, false);
    const life = lifeOf(made);
    const crew = (tick: number): StreetPerson[] => { made.tick = tick; return everybody(life, tick).filter((person) => person.index >= 256); };
    expect(crew(CUT - 1).length).toBe(4);
    plot.sown = false;
    plot.sheaves = true;
    expect(crew(CUT + 10).length).toBe(4);
    plot.carters = 3;
    expect(crew(CUT + 50).length).toBe(1);
    // Back from the store: a carter has gone home from there or takes the next load, and is not one of the crew again.
    plot.carters = 1;
    expect(crew(CUT + 110).length).toBe(1);
    expect(crew(CUT + 900).length).toBe(0);
  });

  it("shows people on every plot when there would be too many for the picture, and lets passers-by give way", () => {
    const made = new Town();
    made.street(12, 2, 37);
    for (let i = 0; i < 8; i++) made.add(HOUSE, 2 + i * 2, 13, 2, 2, 12);
    const plots = [0, 1, 2, 3].map((i) => made.things[made.add(FIELD, 18 + i * 5, 8, 4, 4)] as Thing);
    for (const plot of plots) plot.sown = true;
    const few = { ...TUNING, reaping: { ...TUNING.reaping, peopleMax: 9 } };
    made.tick = RIPE + 220;
    const people = everybody(lifeOf(made, few), made.tick);
    for (const plot of plots) expect(people.filter((person) => inPlot(made, plot, person, made.tick) !== null).length).toBe(2);
    // The first who are named are the crews.
    expect(people.slice(0, 8).every((person) => doing(person) === "reap")).toBe(true);
    const inStreets = (sown: boolean): number => {
      for (const plot of plots) plot.sown = sown;
      return film(made, lifeOf(made), RIPE + 480, CUT - 1, 40).flatMap((frame) => frame.people).filter((person) => !FIELD_DOINGS.includes(doing(person)) && !person.child).length;
    };
    expect(inStreets(true)).toBeLessThan(inStreets(false) * 0.8);
  });

  it("goes on with the front of the grain without jumps, and at a walk", () => {
    for (const hands of [1, 3, 6]) {
      const { made, plot } = farm(4, 6, 0, false);
      plot.hands = hands;
      const life = lifeOf(made);
      let last = new Map<string, StreetPerson>();
      let steps = 0;
      for (let time = RIPE - 100; time < CUT + 440; time += 0.5) {
        made.tick = Math.ceil(time);
        const now = new Map(everybody(life, time).map((person) => [`${String(person.house)}/${String(person.index)}`, person]));
        for (const [key, person] of now) {
          const before = last.get(key);
          if (before === undefined || person.child) continue;
          expect(Math.hypot(person.x - before.x, person.y - before.y), `${key} at ${String(time)}: ${doing(before)} to ${doing(person)}`).toBeLessThan(0.15);
          if (doing(person) !== "reap" || doing(before) !== "reap" || person.y === before.y) continue;
          steps++;
          // Their feet go while they move.
          expect(person.walking || before.walking).toBe(true);
        }
        // Nobody of the crew is there or gone but at the door of a house.
        for (const [key, person] of last) {
          if (now.has(key) || !FIELD_DOINGS.includes(doing(person))) continue;
          expect(person.y, `${key} gone at ${String(time)}`).toBeGreaterThan(13);
        }
        last = now;
      }
      expect(steps).toBeGreaterThan(20);
    }
  });

  it("has a sickle on the way out and at work, and a sheaf on the way home", () => {
    const { made } = farm(4, 4, 0, false);
    const people = film(made, lifeOf(made), RIPE - 80, CUT + 260).flatMap((frame) => frame.people).filter((person) => FIELD_DOINGS.includes(doing(person)) && person.index >= 256);
    const carried = (what: string): Set<number> => new Set(people.filter((person) => doing(person) === what).map((person) => person.carry));
    expect(carried("toField")).toEqual(new Set([CARRY_SICKLE]));
    expect(carried("reap")).toEqual(new Set([CARRY_SICKLE, CARRY_SICKLE_WORK]));
    expect(carried("fromField")).toEqual(new Set([CARRY_SHEAF]));
    expect(carried("field").size).toBe(0);
    // Pale headcloths against the gold.
    expect(people.every((person) => person.hat === HAT_CLOTH)).toBe(true);
  });

  it("is hoeing in the months of the green crop, and in the ripe month nobody works a plot where nothing grows", () => {
    const { made, plot } = farm(4, 4, 0, false);
    const doings = (from: number, to: number): StreetPerson[] => film(made, lifeOf(made), from, to).flatMap((frame) => frame.people).filter((person) => FIELD_DOINGS.includes(doing(person)));
    for (const month of [3, 4, 5]) {
      const people = doings(month * CALENDAR.ticksPerMonth, (month + 1) * CALENDAR.ticksPerMonth - 500);
      expect(people.length).toBeGreaterThan(20);
      for (const person of people) {
        expect(["toField", "field", "fromField"]).toContain(doing(person));
        expect(person.carry).toBe(doing(person) === "field" ? CARRY_HOE_WORK : CARRY_HOE);
        expect(person.hat).toBe(HAT_REED);
      }
    }
    plot.sown = false;
    expect(doings(RIPE + 100, CUT - 1)).toEqual([]);
  });

  it("is gathered while sheaves lie on the plot, by people who come with free hands", () => {
    const { made, plot } = farm(4, 4, 0, false);
    plot.sown = false;
    plot.sheaves = true;
    // Those of the crew are at home by then.
    const people = film(made, lifeOf(made), CUT + 600, CUT + 959).flatMap((frame) => frame.people);
    expect(people.every((person) => person.index < 256)).toBe(true);
    const carried = (what: string): Set<number> => new Set(people.filter((person) => doing(person) === what).map((person) => person.carry));
    expect(carried("toField")).toEqual(new Set([CARRY_NONE]));
    expect(carried("gather")).toEqual(new Set([CARRY_SHEAF_WORK]));
    expect(carried("fromField")).toEqual(new Set([CARRY_SHEAF]));
  });

  it("is the same picture for a town opened on that day", () => {
    const { made } = farm(5, 3, 3, true);
    const life = lifeOf(made);
    for (const { tick, people } of film(made, life, RIPE - 200, CUT + 200, 97)) {
      made.tick = tick;
      expect(everybody(lifeOf(made), tick)).toEqual(people);
    }
  });
});

describe("who is where at a tick", () => {
  it("is the same for the same tick: in a pause, after a reload and in a replay", () => {
    const made = town();
    const life = lifeOf(made);
    const played = film(made, life, 0, 1500);
    // Opened again at each of these ticks, by a city that has never seen the ones before.
    for (const { tick, people } of played.filter((_, i) => i % 40 === 0)) {
      made.tick = tick;
      expect(everybody(lifeOf(made), tick)).toEqual(people);
      expect(everybody(life, tick)).toEqual(people);
    }
  });

  it("stays the same after the town was changed and changed back", () => {
    const made = town();
    const life = lifeOf(made);
    made.tick = 300;
    const before = everybody(life, 300);
    made.road[10 * made.width + 9] = 0;
    made.region[10 * made.width + 9] = 0;
    life.markDirty();
    everybody(life, 300);
    made.road[10 * made.width + 9] = 1;
    made.region[10 * made.width + 9] = 1;
    life.markDirty();
    expect(everybody(life, 300)).toEqual(before);
  });

  it("only remakes ways where the ground has changed", () => {
    const made = town();
    made.add(HOUSE, 34, 2, 2, 2, 5);
    const life = lifeOf(made, { ...TUNING, reachTiles: 4, sharePercent: 100 });
    everybody(life, 0);
    const first = life.plansMade;
    made.tick = 1;
    everybody(life, 1);
    expect(life.plansMade).toBe(first);
    made.region[2 * made.width + 31] = 0;
    life.markDirty();
    everybody(life, 1);
    expect(life.plansMade - first).toBe(1);
  });

  it("makes the ways anew of a house that is turned, from its door on the new side, and of nobody far from it", () => {
    const made = town(6, 6);
    const life = lifeOf(made);
    made.tick = 300;
    everybody(life, 300);
    const plans = life.plansMade;
    // The house in slot 0 stands north of the street and looks at it. Turned by half, its people come out behind it.
    const houses = (people: StreetPerson[]): StreetPerson[] => people.filter((person) => person.house === 100);
    const before = film(made, life, 0, 2000, 11).flatMap(({ people }) => houses(people));
    (made.things[0] as Thing).turnPlusOne = 3;
    life.markDirty();
    everybody(life, made.tick);
    expect(life.plansMade).toBeGreaterThan(plans);
    const after = film(made, life, 0, 2000, 11).flatMap(({ people }) => houses(people));
    const north = (people: StreetPerson[]): number => people.filter((person) => person.y < 8).length;
    expect(north(before)).toBe(0);
    expect(north(after)).toBeGreaterThan(0);
    // The same as in a city opened with the house turned.
    expect(everybody(life, 700)).toEqual(everybody(lifeOf(made), 700));
  });

  it("shows a share of the residents, none of an empty house, and never more than the limit", () => {
    const made = town(6, 5);
    const life = lifeOf(made);
    everybody(life, 0);
    expect(life.population).toBeGreaterThanOrEqual(9);
    expect(life.population).toBeLessThanOrEqual(15);
    const seen = new Set(film(made, life, 0, 2000).flatMap(({ people }) => people.map((person) => person.house)));
    expect(seen.size).toBe(6);
    for (const thing of made.things) thing.residents = 0;
    life.markDirty();
    expect(everybody(life, made.tick)).toEqual([]);

    const crowded = lifeOf(town(9, 200));
    everybody(crowded, 0);
    expect(crowded.population).toBeLessThanOrEqual(TUNING.townspeopleMax);
    expect(crowded.population).toBeGreaterThan(TUNING.townspeopleMax * 0.9);
  });

  it("never stands in the water or inside a building, but for the own yard and the edge of a plot", () => {
    const made = town();
    for (const { people } of film(made, lifeOf(made), 0, 6000, 5)) {
      for (const person of people) {
        const tile = Math.floor(person.y) * made.width + Math.floor(person.x);
        expect(made.region[tile]).toBe(1);
        const who = made.occupant[tile] ?? -1;
        if (who >= 0 && who !== person.house) expect(made.things[who - 100]?.kind).toBe(FIELD);
      }
    }
  });

  it("keeps to the track in the middle of the street, on its right side", () => {
    const made = town();
    // Half the lighter track of the drawn path (`path_tile` of the asset kit: 0.68 wide, a verge of 0.09 on each side),
    // less how far an adult's outer foot is from the body's middle.
    const track = 0.68 / 2 - 0.09 - 0.09;
    let seen = 0;
    for (const { people } of film(made, lifeOf(made), 0, 6000, 5)) {
      for (const person of people) {
        const x = Math.floor(person.x);
        const onStreet = Math.floor(person.y) === 10 && x > 3 && x < 36;
        // Children run in rings; whoever crosses the street to a gate or a stall is not on the way along it.
        if (person.child || !person.walking || !onStreet || Math.abs(person.faceX) < 0.9999) continue;
        const right = (person.y - 10.5) * Math.sign(person.faceX);
        expect(right).toBeGreaterThan(0);
        expect(right).toBeLessThanOrEqual(track + 1e-9);
        seen += 1;
      }
    }
    expect(seen).toBeGreaterThan(500);
  });

  it("moves without jumps, and faces the way it walks", () => {
    const made = town();
    const life = lifeOf(made);
    let last = new Map<string, StreetPerson>();
    for (let time = 0; time < 2400; time += 0.5) {
      made.tick = Math.ceil(time);
      const now = new Map(everybody(life, time).map((person) => [`${String(person.house)}/${String(person.index)}`, person]));
      for (const [key, person] of now) {
        const before = last.get(key);
        if (before === undefined) continue;
        const dx = person.x - before.x;
        const dy = person.y - before.y;
        const step = Math.hypot(dx, dy);
        expect(step, `${key} at ${String(time)}: ${doing(before)} to ${doing(person)}`).toBeLessThan(person.child ? 0.2 : 0.15);
        // (A child turns on the spot at the gate and runs again.) In a sharp corner the turn is spread over a few ticks, so for a moment it may be half a turn off, never backwards.
        if (!person.child && person.walking && before.walking && step > 0.03) expect((dx * person.faceX + dy * person.faceY) / step).toBeGreaterThan(-0.1);
      }
      last = now;
    }
  });

  it("goes to the well with a dry jar and comes back with a full one", () => {
    const made = town();
    const people = film(made, lifeOf(made), 0, 4000).flatMap((frame) => frame.people);
    const out = people.filter((person) => doing(person) === "toWell");
    const home = people.filter((person) => doing(person) === "fromWell");
    expect(out.length).toBeGreaterThan(0);
    expect(home.length).toBeGreaterThan(0);
    expect(out.every((person) => person.carry === CARRY_JAR_DRY)).toBe(true);
    expect(home.every((person) => person.carry === CARRY_JAR_FULL)).toBe(true);
  });

  it("sends more adults to the plots in the months of sowing, reaping and cutting", () => {
    const made = town();
    for (const thing of made.things) thing.sown = thing.kind === FIELD;
    const life = lifeOf(made);
    const share = (month: number): number => {
      const people = film(made, life, month * CALENDAR.ticksPerMonth + 480, (month + 1) * CALENDAR.ticksPerMonth - 1).flatMap((frame) => frame.people);
      return people.filter((person) => FIELD_DOINGS.includes(doing(person))).length / people.length;
    };
    expect(share(3)).toBeGreaterThan(share(5) * 1.5);
    expect(share(6)).toBeGreaterThan(share(5) * 1.5);
    expect(share(7)).toBeGreaterThan(share(5) * 1.5);
  });

  it("keeps two people at every talk, facing each other", () => {
    const made = town();
    let talks = 0;
    for (const { people } of film(made, lifeOf(made), 0, 4000)) {
      for (const person of people.filter((p) => doing(p) === "talk" && !p.walking)) {
        const mate = people.find((other) => other.house === person.house && other.index === (person.index ^ 1));
        expect(mate).toBeDefined();
        if (mate === undefined || mate.walking) continue;
        talks++;
        expect(Math.hypot(mate.x - person.x, mate.y - person.y)).toBeLessThan(0.8);
        expect(Math.sign(mate.x - person.x)).toBe(Math.sign(person.faceX));
      }
    }
    expect(talks).toBeGreaterThan(0);
  });

  it("keeps everybody away from a burning house, and its people outside", () => {
    const made = town();
    const life = lifeOf(made);
    const burning = made.things[2] as Thing;
    burning.burnDays = 5;
    life.markDirty();
    const reach = TUNING.fireDistance;
    const near = (person: StreetPerson): boolean =>
      person.x > burning.x - reach && person.x < burning.x + burning.w + reach && person.y > burning.y - reach && person.y < burning.y + burning.h + reach;
    let fled = 0;
    for (const { people } of film(made, life, 0, 2000)) {
      for (const person of people) expect(near(person), doing(person)).toBe(false);
      fled += people.filter((person) => person.house === 102 && doing(person) === "fire").length;
    }
    expect(fled).toBeGreaterThan(0);
  });

  it("keeps everybody out of the streets between many fires", () => {
    const made = new Town();
    for (const y of [3, 8, 13]) made.street(y, 1, 38);
    for (const x of [1, 20, 38]) for (let y = 3; y <= 13; y++) made.road[y * made.width + x] = 1;
    for (const y of [1, 4, 6, 9, 11, 14]) for (let x = 2; x < 37; x += 2) if (x !== 18 && x !== 20) made.add(HOUSE, x, y, 2, 2, 8);
    made.add(WELL, 19, 5, 1, 1);
    const life = lifeOf(made);
    everybody(life, 0);
    const burning = made.things.filter((thing, slot) => thing.kind === HOUSE && slot % 6 === 0);
    for (const house of burning) house.burnDays = 3;
    life.markDirty();
    const reach = TUNING.fireDistance;
    let seen = 0;
    for (const { people } of film(made, life, 0, 2000)) {
      for (const { x, y } of people) {
        seen++;
        expect(burning.some((b) => x > b.x - reach && x < b.x + b.w + reach && y > b.y - reach && y < b.y + b.h + reach)).toBe(false);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("tells the truth about water: a house no well serves waits or looks for some at the river, and brings none home", () => {
    const made = town();
    // The last house of the row: a way of ten tiles to the well, but outside the ground it serves.
    const far = made.add(HOUSE, 34, 8, 2, 2, 20);
    const frames = film(made, lifeOf(made), 0, 6000).flatMap((frame) => frame.people);
    const dry = frames.filter((person) => person.house === 100 + far);
    const doings = new Set(dry.map(doing));
    for (const name of ["waitWater", "toBank", "bank", "fromBank"]) expect(doings.has(name), name).toBe(true);
    for (const name of ["toWell", "fromWell"]) expect(doings.has(name), name).toBe(false);
    expect(dry.some((person) => person.carry === CARRY_JAR_FULL)).toBe(false);
    for (const person of dry.filter((p) => ["waitWater", "toBank", "bank", "fromBank"].includes(doing(p)))) expect(person.carry).toBe(CARRY_JAR_DRY);
    for (const person of dry.filter((p) => doing(p) === "bank")) expect(Math.floor(person.y)).toBe(RIVER_ROW - 1);
    const wet = frames.filter((person) => person.house !== 100 + far);
    expect(wet.some((person) => doing(person) === "fromWell")).toBe(true);
    expect(wet.some((person) => ["waitWater", "bank"].includes(doing(person)))).toBe(false);
  });

  it("changes its errands when the well falls to rubble and when it is built again", () => {
    const made = town();
    const life = lifeOf(made);
    const well = made.things[6] as Thing;
    const before = film(made, life, 0, 2000);
    well.ruin = 1;
    life.markDirty();
    const without = film(made, life, 0, 2000).flatMap((frame) => frame.people);
    expect(without.some((person) => ["toWell", "fromWell"].includes(doing(person)))).toBe(false);
    expect(without.some((person) => doing(person) === "waitWater")).toBe(true);
    well.ruin = 2;
    life.markDirty();
    expect(film(made, life, 0, 2000)).toEqual(before);
  });

  it("tells the truth about food: an empty larder or an empty stall sends nobody home with a full basket", () => {
    const made = town();
    const life = lifeOf(made);
    const baskets = (): StreetPerson[] => film(made, life, 0, 4000).flatMap((frame) => frame.people).filter((person) => ["fromStall", "fromStallEmpty"].includes(doing(person)));
    const fed = baskets();
    expect(fed.length).toBeGreaterThan(0);
    expect(fed.every((person) => doing(person) === "fromStall" && person.carry === CARRY_BASKET_FOOD)).toBe(true);
    (made.things[2] as Thing).food = false;
    const one = baskets();
    expect(one.filter((person) => person.house === 102).every((person) => doing(person) === "fromStallEmpty" && person.carry === CARRY_BASKET_EMPTY)).toBe(true);
    expect(one.some((person) => person.carry === CARRY_BASKET_FOOD)).toBe(true);
    (made.things[7] as Thing).food = false;
    expect(baskets().every((person) => person.carry === CARRY_BASKET_EMPTY)).toBe(true);
  });

  it("gives everybody who stands a place of their own, and keeps to the limit of a tile", () => {
    // Many people, few places: one crossing, one well and one stall for nine full houses.
    const made = town(9, 20);
    for (let y = 2; y < 10; y++) made.road[y * made.width + 16] = 1;
    const life = lifeOf(made);
    let most = 0;
    let standing = 0;
    for (const { tick, people } of film(made, life, 0, 5000, 3)) {
      const still = people.filter((person) => !person.walking);
      const tiles = new Map<number, number>();
      standing += still.length;
      still.forEach((person, i) => {
        const tile = Math.floor(person.y) * made.width + Math.floor(person.x);
        const here = (tiles.get(tile) ?? 0) + 1;
        tiles.set(tile, here);
        most = Math.max(most, here);
        for (const other of still.slice(0, i)) {
          expect(Math.hypot(other.x - person.x, other.y - person.y), `${String(tick)}: ${doing(other)} and ${doing(person)}`).toBeGreaterThanOrEqual(TUNING.standApart / 100 - 1e-9);
        }
      });
    }
    expect(standing).toBeGreaterThan(1000);
    expect(most).toBeLessThanOrEqual(TUNING.standersPerTile);
  });

  it("spreads those who talk over several places", () => {
    const made = town(9, 20);
    const places = new Set<number>();
    for (const { people } of film(made, lifeOf(made), 0, 4000)) {
      for (const person of people) if (doing(person) === "talk" && !person.walking) places.add(Math.floor(person.x));
    }
    expect(places.size).toBeGreaterThanOrEqual(4);
  });

  it("leaves the plain before the water comes, whenever it is asked, and changes no way for it", () => {
    const YEAR = 9600;
    const made = town(6, 8);
    // Everything south of the street is plain, two steps over low water; the flood stands over it from tick 4000 to 6000 of a year.
    made.plain = (tile) => (tile >= 11 * made.width && tile < RIVER_ROW * made.width ? 2 : Infinity);
    made.surface = (tick, highest) => {
      const at = tick % YEAR;
      return at < 3600 || at > 6400 ? 0.35 : (highest ? 6 : 3) * Math.min(1, (at - 3600) / 400, (6400 - at) / 400) + 0.35;
    };
    const life = lifeOf(made);
    everybody(life, 0);
    const plans = life.plansMade;
    let onPlain = 0;
    for (made.tick = YEAR; made.tick < 2 * YEAR; made.tick += 3) {
      for (const person of everybody(life, made.tick)) {
        const low = made.plain(Math.floor(person.y) * made.width + Math.floor(person.x));
        if (low === Infinity) continue;
        onPlain++;
        expect(low, `tick ${String(made.tick)}`).toBeGreaterThan(made.surface(made.tick, false));
      }
    }
    expect(onPlain).toBeGreaterThan(100);
    expect(life.plansMade).toBe(plans);
    // A view opened in the middle of it finds everybody at the same place.
    for (const tick of [YEAR + 40, YEAR + 3500, YEAR + 6500, 2 * YEAR - 40]) {
      made.tick = tick;
      expect(everybody(lifeOf(made), tick)).toEqual(everybody(life, tick));
    }
  });

  it("finds one person again, and says when they are indoors or no longer there", () => {
    const made = town();
    const life = lifeOf(made);
    const found = emptyPerson();
    let indoors = 0;
    for (made.tick = 0; made.tick < 1000; made.tick += 50) {
      const people = everybody(life, made.tick);
      const one = people.find((person) => person.house === 101 && person.index === 0);
      expect(life.has(101, 0)).toBe(true);
      expect(life.find(101, 0, made.tick, found)).toBe(one !== undefined);
      if (one === undefined) indoors++;
      else expect(found).toEqual(one);
    }
    expect(indoors).toBeGreaterThan(0);
    expect(life.has(101, 99)).toBe(false);
    expect(life.find(999, 0, 0, found)).toBe(false);
  });

  it("knows the text of everything people do", async () => {
    const { textCatalogues } = await import("@rc/content");
    for (const name of STREET_DOINGS) {
      expect(textCatalogues.ru[`street.doing.${name}`], name).toBeDefined();
      expect(textCatalogues.en[`street.doing.${name}`], name).toBeDefined();
    }
    expect(loadBaseContent().walkers.kinds.length).toBeGreaterThan(0);
  });
});

describe("a town that raises its own (D_families_street)", () => {
  /** Twelve houses of eight with the same people in each, and two gardens by the street. */
  const grey = (children: number, old: number): Town => {
    const made = new Town();
    made.street(10, 2, 38);
    for (let i = 0; i < 12; i++) made.add(HOUSE, 3 + i * 3, 8, 2, 2, 8);
    made.add(WELL, 12, 11, 1, 1);
    made.add(STALL, 18, 11, 2, 2);
    made.add(GARDEN, 8, 11, 1, 1);
    made.add(GARDEN, 28, 11, 1, 1);
    for (const thing of made.things) if (thing.kind === HOUSE) thing.ages = { children, old };
    return made;
  };
  /** Who the houses show, in doors or out: seen over two outings. */
  const cast = (made: Town): StreetPerson[] => {
    const seen = new Map<number, StreetPerson>();
    for (const { people } of film(made, lifeOf(made), 0, 3000, 40)) for (const person of people) seen.set(person.house * 1000 + person.index, person);
    return [...seen.values()];
  };

  it("shows children and old people in their real share, also where a house shows only one or two", () => {
    for (const [children, old] of [[0, 0], [4, 2], [1, 6], [8, 0]] as const) {
      const shown = cast(grey(children, old));
      expect(shown.length).toBeGreaterThan(20);
      expect(Math.abs(shown.filter((one) => one.child).length / shown.length - children / 8)).toBeLessThan(0.12);
      expect(Math.abs(shown.filter((one) => one.old).length / shown.length - old / 8)).toBeLessThan(0.12);
      expect(shown.filter((one) => one.old && one.child)).toEqual([]);
    }
  });

  it("the old go slowly to near places with a stick, sit at the gardens with the green behind them, and do no work", () => {
    const made = grey(1, 5);
    const life = lifeOf(made);
    const last = new Map<number, StreetPerson & { tick: number }>();
    const did = new Set<string>();
    let steps = 0;
    let gone = 0;
    for (made.tick = 0; made.tick < 9600; made.tick += 4) {
      for (const person of everybody(life, made.tick)) {
        if (!person.old) continue;
        did.add(doing(person));
        expect(person.carry).toBe(doing(person) === "garden" ? CARRY_STICK_SIT : CARRY_STICK);
        if (doing(person) === "garden") {
          expect(person.walking).toBe(false);
          // Both gardens lie to the south of the street.
          if (person.y < 11 && person.y > 10.5) expect(person.faceY).toBe(-1);
        }
        const key = person.house * 1000 + person.index;
        const before = last.get(key);
        if (before?.tick === made.tick - 4 && before.walking && person.walking) {
          const way = Math.hypot(person.x - before.x, person.y - before.y);
          gone += way;
          steps++;
        }
        last.set(key, { ...person, tick: made.tick });
      }
    }
    expect(steps).toBeGreaterThan(200);
    // 16 ticks a tile, where a grown person takes 10: a quarter of a tile in four ticks and not 0.4.
    expect(gone / steps).toBeGreaterThan(0.2);
    expect(gone / steps).toBeLessThan(0.28);
    for (const thing of ["toGarden", "garden", "visit", "talk", "homeward"]) expect(did, thing).toContain(thing);
    for (const thing of [...FIELD_DOINGS, "toWell", "toStall", "play", "waitWater"]) expect(did, thing).not.toContain(thing);
  });

  it("finds everybody at the same place whenever it is opened, and makes no plan anew while the ages stand", () => {
    const made = grey(2, 3);
    const life = lifeOf(made);
    film(made, life, 0, 900, 30);
    const plans = life.plansMade;
    for (const tick of [1000, 2345, 5000]) {
      made.tick = tick;
      expect(everybody(lifeOf(made), tick)).toEqual(everybody(life, tick));
    }
    expect(life.plansMade).toBe(plans);
  });

  it("nobody is old where no ages are counted, gardens or not", () => {
    const made = grey(0, 0);
    for (const thing of made.things) thing.ages = null;
    const shown = cast(made);
    expect(shown.some((one) => one.old || doing(one) === "garden")).toBe(false);
    expect(shown.some((one) => one.child)).toBe(true);
  });
});

describe("a pair that moves (D_families_street)", () => {
  it("walks from the one door to the other at the pace of the town, over open tiles only", () => {
    const made = town(10);
    const life = lifeOf(made);
    const way = life.stroll(100, 109, 0);
    expect(way).not.toBeNull();
    if (way === null) return;
    const at = { x: 0, y: 0, faceX: 0, faceY: 1 };
    const path: { x: number; y: number }[] = [];
    for (let gone = 0; gone <= way.ticks; gone++) {
      way.at(gone, at);
      expect(Math.hypot(at.faceX, at.faceY)).toBeCloseTo(1, 5);
      path.push({ x: at.x, y: at.y });
    }
    path.slice(1).forEach((here, i) => { expect(Math.hypot(here.x - (path[i]?.x ?? 0), here.y - (path[i]?.y ?? 0))).toBeLessThan(0.16); });
    const inside = (slot: number, p: { x: number; y: number } | undefined): boolean => {
      const thing = made.things[slot];
      return thing !== undefined && p !== undefined && Math.abs(p.x - thing.x - 1) < 1.3 && Math.abs(p.y - thing.y - 1) < 1.3;
    };
    expect([inside(0, path[0]), inside(9, path[path.length - 1])]).toEqual([true, true]);
    for (const p of path) {
      const who = made.occupant[Math.floor(p.y) * made.width + Math.floor(p.x)] ?? -1;
      expect([-1, 100, 109]).toContain(who);
    }
  });

  it("is not shown where no way leads, where the water would catch it, or when a house is gone", () => {
    const made = town(10);
    expect(lifeOf(made).stroll(100, 999, 0)).toBeNull();
    made.plain = (tile) => (Math.floor(tile / made.width) === 10 ? 0 : Infinity);
    expect(lifeOf(made).stroll(100, 109, 0)).not.toBeNull();
    made.surface = () => 1;
    expect(lifeOf(made).stroll(100, 109, 0)).toBeNull();
    made.plain = () => Infinity;
    for (let y = 0; y < made.height; y++) for (let x = 15; x < 17; x++) made.region[y * made.width + x] = 0;
    expect(lifeOf(made).stroll(100, 109, 0)).toBeNull();
  });
});
