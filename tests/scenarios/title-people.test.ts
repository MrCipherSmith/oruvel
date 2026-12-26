// The people of the title from end to end: the file the build writes from the people of the map,
// read by the title's own reader and walked over the bank of its valley.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { groundAt, planValley, walkPlace } from "../../packages/ui/src/components/title/valleyPlan.js";
import { poseInto, readTitlePeople, type TitlePerson } from "../../packages/ui/src/components/title/titlePeople.js";
import { figureStill, type GameKit } from "../../packages/render-babylon/src/game/figure/peopleEntry.js";
import { buildAssets } from "../../tools/asset-build/src/index.js";
import { buildTitlePeople, LEAVING_WALKERS, lintTitlePeople, loadPeopleKit, TITLE_PEOPLE_FILE, TITLE_WALKERS } from "../../tools/portraits/src/index.js";
import { titlePeople } from "../../tools/portraits/src/titlePeople.js";

const ROOT = resolve(import.meta.dirname, "../..");
const built = mkdtempSync(join(tmpdir(), "rc-title-people-"));
const FLOATS = 9;
let kit: GameKit;
let people: TitlePerson[];

beforeAll(async () => {
  await buildAssets({ recipesDir: join(ROOT, "assets/recipes"), outDir: built, labelRoot: ROOT });
  kit = loadPeopleKit(built);
  const bytes = titlePeople(kit);
  people = readTitlePeople(new Uint8Array(bytes).buffer);
}, 60_000);
afterAll(() => { rmSync(built, { recursive: true, force: true }); });

const posed = (person: TitlePerson, loops: number): Float32Array => {
  const out = new Float32Array(person.vertices);
  poseInto(person, loops, out);
  return out;
};

describe("the people of the title", () => {
  it("are written alike every time, pass their lint, and a broken file does not", () => {
    expect(titlePeople(kit).equals(titlePeople(kit))).toBe(true);
    expect(buildTitlePeople(built)).toBeLessThan(99_000);
    expect(lintTitlePeople(built)).toEqual([]);
    writeFileSync(join(built, TITLE_PEOPLE_FILE), titlePeople(kit).subarray(0, 5000));
    expect(lintTitlePeople(built).length).toBe(1);
    writeFileSync(join(built, TITLE_PEOPLE_FILE), "");
    expect(lintTitlePeople(built)[0]).toContain("unreadable");
  });

  it("are the people of the map in every step, seen in the title's own frame", () => {
    const walkers = TITLE_WALKERS.flatMap((walker) => people.filter((person) => person.walker === walker.kind).map((person, member) => ({ person, walker, member })));
    expect(walkers.length).toBe(7);
    for (const { person, walker, member } of walkers) {
      for (const frame of [0, 5, 11]) {
        const map = figureStill(kit, { ...walker, member, pose: "walk", phase: frame / 16 });
        const title = posed(person, frame / 16 + 3);
        expect(person.indices.length).toBe(map.indices.length);
        let worst = 0;
        person.indices.forEach((v, corner) => {
          const m = (map.indices[corner] ?? 0) * 3;
          worst = Math.max(worst, ...[-1, 1, 1].map((side, k) => Math.abs((title[v * FLOATS + k] ?? 0) - (map.positions[m + k] ?? 0) * side)));
        });
        expect(worst, `${walker.kind} ${String(member)} at ${String(frame)}`).toBeLessThan(0.002);
      }
    }
  });

  it("walk without sliding: the lowest foot stays where it stands while the body goes on", () => {
    for (const person of people) {
      // What a foot does on the ground: its place in the body plus the way the body has gone.
      const steps = 64;
      let slid = 0;
      let lowest = Infinity;
      for (let i = 0; i < steps; i++) {
        const a = posed(person, i / steps);
        const b = posed(person, (i + 1) / steps);
        const own: number[] = [];
        for (let v = 0; v < person.shares.length; v++) {
          lowest = Math.min(lowest, a[v * FLOATS + 1] ?? 0);
          // The soles: corners of the feet that are down at both moments.
          const bone = person.bones[v * 2] ?? 0;
          if ((bone === 9 || bone === 12) && (a[v * FLOATS + 1] ?? 1) < 0.006 && (b[v * FLOATS + 1] ?? 1) < 0.006) own.push((b[v * FLOATS + 2] ?? 0) - (a[v * FLOATS + 2] ?? 0) + person.stride / steps);
        }
        if (own.length > 0) slid = Math.max(slid, Math.min(...own.map(Math.abs)));
      }
      expect(slid, person.walker).toBeLessThan(0.004);
      expect(lowest, person.walker).toBeGreaterThan(-0.02);
      expect(lowest, person.walker).toBeLessThan(0.01);
    }
  });

  it("keep to level, dry ground, off the palms, the rocks and one another", () => {
    const plan = planValley();
    const inTheWay = plan.things.filter((thing) => /palm|rock|buildings/.test(thing.model));
    const lap = 80;
    for (let time = 0; time < lap; time += 0.5) {
      const places = plan.walks.map((walk) => people.filter((person) => person.walker === walk.walker).map((person) => ({ person, step: walkPlace(walk, person, time) })));
      for (const family of places) {
        expect(family.length).toBeGreaterThan(0);
        for (const { person, step } of family) {
          const what = `${person.walker} after ${String(time)} s`;
          const ground = groundAt(step.x, step.z);
          expect(ground.edge, what).toBeGreaterThan(0.5);
          expect(Math.abs(ground.y - step.y), what).toBeLessThan(0.02);
          // The bed of the cart goes ahead of the carter.
          for (const ahead of person.walker === "carter" ? [0, 0.45] : [0]) {
            const x = step.x + Math.sin(step.turn) * ahead;
            const z = step.z + Math.cos(step.turn) * ahead;
            for (const thing of inTheWay) expect(Math.max(Math.abs(thing.x - x), Math.abs(thing.z - z)), `${what}: ${thing.model}`).toBeGreaterThan(thing.model.startsWith("buildings") ? 1 : 0.45);
          }
        }
      }
      places.forEach((family, i) => {
        for (const other of places.slice(i + 1).flat()) for (const { step } of family) expect(Math.hypot(step.x - other.step.x, step.z - other.step.z), `after ${String(time)} s`).toBeGreaterThan(0.35);
      });
    }
  });

  it("of the lost town walk away along the bank, over dry ground, and stand still at the end", () => {
    const family = readTitlePeople(new Uint8Array(titlePeople(kit, LEAVING_WALKERS)).buffer);
    expect(family.length).toBe(3);
    const plan = planValley("leftEvening");
    const [walk] = plan.walks;
    if (walk === undefined) throw new Error("nobody walks away");
    const inTheWay = plan.things.filter((thing) => /palm|rock|buildings/.test(thing.model));
    for (const person of family) {
      let before = walkPlace(walk, person, 0);
      for (let time = 0.5; time < 160; time += 0.5) {
        const step = walkPlace(walk, person, time);
        const what = `${String(person.right)} after ${String(time)} s, z ${step.z.toFixed(1)}`;
        expect(step.z, what).toBeLessThanOrEqual(before.z + 1e-9);
        expect(groundAt(step.x, step.z).edge, what).toBeGreaterThan(0.5);
        expect(Math.abs(step.y - before.y), what).toBeLessThan(0.05);
        for (const thing of inTheWay) expect(Math.max(Math.abs(thing.x - step.x), Math.abs(thing.z - step.z)), `${what}: ${thing.model}`).toBeGreaterThan(thing.model.startsWith("buildings") ? 0.9 : 0.27);
        before = step;
      }
      expect(walkPlace(walk, person, 200)).toEqual(walkPlace(walk, person, 300));
    }
  });

  it("turn and go on evenly: no jump in place or direction, and their steps follow the way they have gone", () => {
    const plan = planValley();
    const beside = { right: 0, behind: 0 };
    for (const walk of plan.walks) {
      for (let time = 0; time < 80; time += 0.1) {
        const a = walkPlace(walk, beside, time);
        const b = walkPlace(walk, beside, time + 0.1);
        const gone = Math.hypot(b.x - a.x, b.z - a.z);
        expect(gone).toBeGreaterThan(0.024);
        expect(gone).toBeLessThan(0.034);
        expect((b.way - a.way) * a.size).toBeCloseTo(0.03, 5);
        expect(Math.cos(b.turn - a.turn)).toBeGreaterThan(0.985);
      }
    }
  });
});
