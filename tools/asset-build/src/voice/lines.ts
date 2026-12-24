// The voiced lines as the masters' folders list them: `assets/src/voice/<language>/` holds one
// `<mission>-lines.json` per mission (id, file name, kind, text, expected length) and the
// masters in `<mission>/`. A new language is a new folder with the same layout; nothing in
// the code names a language.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** Repository paths, forward slashes. */
export const VOICE_SOURCE_DIR = "assets/src/voice";
export const SHIPPED_ROOT = "apps/game/public";
export const SHIPPED_VOICE_DIR = "voice";
export const VOICE_FILES_JSON = "packages/content/data/voice-files.json";

/** Sound files a master folder may hold (README of the masters). */
export const MASTER_EXTENSIONS = [".wav", ".flac", ".mp3"] as const;

export interface VoiceSourceLine {
  readonly id: string;
  readonly language: string;
  /** The file name of the list this line came from, for messages. */
  readonly list: string;
  readonly kind: string;
  /** The words, exactly as the player reads them. */
  readonly text: string;
  /** Repository path of the master. */
  readonly master: string;
  /** The length the reading guide expects, in seconds. */
  readonly secondsMin: number;
  readonly secondsMax: number;
}

export interface VoiceSources {
  readonly lines: readonly VoiceSourceLine[];
  /** Repository paths of the master folders that were read. */
  readonly folders: readonly string[];
  readonly errors: readonly string[];
}

export const sha256 = (bytes: Uint8Array | string): string => createHash("sha256").update(bytes).digest("hex");

/** The shipped file of a line: `voice/<language>/<line id>.<language>.m4a`. */
export const shippedPathOf = (id: string, language: string): string => `${SHIPPED_VOICE_DIR}/${language}/${id}.${language}.m4a`;

const names = (dir: string): string[] => {
  try {
    return readdirSync(dir).sort();
  } catch {
    return [];
  }
};

export function readVoiceSources(root: string): VoiceSources {
  const lines: VoiceSourceLine[] = [];
  const folders: string[] = [];
  const errors: string[] = [];
  const base = join(root, VOICE_SOURCE_DIR);
  for (const language of names(base)) {
    if (!/^[a-z]{2}$/.test(language) || !statSync(join(base, language)).isDirectory()) continue;
    for (const list of names(join(base, language)).filter((name) => name.endsWith("-lines.json"))) {
      const where = `${VOICE_SOURCE_DIR}/${language}/${list}`;
      const mission = list.slice(0, -"-lines.json".length);
      let doc: { language?: unknown; lines?: unknown };
      try {
        doc = JSON.parse(readFileSync(join(base, language, list), "utf8")) as typeof doc;
      } catch {
        errors.push(`${where}: not valid JSON`);
        continue;
      }
      if (doc.language !== language) errors.push(`${where}: says language "${String(doc.language)}" in the folder of "${language}"`);
      if (!Array.isArray(doc.lines)) {
        errors.push(`${where}: no list of lines`);
        continue;
      }
      folders.push(`${VOICE_SOURCE_DIR}/${language}/${mission}`);
      for (const entry of doc.lines as Record<string, unknown>[]) {
        const { id, file, kind, text, seconds } = entry;
        const range = typeof seconds === "string" ? /^(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)$/.exec(seconds) : null;
        if (typeof id !== "string" || typeof file !== "string" || typeof text !== "string" || range === null) {
          errors.push(`${where}: a line without id, file, text or a length such as "5–7" (${String(id)})`);
          continue;
        }
        if (!id.startsWith(`${mission}.`)) errors.push(`${where}: line "${id}" does not belong to ${mission}`);
        if (!MASTER_EXTENSIONS.some((extension) => file === `${id}.${language}${extension}`)) errors.push(`${where}: the file of "${id}" must be named ${id}.${language}.wav (or .flac, .mp3), not ${file}`);
        if (lines.some((line) => line.id === id && line.language === language)) errors.push(`${where}: line "${id}" is listed twice`);
        lines.push({
          id, language, list: where, kind: typeof kind === "string" ? kind : "", text,
          master: `${VOICE_SOURCE_DIR}/${language}/${mission}/${file}`, secondsMin: Number(range[1]), secondsMax: Number(range[2]),
        });
      }
    }
  }
  return { lines, folders, errors };
}

/** The hash the render log of a master folder gives for a file, or null when it gives none. */
export function renderLogHashes(root: string, folder: string): ReadonlyMap<string, string> {
  const found = new Map<string, string>();
  const file = join(root, folder, "render-log.json");
  if (!existsSync(file)) return found;
  try {
    const log = JSON.parse(readFileSync(file, "utf8")) as { files?: { file?: unknown; sha256?: unknown }[] };
    for (const entry of log.files ?? []) {
      if (typeof entry.file === "string" && typeof entry.sha256 === "string") found.set(entry.file, entry.sha256);
    }
  } catch {
    // An unreadable log is reported by the check as "no hash".
  }
  return found;
}

/** Sound files in a master folder, by name. */
export function masterFilesIn(root: string, folder: string): string[] {
  return names(join(root, folder)).filter((name) => MASTER_EXTENSIONS.some((extension) => name.endsWith(extension)));
}

/** Every file below the shipped voice folder, as paths below the site's root. */
export function shippedVoiceFiles(root: string): string[] {
  const out: string[] = [];
  const base = join(root, SHIPPED_ROOT, SHIPPED_VOICE_DIR);
  for (const language of names(base)) {
    const dir = join(base, language);
    if (!statSync(dir).isDirectory()) {
      out.push(`${SHIPPED_VOICE_DIR}/${language}`);
      continue;
    }
    for (const name of names(dir)) out.push(`${SHIPPED_VOICE_DIR}/${language}/${name}`);
  }
  return out;
}
