import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Repository root, found from this file's place in `tools/shots/src`. */
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const WEB_BUILD_DIR = resolve(REPO_ROOT, "apps/game/dist/web");
export const SPIKE_SCENE_DIR = resolve(REPO_ROOT, "apps/game/public/spike");
export const SHOTS_OUT_DIR = resolve(REPO_ROOT, "shots-out");
