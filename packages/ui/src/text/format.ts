// The text formatter (UI-S4, FR-I18N-03, FR-I18N-04): `{name}` parameters, plural selection
// through `Intl.PluralRules`, and number formatting. Deliberately small: no grammatical cases
// (templates keep every inserted name in the nominative), no nesting, no message syntax.
//
// A countable message is a family of flat keys, one per plural category of the language:
// `ui.status.residents.one`, `.few`, `.many`, `.other`. `plural(base, count)` picks one.

import type { TextCatalogue } from "@rc/content";

/**
 * A parameter value: text as is, a number (formatted), another catalogue key, or a counted
 * noun: the countable family `key` in the form for `count` ("3 месяца", "5 месяцев").
 */
/** A named text in a gap of another: counted by `count`, or with gaps of its own filled from `params`. */
export type TextParam = string | number | { readonly key: string; readonly count?: number; readonly params?: TextParams };
export interface TextParams { readonly [name: string]: TextParam }

/** The four categories Russian uses; every countable message has all four (UI-M8). */
export const PLURAL_CATEGORIES = ["one", "few", "many", "other"] as const;

export interface NumberStyle {
  /** Digits after the decimal mark (default 0). */
  readonly fractionDigits?: number;
  /** Write a plus sign before positive values (for changes). */
  readonly signed?: boolean;
}

export interface Formatter {
  readonly locale: string;
  has(key: string): boolean;
  /** The text of `key` with `{name}` parameters filled in. */
  t(key: string, params?: TextParams): string;
  /** The form of the countable message `key` for `count`; `{count}` is filled in. */
  plural(key: string, count: number, params?: TextParams): string;
  number(value: number, style?: NumberStyle): string;
}

const THIN_SPACE = "\u202F";
const MINUS = "\u2212";
const PARAMETER = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

/** How a missing key shows on screen: visible, so it is found, and never an exception. */
export const missingText = (key: string): string => `[${key}]`;

export function createFormatter(
  locale: string,
  catalogue: TextCatalogue,
  onMissing: (key: string) => void = () => {},
): Formatter {
  const rules = new Intl.PluralRules(locale);
  const formats = new Map<string, Intl.NumberFormat>();

  const number = (value: number, style: NumberStyle = {}): string => {
    const digits = style.fractionDigits ?? 0;
    const id = `${digits}/${style.signed === true}`;
    let format = formats.get(id);
    if (format === undefined) {
      format = new Intl.NumberFormat(locale, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
        signDisplay: style.signed === true ? "exceptZero" : "auto",
        useGrouping: true,
      });
      formats.set(id, format);
    }
    // A language that groups thousands with a space gets the thin no-break space (FR-I18N-03).
    return format
      .formatToParts(value)
      .map((part) => {
        if (part.type === "group" && part.value.trim() === "") return THIN_SPACE;
        return part.type === "minusSign" ? MINUS : part.value;
      })
      .join("");
  };

  const has = (key: string): boolean => Object.hasOwn(catalogue, key);

  const t = (key: string, params?: TextParams): string => {
    const template = catalogue[key];
    if (template === undefined || !has(key)) {
      onMissing(key);
      return missingText(key);
    }
    return template.replace(PARAMETER, (whole, name: string) => {
      const value = params?.[name];
      if (value === undefined) {
        onMissing(`${key} {${name}}`);
        return whole;
      }
      if (typeof value === "number") return number(value);
      if (typeof value === "string") return value;
      return value.count === undefined ? t(value.key, value.params) : plural(value.key, value.count, value.params);
    });
  };

  function plural(key: string, count: number, params?: TextParams): string {
    const form = `${key}.${rules.select(count)}`;
    return t(has(form) ? form : `${key}.other`, { ...params, count });
  }

  return { locale, has, t, plural, number };
}
