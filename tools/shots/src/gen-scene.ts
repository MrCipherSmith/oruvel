// Writes the engine-neutral S1 scene descriptions (M0-17):
//   apps/game/public/spike/base.json    1,000 buildings of 20 meshes, 300 walkers
//   apps/game/public/spike/stress.json  2,000 buildings, 600 walkers
// `--check` regenerates in memory and fails if a file on disk differs (determinism check).

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { BASE_SCENE, STRESS_SCENE, generateSpikeScene, serializeSpikeScene } from "@rc/render-babylon/spike-scene";

import { parseArgs } from "./args.js";
import { SPIKE_SCENE_DIR } from "./paths.js";

const args = parseArgs(process.argv.slice(2));
const check = args.has("check");
mkdirSync(SPIKE_SCENE_DIR, { recursive: true });
let failed = false;
for (const options of [BASE_SCENE, STRESS_SCENE]) {
  const scene = generateSpikeScene(options);
  const text = serializeSpikeScene(scene);
  const file = resolve(SPIKE_SCENE_DIR, `${options.name}.json`);
  const triangles = scene.buildingMeshes.map((mesh) => mesh.triangles);
  const summary =
    `${options.name}: ${scene.buildings.count} buildings of ${scene.buildingMeshes.length} meshes ` +
    `(${Math.min(...triangles)}-${Math.max(...triangles)} triangles), ${scene.walkers.count} walkers on ` +
    `${scene.walkers.paths.length} paths, ${scene.terrain.size}x${scene.terrain.size} terrain, ${(text.length / 1024).toFixed(0)} KiB`;
  if (check) {
    const same = readFileSync(file, "utf8") === text;
    console.log(`${same ? "ok      " : "DIFFERS "} ${summary}`);
    failed ||= !same;
  } else {
    writeFileSync(file, text);
    console.log(`wrote ${file}\n  ${summary}`);
  }
}
if (failed) {
  process.exitCode = 1;
}
