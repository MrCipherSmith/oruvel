// A draft as the scripted settler and the tests take it: compiled content, frozen map, build plan.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { decodeMap, joinMapForSim } from "@rc/map-tools";
import { parsePlan } from "@rc/settler";
import type { World } from "@rc/settler";
import { contentOf } from "./draft";
import type { Draft } from "./draft";

/** False until the draft's map is frozen: then only the data can be checked. */
export const hasMap = (draft: Draft): boolean => existsSync(resolve(draft.folder, "map.json"));

export function worldOf(draft: Draft): World {
  if (!hasMap(draft)) throw new Error(`${draft.id} has no map yet: freeze one into its folder (tools/drafts/README.md)`);
  const content = contentOf(draft);
  const mission = content.missions[0];
  if (mission === undefined) throw new Error("the draft's content has no mission");
  const decoded = decodeMap(readFileSync(resolve(draft.folder, "map.json"), "utf8"), new Uint8Array(readFileSync(resolve(draft.folder, "layers.bin"))));
  if (!decoded.ok) throw new Error(`${decoded.reason}: ${decoded.detail}`);
  const joined = joinMapForSim(content, decoded.value, mission);
  if (!joined.ok) throw new Error(`${joined.reason}: ${joined.detail}`);
  return { start: joined.value, plan: parsePlan(JSON.parse(readFileSync(resolve(draft.folder, "settler-plan.json"), "utf8"))) };
}
