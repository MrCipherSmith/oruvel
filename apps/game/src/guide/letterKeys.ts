// Which keys put the Council's letter away (D-6 of the first browser round). Before, every
// key did, and then went on to do its own job: Space closed the letter and paused the town,
// Q closed it and turned the view. Now three keys close it and do nothing else, and every
// other key does its own job and leaves the letter where it is.

/** What is asked of a key event. */
export interface LetterKey {
  readonly code: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

/** The keys a reader reaches for to say "read, go on": no tunable, they are the letter's own. */
const CLOSES_LETTER: readonly string[] = ["Enter", "NumpadEnter", "Space", "Escape"];

/**
 * True when this key closes an open letter. The caller then closes it and lets nobody else
 * have the key. Not while a text is being typed, not with a modifier (Ctrl+Z is an undo), and
 * not while the menu, a question or the Almanac lies over the letter: the key is theirs then.
 */
export function closesLetter(key: LetterKey, focus: "none" | "control" | "text", covered: boolean): boolean {
  if (covered || focus === "text" || key.ctrlKey || key.metaKey || key.altKey || key.shiftKey) return false;
  return CLOSES_LETTER.includes(key.code);
}
