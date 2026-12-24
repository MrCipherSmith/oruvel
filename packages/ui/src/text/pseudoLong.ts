// The "pseudo-long" test catalogue (FR-I18N-06): every text made at least 40% longer, so a
// layout that clips or overlaps with longer wording is seen before a real translation or a
// rewrite finds it. The added tail repeats the text's own letters, so glyph widths stay
// realistic for the language; `{name}` parameters are kept exactly as they are.

import type { TextCatalogue } from "@rc/content";

export const PSEUDO_LONG_FACTOR = 1.4;

const PARAMETER = /\{[A-Za-z][A-Za-z0-9]*\}/g;
const LETTER = /\p{L}/u;

/** Length of a text as it is seen, without its `{name}` parameters. */
export const visibleLength = (text: string): number => Array.from(text.replace(PARAMETER, "")).length;

export function pseudoLongText(text: string, factor: number = PSEUDO_LONG_FACTOR): string {
  const seen = Array.from(text.replace(PARAMETER, ""));
  const letters = seen.filter((char) => LETTER.test(char));
  const source = letters.length > 0 ? letters : ["·"];
  // One of the added characters is the joining space.
  const wanted = Math.max(1, Math.ceil(seen.length * factor) - seen.length - 1);
  let tail = "";
  for (let i = 0; i < wanted; i++) {
    tail += (source[i % source.length] ?? "").toLowerCase();
  }
  return `${text} ${tail}`;
}

export function pseudoLongCatalogue(catalogue: TextCatalogue, factor: number = PSEUDO_LONG_FACTOR): TextCatalogue {
  const long: Record<string, string> = {};
  for (const key of Object.keys(catalogue)) {
    long[key] = pseudoLongText(catalogue[key] ?? "", factor);
  }
  return long;
}
