// Reads a mission's frozen map and build plan from the content package's data folder and
// joins them with the compiled content. The only file of this package, apart from the
// command-line tools, that touches the disk.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContentFor } from "@rc/content";
import type { MissionSpec } from "@rc/content";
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

export async function loadWorld(missionId: string = DEFAULT_MISSION): Promise<World> {
  if (!/^[a-z0-9_]+$/.test(missionId)) throw new Error(`"${missionId}" is not a mission id`);
  const folder = resolve(REPO_ROOT, "packages/content/data/missions", missionId);
  const content = await loadContentFor(missionId);
  const whole = content.missions.find((m) => m.id === missionId);
  if (whole === undefined) throw new Error(`no mission "${missionId}" in the content`);
  // The core does not know the strand goal of mission 2 yet and refuses the mission with it. The
  // line that builds the strands (docs/planning/m2-build-plan.md, line 3) removes this cut.
  const mission: MissionSpec = { ...whole, goals: whole.goals.filter((goal) => goal.kind !== "strand") };
  const decoded = decodeMap(readFileSync(resolve(folder, "map.json"), "utf8"), new Uint8Array(readFileSync(resolve(folder, "layers.bin"))));
  if (!decoded.ok) throw new Error(`${decoded.reason}: ${decoded.detail}`);
  const joined = joinMapForSim(content, decoded.value, mission);
  if (!joined.ok) throw new Error(`${joined.reason}: ${joined.detail}`);
  const plan = parsePlan(JSON.parse(readFileSync(resolve(folder, PLAN_FILE), "utf8")));
  if (plan.mission !== missionId) throw new Error(`the plan is for "${plan.mission}", not for "${missionId}"`);
  return { start: joined.value, plan };
}
