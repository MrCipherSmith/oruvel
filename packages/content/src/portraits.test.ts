import { describe, expect, it } from "vitest";

import { loadBaseContent } from "./base";
import { loadFigures } from "./figures";
import { compilePortraits, loadPortraits, rawPortraits } from "./portraits";

const raw = rawPortraits as Record<string, unknown> & { light: object };

describe("the table of portraits", () => {
  it("has a picture for every walker kind of the content, with all the people the kind has", () => {
    const { portraits } = loadPortraits();
    const { kinds } = loadFigures();
    for (const { id } of loadBaseContent().walkers.kinds) {
      const people = portraits[id]?.people ?? [];
      expect(people.map((person) => person.kind), id).toEqual([id, ...(kinds[id]?.company ?? []).map(() => id)]);
      expect(people.map((person) => person.member ?? 0).sort(), id).toEqual(people.map((_, i) => i));
    }
  });

  // figures.test.ts holds the kinds with a figure to the walkers of every mission.
  it("shows at least the first of every walker kind that has a figure: of some guests the leader stands alone", () => {
    const { portraits } = loadPortraits();
    for (const [id, { company }] of Object.entries(loadFigures().kinds)) {
      const people = portraits[id]?.people ?? [];
      expect(people.map((person) => person.member ?? 0), id).toContain(0);
      expect(people.filter((person) => person.kind !== id || (person.member ?? 0) > company.length), id).toEqual([]);
    }
  });

  it("dresses townspeople in cloths the streets have too", () => {
    const { townsfolk, kinds } = loadFigures();
    const cloths = new Set([...townsfolk.tunics.flat(), ...townsfolk.cloths, townsfolk.waterCloth, ...Object.values(kinds).flatMap((kind) => [kind.cloth, kind.accent])]);
    for (const [id, portrait] of Object.entries(loadPortraits().portraits)) {
      for (const person of portrait.people) for (const cloth of [person.cloth, person.accent, person.hatCloth]) if (cloth !== undefined) expect(cloths, id).toContain(cloth);
    }
  });

  it("loads a cart with a good of the content", () => {
    const goods = loadBaseContent().goods.map((good) => good.id);
    const named = Object.values(loadPortraits().portraits).flatMap((portrait) => portrait.people.flatMap((person) => person.good ?? []));
    expect(named.length).toBeGreaterThan(0);
    for (const good of named) expect(goods).toContain(good);
  });

  it("refuses a missing note, unknown words, and clothes for a walker that has its own", () => {
    const one = (person: object): object => ({ ...raw, portraits: { warden: { turn: 0, lift: 10, people: [{ kind: "warden", pose: "stand", ...person }] } } });
    expect(() => compilePortraits(one({}))).not.toThrow();
    expect(() => compilePortraits({ ...raw, _note: "" })).toThrow("note");
    expect(() => compilePortraits({ ...raw, light: { ...raw.light, moon: 1 } })).toThrow("moon");
    expect(() => compilePortraits(one({ pose: "sit" }))).toThrow("pose");
    expect(() => compilePortraits(one({ cloth: "palm_green" }))).toThrow("dressed");
    expect(() => compilePortraits(one({ kind: "pack_donkey", pose: "talk" }))).toThrow("donkey");
  });
});
