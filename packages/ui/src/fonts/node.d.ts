// The few members of Node that `fonts.test.ts` uses, beside those of `../env.d.ts`: this
// package is browser code and does not take the Node type definitions.
declare module "node:fs" {
  interface FileBytes {
    readonly length: number;
    equals(other: FileBytes): boolean;
  }
  export function readFileSync(path: string | URL): FileBytes;
  export function readdirSync(path: URL): string[];
}

declare module "node:module" {
  export function createRequire(from: string): { resolve(id: string): string };
}

declare module "node:url" {
  export function pathToFileURL(path: string): URL;
}
