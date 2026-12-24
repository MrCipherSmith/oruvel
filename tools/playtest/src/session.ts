// A session: one browser with an empty profile, one page, one folder of evidence.
//
// `startSession` owns the browser. `attach` joins a session that another process holds open
// (`pnpm playtest open`), so that a tester can look at a screenshot, think, and go on with
// the same town in the next script.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { buildAddress, isLocal, type AddressOptions } from "./address.js";
import { SOFTWARE_GL_ARGS, loadPlaywright, type Page } from "./browser.js";
import { factsLine } from "./facts.js";
import { Player } from "./player.js";
import { ProblemCounter, Recorder, freeName, problemLine, slug, type ProblemKind } from "./record.js";
import { OUT_DIR, serveGame, type LocalServer } from "./servers.js";

export interface SessionOptions extends AddressOptions {
  /** Name of the session folder, for example "first-time-player". */
  readonly name: string;
  /** Address to open. Left out: the production bundle of this checkout, served locally. */
  readonly url?: string | undefined;
  /** Build the local bundle anew first (default: only when there is none). */
  readonly rebuild?: boolean | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  /** False for a page without a debug handle, such as the interface demo. */
  readonly waitForGame?: boolean | undefined;
  readonly headed?: boolean | undefined;
  /** Where session folders go. Default `playtest-out/` at the repository root. */
  readonly outDir?: string | undefined;
}

export interface Session {
  readonly player: Player;
  readonly folder: string;
  readonly address: string;
  /** Address for `attach`. */
  readonly endpoint: string;
  /** Problems seen so far, with counts. */
  problems(): string[];
  /** Writes the closing facts and the problem list, then stops the browser and the server. */
  finish(): Promise<void>;
}

interface SessionFile {
  readonly endpoint: string;
  readonly address: string;
}

function watch(page: Page, recorder: Recorder, problems: ProblemCounter): void {
  const report = (kind: ProblemKind, text: string): void => {
    const line = problems.add(kind, text);
    if (line !== null) recorder.append(problemLine(line));
  };
  page.on("console", (message) => {
    if (message.type() === "error") report("console", `${message.text()} (${message.location().url ?? "no address"})`);
  });
  page.on("pageerror", (error) => report("exception", error.stack ?? error.message));
  page.on("requestfailed", (request) => report("request", `${request.method()} ${request.url()} ${request.failure()?.errorText ?? ""}`));
  page.on("response", (response) => {
    if (response.status() >= 400) report("http", `${String(response.status())} ${response.url()}`);
  });
  page.on("crash", () => report("crash", "the page crashed"));
}

/** The debugging address of the browser that runs on this profile folder. */
async function endpointOf(profile: string): Promise<string> {
  const file = join(profile, "DevToolsActivePort");
  for (let attempt = 0; attempt < 100; attempt++) {
    if (existsSync(file)) {
      const port = Number(readFileSync(file, "utf8").split("\n")[0]);
      if (port > 0) return `http://127.0.0.1:${String(port)}`;
    }
    await new Promise((wait) => setTimeout(wait, 50));
  }
  throw new Error("The browser did not open its debugging port.");
}

export async function startSession(options: SessionOptions): Promise<Session> {
  const outDir = options.outDir ?? OUT_DIR;
  mkdirSync(outDir, { recursive: true });
  const folder = resolve(outDir, freeName(slug(options.name), readdirSync(outDir)));
  const recorder = new Recorder(folder);
  const problems = new ProblemCounter();
  const width = options.width ?? 1280;
  const height = options.height ?? 800;

  // Everything opened is put here and closed in reverse order, also after a failed start.
  const cleanups: (() => Promise<void> | void)[] = [];
  const stop = async (): Promise<void> => {
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  };
  try {
    let server: LocalServer | null = null;
    if (options.url === undefined) {
      server = await serveGame(options.rebuild === true);
      cleanups.push(server.close);
    }
    const address = buildAddress(options.url ?? server?.url ?? "", options);

    const profile = mkdtempSync(join(tmpdir(), "rc-playtest-"));
    cleanups.push(() => rmSync(profile, { recursive: true, force: true, maxRetries: 5 }));
    const proxy = isLocal(address) ? undefined : (process.env["HTTPS_PROXY"] ?? process.env["https_proxy"]);
    const context = await loadPlaywright().chromium.launchPersistentContext(profile, {
      headless: options.headed !== true,
      args: [...SOFTWARE_GL_ARGS, "--remote-debugging-port=0"],
      viewport: { width, height },
      deviceScaleFactor: 1,
      ...(proxy ? { proxy: { server: proxy } } : {}),
    });
    cleanups.push(() => context.close());
    const endpoint = await endpointOf(profile);
    const page = context.pages()[0] ?? (await context.newPage());
    recorder.start(options.name, [
      ["address", address],
      ["language", new URL(address).searchParams.get("lang") ?? "default (ru)"],
      ["window", `${String(width)}x${String(height)}, software rendering`],
      ["browser", context.browser()?.version() ?? "Chromium"],
      ["started", new Date().toISOString()],
    ]);
    watch(page, recorder, problems);
    const player = new Player(page, recorder);
    await page.goto(address, { waitUntil: "load", timeout: 60_000 });
    if (options.waitForGame !== false) {
      try {
        await player.waitForGame();
      } catch (error) {
        await player.shot("start-failed", "The game did not start");
        throw error;
      }
    }
    writeFileSync(resolve(folder, "session.json"), `${JSON.stringify({ endpoint, address } satisfies SessionFile, null, 2)}\n`);

    return {
      player, folder, address, endpoint,
      problems: () => problems.summary(),
      async finish() {
        try {
          const facts = await player.facts().catch(() => null);
          const seen = problems.summary();
          recorder.append(
            `\n## End\n\n- ended: ${new Date().toISOString()}\n- facts: ${factsLine(facts)}\n- problems: ${seen.length === 0 ? "none" : ""}\n${seen.map((line) => `  - ${line}\n`).join("")}`,
          );
        } finally {
          rmSync(resolve(folder, "session.json"), { force: true });
          await stop();
        }
      },
    };
  } catch (error) {
    recorder.append(problemLine(`the session did not start: ${error instanceof Error ? error.message : String(error)}`));
    await stop();
    throw error;
  }
}

/** Runs one script in a fresh browser. The browser is closed whatever happens; a failure leaves a last screenshot. */
export async function playtest(options: SessionOptions, script: (player: Player) => Promise<void>): Promise<string> {
  const session = await startSession(options);
  try {
    await script(session.player);
  } catch (error) {
    await session.player.say(`the script stopped: ${error instanceof Error ? error.message : String(error)}`);
    await session.player.shot("script-stopped", "When the script stopped").catch(() => undefined);
    throw error;
  } finally {
    await session.finish();
  }
  return session.folder;
}

export interface Attached {
  readonly player: Player;
  /** Leaves the browser running. */
  detach(): Promise<void>;
}

/** Joins the session that is open in `folder`. */
export async function attach(folder: string): Promise<Attached> {
  const file = resolve(folder, "session.json");
  if (!existsSync(file)) throw new Error(`No open session in ${folder}. Start one with "pnpm playtest open".`);
  const { endpoint } = JSON.parse(readFileSync(file, "utf8")) as SessionFile;
  const browser = await loadPlaywright().chromium.connectOverCDP(endpoint);
  const page = browser.contexts()[0]?.pages()[0];
  if (page === undefined) {
    await browser.close();
    throw new Error("The open session has no page any more.");
  }
  return { player: new Player(page, new Recorder(folder)), detach: () => browser.close() };
}
