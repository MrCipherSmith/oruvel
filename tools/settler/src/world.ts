// Reads a mission's frozen map and build plan from the content package's data folder and
// joins them with the compiled content. The only file of this package, apart from the
// command-line tools, that touches the disk.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContentFor } from "@rc/content";
import { decodeMap, joinMapForSim } from "@rc/map-tools";
import type { SimStart } from "@rc/map-tools";
import { parsePlan } from "./plan";
import type { SettlerPlan } from "./plan";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const DEFAULT_MISSION = "m01_first_furrow";
export const PLAN_FILE = "settler-plan.json";

export interface World {
  readonly start: SimStart;
  readonly plan: SettlerPlan;
}

const MISSIONS = resolve(REPO_ROOT, "packages/content/data/missions");

/** Every mission the settler has a plan for, in the order of their ids: a new one joins the checks with its plan. */
export function plannedMissions(): string[] {
  return readdirSync(MISSIONS).filter((id) => existsSync(resolve(MISSIONS, id, PLAN_FILE))).sort();
}

export async function loadWorld(missionId: string = DEFAULT_MISSION): Promise<World> {
  if (!/^[a-z0-9_]+$/.test(missionId)) throw new Error(`"${missionId}" is not a mission id`);
  const folder = resolve(MISSIONS, missionId);
  const content = await loadContentFor(missionId);
  const mission = content.missions.find((m) => m.id === missionId);
  if (mission === undefined) throw new Error(`no mission "${missionId}" in the content`);
  const decoded = decodeMap(readFileSync(resolve(folder, "map.json"), "utf8"), new Uint8Array(readFileSync(resolve(folder, "layers.bin"))));
  if (!decoded.ok) throw new Error(`${decoded.reason}: ${decoded.detail}`);
  const joined = joinMapForSim(content, decoded.value, mission);
  if (!joined.ok) throw new Error(`${joined.reason}: ${joined.detail}`);
  const plan = parsePlan(JSON.parse(readFileSync(resolve(folder, PLAN_FILE), "utf8")));
  if (plan.mission !== missionId) throw new Error(`the plan is for "${plan.mission}", not for "${missionId}"`);
  return { start: joined.value, plan };
}
