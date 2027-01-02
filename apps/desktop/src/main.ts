// The desktop build's program (D_desktop_trial): one window around the built game, a folder for
// its saves, and a leave-taking that waits for the last save. It asks no network for anything.

import { join, resolve } from "node:path";

import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, session, type IpcMainEvent, type IpcMainInvokeEvent, type MenuItemConstructorOptions } from "electron";

import type { ShellWords } from "@rc/game/desktop";

import { CHANNELS } from "./channels";
import { diskFolder } from "./folder";
import { gameFiles, ORIGIN, SCHEME } from "./gameFiles";

const WEB = resolve(import.meta.dirname, "web");
/** The page's own background, so that the window does not flash white. */
const BACKGROUND = "#2B241C";
/** A save takes a few milliseconds; a page that does not answer so long is stuck. */
const LEAVE_WAIT_MS = 8000;
/** A picture that breaks down again so soon will not come back by itself. */
const RENEW_AGAIN_MS = 60_000;

protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let window: BrowserWindow | null = null;
let words: ShellWords | null = null;

/** Messages are taken from the game's own page only. */
const fromGame = (event: IpcMainEvent | IpcMainInvokeEvent): boolean => event.senderFrame !== null && event.senderFrame.url.startsWith(`${ORIGIN}/`);

/** Files that are being written. The program does not end before they are whole, whichever way its window went. */
const writing = new Set<Promise<unknown>>();
const finished = <T>(work: Promise<T>): Promise<T> => {
  writing.add(work);
  void work.finally(() => writing.delete(work));
  return work;
};

function connectSaves(): void {
  const folder = diskFolder(join(app.getPath("userData"), "saves"));
  const guarded = (event: IpcMainInvokeEvent): typeof folder => {
    if (!fromGame(event)) throw new Error("not the game's page");
    return folder;
  };
  ipcMain.handle(CHANNELS.list, (event) => guarded(event).list());
  ipcMain.handle(CHANNELS.read, (event, name: string) => guarded(event).read(name));
  ipcMain.handle(CHANNELS.write, (event, name: string, bytes: Uint8Array) => finished(guarded(event).write(name, bytes)));
  ipcMain.handle(CHANNELS.remove, (event, name: string) => guarded(event).remove(name));
}

/** A Mac has a menu in any case, and its keys for the clipboard hang on it. Elsewhere the game has none. */
function showMenu(now: ShellWords | null): void {
  if (process.platform !== "darwin") {
    Menu.setApplicationMenu(null);
    return;
  }
  const item = (role: NonNullable<MenuItemConstructorOptions["role"]>, key: keyof ShellWords): MenuItemConstructorOptions => (now === null ? { role } : { role, label: now[key] });
  const line: MenuItemConstructorOptions = { type: "separator" };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: app.name, submenu: [item("about", "desktop.menu.about"), line, item("hide", "desktop.menu.hide"), item("hideOthers", "desktop.menu.hideOthers"), line, item("quit", "desktop.menu.quit")] },
    { ...item("editMenu", "desktop.menu.edit"), submenu: [item("cut", "desktop.menu.cut"), item("copy", "desktop.menu.copy"), item("paste", "desktop.menu.paste"), item("selectAll", "desktop.menu.selectAll")] },
    { ...item("windowMenu", "desktop.menu.window"), submenu: [item("minimize", "desktop.menu.minimize"), item("togglefullscreen", "desktop.menu.fullScreen")] },
  ]));
}

/** Whether the page says that its town is safe. False when it failed or does not answer. */
function saved(of: BrowserWindow): Promise<boolean> {
  return new Promise((done) => {
    const finish = (safe: boolean): void => {
      clearTimeout(patience);
      ipcMain.off(CHANNELS.left, hear);
      done(safe);
    };
    const hear = (event: IpcMainEvent, safe: unknown): void => {
      if (fromGame(event)) finish(safe === true);
    };
    const patience = setTimeout(() => finish(false), LEAVE_WAIT_MS);
    ipcMain.on(CHANNELS.left, hear);
    of.webContents.send(CHANNELS.leave);
  });
}

async function mayLeave(of: BrowserWindow): Promise<boolean> {
  if (await saved(of)) return true;
  // Without words the page never came up: there is no town to lose.
  if (words === null) return true;
  const { response } = await dialog.showMessageBox(of, {
    type: "warning", message: words["desktop.leave.question"], detail: words["desktop.leave.detail"],
    buttons: [words["desktop.leave.stay"], words["desktop.leave.quit"]], defaultId: 0, cancelId: 0, noLink: true,
  });
  return response === 1;
}

function openWindow(): void {
  const opened = new BrowserWindow({
    width: 1280, height: 800, minWidth: 800, minHeight: 500, show: false, backgroundColor: BACKGROUND,
    icon: join(WEB, "icons/icon-512.png"),
    webPreferences: { preload: join(import.meta.dirname, "preload.cjs"), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged },
  });
  window = opened;
  opened.once("ready-to-show", () => {
    opened.maximize();
    opened.show();
  });

  // The game is one page: it goes nowhere else and opens nothing.
  opened.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  opened.webContents.on("will-navigate", (event) => {
    if (!event.url.startsWith(`${ORIGIN}/`)) event.preventDefault();
  });
  opened.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || input.key !== "F11" || input.isAutoRepeat) return;
    event.preventDefault();
    opened.setFullScreen(!opened.isFullScreen());
  });

  let brokeAt = Number.NEGATIVE_INFINITY;
  opened.webContents.on("render-process-gone", () => {
    const now = performance.now();
    const again = now - brokeAt < RENEW_AGAIN_MS;
    brokeAt = now;
    if (again) opened.destroy();
    else opened.webContents.reload();
  });

  let asking = false;
  opened.on("close", (event) => {
    event.preventDefault();
    if (asking) return;
    asking = true;
    void mayLeave(opened).then((leave) => {
      asking = false;
      if (leave) opened.destroy();
    });
  });
  opened.on("closed", () => {
    window = null;
    app.quit();
  });
  void opened.loadURL(`${ORIGIN}/`);
}

// Two games at once would write into one folder.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (window === null) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  ipcMain.on(CHANNELS.words, (event, next: ShellWords) => {
    if (!fromGame(event)) return;
    words = next;
    showMenu(next);
  });
  app.on("will-quit", (event) => {
    if (writing.size === 0) return;
    event.preventDefault();
    void Promise.allSettled([...writing]).then(() => app.quit());
  });
  void app.whenReady().then(() => {
    protocol.handle(SCHEME, gameFiles(WEB));
    const allowed = new Set(["fullscreen", "clipboard-sanitized-write"]);
    session.defaultSession.setPermissionRequestHandler((_page, permission, answer) => answer(allowed.has(permission)));
    connectSaves();
    showMenu(null);
    openWindow();
  });
}
