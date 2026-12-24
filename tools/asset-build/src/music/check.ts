// The check of the music files (`pnpm music:check`, and a test of `pnpm check`). It needs no
// encoder: it reads the tunables, the masters, the shipped files and the list of what was
// shipped (`packages/content/data/music-files.json`), and compares hashes. It fails when a
// piece has no master or no shipped file, when a shipped file was made from another master
// or with other settings, when it is not the file the list describes, carries tags, or ships
// without being listed.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import type { MusicDef, MusicFilesDef } from "@rc/content";

import { tagBytes } from "../voice/check.js";
import { SHIPPED_ROOT, sha256 } from "../voice/lines.js";

export const MUSIC_FILES_JSON = "packages/content/data/music-files.json";
export const MUSIC_MASTERS = "assets/src/music";
const RUN = "run `pnpm music:encode`";

/** The same value with its keys in order, so that the hash does not depend on how the file is laid out. */
const sorted = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(sorted)
  : typeof value === "object" && value !== null ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, held]) => [key, sorted(held)]))
  : value;

/** The hash of everything that shapes a shipped file: the encode settings and the pieces. */
export const musicSettingsHash = (music: MusicDef): string => sha256(JSON.stringify(sorted({ encode: music.encode, pieces: music.pieces })));

const filesIn = (folder: string): string[] => (existsSync(folder) ? readdirSync(folder).filter((name) => !name.startsWith(".")).sort() : []);

export const shippedMusicFiles = (root: string): string[] => filesIn(join(root, SHIPPED_ROOT, "music")).map((name) => `music/${name}`);

export function checkMusic(root: string, music: MusicDef, files: MusicFilesDef): string[] {
  const errors: string[] = [];
  if (files.settingsSha256 !== musicSettingsHash(music)) errors.push(`${MUSIC_FILES_JSON}: the files were made with other settings than packages/content/data/music.json gives now; ${RUN}`);
  const masters = new Set(music.pieces.map((piece) => piece.master));
  for (const name of filesIn(join(root, MUSIC_MASTERS))) {
    if (!masters.has(`${MUSIC_MASTERS}/${name}`)) errors.push(`${MUSIC_MASTERS}/${name}: a master no piece names`);
  }
  for (const piece of music.pieces) {
    const master = join(root, piece.master);
    if (!existsSync(master)) {
      errors.push(`${piece.master}: the master of "${piece.id}" is missing`);
      continue;
    }
    const entry = files.files.find((file) => file.piece === piece.id);
    if (entry === undefined) errors.push(`"${piece.id}" has no shipped file; ${RUN}`);
    else if (entry.masterSha256 !== sha256(new Uint8Array(readFileSync(master)))) errors.push(`${entry.file}: made from another master than ${piece.master} is now; ${RUN}`);
  }
  for (const entry of files.files) {
    if (!music.pieces.some((piece) => piece.id === entry.piece)) errors.push(`${MUSIC_FILES_JSON}: "${entry.piece}" is listed and is no piece of music.json`);
    const file = join(root, SHIPPED_ROOT, entry.file);
    if (!existsSync(file)) {
      errors.push(`${SHIPPED_ROOT}/${entry.file}: listed and missing`);
      continue;
    }
    const bytes = new Uint8Array(readFileSync(file));
    if (bytes.length !== entry.bytes || sha256(bytes) !== entry.sha256) errors.push(`${SHIPPED_ROOT}/${entry.file}: not the file ${MUSIC_FILES_JSON} describes`);
    if (tagBytes(bytes) > 0) errors.push(`${SHIPPED_ROOT}/${entry.file}: carries tags`);
  }
  const known = new Set(files.files.map((entry) => entry.file));
  for (const file of shippedMusicFiles(root)) if (!known.has(file)) errors.push(`${SHIPPED_ROOT}/${file}: ships, and ${MUSIC_FILES_JSON} does not list it`);
  return errors;
}

export function formatMusicCheck(files: MusicFilesDef, errors: readonly string[]): string {
  const bytes = files.files.reduce((sum, file) => sum + file.bytes, 0);
  return [...errors.map((error) => `FAIL ${error}`), `music check: ${String(files.files.length)} shipped files, ${String(bytes)} bytes, ${String(errors.length)} errors`].join("\n");
}
