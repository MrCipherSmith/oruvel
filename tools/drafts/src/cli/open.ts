// `pnpm draft open --mission <id> [--port 5180]`: the draft in the real game, for playing it by hand. Ends with Ctrl+C.
import { parseArgs } from "node:util";
import { newTownAddress, serveDraft } from "../server";

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { mission: { type: "string" }, port: { type: "string" } } });
if (values.mission === undefined) throw new Error("--mission <id> is needed");
const { address } = await serveDraft(values.mission, values.port === undefined ? undefined : Number(values.port));
console.log(`${values.mission} plays at ${newTownAddress(address)}`);
