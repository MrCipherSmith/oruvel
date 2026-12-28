// What belongs to a later mission is fetched when the mission is opened and is no part of the
// first download (D_m2_opens). The first download is chosen by file name, so the build names every
// such file after its mission, `assets/mission<number>...`, and this plugin stops a build in which
// something of a later mission lies in a file with another name. A new level needs nothing here:
// its folder `data/missions/m<number>_<name>` says whose it is, and a document outside the folders
// belongs to the first mission whose module `src/mission<number>.ts` imports it. A set that several later missions
// share has a module of its own (SHARED_SETS) and takes the number of the first that has it.

import type { Plugin } from "vite";

const PREFIX = "assets/mission[0-9]";
/** Files of later missions, as a glob pattern below the build's folder: kept out of the precache. */
export const LATER_MISSION_FILES = `${PREFIX}*`;
/** Whether a file below the build's folder is one of them. */
const outsideFirstDownload = (fileName: string): boolean => new RegExp(`^${PREFIX}`).test(fileName);
/** Their addresses. A hash in the name, so a kept copy is never out of date. */
export const LATER_MISSION_FILE = /\/assets\/mission[0-9]+[A-Za-z0-9_-]*\.(js|bin)$/;

/** Modules of `packages/content/src` that later missions share, with the first mission that has them. The Keepers (D_keepers_page) and great works (D_works) come with mission 3, partner towns and requests (D_trade_pages) Dovar (D_dovar_and_great_feasts) and the footbridge (D_footbridge) with mission 4, Nehiru (D_nehiru) with mission 5. */
const SHARED_SETS: Readonly<Record<string, number>> = { keepersSet: 3, worksSet: 3, routesSet: 4, dovarSet: 4, bridgeSet: 4, nehiruSet: 5 };

/** The number of the later mission a source file belongs to: by its folder, or as the module that makes its data set. */
export function laterMissionOf(source: string): number | null {
  const found = /\/packages\/content\/(?:data\/missions\/m(\d{2,})_[a-z0-9_]+\/|src\/(?:mission(\d+)|([A-Za-z]+))\.ts$)/.exec(`/${source.replaceAll("\\", "/").split("?")[0] ?? ""}`);
  const number = Number(found?.[1] ?? found?.[2] ?? SHARED_SETS[found?.[3] ?? ""] ?? 1);
  return number > 1 ? number : null;
}

const DOCUMENT = /\/packages\/content\/(?:data|text)\//;

const named = (mission: number | null, name: string): string => (mission === null || name.startsWith(`mission${String(mission)}`) ? name : `mission${String(mission)}-${name}`);
const firstOf = (sources: readonly string[]): number | null => sources.reduce<number | null>((found, source) => found ?? laterMissionOf(source), null);

/** The first of the later missions that share a file, or null when it holds a module that is not theirs. A file's modules are wanted by the same pages, so one that is a later mission's speaks for the documents beside it. */
const sharedBy = (modules: readonly string[]): number | null => {
  const theirs = modules.map(laterMissionOf).filter((mission) => mission !== null);
  return theirs.length > 0 && modules.every((source) => laterMissionOf(source) !== null || DOCUMENT.test(source)) ? Math.min(...theirs) : null;
};

/** Names of the build's files, for `build.rollupOptions.output`. */
export const laterMissionNames = {
  assetFileNames: (asset: { readonly originalFileNames: readonly string[] }): string => `assets/${named(firstOf(asset.originalFileNames), "[name]")}-[hash][extname]`,
  // Only a file that is loaded for one mission's module takes the mission's name, and one that the bundler makes of what later
  // missions share, which stands for no module of its own; whatever else slips into a file is found by the check.
  chunkFileNames: (chunk: { readonly name: string; readonly facadeModuleId?: string | null; readonly moduleIds?: readonly string[] }): string =>
    `assets/${named(chunk.facadeModuleId == null ? sharedBy(chunk.moduleIds ?? []) : laterMissionOf(chunk.facadeModuleId), chunk.name)}-[hash].js`,
};

type BuiltFile =
  | { readonly type: "chunk"; readonly fileName: string; readonly modules: Readonly<Record<string, { readonly renderedLength: number }>> }
  | { readonly type: "asset"; readonly fileName: string; readonly originalFileNames: readonly string[] };

const BASE_SET = /\/packages\/content\/src\/base\.ts$/;

/**
 * The documents outside the missions' folders that are a later mission's, with its number: what the
 * module of its data set imports and data set 1 does not. `importsOf` gives the imports of a module.
 */
export function laterDocuments(modules: readonly string[], importsOf: (id: string) => readonly string[]): ReadonlyMap<string, number> {
  const first = new Set(modules.filter((id) => BASE_SET.test(id)).flatMap(importsOf));
  const found = new Map<string, number>();
  for (const id of modules) {
    const mission = laterMissionOf(id);
    if (mission === null) continue;
    for (const source of importsOf(id)) if (DOCUMENT.test(source) && !first.has(source)) found.set(source, Math.min(mission, found.get(source) ?? mission));
  }
  return found;
}

/** What of a later mission lies in the first download. */
export function laterMissionProblems(files: readonly BuiltFile[], documents: ReadonlyMap<string, number> = new Map()): string[] {
  return files.filter(({ fileName }) => !outsideFirstDownload(fileName)).flatMap((file) => {
    const sources = file.type === "asset" ? file.originalFileNames : Object.entries(file.modules).filter(([, { renderedLength }]) => renderedLength > 0).map(([id]) => id);
    // The address of a file is not the file.
    return sources.filter((source) => (laterMissionOf(source) !== null || documents.has(source)) && !/\?(?:.*&)?url(?:&|$)/.test(source)).map((source) => `${file.fileName} is part of the first download and holds ${source}`);
  });
}

export function laterMissionsApart(): Plugin {
  return {
    name: "rc-later-missions-apart",
    generateBundle(_options, bundle) {
      const documents = laterDocuments([...this.getModuleIds()], (id) => this.getModuleInfo(id)?.importedIds ?? []);
      const problems = laterMissionProblems(Object.values(bundle), documents);
      if (problems.length > 0) this.error(`later missions in the first download:\n  ${problems.join("\n  ")}`);
    },
  };
}
