// `pnpm --filter @rc/map-tools gen -- --mission m01-naveth --count 12 --seed 1`
//
// Generates map candidates for a mission (MAP-S2, architecture.md "Curation"): for each
// seed it writes `map.json`, `layers.bin`, a preview picture and a score sheet, then ranks
// the batch and writes one contact sheet. Output goes to `assets/built/maps/<mission>/`,
// which git ignores. Nothing is frozen here: a person picks the map (MAP-M4).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeMap, encodeMap } from "../codec";
import { GENERATOR_STAGE_NAMES, GENERATOR_VERSION, generateMap } from "../generator/generate";
import { MAP_JSON_FILE, MAP_LAYERS_FILE } from "../model";
import { parseMissionMapSpec } from "../params";
import { renderPreview } from "../preview";
import { rankSheets, scoreMap } from "../score";
import type { ScoreSheet } from "../score";
import { encodePng } from "./png";
import { renderContactSheet } from "./sheet";
import type { SheetEntry } from "./sheet";

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const REPO_ROOT = resolve(PACKAGE_ROOT, "../..");

interface Options {
  mission: string;
  count: number;
  seed: number;
  columns: number;
  scale: number;
  out: string;
}

function readOptions(argv: readonly string[]): Options {
  const options: Options = { mission: "m01-naveth", count: 8, seed: 1, columns: 4, scale: 4, out: "" };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--") continue;
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`${String(flag)} needs a value`);
    const whole = (): number => {
      const n = Number(value);
      if (!Number.isSafeInteger(n) || n < 0) throw new Error(`${String(flag)} must be a whole number`);
      return n;
    };
    if (flag === "--mission") options.mission = value;
    else if (flag === "--count") options.count = whole();
    else if (flag === "--seed") options.seed = whole();
    else if (flag === "--columns") options.columns = Math.max(1, whole());
    else if (flag === "--scale") options.scale = Math.max(2, whole());
    else if (flag === "--out") options.out = resolve(value);
    else throw new Error(`unknown option ${String(flag)}`);
    i++;
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(options.mission)) throw new Error("--mission must be a mission file name without .json");
  if (options.count < 1 || options.count > 5000) throw new Error("--count must be from 1 to 5000");
  return options;
}

function main(): void {
  const options = readOptions(process.argv.slice(2));
  const specFile = resolve(PACKAGE_ROOT, "data/missions", `${options.mission}.json`);
  const spec = parseMissionMapSpec(JSON.parse(readFileSync(specFile, "utf8")) as unknown);
  if (options.out === "") {
    // The tool's own folder is emptied first, so it never shows candidates of an older batch.
    // A folder named with --out is someone else's: files are written into it, nothing is removed.
    options.out = resolve(REPO_ROOT, "assets/built/maps", options.mission);
    rmSync(options.out, { recursive: true, force: true });
  }
  mkdirSync(options.out, { recursive: true });

  const entries: SheetEntry[] = [];
  for (let n = 0; n < options.count; n++) {
    const seed = options.seed + n;
    const { map, stageHashes } = generateMap({ id: spec.mapId, nameKey: spec.nameKey, seed, params: spec.generator });
    const encoded = encodeMap(map);
    if (!encoded.ok) throw new Error(`seed ${String(seed)}: ${encoded.reason} ${encoded.detail}`);
    // Read back what was written: a candidate that does not load is not a candidate.
    const loaded = decodeMap(encoded.value.json, encoded.value.layers, { expectedHash: encoded.value.hash });
    if (!loaded.ok) throw new Error(`seed ${String(seed)}: ${loaded.reason} ${loaded.detail}`);
    const sheet = scoreMap(loaded.value.map, loaded.value.hash, spec.rules, spec.score);
    const preview = renderPreview(loaded.value.map, options.scale);
    const dir = resolve(options.out, `seed-${String(seed)}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, MAP_JSON_FILE), encoded.value.json);
    writeFileSync(resolve(dir, MAP_LAYERS_FILE), encoded.value.layers);
    writeFileSync(resolve(dir, "preview.png"), encodePng(renderPreview(loaded.value.map, 6)));
    writeFileSync(resolve(dir, "score.json"), `${JSON.stringify({ ...sheet, generatorVersion: GENERATOR_VERSION, stageHashes }, null, 2)}\n`);
    entries.push({ sheet, preview });
  }

  const ranked = rankSheets(entries.map((entry) => entry.sheet));
  const bySeed = new Map<number, SheetEntry>(entries.map((entry) => [entry.sheet.seed, entry]));
  const ordered = ranked.map((sheet) => bySeed.get(sheet.seed) as SheetEntry);
  const valid = ranked.filter((sheet) => sheet.valid).length;
  const title = `${spec.id}  ${String(options.count)} CANDIDATES FROM SEED ${String(options.seed)}  ${String(valid)} VALID  GENERATOR ${String(GENERATOR_VERSION)}`;
  const sheetFile = resolve(options.out, "contact-sheet.png");
  writeFileSync(sheetFile, encodePng(renderContactSheet(title, ordered, Math.min(options.columns, ordered.length))));
  writeFileSync(resolve(options.out, "ranking.json"), `${JSON.stringify({
    mission: spec.id, generatorVersion: GENERATOR_VERSION, stages: GENERATOR_STAGE_NAMES, firstSeed: options.seed, count: options.count,
    valid, ranking: ranked.map((sheet: ScoreSheet, i) => ({ rank: i + 1, seed: sheet.seed, valid: sheet.valid, total: sheet.total, parts: sheet.parts, hash: sheet.hash, problems: sheet.problems.map((p) => p.code) })),
  }, null, 2)}\n`);

  for (const [i, sheet] of ranked.entries()) {
    const verdict = sheet.valid ? "valid " : `FAILED ${sheet.problems.map((p) => p.code).join(", ")}`;
    console.log(`${String(i + 1).padStart(3)}  seed ${String(sheet.seed).padStart(6)}  score ${String(sheet.total).padStart(3)}  hash ${sheet.hash}  ${verdict}`);
  }
  console.log(`${String(valid)} of ${String(options.count)} valid. Contact sheet: ${sheetFile}`);
}

main();
