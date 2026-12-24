// The session folder: `session.md` (a line per step, screenshot, error), numbered PNG files
// and `session.json`. The functions at the top are pure; `Recorder` writes. Several
// processes may write to one folder (the open browser and the step scripts), so every write
// is one append and the next number is read from the folder.

import { appendFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

/** A name that is safe in a file name: lower-case letters (Latin or Cyrillic), digits and dashes. */
export function slug(name: string): string {
  const cleaned = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return cleaned === "" ? "untitled" : cleaned;
}

/** The next number for a file "NN-name.<extension>" among the files already there. */
export function nextNumber(files: readonly string[], extension: string): number {
  let last = 0;
  for (const file of files) {
    const match = /^(\d+)-.*\.([a-z]+)$/.exec(file);
    if (match && match[2] === extension) last = Math.max(last, Number(match[1]));
  }
  return last + 1;
}

export const numbered = (n: number, name: string, extension: string): string => `${String(n).padStart(3, "0")}-${slug(name)}.${extension}`;

/** `name`, or `name-2`, `name-3` … when taken. */
export function freeName(name: string, taken: readonly string[]): string {
  let candidate = name;
  for (let n = 2; taken.includes(candidate); n++) candidate = `${name}-${String(n)}`;
  return candidate;
}

/** One line of text for a markdown list: no line breaks, limited length. */
export function oneLine(text: string, limit = 400): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat;
}

export type ProblemKind = "console" | "exception" | "request" | "http" | "crash";

/** Counts problems and says which to write: the first three of the same text, so that an error in every frame cannot flood the log. */
export class ProblemCounter {
  private readonly counts = new Map<string, number>();

  /** Returns the log text, or null when this one is only counted. */
  add(kind: ProblemKind, text: string): string | null {
    const key = `${kind}: ${oneLine(text)}`;
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    if (count > 3) return null;
    return count === 3 ? `${key} (third time; further repeats are only counted)` : key;
  }

  summary(): string[] {
    return [...this.counts].map(([key, count]) => `${String(count)}x ${key}`);
  }
}

const tickMark = (tick: number | null): string => `[tick ${tick === null ? "?" : String(tick)}]`;
export const stepLine = (tick: number | null, text: string): string => `- ${tickMark(tick)} ${oneLine(text)}\n`;
export const problemLine = (text: string): string => `- **ERROR** ${text}\n`;
export const shotLines = (tick: number | null, file: string, caption: string): string =>
  `\n![${oneLine(caption).replace(/[[\]]/g, "")}](${encodeURI(file)})\n\n*${file}* ${tickMark(tick)} ${oneLine(caption)}\n\n`;

export class Recorder {
  readonly log: string;

  constructor(readonly folder: string) {
    mkdirSync(folder, { recursive: true });
    this.log = resolve(folder, "session.md");
  }

  start(title: string, rows: readonly (readonly [string, string])[]): void {
    const table = rows.map(([name, value]) => `- ${name}: ${value}\n`).join("");
    if (!existsSync(this.log)) writeFileSync(this.log, `# Session: ${title}\n\n${table}\n## Log\n\n`);
  }

  append(text: string): void {
    appendFileSync(this.log, text);
  }

  /** Reserves the next numbered file name in the folder. */
  nextFile(name: string, extension: string): string {
    return numbered(nextNumber(readdirSync(this.folder), extension), name, extension);
  }
}
