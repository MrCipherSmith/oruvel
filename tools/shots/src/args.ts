/** Tiny `--name value` / `--flag` parser for the tool scripts. */
export function parseArgs(argv: readonly string[]): Map<string, string> {
  const result = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined || !arg.startsWith("--")) {
      continue;
    }
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith("--")) {
      result.set(arg.slice(2), next);
      i++;
    } else {
      result.set(arg.slice(2), "true");
    }
  }
  return result;
}
