// The portraits of people (docs/style-guide.md, "Portraits of people"): the pictures the Almanac
// shows beside a person's entry. Everybody in them is `figureStill` of the renderer, the same
// body, clothes and load as on the map, posed by `packages/content/data/portraits.json` and drawn
// by raster.ts. No engine and no browser takes part: `@rc/render-babylon/people` is the
// renderer's plain geometry alone. It is a tool of its own because the asset build, which makes the
// meshes, names no package with an engine among its dependencies (AST-X4), and this one must.
//
// Output under the portraits directory:
//   index.json     { schema, side, file, names }: what the interface reads to find a portrait
//   <name>.png     one picture per portrait of the table

import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { LIGHT, slotIndex, slotSrgb } from "@rc/asset-kit";
import { PACK_DONKEY, loadPortraits, type PortraitDef, type PortraitPerson, type PortraitsDef } from "@rc/content";
import { PEOPLE_PROPS, donkeyStill, figureStill, mergeGeometry, parseKitGlb, type GameKit, type KitModel, type SourceGeometry } from "@rc/render-babylon/people";
import { PNG } from "pngjs";
import { drawPortrait, type PortraitLight } from "./raster.js";

export const PORTRAIT_INDEX_SCHEMA = 1;
const SUPERSAMPLE = 3;

/** `portraits/index.json`. */
export interface PortraitIndex {
  readonly schema: typeof PORTRAIT_INDEX_SCHEMA;
  /** Side of every picture in pixels. */
  readonly side: number;
  /** File of a portrait, relative to the index: replace the placeholder. */
  readonly file: "{name}.png";
  readonly names: readonly string[];
  /** Those that show a person from the chest up: their edges cut the body. */
  readonly busts: readonly string[];
}

/** What people carry and wear, read from the built kit as the game reads it. A model that is not built is an error: the game's pink stand-in must not get into a picture. */
export function loadPeopleKit(builtDir: string): GameKit {
  const models = new Map<string, KitModel>();
  let bytes = 0;
  for (const file of Object.values(PEOPLE_PROPS)) {
    const data = new Uint8Array(readFileSync(join(builtDir, `${file}.glb`)));
    bytes += data.length;
    models.set(file, parseKitGlb(data));
  }
  return { models, missing: [], problems: [], bytes, fetchLacking: () => Promise.resolve(false) };
}

/** A person turned to their right and set down in the scene. */
function placed(source: SourceGeometry, person: PortraitPerson): SourceGeometry {
  const angle = (person.turn * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const turned = (list: Float32Array, right: number, ahead: number): Float32Array => {
    const out = new Float32Array(list);
    for (let i = 0; i < out.length; i += 3) {
      const x = list[i] ?? 0, z = list[i + 2] ?? 0;
      out[i] = x * c + z * s + right;
      out[i + 2] = z * c - x * s + ahead;
    }
    return out;
  };
  return { ...source, positions: turned(source.positions, person.right, person.ahead), normals: turned(source.normals, 0, 0) };
}

/** A person, or the pack donkey: `member` is which of a drover's file it is. */
function still(kit: GameKit, person: PortraitPerson): SourceGeometry {
  if (person.kind !== PACK_DONKEY) return figureStill(kit, person);
  return donkeyStill({ pose: person.pose === "walk" ? "walk" : "stand", phase: person.phase, coat: person.member ?? 0 });
}

/** Everybody of a portrait as one mesh. */
export function portraitScene(kit: GameKit, portrait: PortraitDef): SourceGeometry {
  return mergeGeometry(portrait.people.map((person) => placed(still(kit, person), person)));
}

const times = (colour: readonly [number, number, number], by: number): readonly [number, number, number] => [colour[0] * by, colour[1] * by, colour[2] * by];

function lightOf({ light }: PortraitsDef): PortraitLight {
  const [r, g, b] = slotSrgb(slotIndex(light.shadowSlot));
  return {
    sunTurn: light.sunTurn, sunLift: light.sunLift, skyRays: light.skyRays, shadow: light.shadow, shadowColour: [r / 255, g / 255, b / 255],
    sun: times(LIGHT.sunColour, LIGHT.sunIntensity * light.sun), sky: times(LIGHT.ambientSky, light.sky), ground: times(LIGHT.ambientGround, light.sky),
  };
}

/** One portrait of the table as RGBA8, `def.side` pixels a side. */
export function renderPortrait(kit: GameKit, def: PortraitsDef, name: string): Uint8Array {
  const portrait = def.portraits[name];
  if (portrait === undefined) throw new Error(`No portrait "${name}"`);
  return drawPortrait(portraitScene(kit, portrait), { turn: portrait.turn, lift: portrait.lift, margin: def.margin, bust: portrait.bust }, lightOf(def), def.side, SUPERSAMPLE);
}

export interface BuiltPortrait {
  readonly name: string;
  readonly bytes: number;
}

/**
 * Draws every portrait of the table into the portraits directory with its index, and removes any
 * other file from there. The same input gives byte-identical output.
 */
export function buildPortraits(builtDir: string, portraitsDir: string, def: PortraitsDef = loadPortraits()): BuiltPortrait[] {
  const outDir = resolve(portraitsDir);
  const kit = loadPeopleKit(builtDir);
  mkdirSync(outDir, { recursive: true });
  const names = Object.keys(def.portraits);
  const built = names.map((name): BuiltPortrait => {
    const png = new PNG({ width: def.side, height: def.side });
    png.data.set(renderPortrait(kit, def, name));
    const bytes = PNG.sync.write(png);
    writeFileSync(join(outDir, `${name}.png`), bytes);
    return { name, bytes: bytes.length };
  });
  const index: PortraitIndex = { schema: PORTRAIT_INDEX_SCHEMA, side: def.side, file: "{name}.png", names, busts: names.filter((name) => (def.portraits[name]?.bust ?? 0) > 0) };
  writeFileSync(join(outDir, "index.json"), `${JSON.stringify(index, null, 2)}\n`);
  const wanted = new Set(["index.json", ...names.map((name) => `${name}.png`)]);
  for (const file of readdirSync(outDir)) if (!wanted.has(file)) rmSync(join(outDir, file), { recursive: true });
  return built;
}

/** Share of a picture that must show something, for it to be a picture of somebody. */
const LEAST_DRAWN = 0.12;

/**
 * The checks a built portrait must pass; an empty list means none failed. The colours are lit and
 * not flat, so the palette rule of the icons does not hold here: the palette enters by the people.
 */
export function lintPortraits(portraitsDir: string): string[] {
  const issues: string[] = [];
  let index: PortraitIndex;
  try {
    index = JSON.parse(readFileSync(join(portraitsDir, "index.json"), "utf8")) as PortraitIndex;
  } catch (e) {
    return [`[portrait-index] index.json is missing or unreadable: ${(e as Error).message}`];
  }
  for (const file of readdirSync(portraitsDir)) {
    if (file !== "index.json" && !index.names.some((name) => file === index.file.replace("{name}", name))) issues.push(`[portrait-index] ${file}: not named by the index`);
  }
  for (const name of index.names) {
    const file = index.file.replace("{name}", name);
    let png: PNG;
    try {
      png = PNG.sync.read(readFileSync(join(portraitsDir, file)));
    } catch (e) {
      issues.push(`[portrait-size] ${file}: ${(e as Error).message}`);
      continue;
    }
    if (png.width !== index.side || png.height !== index.side) {
      issues.push(`[portrait-size] ${file}: ${String(png.width)}x${String(png.height)} pixels; expected ${String(index.side)} a side`);
      continue;
    }
    let drawn = 0;
    let onEdge = 0;
    let hidden = 0;
    for (let i = 0; i < index.side * index.side; i++) {
      const alpha = png.data[i * 4 + 3] ?? 0;
      const x = i % index.side, y = Math.floor(i / index.side);
      if (alpha === 255) drawn += 1;
      if (alpha > 0 && (x === 0 || y === 0 || x === index.side - 1 || y === index.side - 1)) onEdge += 1;
      if (alpha === 0 && ((png.data[i * 4] ?? 0) | (png.data[i * 4 + 1] ?? 0) | (png.data[i * 4 + 2] ?? 0)) !== 0) hidden += 1;
    }
    if (drawn < LEAST_DRAWN * index.side * index.side) issues.push(`[portrait-transparency] ${file}: hardly anything is drawn`);
    if (onEdge > 0 && !index.busts.includes(name)) issues.push(`[portrait-transparency] ${file}: ${String(onEdge)} edge pixels are not transparent`);
    if (hidden > 0) issues.push(`[portrait-transparency] ${file}: ${String(hidden)} fully transparent pixels still carry a colour`);
  }
  return issues;
}
