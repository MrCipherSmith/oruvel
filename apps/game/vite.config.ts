import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

import { DEV_FILES, devEntriesApart } from "./build/devEntries.js";
import { headersForPath, parseHeadersFile } from "./build/pagesHeaders.js";

// The built kit models (`pnpm assets` writes them to `assets/built/`, which is git-ignored)
// are published under `kit/` without a copy in the source tree, so `assets/built/` stays the
// single source:
//   - dev server: `/kit/<category>/<name>.glb` is read from `assets/built/` on every request,
//     so a rebuilt model shows after a page reload;
//   - `vite build`: the models of `build/shippedModels.json` are emitted into `dist/web/kit/`.
// When `assets/built/` does not exist the build still succeeds and warns; the page then fails
// with a readable message only if it is asked for kit models.
const BUILT_ASSETS = fileURLToPath(new URL("../../assets/built", import.meta.url));
const KIT_PREFIX = "kit/";

/** The people who walk in the title's picture, in one file (tools/portraits, D_title_people). */
const TITLE_PEOPLE = ["title/people.bin", "title/leaving.bin"];

/** Relative forward-slash paths of all `.glb` files below `dir`, sorted. */
function listGlb(dir: string, prefix = ""): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (entry.isDirectory()) {
      found.push(...listGlb(resolve(dir, entry.name), `${prefix}${entry.name}/`));
    } else if (entry.name.endsWith(".glb")) {
      found.push(`${prefix}${entry.name}`);
    }
  }
  return found;
}

/**
 * The models a build ships: those the game can show, not every built one. `first` is what mission
 * 1, the title and the measuring page show, and part of the first download; `later` is what only
 * a later mission shows, fetched when such a town is opened (D_m2_opens). A test holds the lists
 * to the tables of the renderer (tests/shipped-models.test.ts).
 */
const SHIPPED = JSON.parse(readFileSync(new URL("./build/shippedModels.json", import.meta.url), "utf8")) as { readonly first: readonly string[]; readonly later: readonly string[] };
const SHIPPED_MODELS = [...SHIPPED.first, ...SHIPPED.later];
/** The code, data and map of a later mission: files under `assets/` whose names begin so (`output` below). */
const LATER_MISSION = "mission2";

/**
 * The pictures of the Almanac (D_reference_book): the icon kit's index and its larger size
 * of every building, ground piece and good, published under `kit/icons/`, and the portraits of
 * people with their index under `kit/portraits/` (D_people_portraits).
 */
const ICON_SIZE = "128";
function listBookPictures(): string[] {
  const portraits = resolve(BUILT_ASSETS, "portraits");
  const found = existsSync(resolve(portraits, "index.json")) ? readdirSync(portraits).sort().map((name) => `portraits/${name}`) : [];
  const root = resolve(BUILT_ASSETS, "icons");
  if (!existsSync(resolve(root, "index.json"))) return found;
  found.push("icons/index.json");
  for (const category of ["buildings", "ground", "goods"]) {
    const dir = resolve(root, category, ICON_SIZE);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).sort()) if (name.endsWith(".png")) found.push(`icons/${category}/${ICON_SIZE}/${name}`);
  }
  return found;
}

function kitAssets(): Plugin {
  return {
    name: "rc-kit-assets",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = decodeURIComponent((request.url ?? "").split("?")[0] ?? "");
        if (!path.startsWith(`/${KIT_PREFIX}`)) {
          next();
          return;
        }
        const file = resolve(BUILT_ASSETS, path.slice(KIT_PREFIX.length + 1));
        if (TITLE_PEOPLE.some((name) => file === resolve(BUILT_ASSETS, name)) && existsSync(file)) {
          response.setHeader("content-type", "application/octet-stream");
          response.setHeader("cache-control", "no-store");
          response.end(readFileSync(file));
          return;
        }
        if (listBookPictures().includes(path.slice(KIT_PREFIX.length + 1))) {
          response.setHeader("content-type", file.endsWith(".json") ? "application/json" : "image/png");
          response.setHeader("cache-control", "no-store");
          response.end(readFileSync(file));
          return;
        }
        if (!file.startsWith(BUILT_ASSETS + sep) || !file.endsWith(".glb") || !existsSync(file) || !statSync(file).isFile()) {
          response.statusCode = 404;
          response.end("kit model not found; run `pnpm assets`");
          return;
        }
        response.setHeader("content-type", "model/gltf-binary");
        response.setHeader("cache-control", "no-store");
        response.end(readFileSync(file));
      });
    },
    generateBundle() {
      const built = listGlb(BUILT_ASSETS);
      const shipped = new Set(SHIPPED_MODELS.map((name) => `${name}.glb`));
      const files = built.filter((file) => shipped.has(file));
      if (built.length === 0) {
        this.warn("no built kit models in assets/built; run `pnpm assets` if the page should show them");
      }
      if (built.length > 0 && files.length < shipped.size) this.error(`assets/built lacks ${[...shipped].filter((file) => !files.includes(file)).join(", ")}; run \`pnpm assets\``);
      for (const file of files) {
        this.emitFile({ type: "asset", fileName: `${KIT_PREFIX}${file}`, source: readFileSync(resolve(BUILT_ASSETS, file)) });
      }
      const people = TITLE_PEOPLE.filter((name) => existsSync(resolve(BUILT_ASSETS, name)));
      for (const file of [...people, ...listBookPictures()]) {
        this.emitFile({ type: "asset", fileName: `${KIT_PREFIX}${file}`, source: readFileSync(resolve(BUILT_ASSETS, file)) });
      }
    },
  };
}

/**
 * Makes `vite preview` send the response headers of `public/_headers`, as Cloudflare Pages
 * will (INF-M10): the content security policy and the cache rules are then exercised by
 * the local preview and by the S3 harness, not first seen after a deploy.
 */
function pagesHeaders(): Plugin {
  return {
    name: "rc-pages-headers",
    configurePreviewServer(server) {
      const file = resolve(server.config.root, server.config.build.outDir, "_headers");
      if (!existsSync(file)) {
        server.config.logger.warn("no _headers file in the build: the preview sends no Pages headers");
        return;
      }
      const rules = parseHeadersFile(readFileSync(file, "utf8"));
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? "/").split("?")[0] ?? "/";
        const wanted = headersForPath(rules, path);
        // The static file handler passes its own headers to writeHead; ours win.
        const writeHead = response.writeHead.bind(response) as (...args: unknown[]) => typeof response;
        response.writeHead = ((...args: unknown[]) => {
          const given = args[args.length - 1];
          if (typeof given === "object" && given !== null && !Array.isArray(given)) {
            for (const name of Object.keys(given)) {
              if (wanted.has(name.toLowerCase())) {
                delete (given as Record<string, unknown>)[name];
              }
            }
          }
          for (const { name, value } of wanted.values()) {
            response.setHeader(name, value);
          }
          return writeHead(...args);
        }) as typeof response.writeHead;
        next();
      });
    },
  };
}

const FONT_FILES = fileURLToPath(new URL("../../packages/ui/src/fonts", import.meta.url));

/**
 * The bundled fonts (M1-07). Vite emits the `.woff2` files that the interface theme names,
 * with a hash in the name. For a build that holds any of them this plugin also
 *   - publishes their licence texts under `licences/`: the Open Font License asks that its
 *     text travels with every copy;
 *   - preloads them from the page's head, so that text is not first laid out in the fallback.
 */
function fontFiles(): Plugin {
  return {
    name: "rc-font-files",
    generateBundle(_options, bundle) {
      if (!Object.keys(bundle).some((name) => name.endsWith(".woff2"))) {
        return;
      }
      for (const file of readdirSync(FONT_FILES).filter((name) => name.endsWith("-OFL.txt")).sort()) {
        this.emitFile({ type: "asset", fileName: `licences/${file}`, source: readFileSync(resolve(FONT_FILES, file)) });
      }
    },
    transformIndexHtml: {
      order: "post",
      handler(_html, context) {
        return Object.keys(context.bundle ?? {}).filter((name) => name.endsWith(".woff2")).sort().map((name) => ({
          tag: "link",
          attrs: { rel: "preload", as: "font", type: "font/woff2", href: `./${name}`, crossorigin: true },
          injectTo: "head" as const,
        }));
      },
    },
  };
}

/** Cloudflare Pages accepts files up to 25 MiB (INF-M9); the precache takes the same limit. */
const MAX_PRECACHE_FILE_BYTES = 25 * 1024 * 1024;

/** A shipped recording of the voice: `voice/<language>/<line>.<language>.m4a`, with the hash of the file as its query. */
const VOICE_FILE = /\/voice\/[a-z]{2}\/[a-z0-9.]+\.m4a(\?.*)?$/;
/**
 * Recordings the service worker keeps at most: mission 1 has 46 and every town shares 80
 * (126, 8.9 MiB). Eight missions of that size in two languages are 896; the rest is room for
 * recordings that were made again, until they age out.
 */
const VOICE_CACHE_ENTRIES = 1000;
/** A shipped piece of music: `music/<piece>.<hash>.m4a`. */
const MUSIC_FILE = /\/music\/[a-z0-9_]+\.[0-9a-f]{10}\.m4a$/;
/** Pieces the service worker keeps at most, one to two megabytes each: the planned soundtrack twice over. */
const MUSIC_CACHE_ENTRIES = 12;

/** The data and the map of a later mission: a hash in the name, so a kept copy is never out of date. */
const MISSION_FILE = new RegExp(`/assets/${LATER_MISSION}[A-Za-z0-9_-]*\\.(js|bin)$`);
/** A model that is not in the precache. Its name has no hash: the network is asked first, the kept copy serves without one. */
const LATER_MODEL = /\/kit\/[a-z0-9_/]+\.glb$/;
const MISSION_CACHE_ENTRIES = 24;
const MODEL_CACHE_ENTRIES = 200;
/** Seconds after which a slow network is not waited for when there is a kept copy of a model. */
const MODEL_WAIT_SECONDS = 4;

/** The game's name as the Russian catalogue gives it. */
const GAME_NAME = (
  JSON.parse(readFileSync(new URL("../../packages/content/text/ru.json", import.meta.url), "utf8")) as Record<string, string>
)["ui.title.name"] ?? "";

// Static site (INF-M2). The web build goes to `dist/web`: `dist/` itself also receives the
// TypeScript declaration output of `tsc -b`, and both are git-ignored.
//
// Installable page (M0-25, INF-M3..M5): `vite-plugin-pwa` in prompt mode. The service worker
// precaches the game (code, kit models, icons; not the dev entries), so it starts without a
// network after the first visit. A new build waits until the page asks for it
// (`src/pwa.ts`): nothing reloads or swaps code during play on its own (INF-M4). The page
// registers the worker itself through `virtual:pwa-register`, so no inline script is needed
// and the content security policy of `public/_headers` can stay "self only".
//
// `RC_BUILD_ID` names the build in the page (`__BUILD_ID__`); CI will set it to the commit.
// The default keeps `pnpm build` byte-for-byte repeatable.
export default defineConfig({
  base: "./",
  define: {
    __BUILD_ID__: JSON.stringify(process.env["RC_BUILD_ID"] ?? "local"),
  },
  plugins: [
    kitAssets(),
    fontFiles(),
    pagesHeaders(),
    devEntriesApart(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      // The icons are already matched by `globPatterns`; listing them twice is not needed.
      includeManifestIcons: false,
      manifest: {
        // The manifest has one language, the page's (`index.html`): the name on the title screen.
        lang: "ru",
        name: GAME_NAME,
        short_name: GAME_NAME,
        start_url: "./",
        scope: "./",
        display: "standalone",
        // Palette slot `soil_wet`, and the page background of `src/style.css`.
        theme_color: "#5D4838",
        background_color: "#2B241C",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,json,glb,png,bin,woff2,svg}"],
        // What only a later mission needs is no part of the first download (D_m2_opens), nor is
        // what only a dev entry needs (D_m1_leftovers_budget): that is fetched when one is opened.
        globIgnores: [...DEV_FILES, `assets/${LATER_MISSION}*`, ...SHIPPED.later.map((name) => `${KIT_PREFIX}${name}.glb`)],
        maximumFileSizeToCacheInBytes: MAX_PRECACHE_FILE_BYTES,
        cleanupOutdatedCaches: true,
        importScripts: ["sw-old-pages.js"],
        // The voice (D_voice_in_game) is not part of the precache: a player who has it turned
        // off, or reads a language that has no recordings, downloads none of it. A recording
        // is kept the first time it is fetched, and the page fetches the recordings of the
        // mission being played once the first of them is spoken (`game.ts`), so that the
        // voice goes on without a network. Its address carries a hash of the file, so a
        // recording that was made again is fetched anew and the old one ages out.
        runtimeCaching: [
          {
            urlPattern: MISSION_FILE,
            handler: "CacheFirst",
            options: { cacheName: "missions", expiration: { maxEntries: MISSION_CACHE_ENTRIES }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: LATER_MODEL,
            handler: "NetworkFirst",
            options: { cacheName: "models", networkTimeoutSeconds: MODEL_WAIT_SECONDS, expiration: { maxEntries: MODEL_CACHE_ENTRIES }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: VOICE_FILE,
            handler: "CacheFirst",
            options: { cacheName: "voice", expiration: { maxEntries: VOICE_CACHE_ENTRIES }, cacheableResponse: { statuses: [200] } },
          },
          {
            // The music (D_music_moods): kept once a piece was played, never fetched ahead. Without a network a piece that is not here is skipped (FR-OFF-01).
            urlPattern: MUSIC_FILE,
            handler: "CacheFirst",
            options: { cacheName: "music", expiration: { maxEntries: MUSIC_CACHE_ENTRIES }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  build: {
    outDir: "dist/web",
    emptyOutDir: true,
    target: "es2022",
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // The two missions' maps have one file name; the later one's says whose it is.
        assetFileNames: (asset) => (asset.originalFileNames.some((name) => name.includes("m02_clay_and_reed")) ? `assets/${LATER_MISSION}-[name]-[hash][extname]` : "assets/[name]-[hash][extname]"),
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
  preview: {
    port: 4173,
    strictPort: false,
  },
});
