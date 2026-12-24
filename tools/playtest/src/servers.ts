// Local servers for a built page: the game behind `vite preview` (the same response headers,
// content security policy included, as the live site), and any other folder of files.

import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const OUT_DIR = resolve(REPO_ROOT, "playtest-out");
const GAME_DIR = resolve(REPO_ROOT, "apps/game");
const VITE_BIN = resolve(REPO_ROOT, "node_modules/vite/bin/vite.js");

export interface LocalServer {
  /** Ends with a slash. */
  readonly url: string;
  close(): Promise<void>;
}

const MIME: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary",
};

/** Serves one folder on a free port of this machine. Paths outside the folder are refused. */
export function serveFolder(root: string): Promise<LocalServer> {
  const server = createServer((request, response) => {
    let path = "/";
    try {
      path = decodeURIComponent((request.url ?? "/").split("?")[0] ?? "/");
    } catch {
      // A malformed address: answered with 404 below, as any unknown file.
      path = "/?";
    }
    const file = resolve(root, `.${path.endsWith("/") ? `${path}index.html` : path}`);
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end("not found");
      return;
    }
    response.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    response.end(readFileSync(file));
  });
  return new Promise((done, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      done({
        url: `http://127.0.0.1:${String(port)}/`,
        close: () =>
          new Promise<void>((closed) => {
            server.close(() => closed());
            server.closeAllConnections();
          }),
      });
    });
  });
}

/** Builds the models and the game (production bundle). Output goes to stderr. */
export function buildGame(): void {
  for (const script of ["assets", "build"]) execFileSync("pnpm", [script], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
}

/** Serves the built game with `vite preview`; builds it first when asked or when there is no build. */
export async function serveGame(rebuild: boolean): Promise<LocalServer> {
  if (rebuild || !existsSync(resolve(GAME_DIR, "dist/web/index.html"))) buildGame();
  // A free port: asked from the system, then given to the preview, which fails if it was taken meanwhile.
  const probe = await serveFolder(GAME_DIR);
  const { port } = new URL(probe.url);
  await probe.close();
  const child = spawn(process.execPath, [VITE_BIN, "preview", "--host", "127.0.0.1", "--port", port, "--strictPort", "--outDir", "dist/web"], {
    cwd: GAME_DIR, stdio: ["ignore", "ignore", 2],
  });
  const ended = new Promise<void>((done) => {
    child.once("exit", () => done());
    child.once("error", () => done());
  });
  const close = async (): Promise<void> => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    await ended;
  };
  const url = `http://127.0.0.1:${port}/`;
  for (let attempt = 0; attempt < 100 && child.exitCode === null; attempt++) {
    try {
      if ((await fetch(url)).ok) return { url, close };
    } catch {
      // Not listening yet.
    }
    await new Promise((wait) => setTimeout(wait, 100));
  }
  await close();
  throw new Error("vite preview did not answer within 10 s");
}
