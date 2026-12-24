// Every picture of the Almanac at its real size, on one sheet per window: `pnpm shot --book-pictures`.
//
// Opens the game and its book, and lays the head of every entry (its picture and its title, as
// the book draws them) side by side, at two device pixels per CSS pixel. So that whoever changes
// a picture sees it as a player does, beside all the others:
//
//   book-pictures-<window>.png     and book-pictures-<n>-<window>.png where one window does not hold them all
//   book-people-<n>-<window>.png   the pages of the people as they stand, one window after another

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { SHOTS_OUT_DIR } from "./paths.js";

const WINDOWS = [
  { name: "1280x800", width: 1280, height: 800, touch: false },
  { name: "826x378", width: 826, height: 378, touch: true },
  { name: "402x874", width: 402, height: 874, touch: true },
] as const;
const MOST_PAGES = 8;

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;

export async function runBookPictures(args: ReadonlyMap<string, string>): Promise<string[]> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const problems: string[] = [];
  const only = args.get("book-pictures");
  for (const window of WINDOWS) {
    if (only !== undefined && only !== "true" && window.name !== only) continue;
    const session = await openPage(
      {
        url: args.get("url") ?? null, rebuild: false, width: window.width, height: window.height, query: "debug=1&new=1&sw=0&dpr=1", touch: window.touch,
        gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 120_000, deviceScaleFactor: 2,
      },
      "__game",
      "The game",
    );
    const { page } = session;
    const call = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
    const click = async (selector: string): Promise<void> => {
      await call(`document.querySelector(${JSON.stringify(selector)})?.click()`);
      await sleep(300);
    };
    const save = async (name: string): Promise<void> => {
      const file = resolve(SHOTS_OUT_DIR, `${name}-${window.name}.png`);
      writeFileSync(file, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
      console.log(file);
    };
    try {
      await click(id("letter-begin"));
      await click(id("book-button"));
      const sections = await call<string[]>(`[...document.querySelectorAll('${id("book-section")}')].map((row) => row.dataset.section ?? "")`);
      if (sections.length === 0) problems.push(`book pictures ${window.name}: the book has no contents`);
      await call("(() => { window.__heads = []; })()");
      for (const section of sections) {
        if ((await call<number>(`document.querySelectorAll('${id("book-back")}').length`)) === 1) await click(id("book-back"));
        await click(`${id("book-section")}[data-section="${section}"]`);
        const broken = await call<string[]>(`(async () => {
          const pictures = [...document.querySelectorAll('${id("ref-book")} img')];
          for (const picture of pictures) picture.loading = "eager";
          await Promise.all(pictures.map((picture) => picture.decode().catch(() => undefined)));
          for (const entry of document.querySelectorAll('${id("book-entry")}')) window.__heads.push(entry.querySelector("header").cloneNode(true));
          return pictures.filter((picture) => picture.naturalWidth === 0).map((picture) => picture.src);
        })()`);
        for (const source of broken) problems.push(`book pictures ${window.name}: ${source} did not come`);
        if (section !== "people") continue;
        for (let n = 0; n < MOST_PAGES; n++) {
          await save(`book-people-${String(n)}`);
          const moved = await call<boolean>(`(() => { const p = document.querySelector('${id("book-page")}'); const at = p.scrollTop; p.scrollTop += p.clientHeight - 24; return p.scrollTop > at; })()`);
          if (!moved) break;
          await sleep(200);
        }
      }
      // The sheet takes the look of the book from the entry it stands in for.
      const heads = await call<number>(`(async () => {
        const sheet = document.createElement("div");
        sheet.id = "picture-sheet";
        sheet.style.cssText = "position:fixed;inset:0;overflow:hidden;z-index:99;display:flex;flex-flow:column wrap;align-content:flex-start;gap:6px 10px;padding:8px;box-sizing:border-box;background:var(--rc-plate);color:var(--rc-text);font-size:11px";
        for (const head of window.__heads) { head.style.maxInlineSize = "190px"; head.querySelector("h4").style.fontSize = "11px"; for (const words of head.querySelectorAll("p")) words.remove(); sheet.append(head); }
        document.querySelector('${id("ref-book")}').append(sheet);
        await Promise.all([...sheet.querySelectorAll("img")].map((picture) => picture.decode().catch(() => undefined)));
        return window.__heads.length;
      })()`);
      console.log(`  book pictures ${window.name}: ${String(heads)} entries`);
      await save("book-pictures");
      for (let n = 1; n < MOST_PAGES; n++) {
        const moved = await call<boolean>(`(() => { const s = document.getElementById("picture-sheet"); const at = s.scrollLeft; s.scrollLeft += s.clientWidth - 24; return s.scrollLeft > at; })()`);
        if (!moved) break;
        await sleep(200);
        await save(`book-pictures-${String(n)}`);
      }
    } finally {
      await session.close();
    }
  }
  return problems;
}
