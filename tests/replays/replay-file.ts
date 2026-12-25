// How a golden replay is written to its file: one command and one checkpoint per line, so that a
// regenerated file gives a readable diff.
import type { ReplayDoc } from "../../packages/sim-core/src/index";
import { hex } from "../scenarios/dsl";

/** True while `UPDATE_GOLDEN=1 pnpm replay` writes the files anew. */
export const updating = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env["UPDATE_GOLDEN"] === "1";

export function formatReplay(replay: ReplayDoc, note: string): string {
  const lines = [
    "{",
    `  "_note": ${JSON.stringify(note)},`,
    `  "format": ${JSON.stringify(replay.format)},`,
    `  "version": ${String(replay.version)},`,
    `  "contentVersion": ${JSON.stringify(replay.contentVersion)},`,
    `  "mapId": ${JSON.stringify(replay.mapId)},`,
    `  "missionId": ${JSON.stringify(replay.missionId)},`,
    `  "seed": ${String(replay.seed)},`,
    `  "endTick": ${String(replay.endTick)},`,
    `  "finalHash": ${String(replay.finalHash)},`,
    `  "finalHashHex": ${JSON.stringify(hex(replay.finalHash))},`,
    "  \"checkpoints\": [",
    replay.checkpoints.map((c) => `    ${JSON.stringify(c)}`).join(",\n"),
    "  ],",
    "  \"commands\": [",
    replay.commands.map((c) => `    ${JSON.stringify(c)}`).join(",\n"),
    "  ]",
    "}",
    "",
  ];
  return lines.join("\n");
}
