// The saves folder on the disk (`SaveFolder` of @rc/save). Only names of the game's own files are
// taken, so nothing outside the folder can be reached. A file is written beside the old one,
// brought onto the disk, and only then put in its place: a machine that stops in the middle
// leaves the old save whole.

import { mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";

import type { FolderAnswer, FolderProblem, SaveFolder } from "@rc/save";

const NAME = /^[a-z0-9][a-z0-9._+~-]{0,250}\.(rcsave|json)$/;
const UNFINISHED = ".tmp";
/** On Windows a virus scanner may hold a fresh file for a moment; the old one cannot be replaced then. */
const RENAME_TRIES = 6;
const RENAME_WAIT_MS = 50;

const codeOf = (error: unknown): string => (typeof error === "object" && error !== null && "code" in error ? String(error.code) : "");

function problemOf(error: unknown): FolderProblem {
  switch (codeOf(error)) {
    case "ENOSPC": case "EDQUOT": return "full";
    case "EACCES": case "EPERM": case "EROFS": return "denied";
    default: return "failed";
  }
}

async function answer<T>(work: () => Promise<T>): Promise<FolderAnswer<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    return { ok: false, problem: problemOf(error), detail: error instanceof Error ? error.message : String(error) };
  }
}

async function replace(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(from, to);
    } catch (error) {
      if (attempt >= RENAME_TRIES || !["EPERM", "EACCES", "EBUSY"].includes(codeOf(error))) throw error;
      await new Promise((done) => setTimeout(done, RENAME_WAIT_MS * attempt));
    }
  }
}

export function diskFolder(path: string): SaveFolder {
  const fileOf = (name: unknown): string => {
    if (typeof name !== "string" || !NAME.test(name)) throw new Error("not a name of a file of the game");
    return join(path, name);
  };
  return {
    list: () => answer(async () => {
      await mkdir(path, { recursive: true });
      const entries = await readdir(path, { withFileTypes: true });
      return entries.filter((entry) => entry.isFile() && NAME.test(entry.name)).map((entry) => entry.name).sort();
    }),
    read: (name) => answer(async () => {
      try {
        return new Uint8Array(await readFile(fileOf(name)));
      } catch (error) {
        if (codeOf(error) === "ENOENT") return null;
        throw error;
      }
    }),
    write: (name, bytes) => answer(async () => {
      const file = fileOf(name);
      if (!(bytes instanceof Uint8Array)) throw new Error("not bytes");
      await mkdir(path, { recursive: true });
      const fresh = file + UNFINISHED;
      try {
        const handle = await open(fresh, "w");
        try {
          await handle.writeFile(bytes);
          await handle.sync();
        } finally {
          await handle.close();
        }
        await replace(fresh, file);
      } catch (error) {
        await rm(fresh, { force: true }).catch(() => undefined);
        throw error;
      }
      return null;
    }),
    remove: (name) => answer(async () => {
      await rm(fileOf(name), { force: true });
      return null;
    }),
  };
}
