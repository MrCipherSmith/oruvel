// The Valley Map (D_valley_map; PRD 9.1, FR-TRAD-01, FR-MISS-11): one sheet over a scrim, as the Almanac is. In it the river as a
// ribbon with the towns as stops, beside it (in a tall window under it) the words of one town, and at the foot the cord with a knot
// for each finished town. In a wide window the river runs from left to right, in a tall one from top to bottom.
//
// A partner's words are those of the trade page (`PartnerWords`), with the same button: a route can be opened in both places.

import { useEffect, useRef } from "preact/hooks";

import { openCouncil } from "../actions";
import { town } from "../town";
import type { PartnerSample } from "../trade";
import { t } from "../text/runtime";
import { closeValleyMap, mapHotkeyCode, mapPlace, mapPlaceShown, riverAt, stretchOf, valleyMap, valleyMapOpen, type MapPlaceSample, type MapPoint, type ValleyMapSample } from "../valleyMap";
import { windowClass } from "../windowClass";
import { button, days } from "./councilParts";
import council from "./Council.module.css";
import { PartnerWords } from "./CouncilTrade";
import { CloseGlyph } from "./glyphs";
import { BoatGlyph, CaravanGlyph, KnotGlyph, TownGlyph, ValleyGlyph, WordGlyph } from "./townGlyphs";
import plate from "./plate.module.css";
import styles from "./ValleyMap.module.css";

const partnerOf = (place: MapPlaceSample): PartnerSample | null => (place.partner ? (town.value?.trade?.partners.find((partner) => partner.id === place.id) ?? null) : null);
/** What a stop is, for its sign: the first that holds. */
const kindOf = (place: MapPlaceSample): "here" | "land" | "river" | "won" | "asks" => (place.here ? "here" : (partnerOf(place)?.kind ?? (place.won !== null ? "won" : "asks")));
const SIGNS = { here: TownGlyph, land: CaravanGlyph, river: BoatGlyph, won: KnotGlyph, asks: WordGlyph } as const;

/** A point of the data in the picture, in percent: the river runs along the longer side of the window. */
const onPage = ([along, across]: MapPoint, upright: boolean): { readonly x: number; readonly y: number } => (upright ? { x: across, y: along } : { x: along, y: across });
const pathOf = (points: readonly MapPoint[], upright: boolean): string =>
  points.map((point, i) => {
    const { x, y } = onPage(point, upright);
    return `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join("");

/** How far the water is drawn past the first and the last point, in the picture's percent. */
const BEYOND = 30;

function Ribbon({ sample, upright }: { readonly sample: ValleyMapSample; readonly upright: boolean }) {
  const { river, places } = sample;
  // The water comes in over one edge of the linen and leaves over the other: the towns keep off the edges, the river does not.
  const water = pathOf(stretchOf(river, -BEYOND, 100 + BEYOND), upright);
  const home = places.find((place) => place.here)?.at;
  return (
    <svg class={styles.picture} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path class={styles.fields} d={water} />
      <path class={styles.silt} d={water} />
      <path class={styles.water} d={water} />
      {home === undefined ? null : places.map((place) => {
        const partner = partnerOf(place);
        if (partner === null) return null;
        // By land straight across the valley; by river from the bank to the water, along it and to the bank again.
        const way = partner.kind === "land" ? [place.at, home] : [place.at, ...stretchOf(river, place.at[0], home[0]), home];
        return <path key={place.id} class={styles.way} data-way={place.id} data-open={partner.open ? "yes" : "no"} d={pathOf(way, upright)} />;
      })}
    </svg>
  );
}

/** Where a town stands with the player, in a few words: a partner's own, else what it asks for, else what it was. */
function stateOf(place: MapPlaceSample): string {
  if (place.here) return t("valley.map.here");
  const partner = partnerOf(place);
  if (place.asks) return t(town.value?.requests?.open?.taken === true ? "valley.map.state.word" : "valley.map.state.asks");
  return partner === null ? t("valley.map.state.won") : t(partner.state.key, partner.state.params);
}

function Stop({ place, sample, chosen, upright }: { readonly place: MapPlaceSample; readonly sample: ValleyMapSample; readonly chosen: boolean; readonly upright: boolean }) {
  const kind = kindOf(place);
  const Sign = SIGNS[kind];
  const partner = partnerOf(place);
  const { x, y } = onPage(place.at, upright);
  const ref = useRef<HTMLButtonElement>(null);
  // On a phone the map is longer than its window: the town whose words are shown is brought into sight.
  useEffect(() => {
    if (chosen) ref.current?.scrollIntoView?.({ block: "center", inline: "center" });
  }, [chosen, upright]);
  return (
    <li class={styles.stop} style={{ "--rc-x": `${String(x)}%`, "--rc-y": `${String(y)}%` }}>
      <button
        ref={ref} type="button" class={button(styles.town)} data-testid={`map-${place.id}`} data-kind={kind} data-asks={place.asks ? "yes" : "no"} data-visit={partner?.here === true ? "yes" : "no"}
        data-route={partner === null ? "none" : partner.open ? "open" : "closed"} data-bank={place.at[1] < riverAt(sample.river, place.at[0]) ? "near" : "far"} aria-pressed={chosen} aria-describedby={`map-state-${place.id}`}
        onClick={() => {
          mapPlace.value = place.id;
        }}
      >
        <span class={styles.seal}>
          <Sign />
          {place.asks && kind !== "asks" ? <span class={styles.badge}><WordGlyph /></span> : null}
        </span>
        <span class={styles.name}>{t(place.nameKey)}</span>
        <span id={`map-state-${place.id}`} class={styles.unseen}>{stateOf(place)}</span>
      </button>
    </li>
  );
}

function RequestWords() {
  const open = town.value?.requests?.open ?? null;
  if (open === null) return null;
  const good = { key: open.goodKey };
  return (
    <p class={styles.words} data-testid="map-request">
      {open.taken ? t("valley.map.asks.taken", { good, sent: open.sent, units: open.units, days: days(open.daysLeft) }) : t("valley.map.asks", { good, units: open.units })}{" "}
      <button type="button" class={button(council.link)} data-testid="map-to-requests" onClick={() => openCouncil("requests")}>{t("valley.map.toRequests")}</button>
    </p>
  );
}

function OwnWords() {
  const { trade, requests } = town.value ?? {};
  const partners = trade?.partners ?? [];
  return (
    <>
      <p class={styles.words} data-testid="map-routes">{t("valley.map.here.routes", { open: partners.filter((partner) => partner.open).length, all: partners.length })}</p>
      {requests == null ? null : <p class={styles.words}>{t("valley.map.here.word", { kept: requests.kept, broken: requests.broken })}</p>}
    </>
  );
}

/** How a finished town stood on the day it was finished. */
function WonWords({ won }: { readonly won: NonNullable<MapPlaceSample["won"]> }) {
  return (
    <p class={styles.words} data-testid="map-won">
      {t("valley.map.won", { year: won.year })}
      {won.residents === null ? null : ` ${t("valley.map.won.residents", { residents: won.residents })}`}
      {won.kept === undefined ? null : ` ${t("valley.map.won.kept", { kept: won.kept })}`}
    </p>
  );
}

function Card({ place }: { readonly place: MapPlaceSample }) {
  const partner = partnerOf(place);
  return (
    <section class={styles.card} data-testid="map-card" data-place={place.id} aria-live="polite" data-scrolls="yes">
      <h3 class={styles.cardName}>{t(place.nameKey)}</h3>
      <p class={styles.state} data-visit={partner?.here === true ? "yes" : "no"}>{stateOf(place)}</p>
      {place.here ? <OwnWords /> : null}
      {place.asks ? <RequestWords /> : null}
      {place.won === null ? null : <WonWords won={place.won} />}
      {partner === null ? null : <PartnerWords partner={partner} />}
      {partner === null && !place.here ? null : (
        <button type="button" class={button(`${council.link ?? ""} ${styles.toTrade ?? ""}`)} data-testid="map-to-trade" onClick={() => openCouncil("trade")}>{t("valley.map.toTrade")}</button>
      )}
    </section>
  );
}

function CampaignCord({ places }: { readonly places: readonly MapPlaceSample[] }) {
  const won = places.flatMap((place) => (place.won === null ? [] : [{ place, year: place.won.year }]));
  if (won.length === 0) return null;
  return (
    <ol class={styles.cord} data-testid="map-cord" aria-label={t("valley.map.cord")}>
      {won.map(({ place, year }) => (
        <li key={place.id} class={styles.knot} data-knot={place.id}>
          <KnotGlyph />
          <span>{t("valley.map.cord.town", { town: { key: place.nameKey }, year })}</span>
        </li>
      ))}
    </ol>
  );
}

export function ValleyMap() {
  const code = mapHotkeyCode.value;
  // The game's keys rest under a dialog, so the map hears its own key itself (the same way as RefBook.tsx).
  useEffect(() => {
    if (code === null) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (!valleyMapOpen() || event.code !== code || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.repeat) return;
      event.preventDefault();
      event.stopPropagation();
      closeValleyMap();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [code]);
  const sample = valleyMap.value;
  if (sample === null) return null;
  const upright = windowClass.value === "tall";
  const shown = mapPlaceShown.value;
  return (
    <div
      class={styles.scrim} data-testid="map-scrim"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) closeValleyMap();
      }}
    >
      <section class={`${plate.plate} ${styles.sheet}`} role="dialog" aria-modal="true" aria-label={t("valley.map.title")} data-testid="valley-map">
        <header class={styles.header}>
          <h2 class={styles.title}><ValleyGlyph /><span>{t("valley.map.title")}</span></h2>
          <button type="button" class={`${plate.button} ${plate.cross}`} data-testid="map-close" aria-label={t("valley.map.close")} title={t("valley.map.close")} onClick={closeValleyMap}><CloseGlyph /></button>
        </header>
        <div class={styles.body}>
          <div class={`${plate.linen} ${styles.map}`} data-upright={upright ? "yes" : "no"} data-scrolls="yes">
            <div class={styles.land}>
              <div class={styles.ground}>
                <Ribbon sample={sample} upright={upright} />
                <ul class={styles.stops} aria-label={t("valley.map.towns")}>
                  {sample.places.map((place) => <Stop key={place.id} place={place} sample={sample} chosen={place.id === shown?.id} upright={upright} />)}
                </ul>
              </div>
              <span class={styles.end} data-end="upper">{t("valley.map.upper")}</span>
              <span class={styles.end} data-end="sea">{t("valley.map.sea")}</span>
            </div>
          </div>
          {shown === null ? null : <Card key={shown.id} place={shown} />}
        </div>
        <CampaignCord places={sample.places} />
      </section>
    </div>
  );
}
