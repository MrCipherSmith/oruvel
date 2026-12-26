// `pnpm draft shot --mission <id> [--scene year-8] [--lang en] [--size 1280x800]`
// Opens the draft in the real game in a headless browser and takes pictures into
// `assets/built/drafts/<id>/`: a new town, or the town `pnpm draft settle --save` has kept.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { REPO_ROOT, readDraft } from "../draft";
import { newTownAddress, serveDraft } from "../server";

interface Page {
  goto(url: string, options: { timeout: number }): Promise<unknown>;
  evaluate(script: string): Promise<unknown>;
  waitForFunction(script: string, argument: undefined, options: { timeout: number }): Promise<unknown>;
  screenshot(options: { path: string; timeout: number }): Promise<unknown>;
  on(event: "pageerror", listener: (error: Error) => void): void;
}
interface Playwright { chromium: { launch(options: { args: string[] }): Promise<{ newPage(options: { viewport: { width: number; height: number } }): Promise<Page>; close(): Promise<void> }> } }

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { mission: { type: "string" }, scene: { type: "string" }, lang: { type: "string", default: "ru" }, size: { type: "string", default: "1280x800" } },
});
if (values.mission === undefined) throw new Error("--mission <id> is needed");
const draft = readDraft(values.mission);
const out = resolve(REPO_ROOT, "assets/built/drafts", draft.id);
mkdirSync(out, { recursive: true });
const [width = 1280, height = 800] = values.size.split("x").map(Number);
const { address, close } = await serveDraft(draft.id);
const { chromium } = createRequire(import.meta.url)("playwright") as Playwright;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const problems: string[] = [];
try {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on("pageerror", (error) => problems.push(error.message));
  let game = newTownAddress(address, values.lang);
  if (values.scene !== undefined) {
    const file = resolve(out, `${values.scene}.json`);
    if (!existsSync(file)) throw new Error(`${file} is missing: run "pnpm draft settle --save" first`);
    // The save goes where the game keeps its autosaves, and the game opens as for a returning player.
    await page.goto(`${address}icons/icon-192.png`, { timeout: 60_000 });
    await page.evaluate(`new Promise((done, failed) => {
      const { envelope, payload } = ${readFileSync(file, "utf8")};
      const bytes = Uint8Array.from(atob(payload), (letter) => letter.charCodeAt(0));
      const opening = indexedDB.open("rc", 1);
      opening.onupgradeneeded = () => { for (const name of ["saves", "meta"]) if (!opening.result.objectStoreNames.contains(name)) opening.result.createObjectStore(name); };
      opening.onerror = () => failed(opening.error);
      opening.onsuccess = () => {
        const change = opening.result.transaction(["saves", "meta"], "readwrite");
        change.objectStore("saves").put({ ...envelope, payload: bytes.buffer }, envelope.missionId + "/auto/1");
        change.oncomplete = () => { opening.result.close(); done(true); };
        change.onabort = () => failed(change.error);
      };
    })`);
    game = game.replace("&new=1", "");
  }
  await page.goto(game, { timeout: 120_000 });
  await page.waitForFunction("window.__game && (window.__game.ready || window.__game.error)", undefined, { timeout: 240_000 });
  const error = await page.evaluate("window.__game.error");
  if (error !== null && error !== undefined) problems.push(String(error));
  await page.evaluate("new Promise((done) => setTimeout(done, 4000))");
  const name = `${values.scene ?? "new"}-${values.size}-${values.lang}.png`;
  await page.screenshot({ path: resolve(out, name), timeout: 180_000 });
  if (values.scene === undefined) {
    await page.evaluate(`document.querySelector('[data-testid="letter-begin"]')?.click(); new Promise((done) => setTimeout(done, 5000))`);
    await page.screenshot({ path: resolve(out, `map-${name}`), timeout: 180_000 });
  }
  console.log(`pictures in assets/built/drafts/${draft.id}/`);
} finally {
  await browser.close();
  await close();
}
for (const problem of problems) console.log(`PROBLEM ${problem}`);
process.exitCode = problems.length > 0 ? 1 : 0;
