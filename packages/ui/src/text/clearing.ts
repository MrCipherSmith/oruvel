// The two lines of the hint while clearing: what would go, by kind, and what comes back.

import type { ClearingSample } from "../bridge";
import type { Formatter } from "./format";

/** Kinds named in the hint; the rest are only counted. */
const NAMED_KINDS = 4;

export interface ClearingText {
  readonly what: string;
  readonly refund: string;
}

export function clearingText({ t, plural }: Pick<Formatter, "t" | "plural">, clearing: ClearingSample): ClearingText {
  const named = clearing.kinds.slice(0, NAMED_KINDS);
  const others = clearing.kinds.slice(NAMED_KINDS).reduce((sum, kind) => sum + kind.count, 0);
  let list = "";
  for (const { nameKey, count } of named) {
    const next = count === 1 ? t(nameKey) : t("ui.hint.demolish.several", { name: { key: nameKey }, count });
    list = list === "" ? next : t("ui.hint.demolish.and", { list, next });
  }
  if (others > 0) list = t("ui.hint.demolish.others", { list, count: others });
  return {
    what: t("ui.hint.demolish", { what: list }),
    refund: clearing.refund === 0 ? t("ui.hint.refundNone") : t("ui.hint.refund", { rings: plural("ui.status.rings", clearing.refund) }),
  };
}
