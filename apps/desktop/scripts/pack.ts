// `pnpm desktop`: packs the built game into programs for Windows, macOS and Linux
// (D_desktop_trial). Needs `pnpm assets` and `pnpm build` before it.
//
//   pnpm desktop                            every target, with a zip of each in apps/desktop/dist/out
//   pnpm desktop --target mac-arm64         one target, or several with commas
//   pnpm desktop --no-zip true              the folders alone
//
// The programs of Electron come from its own release page and are checked against the sums that
// the package carries. Nothing is uploaded anywhere.
//
// macOS opens no program for its own processors without a signature. Without a paid certificate
// that is an "ad hoc" one: it names nobody, so a player still has to allow the game once. It is
// made by `rcodesign` (the crate apple-codesign), which also runs on Linux, or on a Mac by the
// system's own `codesign`; RCODESIGN names the program when it is not on the path.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { packager } from "@electron/packager";
import { build } from "vite";

import { icnsOf, icoOf } from "./icons";

const HERE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = resolve(HERE, "../game/dist/web");
const STAGE = join(HERE, "dist/stage");
const OUT = join(HERE, "dist/out");
const NAME = "Silt and Sun";

const TARGETS = {
  "win-x64": ["win32", "x64"],
  "mac-arm64": ["darwin", "arm64"],
  "mac-x64": ["darwin", "x64"],
  "linux-x64": ["linux", "x64"],
} as const;
type Target = keyof typeof TARGETS;

/** Of the site only: the service worker and its parts, and the pages for measuring. */
const NOT_SHIPPED = [/^sw\.js$/, /^sw-old-pages\.js$/, /^workbox-.*\.js$/, /^manifest\.webmanifest$/, /^version\.txt$/, /^spike$/];

const json = (file: string): Record<string, unknown> => JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;

function option(name: string): string | null {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? null : (process.argv[at + 1] ?? null);
}

function askedTargets(): Target[] {
  const all = Object.keys(TARGETS) as Target[];
  const asked = option("target")?.split(",");
  if (asked === undefined) return all;
  for (const name of asked) if (!(all as string[]).includes(name)) throw new Error(`no target "${name}"; there are ${all.join(", ")}`);
  return asked as Target[];
}

async function bundle(entry: string, file: string, format: "es" | "cjs"): Promise<void> {
  await build({
    configFile: false, root: HERE, logLevel: "warn",
    build: {
      ssr: join(HERE, "src", entry), outDir: STAGE, emptyOutDir: false, target: "node24", minify: false,
      rollupOptions: { external: ["electron", /^node:/], output: { format, entryFileNames: file } },
    },
  });
}

async function stage(version: string): Promise<void> {
  rmSync(STAGE, { recursive: true, force: true });
  mkdirSync(STAGE, { recursive: true });
  await bundle("main.ts", "main.js", "es");
  await bundle("preload.ts", "preload.cjs", "cjs");
  for (const entry of readdirSync(WEB)) {
    if (!NOT_SHIPPED.some((pattern) => pattern.test(entry))) cpSync(join(WEB, entry), join(STAGE, "web", entry), { recursive: true });
  }
  writeFileSync(join(STAGE, "package.json"), `${JSON.stringify({ name: "silt-and-sun", productName: NAME, version, type: "module", main: "main.js", author: "MrCipherSmith" }, null, 2)}\n`);
  const icon = (size: number): Uint8Array => readFileSync(join(WEB, `icons/icon-${String(size)}.png`));
  writeFileSync(join(HERE, "dist/icon.icns"), icnsOf(icon(512)));
  writeFileSync(join(HERE, "dist/icon.ico"), icoOf(icon(192), 192));
}

function signMac(app: string): void {
  const own = process.env["RCODESIGN"];
  if (own === undefined && process.platform === "darwin") execFileSync("codesign", ["--force", "--deep", "--sign", "-", app], { stdio: "inherit" });
  else execFileSync(own ?? "rcodesign", ["sign", app], { stdio: ["ignore", "ignore", "inherit"] });
}

async function pack(target: Target, version: string): Promise<string> {
  const [platform, arch] = TARGETS[target];
  const [made] = await packager({
    dir: STAGE, out: join(HERE, "dist/raw"), overwrite: true, quiet: true, prune: false,
    name: NAME, platform, arch, asar: true, appVersion: version, electronVersion: String(json(join(HERE, "node_modules/electron/package.json"))["version"]),
    icon: join(HERE, platform === "darwin" ? "dist/icon.icns" : "dist/icon.ico"),
    appBundleId: "com.mrciphersmith.siltandsun", appCategoryType: "public.app-category.simulation-games",
    appCopyright: "Copyright (c) 2026 MrCipherSmith",
    win32metadata: { CompanyName: "MrCipherSmith", FileDescription: NAME, ProductName: NAME },
  });
  if (made === undefined) throw new Error(`nothing was packed for ${target}`);
  if (platform === "darwin") signMac(join(made, `${NAME}.app`));

  // What the player unpacks: one folder with the game, how to open it, and the licences.
  const folder = join(OUT, `SiltAndSun-${version}-${target}`);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  cpSync(made, folder, { recursive: true, verbatimSymlinks: true });
  for (const name of readdirSync(join(HERE, "player"))) cpSync(join(HERE, "player", name), join(folder, name));
  // Electron's own licence lies there under a name that reads as the game's.
  renameSync(join(folder, "LICENSE"), join(folder, "LICENSE-Electron.txt"));
  for (const name of ["LICENSE-ASSETS.md", "THIRD_PARTY_NOTICES.md"]) cpSync(resolve(HERE, "../..", name), join(folder, name));
  return folder;
}

const version = String(json(join(HERE, "package.json"))["version"]);
if (!existsSync(join(WEB, "index.html")) || !existsSync(join(WEB, "kit/icons/index.json"))) throw new Error("apps/game/dist/web is not complete: run `pnpm assets` and `pnpm build`");
await stage(version);
for (const target of askedTargets()) {
  const folder = await pack(target, version);
  if (option("no-zip") !== null) {
    console.log(folder);
    continue;
  }
  const zip = `${folder}.zip`;
  rmSync(zip, { force: true });
  // `-y` keeps links as links: a Mac program is full of them, and its signature counts them.
  execFileSync("zip", ["-q", "-r", "-y", "-9", zip, basename(folder)], { cwd: OUT, stdio: "inherit" });
  console.log(zip);
}
