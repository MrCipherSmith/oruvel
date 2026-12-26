// What belongs to a later mission is fetched when the mission is opened and is no part of the
// first download (D_m2_opens). The first download is chosen by file name, so the build names every
// such file after its mission, `assets/mission<number>...`, and this plugin stops a build in which
// something of a later mission lies in a file with another name. A new level needs nothing here:
// its folder `data/missions/m<number>_<name>` says whose it is.

import type { Plugin } from "vite";

const PREFIX = "assets/mission[0-9]";
/** Files of later missions, as a glob pattern below the build's folder: kept out of the precache. */
export const LATER_MISSION_FILES = `${PREFIX}*`;
/** Whether a file below the build's folder is one of them. */
const outsideFirstDownload = (fileName: string): boolean => new RegExp(`^${PREFIX}`).test(fileName);
/** Their addresses. A hash in the name, so a kept copy is never out of date. */
export const LATER_MISSION_FILE = /\/assets\/mission[0-9]+[A-Za-z0-9_-]*\.(js|bin)$/;

/** The number of the later mission a source file belongs to: by its folder, or as the module that makes its data set. */
export function laterMissionOf(source: string): number | null {
  const found = /\/packages\/content\/(?:data\/missions\/m(\d{2,})_[a-z0-9_]+\/|src\/mission(\d+)\.ts$)/.exec(`/${source.replaceAll("\\", "/").split("?")[0] ?? ""}`);
  const number = Number(found?.[1] ?? found?.[2] ?? 1);
  return number > 1 ? number : null;
}

const named = (mission: number | null, name: string): string => (mission === null || name.startsWith(`mission${String(mission)}`) ? name : `mission${String(mission)}-${name}`);
const firstOf = (sources: readonly string[]): number | null => sources.reduce<number | null>((found, source) => found ?? laterMissionOf(source), null);

/** Names of the build's files, for `build.rollupOptions.output`. */
export const laterMissionNames = {
  assetFileNames: (asset: { readonly originalFileNames: readonly string[] }): string => `assets/${named(firstOf(asset.originalFileNames), "[name]")}-[hash][extname]`,
  // Only a file that is loaded for one mission's module takes the mission's name; whatever else slips into a file is found by the check.
  chunkFileNames: (chunk: { readonly name: string; readonly facadeModuleId?: string | null }): string => `assets/${named(laterMissionOf(chunk.facadeModuleId ?? ""), chunk.name)}-[hash].js`,
};

type BuiltFile =
  | { readonly type: "chunk"; readonly fileName: string; readonly modules: Readonly<Record<string, { readonly renderedLength: number }>> }
  | { readonly type: "asset"; readonly fileName: string; readonly originalFileNames: readonly string[] };

/** What of a later mission lies in the first download. */
export function laterMissionProblems(files: readonly BuiltFile[]): string[] {
  return files.filter(({ fileName }) => !outsideFirstDownload(fileName)).flatMap((file) => {
    const sources = file.type === "asset" ? file.originalFileNames : Object.entries(file.modules).filter(([, { renderedLength }]) => renderedLength > 0).map(([id]) => id);
    // The address of a file is not the file.
    return sources.filter((source) => laterMissionOf(source) !== null && !/\?(?:.*&)?url(?:&|$)/.test(source)).map((source) => `${file.fileName} is part of the first download and holds ${source}`);
  });
}

export function laterMissionsApart(): Plugin {
  return {
    name: "rc-later-missions-apart",
    generateBundle(_options, bundle) {
      const problems = laterMissionProblems(Object.values(bundle));
      if (problems.length > 0) this.error(`later missions in the first download:\n  ${problems.join("\n  ")}`);
    },
  };
}
