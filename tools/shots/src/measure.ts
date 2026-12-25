// `pnpm measure` (M0-20): plays the scripted camera path in a browser and prints the numbers
// as JSON (also written to `shots-out/`).
//
// By default this runs headless Chromium with SOFTWARE WebGL (SwiftShader) and the short
// path. Those numbers only prove that the harness works; they say nothing about the target
// Mac. For real numbers run it on the target machine with its GPU:
//
//   pnpm measure                                  smoke run: base scene, about 10 s, software
//   pnpm measure --scene stress --mode full       60 s path
//   pnpm measure --mode soak --soak 900           15-minute soak
//   pnpm measure --gpu --headed --channel chrome --mode full --dpr 1.5 --width 1512 --height 982
//   pnpm measure --url http://localhost:5173/     use a running dev server instead of the build
//   pnpm measure --kit                            five building meshes from the built kit models

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { parseArgs } from "./args.js";
import { SOFTWARE_GL_ARGS, openSpike } from "./browser.js";
import { SHOTS_OUT_DIR } from "./paths.js";

const SOFTWARE_NOTE =
  "SOFTWARE RENDERING (SwiftShader on the CPU). These frame times say nothing about the Apple Silicon target; " +
  "they only show that the harness runs and that counts (draw calls, instances, buffer calls) are right.";

const args = parseArgs(process.argv.slice(2));
const scene = args.get("scene") === "stress" ? "stress" : "base";
const requested = args.get("mode");
const mode = requested === "full" || requested === "soak" ? requested : "short";
const soakSeconds = Number(args.get("soak") ?? "900");
const width = Number(args.get("width") ?? "1280");
const height = Number(args.get("height") ?? "720");
const gpu = args.has("gpu");
const runSeconds = mode === "short" ? 10 : mode === "full" ? 60 : soakSeconds;

if (!gpu) {
  console.error(`[measure] ${SOFTWARE_NOTE}`);
}
const kit = args.has("kit");
const query = [
  "debug=1",
  `scene=${scene}`,
  `run=${mode}`,
  `soak=${soakSeconds}`,
  `dpr=${args.get("dpr") ?? "1"}`,
  `size=${width}x${height}`,
  "overlay=0",
  // No service worker during a measurement: its precache download would disturb frame times.
  "sw=0",
  ...(kit ? ["kit=1"] : []),
].join("&");
const session = await openSpike({
  url: args.get("url") ?? null,
  rebuild: !args.has("no-build"),
  width,
  height,
  query,
  gpu,
  headed: args.has("headed"),
  channel: args.get("channel") ?? null,
  readyTimeoutMs: 120_000,
});
try {
  await session.page.waitForFunction("window.__spike.result !== null || window.__spike.error !== null", undefined, {
    timeout: (runSeconds + 120) * 1000,
    polling: 500,
  });
  const result = await session.page.evaluate("JSON.parse(JSON.stringify(window.__spike.result))");
  const report = {
    environment: {
      softwareRendering: !gpu,
      note: gpu ? "Real GPU run. Record the machine model, power state and browser with these numbers." : SOFTWARE_NOTE,
      browser: `Chromium ${session.browserVersion}`,
      launchArgs: gpu ? ["--ignore-gpu-blocklist"] : SOFTWARE_GL_ARGS,
      viewport: `${width}x${height}`,
      pageErrors: session.consoleErrors,
    },
    result,
  };
  const text = JSON.stringify(report, null, 2);
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const file = resolve(SHOTS_OUT_DIR, args.get("out") ?? `measure-${scene}-${mode}${kit ? "-kit" : ""}${gpu ? "-gpu" : "-software"}.json`);
  writeFileSync(file, `${text}\n`);
  console.log(text);
  console.error(`[measure] wrote ${file}`);
  if (result === null || session.consoleErrors.length > 0) {
    process.exitCode = 1;
  }
} finally {
  await session.close();
}
