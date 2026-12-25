// The guard that `pnpm build` runs over the finished bundle (build/devEntries.ts).
import { describe, expect, it } from "vitest";

import { devEntryProblems } from "../build/devEntries";

const src = (name: string): string => `/anywhere/apps/game/src/${name}.ts`;
const holds = (...ids: string[]): Record<string, { renderedLength: number }> => Object.fromEntries(ids.map((id) => [id, { renderedLength: 100 }]));
const good = [
  { fileName: "assets/index-1.js", modules: holds(src("main"), src("pageMode")) },
  { fileName: "assets/start-1.js", modules: holds(src("start")) },
  { fileName: "assets/devGame-1.js", modules: holds(src("devGame"), src("stagedTroubles")) },
  { fileName: "assets/savePanel-1.js", modules: holds(src("savePanel"), src("devCity")) },
  { fileName: "assets/spikePage-1.js", modules: holds(src("spikePage")) },
];

describe("the dev entries in a build", () => {
  it("lie in files of their own", () => {
    expect(devEntryProblems(good)).toEqual([]);
  });

  it("may be named in it when nothing of them is left", () => {
    expect(devEntryProblems([...good, { fileName: "assets/ui-1.js", modules: { "/anywhere/packages/ui/src/mock/mockTown.ts": { renderedLength: 0 } } }])).toEqual([]);
  });

  it("stop it when their code, or a sample of the interface, slips into the game's", () => {
    expect(devEntryProblems([...good, { fileName: "assets/game-1.js", modules: holds(src("game"), src("devCity"), "/anywhere/packages/ui/src/mock/mockTown.ts") }])).toHaveLength(2);
    expect(devEntryProblems([{ fileName: "assets/index-1.js", modules: Object.assign({}, ...good.map((chunk) => chunk.modules)) as (typeof good)[number]["modules"] }]).length).toBeGreaterThan(3);
  });
});
