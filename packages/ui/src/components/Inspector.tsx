// The inspector drawer, version 1 (PRD 9.1, right edge; M1-36): a shell with one slot per
// kind of selected thing. The header carries the name, a state chip and the close button;
// the first line under it is the reason whenever the thing is idle or failing, with a
// "show me" link (FR-UI-05); then the slot; then the footer actions.
//
// The content is the answer of the bridge's inspector query (`UiBridge.inspect`), asked
// again at every sample. A value the simulation does not provide yet arrives as null and
// is shown as a "no value" mark, never as a made-up number.

import { closeInspector, copyStoreLimits, inspectorAction, select, setStoreLimit, showMe } from "../actions";
import type {
  BuildingInspector, FireRiskSample, HouseFamilySample, HouseInspector, InspectorActionId, InspectorData, NeedLine, PlotInspector, ShowMeTarget,
  TileInspector, WalkerInspector,
} from "../bridge";
import * as store from "../store";
import type { TextParam, TextParams } from "../text/format";
import type { GoodRoomSample, MakingSample, StoreLimitRow, StoreLimitsSample, StoreSample } from "../town";
import { num, t, tp } from "../text/runtime";
import { NO_VALUE } from "../view";
import { Cord, type CordTone } from "./Cord";
import { Bond } from "./CouncilKeepers";
import { CouncilLink } from "./CouncilLink";
import type { ShrineSample } from "../keepers";
import { CategoryGlyph, CheckGlyph, CloseGlyph, WarnGlyph } from "./glyphs";
// The shared plate styles come first, so that a panel's own rules win over the bare button's.
import { LayerLine, LayerOffer, Rounds, RoundsWhy } from "./LayerMarks";
import plate from "./plate.module.css";
import { signNotes } from "../guidance";
import { BuildingSign } from "./BuildingSign";
import { HouseNeeds } from "./GuideHouseNeeds"; // guidance
import { isBookTopic } from "../refbook";
import { BookLink } from "./RefBook";
import { BecomesGlyph } from "./townGlyphs";
import { CropChoice, Gathering, Lodge, RecipeChoice, Reserve, Season, Site, Spread } from "./WorksPanels";
import styles from "./Inspector.module.css";

const ACTION_KEYS: Readonly<Record<InspectorActionId, string>> = {
  demolish: "ui.inspector.action.demolish",
  follow: "ui.inspector.action.follow",
  rebuild: "ui.inspector.action.rebuild",
  switchOff: "ui.inspector.action.switchOff",
  switchOn: "ui.inspector.action.switchOn",
  turn: "ui.inspector.action.turn",
};

/** A number for a text parameter, or the "no value" mark for null. */
const orMark = (value: number | null): TextParam => (value === null ? NO_VALUE : value);
/** A name for a text parameter, or the "no value" mark for null. */
const nameOrMark = (key: string | null): TextParam => (key === null ? NO_VALUE : { key });

const link = `${plate.button} ${styles.link}`;
const fault = `${plate.fault} ${styles.reason}`;
const WarnSign = () => <span class={plate.faultSign}><WarnGlyph /></span>;

function ShowMe({ target, testId }: { readonly target: ShowMeTarget | undefined; readonly testId: string }) {
  return target === undefined ? null : (
    <button type="button" class={link} data-testid={testId} onClick={() => showMe(target)}>
      {t("page" in target ? "council.toPage" : "ui.inspector.showMe")}
    </button>
  );
}

/** The line that says that no house rises further in this valley: nothing the player could bring. */
const HIGHEST_HERE = "need.tierLimit";
/** What is missing is what the player came to read: it stands before what is there, else in the order of the rules. */
const missingFirst = (lines: readonly NeedLine[]): readonly NeedLine[] => [...lines.filter((line) => !line.met), ...lines.filter((line) => line.met)];

function Needs({ lines, group }: { readonly lines: readonly NeedLine[]; readonly group: string }) {
  return (
    <ul class={styles.needs} data-needs={group}>
      {missingFirst(lines).map((line) => (
        <li key={line.id} class={styles.need} data-need={line.id} data-met={line.met ? "yes" : "no"}>
          {line.met ? <CheckGlyph /> : <WarnGlyph />}
          <span class={styles.needText}>
            <span>{t(line.labelKey, line.labelParams)}</span>
            <span class={styles.needState}>{t(line.stateKey ?? (line.met ? "ui.inspector.need.met" : "ui.inspector.need.failing"))}</span>
          </span>
          {line.met ? null : <ShowMe target={line.showMe} testId={`inspector-show-${group}-${line.id}`} />}
        </li>
      ))}
    </ul>
  );
}

function NoData() {
  return (
    <p class={styles.noData} data-value="no-data">
      {t("ui.inspector.noData")}
    </p>
  );
}

/** Who lives in the house by age, who looks for a home, and what would bring more children. Crowded is no fault, so nothing here warns. */
function HouseFamily({ family }: { readonly family: HouseFamilySample }) {
  const { seekers, places, holdKey } = family;
  const who = (["children", "grown", "old"] as const).filter((age) => family[age] > 0).map((age) => tp(`ui.house.family.${age}`, family[age]));
  return (
    <>
      <p class={styles.row} data-value="family">{t("ui.house.family", { who: who.join(", ") })}</p>
      {seekers === 0 ? null : <p class={styles.row} data-value="seekers">{t(places > 0 ? "ui.house.family.seekers" : "ui.house.family.seekers.none", { count: seekers, places })}</p>}
      {holdKey === null ? null : <p class={styles.row} data-value="births">{t(holdKey)}</p>}
    </>
  );
}

function HouseSlot({ data }: { readonly data: HouseInspector }) {
  const next = (
    <>
      <h3 class={styles.heading}>
        {data.next === null || data.next.tierKey === null ? t("ui.inspector.house.nextNone") : t("ui.inspector.house.next", { tier: { key: data.next.tierKey } })}
      </h3>
      {data.next === null ? <NoData /> : <Needs lines={data.next.lines} group="next" />}
    </>
  );
  // The panel is longer than a low window: what the house lacks for its next step may not wait below what it has (evening builder D-10).
  const nextFirst = data.needs?.every((line) => line.met) === true && data.next?.lines.some((line) => !line.met && line.id !== HIGHEST_HERE) === true;
  return (
    <>
      <HouseNeeds />
      {nextFirst ? next : null}
      <p class={styles.row} data-value="tier">
        {t("ui.inspector.house.tier", { tier: nameOrMark(data.tierKey) })}
      </p>
      <p class={styles.row} data-value="residents">
        {t("ui.inspector.house.residents", { residents: orMark(data.residents), capacity: orMark(data.capacity) })}
      </p>
      {data.family === undefined ? null : <HouseFamily family={data.family} />}
      {data.needs?.length === 0 ? null : <h3 class={styles.heading}>{t("ui.inspector.house.needs")}</h3>}
      {data.needs === null ? <NoData /> : <Needs lines={data.needs} group="now" />}
      {nextFirst ? null : next}
    </>
  );
}

function BuildingSlot({ data }: { readonly data: BuildingInspector }) {
  const walker = data.walker;
  return (
    <>
      {data.purposeKey === undefined ? null : (
        <p class={styles.row} data-value="purpose">
          {t(data.purposeKey, data.purposeParams)}
        </p>
      )}
      {data.housesServed === undefined ? null : (
        <p class={styles.row} data-value="houses-served">
          {data.housesServed === 0 ? t("ui.inspector.building.servesNone") : t("ui.inspector.building.serves", { count: data.housesServed })}
        </p>
      )}
      {data.shrine === undefined ? null : <Shrine shrine={data.shrine} />}
      {data.site === undefined ? null : <Site site={data.site} />}
      {data.lodge === undefined ? null : <Lodge lodge={data.lodge} />}
      {data.making === undefined ? null : <Making making={data.making} />}
      {data.recipe === undefined ? null : <RecipeChoice recipe={data.recipe} />}
      {data.season === undefined ? null : <Season season={data.season} />}
      {data.silt === undefined ? null : <Gathering silt={data.silt} />}
      {data.store === undefined ? null : <Store store={data.store} />}
      {data.workers?.need === 0 ? null : (
        <p class={styles.row} data-value="workers">
          {t("ui.inspector.building.workers", { have: orMark(data.workers?.have ?? null), need: orMark(data.workers?.need ?? null) })}
        </p>
      )}
      {(data.store === undefined ? data.stock : undefined)?.map((entry) => (
        <p key={entry.goodKey} class={styles.row} data-value="stock">
          {t("ui.inspector.building.stock", { good: { key: entry.goodKey }, amount: entry.amount })}
        </p>
      ))}
      {data.store === undefined && data.stock?.length === 0 ? (
        <p class={styles.row} data-value="stock">
          {t("ui.inspector.building.stockNone")}
        </p>
      ) : null}
      {walker === null ? null : (
        <p class={styles.row} data-value="walker">
          <span>{t("ui.inspector.building.walker", { walker: { key: walker.nameKey } })}</span>
          <ShowMe target={{ select: walker.ref }} testId="inspector-show-walker" />
        </p>
      )}
    </>
  );
}

/** So much of so much, as a cord. A risk that shows its mark is loose; it never turns green. */
function Bar({ labelKey, labelParams, percent, id, tone = "plain" }: { readonly tone?: CordTone; readonly labelKey: string; readonly labelParams?: TextParams; readonly percent: number; readonly id: string }) {
  const share = Math.min(100, Math.max(0, Math.round(percent)));
  return (
    <div class={styles.bar} data-bar={id}>
      <span class={styles.barLabel}>{t(labelKey, labelParams)}</span>
      <span class={styles.barValue}>{t("ui.inspector.percent", { percent: share })}</span>
      <span class={styles.track} role="img" aria-label={t("ui.inspector.percent", { percent: share })}>
        <Cord share={share} tone={tone} />
      </span>
    </div>
  );
}

/** How the town stands with the Keeper of this shrine: the numbers of the Keepers' page. */
function Shrine({ shrine }: { readonly shrine: ShrineSample }) {
  const met = shrine.percent >= shrine.need;
  return (
    <div class={styles.storeBox} data-testid="inspector-shrine">
      <p class={styles.row} data-value="bond">
        <span>{t("ui.inspector.shrine.bond", { keeper: { key: shrine.keeperKey } })}</span>
        <Bond bond={shrine.bond} most={shrine.most} outcome={shrine.outcome} />
      </p>
      <Bar id="tended" labelKey="ui.inspector.shrine.tended" labelParams={{ need: shrine.need }} percent={shrine.percent} tone={met ? "met" : "lacks"} />
      <p class={styles.row} data-value="offering">
        {t(shrine.here === shrine.held ? "ui.inspector.shrine.offering" : "ui.inspector.shrine.offering.more", { good: { key: shrine.goodKey }, here: shrine.here, held: shrine.held, amount: shrine.amount })}
      </p>
      <p class={styles.row} data-value="days">
        {shrine.daysLeft === null ? t("council.keepers.quiet") : t("ui.inspector.shrine.days", { days: { key: "guide.span.days", count: shrine.daysLeft } })}
      </p>
    </div>
  );
}

/** What goes in, what comes out, and how far the batch in work is: pictures and numbers. */
function Making({ making }: { readonly making: MakingSample }) {
  return (
    <div class={styles.making} data-testid="inspector-making">
      {making.inputs.length === 0 ? null : <span class={styles.inputs}>{making.inputs.map((room) => <Room key={room.goodKey} room={room} />)}</span>}
      {making.inputs.length === 0 ? null : <span class={styles.becomes}><BecomesGlyph /></span>}
      <Room room={making.output} />
      {making.picking === undefined
        ? <Bar id="batch" labelKey="ui.inspector.making.batch" labelParams={{ units: making.batch, days: { key: "guide.span.days", count: making.days } }} percent={making.percent} />
        : (
          <>
            {making.picking.bears ? <Bar id="batch" labelKey="ui.inspector.grove.work" labelParams={{ units: making.batch }} percent={making.percent} /> : null}
            <p class={styles.row} data-value="picking">
              {t(making.picking.bears ? "ui.inspector.grove.next" : "ui.inspector.grove.young", { month: { key: making.picking.monthKey }, year: making.picking.year })}
            </p>
          </>
        )}
    </div>
  );
}

const NO_WORDS = "";

function Picture({ picture }: { readonly picture: string | null }) {
  return picture === null
    ? <span class={styles.goodPicture}><CategoryGlyph category="stores_trade" /></span>
    : <img class={styles.goodPicture} src={picture} alt={NO_WORDS} draggable={false} />;
}

/** One good against its room; on the edge between them there is something to do. */
function Room({ room }: { readonly room: GoodRoomSample }) {
  return (
    <span class={styles.room} data-good={room.goodKey}>
      <Picture picture={room.picture} />
      <span class={styles.roomNumbers}>
        <span>{num(room.units)}</span>
        <span class={styles.roomOf}>{t("ui.goals.target", { target: room.room })}</span>
      </span>
      <span class={styles.roomName}>{t(room.goodKey)}</span>
    </span>
  );
}

/** What lies in a store, good by good, and how full it is. */
function Store({ store: held }: { readonly store: StoreSample }) {
  return (
    <div class={styles.storeBox} data-testid="inspector-store">
      <Bar id="room" labelKey="ui.inspector.store.room" labelParams={{ units: held.units, room: held.room }} percent={held.room === 0 ? 0 : (held.units * 100) / held.room} />
      {held.reserve === undefined ? null : <Reserve reserve={held.reserve} />}
      {held.limits !== undefined ? <Limits limits={held.limits} /> : held.goods.length === 0 ? <p class={styles.row} data-value="stock">{t("ui.inspector.building.stockNone")}</p> : (
        <ul class={styles.goods}>
          {held.goods.map((good) => (
            <li key={good.goodKey} class={styles.good}>
              <Picture picture={good.picture} />
              <span class={styles.roomNumbers}>{num(good.units)}</span>
              <span class={styles.roomName}>{t(good.goodKey)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const NO_LIMIT = "none";

/** One good of a goods yard: what lies there, and the most the yard keeps of it (FR-STOR-03). */
function Limit({ row, choices }: { readonly row: StoreLimitRow; readonly choices: readonly number[] }) {
  const value = row.other ?? (row.limit === null ? NO_LIMIT : String(row.limit));
  // A limit set another way may lie between two choices: it is shown as it is.
  const units = row.limit === null || choices.includes(row.limit) ? choices : [...choices, row.limit].sort((a, b) => a - b);
  return (
    <li class={styles.limit} data-good={row.good}>
      <Picture picture={row.picture} />
      <span class={styles.roomNumbers}>{num(row.units)}</span>
      <span class={styles.roomName}>{t(row.goodKey)}</span>
      <select class={`${plate.button} ${plate.lump} ${styles.limitChoice}`} data-testid={`inspector-limit-${row.good}`} aria-label={t("ui.inspector.limit.of", { good: { key: row.goodKey } })} value={value}
        onChange={(event) => setStoreLimit(row.good, event.currentTarget.value === NO_LIMIT ? null : Number(event.currentTarget.value))}>
        {row.other === null ? null : <option value={row.other} disabled>{t(`ui.inspector.limit.${row.other}`)}</option>}
        <option value={NO_LIMIT}>{t("ui.inspector.limit.none")}</option>
        {units.map((limit) => <option key={limit} value={String(limit)}>{num(limit)}</option>)}
      </select>
    </li>
  );
}

/** The goods of a yard with their limits, what becomes of what lies over one, and the same rules for every other yard. */
function Limits({ limits }: { readonly limits: StoreLimitsSample }) {
  const over = limits.rows.some((row) => row.limit !== null && row.units > row.limit);
  const same = limits.differing === 0;
  return (
    <>
      <p class={`${styles.heading} ${styles.limitHeading}`}>{t("ui.inspector.limit.title")}</p>
      <ul class={styles.limits}>
        {limits.rows.map((row) => <Limit key={row.good} row={row} choices={limits.choices} />)}
      </ul>
      {over ? <p class={styles.noData} data-value="limit-over">{t(limits.others > 0 ? "ui.inspector.limit.over" : "ui.inspector.limit.overAlone")}</p> : null}
      {limits.others === 0 ? null : (
        <button type="button" class={`${plate.button} ${plate.lump} ${styles.action}`} data-testid="inspector-limits-copy" aria-disabled={same} onClick={() => { if (!same) copyStoreLimits(); }}>
          {t(same ? "ui.inspector.limit.same" : "ui.inspector.limit.copy")}
        </button>
      )}
    </>
  );
}

function PlotSlot({ data }: { readonly data: PlotInspector }) {
  return (
    <>
      <p class={styles.row} data-value="crop">
        {t("ui.inspector.plot.crop", { crop: nameOrMark(data.cropKey) })}
      </p>
      {data.crop === undefined ? null : <CropChoice crop={data.crop} />}
      {data.spread === undefined ? null : <Spread spread={data.spread} />}
      <p class={styles.row} data-value="tiles">
        {t("ui.inspector.plot.tiles", { tiles: orMark(data.tiles) })}
      </p>
      <p class={styles.row} data-value="yield">
        {t("ui.inspector.plot.yield", { amount: orMark(data.expectedYield) })}
      </p>
      {data.yieldAtFullCrew != null && data.expectedYield !== null && data.yieldAtFullCrew > data.expectedYield ? (
        <p class={styles.row} data-value="yield-most">
          {t("ui.inspector.plot.yieldMost", { amount: data.yieldAtFullCrew })}
        </p>
      ) : null}
      {data.hands == null ? null : (
        <p class={styles.row} data-value="hands">
          {t(data.hands.idle === true ? "ui.inspector.plot.hands.idle" : "ui.inspector.plot.hands", { have: data.hands.have, need: data.hands.need })}
        </p>
      )}
      {data.factors === null ? (
        <NoData />
      ) : (
        <>
          <Bar id="fertility" labelKey="ui.inspector.plot.factor.fertility" percent={data.factors.fertility} />
          <Bar id="staffing" labelKey="ui.inspector.plot.factor.staffing" percent={data.factors.staffing} />
          <Bar id="floodReach" labelKey="ui.inspector.plot.factor.floodReach" percent={data.factors.floodReach} />
        </>
      )}
      <p class={styles.row} data-value="feeds">
        {t("ui.inspector.plot.feeds", { count: orMark(data.feeds) })}
      </p>
    </>
  );
}

function WalkerSlot({ data }: { readonly data: WalkerInspector }) {
  const home = data.home;
  const homeRef = home?.ref ?? null;
  const load = data.load;
  return (
    <>
      <p class={styles.row} data-value="role">
        {t("ui.inspector.walker.role", { role: { key: data.roleKey } })}
      </p>
      <p class={styles.row} data-value="home">
        <span>{t("ui.inspector.walker.home", { home: nameOrMark(home?.nameKey ?? null) })}</span>
        {homeRef === null ? null : (
          <button type="button" class={link} data-testid="inspector-show-home" onClick={() => select(homeRef)}>
            {t("ui.inspector.showMe")}
          </button>
        )}
      </p>
      <p class={styles.row} data-value="load">
        {load === null
          ? t("ui.inspector.walker.load", { good: NO_VALUE, amount: NO_VALUE })
          : load.goodKey === null
            ? t(data.carriesKey ?? "ui.inspector.walker.loadNone")
            : t("ui.inspector.walker.load", { good: { key: load.goodKey }, amount: load.amount })}
      </p>
      <p class={styles.row} data-value="target">
        {t("ui.inspector.walker.target", { target: nameOrMark(data.targetKey) })}
      </p>
    </>
  );
}

function TileSlot({ data }: { readonly data: TileInspector }) {
  return (
    <>
      {data.noteKey === undefined ? null : (
        <p class={styles.row} data-value="note">
          {t(data.noteKey)}
        </p>
      )}
      {data.noteKey === undefined ? null : (
        <p class={styles.row} data-value="terrain">
          {t("ui.inspector.tile.ground", { terrain: { key: data.terrainKey } })}
        </p>
      )}
      <p class={styles.row} data-value="position">
        {t("ui.inspector.tile.position", { x: data.x, y: data.y })}
      </p>
      {data.roadKey === null ? null : (
        <p class={styles.row} data-value="road">
          {t("ui.inspector.tile.road", { road: { key: data.roadKey } })}
        </p>
      )}
      <p class={styles.row} data-value="height">
        {t("ui.inspector.tile.height", { height: data.height })}
      </p>
      <p class={styles.row} data-value="water">
        {data.waterDepth > 0 ? t("ui.inspector.tile.water", { depth: data.waterDepth }) : t("ui.inspector.tile.dry")}
      </p>
      <p class={styles.row} data-value="fertility">
        {t("ui.inspector.tile.fertility", { percent: data.fertilityPercent === null ? NO_VALUE : num(data.fertilityPercent) })}
      </p>
      <p class={styles.row} data-value="desirability">
        {t("ui.inspector.tile.desirability", { value: data.desirability === null ? NO_VALUE : num(data.desirability, { signed: true }) })}
      </p>
    </>
  );
}

function Slot({ data }: { readonly data: InspectorData }) {
  switch (data.slot) {
    case "house":
      return <HouseSlot data={data} />;
    case "building":
      return <BuildingSlot data={data} />;
    case "plot":
      return <PlotSlot data={data} />;
    case "walker":
      return <WalkerSlot data={data} />;
    case "tile":
      return <TileSlot data={data} />;
  }
}

/** The fire risk as a cord, and once the building shows its mark, what the mark means. */
function FireRisk({ risk }: { readonly risk: FireRiskSample }) {
  return (
    <>
      <Bar id="fireRisk" labelKey="ui.inspector.fireRisk" percent={risk.percent} tone={risk.marked ? "lacks" : "plain"} />
      {risk.marked ? (
        <p class={fault} data-testid="inspector-fire-mark">
          <BuildingSign kind="fireRisk" class={styles.buildingSign} />
          <span class={styles.reasonText} data-cause={risk.causeKey ?? ""}>
            {risk.causeKey === undefined ? t("ui.inspector.fireRisk.marked") : t(risk.causeKey, risk.causeParams)}
          </span>
        </p>
      ) : null}
      {risk.marked ? <BookLink topic="watch" testId="inspector-book-watch" /> : null}
    </>
  );
}

/** The wear of the walls in the same way (mission 2). */
function Wear({ risk }: { readonly risk: FireRiskSample }) {
  return (
    <>
      <Bar id="wear" labelKey="ui.inspector.wear" percent={risk.percent} tone={risk.marked ? "lacks" : "plain"} />
      {risk.marked && risk.causeKey !== undefined ? (
        <p class={fault} data-testid="inspector-wear-mark">
          <BuildingSign kind="worn" class={styles.buildingSign} />
          <span class={styles.reasonText} data-cause={risk.causeKey}>{t(risk.causeKey, risk.causeParams)}</span>
        </p>
      ) : null}
      {risk.marked ? <BookLink topic="wear" testId="inspector-book-wear" /> : null}
    </>
  );
}

export function Inspector() {
  const data = store.inspector.value;
  if (data === null) return null;
  const reason = data.reason;
  // Why it stands idle, in the words of the sign over it. (The signs of danger and of worn walls have rows of their own, `FireRisk` and `Wear`.)
  const idle = reason === null ? undefined : signNotes.value.find((note) => note.kind !== "fireRisk" && note.kind !== "worn");
  // The sign's words already say that there are no hands and where they come from.
  // And those of an empty stall say why nothing is brought to it.
  const told = idle?.kind === "noHands" ? "ui.inspector.round.blocked.hands" : idle?.kind === "noGoods" ? "ui.inspector.round.blocked.goods" : null;
  const notes = data.notes?.filter((note) => note.key !== told);
  // It stands at the foot, where a long panel does not hide it.
  const topic = data.bookTopic !== undefined && isBookTopic(data.bookTopic) && !(data.fireRisk?.marked === true && data.bookTopic === "watch") && !(data.wear?.marked === true && data.bookTopic === "wear") ? data.bookTopic : null;
  return (
    <aside class={`${plate.plate} ${styles.drawer}`} aria-label={t("ui.inspector.label")} data-testid="inspector" data-slot={data.slot}>
      <header class={styles.header}>
        <h2 class={styles.title} data-value="title">
          {t(data.titleKey, data.titleParams)}
        </h2>
        {data.stateKey === null ? null : (
          <span class={styles.chip} data-value="state">
            {t(data.stateKey)}
          </span>
        )}
        <button type="button" class={`${plate.button} ${plate.cross}`} data-testid="inspector-close" aria-label={t("ui.inspector.close")} title={t("ui.inspector.close")} onClick={closeInspector}>
          <CloseGlyph />
        </button>
      </header>
      <div class={styles.body} data-scrolls="yes">
        {reason === null ? null : (
          <p class={fault} data-testid="inspector-reason" data-reason={reason.key}>
            {idle === undefined ? <WarnSign /> : <BuildingSign kind={idle.kind} class={styles.buildingSign} />}
            <span class={styles.reasonText}>
              {t(reason.key, reason.params)}
              {/* A workshop's reason names the building at fault already, and leads there. */}
              {("making" in data && data.making !== undefined ? [] : (idle?.help ?? [])).filter((line) => line.key !== reason.key).map((line) => (
                <span key={line.key} class={styles.reasonHelp} data-value="sign-help">
                  {t(line.key, line.params)}
                </span>
              ))}
            </span>
            <ShowMe target={reason.showMe} testId="inspector-show-reason" />
          </p>
        )}
        {data.layer === undefined ? null : <LayerLine layer={data.layer} />}
        {/* Above the rest: a house with worn walls may have all else it wants, and the reason would stand below it all. */}
        {data.wear?.marked === true ? <Wear risk={data.wear} /> : null}
        <Slot data={data} />
        {data.slot === "building" && data.page !== undefined ? <CouncilLink page={data.page} {...(data.shrine === undefined ? {} : { keeper: data.shrine.id })} /> : null}
        {notes?.map((note) => (
          <p key={note.key} class={note.warn === true ? fault : styles.row} data-testid="inspector-note" data-value="note" data-note={note.key} data-warn={note.warn === true ? "true" : "false"}>
            {note.warn === true ? <WarnSign /> : null}
            <span class={note.warn === true ? styles.reasonText : undefined}>{t(note.key, note.params)}</span>
          </p>
        ))}
        {data.rounds === undefined ? null : <Rounds rounds={data.rounds} />}
        {data.slot === "building" || data.slot === "plot" ? <LayerOffer /> : null}
        {data.rounds === undefined ? null : <RoundsWhy rounds={data.rounds} />}
        {data.fireRisk === undefined ? null : <FireRisk risk={data.fireRisk} />}
        {data.wear === undefined || data.wear.marked ? null : <Wear risk={data.wear} />}
        {data.rebuild === undefined ? null : (
          <p class={styles.row} data-value="rebuild-cost">
            {t("ui.inspector.rebuild.cost", { rings: tp("ui.status.rings", data.rebuild.cost) })}
          </p>
        )}
        {data.rebuild === undefined || data.rebuild.reasonKey === null ? null : (
          <p class={styles.row} data-value="rebuild-refused">
            {t(data.rebuild.reasonKey)}
          </p>
        )}
      </div>
      {data.actions.length === 0 && topic === null ? null : (
        <footer class={styles.footer} data-many={data.actions.length > 2 ? "yes" : "no"}>
          {data.actions.map((action) => (
            <button key={action} type="button" class={`${plate.button} ${plate.lump} ${styles.action}`} data-testid={`inspector-action-${action}`} disabled={action === "rebuild" && (data.rebuild?.reasonKey ?? null) !== null} {...(action === "follow" ? { "aria-pressed": data.following === true } : {})} onClick={() => inspectorAction(action)}>
              {t(action === "follow" && data.following === true ? "ui.inspector.action.unfollow" : ACTION_KEYS[action])}
            </button>
          ))}
          {topic === null ? null : <BookLink topic={topic} testId="inspector-book" />}
        </footer>
      )}
    </aside>
  );
}
