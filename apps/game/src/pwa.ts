// The installed page and its updates (M0-25; INF-M3, INF-M4, INF-S2).
//
// The service worker is registered in "prompt" mode: a new build is downloaded in the
// background and then WAITS. Nothing here reloads the page or swaps code on its own. The
// page shows that a version is ready and, when the player agrees, calls `apply()`:
// first the game is saved, and only if that save succeeded is the waiting worker activated
// and the page reloaded. A failed save leaves the running session untouched.

import { registerSW } from "virtual:pwa-register";

import { isOtherBuild } from "./otherBuild";

/** Saves the running game before an update. A rejection cancels the update. */
export type SaveBeforeUpdate = () => Promise<void>;

export interface AppUpdateState {
  /** The service worker registration succeeded. */
  registered: boolean;
  /** A new build is downloaded and waiting for `apply()`. */
  needRefresh: boolean;
  /** The first install finished: the build is in the precache and the app starts offline. */
  offlineReady: boolean;
  /** `apply()` is running. */
  applying: boolean;
  /** Text of the last registration or save failure, for logs. */
  error: string | null;
}

export interface AppUpdate {
  readonly state: AppUpdateState;
  onChange(listener: (state: AppUpdateState) => void): void;
  setSaveBeforeUpdate(save: SaveBeforeUpdate): void;
  /** Saves the running game as before an update, and does nothing else. Rejects when that failed. */
  saveNow(): Promise<void>;
  /**
   * "Save, then reload". Resolves false when there is no waiting build or the save failed;
   * otherwise the page reloads into the new build and the promise may never resolve.
   */
  apply(): Promise<boolean>;
  /** Asks the server for a new build now. Also done once an hour (INF-S2). */
  check(): Promise<void>;
  /** Whether the site serves another build than this page: its files may be gone. False when that cannot be learned. */
  outdated(): Promise<boolean>;
  /**
   * For a page that found itself outdated: waits until the new build is downloaded and applies
   * it; when the service worker does not bring it, saves and loads the page from the site. False
   * when the save failed: nothing was reloaded.
   */
  renew(): Promise<boolean>;
}

const HOURLY_MS = 60 * 60 * 1000;
/**
 * The page normally reloads by itself when the new worker takes control. A page that no
 * worker controls yet (the very first visit) is never told, so `apply()` also reloads after
 * this delay. By then the game is saved and the player has asked for the reload.
 */
const RELOAD_FALLBACK_MS = 3000;
/** So long a page waits for the service worker to bring the new build when the player asked for something only it has; then it goes without. */
const RENEW_WAIT_MS = 30_000;
const RENEW_LOOK_MS = 250;
/** Written by the release script (deploy/server/release.sh). */
const VERSION_FILE = "version.txt";
/** The site has a newer version: so long the service worker may take to bring it before the page goes without it. */
const PATIENCE_MS = 60_000;
/** The version for which this tab already went without the service worker: not twice for the same one. */
const WENT_FOR = "silt-and-sun.went-for";
/** An empty cache by this name tells a new service worker that this page takes versions by itself (`public/sw-old-pages.js`). */
const TAKES_VERSIONS = "takes-versions";

const wentFor = (): string | null => {
  try {
    return window.sessionStorage.getItem(WENT_FOR);
  } catch {
    return null;
  }
};

function describe(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/**
 * Registers the service worker, or does nothing when `enabled` is false (harness runs with
 * `?sw=0`), in the dev server, and in browsers without service workers.
 */
export function startAppUpdate(enabled: boolean): AppUpdate {
  const state: AppUpdateState = { registered: false, needRefresh: false, offlineReady: false, applying: false, error: null };
  const listeners: ((state: AppUpdateState) => void)[] = [];
  const changed = (): void => {
    for (const listener of listeners) {
      listener(state);
    }
  };
  // Stub until the game shell hands in its autosave (the dev save panel does, see main.ts).
  let saveBeforeUpdate: SaveBeforeUpdate = () => Promise.resolve();
  let registration: ServiceWorkerRegistration | null = null;
  let activateWaiting: ((reloadPage?: boolean) => Promise<void>) | null = null;

  /** The library tells of a waiting build once; a browser that stops the page meanwhile can swallow it. So the registration is looked at too. */
  const lookForWaiting = (): void => {
    if (state.needRefresh || !registration?.waiting || !navigator.serviceWorker.controller) return;
    state.needRefresh = true;
    changed();
  };

  const check = async (): Promise<void> => {
    if (registration === null || !navigator.onLine) {
      return;
    }
    lookForWaiting();
    try {
      await registration.update();
    } catch (error) {
      // Offline or the server is away: the next check will try again.
      state.error = describe(error);
      changed();
    }
  };

  if (enabled && "serviceWorker" in navigator) {
    if ("caches" in window) void caches.open(TAKES_VERSIONS).catch(() => undefined);
    activateWaiting = registerSW({
      immediate: true,
      onNeedRefresh() {
        state.needRefresh = true;
        changed();
      },
      onOfflineReady() {
        state.offlineReady = true;
        changed();
      },
      onRegisteredSW(_scriptUrl, found) {
        state.registered = found !== undefined;
        registration = found ?? null;
        changed();
        window.setInterval(() => void check(), HOURLY_MS);
      },
      onRegisterError(error: unknown) {
        state.error = describe(error);
        changed();
      },
    });
  }

  /** The commit the site serves when it is not this build's, else null; null too when that cannot be learned. */
  const newerOnSite = async (): Promise<string | null> => {
    try {
      const answer = await fetch(VERSION_FILE, { cache: "no-store" });
      const served = answer.ok ? await answer.text() : "";
      return isOtherBuild(served, __BUILD_ID__) ? served.trim() : null;
    } catch {
      return null;
    }
  };

  /**
   * Loads the page anew. While the site answers with another build, the copy that the browser
   * keeps is dropped first, so that the page comes from the site whatever the service worker
   * does. The towns are in the database and stay.
   */
  const leaveThisBuild = async (): Promise<void> => {
    const served = await newerOnSite();
    if (served !== null) {
      try {
        window.sessionStorage.setItem(WENT_FOR, served);
        for (const kept of await navigator.serviceWorker.getRegistrations()) await kept.unregister();
        for (const name of await caches.keys()) if (name.includes("-precache-")) await caches.delete(name);
      } catch (error) {
        console.error(error);
      }
    }
    window.location.reload();
  };

  /** Does not rely on the browser's own look for a new service worker: on a phone it did not come for hours. */
  const askSite = async (): Promise<void> => {
    const served = state.needRefresh ? null : await newerOnSite();
    if (served === null || wentFor() === served) return;
    await check();
    window.setTimeout(() => {
      lookForWaiting();
      if (state.needRefresh) return;
      state.needRefresh = true;
      changed();
    }, PATIENCE_MS);
  };
  if (enabled) {
    void askSite();
    // A phone keeps a tab for days without loading it anew, and stops its clocks: ask on every return to it.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void askSite();
    });
  }

  const apply = async (): Promise<boolean> => {
    if (!state.needRefresh || state.applying) return false;
    state.applying = true;
    state.error = null;
    changed();
    if (!(await saved())) return false;
    if (activateWaiting === null || !registration?.waiting) {
      await leaveThisBuild();
      return true;
    }
    await activateWaiting(true);
    window.setTimeout(() => void leaveThisBuild(), RELOAD_FALLBACK_MS);
    return true;
  };

  /** Saves the running game; what went wrong is in the state. */
  const saved = async (): Promise<boolean> => {
    try {
      await saveBeforeUpdate();
      return true;
    } catch (error) {
      state.applying = false;
      state.error = describe(error);
      changed();
      return false;
    }
  };

  return {
    state,
    onChange(listener) {
      listeners.push(listener);
    },
    setSaveBeforeUpdate(save) {
      saveBeforeUpdate = save;
    },
    saveNow: () => saveBeforeUpdate(),
    apply,
    outdated: async () => (await newerOnSite()) !== null,
    async renew() {
      const until = Date.now() + RENEW_WAIT_MS;
      await check();
      while (!state.needRefresh && registration !== null && Date.now() < until) {
        await new Promise((done) => window.setTimeout(done, RENEW_LOOK_MS));
        lookForWaiting();
      }
      state.needRefresh = true;
      return apply();
    },
    check,
  };
}
