// pnpm playtest open  --name <session> [--url <address>] [--lang ru|en] [--query a=b&c=d]
//                     [--rebuild] [--minutes 120] [--headed]
//     Opens the game and holds it open until "close" (or the time limit). Run it in the background.
// pnpm playtest do    --name <session> --script <file.mjs>
//     Runs `export default async (player) => { ... }` on the open page.
// pnpm playtest close --name <session>
//     Writes the end of the log and stops the browser and the local server.

import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { factsLine } from "./facts.js";
import type { Player } from "./player.js";
import { Recorder, slug } from "./record.js";
import { OUT_DIR } from "./servers.js";
import { attach, startSession } from "./session.js";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: "string" }, url: { type: "string" }, lang: { type: "string" }, query: { type: "string" }, script: { type: "string" },
    minutes: { type: "string", default: "120" }, rebuild: { type: "boolean" }, headed: { type: "boolean" },
  },
});

const command = positionals[0];
if (values.name === undefined) throw new Error("--name is missing: the name of the session.");
const folder = resolve(OUT_DIR, slug(values.name));
const sessionFile = resolve(folder, "session.json");
const stopFile = resolve(folder, "stop");
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

async function open(name: string): Promise<void> {
  if (existsSync(folder)) throw new Error(`${folder} exists already. Choose another --name.`);
  const { lang } = values;
  if (lang !== undefined && lang !== "ru" && lang !== "en") throw new Error("--lang is ru or en.");
  const minutes = Number(values.minutes);
  if (!(minutes > 0)) throw new Error("--minutes is a positive number.");
  let interrupted = false;
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => (interrupted = true));
  const session = await startSession({ name, url: values.url, lang, query: values.query, rebuild: values.rebuild, headed: values.headed });
  console.log(`OPEN ${session.folder}\n${session.address}`);
  const deadline = Date.now() + minutes * 60_000;
  while (!interrupted && !existsSync(stopFile) && Date.now() < deadline) await wait(300);
  await session.finish();
  rmSync(stopFile, { force: true });
  console.log(`CLOSED ${session.folder}`);
}

async function run(script: string | undefined): Promise<void> {
  if (script === undefined) throw new Error("--script is missing: a file with a default export that takes the player.");
  const path = resolve(process.env["INIT_CWD"] ?? process.cwd(), script);
  const { player, detach } = await attach(folder);
  try {
    // Kept beside the evidence, so that every step of the session can be repeated.
    copyFileSync(path, resolve(folder, new Recorder(folder).nextFile(basename(path).replace(/\.[^.]+$/, ""), "txt")));
    const loaded = (await import(pathToFileURL(path).href)) as { default?: (player: Player) => Promise<void> };
    if (typeof loaded.default !== "function") throw new Error(`${path} has no default export that is a function.`);
    try {
      await loaded.default(player);
    } catch (error) {
      await player.say(`the script stopped: ${error instanceof Error ? error.message : String(error)}`);
      console.log(`last picture: ${await player.shot("script-stopped", "When the script stopped")}`);
      throw error;
    }
  } finally {
    console.log(factsLine(await player.facts().catch(() => null)));
    const errors = readFileSync(player.recorder.log, "utf8").split("\n").filter((line) => line.startsWith("- **ERROR**"));
    console.log(`errors in the log so far: ${String(errors.length)}${errors.length > 0 ? `\n${errors.slice(-3).join("\n")}` : ""}`);
    await detach();
  }
}

async function close(): Promise<void> {
  if (!existsSync(sessionFile)) throw new Error(`No open session in ${folder}.`);
  writeFileSync(stopFile, "");
  for (let i = 0; i < 200 && existsSync(stopFile); i++) await wait(100);
  if (existsSync(stopFile)) throw new Error("The session did not close within 20 s: its process is probably gone.");
  console.log(`closed; the log is ${resolve(folder, "session.md")}`);
}

switch (command) {
  case "open":
    await open(values.name);
    break;
  case "do":
    await run(values.script);
    break;
  case "close":
    await close();
    break;
  default:
    throw new Error("Say what to do: open, do or close.");
}
