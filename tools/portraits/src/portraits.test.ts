import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildAssets } from "@rc/asset-build";
import { PACK_DONKEY, loadPortraits } from "@rc/content";
import { donkeyStill, figureStill } from "@rc/render-babylon/people";
import { PNG } from "pngjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildPortraits, lintPortraits, loadPeopleKit, portraitScene, type PortraitIndex } from "./portraits.js";
import { drawPortrait } from "./raster.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const RECIPES_DIR = join(REPO_ROOT, "assets/recipes");
const made: string[] = [];
const tempDir = (label: string): string => {
  const dir = mkdtempSync(join(tmpdir(), `rc-${label}-`));
  made.push(dir);
  return dir;
};
afterAll(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const light = { sunTurn: -40, sunLift: 42, sun: [0.8, 0.8, 0.8], sky: [0.6, 0.6, 0.6], ground: [0.4, 0.4, 0.4], skyRays: 12, shadow: 0.5, shadowColour: [0, 0, 0] } as const;

describe("the drawing of a portrait", () => {
  /** An upright square that looks ahead, one unit a side. */
  const board = (colour: readonly [number, number, number]) => ({
    positions: [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    colors: [0, 1, 2, 3].flatMap(() => [...colour, 1]), indices: [0, 2, 1, 0, 3, 2],
  });

  it("fits everybody inside the margin, on a clear ground, and lets the shadow end before the edge", () => {
    const size = 40;
    const seen = drawPortrait(board([1, 0.5, 0.2]), { turn: 0, lift: 10, margin: 0.1 }, light, size, 2);
    const alpha = (x: number, y: number): number => seen[(y * size + x) * 4 + 3] ?? 0;
    expect(alpha(20, 20)).toBe(255);
    for (let i = 0; i < size; i++) for (const [x, y] of [[i, 0], [i, size - 1], [0, i], [size - 1, i]] as const) expect(alpha(x, y)).toBe(0);
    let shaded = 0;
    for (let i = 3; i < seen.length; i += 4) if ((seen[i] ?? 0) > 0 && (seen[i] ?? 0) < 128) shaded += 1;
    expect(shaded).toBeGreaterThan(5);
    const o = (20 * size + 20) * 4;
    expect(seen[o] ?? 0).toBeGreaterThan(seen[o + 1] ?? 0);
    expect(seen[o + 1] ?? 0).toBeGreaterThan(seen[o + 2] ?? 0);
  });

  it("draws nothing that looks away, and refuses an empty scene", () => {
    const behind = drawPortrait(board([1, 1, 1]), { turn: 180, lift: 10, margin: 0.1 }, { ...light, shadow: 0 }, 16, 1);
    expect(behind.every((value) => value === 0)).toBe(true);
    expect(() => drawPortrait({ positions: [], normals: [], colors: [], indices: [] }, { turn: 0, lift: 10, margin: 0.1 }, light, 16, 1)).toThrow("somebody");
  });
});

describe("the portraits of this repository", () => {
  const built = tempDir("portrait-kit");
  beforeAll(async () => {
    await buildAssets({ recipesDir: RECIPES_DIR, outDir: built, labelRoot: REPO_ROOT });
  }, 60_000);

  it("are drawn alike every time, pass their lint, and leave no other file behind", () => {
    const def = loadPortraits();
    // Two of them: the whole table is drawn by the build itself.
    const some = { ...def, side: 96, portraits: { warden: def.portraits["warden"] ?? { turn: 0, lift: 1, bust: 0, people: [] }, migrant_family: def.portraits["migrant_family"] ?? { turn: 0, lift: 1, bust: 0, people: [] } } };
    const [first, second] = [tempDir("portraits-a"), tempDir("portraits-b")];
    writeFileSync(join(first, "old.png"), "x");
    buildPortraits(built, first, some);
    buildPortraits(built, second, some);
    expect(lintPortraits(first)).toEqual([]);
    const index = JSON.parse(readFileSync(join(first, "index.json"), "utf8")) as PortraitIndex;
    expect(index).toMatchObject({ side: 96, names: ["warden", "migrant_family"] });
    for (const name of index.names) expect(readFileSync(join(first, `${name}.png`)).equals(readFileSync(join(second, `${name}.png`))), name).toBe(true);
    // The lint sees a picture of the wrong size, one that is cut at the edge, and a file of nobody.
    writeFileSync(join(first, "warden.png"), PNG.sync.write(new PNG({ width: 8, height: 8 })));
    const full = new PNG({ width: 96, height: 96 });
    full.data.fill(255);
    writeFileSync(join(first, "migrant_family.png"), PNG.sync.write(full));
    writeFileSync(join(first, "old.png"), "x");
    expect(lintPortraits(first).map((issue) => /\[([a-z-]+)\]/.exec(issue)?.[1])).toEqual(["portrait-index", "portrait-size", "portrait-transparency"]);
  }, 60_000);

  it("show the people of the map: the same bodies, clothes and loads, and every portrait can be made", () => {
    const kit = loadPeopleKit(built);
    for (const [name, portrait] of Object.entries(loadPortraits().portraits)) {
      const scene = portraitScene(kit, portrait);
      const people = portrait.people.map((person) => (person.kind === PACK_DONKEY ? donkeyStill({ pose: "stand" }) : figureStill(kit, person)));
      expect(scene.triangles, name).toBe(people.reduce((sum, one) => sum + one.triangles, 0));
      expect([...scene.colors.subarray(0, 400)], name).toEqual([...(people[0]?.colors.subarray(0, 400) ?? [])]);
    }
    // The first mission's carter hauls sacks and not jars.
    const cart = (good?: string) => figureStill(kit, { kind: "carter", pose: "walk", ...(good === undefined ? {} : { good }) }).triangles;
    expect(cart("barley")).not.toBe(cart());
  });

  it("frame a face by itself, and only such a picture may run into its edge", () => {
    const def = loadPortraits();
    const face = def.portraits["drover_face"];
    if (face === undefined) throw new Error("no face");
    expect(face.bust).toBeGreaterThan(0);
    const dir = tempDir("portrait-face");
    buildPortraits(built, dir, { ...def, side: 96, portraits: { drover_face: face } });
    expect(lintPortraits(dir)).toEqual([]);
    const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")) as PortraitIndex;
    expect(index.busts).toEqual(["drover_face"]);
    writeFileSync(join(dir, "index.json"), JSON.stringify({ ...index, busts: [] }));
    expect(lintPortraits(dir).join()).toContain("edge pixels");
  }, 60_000);

  it("refuse to be drawn with a load that is not built", () => {
    const bare = tempDir("portrait-no-kit");
    mkdirSync(join(bare, "props"));
    expect(() => buildPortraits(bare, join(bare, "portraits"))).toThrow("props/");
  });
});

describe("the people without the engine", () => {
  /** The modules a source brings in when it runs: a statement that only takes types leaves nothing behind. */
  const runtimeImports = (source: string): string[] =>
    [...source.matchAll(/^(?:import|export)\s+(?!type\b)(?:[^;"']*?\sfrom\s+)?["']([^"']+)["']/gm)].map((match) => match[1] ?? "");

  it("bring in no engine module, however far the imports go", () => {
    const seen = new Set<string>();
    const outside = new Set<string>();
    const visit = (file: string): void => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const name of runtimeImports(readFileSync(file, "utf8"))) {
        if (name.startsWith(".")) visit(resolve(dirname(file), name.replace(/\.js$/, ".ts")));
        else outside.add(name);
      }
    };
    const game = join(REPO_ROOT, "packages/render-babylon/src/game");
    visit(join(game, "figure/peopleEntry.ts"));
    expect(seen.size).toBeGreaterThan(8);
    expect([...outside].sort()).toEqual(["@rc/asset-kit", "@rc/content"]);
    // The reader of the imports does see the engine where there is one.
    expect(runtimeImports(readFileSync(join(game, "instanceSet.ts"), "utf8")).some((name) => name.startsWith("@babylonjs/"))).toBe(true);
  });
});
