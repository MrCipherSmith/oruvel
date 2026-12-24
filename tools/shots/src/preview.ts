// Runs `vite preview` of the game app as a child process on a free local port, so that the
// S3 harness tests the built app behind the same response headers as the deployed site
// (`apps/game/public/_headers`). The process is stopped by its own pid.

import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";

import { REPO_ROOT } from "./paths.js";

const GAME_DIR = resolve(REPO_ROOT, "apps/game");
const VITE_BIN = resolve(REPO_ROOT, "node_modules/vite/bin/vite.js");

export interface PreviewServer {
  /** Ends with a slash. */
  readonly url: string;
  readonly origin: string;
  readonly pid: number | null;
  stop(): Promise<void>;
}

function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 0;
      probe.close(() => {
        resolvePort(port);
      });
    });
  });
}

function exited(child: ChildProcess): Promise<void> {
  return new Promise((done) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      done();
      return;
    }
    child.once("exit", () => {
      done();
    });
  });
}

/** Runs the Vite command line in `apps/game` and waits for it to end. Output goes to stderr. */
export function runVite(args: readonly string[], env: Readonly<Record<string, string>> = {}): Promise<void> {
  const child = spawn(process.execPath, [VITE_BIN, ...args], { cwd: GAME_DIR, stdio: ["ignore", 2, 2], env: { ...process.env, ...env } });
  return new Promise((done, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) {
        done();
      } else {
        reject(new Error(`vite ${args.join(" ")} ended with code ${String(code)}`));
      }
    });
  });
}

/** Starts `vite preview` for a build folder (relative to `apps/game`) and waits until it answers. */
export async function startPreview(outDir: string): Promise<PreviewServer> {
  const port = await freePort();
  const origin = `http://127.0.0.1:${String(port)}`;
  const child = spawn(
    process.execPath,
    [VITE_BIN, "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--outDir", outDir],
    { cwd: GAME_DIR, stdio: ["ignore", "ignore", 2] },
  );
  const stop = async (): Promise<void> => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGTERM");
    }
    await exited(child);
  };
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) {
      throw new Error(`vite preview ended at once with code ${String(child.exitCode)}`);
    }
    try {
      const response = await fetch(`${origin}/`);
      if (response.ok) {
        return { url: `${origin}/`, origin, pid: child.pid ?? null, stop };
      }
    } catch {
      // Not listening yet.
    }
    await new Promise((wait) => setTimeout(wait, 100));
  }
  await stop();
  throw new Error("vite preview did not answer within 10 s");
}
