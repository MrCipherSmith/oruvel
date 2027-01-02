// Serves the built game to its window under an address of its own, `app://game/`, with the
// response headers of the site (`public/_headers`), so the same content security policy holds:
// nothing is fetched from anywhere but the game's own files.

import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

import { headersForPath, parseHeadersFile } from "@rc/game/pages-headers";

export const SCHEME = "app";
export const ORIGIN = `${SCHEME}://game`;

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
  ".m4a": "audio/mp4", ".glb": "model/gltf-binary",
};

/** Answers a request of the window from the folder `root`. */
export function gameFiles(root: string): (request: { readonly url: string }) => Promise<Response> {
  const rules = readFile(resolve(root, "_headers"), "utf8").then(parseHeadersFile);
  const nothing = (): Response => new Response(null, { status: 404 });
  return async (request) => {
    let path: string;
    try {
      const url = new URL(request.url);
      if (url.host !== "game") return nothing();
      path = decodeURIComponent(url.pathname);
    } catch {
      return nothing();
    }
    const file = resolve(root, `.${path === "/" ? "/index.html" : path}`);
    if (!file.startsWith(root + sep)) return nothing();
    try {
      const bytes = await readFile(file);
      const headers = new Headers({ "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
      for (const { name, value } of headersForPath(await rules, path).values()) headers.set(name, value);
      return new Response(new Uint8Array(bytes), { headers });
    } catch {
      return nothing();
    }
  };
}
