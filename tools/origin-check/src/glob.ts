// A small glob matcher for origin-log paths: `**` spans directories, `*` and `?` stay inside
// one path segment. Paths are repository-relative with forward slashes.

export function hasWildcard(pattern: string): boolean {
  return /[*?]/.test(pattern);
}

export function globToRegExp(pattern: string): RegExp {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i] ?? "";
    if (ch === "*") {
      if (pattern[i + 1] === "*") {
        if (pattern[i + 2] === "/") {
          out += "(?:.*/)?";
          i += 2;
        } else {
          out += ".*";
          i += 1;
        }
      } else {
        out += "[^/]*";
      }
    } else if (ch === "?") {
      out += "[^/]";
    } else {
      out += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${out}$`);
}

export function matchesGlob(pattern: string, path: string): boolean {
  return globToRegExp(pattern).test(path);
}

/** The directory part of a pattern before its first wildcard ("" for the root). */
export function staticPrefix(pattern: string): string {
  const firstWildcard = pattern.search(/[*?]/);
  const fixed = firstWildcard === -1 ? pattern : pattern.slice(0, firstWildcard);
  const slash = fixed.lastIndexOf("/");
  return slash === -1 ? "" : fixed.slice(0, slash);
}
