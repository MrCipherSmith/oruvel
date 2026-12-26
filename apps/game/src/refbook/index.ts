// The shell's side of the Almanac (D_reference_book): the book's pages from the data
// (book.ts), its pictures from the icon kit (pictures.ts), and what the panels say about the
// watch in the town as it stands (watchFacts.ts).

import type { ContentDb, MissionSpec } from "@rc/content";
import type { RefBookBridge } from "@rc/ui";

import { HOTKEYS, hotkeyCap, keyList } from "../input";
import { buildBook, type PictureOf, type PurseTerms } from "./book";

export { buildBook, entryIds, intervalWith, smallestCrew } from "./book";
export type { BookInputs, PictureOf, PurseTerms } from "./book";
export { loadPictures, picturesFrom } from "./pictures";
export { bookTopicOf, roundNotes, roundOf, watchAdviceKey, watchCauseLine, watchOver, watchPosts } from "./watchFacts";
export type { RoundFacts, RoundNote, WatchCause, WatchVerdict } from "./watchFacts";

export interface RefBookOptions {
  readonly content: ContentDb;
  readonly mission: MissionSpec;
  /** What the running town was promised; a town from an older save keeps the terms it was founded on. */
  readonly terms?: () => PurseTerms;
  /** How often in a hundred the next Reading of the running town is right. */
  readonly readingPercent?: () => number;
  readonly picture: PictureOf;
  readonly mac: boolean;
  /** The clock: it stands while the book is open, and goes on as it went when the book closes. */
  readonly time: { readonly paused: boolean; setPaused(paused: boolean): void };
}

export function createRefBook(options: RefBookOptions): RefBookBridge {
  const keys = keyList(options.mac, HOTKEYS, options.content.town !== null);
  const own = HOTKEYS.find((hotkey) => hotkey.action.kind === "open" && hotkey.action.panel === "almanac");
  let stoppedTime = false;
  return {
    hotkey: own === undefined ? null : hotkeyCap(own, options.mac),
    hotkeyCode: own?.code ?? null,
    book: () => buildBook({ content: options.content, mission: options.mission, picture: options.picture, keys, ...(options.terms === undefined ? {} : { terms: options.terms() }), ...(options.readingPercent === undefined ? {} : { readingPercent: options.readingPercent() }) }),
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
