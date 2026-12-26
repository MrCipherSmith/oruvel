// The small parts the pages of the town's sheet are made of (Council.tsx, CouncilStores.tsx,
// CouncilOverview.tsx): a figure with its words, a line that says what is wrong with the way to
// it, and the counted nouns.

import type { ComponentChildren } from "preact";

import { showFromCouncil } from "../actions";
import type { ReasonLine } from "../bridge";
import { num, t } from "../text/runtime";
import { WarnGlyph } from "./glyphs";
// The shared plate styles come first, so that the sheet's own rules win over the bare button's.
import plate from "./plate.module.css";
import styles from "./Council.module.css";

/** A picture beside its name says nothing more to a screen reader. */
export const NO_WORDS = "";
export const button = (name: string | undefined): string => `${plate.button} ${name}`;
/** A button that is a lump of clay. */
export const lump = (name: string | undefined): string => `${plate.button} ${plate.lump} ${name}`;
export const WarnSign = () => <span class={plate.faultSign}><WarnGlyph /></span>;
export const fault = `${plate.fault} ${styles.fault}`;
export const signed = (value: number): string => num(value, { signed: true });
export const days = (count: number) => ({ key: "guide.span.days", count });
export const months = (count: number) => ({ key: "guide.span.months", count });
export const families = (count: number) => ({ key: "council.span.families", count });
export const rings = (count: number) => ({ key: "ui.status.rings", count });

/** One figure of the page's tray: a number and its words. `lead`: the one that matters first, large, its words under it. */
export function Fact({ id, sign, words, tone, lead = false, cord, children }: { readonly id: string; readonly lead?: boolean; readonly cord?: ComponentChildren; readonly sign?: ComponentChildren; readonly words: string; readonly tone?: "less" | "warn" | undefined; readonly children: ComponentChildren }) {
  return (
    <li class={styles.fact} data-fact={id} data-tone={tone ?? "plain"} data-lead={lead ? "yes" : "no"}>
      <span class={styles.factNumber}>
        {tone === "warn" ? <span class={styles.warnSign}><WarnGlyph /></span> : (sign ?? null)}
        {children}
      </span>
      {cord === undefined ? null : <span class={styles.track}>{cord}</span>}
      <span class={styles.caption}>{words}</span>
    </li>
  );
}

export function ShowMe({ line, testId }: { readonly line: ReasonLine; readonly testId: string }) {
  const target = line.showMe;
  return target === undefined ? null : (
    <button type="button" class={button(styles.link)} data-testid={testId} onClick={() => showFromCouncil(target)}>
      {t("page" in target ? "council.toPage" : "ui.inspector.showMe")}
    </button>
  );
}

/** What is wrong, with the way to it. */
export function Fault({ line }: { readonly line: ReasonLine }) {
  return (
    <p class={fault} data-testid="council-fault" data-fault={line.key}>
      <WarnSign />
      <span class={styles.grow}>{t(line.key, line.params)}</span>
      <ShowMe line={line} testId="council-show-fault" />
    </p>
  );
}
