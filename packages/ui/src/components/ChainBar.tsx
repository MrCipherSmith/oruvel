// The way of a good on the map (D_stores_and_overview): a small plate that says what the plates
// over the buildings mean, and leads back to the stores' page it was opened from. One sentence
// has the good's month; a button for each part (makes, keeps, carries round, uses, waits) moves
// the view to the next building with that part. The cross, Escape and any layer of the map end it.
//
// It stands where the sheet stood: at the lower edge of an upright phone, over the middle of the
// map elsewhere. A pressed building's panel takes the same place on a phone and gives it back.

import { closeChain, openCouncil } from "../actions";
import { overview, overviewPort } from "../overview";
import { t } from "../text/runtime";
import { town } from "../town";
import { button } from "./councilParts";
import styles from "./Council.module.css";
import own from "./CouncilTown.module.css";
import { flowWords, GoodPicture } from "./CouncilStores";
import { CloseGlyph } from "./glyphs";
import { Swatch } from "./LayerMarks";
import plate from "./plate.module.css";
import { BackChevronGlyph } from "./townGlyphs";

export function ChainBar() {
  const chain = overview.value?.chain ?? null;
  const row = chain === null ? undefined : town.value?.stores.goods.find((one) => one.good === chain.good);
  if (chain === null || row === undefined) return null;
  const name = t(row.nameKey);
  return (
    <section class={`${plate.plate} ${own.chain}`} data-testid="chain-bar" data-good={row.good} aria-label={t("ui.chain.title", { good: { key: row.nameKey } })}>
      <header class={own.chainHead}>
        <button
          type="button" class={button(own.back)} data-testid="chain-back" title={t("ui.chain.back")} aria-label={t("ui.chain.back")}
          onClick={() => {
            closeChain();
            openCouncil("stores");
          }}
        >
          <BackChevronGlyph />
          <span>{t("council.page.stores")}</span>
        </button>
        <GoodPicture row={row} />
        <h2 class={`${styles.title} ${own.chainName}`}>{name}</h2>
        <button type="button" class={button(styles.close)} data-testid="chain-close" aria-label={t("ui.chain.close")} title={t("ui.chain.close")} onClick={closeChain}>
          <CloseGlyph />
        </button>
      </header>
      {flowWords(row) === "" ? null : <p class={own.chainFlow}>{t("ui.chain.month", { flow: flowWords(row) })}</p>}
      {chain.parts.length === 0 ? <p class={own.chainFlow}>{row.gap === null ? t("ui.chain.nobody") : t(row.gap.key, row.gap.params)}</p> : (
        <ul class={own.parts}>
          {chain.parts.map(({ role, step, count }) => (
            <li key={role}>
              <button type="button" class={button(own.part)} data-testid={`chain-${role}`} title={t("ui.chain.next", { part: { key: step.labelKey } })} onClick={() => overviewPort()?.nextInChain?.(role)}>
                <Swatch step={step} />
                <span>{t(step.labelKey)}</span>
                <strong>{count}</strong>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
