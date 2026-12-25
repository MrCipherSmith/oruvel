// `pnpm --filter @rc/map-tools freeze -- --mission m01-naveth --seed 10 --to <folder> --owner <name> --date 2026-12-23 \
//    --task M1-11 --picked "picked by the project owner from a batch of generated candidates"`
//
// Freezes the map picked from a batch of candidates (M1-11; MAP-M4, MAP-X1): the
// map of that seed is generated once more, read back, checked by the static validator and
// written as `map.json` and `layers.bin` into the mission's folder (`--to`, a path from the
// repository root). The command never writes over a frozen map: a frozen map is not
// regenerated; a new one gets a new folder, or a person deletes the old files first. It
// also writes the map's origin record into the origin log
// (`assets/origin-log/map-<mission>.jsonl`). The
// date is an argument: the tool reads no clock.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeMap, encodeMap } from "../codec";
import { GENERATOR_VERSION, generateMap } from "../generator/generate";
import { MAP_JSON_FILE, MAP_LAYERS_FILE, MAP_VERSION } from "../model";
import { parseMissionMapSpec } from "../params";
import { validateMap } from "../validator";

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const REPO_ROOT = resolve(PACKAGE_ROOT, "../..");

interface Options {
  mission: string;
  seed: number;
  to: string;
  date: string;
  owner: string;
  /** Roadmap task under which the map is frozen. */
  task: string;
  /** Who or what picked the seed, for the origin record: "picked by ... ". */
  picked: string;
}

function readOptions(argv: readonly string[]): Options {
  const options: Options = { mission: "", seed: -1, to: "", date: "", owner: "", task: "", picked: "" };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--") continue;
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`${String(flag)} needs a value`);
    if (flag === "--mission") options.mission = value;
    else if (flag === "--seed") options.seed = Number(value);
    else if (flag === "--to") options.to = resolve(REPO_ROOT, value);
    else if (flag === "--date") options.date = value;
    else if (flag === "--owner") options.owner = value;
    else if (flag === "--task") options.task = value;
    else if (flag === "--picked") options.picked = value;
    else throw new Error(`unknown option ${String(flag)}`);
    i++;
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(options.mission)) throw new Error("--mission must be a mission file name without .json");
  if (!Number.isSafeInteger(options.seed) || options.seed < 0 || options.seed > 0xffffffff) throw new Error("--seed must be a whole number of 32 bits");
  if (options.to === "") throw new Error("--to must name the mission's folder, from the repository root");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(options.date)) throw new Error("--date must be the day of the freeze, as YYYY-MM-DD");
  if (options.owner.trim() === "") throw new Error("--owner must name the author of the project's maps");
  if (!/^M\d-\d{2}$/.test(options.task)) throw new Error("--task must be a roadmap task, as M2-24");
  if (options.picked.trim() === "") throw new Error("--picked must say who picked the seed and by what");
  return options;
}

function main(): void {
  const options = readOptions(process.argv.slice(2));
  const specPath = resolve(PACKAGE_ROOT, "data/missions", `${options.mission}.json`);
  const spec = parseMissionMapSpec(JSON.parse(readFileSync(specPath, "utf8")) as unknown);
  const jsonPath = resolve(options.to, MAP_JSON_FILE);
  const layersPath = resolve(options.to, MAP_LAYERS_FILE);
  // One log file per frozen map, in the folder the origin check reads.
  const originPath = resolve(REPO_ROOT, "assets/origin-log", `map-${options.mission}.jsonl`);
  for (const path of [jsonPath, layersPath, originPath]) {
    if (existsSync(path)) throw new Error(`${path} exists: a frozen map is never written over`);
  }

  const { map } = generateMap({ id: spec.mapId, nameKey: spec.nameKey, seed: options.seed, params: spec.generator });
  const encoded = encodeMap(map);
  if (!encoded.ok) throw new Error(`${encoded.reason}: ${encoded.detail}`);
  const loaded = decodeMap(encoded.value.json, encoded.value.layers, { expectedHash: encoded.value.hash });
  if (!loaded.ok) throw new Error(`${loaded.reason}: ${loaded.detail}`);
  const report = validateMap(loaded.value.map, spec.rules);
  if (!report.ok) throw new Error(`the map fails the static rules: ${report.problems.map((p) => p.code).join(", ")}`);

  const repoPath = (path: string): string => relative(REPO_ROOT, path).split("\\").join("/");
  const origin = {
    id: `map.${spec.mapId}`,
    paths: [repoPath(jsonPath), repoPath(layersPath)],
    kind: "map",
    method: "code",
    source: `${repoPath(specPath)} (generator parameters, also recorded in map.json) @ frozen with ${options.task}`,
    tool: "@rc/map-tools",
    toolVersion: `0.0.0 (generator version ${String(GENERATOR_VERSION)}, map format version ${String(MAP_VERSION)})`,
    prompt: null,
    seed: options.seed,
    licence: "own-work",
    licenceUrl: null,
    licenceReadOn: null,
    author: `${options.owner} (project owner)`,
    date: options.date,
    humanEdits: "none",
    originalityCheck: {
      by: `${options.owner}, with an AI coding assistant`,
      on: options.date,
      note: `Made by the project's own seeded generator from the mission's parameter file; ${options.picked}; frozen with content hash ${encoded.value.hash}. Produced by the project's code, written with an AI coding assistant. No map, layout or file format of another work was copied, traced, converted or used as a reference.`,
    },
  };

  mkdirSync(options.to, { recursive: true });
  writeFileSync(jsonPath, encoded.value.json);
  writeFileSync(layersPath, encoded.value.layers);
  writeFileSync(originPath, `${JSON.stringify(origin)}\n`);
  console.log(`frozen map "${map.id}" seed ${String(options.seed)} hash ${encoded.value.hash}`);
  console.log(`${repoPath(jsonPath)}  ${String(Buffer.byteLength(encoded.value.json))} bytes`);
  console.log(`${repoPath(layersPath)}  ${String(encoded.value.layers.length)} bytes`);
  console.log(`origin record: ${repoPath(originPath)}`);
}

main();
