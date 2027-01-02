// What the page gets of the computer: `window.__desktop` (apps/game/src/desktop/shell.ts), by
// messages to the program. Runs in the sandbox, before the page's own code.

import { contextBridge, ipcRenderer } from "electron";

import type { DesktopShell } from "@rc/game/desktop";

import { CHANNELS } from "./channels";

let save: (() => Promise<void>) | null = null;
ipcRenderer.on(CHANNELS.leave, () => {
  void (async () => {
    try {
      await save?.();
      ipcRenderer.send(CHANNELS.left, true);
    } catch {
      ipcRenderer.send(CHANNELS.left, false);
    }
  })();
});

const shell: DesktopShell = {
  saves: {
    list: () => ipcRenderer.invoke(CHANNELS.list),
    read: (name) => ipcRenderer.invoke(CHANNELS.read, name),
    write: (name, bytes) => ipcRenderer.invoke(CHANNELS.write, name, bytes),
    remove: (name) => ipcRenderer.invoke(CHANNELS.remove, name),
  },
  onLeave(ask) {
    save = ask;
  },
  setWords: (words) => ipcRenderer.send(CHANNELS.words, words),
};
contextBridge.exposeInMainWorld("__desktop", shell);
