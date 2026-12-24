// Command line of the portraits. Both follow the asset build, whose props the people carry:
//   pnpm assets        -> build   the people of the map -> assets/built/portraits/**
//   pnpm assets:lint   -> lint    every built portrait and the index of them

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPortraits, lintPortraits } from "./portraits.js";

const BUILT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../../assets/built");
const PORTRAITS_DIR = resolve(BUILT_DIR, "portraits");

const command = process.argv[2];
if (command === "build") {
  const built = buildPortraits(BUILT_DIR, PORTRAITS_DIR);
  console.log(`portrait build: ${String(built.length)} portraits and their index written to assets/built/portraits, ${String(built.reduce((sum, one) => sum + one.bytes, 0))} bytes`);
} else if (command === "lint") {
  const issues = lintPortraits(PORTRAITS_DIR);
  for (const issue of issues) console.log(`FAIL portraits  ${issue}`);
  console.log(`portrait lint: ${String(issues.length)} errors`);
  if (issues.length > 0) process.exitCode = 1;
} else {
  console.error("usage: tsx src/cli.ts <build|lint>");
  process.exitCode = 2;
}
