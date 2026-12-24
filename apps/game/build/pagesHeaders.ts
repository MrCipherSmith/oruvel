// Reads a Cloudflare Pages `_headers` file and answers "which headers does this path get?"
// (INF-M10). `vite preview` uses it so that the local preview sends the same response
// headers as the deployed site will, and the S3 harness can check them without a deploy.
//
// Only the part of the format that `public/_headers` uses is supported: a path line at the
// start of a line, indented `Name: value` lines below it, `#` comments, and `*` in a path
// standing for any run of characters. When several rules match a path their headers are
// joined; a later rule replaces an earlier one that sets the same header. (Cloudflare joins
// repeated headers with a comma instead; `public/_headers` never sets one header twice for
// the same path, so the difference does not show.)

export interface HeaderRule {
  readonly pattern: string;
  readonly headers: readonly (readonly [name: string, value: string])[];
}

export function parseHeadersFile(text: string): HeaderRule[] {
  const rules: { pattern: string; headers: [string, string][] }[] = [];
  let current: { pattern: string; headers: [string, string][] } | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (line.trim() === "" || line.trimStart().startsWith("#")) {
      continue;
    }
    if (!/^\s/.test(line)) {
      current = { pattern: line.trim(), headers: [] };
      rules.push(current);
      continue;
    }
    const colon = line.indexOf(":");
    if (current === null || colon < 0) {
      throw new Error(`_headers: cannot read the line "${line}"`);
    }
    current.headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
  }
  return rules;
}

function matches(pattern: string, path: string): boolean {
  const source = pattern.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${source}$`).test(path);
}

/** The headers for a URL path (no query string), by lower-case name. */
export function headersForPath(rules: readonly HeaderRule[], path: string): Map<string, { name: string; value: string }> {
  const result = new Map<string, { name: string; value: string }>();
  for (const rule of rules) {
    if (!matches(rule.pattern, path)) {
      continue;
    }
    for (const [name, value] of rule.headers) {
      result.set(name.toLowerCase(), { name, value });
    }
  }
  return result;
}
