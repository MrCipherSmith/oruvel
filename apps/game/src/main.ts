// The page's entry: what the address asks for (`pageMode.ts`) decides which part is loaded.
// The bare site root is the game: its title first (`start.ts`), then a city (`game.ts`). The
// dev entries have their own parameters, which count beside `debug=1` only.
//
// Around it the page carries the installed-app plumbing of M0-25 (service worker
// registration and the update card, `pwa.ts`; state on `window.__app`) and, on a dev entry with
// `save=1` or `save=only`, the dev save panel of the S3 spike (`savePanel.ts`).

import { desktopShell } from "./desktop/shell.js";
import { devText } from "./devText.js";
import { pageMode } from "./pageMode.js";
import { readParams, type SpikeParams } from "./params.js";
import { startAppUpdate, type AppUpdate, type AppUpdateState } from "./pwa.js";
import { pageBox } from "./window/pageBox.js";

/** What the harness reads about the installed page: the build name and the update state. */
interface AppAutomation {
  readonly buildId: string;
  readonly update: AppUpdateState;
  /** Why the shell (update hook or save panel) failed to start, or null. */
  shellError: string | null;
  applyUpdate(): Promise<boolean>;
  checkForUpdate(): Promise<void>;
}

declare global {
  interface Window {
    __app: AppAutomation;
  }
}

/**
 * The dev entries' update card (INF-M3, INF-M4; the game shows its own): hidden until a new build is waiting, then one line and
 * one button, "save, then reload". Nothing is reloaded unless the button is pressed and the
 * save succeeded.
 */
function showUpdateCard(update: AppUpdate): void {
  const card = document.getElementById("update");
  if (!card) {
    return;
  }
  const text = document.createElement("span");
  const apply = document.createElement("button");
  apply.type = "button";
  apply.id = "update-apply";
  apply.textContent = devText("dev.update.apply");
  apply.addEventListener("click", () => void update.apply());
  card.replaceChildren(text, apply);
  const render = (state: AppUpdateState): void => {
    card.hidden = !state.needRefresh;
    apply.disabled = state.applying;
    text.textContent = state.applying
      ? devText("dev.update.applying")
      : state.error !== null && state.needRefresh
        ? `${devText("dev.update.failed")} ${state.error}`
        : devText("dev.update.ready");
  };
  update.onChange(render);
  render(update.state);
}

/** Installed-page plumbing and, on request, the dev save panel. Independent of the 3D view. */
async function startShell(params: SpikeParams): Promise<AppUpdate> {
  // The desktop build carries its files with it: nothing to keep for a start without a network, and no site to ask for a newer version.
  const desktop = desktopShell();
  const update = startAppUpdate(params.serviceWorker && desktop === null);
  desktop?.onLeave(() => update.saveNow());
  window.__app = {
    buildId: __BUILD_ID__,
    update: update.state,
    shellError: null,
    applyUpdate: () => update.apply(),
    checkForUpdate: () => update.check(),
  };
  if (mode !== "game") showUpdateCard(update);
  const panelRoot = document.getElementById("save-panel");
  if (withPanel && panelRoot) {
    // Loaded on demand: the save spike is not part of the page's first download.
    const { mountSavePanel } = await import("./savePanel.js");
    const panel = mountSavePanel(panelRoot);
    update.setSaveBeforeUpdate(() => panel.saveNow());
  }
  return update;
}

const mode = pageMode(window.location.search);
const pageParams = readParams(window.location.search);
const withPanel = mode !== "game" && pageParams.save !== "off";
// The page's box first: the map and the interface are laid out in it. In the game `debug=1` shows
// what the browser reports about the window; the dev entries are measured and pictured without it.
pageBox({ facts: mode === "game" && new URLSearchParams(window.location.search).get("debug") === "1" });
const shell = startShell(pageParams);
shell.catch((error: unknown) => {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  // `__app` exists unless the update hook itself failed; the harness reads the reason from it.
  (window as Partial<Window>).__app ??= {
    buildId: __BUILD_ID__,
    update: { registered: false, needRefresh: false, offlineReady: false, applying: false, error: message },
    shellError: message,
    applyUpdate: () => Promise.resolve(false),
    checkForUpdate: () => Promise.resolve(),
  };
  window.__app.shellError = message;
  const panel = document.getElementById("save-panel");
  if (panel && withPanel) {
    panel.hidden = false;
    panel.textContent = message;
  }
  console.error(error);
});
if (mode === "savePanel") {
  document.getElementById("view")?.setAttribute("hidden", "");
}

async function startMode(): Promise<void> {
  switch (mode) {
    case "savePanel":
      return;
    case "devGame":
      return (await import("./devGame.js")).startDevGame(pageParams);
    case "spike":
      return (await import("./spikePage.js")).startSpike(pageParams);
    case "game":
      return (await import("./start.js")).startGamePage(shell);
  }
}

startMode().catch(async (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(error);
  if (mode === "game") {
    const [{ startFailureNotice }, { showNotice }] = await Promise.all([import("./startFailure.js"), import("./notice.js")]);
    const card = document.getElementById("notice");
    if (card) showNotice(card, startFailureNotice());
    // For the harness, which waits for "ready" or a reason.
    (window as { __game?: { ready: boolean; error: string } }).__game ??= { ready: false, error: message };
    return;
  }
  if (mode === "devGame") {
    // The dev entry's own handle carries the reason for its harness.
    (window as { __devGame?: { ready: boolean; error: string | null } }).__devGame = { ready: false, error: message };
  }
  const overlay = document.getElementById("overlay");
  if (overlay) {
    overlay.hidden = false;
    overlay.textContent = `${mode === "devGame" ? "Game view" : "Spike"} failed: ${message}`;
  }
});
