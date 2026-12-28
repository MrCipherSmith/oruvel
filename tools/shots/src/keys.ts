// The interface by keyboard alone, the small words, the hints and the windows it has to fit
// (`pnpm shot --keys`; `--only walk,panels,cards,tips,hints,sizes,narrow`). FR-UI-06, 07, 11, FR-TUTR-03,
// D_hints_and_topics. The town is one the settler played in Node, of mission 2; it is opened as a returning player opens it.
//
//   walk     Tab from the map through every control of the town and back out: each once, each on the
//            screen and uncovered, each with a ring that is seen
//   panels   every panel opened, walked through and closed without a pointer: the focus goes in, stays
//            in a sheet that lies over everything, and is back on the opener after Escape, which closes
//            one thing at a time; the hotkeys leave it on the map, where Space is the pause
//   cards    the Herald in two towns with troubles, time running: one card for a subject, turned from
//            line to line, at most as many cards and chips as messages.json says; on the phone one line
//   tips     the words of a sign in two steps under the pointer, at the focus, and under a held finger
//   hints    one at a time, beside its thing, covering no control it speaks of; once for a player
//   sizes    1280x800, 1512x945, 1728x1117, 2560x1440, the interface at 130 %, the page at 200 % (the window of
//            1280x800 has 640x400 then), and three phones: nothing leaves the window, nothing lies over another
//   narrow   800x600: a drag let go over the date is told over the date's own words, which wait; "undo" stands in one
//            or two lines beside the dock, also with the longest names, clear of the tray, the draft and the messages
//
// Pictures: shots-out/keys-<part>-<stop>.png.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic, SCREENSHOT_TIMEOUT_MS, type BrowserPage } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { openScene } from "./playScenes.js";

const PARTS = ["walk", "panels", "cards", "tips", "hints", "sizes", "narrow", "longest"] as const;
const TOWN = "town";
/** More controls than any page has: a walk that does not end by then goes in a ring. */
const MOST_STOPS = 140;
/** Towns with something to tell: houses worn, fallen and sick; an empty purse. */
const TROUBLED = ["care", "debt"] as const;

interface Size { readonly name: string; readonly width: number; readonly height: number; readonly touch?: true; readonly ratio?: number; readonly scale?: number }
const DESK: Size = { name: "1280x800", width: 1280, height: 800 };
const SIZES: readonly Size[] = [
  DESK, { name: "1512x945", width: 1512, height: 945 }, { name: "1728x1117", width: 1728, height: 1117 }, { name: "2560x1440", width: 2560, height: 1440 },
  { name: "1280x800-at-130", width: 1280, height: 800, scale: 130 }, { name: "1280x800-page-200", width: 640, height: 400, ratio: 2 },
  { name: "402x874", width: 402, height: 874, touch: true, ratio: 2 }, { name: "667x375", width: 667, height: 375, touch: true, ratio: 2 }, { name: "826x378", width: 826, height: 378, touch: true, ratio: 2 },
];

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;
const one = (name: string): string => `document.querySelector('${id(name)}')`;

/** Runs in the page: "undo" with each of the longest names on it, and the plates it may not lie over. */
const undoFaults = (labels: readonly string[]): string => `(() => {
  const chip = document.querySelector('${id("undo-chip")}');
  if (!chip) return ["no undo chip"];
  const out = [];
  const label = chip.querySelector("span");
  const own = label.textContent;
  for (const text of ${JSON.stringify(labels)}) {
    label.textContent = text;
    const lines = Math.round(label.getBoundingClientRect().height / parseFloat(getComputedStyle(label).lineHeight));
    const r = chip.getBoundingClientRect();
    if (lines > 2) out.push('"' + text + '" stands in ' + lines + " lines");
    if (label.scrollWidth > label.clientWidth + 1) out.push('"' + text + '" is cut');
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push("the chip leaves the window");
    for (const other of ["build-dock", "build-tray", "draft-bar", "hand-chip", "hand-bar", "voice-control", "refusal-message", "news-line", "herald-card", "overview"]) {
      const o = document.querySelector('[data-testid="' + other + '"]')?.getBoundingClientRect();
      if (o && o.width > 0 && Math.min(r.right, o.right) - Math.max(r.left, o.left) > 1 && Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top) > 1) out.push("the chip and " + other + " lie over each other");
    }
  }
  label.textContent = own;
  return [...new Set(out)];
})()`;

/** Runs in the page: what has the focus, and what is wrong with it. */
const FOCUSED = `(() => {
  const e = document.activeElement;
  if (!e || !document.getElementById("ui-root").contains(e)) return null;
  const nameOf = (one) => one.dataset?.testid ?? (one.dataset?.time ? "time-" + one.dataset.time : null);
  const name = nameOf(e) ?? e.closest("label[data-testid]")?.dataset.testid ?? (nameOf(e.closest("[data-testid]") ?? e) ?? "?") + " > " + (e.getAttribute("aria-label") ?? e.innerText ?? e.tagName).replace(/\\s+/g, " ").slice(0, 40);
  const faults = [];
  const box = e.getBoundingClientRect();
  if (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) faults.push("stands outside the window");
  const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
  if (!hit || !(e.contains(hit) || hit.contains(e) || e.closest("label")?.contains(hit))) faults.push("is covered by " + (hit ? nameOf(hit) ?? nameOf(hit.closest("[data-testid]") ?? hit) ?? hit.tagName : "nothing"));
  // The ring is the control's own, or that of the plate a hidden field belongs to.
  const ring = (one) => { const s = getComputedStyle(one); return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 1.5 && s.outlineColor !== "rgba(0, 0, 0, 0)"; };
  if (![e, e.nextElementSibling, e.parentElement, e.closest("label")].some((one) => one && ring(one))) faults.push("has no ring");
  const panel = e.closest('[aria-modal="true"], [data-testid="council"], [data-testid="herald-log"], [data-testid="build-tray"], [data-testid="inspector"], [data-testid="mission-letter"], [data-testid="question-letter"], [data-testid="status-note"], [data-testid="goals-note"]');
  return { name, faults, panel: panel?.dataset.testid ?? null, mark: (window.__stops ??= new Map(), window.__stops.has(e) ? window.__stops.get(e) : (window.__stops.set(e, window.__stops.size), window.__stops.size - 1)) };
})()`;
interface Focused { readonly name: string; readonly faults: readonly string[]; readonly panel: string | null; readonly mark: number }

/** The longest message of the Herald with its advice, each place in it filled with something long. */
function longestWords(): { readonly text: string; readonly advice: string } {
  const texts = JSON.parse(readFileSync(resolve(REPO_ROOT, "packages/content/text/ru.json"), "utf8")) as Readonly<Record<string, string>>;
  const [building = ""] = Object.entries(texts).filter(([key]) => /^building\.\w+\.name$/.test(key)).map(([, name]) => name).sort((a, b) => b.length - a.length);
  const fill = (words: string): string => words.replaceAll("{building}", building).replace(/\{\w+\}/g, "12 клеток");
  const messages = Object.entries(texts).filter(([key]) => key.startsWith("herald.") && !key.includes(".advice")).map(([key, words]) => {
    const advice = Object.entries(texts).filter(([other]) => other.startsWith(`${key.replace(/(\.many)+$/, "")}.advice`)).map(([, other]) => fill(other)).sort((a, b) => b.length - a.length)[0] ?? "";
    return { text: fill(words), advice };
  });
  const [longest] = messages.sort((a, b) => b.text.length + b.advice.length - a.text.length - a.advice.length);
  return longest ?? { text: "", advice: "" };
}

/** Runs in the page: panels that leave the window, lie over one another, or cut their words. */
const LAYOUT = `(() => {
  const out = [];
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== "hidden" ? r : null; };
  const name = (e) => e.dataset.testid ?? e.getAttribute("aria-label") ?? e.tagName;
  const NAMES = ["status-cluster", "town-strip", "goal-pills", "time-control", "menu-button", "book-button", "herald-bell", "herald-card", "news-line", "guide", "build-dock", "build-tray", "overview", "overview-open", "camera-cluster", "inspector", "council", "herald-log", "tool-strip", "draft-bar", "hint-card", "undo-chip"];
  const plates = NAMES.flatMap((n) => [...document.querySelectorAll('[data-testid="' + n + '"]')]).concat([...document.querySelectorAll("#ui-root section")]).filter((e, i, all) => all.indexOf(e) === i).map((e) => ({ e, r: seen(e) })).filter(({ r }) => r);
  for (const { e, r } of plates) if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(name(e) + " leaves the window: " + [r.left, r.top, r.right, r.bottom].map(Math.round).join(" "));
  const over = (e) => e.closest('[data-testid="council"], [data-testid="herald-log"], [data-testid="inspector"]') !== null;
  for (const [i, a] of plates.entries()) for (const b of plates.slice(i + 1)) {
    if (a.e.contains(b.e) || a.e.closest('[aria-modal="true"]') || b.e.closest('[aria-modal="true"]') || b.e.contains(a.e) || (document.documentElement.dataset.rcWindow !== "full" && (over(a.e) || over(b.e)))) continue;
    if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1.5 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1.5) out.push(name(a.e) + " and " + name(b.e) + " lie over each other");
  }
  for (const e of document.querySelectorAll("#ui-root button, #ui-root p, #ui-root h2, #ui-root h3, #ui-root span")) {
    // The bell's number stands out over its corner as it is drawn.
    if (e.closest("svg") || !seen(e) || e.clientWidth <= 1 || e.dataset.testid === "herald-bell") continue;
    const s = getComputedStyle(e);
    if (s.display !== "inline" && e.scrollWidth > e.clientWidth + 1 && (s.overflowX !== "visible" || e.tagName === "BUTTON") && s.overflowX !== "auto" && s.overflowX !== "scroll") out.push("words are cut in " + name(e.closest("[data-testid]") ?? e) + ": " + e.innerText.slice(0, 40));
  }
  return [...new Set(out)];
})()`;

export async function runKeysWalk(args: ReadonlyMap<string, string>): Promise<string[]> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const only = args.get("only")?.split(",") ?? [...PARTS];
  const problems: string[] = [];
  let part = "";
  const fail = (what: string): void => {
    const line = `${part}: ${what}`;
    if (problems.includes(line)) return;
    problems.push(line);
    console.log(`  ! ${line}`);
  };
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  if ([TOWN, ...TROUBLED].some((name) => !existsSync(resolve(folder, `${name}.json`)))) execFileSync("pnpm", ["--filter", "@rc/settler", "scenes2", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
  const server = await serveStatic(WEB_BUILD_DIR);
  const browser = await launchBrowser({ gpu: false, headed: false, channel: null });

  const visit = async (size: Size, query = "", town: string = TOWN, lang = "RU") => {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.ratio ?? 1, ...(size.touch === true ? { hasTouch: true } : {}) });
    const page: BrowserPage = await context.newPage();
    page.on("pageerror", (error) => fail(`page error: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") fail(`console error: ${message.text()}`);
    });
    // The title first: it makes the store the scene is written into.
    await page.goto(`${server.url}?title=1&picture=still&debug=1&sw=0`, { waitUntil: "load", timeout: 60_000 });
    await page.waitForFunction(`${one("title-screen")} !== null`, undefined, { timeout: 60_000 });
    await openScene(page, new URL(`${server.url}?debug=1&sw=0&dpr=1&lang=${lang}${query}`), folder, town);
    const ask = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
    const there = (name: string): Promise<boolean> => ask<boolean>(`(${one(name)}?.getClientRects().length ?? 0) > 0`);
    const until = async (expression: string, what: string, timeout = 15_000): Promise<boolean> => {
      try {
        await page.waitForFunction(expression, undefined, { timeout });
        return true;
      } catch {
        fail(what);
        return false;
      }
    };
    const key = async (name: string, wait = 60): Promise<void> => {
      await page.keyboard.press(name);
      await sleep(wait);
    };
    const shoot = async (name: string): Promise<void> => {
      const file = resolve(SHOTS_OUT_DIR, `keys-${name}.png`);
      writeFileSync(file, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
      console.log(file);
    };
    const focused = (): Promise<Focused | null> => ask<Focused | null>(FOCUSED);
    /** Puts the focus on a control, as the player's Tab presses have brought it there: the order is judged by the part "walk". */
    const goTo = async (name: string): Promise<boolean> => {
      for (let i = 0; i < MOST_STOPS; i++) {
        if ((await focused())?.name === name) return true;
        await key("Tab", 15);
      }
      fail(`Tab does not reach ${name}`);
      return false;
    };
    // The line of facts of `debug=1` is not of the game and lies over the status.
    await ask('void document.getElementById("view-facts")?.remove()');
    if (!(await ask<boolean>("window.__game.paused"))) await key("Space", 400);
    // The words of the voice end by themselves; what the walk reads is the town at rest.
    await sleep(1200);
    return { context, page, ask, there, until, key, shoot, focused, goTo };
  };
  type Visit = Awaited<ReturnType<typeof visit>>;

  /** Tab until the focus leaves the interface or comes round. Every stop is judged. */
  const tabThrough = async (v: Visit, where: string): Promise<{ readonly stops: string[]; readonly round: boolean }> => {
    const stops: string[] = [];
    const marks = new Set<number>();
    const first = await v.focused();
    if (first !== null) {
      stops.push(first.name);
      marks.add(first.mark);
    }
    for (let i = 0; i < MOST_STOPS; i++) {
      await v.key("Tab", 25);
      const now = await v.focused();
      // The map itself is the page's first stop.
      if (now === null && stops.length === 0 && i === 0) continue;
      if (now === null) return { stops, round: false };
      for (const fault of now.faults) fail(`${where}: ${now.name} ${fault}`);
      if (marks.has(now.mark)) return { stops, round: true };
      marks.add(now.mark);
      stops.push(now.name);
    }
    fail(`${where}: Tab finds no end`);
    return { stops, round: false };
  };

  try {
    if (only.includes("walk")) {
      part = "walk";
      const v = await visit(DESK);
      const { stops } = await tabThrough(v, "town");
      console.log(`  ${String(stops.length)} stops: ${stops.join(", ")}`);
      for (const name of ["herald-bell", "menu-button", "book-button", "town-treasury", "time-pause", "camera-cluster", "dock-category-roads", "dock-demolish", "overview-open"]) {
        if (!stops.some((stop) => stop === name || stop.startsWith(`${name} >`)) && (await v.there(name))) fail(`Tab does not come to ${name}`);
      }
      const rest = await v.ask<string[]>(`[...document.querySelectorAll("#ui-root button:not([disabled]), #ui-root input:not([disabled])")].filter((e) => e.getClientRects().length > 0 && e.tabIndex >= 0 && !window.__stops?.has(e)).map((e) => e.dataset.testid ?? e.getAttribute("aria-label") ?? e.innerText)`);
      if (rest.length > 0) fail(`never reached: ${rest.join(", ")}`);
      await v.goTo("dock-category-roads");
      await v.shoot("walk-ring");
      await v.context.close();
    }

    if (only.includes("panels")) {
      part = "panels";
      const v = await visit(DESK);
      /** Opens with Enter on `opener`, walks the panel, closes with Escape: the focus is back. */
      const panel = async (opener: string, name: string, options: { readonly modal?: true; readonly inside?: () => Promise<void> } = {}): Promise<void> => {
        if (!(await v.goTo(opener))) return;
        await v.key("Enter", 500);
        if (!(await v.until(`(${one(name)}?.getClientRects().length ?? 0) > 0`, `Enter on ${opener} opens no ${name}`))) return;
        const start = await v.focused();
        if (start === null || !(await v.ask<boolean>(`${one(name)}.contains(document.activeElement)`))) fail(`${name}: the focus is on ${start?.name ?? "the map"} and not in the panel`);
        await v.shoot(`panel-${name}`);
        if (options.modal === true) {
          const { stops, round } = await tabThrough(v, name);
          console.log(`  ${name}: ${stops.join(", ")}`);
          if (!round) fail(`${name}: Tab leaves a sheet that lies over everything`);
        } else {
          const stops: string[] = [];
          for (let i = 0; i < MOST_STOPS; i++) {
            const now = await v.focused();
            if (now === null || !(await v.ask<boolean>(`${one(name)}?.contains(document.activeElement) === true`))) break;
            for (const fault of now.faults) fail(`${name}: ${now.name} ${fault}`);
            stops.push(now.name);
            await v.key("Tab", 25);
          }
          console.log(`  ${name}: ${stops.join(", ")}`);
          await v.ask(`${one(name)}?.querySelector("button:not([disabled])")?.focus()`);
        }
        if (options.inside !== undefined) await options.inside();
        await v.key("Escape", 400);
        if (await v.there(name)) fail(`${name}: Escape leaves it open`);
        const back = await v.focused();
        if (back?.name !== opener) fail(`${name}: after Escape the focus is on ${back?.name ?? "the map"} and not on ${opener}`);
      };
      await panel("herald-bell", "herald-log");
      await panel("town-treasury", "council");
      await panel("dock-category-stores_trade", "build-tray");
      await panel("book-button", "ref-book", { modal: true });
      await panel("menu-button", "game-menu", {
        modal: true,
        inside: async () => {
          // The settings are a page of the menu, and each of theirs one more: Escape goes back page by page.
          if (!(await v.goTo("menu-settings"))) return;
          await v.key("Enter", 400);
          for (const page of ["picture", "interface", "messages", "sound", "language", "controls", "data"]) {
            if (!(await v.goTo(`settings-open-${page}`))) continue;
            await v.key("Enter", 400);
            if (!(await v.there(`settings-${page}`))) fail(`settings: Enter opens no page ${page}`);
            const { stops, round } = await tabThrough(v, `settings-${page}`);
            console.log(`  settings-${page}: ${stops.join(", ")}`);
            if (!round) fail(`settings-${page}: Tab leaves the sheet`);
            if (page === "messages") {
              await v.goTo("settings-subject-daily");
              await v.key("Space", 300);
              if ((await v.ask<string>(`${one("settings-subject-daily")}.dataset.on`)) !== "yes") fail("settings-messages: Space does not turn a subject");
              await v.shoot("settings-messages");
              await v.key("Space", 200);
            }
            await v.key("Escape", 400);
            const back = await v.focused();
            if (back?.name !== `settings-open-${page}`) fail(`settings-${page}: after Escape the focus is on ${back?.name ?? "the map"}`);
          }
          await v.key("Escape", 400);
        },
      });

      // From the map: hotkeys open, the focus stays, Tab goes in, Space is the pause.
      await v.ask("document.activeElement?.blur()");
      for (const [press, name] of [["n", "herald-log"], ["2", "build-tray"]] as const) {
        await v.key(press, 500);
        if (!(await v.there(name))) {
          fail(`the key ${press} opens no ${name}`);
          continue;
        }
        if ((await v.focused()) !== null) fail(`the key ${press} takes the focus off the map`);
        const before = await v.ask<boolean>("window.__game.paused");
        await v.key("Space", 300);
        if ((await v.ask<boolean>("window.__game.paused")) === before) fail(`with ${name} open Space is no pause`);
        await v.key("Space", 300);
        await v.key("Tab", 200);
        if (!(await v.ask<boolean>(`${one(name)}.contains(document.activeElement)`))) fail(`Tab does not go into ${name}`);
        await v.key("Escape", 400);
        if (await v.there(name)) fail(`Escape leaves ${name} open`);
        if ((await v.focused()) !== null) fail(`after ${name} the focus is not on the map again`);
      }
      // One Escape, one thing: the tool first, then the tray it came from.
      await v.goTo("dock-category-stores_trade");
      await v.key("Enter", 400);
      await v.key("Enter", 400);
      const held = await v.there("hand-chip");
      await v.key("Escape", 400);
      if (held && (await v.there("hand-chip"))) fail("the first Escape does not put the tool down");
      await v.context.close();
    }

    if (only.includes("cards")) {
      part = "cards";
      for (const town of TROUBLED) for (const size of [DESK, SIZES.find((one) => one.name === "402x874") ?? DESK, SIZES.find((one) => one.name === "667x375") ?? DESK]) {
        const v = await visit(size, "", town);
        const where = `${town} ${size.name}`;
        const press = (selector: string): Promise<void> => (size.touch === true ? v.page.locator(`${selector} >> nth=0`).tap({ timeout: 15_000 }) : v.page.locator(`${selector} >> nth=0`).click({ timeout: 15_000 }));
        const seen = new Set<string>();
        let more = false;
        await v.key("Space", 200);
        for (let i = 0; i < 60; i++) {
          await sleep(500);
          const now = await v.ask<{ cards: number; topic: string; bell: string }>(`(() => { const all = [...document.querySelectorAll('${id("herald-card")}, ${id("news-line")}')]; return { cards: all.length, topic: all[0]?.dataset.topic ?? "", bell: ${one("herald-bell")}?.dataset.gravest ?? "" }; })()`);
          if (now.cards > 1) fail(`${where}: ${String(now.cards)} cards at once`);
          if (now.cards === 0) continue;
          if (!seen.has(now.topic)) {
            seen.add(now.topic);
            for (const fault of await v.ask<string[]>(LAYOUT)) fail(`${where}: ${fault}`);
            if (seen.size === 1) await v.shoot(`cards-${town}-${size.name}`);
          }
          if (more) continue;
          // What came beside the card is one press away: the journal opens and the card is not said twice.
          if (await v.there("news-open")) await press(id("news-open")).catch(() => undefined);
          if (!(await v.there("herald-card-more"))) continue;
          more = await press(id("herald-card-more")).then(() => true, () => false);
          if (!more) continue;
          await sleep(400);
          if (!(await v.there("herald-log")) || (await v.there("herald-card"))) fail(`${where}: "more" on the card does not open the journal in the card's place`);
          for (const fault of await v.ask<string[]>(LAYOUT)) fail(`${where}: the journal: ${fault}`);
          await v.shoot(`cards-${town}-${size.name}-journal`);
          await press(id("herald-log-close"));
        }
        const bell = await v.ask<string>(`${one("herald-bell")}?.dataset.gravest ?? ""`);
        if (town === "debt" && bell !== "warning" && bell !== "danger") fail(`${where}: a town in debt has a bell that shows "${bell}"`);
        console.log(`  ${where}: ${[...seen].join("; ")}; the bell shows "${bell}"${more ? "" : " (nothing came beside a card)"}`);
        await v.context.close();
      }
    }

    if (only.includes("tips")) {
      part = "tips";
      const v = await visit(DESK);
      const text = (): Promise<string> => v.ask<string>(`${one("tip")}?.innerText ?? ""`);
      for (const [name, stop] of [["status-cluster", "status"], ["town-strip", "strip"], ["herald-bell", "bell"], ["menu-button", "menu"]] as const) {
        const target = await v.ask<{ x: number; y: number } | null>(`(() => { const box = ${one(name)}; const e = box?.matches("[title]") ? box : box?.querySelector("[title]"); const r = e?.getBoundingClientRect(); return r ? { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 } : null; })()`);
        if (target === null) {
          fail(`${name} has no words`);
          continue;
        }
        await v.page.mouse.move(target.x, target.y);
        // The words come after a rest of half a second; a busy machine may need longer to draw them.
        let first = "";
        for (let waited = 0; first === "" && waited < 3000; waited += 100) {
          await sleep(100);
          first = await text();
        }
        await sleep(1300);
        const second = await text();
        console.log(`  ${name}: "${first.replace(/\n/g, " | ")}" then "${second.replace(/\n/g, " | ")}"`);
        if (first === "") fail(`${name}: no words after a rest of the pointer`);
        if (!second.startsWith(first)) fail(`${name}: the second step is not the first one with more`);
        await v.shoot(`tip-${stop}`);
        await v.page.mouse.move(640, 420);
        await sleep(200);
        if ((await text()) !== "") fail(`${name}: the words stay when the pointer has left`);
      }
      await v.context.close();
      const phone = await visit(SIZES.find((size) => size.name === "402x874") ?? DESK);
      await phone.ask(`(() => { const e = ${one("herald-bell")}; const r = e.getBoundingClientRect(); const at = { bubbles: true, cancelable: true, pointerType: "touch", isPrimary: true, pointerId: 7, clientX: r.left + 20, clientY: r.top + 20 }; e.dispatchEvent(new PointerEvent("pointerdown", at)); setTimeout(() => { e.dispatchEvent(new PointerEvent("pointerup", at)); e.click(); }, 800); })()`);
      await sleep(1200);
      if (!(await phone.there("tip"))) fail("a held finger brings no words");
      if (await phone.there("herald-log")) fail("a held finger opens the log as well");
      await phone.shoot("tip-held");
      await phone.context.close();
    }

    if (only.includes("hints")) {
      part = "hints";
      for (const size of [DESK, SIZES.find((one) => one.name === "402x874") ?? DESK, SIZES.find((one) => one.name === "667x375") ?? DESK]) {
        const v = await visit(size, "&hints=1");
        const seen: string[] = [];
        for (let i = 0; i < 40 && seen.length === 0; i++) {
          const now = await v.ask<string | null>(`${one("hint-card")}?.dataset.hint ?? null`);
          if (now !== null) seen.push(now);
          else await sleep(250);
        }
        if (seen.length === 0) fail(`${size.name}: no hint comes in a town at rest`);
        else {
          console.log(`  ${size.name}: ${String(seen[0])}: ${await v.ask<string>(`${one("hint-card")}.innerText`)}`);
          await v.shoot(`hint-${size.name}`);
          for (const fault of await v.ask<string[]>(LAYOUT)) if (fault.includes("hint-card")) fail(`${size.name}: ${fault}`);
          if ((await v.focused()) !== null) fail(`${size.name}: a hint takes the focus`);
          await (size.touch === true ? v.page.locator(id("hint-dismiss")).tap() : v.page.locator(id("hint-dismiss")).click());
          await sleep(1500);
          if (await v.there("hint-card")) fail(`${size.name}: another hint comes at once after the first`);
          // The next two need a service building in hand, and the pause between two hints.
          if (size.name !== "667x375") {
            const press = (name: string): Promise<void> => (size.touch === true ? v.page.locator(id(name)).tap({ timeout: 15_000 }) : v.page.locator(id(name)).click({ timeout: 15_000 }));
            await press("dock-category-water_food");
            await press("build-card-carrier_station");
            const both = [["turn", '[data-testid="draft-turn"], [data-testid="hand-turn"]'], ["layers", '[data-testid="layer-offer"], [data-testid="hand-layer"]']] as const;
            // A finger has a button to turn with only when a place is marked: the layer comes first there.
            for (const [name, target] of size.touch === true ? [both[1], both[0]] : both) {
              if (size.touch === true && name === "turn") {
                await v.page.touchscreen.tap(Math.round(size.width * 0.6), Math.round(size.height * 0.75));
                await v.until(`${one("draft-turn")} !== null`, `${size.name}: a tap marks no place`);
              }
              if (!(await v.until(`${one("hint-card")}?.dataset.hint === "${name}"`, `${size.name}: the hint "${name}" does not come`, 70_000))) {
                await v.shoot(`hint-${name}-${size.name}-missing`);
                break;
              }
              await sleep(300);
              const away = await v.ask<number>(`(() => { const c = ${one("hint-card")}.getBoundingClientRect(); return Math.min(...[...document.querySelectorAll('${target}')].map((e) => { const r = e.getBoundingClientRect(); const bar = e.closest('${id("draft-bar")}')?.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width, top: bar?.top ?? r.top, bottom: bar?.bottom ?? r.bottom }; }).filter((r) => r.width > 0).map((r) => Math.max(c.left - r.right, r.left - c.right, c.top - r.bottom, r.top - c.bottom))); })()`);
              if (away < 0 || away > 24) fail(`${size.name}: the hint "${name}" stands ${away.toFixed(0)} px from its button`);
              await v.shoot(`hint-${name}-${size.name}`);
              if (!(await v.there("hand-put-away")) && size.touch === true) fail(`${size.name}: a hint took the tool out of the hand`);
              await press("hint-dismiss");
            }
          }
        }
        await v.context.close();
      }
    }

    if (only.includes("sizes")) {
      part = "sizes";
      for (const size of SIZES) {
        if (args.has("size") && args.get("size") !== size.name) continue;
        const v = await visit(size);
        if (size.scale !== undefined) await v.ask(`document.documentElement.style.fontSize = "${String(size.scale)}%"`);
        await sleep(600);
        const judge = async (stop: string): Promise<void> => {
          await sleep(500);
          for (const fault of await v.ask<string[]>(LAYOUT)) fail(`${size.name}, ${stop}: ${fault}`);
          await v.shoot(`size-${size.name}-${stop}`);
        };
        const press = async (name: string): Promise<boolean> => {
          if (!(await v.there(name))) return false;
          await (size.touch === true ? v.page.locator(id(name)).tap({ timeout: 15_000 }) : v.page.locator(id(name)).click({ timeout: 15_000 }));
          return true;
        };
        await judge("town");
        for (const [name, stop] of [["dock-category-stores_trade", "tray"], ["town-treasury", "council"], ["herald-bell", "log"], ["book-button", "book"]] as const) {
          if (!(await press(name))) continue;
          await judge(stop);
          await v.key("Escape", 400);
        }
        await v.context.close();
      }
    }
    if (only.includes("longest")) {
      // The longest message there is, on a card that is held, with the tray, the guide's line and the
      // overview open around it: it reaches over nothing in any window, nor with a larger interface.
      part = "longest";
      const WIDE = [[1280, 800], [1440, 900], [1024, 768], [800, 600], [820, 1180], [826, 378], [667, 375]] as const;
      const UPRIGHT = [[402, 874], [360, 740]] as const;
      if (!existsSync(resolve(folder, "r1-fire.json"))) execFileSync("pnpm", ["--filter", "@rc/settler", "round1-scenes", "--out", folder], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
      // An upright phone has a card for a warning only, and in that town a house takes fire at once; the other has the plates of mission 2.
      for (const [town, windows] of [["debt", WIDE], ["r1-fire", UPRIGHT]] as const) {
        const v = await visit(DESK, "", town);
        await v.key("Space", 200);
        if (await v.until(`${one("herald-card")} !== null`, `the town "${town}" has no card`, 240_000)) {
          // The page itself keeps a pointer on the card wherever the window's arrangement puts it. (That a real pointer and
          // the focus hold it is walked in messages.ts.)
          await v.ask(`void setInterval(() => {
            const r = (${one("herald-card")} ?? ${one("news-line")})?.getBoundingClientRect();
            if (r) document.documentElement.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse", clientX: r.left + 12, clientY: r.top + 12 }));
          }, 50)`);
          if (!(await v.ask<boolean>("window.__game.paused"))) await v.page.keyboard.press("Space");
          await v.until("window.__game.paused", "the clock does not stand");
          const words = longestWords();
          console.log(`  the longest message has ${String(words.text.length + words.advice.length)} letters`);
          /** The words are put on the card that stands: which message comes is chance, how long one can be is not. */
          const speak = (): Promise<boolean> => v.ask<boolean>(`(() => {
            const card = ${one("herald-card")};
            const text = card?.querySelector('[data-value="text"]');
            if (!text) return false;
            text.textContent = ${JSON.stringify(words.text)};
            let advice = card.querySelector('[data-value="advice"]');
            if (!advice) { advice = text.cloneNode(false); advice.dataset.value = "advice"; text.after(advice); }
            advice.textContent = ${JSON.stringify(words.advice)};
            return true;
          })()`);
          const show = async (name: string, opener: string): Promise<void> => {
            if (!(await v.there(name)) && (await v.there(opener))) await v.ask(`(${one(opener)}.click(), null)`);
          };
          for (const [width, height] of windows) for (const scale of [100, 115, 130]) {
            const where = `${String(width)}x${String(height)} at ${String(scale)} %`;
            await v.page.setViewportSize({ width, height });
            await v.ask(`document.documentElement.style.fontSize = "${String(scale)}%"`);
            await sleep(700);
            const tall = await v.ask<boolean>("document.documentElement.dataset.rcWindow === 'tall'");
            // In a tall window news is one line first; pressed, it is the card.
            if (tall && (await v.there("news-open"))) await v.ask(`(${one("news-open")}.click(), null)`);
            if (tall) await v.until(`${one("herald-card")} !== null`, `${where}: the line does not open its card`);
            for (const tray of (await v.ask<string>("document.documentElement.dataset.rcWindow ?? 'full'")) === "full" ? [false, true] : [false]) {
              await show("guide", "guide-restore");
              await show("overview", "overview-open");
              if (tray !== (await v.there("build-tray"))) await v.ask(`(${one("dock-category-stores_trade")}.click(), null)`);
              await sleep(500);
              if (!(await speak())) {
                fail(`${where}: the card is gone`);
                continue;
              }
              await sleep(300);
              for (const fault of await v.ask<string[]>(LAYOUT)) if (fault.includes("herald-card") || fault.includes("overview")) fail(`${where}${tray ? ", tray" : ""}: ${fault}`);
              const cut = await v.ask<number>(`(() => { const e = ${one("herald-card")}?.querySelector('[data-value="text"]')?.closest("section > div"); return e ? e.scrollHeight - e.clientHeight : 0; })()`);
              if (cut > 1) console.log(`  ${where}${tray ? ", tray" : ""}: ${String(cut)} px of the words scroll`);
              if (scale === 130) await v.shoot(`longest-${String(width)}x${String(height)}${tray ? "-tray" : ""}`);
            }
          }
        }
        await v.context.close();
      }
    }
    if (only.includes("narrow")) {
      part = "narrow";
      const NARROW: Size = { name: "800x600", width: 800, height: 600 };
      for (const [lang, size] of [["RU", NARROW], ["en", NARROW], ["RU", { ...NARROW, name: "800x600-touch", touch: true }]] as readonly (readonly [string, Size])[]) {
        const v = await visit(size, "", TOWN, lang);
        const where = `${size.name}, ${lang}`;
        const touch = size.touch === true;
        const texts = JSON.parse(readFileSync(resolve(REPO_ROOT, `packages/content/text/${lang.toLowerCase()}.json`), "utf8")) as Readonly<Record<string, string>>;
        const longest = Object.entries(texts).filter(([key]) => /^(building|road)\.\w+\.name$/.test(key)).map(([, name]) => name).sort((a, b) => b.length - a.length).slice(0, 4);
        const labels = longest.map((name) => String(texts["ui.undo.label"]).replace("{what}", name));
        const press = async (name: string): Promise<void> => {
          await (touch ? v.page.locator(id(name)).tap({ timeout: 15_000 }) : v.page.locator(id(name)).click({ timeout: 15_000 }));
          await sleep(300);
        };
        if (await v.there("guide-dismiss")) await press("guide-dismiss");
        await press("dock-category-roads");
        await press("build-card-road_dirt");
        if (!touch) {
          // A drag let go over the date: the reason is said there, and the date's own words wait for it.
          const date = await v.ask<{ x: number; y: number }>(`(() => { const r = ${one("status-cluster")}.querySelector("button").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
          const letGo = async (x: number, y: number): Promise<void> => {
            await v.page.mouse.move(size.width / 2, size.height / 2);
            await v.page.mouse.down();
            await v.page.mouse.move(x, y, { steps: 4 });
            await v.page.mouse.up();
          };
          await letGo(date.x, date.y);
          await sleep(2000);
          if (!(await v.there("refusal-message"))) fail(`${where}: a drag let go over the date says nothing`);
          if (await v.there("tip")) fail(`${where}: the date's words lie over the reason`);
          await v.shoot(`narrow-${size.name}-${lang}-let-go`);
          await v.until(`${one("refusal-message")} === null && ${one("tip")} !== null`, `${where}: the date's words do not come once the reason has gone`);
          await v.page.mouse.move(size.width / 2, size.height / 2);
        }
        // Places on the map until something is built.
        let built: { readonly x: number; readonly y: number } | null = null;
        for (let k = 0; k < 60 && built === null; k++) {
          const x = size.width * (0.1 + 0.08 * (k % 10));
          const y = size.height * (0.3 + 0.07 * Math.floor(k / 10));
          if (!(await v.ask<boolean>(`document.elementFromPoint(${String(x)}, ${String(y)})?.tagName === "CANVAS"`))) continue;
          if (touch) {
            await v.page.touchscreen.tap(x, y);
            await sleep(300);
            if (await v.ask<boolean>(`${one("draft-bar")}?.dataset.verdict !== "allowed"`)) continue;
            await press("draft-confirm");
          } else {
            await v.page.mouse.move(x, y);
            await v.page.mouse.down();
            await v.page.mouse.up();
          }
          await sleep(400);
          if (await v.there("undo-chip")) built = { x, y };
        }
        if (built === null) fail(`${where}: nothing could be built`);
        else {
          const judge = async (stop: string): Promise<void> => {
            await sleep(400);
            for (const fault of await v.ask<string[]>(undoFaults(labels))) fail(`${where}, ${stop}: ${fault}`);
            await v.shoot(`narrow-${size.name}-${lang}-${stop}`);
          };
          // A tap on what was just built marks a place that is refused: the draft's bar stands with its buttons.
          if (touch) await v.page.touchscreen.tap(built.x, built.y);
          await judge("undo");
          if (!touch) {
            await press("dock-category-stores_trade");
            await judge("undo-tray");
          }
        }
        await v.context.close();
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
