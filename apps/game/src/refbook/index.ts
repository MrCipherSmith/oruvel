// The shell's side of the Almanac (D_reference_book): the book's pages from the data
// (book.ts), its pictures from the icon kit (pictures.ts), and what the panels say about the
// watch in the town as it stands (watchFacts.ts).

import type { ContentDb, MissionSpec } from "@rc/content";
import type { RefBookBridge } from "@rc/ui";

import { HOTKEYS, hotkeyCap, hotkeyCaps } from "../input";
import { buildBook, type BookKeys, type PictureOf, type PurseTerms } from "./book";

export { buildBook, entryIds, intervalWith, smallestCrew } from "./book";
export type { BookInputs, BookKeys, PictureOf, PurseTerms } from "./book";
export { loadPictures, picturesFrom } from "./pictures";
export { bookTopicOf, roundNotes, roundOf, watchAdviceKey, watchCauseLine, watchOver, watchPosts } from "./watchFacts";
export type { RoundFacts, RoundNote, WatchCause, WatchVerdict } from "./watchFacts";

/** The key caps the book names, from the game's own key table. */
export function bookKeys(mac: boolean): BookKeys {
  const caps = hotkeyCaps(mac);
  const book = HOTKEYS.find((hotkey) => hotkey.action.kind === "open" && hotkey.action.panel === "almanac");
  return { book: book === undefined ? null : hotkeyCap(book, mac), undo: caps.undo, quickSave: caps.quickSave };
}

export interface RefBookOptions {
  readonly content: ContentDb;
  readonly mission: MissionSpec;
  /** What the running town was promised; a town from an older save keeps the terms it was founded on. */
  readonly terms?: () => PurseTerms;
  readonly picture: PictureOf;
  readonly mac: boolean;
  /** The clock: it stands while the book is open, and goes on as it went when the book closes. */
  readonly time: { readonly paused: boolean; setPaused(paused: boolean): void };
}

export function createRefBook(options: RefBookOptions): RefBookBridge {
  const keys = bookKeys(options.mac);
  let stoppedTime = false;
  return {
    hotkey: keys.book,
    hotkeyCode: HOTKEYS.find((hotkey) => hotkey.action.kind === "open" && hotkey.action.panel === "almanac")?.code ?? null,
    book: () => buildBook({ content: options.content, mission: options.mission, picture: options.picture, keys, ...(options.terms === undefined ? {} : { terms: options.terms() }) }),
    setOpen(open) {
      const { time } = options;
      if (open) {
        stoppedTime = !time.paused;
        if (stoppedTime) time.setPaused(true);
      } else {
        if (stoppedTime) time.setPaused(false);
        stoppedTime = false;
      }
    },
  };
}
