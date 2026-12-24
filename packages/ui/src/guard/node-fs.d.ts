// The one Node function the guard test needs, declared by hand so that the interface
// package does not load Node's types (its shipped code must not use Node APIs, and the
// guard itself rejects a `node:` import outside tests). Vitest serves style sheets to tests
// as empty stubs, so the theme test reads them from disk.
declare module "node:fs" {
  export function readFileSync(path: URL, encoding: "utf8"): string;
}
