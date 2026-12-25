// What the player is told of worn walls, sickness and discontent (M2-11; D_m2_risks): the cards of the
// Herald with a place and an advice, the words on the signs and in the panel, the page "Care" of the
// town's sheet and the pages of the Almanac. The town is the street of purse-town.ts with a
// few numbers set in a save.
import { describe, expect, it } from "vitest";
import { signKinds, signNotes } from "../../apps/game/src/guide/signWords";
import type { HeraldMessage } from "../../apps/game/src/herald/herald";
import { createTownWatch } from "../../apps/game/src/herald/watch";
import { createGameLoop } from "../../apps/game/src/loop/gameLoop";
import { createSimBridge } from "../../apps/game/src/loop/simBridge";
import { fakeClock, manualFrames } from "../../apps/game/src/loop/testSupport";
import { createTownReader } from "../../apps/game/src/loop/townSample";
import { careCause, moodHelp } from "../../apps/game/src/refbook/careFacts";
import type { ContentDb, TownRiskDef } from "../../packages/content/src/index";
import en from "../../packages/content/text/en.json";
import ru from "../../packages/content/text/ru.json";
import { loadSim, type SaveDoc } from "../../packages/sim-core/src/index";
import type { UiSample } from "../../packages/ui/src/index";
import { heraldBookTopic, heraldPage, heraldSign, topicEntry } from "../../packages/ui/src/refbook";
import { content2, playMonths, purseTown, shipped2 } from "./purse-town";
import { DAYS_PER_MONTH, TICKS_PER_DAY, TICKS_PER_MONTH, content, foundTown, slotsOf, townOf, type Town } from "./town";

const rules = content2.townRisk as TownRiskDef;
const { markerAt, eventAt, rebuildCostPercent } = content2.risk;

const keysIn = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(keysIn);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([name, inner]) => (/^(key|\w+Key)$/.test(name) && typeof inner === "string" ? [inner] : keysIn(inner)));
};
const has = (texts: Readonly<Record<string, string>>, key: string): boolean => texts[key] !== undefined || texts[`${key}.other`] !== undefined;
const unwritten = (value: unknown): string[] => [...new Set(keysIn(value))].filter((key) => !has(ru, key) || !has(en, key));

type Parts = { readonly [K in keyof TownRiskDef]?: Partial<TownRiskDef[K]> };
const withRules = (parts: Parts): ContentDb => ({
  ...content2, townRisk: { wear: { ...rules.wear, ...parts.wear }, health: { ...rules.health, ...parts.health }, discontent: { ...rules.discontent, ...parts.discontent } },
});
const never = { health: { sickChancePercent: 0 }, wear: { collapseChancePercent: 0 } } as const;

type Column = (name: string) => { [slot: number]: number };
function altered(town: Town, change: (doc: SaveDoc, column: Column) => void, db: ContentDb): Town {
  const doc = town.sim.serialize();
  change(doc, (name) => doc.buildings.columns[name] as unknown as { [slot: number]: number });
  return townOf(loadSim(db, doc), db);
}

const settled = ((): Town => {
  const town = purseTown({}, {}, 11, content2);
  playMonths(town, 14);
  return town;
})();
const home = slotsOf(settled.view, "house_lot").find((slot) => (settled.view.buildings.residents[slot] ?? 0) > 0) as number;
/** The house is set one short of the mark and goes past it by one month's wear. */
const rise = rules.wear.risePerMonth[settled.view.buildings.kind[home] as number] as number;
const monthsLeft = Math.ceil((eventAt - (markerAt - 1 + rise)) / rise);

/** Plays days with a watch over the town, which hears every tick as it does in the game. */
function told(town: Town, db: ContentDb, days: number) {
  const { sim } = town;
  const watch = createTownWatch({ view: sim.view, content: db });
  const out: HeraldMessage[] = [];
  for (let tick = 0; tick < days * TICKS_PER_DAY; tick++) out.push(...watch.events(sim.step().events), ...watch.look());
  return { out, watch, of: (topic: string) => out.filter((message) => message.topic === topic) };
}
const untilMonth = (town: Town): number => Math.ceil((TICKS_PER_MONTH - (town.view.tick % TICKS_PER_MONTH)) / TICKS_PER_DAY) + 1;

describe("worn walls", () => {
  const db = withRules({ ...never });
  const worn = altered(settled, (_, column) => {
    const wear = column("wear");
    for (let slot = 0; slot < settled.view.buildings.slots; slot++) wear[slot] = slot === home ? markerAt - 1 : 0;
  }, db);
  const heard = told(worn, db, untilMonth(worn));
  const { view } = worn;

  it("are announced once with the months that are left, the place and what helps", () => {
    const cards = heard.of("care.worn");
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      severity: "notice", textKey: "herald.care.worn", textParams: { building: { key: "building.house_lot.name" }, months: { key: "guide.span.months", count: monthsLeft } },
      adviceKey: "ui.mender.cause.noPost", standing: 1, place: { building: view.buildings.idAt(home) }, noteKey: "herald.sign.worn",
    });
    expect(monthsLeft).toBeGreaterThanOrEqual(10);
    expect(unwritten(heard.out)).toEqual([]);
    expect(heard.watch.standing().filter((state) => state.topic === "care.worn")).toMatchObject([{ count: 1 }]);
  });

  it("are said in the same words by the sign and the page of the town, which leads to the place", () => {
    expect(signKinds(view, content2, home)).toContain("worn");
    const note = signNotes({ view, content: db, advice: (slot, kind) => heard.watch.signAdvice(slot, kind) }, home).find(({ kind }) => kind === "worn");
    expect(note?.help.map((line) => line.key)).toEqual(["sign.worn.grows", "sign.worn.mender", "ui.mender.cause.noPost"]);
    const care = createTownReader({ view, content: db, mission: shipped2, picture: () => null })()?.care;
    expect(care?.worn).toBe(1);
    const row = care?.cover.find(({ id }) => id === "wear");
    expect(row).toMatchObject({ gap: { key: "ui.mender.cause.noPost", showMe: { select: { kind: "building", id: view.buildings.idAt(home) } } } });
    expect([unwritten(note), unwritten(care)]).toEqual([[], []]);
  });

  it("have a bar and a reason in the panel, which stays with the building when it falls in", () => {
    const falls = withRules({ ...never, wear: { collapseChancePercent: 100 } });
    const town = altered(worn, (_, column) => { column("wear")[home] = eventAt; }, falls);
    const clock = fakeClock();
    const loop = createGameLoop({ sim: town.sim, clock, scheduler: manualFrames(), tickMs: falls.calendar.tickMs, paused: false });
    const bridge = createSimBridge({ sim: town.sim, content: falls, mission: shipped2, loop, clock });
    let last: UiSample | null = null;
    bridge.subscribe((sample) => { last = sample; });
    const inspected = () => bridge.inspect({ kind: "building", id: town.view.buildings.idAt(home) });
    bridge.setSelection({ kind: "building", id: town.view.buildings.idAt(home) });
    clock.advance(1000);
    loop.frame();
    expect(inspected()).toMatchObject({ wear: { percent: 100, marked: true, causeKey: "ui.mender.cause.noPost" } });
    expect(unwritten(inspected())).toEqual([]);
    for (let guard = 0; guard < 40 * TICKS_PER_DAY && town.view.buildings.rubbleFrom(home) === null; guard++) {
      clock.advance(falls.calendar.tickMs);
      loop.frame();
    }
    expect(town.view.buildings.rubbleFrom(home)).toBe("wear");
    clock.advance(1000);
    loop.frame();
    expect((last as UiSample | null)?.selection).toEqual({ kind: "building", id: town.view.buildings.idAt(home) });
    expect(inspected()).toMatchObject({ stateKey: "ui.inspector.state.ruin", reason: { key: "report.wear.rubble" } });
    expect(inspected()?.actions).toContain("rebuild");
  });

  it("that fall in are told with what to do, apart from a fire, and so is what stands again", () => {
    const falls = withRules({ ...never, wear: { collapseChancePercent: 100 } });
    const town = altered(worn, (_, column) => { column("wear")[home] = eventAt; }, falls);
    const heardFall = told(town, falls, untilMonth(town));
    expect(heardFall.of("care.rubble")).toMatchObject([{ severity: "warning", textKey: "herald.care.fell", adviceKey: "herald.care.fell.advice.noPost", adviceParams: { percent: rebuildCostPercent }, place: { building: town.view.buildings.idAt(home) } }]);
    expect(heardFall.of("left.collapse")).toHaveLength(1);
    expect(heardFall.of("left.collapse")[0]?.place).toMatchObject({ building: town.view.buildings.idAt(home) });
    expect(heardFall.out.filter((message) => message.topic.startsWith("fire.") || message.topic === "left.fire")).toEqual([]);
    expect(heardFall.watch.standing().map((state) => state.topic)).toContain("care.rubble");
    town.sim.enqueue({ kind: "rebuild", x: town.view.buildings.x[home] as number, y: town.view.buildings.y[home] as number });
    const again = told(town, falls, 1);
    expect(again.of("care.rebuilt")).toHaveLength(1);
    expect(again.of("fire.rebuilt")).toEqual([]);
    expect([unwritten(heardFall.out), unwritten(again.out)]).toEqual([[], []]);
  });
});

describe("the health of the town", () => {
  it("is announced a month and more before anybody falls ill, with what helps most; then each sick house", () => {
    const db = withRules({ ...never, health: { sickChancePercent: 100 } });
    const town = altered(settled, (doc) => { doc.city.lowHealthMonths = 0; }, db);
    const first = told(town, db, untilMonth(town));
    expect(first.of("care.health")).toMatchObject([{ severity: "notice", textKey: "herald.care.health", textParams: { months: { count: rules.health.noticeMonths - 1 } }, adviceKey: "ui.healer.cause.noPost" }]);
    expect(first.of("care.sick")).toEqual([]);
    const second = told(town, db, (rules.health.noticeMonths - 1) * DAYS_PER_MONTH);
    const sick = second.of("care.sick");
    expect(sick.length).toBeGreaterThan(0);
    expect(sick[0]).toMatchObject({ severity: "warning", textKey: "herald.care.sick", textParams: { days: { key: "guide.span.days", count: rules.health.sickDays } }, adviceKey: "ui.healer.cause.noPost" });
    expect(second.watch.standing().map((state) => state.topic)).toEqual(expect.arrayContaining(["care.health", "care.sick"]));
    const slot = town.view.buildings.slotOf(sick[0]?.place?.building ?? -1);
    const note = signNotes({ view: town.view, content: db, advice: (at, kind) => second.watch.signAdvice(at, kind) }, slot).find(({ kind }) => kind === "sick");
    expect(note?.help.map((line) => line.key)).toEqual(["sign.sick.days", "sign.sick.alone", "ui.healer.cause.noPost"]);
    const care = createTownReader({ view: town.view, content: db, mission: shipped2, picture: () => null })()?.care;
    expect(care).toMatchObject({ low: true, sick: sick.length, state: { key: "council.care.state.now" }, help: { key: "ui.healer.cause.noPost" } });
    expect(care?.parts.reduce((sum, part) => sum + part.most, 0)).toBe(100);
    expect(care?.years.find((row) => row.id === "sick")?.now).toBeGreaterThanOrEqual(sick.length);
    expect([unwritten(first.out), unwritten(second.out), unwritten(note), unwritten(care)]).toEqual([[], [], [], []]);
    // Nobody came: a share of the people leaves, and that is one card about the house, not two.
    const end = told(town, withRules({ ...never }), rules.health.sickDays + 1);
    expect(end.of("left.sick").length).toBeGreaterThan(0);
    expect(end.of("left.sick")[0]?.adviceKey).toBe("ui.healer.cause.noPost");
    expect(end.of("care.well.alone")).toEqual([]);
    expect(unwritten(end.out)).toEqual([]);
  });
});

describe("discontent", () => {
  it("is announced before a family leaves, with what weighs most; the page says it for as long as it lasts", () => {
    const db = withRules({ ...never, discontent: { belowMood: 95 } });
    const town = altered(settled, (doc) => { doc.city.discontentMonths = 0; }, db);
    const first = told(town, db, untilMonth(town));
    expect(first.of("care.unhappy")).toMatchObject([{ severity: "notice", textKey: "herald.care.unhappy", textParams: { months: { count: rules.discontent.noticeMonths - 1 } } }]);
    expect(first.of("left.unhappy")).toEqual([]);
    expect(first.of("care.unhappy")[0]?.adviceKey).toMatch(/^ui\.care\.mood\./);
    expect(unwritten(moodHelp(town.view, db))).toEqual([]);
    const later = told(town, db, (rules.discontent.noticeMonths - 1) * DAYS_PER_MONTH);
    expect(later.of("care.unhappy")).toMatchObject([{ severity: "warning", textKey: "herald.care.unhappy.leaving" }]);
    expect(later.of("left.unhappy").length).toBeGreaterThan(0);
    const care = createTownReader({ view: town.view, content: db, mission: shipped2, picture: () => null })()?.care;
    expect(care?.unhappy?.state.key).toBe("herald.care.unhappy.leaving");
    expect([unwritten(first.out), unwritten(later.out), unwritten(care)]).toEqual([[], [], []]);
  });
});

describe("where it leads", () => {
  it("every card about a lasting trouble opens an entry of the Almanac, and most a page of the town", () => {
    for (const topic of ["care.worn", "care.rubble", "care.health", "care.sick", "care.unhappy", "left.collapse", "left.sick", "left.unhappy"]) {
      const book = heraldBookTopic(topic);
      expect(book, topic).not.toBeNull();
      if (book !== null) expect(topicEntry(book), topic).toMatch(/^care\./);
    }
    expect(["care.worn", "care.health", "care.sick", "care.unhappy"].map(heraldPage)).toEqual(["care", "care", "care", "care"]);
    expect([heraldSign("care.worn"), heraldSign("care.sick")]).toEqual(["worn", "sick"]);
  });

  it("mission 1 has no page, no sign and no word of any of it", () => {
    const town = foundTown();
    town.run(town.view.tick + 30 * TICKS_PER_MONTH);
    const watch = createTownWatch({ view: town.view, content });
    expect(watch.standing().filter((state) => state.topic.startsWith("care."))).toEqual([]);
    for (let slot = 0; slot < town.view.buildings.slots; slot++) expect(signKinds(town.view, content, slot).filter((kind) => kind === "worn" || kind === "sick")).toEqual([]);
  });

  it("a road that does not lead there is named as the cause, for each kind of care", () => {
    for (const care of ["fire", "wear", "health"] as const) expect(unwritten(careCause(settled.view, content2, home, care))).toEqual([]);
  });
});
