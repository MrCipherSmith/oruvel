import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** All files under `dir` with the given extension, sorted by path. */
export function listFiles(dir: string, extension: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    let names: string[];
    try {
      names = readdirSync(d).sort();
    } catch {
      return;
    }
    for (const name of names) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(extension)) out.push(full);
    }
  };
  walk(dir);
  return out;
}
