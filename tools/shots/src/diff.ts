// Compares PNG files pixel by pixel: `pnpm --filter @rc/shots diff a.png b.png [c.png ...]`.
// Prints the share of differing pixels of each file against the first one.

import { readFileSync } from "node:fs";

import { decodePng, differingPixelShare } from "./png.js";

const files = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const first = files[0];
if (first === undefined || files.length < 2) {
  console.error("Usage: diff <first.png> <other.png> [more.png ...]");
  process.exit(2);
}
const reference = decodePng(readFileSync(first));
for (const file of files.slice(1)) {
  const share = differingPixelShare(reference, decodePng(readFileSync(file)));
  console.log(`${first} vs ${file}: ${(share * 100).toFixed(4)}% of pixels differ`);
}
