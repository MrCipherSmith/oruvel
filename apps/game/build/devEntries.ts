// The dev entries of the page (`src/pageMode.ts`: the game view without the shell, the save
// panel, the render spike) stay in the build, because the browser checks and the measurements on
// a real device run on the very build that players get. A player does not pay for them: their
// code is in files of its own, and neither those nor the spike's scenes are part of the first
// download. This plugin stops a build in which that is no longer so.

import type { Plugin } from "vite";

/** The modules `src/main.ts` loads for a dev entry only. */
const ENTRIES = ["devGame", "savePanel", "spikePage"] as const;

/** What they alone need, as glob patterns below the build's folder: kept out of the precache. */
export const DEV_FILES: readonly string[] = [...ENTRIES.map((name) => `assets/${name}-*.js`), "spike/**"];

/** Modules that no player's page may load: the entries, what only they use, and the interface's samples. */
const DEV_MODULE = new RegExp([
  "/apps/game/src/(devGame|devCity|savePanel|spikePage|stagedTroubles|overlay)\\.ts$",
  "/packages/render-babylon/src/spike/(spikeEntry|spikeView|kitShowcase|measure)\\.ts$",
  "/packages/map-tools/src/generator/",
  "/packages/ui/src/mock/",
].join("|"));

interface BuiltChunk {
  readonly fileName: string;
  /** By module id; a module of which nothing is left has the length 0. */
  readonly modules: Readonly<Record<string, { readonly renderedLength: number }>>;
}

/** What is wrong with a bundle: a module of the dev entries in a file that players download, or an entry without a file of its own. */
export function devEntryProblems(chunks: readonly BuiltChunk[]): string[] {
  const own = (fileName: string): boolean => ENTRIES.some((name) => fileName.startsWith(`assets/${name}-`));
  const problems = chunks.filter(({ fileName }) => !own(fileName)).flatMap(({ fileName, modules }) => (
    Object.entries(modules).filter(([id, { renderedLength }]) => renderedLength > 0 && DEV_MODULE.test(id.replaceAll("\\", "/"))).map(([id]) => `${fileName} is part of the first download and holds ${id}`)));
  for (const name of ENTRIES) if (!chunks.some(({ fileName }) => fileName.startsWith(`assets/${name}-`))) problems.push(`the dev entry ${name} has no file of its own`);
  return problems;
}

export function devEntriesApart(): Plugin {
  return {
    name: "rc-dev-entries-apart",
    generateBundle(_options, bundle) {
      const problems = devEntryProblems(Object.values(bundle).filter((item) => item.type === "chunk"));
      if (problems.length > 0) this.error(`dev entries in the page players get:\n  ${problems.join("\n  ")}`);
    },
  };
}
