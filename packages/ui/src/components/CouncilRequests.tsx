// The page of requests in the town's sheet (D_trade_pages; PRD FR-MISS-07, FR-MISS-08): what a neighbour asks
// for and the answer to it, the sending in parts, and how often the town kept its word. A word that was
// broken is told in the same quiet colour as one that was kept: it costs no ring and no house, and the page does not scold.

import { answerRequest, sendRequest } from "../actions";
import { num, t, tp } from "../text/runtime";
import type { OpenRequestSample, RequestsSample } from "../trade";
import { days, Fact, Fault, lump, rings } from "./councilParts";
import styles from "./Council.module.css";
import own from "./CouncilTrade.module.css";
import { Cord } from "./Cord";
import { TradePicture } from "./CouncilTrade";
import { TimeLeftGlyph } from "./guidanceGlyphs";
import plate from "./plate.module.css";

function Open({ sample }: { readonly sample: OpenRequestSample }) {
  const { taken, units, sent } = sample;
  const good = { key: sample.goodKey };
  return (
    <div class={own.request} data-testid="request" data-taken={taken ? "yes" : "no"}>
      <p class={styles.ask}>{t(taken ? "council.requests.taken" : "council.requests.ask", { place: { key: sample.fromKey } })}</p>
      <ul class={styles.facts}>
        <Fact
          id="request-units" lead sign={<TradePicture picture={sample.picture} />} words={t(taken ? "council.requests.sent" : "council.requests.asked", { good })}
          {...(taken ? { cord: <Cord share={units === 0 ? 0 : Math.round((sent * 100) / units)} tone="plain" /> } : {})}
        >
          {num(taken ? sent : units)}
          {taken ? <span class={styles.of}>{t("ui.goals.target", { target: units })}</span> : null}
        </Fact>
        <Fact id="request-stored" words={t("council.requests.stored")}>{num(sample.stored)}</Fact>
        <Fact id="request-days" sign={<TimeLeftGlyph />} words={t("council.requests.days")}>{tp("guide.span.days", sample.daysLeft)}</Fact>
      </ul>
      {taken ? null : (
        <>
          <div class={own.answers}>
            <button type="button" class={lump(styles.answer)} data-testid="request-take" onClick={() => answerRequest(true)}>{t("council.requests.take")}</button>
            <button type="button" class={lump(styles.answer)} data-testid="request-decline" onClick={() => answerRequest(false)}>{t("council.requests.decline")}</button>
          </div>
          <p class={styles.note}>{t("council.requests.free", { days: days(sample.daysToAnswer) })}</p>
        </>
      )}
      <p class={styles.note}>{t("council.requests.reward", { rings: rings(sample.rings) })}</p>
      {!taken ? null : sample.blocked !== null ? <Fault line={sample.blocked} /> : (
        <button type="button" class={`${plate.button} ${plate.lump} ${plate.deed} ${styles.send}`} data-testid="request-send" onClick={() => sendRequest()}>
          {t("council.requests.send", { units: sample.ready })}
        </button>
      )}
      {taken ? <p class={styles.note}>{t("council.requests.parts")}</p> : null}
    </div>
  );
}

export function RequestsPage({ sample }: { readonly sample: RequestsSample }) {
  return (
    <>
      {sample.open === null ? <p class={styles.empty} data-testid="request-none">{t("council.requests.none")}</p> : <Open sample={sample.open} />}
      <div>
        <h3 class={styles.heading}>{t("council.requests.word")}</h3>
        <ul class={styles.facts}>
          <Fact id="word-kept" words={t("council.requests.kept")}>{num(sample.kept)}</Fact>
          <Fact id="word-broken" words={t("council.requests.broken")}>{num(sample.broken)}</Fact>
        </ul>
      </div>
      <p class={styles.note} data-testid="word-says" data-withheld={sample.withheld ? "yes" : "no"}>{t(sample.withheld ? "council.requests.withheld" : "council.requests.word.about")}</p>
    </>
  );
}
