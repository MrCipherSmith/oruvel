// `pnpm --filter @rc/map-tools show -- --map <folder> --out <file.png> [--scale 8]`
//
// Draws one stored map (a folder with `map.json` and `layers.bin`) as a sheet with a legend.
// Both paths are taken from the repository root. The map is read through the codec, so a
// damaged or altered map is refused; nothing but the picture is written.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeMap } from "../codec";
import { MAP_JSON_FILE, MAP_LAYERS_FILE } from "../model";
import { renderMapSheet } from "./map-sheet";
import { encodePng } from "./png";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");

function main(): void {
  const argv = process.argv.slice(2);
  let folder = "";
  let out = "";
  let scale = 8;
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--") continue;
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`${String(flag)} needs a value`);
    if (flag === "--map") folder = resolve(REPO_ROOT, value);
    else if (flag === "--out") out = resolve(REPO_ROOT, value);
    else if (flag === "--scale") scale = Number(value);
    else throw new Error(`unknown option ${String(flag)}`);
    i++;
  }
  if (folder === "" || out === "") throw new Error("--map and --out are needed");
  if (!Number.isSafeInteger(scale) || scale < 4 || scale > 32) throw new Error("--scale must be a whole number from 4 to 32");
  const decoded = decodeMap(readFileSync(resolve(folder, MAP_JSON_FILE), "utf8"), new Uint8Array(readFileSync(resolve(folder, MAP_LAYERS_FILE))));
  if (!decoded.ok) throw new Error(`${decoded.reason}: ${decoded.detail}`);
  const sheet = renderMapSheet(decoded.value.map, decoded.value.hash, scale);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, encodePng(sheet));
  console.log(`map "${decoded.value.map.id}" hash ${decoded.value.hash}: ${String(sheet.width)}x${String(sheet.height)} px written to ${out}`);
}

main();
