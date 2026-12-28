// The Keepers' page of the town's sheet (D_keepers_page; docs/planning/keepers.md, 5.1): a row for
// each Keeper that has arrived, with its cords, the days until it asks and how its questions stand
// now. A press opens its words under the row: the three questions with what keeps each from yes and
// the way there, what the day will do as the town stands, and what the cords bring.
// The feast is the one of the three that is ordered (D_keepers_feast): it is paid at once and nothing takes it back, so its
// price stands over the button and is part of the button's name.

import { useEffect, useRef } from "preact/hooks";
import type { ComponentChildren } from "preact";

import { holdFeast, setOffering } from "../actions";
import { openKeeper, type GreatFeastSample, type KeeperBoonSample, type KeeperOutcome, type KeeperSample, type KeepersSample } from "../keepers";
import { num, t } from "../text/runtime";
import { Cord } from "./Cord";
import { button, days, fault, lump, NO_WORDS, rings, ShowMe, WarnSign } from "./councilParts";
import styles from "./Council.module.css";
import own from "./CouncilKeepers.module.css";
import { CheckGlyph, CloseGlyph } from "./glyphs";
import { BasketGlyph, DovarGlyph, FeastGlyph, KeepersGlyph, KestiGlyph, NehiruGlyph, UmmeluGlyph, VisitedGlyph } from "./townGlyphs";

/** The sign of each Keeper; one that has none yet gets the shrine. */
const SIGNS: Readonly<Record<string, () => ComponentChildren>> = { ummelu: UmmeluGlyph, kesti: KestiGlyph, dovar: DovarGlyph, nehiru: NehiruGlyph };
export const keeperSign = (id: string): (() => ComponentChildren) => (Object.hasOwn(SIGNS, id) ? SIGNS[id] : undefined) ?? KeepersGlyph;

/** Yes or no, by its shape as well as by its colour. */
const Answer = ({ yes }: { readonly yes: boolean }) => (
  <span class={own.answer} data-yes={yes ? "yes" : "no"} role="img" aria-label={t(yes ? "council.keepers.yes" : "council.keepers.no")}>{yes ? <CheckGlyph /> : <CloseGlyph />}</span>
);

/** The cords as knots on one cord: tied ones are green, one that is about to come loose is orange and open, a bare stretch for each that is not there. */
export function Bond({ bond, most, outcome }: { readonly bond: number; readonly most: number; readonly outcome: KeeperOutcome | null }) {
  return (
    <span class={own.bond} role="img" aria-label={t("council.keepers.bond", { bond, most })} data-bond={bond}>
      {Array.from({ length: most }, (_, index) => (
        <span key={index} data-knot={index >= bond ? (outcome === "tie" && index === bond ? "next" : "none") : outcome === "loosen" && index === bond - 1 ? "loose" : "tied"} />
      ))}
    </span>
  );
}

function Row({ keeper, open }: { readonly keeper: KeeperSample; readonly open: boolean }) {
  const Sign = keeperSign(keeper.id);
  const { tended, offered, feasted } = keeper;
  return (
    <button
      type="button" class={button(own.row)} data-testid={`keeper-${keeper.id}`} data-open={open ? "yes" : "no"} aria-expanded={open} aria-controls={`keeper-words-${keeper.id}`}
      onClick={() => {
        openKeeper.value = open ? "" : keeper.id;
      }}
    >
      <span class={own.sign}><Sign /></span>
      <span class={own.name}>{t(keeper.nameKey)}</span>
      <span class={own.days} data-value="days">{keeper.daysLeft === null ? null : t("council.keepers.days", { days: days(keeper.daysLeft) })}</span>
      <Bond bond={keeper.bond} most={keeper.most} outcome={keeper.outcome?.kind ?? null} />
      {tended === null || offered === null ? <span class={own.short}>{t("council.keepers.quiet")}</span> : (
        <span class={own.short}>
          <span class={own.answered}>
            <VisitedGlyph />
            {t("ui.inspector.percent", { percent: tended.percent })}
            <Answer yes={tended.yes} />
          </span>
          <span class={own.answered}>
            <BasketGlyph />
            {t("ui.goals.progress", { value: offered.held, target: offered.amount })}
            <Answer yes={offered.yes} />
          </span>
          {feasted === null ? null : (
            <span class={own.answered}>
              <FeastGlyph />
              <Answer yes={feasted.yes} />
            </span>
          )}
        </span>
      )}
    </button>
  );
}

function Tended({ keeper, sample }: { readonly keeper: string; readonly sample: NonNullable<KeeperSample["tended"]> }) {
  return (
    <li class={own.question} data-question="tended" data-yes={sample.yes ? "yes" : "no"}>
      <span class={own.questionSign}><VisitedGlyph /></span>
      <span class={own.questionName}>{t("council.keepers.tended")}</span>
      <span class={own.numbers}>
        <strong data-value="tended">{t("ui.inspector.percent", { percent: sample.percent })}</strong>
        <Answer yes={sample.yes} />
      </span>
      {/* The knot sits where the residents are; green once it has passed what is enough. */}
      <span class={own.track}><Cord share={sample.percent} tone={sample.yes ? "met" : "lacks"} /></span>
      <p class={own.words}>{t("council.keepers.tended.need", { need: sample.need })} {t(sample.when.key, sample.when.params)}</p>
      {sample.hold === null ? null : (
        <p class={own.hold} data-testid={`keeper-tended-hold-${keeper}`} data-hold={sample.hold.key}>
          <span class={styles.grow}>{t(sample.hold.key, sample.hold.params)}</span>
          <ShowMe line={sample.hold} testId={`keeper-tended-show-${keeper}`} />
        </p>
      )}
    </li>
  );
}

function Offered({ keeper, sample }: { readonly keeper: string; readonly sample: NonNullable<KeeperSample["offered"]> }) {
  const good = { key: sample.goodKey };
  return (
    <li class={own.question} data-question="offered" data-yes={sample.yes ? "yes" : "no"}>
      <span class={own.questionSign}>{sample.picture === null ? <BasketGlyph /> : <img class={own.picture} src={sample.picture} alt={NO_WORDS} draggable={false} />}</span>
      <span class={own.questionName}>{t("council.keepers.offered", { good })}</span>
      <span class={own.numbers}>
        <strong data-value="offered">{num(sample.held)}</strong>
        <span class={styles.of}>{t("ui.goals.target", { target: sample.amount })}</span>
        <Answer yes={sample.yes} />
      </span>
      <span class={own.track}><Cord share={sample.amount === 0 ? 0 : Math.round((sample.held * 100) / sample.amount)} tone={sample.yes ? "met" : sample.warn ? "lacks" : "plain"} /></span>
      <div class={own.gather}>
        <p class={sample.warn ? own.hold : own.words} data-testid={`keeper-offering-state-${keeper}`} data-state={sample.state.key}>
          <span class={styles.grow}>{t(sample.state.key, sample.state.params)}</span>
          <ShowMe line={sample.state} testId={`keeper-offering-show-${keeper}`} />
        </p>
        {/* The button says what a press does: a bare switch does not tell what it would stop. */}
        <button
          type="button" class={lump(own.gatherButton)} data-testid={`keeper-gather-${keeper}`} data-on={sample.on ? "true" : "false"}
          aria-label={t(sample.on ? "council.keepers.gather.stop.of" : "council.keepers.gather.start.of", { good })} onClick={() => setOffering(keeper, !sample.on)}
        >
          {t(sample.on ? "council.keepers.gather.stop" : "council.keepers.gather.start")}
        </button>
      </div>
    </li>
  );
}

const food = (count: number) => ({ key: "book.n.measures", count });

/** The dearer feast under the small one: the same three lines, and its own button. */
function Great({ keeper, sample }: { readonly keeper: KeeperSample; readonly sample: GreatFeastSample }) {
  const price = { rings: rings(sample.rings), food: food(sample.food) };
  // Each good is a line of its own in the catalogue: they are joined here.
  const goods = sample.goods.map(({ nameKey, units }) => t("council.keepers.great.good", { good: { key: nameKey }, units })).join(", ");
  return (
    <div class={own.great} data-testid={`keeper-great-${keeper.id}`}>
      <h4 class={own.greatName}>{t("council.keepers.great")}</h4>
      <p class={own.words} data-value="great-price">{t("council.keepers.great.price", { ...price, goods, mood: sample.mood, days: days(sample.moodDays), prep: days(sample.prepDays) })}</p>
      <div class={own.gather}>
        {sample.state === null ? null : (
          <p class={own.hold} data-testid={`keeper-great-state-${keeper.id}`} data-state={sample.state.key}>
            <span class={styles.grow}>{t(sample.state.key, sample.state.params)}</span>
            <ShowMe line={sample.state} testId={`keeper-great-show-${keeper.id}`} />
          </p>
        )}
        {!sample.can ? null : (
          <button
            type="button" class={lump(own.gatherButton)} data-testid={`keeper-great-order-${keeper.id}`}
            aria-label={t("council.keepers.great.order.of", { keeper: { key: keeper.nameKey }, ...price })} onClick={() => holdFeast(keeper.id, true)}
          >
            {t("council.keepers.great.order")}
          </button>
        )}
      </div>
    </div>
  );
}

function Feasted({ keeper, sample }: { readonly keeper: KeeperSample; readonly sample: NonNullable<KeeperSample["feasted"]> }) {
  const price = { rings: rings(sample.rings), food: food(sample.food) };
  return (
    <li class={own.question} data-question="feasted" data-yes={sample.yes ? "yes" : "no"}>
      <span class={own.questionSign}><FeastGlyph /></span>
      <span class={own.questionName}>{t("council.keepers.feast")}</span>
      <span class={own.numbers}><Answer yes={sample.yes} /></span>
      <p class={own.words} data-value="feast-price">{t("council.keepers.feast.price", price)} {sample.mood === null ? null : t(sample.mood.key, sample.mood.params)}</p>
      <div class={own.gather}>
        <p class={sample.warn ? own.hold : own.words} data-testid={`keeper-feast-state-${keeper.id}`} data-state={sample.state.key}>
          <span class={styles.grow}>{t(sample.state.key, sample.state.params)}</span>
          <ShowMe line={sample.state} testId={`keeper-feast-show-${keeper.id}`} />
        </p>
        {!sample.can ? null : (
          <button
            type="button" class={lump(own.gatherButton)} data-testid={`keeper-feast-${keeper.id}`}
            aria-label={t("council.keepers.feast.order.of", { keeper: { key: keeper.nameKey }, ...price })} onClick={() => holdFeast(keeper.id)}
          >
            {t("council.keepers.feast.order")}
          </button>
        )}
      </div>
      {sample.great === null ? null : <Great keeper={keeper} sample={sample.great} />}
    </li>
  );
}

function Boon({ boon }: { readonly boon: KeeperBoonSample }) {
  return (
    <li class={own.boon} data-cords={boon.cords} data-active={boon.active ? "yes" : "no"}>
      <span class={own.boonSign}>{t("council.keepers.boon.from", { cords: boon.cords })}</span>
      <span class={styles.grow}>
        {boon.lines.map((line) => t(line.key, line.params)).join(" ")}
      </span>
      {boon.active ? <span class={own.active}><CheckGlyph />{t("council.keepers.boon.active")}</span> : null}
    </li>
  );
}

function Words({ keeper }: { readonly keeper: KeeperSample }) {
  const box = useRef<HTMLDivElement>(null);
  // In a low window the words stand under the fold: a press on the row brings them into view.
  const pressed = openKeeper.value;
  useEffect(() => {
    if (pressed !== null) box.current?.scrollIntoView({ block: "nearest" });
  }, [pressed]);
  return (
    <div ref={box} id={`keeper-words-${keeper.id}`} class={own.wordsOf} data-testid={`keeper-words-${keeper.id}`}>
      <p class={own.words}>{t(keeper.aboutKey)} {t(keeper.day.key, keeper.day.params)}</p>
      {keeper.silent === null ? null : (
        <p class={fault} data-testid={`keeper-silent-${keeper.id}`}>
          <WarnSign />
          <span class={styles.grow}>{t(keeper.silent.key, keeper.silent.params)}</span>
        </p>
      )}
      {keeper.warning === null ? null : (
        <p class={fault} data-testid={`keeper-hands-${keeper.id}`}>
          <WarnSign />
          <span class={styles.grow}>{t(keeper.warning.key, keeper.warning.params)}</span>
          <ShowMe line={keeper.warning} testId={`keeper-hands-show-${keeper.id}`} />
        </p>
      )}
      {keeper.tended === null || keeper.offered === null ? null : (
        <ul class={own.questions}>
          <Tended keeper={keeper.id} sample={keeper.tended} />
          <Offered keeper={keeper.id} sample={keeper.offered} />
          {keeper.feasted === null ? null : <Feasted keeper={keeper} sample={keeper.feasted} />}
        </ul>
      )}
      {keeper.outcome === null ? null : (
        <p class={own.outcome} data-testid={`keeper-outcome-${keeper.id}`} data-outcome={keeper.outcome.kind}>
          <span class={styles.knotSign} data-state={keeper.outcome.kind === "tie" ? "tied" : keeper.outcome.kind === "loosen" ? "slipping" : "tying"} aria-hidden="true" />
          <span class={styles.grow}>{t(keeper.outcome.line.key, keeper.outcome.line.params)}</span>
        </p>
      )}
      <h3 class={`${styles.heading} ${own.boonsHead}`}>{t("council.keepers.boons")}</h3>
      <ul class={own.boons}>{keeper.boons.map((boon) => <Boon key={boon.cords} boon={boon} />)}</ul>
      {keeper.last === null ? null : <p class={own.words} data-testid={`keeper-last-${keeper.id}`}>{t(keeper.last.key, keeper.last.params)}</p>}
    </div>
  );
}

export function KeepersPage({ sample }: { readonly sample: KeepersSample }) {
  const chosen = openKeeper.value ?? sample.next ?? sample.keepers[0]?.id ?? "";
  return (
    <ul class={styles.sectors} data-testid="keepers">
      {sample.keepers.map((keeper) => {
        const open = keeper.id === chosen;
        return (
          <li key={keeper.id} data-keeper={keeper.id}>
            <Row keeper={keeper} open={open} />
            {open ? <Words keeper={keeper} /> : null}
          </li>
        );
      })}
    </ul>
  );
}
