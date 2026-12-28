// The browser's side of the save ports: a file handed to the player is a download, or on a
// touch device the Share sheet where the browser takes the file; a file asked of the player
// comes from the browser's file chooser, and the storage protection is the browser's own
// answer (FR-SAVE-06, FR-SAVE-11). Nothing here goes to a network by itself.

import { REPORT_FILE_EXTENSION, REPORT_FILE_MIME, SAVE_FILE_EXTENSION, requestPersistence, saveFileBlob } from "@rc/save";

import type { FilePort } from "./frontBridge";

/** How long the address of a download stays valid, in milliseconds: long enough for a slow disk dialog. */
const DOWNLOAD_LINK_MS = 60_000;

/** The Share sheet, as far as it is used here. Null where a download is the better way. */
export type ShareSheet = Pick<Navigator, "canShare" | "share"> | null;

const mainPointerIsFinger = (): boolean => window.matchMedia("(pointer: coarse)").matches;

/** On a computer a download is what people know; on a phone it ends up where few find it again. */
function browserShareSheet(): ShareSheet {
  const has = typeof navigator.share === "function" && typeof navigator.canShare === "function";
  return has && mainPointerIsFinger() ? navigator : null;
}

export function browserFiles(page: Document = document, sheet: () => ShareSheet = browserShareSheet): FilePort {
  return {
    async save(fileName, bytes) {
      const blob = fileName.endsWith(REPORT_FILE_EXTENSION) ? new Blob([bytes as Uint8Array<ArrayBuffer>], { type: REPORT_FILE_MIME }) : saveFileBlob(bytes);
      const share = sheet();
      const files = [new File([blob], fileName, { type: blob.type })];
      if (share?.canShare({ files }) === true) {
        try {
          await share.share({ files });
          return true;
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") return null;
          // Asked too long after the press, or refused: the download is still there.
        }
      }
      const link = page.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      link.click();
      window.setTimeout(() => {
        URL.revokeObjectURL(link.href);
      }, DOWNLOAD_LINK_MS);
      return true;
    },
    pick() {
      return new Promise((resolve) => {
        const input = page.createElement("input");
        input.type = "file";
        // The choosers of phones may grey out an ending they do not know; the file is checked anyway.
        if (!mainPointerIsFinger()) input.accept = SAVE_FILE_EXTENSION;
        input.dataset["testid"] = "save-file-input";
        input.hidden = true;
        const done = (bytes: Uint8Array | null): void => {
          input.remove();
          resolve(bytes);
        };
        input.addEventListener("change", () => {
          const file = input.files?.[0];
          if (file === undefined) done(null);
          else file.arrayBuffer().then((buffer) => done(new Uint8Array(buffer)), () => done(null));
        });
        // A chooser that was closed without a file.
        input.addEventListener("cancel", () => done(null));
        page.body.append(input);
        input.click();
      });
    },
  };
}

/** Asks the browser to keep the saves when space runs low: true, false, or null when it cannot say. */
export async function browserProtection(): Promise<boolean | null> {
  const answer = await requestPersistence();
  return answer.ok ? answer.value : null;
}
