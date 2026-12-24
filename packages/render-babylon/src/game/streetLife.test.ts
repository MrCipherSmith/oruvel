import { loadBaseContent, loadStreetLife, type StreetLifeDef } from "@rc/content";
import { describe, expect, it } from "vitest";

import {
  CARRY_BASKET_EMPTY, CARRY_BASKET_FOOD, CARRY_JAR_DRY, CARRY_JAR_FULL, emptyPerson, HAT_REED, PLACE_FIELD, PLACE_HOUSE, PLACE_STALL, PLACE_WELL, STREET_DOINGS, StreetLife,
  type StreetCalendar, type StreetPerson, type StreetWorld,
} from "./streetLife.js";

const PLACES = [PLACE_HOUSE, PLACE_WELL, PLACE_STALL, PLACE_FIELD];
const HOUSE = 0;
const WELL = 1;
const STALL = 2;
const FIELD = 3;
const RIVER_ROW = 18;
const CALENDAR: StreetCalendar = { ticksPerMonth: 960, monthsPerYear: 10, sowMonths: [3], cutMonths: [7] };
const TUNING = loadStreetLife();

/** Tiles a well of this town serves around itself. */
const WELL_REACH = 9;

interface Thing { kind: number; x: number; y: number; w: number; h: number; residents: number; tier: number; burnDays: number; ruin: number; food: boolean }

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
    this.things.push({ kind, x, y, w, h, residents, tier: 0, burnDays: 0, ruin: 0, food: true });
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
        isWater: (tile) => Math.floor(tile / town.width) >= RIVER_ROW,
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

  it("sends more adults to the plots in the months of sowing and cutting", () => {
    const made = town();
    const life = lifeOf(made);
    const share = (month: number): number => {
      const people = film(made, life, month * CALENDAR.ticksPerMonth + 480, (month + 1) * CALENDAR.ticksPerMonth - 1).flatMap((frame) => frame.people);
      return people.filter((person) => person.hat === HAT_REED).length / people.length;
    };
    expect(share(3)).toBeGreaterThan(share(5) * 1.5);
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
