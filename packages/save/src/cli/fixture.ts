// `pnpm --filter @rc/save fixture [name] [--from <file.rcsave>] [--to <folder>]`
//
// Writes `v<save version>-<name>.rcsave` into packages/save/fixtures: a save of the
// scripted city by the current build or, with `--from`, a copy of an exported save (such as
// the one kept at an internal milestone). Either is first checked as the fixture test does,
// and a save with the developer mark is refused. An existing fixture is never written over.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBaseContent } from "@rc/content";
import { detectCompression } from "../compression";
import { sealEnvelope } from "../envelope";
import { SAVE_FILE_EXTENSION, envelopeToFile } from "../file";
import { FIXTURE_TICKS, checkFixture, contentOfFile } from "../fixtures/check";
import { scriptedCity, scriptedStamp } from "../fixtures/city";
import type { SaveResult } from "../result";

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function must<T>(result: SaveResult<T>, what: string): T {
  if (!result.ok) throw new Error(`${what}: ${result.reason} (${result.detail})`);
  return result.value;
}

async function main(argv: readonly string[]): Promise<void> {
  let name = "scripted-city";
  let from: string | null = null;
  let folder = resolve(PACKAGE_ROOT, "fixtures");
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === "--") continue;
    if (arg === "--from" || arg === "--to") {
      const value = argv[++i];
      if (value === undefined) throw new Error(`${arg} needs a path`);
      if (arg === "--from") from = resolve(value);
      else folder = resolve(value);
    } else if (/^[a-z0-9][a-z0-9-]*$/.test(arg)) name = arg;
    else throw new Error(`"${arg}" is not a fixture name (lower-case letters, digits, "-")`);
  }
  const compression = detectCompression();
  let bytes: Uint8Array;
  if (from === null) {
    const sim = scriptedCity(loadBaseContent());
    const envelope = must(await sealEnvelope(sim.serialize(), scriptedStamp(sim), { compression }), "sealing the city");
    bytes = must(envelopeToFile(envelope), "writing the file");
  } else {
    bytes = new Uint8Array(readFileSync(from));
  }
  const content = must(await contentOfFile(bytes, compression), "this save cannot be a fixture");
  const report = must(await checkFixture(bytes, content, compression), "this save cannot be a fixture");
  const target = resolve(folder, `v${String(report.header.saveVersion)}-${name}${SAVE_FILE_EXTENSION}`);
  if (existsSync(target)) throw new Error(`${target} exists; a fixture is never written over, choose another name`);
  writeFileSync(target, bytes, { flag: "wx" });
  console.log(`${target}: save version ${String(report.header.saveVersion)}, tick ${String(report.header.tick)}, ${String(bytes.byteLength)} bytes; loaded and ran ${String(FIXTURE_TICKS)} ticks`);
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
