// The first thing a house's inspector says (FR-HOUS-05, FR-HOUS-06, FR-UI-05): will its
// people stay, since when things have been as they are, and for water and for food what the
// house has and which building would mend what it lacks. The model is the shell's
// (`GuidanceBridge.houseNeeds`); here it is only set in words.

import { houseNeeds } from "../guidance";
import { t } from "../text/runtime";
import { CheckGlyph, WarnGlyph } from "./glyphs";
import { BookLink } from "./RefBook";
import plate from "./plate.module.css";
import styles from "./GuideHouseNeeds.module.css";

export function HouseNeeds() {
  const sample = houseNeeds.value;
  if (sample === null) return null;
  return (
    <section class={styles.box} data-testid="house-needs" data-state={sample.state} aria-label={t("guide.house.title")}>
      <p class={styles.verdict} data-value="verdict">
        {sample.state === "warning" ? <span class={plate.faultSign}><WarnGlyph /></span> : null}
        <span>
          {t(sample.verdictKey, sample.verdictParams)}
          {sample.sinceKey === null ? null : <span class={styles.since}> {t(sample.sinceKey, sample.sinceParams)}</span>}
        </span>
      </p>
      <ul class={styles.lines}>
        {sample.lines.map((line) => (
          <li key={line.id} class={styles.line} data-need={line.id} data-met={line.met ? "yes" : "no"}>
            {line.met ? <CheckGlyph /> : <WarnGlyph />}
            <span class={styles.words}>
              <span>{line.stateKey === null ? t(line.labelKey) : t("guide.house.need.met", { need: { key: line.labelKey }, state: t(line.stateKey, line.stateParams) })}</span>
              {line.fixKey === null ? null : (
                <span class={styles.fix} data-value="fix">
                  {t(line.fixKey, line.fixParams)}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <BookLink topic="houses" testId="house-needs-book" />
    </section>
  );
}
