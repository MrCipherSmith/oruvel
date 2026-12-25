// The text runtime: which language is shown, and the functions components call for text.
//
// The language is a signal, so a component that calls `t` during render is drawn again when
// the language changes: the switch needs no restart and no remount (FR-I18N-02).

import { computed, signal } from "@preact/signals";
import { textCatalogues, type TextCatalogue } from "@rc/content";

import type { ClearingSample } from "../bridge";
import { clearingText, type ClearingText } from "./clearing";
import { createFormatter, type Formatter, type NumberStyle, type TextParams } from "./format";

/** Russian is the source language and is always complete (UI-M7). */
export type Language = "ru" | "en";
export const LANGUAGES: readonly Language[] = ["ru", "en"];

export const language = signal<Language>("ru");

/** A catalogue shown instead of the language's own: the pseudo-long layout check. */
const override = signal<TextCatalogue | null>(null);

/** Texts added on top of the shipped catalogues, for stand-ins such as the mock saves. */
const added = signal<Readonly<Record<Language, TextCatalogue>>>({ ru: {}, en: {} });

const missing = new Set<string>();

const formatter = computed<Formatter>(() =>
  createFormatter(language.value, { ...(override.value ?? textCatalogues[language.value]), ...added.value[language.value] }, (key) => {
    missing.add(key);
  }),
);

export function setLanguage(next: Language): void {
  language.value = next;
}

export function setCatalogueOverride(catalogue: TextCatalogue | null): void {
  override.value = catalogue;
}

/** Makes texts that the shipped catalogues do not hold known to `t`, in every language. */
export function addTexts(texts: Readonly<Record<Language, TextCatalogue>>): void {
  // `peek`: adding during a render must not subscribe the component to what it writes.
  const now = added.peek();
  added.value = { ru: { ...now.ru, ...texts.ru }, en: { ...now.en, ...texts.en } };
}

/** Keys asked for but absent since the last call; for tests and the developer overlay. */
export function takeMissingKeys(): string[] {
  const keys = [...missing].sort();
  missing.clear();
  return keys;
}

export const t = (key: string, params?: TextParams): string => formatter.value.t(key, params);
export const tp = (key: string, count: number, params?: TextParams): string => formatter.value.plural(key, count, params);
export const clearingLines = (clearing: ClearingSample): ClearingText => clearingText(formatter.value, clearing);
export const num = (value: number, style?: NumberStyle): string => formatter.value.number(value, style);
