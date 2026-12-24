// Command line of the portraits and of the people of the title. Both commands follow the asset build, whose props the people carry:
//   pnpm assets        -> build   the people of the map -> assets/built/portraits/** and assets/built/title/people.bin
//   pnpm assets:lint   -> lint    every built portrait, the index of them, and the people of the title

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPortraits, lintPortraits } from "./portraits.js";
import { buildTitlePeople, lintTitlePeople, TITLE_PEOPLE_FILE } from "./titlePeople.js";

const BUILT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../../assets/built");
const PORTRAITS_DIR = resolve(BUILT_DIR, "portraits");

const command = process.argv[2];
if (command === "build") {
  const built = buildPortraits(BUILT_DIR, PORTRAITS_DIR);
  console.log(`portrait build: ${String(built.length)} portraits and their index written to assets/built/portraits, ${String(built.reduce((sum, one) => sum + one.bytes, 0))} bytes`);
  console.log(`title people: assets/built/${TITLE_PEOPLE_FILE}, ${String(buildTitlePeople(BUILT_DIR))} bytes`);
} else if (command === "lint") {
  const issues = [...lintPortraits(PORTRAITS_DIR), ...lintTitlePeople(BUILT_DIR)];
  for (const issue of issues) console.log(`FAIL portraits  ${issue}`);
  console.log(`portrait lint: ${String(issues.length)} errors`);
  if (issues.length > 0) process.exitCode = 1;
} else {
  console.error("usage: tsx src/cli.ts <build|lint>");
  process.exitCode = 2;
}
