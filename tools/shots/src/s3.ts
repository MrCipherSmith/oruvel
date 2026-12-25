// `pnpm --filter @rc/shots s3` (M0-26, automated part): the save-persistence checks of spike
// S3 that a machine can do, in headless Chromium against the built app behind `vite preview`
// (which sends the response headers of `apps/game/public/_headers`).
//
// The page under test is the dev save panel (`?debug=1&save=only`, `apps/game/src/savePanel.ts`):
// the real `@rc/save` package on IndexedDB with a scripted city of about 2 MB of state.
// Results go to `shots-out/s3-results.json` and, as a table, to the console.
//
//   pnpm --filter @rc/shots s3                 build, then run every check
//   pnpm --filter @rc/shots s3 --no-build      reuse `apps/game/dist/web`
//   pnpm --filter @rc/shots s3 --only c,d      run some checks (ids: csp a b c hide crash d e h h2 f)
//   pnpm --filter @rc/shots s3 --headed --gpu --channel chrome     an installed Google Chrome, real GPU
//
// What this cannot show is listed in `docs/m0/s3-automated.md`: the installed app, a macOS
// restart, a real deploy, eight idle days, Safari. Those stay on the hand checklist.

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { parseArgs } from "./args.js";
import { SOFTWARE_GL_ARGS, ensureWebBuild, requirePlaywright } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";
import { runVite, startPreview, type PreviewServer } from "./preview.js";

// The members of Playwright used here, typed by hand (Playwright is a global install).
interface Download {
  saveAs(path: string): Promise<void>;
  suggestedFilename(): string;
}
interface CdpSession {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
}
interface Page {
  goto(url: string, options?: { waitUntil?: "load"; timeout?: number }): Promise<unknown>;
  reload(options?: { waitUntil?: "load"; timeout?: number }): Promise<unknown>;
  evaluate(expression: string): Promise<unknown>;
  waitForEvent(event: "download"): Promise<Download>;
  waitForEvent(event: "close" | "crash"): Promise<unknown>;
  on(event: "console", listener: (message: { type(): string; text(): string }) => void): void;
  on(event: "pageerror", listener: (error: Error) => void): void;
  on(event: "request", listener: (request: { url(): string }) => void): void;
  locator(selector: string): { setInputFiles(path: string): Promise<void>; click(): Promise<void>; isVisible(): Promise<boolean> };
  close(options?: { runBeforeUnload?: boolean }): Promise<void>;
}
interface Context {
  newPage(): Promise<Page>;
  addInitScript(script: { content: string }): Promise<void>;
  setOffline(offline: boolean): Promise<void>;
  newCDPSession(page: Page): Promise<CdpSession>;
  close(): Promise<void>;
}
interface ContextOptions {
  viewport: { width: number; height: number };
  deviceScaleFactor: number;
  acceptDownloads: boolean;
}
interface LaunchOptions {
  headless: boolean;
  args: string[];
  channel?: string;
}
interface Browser {
  newContext(options: ContextOptions): Promise<Context>;
  version(): string;
  close(): Promise<void>;
}
interface Playwright {
  chromium: {
    launch(options: LaunchOptions): Promise<Browser>;
    launchPersistentContext(userDataDir: string, options: LaunchOptions & ContextOptions): Promise<Context>;
  };
}

// What the page's `window.__save` and `window.__app` return (see savePanel.ts, main.ts).
interface Failed {
  readonly ok: false;
  readonly kind: string;
  readonly reason: string;
  readonly detail: string;
}
type Outcome<T> = ({ readonly ok: true } & T) | Failed;
interface CityInfo {
  readonly tick: number;
  readonly hash: number;
  readonly buildings: number;
  readonly walkers: number;
  readonly side: number;
}
interface Written {
  readonly slotId: string;
  readonly storedBytes: number;
  readonly hash: number;
  readonly tick: number;
  readonly ms: number;
}
interface Loaded {
  readonly slotId: string;
  readonly hash: number;
  readonly tick: number;
  readonly ms: number;
}
interface SlotRow {
  readonly slotId: string;
  readonly status: string;
  readonly storedBytes: number;
  readonly payloadEncoding: string | null;
  readonly payloadLength: number | null;
}
type Listed = Outcome<{ readonly slots: readonly SlotRow[] }>;
type Newest = Outcome<{ readonly loaded: Loaded | null; readonly damaged: readonly string[] }>;

interface CheckResult {
  readonly id: string;
  readonly title: string;
  /** False for checks that only record a value. */
  readonly mustPass: boolean;
  readonly pass: boolean;
  readonly numbers: Record<string, unknown>;
  readonly notes: string[];
}

const args = parseArgs(process.argv.slice(2));
const CITY_SIDE = Number(args.get("side") ?? "512");
const only = args.has("only") ? new Set((args.get("only") ?? "").split(",")) : null;
const launchOptions: LaunchOptions = {
  headless: !args.has("headed"),
  args: args.has("gpu") ? ["--ignore-gpu-blocklist"] : SOFTWARE_GL_ARGS,
  ...(args.has("channel") ? { channel: args.get("channel") ?? "" } : {}),
};
const contextOptions: ContextOptions = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, acceptDownloads: true };
const READY_MS = 60_000;
/** Further builds of the same app, to be picked up through the update prompt. */
const UPDATE_BUILD_IDS = ["s3-update-1", "s3-update-2"] as const;
const S3_BUILD_DIR = "dist/s3";

const playwright = requirePlaywright() as Playwright;
const workDir = mkdtempSync(join(tmpdir(), "rc-s3-"));
const consoleErrors: string[] = [];
let userAgent = "";

/** The preview server, behind a holder so that it can be stopped whatever happens. */
let previewServer: PreviewServer | null = null;
const preview = {
  get url(): string {
    return this.server.url;
  },
  get origin(): string {
    return this.server.origin;
  },
  get server(): PreviewServer {
    if (previewServer === null) {
      throw new Error("the preview server is not running");
    }
    return previewServer;
  },
  async stop(): Promise<void> {
    await previewServer?.stop();
  },
};

const hex = (hash: number): string => hash.toString(16).padStart(8, "0");
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

function watch(page: Page, label: string): void {
  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(`[${label}] ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => {
    consoleErrors.push(`[${label}] ${error.message}`);
  });
}

async function call<T>(page: Page, expression: string): Promise<T> {
  return (await page.evaluate(expression)) as T;
}

/**
 * Waits until an expression is true in the page. Playwright's own `waitForFunction` with a
 * string runs `eval` inside the page, which the content security policy forbids (as it
 * should); `evaluate` goes through the debugging protocol and is not subject to it.
 */
async function until(page: Page, expression: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      if ((await page.evaluate(`Boolean(${expression})`)) === true) {
        return;
      }
    } catch (error) {
      // The page is between two documents (a reload); try again.
      if (Date.now() > deadline) {
        throw error;
      }
    }
    if (Date.now() > deadline) {
      throw new Error(`timed out after ${String(timeoutMs)} ms waiting for: ${expression}`);
    }
    await sleep(25);
  }
}

/** Waits for the save panel; fails at once when the page reports that it could not start it. */
async function panelReady(page: Page): Promise<void> {
  await until(page, "(window.__save && window.__save.ready === true) || (window.__app && window.__app.shellError !== null)", READY_MS);
  const shellError = await call<string | null>(page, "window.__app ? window.__app.shellError : null");
  if (shellError !== null) {
    throw new Error(`the page could not start the save panel: ${shellError}`);
  }
}

/** Opens the save panel without the 3D view. `query` is appended as it is ("&name=value"). */
async function openPanel(context: Context, label: string, query = ""): Promise<Page> {
  const page = await context.newPage();
  watch(page, label);
  await page.goto(`${preview.url}?debug=1&save=only${query}`, { waitUntil: "load", timeout: READY_MS });
  await panelReady(page);
  return page;
}

/** Browsers started on a profile folder. Each is its own process, so a failed check must not leave one behind. */
const persistentContexts: Context[] = [];

async function persistentContext(name: string): Promise<Context> {
  const context = await playwright.chromium.launchPersistentContext(join(workDir, name), { ...launchOptions, ...contextOptions });
  persistentContexts.push(context);
  return context;
}

/** Closes every profile-folder browser that is still open. Closing twice is harmless. */
async function closePersistentContexts(): Promise<void> {
  for (const context of persistentContexts.splice(0)) {
    await context.close().catch(() => undefined);
  }
}

async function storageAnswers(page: Page): Promise<Record<string, unknown>> {
  return {
    persistedBefore: await call(page, "window.__save.persisted()"),
    persist: await call(page, "window.__save.persist()"),
    persistedAfter: await call(page, "window.__save.persisted()"),
    estimate: await call(page, "window.__save.estimate()"),
  };
}

/** Content security policy, cache headers and "own origin only", with the 3D view running. */
async function checkHeaders(browser: Browser): Promise<CheckResult> {
  const notes: string[] = [];
  const context = await browser.newContext(contextOptions);
  try {
    await context.addInitScript({
      content:
        "window.__cspViolations = []; document.addEventListener('securitypolicyviolation', (e) => { window.__cspViolations.push(e.violatedDirective + ' ' + e.blockedURI); });",
    });
    const page = await context.newPage();
    const errors: string[] = [];
    const requests: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(message.text());
      }
    });
    page.on("pageerror", (error) => {
      errors.push(error.message);
    });
    page.on("request", (request) => {
      requests.push(request.url());
    });
    await page.goto(`${preview.url}?debug=1&scene=base&kit=1&time=12&size=960x540&dpr=1&overlay=0&save=1`, { waitUntil: "load", timeout: READY_MS });
    await until(page, "window.__spike && (window.__spike.ready || window.__spike.error)", 120_000);
    await panelReady(page);
    const sceneError = await call<string | null>(page, "window.__spike.error");
    const frame = await call<number>(page, "window.__spike.stats.frame");
    await until(page, `window.__spike.stats.frame >= ${String(frame + 3)}`, READY_MS);
    const stats = await call<{ drawCalls?: number }>(page, "JSON.parse(JSON.stringify(window.__spike.stats))");
    const kitModels = await call<number>(page, "window.__spike.info.kitModels.length");
    await until(page, "window.__app.update.offlineReady === true", READY_MS);
    // A save while the 3D view is drawing: every asynchronous step of the save waits its turn behind frames.
    await call(page, `window.__save.newCity(${String(CITY_SIDE)}, 707)`);
    const city = await call<CityInfo>(page, "window.__save.step(30)");
    const saved = await call<Outcome<Written>>(page, "window.__save.autosave()");
    const loaded = await call<Newest>(page, "window.__save.loadNewest()");
    const savedWhileDrawing = saved.ok && loaded.ok && loaded.loaded !== null && loaded.loaded.hash === city.hash;
    const violations = await call<string[]>(page, "window.__cspViolations");
    const foreign = requests.filter((url) => !url.startsWith(preview.origin) && !url.startsWith("blob:") && !url.startsWith("data:"));

    // Negative control on a second page: an inline script must be refused, or the policy is not in force.
    const probe = await context.newPage();
    await probe.goto(`${preview.url}?debug=1&save=only&sw=0`, { waitUntil: "load", timeout: READY_MS });
    await panelReady(probe);
    await probe.evaluate("(() => { const s = document.createElement('script'); s.textContent = 'window.__inlineRan = true'; document.head.append(s); })()");
    await sleep(100);
    const inlineRan = await call<boolean>(probe, "window.__inlineRan === true");
    const probeViolations = await call<string[]>(probe, "window.__cspViolations");

    const header = async (path: string, name: string): Promise<string | null> => (await fetch(`${preview.origin}${path}`)).headers.get(name);
    const indexHtml = await (await fetch(preview.url)).text();
    const hashedAsset = /assets\/[^"']+\.js/.exec(indexHtml)?.[0] ?? "";
    const headers = {
      csp: await header("/", "content-security-policy"),
      index: await header("/", "cache-control"),
      indexHtml: await header("/index.html", "cache-control"),
      serviceWorker: await header("/sw.js", "cache-control"),
      manifest: await header("/manifest.webmanifest", "cache-control"),
      hashedAsset: await header(`/${hashedAsset}`, "cache-control"),
    };
    const cacheOk =
      headers.index === "no-cache" && headers.indexHtml === "no-cache" && headers.serviceWorker === "no-cache" &&
      headers.manifest === "no-cache" && (headers.hashedAsset ?? "").includes("immutable");
    if (errors.length > 0) {
      notes.push(`console errors: ${errors.join(" | ")}`);
    }
    const pass =
      sceneError === null && savedWhileDrawing && errors.length === 0 && violations.length === 0 && foreign.length === 0 && !inlineRan &&
      probeViolations.length > 0 && cacheOk && (headers.csp ?? "").includes("default-src 'self'");
    return {
      id: "csp",
      title: "3D view and save panel run under the content security policy; cache headers; own origin only",
      mustPass: true,
      pass,
      numbers: {
        sceneError,
        framesDrawn: frame,
        drawCalls: stats.drawCalls ?? null,
        kitModelsLoaded: kitModels,
        saveAndLoadWhileDrawing: savedWhileDrawing,
        saveMsWhileDrawing: saved.ok ? saved.ms : saved.reason,
        loadMsWhileDrawing: loaded.ok && loaded.loaded ? loaded.loaded.ms : null,
        consoleErrors: errors.length,
        cspViolations: violations,
        requests: requests.length,
        requestsToOtherOrigins: foreign,
        inlineScriptRan: inlineRan,
        inlineScriptViolations: probeViolations,
        headers,
        hashedAsset,
      },
      notes: [
        ...notes,
        "saveMsWhileDrawing is with software WebGL, where one frame takes most of the main thread; compare with saveMs of check (a), taken without the 3D view.",
      ],
    };
  } finally {
    await context.close();
  }
}

/** (a) Save, reload the page, load. */
async function checkReload(browser: Browser): Promise<{ result: CheckResult; storage: Record<string, unknown> }> {
  const context = await browser.newContext(contextOptions);
  try {
    const page = await openPanel(context, "a");
    userAgent = await call<string>(page, "navigator.userAgent");
    const storage = await storageAnswers(page);
    await call(page, `window.__save.newCity(${String(CITY_SIDE)}, 101)`);
    const city = await call<CityInfo>(page, "window.__save.step(200)");
    const saved = await call<Outcome<Written>>(page, 'window.__save.save("s3/manual/a")');
    const auto = await call<Outcome<Written>>(page, "window.__save.autosave()");
    const listed = await call<Listed>(page, "window.__save.list()");
    await page.reload({ waitUntil: "load", timeout: READY_MS });
    await panelReady(page);
    const fresh = await call<CityInfo>(page, "window.__save.info()");
    const loaded = await call<Outcome<Loaded>>(page, 'window.__save.load("s3/manual/a")');
    const newest = await call<Newest>(page, "window.__save.loadNewest()");
    const manual = listed.ok ? listed.slots.find((slot) => slot.slotId === "s3/manual/a") : undefined;
    const pass =
      saved.ok && auto.ok && fresh.hash !== city.hash && loaded.ok && loaded.hash === city.hash &&
      newest.ok && newest.loaded !== null && newest.loaded.hash === city.hash;
    return {
      storage,
      result: {
        id: "a",
        title: "Save, reload the page, load: state hash identical",
        mustPass: true,
        pass,
        numbers: {
          hashSaved: hex(city.hash),
          hashLoadedManual: loaded.ok ? hex(loaded.hash) : loaded.reason,
          hashLoadedNewestAutosave: newest.ok && newest.loaded ? hex(newest.loaded.hash) : null,
          hashOfFreshPageBeforeLoad: hex(fresh.hash),
          tick: city.tick,
          buildings: city.buildings,
          walkers: city.walkers,
          payloadBytes: manual?.payloadLength ?? null,
          storedBytes: manual?.storedBytes ?? null,
          encoding: manual?.payloadEncoding ?? null,
          saveMs: saved.ok ? saved.ms : null,
          loadMs: loaded.ok ? loaded.ms : null,
        },
        notes: [],
      },
    };
  } finally {
    await context.close();
  }
}

/** (b) Save, close the browser, start it again on the same profile folder, load. */
async function checkRestart(): Promise<{ result: CheckResult; storage: Record<string, unknown> }> {
  let context = await persistentContext("profile-b");
  let page = await openPanel(context, "b");
  const storage = await storageAnswers(page);
  await call(page, `window.__save.newCity(${String(CITY_SIDE)}, 202)`);
  const city = await call<CityInfo>(page, "window.__save.step(150)");
  const saved = await call<Outcome<Written>>(page, 'window.__save.save("s3/manual/b")');
  const auto = await call<Outcome<Written>>(page, "window.__save.autosave()");
  await context.close();

  context = await persistentContext("profile-b");
  try {
    page = await openPanel(context, "b");
    const listed = await call<Listed>(page, "window.__save.list()");
    const loaded = await call<Outcome<Loaded>>(page, 'window.__save.load("s3/manual/b")');
    const newest = await call<Newest>(page, "window.__save.loadNewest()");
    storage["persistedAfterRestart"] = await call(page, "window.__save.persisted()");
    const pass =
      saved.ok && auto.ok && listed.ok && listed.slots.length === 2 && loaded.ok && loaded.hash === city.hash &&
      newest.ok && newest.loaded !== null && newest.loaded.hash === city.hash;
    return {
      storage,
      result: {
        id: "b",
        title: "Save, close the browser, reopen the same profile folder: save present, hash identical",
        mustPass: true,
        pass,
        numbers: {
          hashSaved: hex(city.hash),
          hashLoadedManual: loaded.ok ? hex(loaded.hash) : loaded.reason,
          hashLoadedNewestAutosave: newest.ok && newest.loaded ? hex(newest.loaded.hash) : null,
          slotsAfterRestart: listed.ok ? listed.slots.length : listed.reason,
        },
        notes: [],
      },
    };
  } finally {
    await context.close();
  }
}

type Interruption = "close" | "pagehide" | "crash";

const INTERRUPTIONS: Record<Interruption, { id: string; title: string; delaysMs: readonly number[] }> = {
  close: {
    id: "c",
    title: "Start an autosave, close the page at once (20 trials): newest loadable save is the new one or the intact previous one",
    delaysMs: [0, 0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 20, 25, 30, 40, 50, 60, 80],
  },
  pagehide: {
    id: "hide",
    title: "Close the page with unsaved changes, autosave left to the pagehide handler (20 trials)",
    delaysMs: new Array<number>(20).fill(0),
  },
  crash: {
    id: "crash",
    title: "Start an autosave, crash the tab's process (10 trials)",
    delaysMs: [0, 2, 4, 6, 8, 12, 16, 24, 40, 80],
  },
};

/** The page starts its autosave this long after being told to, so that the harness can cut in early. */
const SAVE_START_MS = 30;
const START_SAVE_LATER = `window.setTimeout(() => void window.__save.autosave(), ${String(SAVE_START_MS)})`;
/** Counts the leave events the browser delivers, in a place that a dying page can still write to. */
const COUNT_LEAVE_EVENTS = `
  const bump = (name) => { try { localStorage.setItem(name, String(Number(localStorage.getItem(name) ?? "0") + 1)); } catch {} };
  window.addEventListener("pagehide", () => bump("s3-pagehide"));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") bump("s3-hidden"); });
`;

/**
 * (c) and its two relatives. Each trial changes the city, starts a save and takes the page
 * away; the next page load must find a newest save that loads and is either the interrupted
 * one, whole, or the one before it. Runs on a profile folder on disk.
 */
async function checkInterrupted(kind: Interruption): Promise<CheckResult> {
  const { id, title, delaysMs } = INTERRUPTIONS[kind];
  const context = await persistentContext(`profile-${id}`);
  const notes: string[] = [];
  const failures: string[] = [];
  const outcomes: string[] = [];
  let landed = 0;
  let kept = 0;
  let mostDamaged = 0;
  try {
    await context.addInitScript({ content: COUNT_LEAVE_EVENTS });
    let page = await openPanel(context, id);
    await call(page, `window.__save.newCity(${String(CITY_SIDE)}, 303)`);
    await call(page, "window.__save.step(50)");
    const first = await call<Outcome<Written>>(page, "window.__save.autosave()");
    if (!first.ok) {
      throw new Error(`the first autosave failed: ${first.reason} ${first.detail}`);
    }
    let lastGood = first.hash;
    let pending: number | null = null;
    await page.close();

    for (let trial = 0; trial <= delaysMs.length; trial++) {
      page = await openPanel(context, id);
      const newest = await call<Newest>(page, "window.__save.loadNewest()");
      mostDamaged = Math.max(mostDamaged, newest.ok ? newest.damaged.length : 0);
      if (trial > 0) {
        if (!newest.ok || newest.loaded === null) {
          failures.push(`trial ${String(trial)}: no loadable save (${newest.ok ? "ring empty or all damaged" : newest.reason})`);
          outcomes.push("NONE");
        } else if (pending !== null && newest.loaded.hash === pending) {
          landed++;
          lastGood = pending;
          outcomes.push("new");
        } else if (newest.loaded.hash === lastGood) {
          kept++;
          outcomes.push("previous");
        } else {
          failures.push(`trial ${String(trial)}: the newest save has hash ${hex(newest.loaded.hash)}, neither the new nor the previous one`);
          outcomes.push("UNKNOWN");
        }
      }
      if (trial === delaysMs.length) {
        break;
      }
      if (kind !== "pagehide") {
        await page.evaluate("window.__save.saveOnHide = false");
      }
      pending = (await call<CityInfo>(page, `window.__save.step(${String(3 + trial)})`)).hash;
      const delay = delaysMs[trial] ?? 0;
      if (kind === "pagehide") {
        const closed = page.waitForEvent("close");
        await page.close({ runBeforeUnload: true });
        await closed;
      } else if (kind === "close") {
        await page.evaluate(START_SAVE_LATER);
        await sleep(SAVE_START_MS + delay);
        await page.close();
      } else {
        const cdp = await context.newCDPSession(page);
        const crashed = page.waitForEvent("crash");
        await page.evaluate(START_SAVE_LATER);
        await sleep(SAVE_START_MS + delay);
        void cdp.send("Page.crash").catch(() => undefined);
        await crashed;
        await page.close();
      }
    }

    // Every slot left behind must load or be marked damaged; none may be silently unreadable.
    const listed = await call<Listed>(page, "window.__save.list()");
    let loadable = 0;
    const slots = listed.ok ? listed.slots : [];
    for (const slot of slots) {
      const loaded = await call<Outcome<Loaded>>(page, `window.__save.load(${JSON.stringify(slot.slotId)})`);
      if (loaded.ok) {
        loadable++;
      } else {
        notes.push(`slot ${slot.slotId} does not load: ${loaded.reason}`);
      }
    }
    notes.push(...failures);
    const pagehideEvents = Number(await call<string | null>(page, 'localStorage.getItem("s3-pagehide")'));
    const hiddenEvents = Number(await call<string | null>(page, 'localStorage.getItem("s3-hidden")'));
    return {
      id,
      title,
      mustPass: true,
      pass: failures.length === 0 && loadable > 0 && loadable === slots.length,
      numbers: {
        trials: delaysMs.length,
        newSaveComplete: landed,
        previousSaveIntact: kept,
        noLoadableSave: failures.length,
        slotsAtEnd: slots.length,
        slotsLoadableAtEnd: loadable,
        mostDamagedSlotsSeen: mostDamaged,
        pagehideEventsDelivered: pagehideEvents,
        visibilityHiddenEventsDelivered: hiddenEvents,
        msAfterSaveStart: kind === "pagehide" ? null : delaysMs,
        outcomes,
      },
      notes,
    };
  } finally {
    await context.close();
  }
}

/** (d) Export to a file, clear the site's data, import the file. */
async function checkExportImport(browser: Browser): Promise<CheckResult> {
  const context = await browser.newContext(contextOptions);
  try {
    const page = await openPanel(context, "d");
    await call(page, `window.__save.newCity(${String(CITY_SIDE)}, 404)`);
    const city = await call<CityInfo>(page, "window.__save.step(120)");
    const saved = await call<Outcome<Written>>(page, 'window.__save.save("s3/manual/d")');
    const download = page.waitForEvent("download");
    const exported = await call<Outcome<{ fileName: string; bytes: number }>>(page, 'window.__save.exportSlot("s3/manual/d")');
    const file = join(workDir, "export.rcsave");
    const downloaded = await download;
    await downloaded.saveAs(file);
    const fileBytes = readFileSync(file);

    const cdp = await context.newCDPSession(page);
    await cdp.send("Storage.clearDataForOrigin", { origin: preview.origin, storageTypes: "all" });
    await page.reload({ waitUntil: "load", timeout: READY_MS });
    await panelReady(page);
    const afterClear = await call<Listed>(page, "window.__save.list()");

    await page.locator("#save-import").setInputFiles(file);
    await until(page, "window.__save.imports === 1", READY_MS);
    const imported = await call<Outcome<Written>>(page, "window.__save.lastImport");
    const loaded: Outcome<Loaded> = imported.ok
      ? await call<Outcome<Loaded>>(page, `window.__save.load(${JSON.stringify(imported.slotId)})`)
      : imported;

    // A file with one bit changed must be refused, and nothing may be stored for it.
    const tampered = Uint8Array.from(fileBytes);
    const at = tampered.length >> 1;
    tampered[at] = (tampered[at] ?? 0) ^ 0x10;
    const tamperedFile = join(workDir, "tampered.rcsave");
    writeFileSync(tamperedFile, tampered);
    await page.locator("#save-import").setInputFiles(tamperedFile);
    await until(page, "window.__save.imports === 2", READY_MS);
    const refused = await call<Outcome<Written>>(page, "window.__save.lastImport");
    const afterTampered = await call<Listed>(page, "window.__save.list()");

    const pass =
      saved.ok && exported.ok && fileBytes.length === exported.bytes && afterClear.ok && afterClear.slots.length === 0 &&
      imported.ok && loaded.ok && loaded.hash === city.hash && !refused.ok && afterTampered.ok && afterTampered.slots.length === 1;
    return {
      id: "d",
      title: "Export to a file, clear site data, import: state hash identical",
      mustPass: true,
      pass,
      numbers: {
        hashSaved: hex(city.hash),
        hashAfterImport: loaded.ok ? hex(loaded.hash) : loaded.reason,
        fileName: downloaded.suggestedFilename(),
        fileBytes: fileBytes.length,
        slotsAfterClear: afterClear.ok ? afterClear.slots.length : afterClear.reason,
        importedTo: imported.ok ? imported.slotId : imported.reason,
        tamperedFileRefusedWith: refused.ok ? "ACCEPTED" : refused.reason,
        slotsAfterTamperedImport: afterTampered.ok ? afterTampered.slots.length : afterTampered.reason,
      },
      notes: [],
    };
  } finally {
    await context.close();
  }
}

/** (e) No CompressionStream: saves are stored raw and still load. */
async function checkRawFallback(browser: Browser): Promise<CheckResult> {
  const context = await browser.newContext(contextOptions);
  try {
    // Runs before any page script. Only pages opened with `s3raw` lose the API, so one
    // profile can hold saves written with and without compression.
    await context.addInitScript({
      content: "if (new URLSearchParams(location.search).has('s3raw')) { delete globalThis.CompressionStream; }",
    });
    const rawPage = await openPanel(context, "e", "&s3raw=1");
    const compressionSeen = await call<string>(rawPage, "window.__save.compression");
    const streamType = await call<string>(rawPage, "typeof CompressionStream");
    await call(rawPage, `window.__save.newCity(${String(CITY_SIDE)}, 505)`);
    const city = await call<CityInfo>(rawPage, "window.__save.step(90)");
    const saved = await call<Outcome<Written>>(rawPage, 'window.__save.save("s3/manual/raw")');
    const listed = await call<Listed>(rawPage, "window.__save.list()");
    const rawSlot = listed.ok ? listed.slots.find((slot) => slot.slotId === "s3/manual/raw") : undefined;
    await rawPage.reload({ waitUntil: "load", timeout: READY_MS });
    await panelReady(rawPage);
    const loaded = await call<Outcome<Loaded>>(rawPage, 'window.__save.load("s3/manual/raw")');

    // The other directions, recorded: a raw save in a page that has gzip, and a gzip save in a page that has not.
    const gzipPage = await openPanel(context, "e");
    const rawInGzipPage = await call<Outcome<Loaded>>(gzipPage, 'window.__save.load("s3/manual/raw")');
    await call(gzipPage, "window.__save.step(10)");
    const gzipSaved = await call<Outcome<Written>>(gzipPage, 'window.__save.save("s3/manual/gzip")');
    await rawPage.reload({ waitUntil: "load", timeout: READY_MS });
    await panelReady(rawPage);
    const gzipInRawPage = await call<Outcome<Loaded>>(rawPage, 'window.__save.load("s3/manual/gzip")');
    const after = await call<Listed>(rawPage, "window.__save.list()");
    const gzipSlot = after.ok ? after.slots.find((slot) => slot.slotId === "s3/manual/gzip") : undefined;

    const pass =
      streamType === "undefined" && compressionSeen === "none" && saved.ok && rawSlot?.payloadEncoding === "none" &&
      loaded.ok && loaded.hash === city.hash && rawInGzipPage.ok && rawInGzipPage.hash === city.hash;
    const notes: string[] = [];
    if (!gzipInRawPage.ok) {
      notes.push(
        `A gzip save cannot be loaded where the API is missing (${gzipInRawPage.reason}); the slot stays "${gzipSlot?.status ?? "?"}" and is not marked damaged.`,
      );
    }
    return {
      id: "e",
      title: "CompressionStream removed before page scripts run: raw save and load work",
      mustPass: true,
      pass,
      numbers: {
        compressionSeenByPage: compressionSeen,
        hashSaved: hex(city.hash),
        hashLoaded: loaded.ok ? hex(loaded.hash) : loaded.reason,
        encoding: rawSlot?.payloadEncoding ?? null,
        storedBytes: rawSlot?.storedBytes ?? null,
        payloadBytes: rawSlot?.payloadLength ?? null,
        saveMs: saved.ok ? saved.ms : null,
        loadMs: loaded.ok ? loaded.ms : null,
        rawSaveLoadsInGzipPage: rawInGzipPage.ok && rawInGzipPage.hash === city.hash,
        gzipSaveStoredBytes: gzipSaved.ok ? gzipSaved.storedBytes : gzipSaved.reason,
        gzipSaveInPageWithoutApi: gzipInRawPage.ok ? "loads" : gzipInRawPage.reason,
        gzipSlotStatusAfterwards: gzipSlot?.status ?? null,
      },
      notes,
    };
  } finally {
    await context.close();
  }
}

/**
 * (h) A further build is picked up through the update prompt; "save, then reload" keeps the
 * city. `firstVisit` leaves out the second page load, so no service worker controls the
 * page when the update arrives (the case in which the browser sends no "controller changed").
 */
async function checkUpdatePrompt(id: string, nextBuildId: string, firstVisit: boolean): Promise<CheckResult> {
  const context = await persistentContext(`profile-${id}`);
  try {
    let page = await openPanel(context, id);
    await until(page, "window.__app.update.offlineReady === true", READY_MS);
    if (!firstVisit) {
      // A second visit: from here on the service worker controls the page, as in normal use.
      await page.close();
      page = await openPanel(context, id);
    }
    const controlled = await call<boolean>(page, "navigator.serviceWorker.controller !== null");
    const buildBefore = await call<string>(page, "window.__app.buildId");
    await call(page, `window.__save.newCity(${String(CITY_SIDE)}, 606)`);
    const savedCity = await call<CityInfo>(page, "window.__save.step(80)");
    const saved = await call<Outcome<Written>>(page, 'window.__save.save("s3/manual/h")');
    // Unsaved play on top: only the save made by the update card can bring this state back.
    const unsaved = await call<CityInfo>(page, "window.__save.step(25)");
    await page.evaluate("window.__notReloaded = true; window.__save.saveOnHide = false;");

    await runVite(["build", "--outDir", S3_BUILD_DIR, "--logLevel", "warn"], { RC_BUILD_ID: nextBuildId });
    const started = Date.now();
    await page.evaluate("window.__app.checkForUpdate()");
    await until(page, "window.__app.update.needRefresh === true", READY_MS);
    const waitedMs = Date.now() - started;
    await sleep(1000);
    const stillRunning = await call<boolean>(page, `window.__notReloaded === true && window.__app.buildId !== ${JSON.stringify(nextBuildId)}`);
    const cardVisible = await page.locator("#update").isVisible();
    const hashBeforeApply = (await call<CityInfo>(page, "window.__save.info()")).hash;

    const clicked = Date.now();
    await page.locator("#update-apply").click();
    await until(page, `window.__app && window.__app.buildId === ${JSON.stringify(nextBuildId)} && window.__save && window.__save.ready === true`, READY_MS);
    const reloadMs = Date.now() - clicked;
    const newest = await call<Newest>(page, "window.__save.loadNewest()");
    const manual = await call<Outcome<Loaded>>(page, 'window.__save.load("s3/manual/h")');
    const cardAfter = await page.locator("#update").isVisible();
    const pass =
      controlled !== firstVisit && buildBefore !== nextBuildId && saved.ok && stillRunning && cardVisible && hashBeforeApply === unsaved.hash &&
      newest.ok && newest.loaded !== null && newest.loaded.hash === unsaved.hash && manual.ok && manual.hash === savedCity.hash && !cardAfter;
    return {
      id,
      title: firstVisit
        ? "The same on a first visit, when no service worker controls the page yet"
        : "New build picked up through the update prompt (local rebuild, not a deploy): saves survive, nothing reloads unasked",
      mustPass: true,
      pass,
      numbers: {
        buildBefore,
        buildAfter: await call<string>(page, "window.__app.buildId"),
        pageControlledByServiceWorker: controlled,
        pageKeptRunningUntilAsked: stillRunning,
        updateCardShown: cardVisible,
        msFromCheckToPrompt: waitedMs,
        msFromButtonToNewBuild: reloadMs,
        hashUnsavedCity: hex(unsaved.hash),
        hashNewestAutosaveAfterUpdate: newest.ok && newest.loaded ? hex(newest.loaded.hash) : null,
        hashManualSave: hex(savedCity.hash),
        hashManualSaveAfterUpdate: manual.ok ? hex(manual.hash) : manual.reason,
      },
      notes: [],
    };
  } finally {
    await context.close();
  }
}

/**
 * (f) After one online load the game starts with no network, and the town comes back as it was
 * left. It is the game itself, not a dev entry: those are no part of the first download
 * (`apps/game/build/devEntries.ts`). Stops the preview server.
 */
async function checkOffline(browser: Browser): Promise<CheckResult> {
  const context = await browser.newContext(contextOptions);
  const started = "window.__game && (window.__game.ready || window.__game.error)";
  try {
    const page = await context.newPage();
    watch(page, "f");
    await page.goto(`${preview.url}?debug=1`, { waitUntil: "load", timeout: READY_MS });
    await until(page, started, 120_000);
    await until(page, "window.__app.update.offlineReady === true", READY_MS);
    const precached = await call<string[]>(
      page,
      "caches.keys().then(async (names) => { const urls = []; for (const name of names) { for (const { url } of await (await caches.open(name)).keys()) urls.push(new URL(url).pathname); } return urls; })",
    );
    const devFiles = precached.filter((path) => /\/spike\/|\/(devGame|savePanel|spikePage)-/.test(path));
    // A new town waits to be started. It lives for a moment and is stopped again, which saves it at once.
    const space = "for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true }))";
    if (await call<boolean>(page, "window.__game.paused")) await page.evaluate(space);
    await until(page, "window.__game.tick > window.__game.openedTick + 20", READY_MS);
    await page.evaluate(space);
    await until(page, "window.__game.paused && window.__game.savedTick === window.__game.tick", READY_MS);
    const left = await call<{ tick: number; hash: number }>(page, "({ tick: window.__game.tick, hash: window.__game.hash() })");

    // No network at all: the browser is set offline AND the server is gone.
    await context.setOffline(true);
    await preview.stop();
    let serverGone = false;
    try {
      await fetch(preview.url);
    } catch {
      serverGone = true;
    }
    const startedAt = Date.now();
    await page.reload({ waitUntil: "load", timeout: READY_MS });
    await until(page, started, 120_000);
    const startMs = Date.now() - startedAt;
    const back = await call<{ error: string | null; continued: boolean; tick: number; hash: number; missing: string[] }>(
      page,
      "({ error: window.__game.error, continued: window.__game.continued, tick: window.__game.openedTick, hash: window.__game.openedHash, missing: [...(window.__game.missingModels ?? [])] })",
    );
    const online = await call<boolean>(page, "navigator.onLine");
    const sameTown = back.continued && back.tick === left.tick && back.hash === left.hash;
    return {
      id: "f",
      title: "Offline after one online load: the game starts and the town is as it was left",
      mustPass: true,
      pass: serverGone && !online && back.error === null && sameTown && back.missing.length === 0 && devFiles.length === 0,
      numbers: {
        precachedFiles: precached.length,
        devFilesInTheFirstDownload: devFiles,
        serverStopped: serverGone,
        navigatorOnLine: online,
        error: back.error,
        offlineStartMs: startMs,
        missingModels: back.missing,
        townLeft: `tick ${String(left.tick)}, ${hex(left.hash)}`,
        townOpenedOffline: `tick ${String(back.tick)}, ${hex(back.hash)}`,
      },
      notes: ["offlineStartMs is with software WebGL and says nothing about the target Mac."],
    };
  } finally {
    await context.close();
  }
}

function wanted(id: string): boolean {
  return only === null || only.has(id);
}

const results: CheckResult[] = [];
let browser: Browser | null = null;
let browserVersion = "";
try {
  ensureWebBuild(!args.has("no-build"));
  // The checks run on a copy of the build, because (h) replaces it with a second build.
  const s3Dir = resolve(REPO_ROOT, "apps/game", S3_BUILD_DIR);
  rmSync(s3Dir, { recursive: true, force: true });
  cpSync(WEB_BUILD_DIR, s3Dir, { recursive: true });
  previewServer = await startPreview(S3_BUILD_DIR);
  browser = await playwright.chromium.launch(launchOptions);
  browserVersion = browser.version();

  const record = async (id: string, run: () => Promise<CheckResult>): Promise<void> => {
    if (!wanted(id)) {
      return;
    }
    const started = Date.now();
    let result: CheckResult;
    try {
      result = await run();
    } catch (error) {
      result = { id, title: `check ${id} did not finish`, mustPass: true, pass: false, numbers: {}, notes: [error instanceof Error ? error.message : String(error)] };
    } finally {
      await closePersistentContexts();
    }
    results.push({ ...result, numbers: { ...result.numbers, checkSeconds: Math.round((Date.now() - started) / 100) / 10 } });
    console.log(`${result.pass ? "PASS" : result.mustPass ? "FAIL" : "INFO"}  (${result.id}) ${result.title}`);
  };

  const launched = browser;
  const storage: Record<string, unknown> = {};
  await record("csp", () => checkHeaders(launched));
  await record("a", async () => {
    const { result, storage: answers } = await checkReload(launched);
    storage["temporaryProfile"] = answers;
    return result;
  });
  await record("b", async () => {
    const { result, storage: answers } = await checkRestart();
    storage["profileFolderOnDisk"] = answers;
    return result;
  });
  await record("c", () => checkInterrupted("close"));
  await record("hide", () => checkInterrupted("pagehide"));
  await record("crash", () => checkInterrupted("crash"));
  await record("d", () => checkExportImport(launched));
  await record("e", () => checkRawFallback(launched));
  if (wanted("a") || wanted("b")) {
    results.push({
      id: "g",
      title: "navigator.storage.persist(), persisted() and estimate() in this browser (recorded, no pass mark)",
      mustPass: false,
      pass: true,
      numbers: storage,
      notes: ["Headless Chromium answers by its own rules; the answer of the installed Chrome app on the Mac is a hand check."],
    });
    console.log("INFO  (g) storage answers recorded");
  }
  await record("h", () => checkUpdatePrompt("h", UPDATE_BUILD_IDS[0], false));
  await record("h2", () => checkUpdatePrompt("h2", UPDATE_BUILD_IDS[1], true));
  await record("f", () => checkOffline(launched));
} finally {
  await closePersistentContexts();
  await browser?.close().catch(() => undefined);
  await preview.stop();
  rmSync(workDir, { recursive: true, force: true });
}

const failed = results.filter((result) => result.mustPass && !result.pass);
const report = {
  tool: "pnpm --filter @rc/shots s3",
  ranAt: new Date().toISOString(),
  browser: `Chromium ${browserVersion}`,
  userAgent,
  headless: launchOptions.headless,
  platform: `${process.platform} ${process.arch}`,
  cityMapSide: CITY_SIDE,
  summary: { checks: results.length, failed: failed.map((result) => result.id) },
  checks: results,
  consoleErrorsOutsideTheHeaderCheck: consoleErrors,
};
mkdirSync(SHOTS_OUT_DIR, { recursive: true });
const file = resolve(SHOTS_OUT_DIR, "s3-results.json");
writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
console.log(`\n${file}`);
console.log(`${String(results.length - failed.length)} of ${String(results.length)} checks passed${failed.length > 0 ? `; FAILED: ${failed.map((result) => result.id).join(", ")}` : ""}`);
if (failed.length > 0) {
  process.exitCode = 1;
}
