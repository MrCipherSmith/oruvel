import { isSlotName } from "@rc/asset-kit";
import { FIGURE_CARRIES, FIGURE_CUTS, loadBaseContent, loadContentFor, loadFigures, loadPackAnimals, loadStreetLife, rawFigures, compileFigures, textCatalogues, type FigureBuild } from "@rc/content";
import { describe, expect, it } from "vitest";

import { EMPTY_KIT } from "../kit.js";
import { allModelFiles } from "../modelTable.js";
import { FOOT_L, FOOT_R, HEAD } from "./body.js";
import { PEOPLE_PROPS, propGeometry } from "./carry.js";
import { gaitFor, heldMatrix } from "./clips.js";
import { packColor } from "./figureMaterial.js";
import { buildFigures, walkerThing } from "./figures.js";
import { movePoint } from "./rig.js";
import { measureSlide, type SolePoint } from "./slide.js";
import { FIGURE_STILL_KINDS, figureStill } from "./stills.js";
import { CORD_FRAME, CORD_LENGTHS, townCord } from "./townCord.js";

const def = loadFigures();
const set = buildFigures(def);
const { table } = set;
const kindIds = loadBaseContent().walkers.kinds.map((kind) => kind.id);
/** Those who go round in a town of the second mission (D_mission_2_people). */
const roundIds = ["water_carrier", "healer", "mender", "reckoner"];

/** The outline of both soles: heel and toe, left and right of each foot. */
function solesOf(build: FigureBuild): SolePoint[] {
  const m = def.measures[build];
  const half = 0.054 * m.limb;
  return [FOOT_L, FOOT_R].flatMap((bone, i) => {
    const x = (i === 0 ? -1 : 1) * m.legApart;
    return [m.heel, m.toe].flatMap((z) => [-half, half].map((dx): SolePoint => ({ bone, at: [x + dx, 0, z] })));
  });
}

describe("the walk", () => {
  const walks = table.clips.filter((clip) => clip.stride > 0);

  it("has a calm and a hurried clip for every way of carrying, and for a child", () => {
    expect(walks.map((clip) => clip.name)).toEqual([
      "walk-free", "walk-staff", "walk-lamp", "hurry-free", "hurry-staff", "hurry-lamp",
      ...["loaded", "loadedHurry"].flatMap((gait) => ["tray", "head", "shoulder", "arms", "yoke", "push", "pull"].map((style) => `${gait}-${style}`)),
      "childWalk-free", "childRun-free",
    ]);
  });

  it.each(walks.map((clip) => [clip.name, clip] as const))("%s: feet stand where they stand", (name, clip) => {
    const running = /hurry|Hurry|Run/.test(name);
    const report = measureSlide(table.rows, table.rowLength, clip.firstRow, clip.frames, solesOf(clip.build), clip.stride, 0.012, running ? 0.006 : Infinity);
    // A trot is in the air between two steps; under a load it keeps a few hundredths, as its hips sway.
    expect(report.slideShare).toBeLessThan(running ? 0.08 : 0.03);
    // Nobody sinks into the ground, and a walk never leaves it.
    expect(report.lowest).toBeGreaterThan(-0.004);
    if (!running) expect(report.groundRange).toBeLessThan(0.01);
  });

  it.each(table.clips.map((clip) => [clip.name, clip] as const))("%s: the loop closes and nothing jumps", (_, clip) => {
    let largest = 0;
    let last = 0;
    const a: [number, number, number] = [0, 0, 0];
    const b: [number, number, number] = [0, 0, 0];
    for (let frame = 0; frame < clip.frames; frame++) {
      let step = 0;
      for (let bone = 0; bone < table.rowLength / 16; bone++) {
        const [x, y, z] = table.rigs[clip.build].bones[bone]?.pivot ?? [0, 0, 0];
        movePoint(table.rows, (clip.firstRow + frame) * table.rowLength + bone * 16, x, y - 0.1, z, a);
        movePoint(table.rows, (clip.firstRow + ((frame + 1) % clip.frames)) * table.rowLength + bone * 16, x, y - 0.1, z, b);
        step = Math.max(step, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
      }
      if (frame === clip.frames - 1) last = step;
      else largest = Math.max(largest, step);
    }
    expect(last).toBeLessThanOrEqual(largest * 1.15 + 1e-4);
    expect(largest).toBeLessThan(0.16);
  });

  it("stands on both feet in every clip that stands", () => {
    for (const clip of table.clips.filter((one) => one.stride === 0)) {
      const point: [number, number, number] = [0, 0, 0];
      for (let row = clip.firstRow; row < clip.firstRow + clip.frames; row++) {
        for (const sole of solesOf(clip.build)) {
          movePoint(table.rows, row * table.rowLength + sole.bone * 16, ...sole.at, point);
          expect(Math.abs(point[1]), clip.name).toBeLessThan(0.012);
        }
      }
    }
  });

  it("takes the hurried gait only when the steps would scurry", () => {
    const nearest = (loadStreetLife().figureHeights.at(-1)?.hundredths ?? 0) / 100;
    expect(gaitFor(def, "adult", "free", 1 / nearest)).toBe("walk");
    expect(gaitFor(def, "adult", "yoke", 1 / nearest)).toBe("loaded");
    // The size of before 2026-12-24.
    expect(gaitFor(def, "adult", "free", 1 / 0.48)).toBe("hurry");
    expect(gaitFor(def, "child", "free", 1 / (nearest * def.childShare))).toBe("childRun");
  });
});

describe("the bodies", () => {
  it("are one unit tall, stand on the ground and have a simple form of about a half", () => {
    for (const body of set.bodies) {
      for (const form of [body.full, body.simple]) {
        const heights = form.positions.filter((_, i) => i % 3 === 1);
        expect(Math.min(...heights), body.cut).toBeCloseTo(0, 5);
        expect(Math.max(...heights), body.cut).toBeCloseTo(1, 2);
        expect(form.boneWeights.length).toBe((form.positions.length / 3) * 4);
      }
      expect(body.simple.triangles, body.cut).toBeLessThan(body.full.triangles * 0.54);
      expect(body.full.triangles, body.cut).toBeLessThan(620);
    }
  });

  it("show their outside: every part's faces enclose a volume from without", () => {
    for (const body of set.bodies) {
      for (const { positions: p, normals, indices } of [body.full, body.simple]) {
        let volume = 0;
        for (let t = 0; t < indices.length; t += 3) {
          const at = (corner: number, axis: number): number => p[(indices[t + corner] ?? 0) * 3 + axis] ?? 0;
          const cross = (axis: number): number => at(1, (axis + 1) % 3) * at(2, (axis + 2) % 3) - at(1, (axis + 2) % 3) * at(2, (axis + 1) % 3);
          volume += at(0, 0) * cross(0) + at(0, 1) * cross(1) + at(0, 2) * cross(2);
        }
        // The engine's frame is left-handed: outward faces run the other way round.
        expect(volume / 6, body.cut).toBeLessThan(-0.03);
        // The light sees the same side: level normals point away from the middle of the head.
        let outward = 0;
        for (let i = 0; i < p.length; i += 3) if ((p[i + 1] ?? 0) > 0.85) outward += (p[i] ?? 0) * (normals[i] ?? 0) + (p[i + 2] ?? 0) * (normals[i + 2] ?? 0);
        expect(outward, body.cut).toBeGreaterThan(0);
      }
    }
  });

  it("gives a child proportions of its own", () => {
    const { adult, child } = def.measures;
    expect(1 - child.neck).toBeGreaterThan((1 - adult.neck) * 1.2);
    expect(child.hip).toBeLessThan(adult.hip);
    expect(def.cuts.child.shape).toBe("child");
  });

  it("follows the measures of the table", () => {
    const raw = structuredClone(rawFigures) as { measures: { adult: { headWide: number } } };
    raw.measures.adult.headWide = 200;
    const wide = buildFigures(compileFigures(raw));
    const width = (one: typeof set): number => {
      const { positions, boneIndices } = one.bodies[0]?.full ?? { positions: new Float32Array(), boneIndices: new Float32Array() };
      let most = 0;
      for (let v = 0; v * 3 < positions.length; v++) if (boneIndices[v * 4] === HEAD) most = Math.max(most, positions[v * 3] ?? 0);
      return most;
    };
    expect(width(wide)).toBeGreaterThan(width(set) * 1.3);
  });
});

describe("the kinds of people", () => {
  it("has a figure for every walker kind, and no two alike", () => {
    const donkeys = loadPackAnimals();
    const looks = kindIds.map((id) => {
      const first = set.kinds.get(id)?.[0];
      expect(first, id).toBeDefined();
      const { walking, pushes } = first?.loaded.look ?? { walking: [], pushes: null };
      // Who leads a caravan with a free hand has their load on the donkeys behind them.
      const load = pushes ?? walking[0]?.prop ?? donkeys.loads[id] ?? donkeys.animals[id]?.body;
      expect(load, `${id} carries nothing`).toBeDefined();
      // Told apart twice over: by the accent colour, and by the outline of what they have with them.
      return { accent: def.kinds[id]?.accent, prop: load };
    });
    expect(new Set(looks.map((look) => look.accent)).size).toBe(kindIds.length);
    expect(new Set(looks.map((look) => look.prop)).size).toBe(kindIds.length);
  });

  it("tells the four of the second town from everybody by the one large thing each has with them", () => {
    const thingOf = (id: string): string | undefined => {
      const { walking, pushes } = set.kinds.get(id)?.[0]?.loaded.look ?? { walking: [], pushes: null };
      return pushes ?? walking[0]?.prop;
    };
    const others = Object.keys(def.kinds).filter((id) => !roundIds.includes(id)).map(thingOf);
    const theirs = roundIds.map(thingOf);
    expect(new Set(theirs).size).toBe(roundIds.length);
    for (const thing of theirs) expect(others).not.toContain(thing);
    // The jars of the water carrier are not those of a household: the townspeople who fetch water on a pole wear the same headcloth.
    const household = set.bearings.yokeFull.look.walking.map((held) => held.prop);
    for (const { prop } of set.bearings.greatYoke.look.walking) expect(household).not.toContain(prop);
    // In the colours of their services: water, health and upkeep, administration.
    expect(roundIds.map((id) => [def.kinds[id]?.cloth, def.kinds[id]?.accent].find((slot) => slot?.startsWith("accent_")))).toEqual(["accent_turquoise", "accent_madder", "accent_madder", "accent_copper_green"]);
  });

  it("makes the things of the four within what a person's load may cost, and large enough for the map", () => {
    const m = def.measures.adult;
    // The widest reach of the largest thing, in body heights: under 0.6 it would be a crumb at 24 pixels.
    for (const [prop, most, reach] of [["greatJar", 100, 0.6], ["herbBasket", 250, 0.6], ["ladder", 70, 1.2], ["cordFrame", 220, 0.7]] as const) {
      const { positions, triangles } = propGeometry(EMPTY_KIT, prop, m);
      expect(triangles, prop).toBeLessThanOrEqual(most);
      const spans = [0, 1, 2].map((axis) => {
        const along = [...positions].filter((_, i) => i % 3 === axis);
        return Math.max(...along) - Math.min(...along);
      });
      expect(Math.hypot(...spans), prop).toBeGreaterThan(reach);
    }
  });

  it("needs no new pose for them", () => {
    expect(table.rowCount).toBeLessThanOrEqual(2048);
    const styles = new Set(["warden", "vendor", "field_hand", "buyer"].flatMap((id) => set.kinds.get(id)?.[0]?.loaded.calm.name ?? []));
    expect(styles.has(set.kinds.get("mender")?.[0]?.loaded.calm.name ?? "")).toBe(true);
    expect(set.bearings.greatYoke.calm).toBe(set.bearings.yokeFull.calm);
    for (const id of ["healer", "reckoner"]) expect(set.kinds.get(id)?.[0]?.loaded.calm).toBe(set.bearings.none.calm);
  });

  it("has at most eight people for one walker, the numbers the layer keeps for each", () => {
    for (const [id, { company }] of Object.entries(def.kinds)) expect(1 + company.length, id).toBeLessThanOrEqual(8);
    // A procession bends with its road: everybody goes in the steps of the first.
    expect(def.kinds["feast_goers"]?.company.every((one) => one.inFile)).toBe(true);
  });

  it("names only slots of the palette, and dresses no townsperson in a service's accent", () => {
    const slots = Object.values(def.kinds).flatMap((kind) => [kind, ...kind.company]).flatMap((dress) => [dress.cloth, dress.accent]);
    const folk = def.townsfolk.tunics.flat();
    for (const slot of [...slots, ...folk, ...def.townsfolk.cloths, ...def.skin, def.hair, def.sandal, def.cord, def.linen, def.townsfolk.waterCloth]) expect(isSlotName(slot), slot).toBe(true);
    expect(folk.filter((slot) => slot.startsWith("accent_"))).toEqual([]);
    expect(def.townsfolk.tunics.length).toBe(def.townsfolk.cloths.length);
    expect(def.townsfolk.tunics.length).toBeGreaterThan(loadBaseContent().missions[0]?.maxHousingTier ?? 0);
  });

  it("has words in both languages for what every kind visibly carries", () => {
    for (const id of [...kindIds, ...roundIds]) {
      for (const loaded of [true, false]) {
        const thing = walkerThing(id, loaded);
        expect(textCatalogues.ru[`street.thing.${String(thing)}`], `${id} ${String(thing)}`).toBeDefined();
        expect(textCatalogues.en[`street.thing.${String(thing)}`], `${id} ${String(thing)}`).toBeDefined();
      }
    }
    expect(walkerThing("no_such_kind", true)).toBeNull();
  });

  it("loads every prop", () => {
    for (const file of Object.values(PEOPLE_PROPS)) expect(allModelFiles()).toContain(file);
  });
});

describe("somebody old and the town's cord (D_families_street)", () => {
  it("has two garments with grey hair, a stick that reaches the ground, and a seat under the hips", () => {
    const { old } = def.townsfolk;
    expect(old.cuts.map((cut) => def.cuts[cut].shape).sort()).toEqual(["man", "woman"]);
    expect(old.cuts.every((cut) => def.cuts[cut].hair === "grey")).toBe(true);
    expect(old.tall).toBeLessThan(1);
    const m = new Float32Array(16);
    const { stick, stickSit } = set.bearings;
    const top = (prop: "stick" | "seat"): number => Math.max(...propGeometry(EMPTY_KIT, prop, def.measures.adult).positions.filter((_, i) => i % 3 === 1));
    for (let frame = 0; frame < stickSit.stand.frames; frame++) {
      const row = stickSit.stand.firstRow + frame;
      const hand: [number, number, number] = [0, 0, 0];
      const held = stickSit.look.standing[0];
      if (held === undefined) throw new Error("no stick");
      movePoint(table.rows, row * table.rowLength + held.bone * 16, ...held.at, hand);
      heldMatrix(table, held, row, m);
      expect(m[13]).toBe(0);
      // The hand is on the stick, not over its end.
      expect(hand[1]).toBeLessThan(top("stick"));
      expect(hand[1]).toBeGreaterThan(top("stick") * 0.6);
      const hips: [number, number, number] = [0, 0, 0];
      movePoint(table.rows, row * table.rowLength, 0, def.measures.adult.hip, 0, hips);
      expect(hips[1] - top("seat")).toBeGreaterThan(0.02);
      expect(hips[1] - top("seat")).toBeLessThan(0.09);
    }
    expect(stick.calm).toBe(set.bearings.ringStaff.calm);
  });

  it("the cord has four lengths, each larger than the one before, on one frame", () => {
    const made = Array.from({ length: CORD_LENGTHS }, (_, i) => townCord(i + 1));
    made.slice(1).forEach((cord, i) => { expect(cord.triangles).toBeGreaterThan(made[i]?.triangles ?? 0); });
    expect(townCord(9).triangles).toBe(made[CORD_LENGTHS - 1]?.triangles);
    expect(made[CORD_LENGTHS - 1]?.triangles).toBeLessThan(600);
    for (const { positions } of made) {
      const high = positions.filter((_, i) => i % 3 === 1);
      expect(Math.max(...high)).toBeCloseTo(CORD_FRAME.tall, 2);
      expect(Math.min(...high)).toBeGreaterThan(-0.05);
    }
  });

  it("the content asks for as many lengths as there are", async () => {
    expect((await loadContentFor("m02_clay_and_reed")).families?.cordLengths).toBe(CORD_LENGTHS);
  });
});

describe("what people hold", () => {
  it("stays over the ground and near the body through every clip", () => {
    const m = new Float32Array(16);
    for (const carry of FIGURE_CARRIES) {
      const bearing = set.bearings[carry];
      for (const [clip, things] of [[bearing.calm, bearing.look.walking], [bearing.hurried, bearing.look.walking], [bearing.stand, bearing.look.standing]] as const) {
        for (const thing of things) {
          for (let frame = 0; frame < clip.frames; frame++) {
            heldMatrix(table, thing, clip.firstRow + frame, m);
            const foot = (m[13] ?? 0) - (thing.attach === "hang" ? thing.drop : 0);
            expect(foot, `${carry} ${clip.name}`).toBeGreaterThan(-1e-6);
            expect(Math.hypot(m[12] ?? 0, m[14] ?? 0), `${carry} ${clip.name}`).toBeLessThan(1.1);
          }
        }
      }
    }
  });
});

describe("a still figure", () => {
  it("is plain geometry for every kind and pose", () => {
    expect(FIGURE_STILL_KINDS()).toEqual([...Object.keys(def.kinds), "townsperson", "child"]);
    for (const kind of FIGURE_STILL_KINDS()) {
      for (const pose of ["walk", "stand", "work", "talk"] as const) {
        const { positions, normals, colors, indices, triangles } = figureStill(EMPTY_KIT, { kind, pose, phase: 0.3 });
        expect(positions.every(Number.isFinite), kind).toBe(true);
        expect(normals.length).toBe(positions.length);
        expect(colors.length / 4).toBe(positions.length / 3);
        expect(colors.every((value) => value >= 0 && value <= 1)).toBe(true);
        expect(indices.length).toBe(triangles * 3);
        expect(indices.every((index) => index * 3 < positions.length)).toBe(true);
      }
    }
    expect(() => figureStill(EMPTY_KIT, { kind: "nobody", pose: "stand" })).toThrow("nobody");
  });

  it("packs a colour into one number that a float holds exactly", () => {
    const packed = packColor([1, 0.5, 0]);
    expect(Math.fround(packed)).toBe(packed);
    expect([Math.floor(packed / 65536), Math.floor((packed % 65536) / 256), packed % 256]).toEqual([255, 128, 0]);
  });

  it("knows every garment of the content", () => {
    expect(set.bodies.map((body) => body.cut)).toEqual([...FIGURE_CUTS]);
  });
});
