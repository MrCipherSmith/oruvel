// The shop of the caravan that visits the town (D_visiting_caravan), and the small plate that
// says it is here.
//
// THE SHOP: whose it is and what they have, two sides ("we sell", "we buy") with one row for each
// thing (a side they do not trade on is not drawn, nor a purse they do not have), and a foot that never scrolls: both purses before and after, "not now", and the one
// button that closes the deal. Every number on it comes from `shop.ts`, which asks the core's own
// rule. Nothing of the town changes before that button; a press beside the shop does nothing.
//
// A ROW of a good of which there is none only says so. Any other: arrows for one and, where much can be traded, for ten; held down they repeat, slowly and
// then faster. The amount can be typed. What holds a row stands under it as one sentence. For the
// keyboard a row is ONE stop, the amount: left and right 1, Page Up and Page Down 10, Home none,
// End all; the arrows are for a pointer and are no stops of their own.
//
// THE PLATE stands with the Council's question at the edge of the map while the caravan stands in
// the town, and nowhere else (D_upright_one_line: a phone's screen is full enough).

import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

import type { OfferSell, VisitorOffer } from "@rc/sim-core";
import { closeDeal } from "../actions";
import { guide, letter, setShopOpen, townLetter } from "../guidance";
import {
  buyNote, clearRow, dealNow, hasTens, isEmptyRow, offerNow, purseKey, sellNote, sellOrder, shopOpen, stepRow, STEP_TEN, takeAll, typeAmount, visitors, type RowNote, type ShopSide,
} from "../shop";
import * as store from "../store";
import { num, t, tp } from "../text/runtime";
import { tallWindow, windowClass } from "../windowClass";
import { BuildingSign } from "./BuildingSign";
import { CloseGlyph, RingsGlyph, WarnGlyph } from "./glyphs";
import { TimeLeftGlyph, TurnGlyph } from "./guidanceGlyphs";
import plate from "./plate.module.css";
import styles from "./Shop.module.css";
import { WareGlyph } from "./wareGlyphs";

/** The picture says nothing to a screen reader: the words stand beside it. */
const NO_WORDS = "";
const daysOf = (count: number) => ({ key: "guide.span.days", count });

/** A picture, or what stands for it while there is none or it does not come. */
function Picture({ src, class: name, children }: { readonly src: string | null; readonly class: string | undefined; readonly children: ComponentChildren }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return (
    <span class={name} aria-hidden="true">
      {src === null || failed ? children : <img src={src} alt={NO_WORDS} draggable={false} onError={() => setFailed(true)} />}
    </span>
  );
}

export function CaravanPlate() {
  const sample = visitors.value;
  if (sample === null || sample.stage !== "standing") return null;
  // The rules of the question's tile, which stands beside it: a tall window shows one thing here at a time, and is clear while something is built.
  if (tallWindow() && guide.value !== null && !guide.value.dismissed) return null;
  if (windowClass.value === "tall" && store.tool.value !== null) return null;
  const label = t("shop.plate", { days: daysOf(sample.daysLeft) });
  return (
    <button type="button" class={`${plate.plate} ${plate.button} ${styles.tile}`} data-testid="caravan-plate" title={label} aria-label={label} onClick={() => setShopOpen(true)}>
      <BuildingSign kind="caravan" class={styles.tileSign} />
      <TimeLeftGlyph />
      <span class={styles.tileDays}>{num(sample.daysLeft)}</span>
    </button>
  );
}

/** Held down: the first repeat, then one after another, and after a while faster. Milliseconds. */
const HOLD_AFTER_MS = 420;
const HOLD_EVERY_MS = 130;
const HOLD_FAST_MS = 45;
const HOLD_SLOW_STEPS = 10;

/** A button that acts once at a press and goes on while it is held. */
function Arrow({ act, dim, label, testId, children }: { readonly act: () => void; readonly dim: boolean; readonly label: string; readonly testId: string; readonly children: ComponentChildren }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeated = useRef(false);
  const latest = useRef(act);
  latest.current = act;
  const stop = (): void => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  const start = (): void => {
    stop();
    repeated.current = false;
    let steps = 0;
    const again = (): void => {
      repeated.current = true;
      steps += 1;
      latest.current();
      timer.current = setTimeout(again, steps < HOLD_SLOW_STEPS ? HOLD_EVERY_MS : HOLD_FAST_MS);
    };
    timer.current = setTimeout(again, HOLD_AFTER_MS);
  };
  // At its limit the button is dimmed under the finger, and a dimmed button is told of no release.
  useEffect(() => {
    if (dim) stop();
  }, [dim]);
  useEffect(() => stop, []);
  return (
    <button
      type="button" tabIndex={-1} class={`${plate.button} ${styles.arrow}`} data-testid={testId} disabled={dim} aria-label={label} title={label}
      onPointerDown={(event) => {
        if (event.button === 0) start();
      }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(event) => event.preventDefault()}
      onClick={() => {
        // The release after a hold is no further press.
        if (!repeated.current) act();
        repeated.current = false;
      }}
    >
      {children}
    </button>
  );
}

/** A sentence that names a number of rings short has its forms; the others are written so that the number needs none. */
const noteText = ({ key, params }: RowNote): string => (key === "shop.over.ourPurse" ? tp(key, Number(params?.["count"] ?? 0)) : t(key, params));

interface RowProps {
  readonly side: ShopSide;
  readonly row: number;
  readonly id: string;
  readonly picture: ComponentChildren;
  readonly name: string;
  readonly price: number;
  readonly why: string;
  readonly allKey: string;
  readonly note: RowNote | null;
  /** There is none to trade: no arrows, no sum. */
  readonly empty?: boolean;
}

function Row({ side, row, id, picture, name, price, why, allKey, note, empty = false }: RowProps) {
  const quote = side === "sell" ? dealNow.value.sells[row] : dealNow.value.buys[row];
  if (quote === undefined) return null;
  const { units, most, all } = quote;
  const tens = hasTens(offerNow.value, side, row);
  const sum = side === "sell" ? quote.sum : -quote.sum;
  const said = note === null ? "" : noteText(note);
  const step = (by: number) => () => stepRow(side, row, by);
  const arrow = (by: number, key: string, children: ComponentChildren) => (
    <Arrow act={step(by)} dim={by < 0 ? units === 0 : units >= most} label={t(key, { count: Math.abs(by), what: name })} testId={`shop-${id}-${by < 0 ? "less" : "more"}${Math.abs(by) === 1 ? "" : "-ten"}`}>
      {children}
    </Arrow>
  );
  const ten = num(STEP_TEN);
  return (
    <li class={styles.ware} data-testid={`shop-row-${id}`} data-units={units}>
      {picture}
      <span class={styles.name}>
        {name}{" "}
        <span class={styles.price}>
          {t("shop.price", { price })}
          <RingsGlyph />
        </span>
      </span>
      {empty ? null : <span class={styles.sum} data-value="sum" aria-hidden="true">
        {num(sum, { signed: true })}
        <RingsGlyph />
      </span>}
      <span class={styles.why}>{why}</span>
      {empty ? null : <span class={styles.step}>
        {tens ? arrow(-STEP_TEN, "shop.less", <><TurnGlyph step={-1} />{ten}</>) : null}
        {arrow(-1, "shop.less", <TurnGlyph step={-1} />)}
        <input
          class={styles.amount} data-testid={`shop-${id}-amount`} type="text" inputMode="numeric" autoComplete="off" enterKeyHint="done" size={3} value={String(units)}
          role="spinbutton" aria-label={name} aria-valuenow={units} aria-valuemin={0} aria-valuemax={most}
          aria-valuetext={t("shop.row.said", { units, sum: num(sum, { signed: true }), note: said })} data-over={note?.tone === "over" ? "yes" : "no"}
          onFocus={(event) => event.currentTarget.select()}
          onInput={(event) => {
            const box = event.currentTarget;
            typeAmount(side, row, box.value);
            // What was no digit goes at once, also where the number did not change by it.
            const now = String((side === "sell" ? dealNow.value.sells[row] : dealNow.value.buys[row])?.units ?? 0);
            if (box.value !== now) box.value = now;
          }}
          onKeyDown={(event) => {
            const act = { ArrowRight: step(1), ArrowUp: step(1), ArrowLeft: step(-1), ArrowDown: step(-1), PageUp: step(STEP_TEN), PageDown: step(-STEP_TEN), Home: () => clearRow(side, row), End: () => takeAll(side, row) }[event.key];
            if (event.key === "Enter") event.currentTarget.blur();
            if (act === undefined) return;
            event.preventDefault();
            act();
          }}
        />
        {arrow(1, "shop.more", <TurnGlyph step={1} />)}
        {tens ? arrow(STEP_TEN, "shop.more", <>{ten}<TurnGlyph step={1} /></>) : null}
        <button type="button" tabIndex={-1} class={`${plate.button} ${styles.arrow} ${styles.all}`} data-testid={`shop-${id}-all`} disabled={units === all} onClick={() => takeAll(side, row)}>
          {t(allKey)}
        </button>
      </span>}
      {note === null ? null : (
        <span class={styles.note} data-testid={`shop-${id}-note`} data-tone={note.tone}>
          {note.tone === "plain" ? null : <WarnGlyph />}
          <span>{said}</span>
        </span>
      )}
    </li>
  );
}

/** How much of a good there is and what the town needs of it: of household ware also where it lies (D_naveth_buys_wares). */
function sellWhy(offer: VisitorOffer, sell: OfferSell): string {
  if (sell.food) return t(sell.beyond > 0 && sell.inStore > 0 ? "shop.sell.why.beyond" : "shop.sell.why", { store: sell.inStore, eaten: sell.eaten, beyond: sell.beyond });
  const [yard, workshops, court] = sell.at;
  const places = [yard > 0 ? "yard" : "", workshops > 0 ? "workshop" : "", court > 0 ? "court" : ""].filter((place) => place !== "");
  const where = places.length === 3 ? "mixed" : places.join(".");
  const needs = !sell.carried ? "none.court" : sell.homes === 0 ? "none" : "homes";
  return t(`shop.sell.why.ware${sell.inStore === 0 ? ".none" : ""}${sell.forOrder && offer.owed > 0 ? ".order" : ""}`, {
    store: sell.inStore, owed: offer.owed, where: { key: `shop.where.${where}`, params: { yard, workshops, court } }, needs: { key: `shop.needs.${needs}`, params: { homes: sell.homes } },
  });
}

/** What stands for a sum no deal can have. */
const NO_SUM = "–";

/** A purse before and after; `after` null: what is chosen cannot be had, so there is no after. */
function Purse({ id, words, before, after }: { readonly id: string; readonly words: string; readonly before: number; readonly after: number | null }) {
  return (
    <div class={styles.purse} data-testid={`shop-purse-${id}`}>
      <span class={styles.purseName}>{words}</span>
      <span class={styles.purseSum}>
        {before === after ? null : (
          <span class={styles.before}>
            {num(before)}
            <TurnGlyph step={1} />
          </span>
        )}
        <span>{after === null ? NO_SUM : num(after)}</span>
      </span>
    </div>
  );
}

export function Shop() {
  const sample = visitors.value;
  // One sheet at a time: the Council's first letter and the herald's come before it.
  const open = shopOpen.value && letter.value?.open !== true && townLetter.value === null;
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) sheet.current?.focus({ preventScroll: true });
  }, [open]);
  if (sample === null || sample.offer === null || !open) return null;
  const { offer } = sample;
  const deal = dealNow.value;
  // Who buys nothing brings no purse.
  const pays = offer.sells.length > 0;
  // More than the stores, the room or a purse hold (typed in): the rows say what is wrong and how much fits. The
  // foot then promises nothing. The nearest deal that fits is not shown in its place, for nobody chose it.
  const impossible = deal.problem !== null && deal.problem !== "nothing";
  const close = (): void => setShopOpen(false);
  // The focus goes round inside the shop while it is open.
  const onKeyDown = (event: KeyboardEvent): void => {
    // In a box to type in no key is the game's: here Escape is the shop's own. Elsewhere the game closes the top layer.
    if (event.key === "Escape" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== "Tab" || sheet.current === null) return;
    const stops = [...sheet.current.querySelectorAll<HTMLElement>("button:not([tabindex='-1']):not(:disabled), input")];
    const last = stops.at(-1);
    const [first] = stops;
    const at = event.target;
    if (event.shiftKey && (at === first || at === sheet.current)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && at === last) {
      event.preventDefault();
      first?.focus();
    }
  };
  return (
    <div class={styles.scrim} data-testid="shop-scrim">
      <section ref={sheet} tabIndex={-1} class={`${plate.plate} ${styles.shop}`} role="dialog" aria-modal="true" aria-label={t("shop.title")} data-testid="shop" data-sides={pays ? "two" : "one"} onKeyDown={onKeyDown}>
        <header class={styles.head}>
          <Picture src={sample.face} class={styles.face}>
            <BuildingSign kind="caravan" />
          </Picture>
          <div class={styles.headWords}>
            <p class={styles.kicker}>{t(sample.fromKey)}</p>
            <h2 class={styles.title}>{t("shop.title")}</h2>
            <p class={styles.facts}>
              {pays ? (
                <span class={styles.fact} data-value="theirs">
                  <RingsGlyph />
                  {t("shop.theirs", { rings: offer.theirs })}
                </span>
              ) : null}
              <span class={styles.fact} data-value="days">
                <TimeLeftGlyph />
                {t("shop.days", { days: daysOf(sample.daysLeft) })}
              </span>
            </p>
          </div>
          <button type="button" class={`${plate.button} ${styles.close}`} data-testid="shop-close" aria-label={t("shop.later")} title={t("shop.later")} onClick={close}>
            <CloseGlyph />
          </button>
        </header>
        <div class={styles.wares}>
          {pays ? <div class={styles.side}>
            <h3 class={styles.sideName}>{t("shop.sell")}</h3>
            <ul class={styles.rows}>
              {sellOrder(offer).map((row) => {
                const [sell, good] = [offer.sells[row], sample.goods[row]];
                return sell === undefined || good === undefined ? null : (
                  <Row
                    key={good.id} side="sell" row={row} id={good.id} name={t(good.nameKey)} price={sell.price} allKey="shop.all.sell" note={sellNote(offer, deal, row, good)} empty={isEmptyRow(offer, deal, row)}
                    why={sellWhy(offer, sell)}
                    picture={<Picture src={good.picture} class={styles.picture}><RingsGlyph /></Picture>}
                  />
                );
              })}
            </ul>
          </div> : null}
          <div class={styles.side}>
            <h3 class={styles.sideName}>{t("shop.buy")}</h3>
            <ul class={styles.rows}>
              {offer.buys.map((buy, row) => {
                const ware = sample.wares[row];
                return ware === undefined ? null : (
                  <Row
                    key={buy.ware} side="buy" row={row} id={buy.ware} name={t(ware.nameKey)} price={buy.price} allKey={`shop.all.${buy.ware}`} note={buyNote(offer, deal, row, sample.treatedDays, sample.lowPurse, sample.noGranary === true)}
                    why={t(buy.ware === "good" && buy.need === 0 ? "shop.good.why.enough" : `shop.${buy.ware}.why`, {
                      need: buy.need, load: buy.load,
                      room: buy.room, lasts: sample.treatLasts, people: { key: "ui.status.residents", count: buy.residents },
                      hands: { key: "shop.hands", count: buy.handsWith }, without: buy.handsWithout,
                    })}
                    picture={<Picture src={ware.picture} class={styles.picture}><WareGlyph ware={buy.ware} /></Picture>}
                  />
                );
              })}
            </ul>
          </div>
        </div>
        <footer class={styles.foot}>
          <div class={styles.purses}>
            <Purse id="ours" words={t(purseKey(offer.ours, impossible ? null : deal.oursAfter))} before={offer.ours} after={impossible ? null : deal.oursAfter} />
            {pays ? <Purse id="theirs" words={t("shop.purse.theirs")} before={offer.theirs} after={impossible ? null : deal.theirsAfter} /> : null}
          </div>
          <div class={styles.answers}>
            <button type="button" class={`${plate.button} ${styles.later}`} data-testid="shop-later" onClick={close}>
              {t("shop.later")}
            </button>
            <button type="button" class={`${plate.button} ${styles.deal}`} data-testid="shop-deal" disabled={deal.problem !== null} onClick={closeDeal}>
              {t("shop.deal", { balance: impossible ? NO_SUM : num(deal.balance, { signed: true }) })}
              <RingsGlyph />
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
