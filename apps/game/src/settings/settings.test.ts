import { createMemoryStorage } from "@rc/save";
import type { SettingsSnapshot } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { INPUT_SETTINGS_KEY } from "../input/settings";
import { clearableStorage } from "./clearing";
import { INTERFACE_SETTINGS_KEY, LANGUAGE_KEY, PICTURE_SETTINGS_KEY, languageFrom, pictureFrom, scaleFrom } from "./kept";
import { createPageSettings, type PageSettingsOptions, type SettingsDevice } from "./pageSettings";
import { createDrawRate, createSlowWatch, qualityOf, roomFor, shownScale } from "./picture";

describe("what a preset asks of the view", () => {
  it("caps the pixels first", () => {
    const ratios = (pixelRatio: number): number[] => (["sharp", "balanced", "fast"] as const).map((preset) => qualityOf(preset, { pixelRatio, byFinger: false }).pixelRatio);
    expect(ratios(1)).toEqual([1, 1, 0.75]);
    expect(ratios(2)).toEqual([2, 1.5, 1]);
    expect(ratios(3)).toEqual([2, 1.5, 1]);
    expect(ratios(0)).toEqual([1, 1, 0.75]);
  });

  it("keeps the light fires a phone had, and gives the full ones to who asks for a sharp picture", () => {
    const light = (byFinger: boolean): boolean[] => (["sharp", "balanced", "fast"] as const).map((preset) => qualityOf(preset, { pixelRatio: 1, byFinger }).lightFires);
    expect(light(false)).toEqual([false, false, true]);
    expect(light(true)).toEqual([false, true, true]);
  });
});

describe("how often a frame is drawn", () => {
  const rate = { idleAfterMs: 2000, idleFrameMs: 250 };
  const drawn = (from: number, to: number, draws: (at: number) => boolean): number => {
    let count = 0;
    for (let at = from; at < to; at += 20) if (draws(at)) count += 1;
    return count;
  };

  it("is every frame while the town runs, a few a second when it stands alone, and none unseen", () => {
    const pace = createDrawRate(rate);
    const still = { paused: true, hidden: false, moving: false };
    expect(drawn(0, 1000, (at) => pace.draws(at, { ...still, paused: false }))).toBe(50);
    // The last running frame was at 980: two seconds more at the full rate.
    expect(drawn(1000, 2980, (at) => pace.draws(at, still))).toBe(99);
    expect(drawn(2980, 5480, (at) => pace.draws(at, still))).toBeLessThanOrEqual(10);
    expect(drawn(5480, 6480, (at) => pace.draws(at, { ...still, hidden: true }))).toBe(0);
    pace.touched(6480);
    expect(drawn(6480, 7480, (at) => pace.draws(at, still))).toBe(50);
    expect(drawn(20_000, 21_000, (at) => pace.draws(at, { ...still, moving: true }))).toBe(50);
  });
});

describe("the watch for a slow picture", () => {
  const watch = () => createSlowWatch({ warmUpMs: 1000, windowMs: 1000, slowBelowFps: 28, looks: 3 });
  const run = (of: ReturnType<typeof watch>, frameMs: number, seconds: number): number => {
    let told = 0;
    for (let passed = 0; passed < seconds * 1000; passed += frameMs) if (of.frame(frameMs)) told += 1;
    return told;
  };

  it("tells once, after three slow looks on end", () => {
    const slow = watch();
    expect(run(slow, 50, 3.9)).toBe(0);
    expect(run(slow, 50, 1)).toBe(1);
    expect(run(slow, 50, 30)).toBe(0);
  });

  it("does not take a held rate of 30, a short slowness or two halves of one for it", () => {
    expect(run(watch(), 1000 / 30, 60)).toBe(0);
    const short = watch();
    expect(run(short, 50, 3) + run(short, 16, 3) + run(short, 50, 2)).toBe(0);
    const broken = watch();
    let told = run(broken, 50, 3);
    broken.broken();
    told += run(broken, 50, 2);
    expect(told).toBe(0);
  });
});

describe("the size of the interface", () => {
  it("has 130 % on a small laptop, and only what fits elsewhere", () => {
    expect(roomFor({ width: 1280, height: 800 }, "full")).toEqual([100, 115, 130]);
    expect(roomFor({ width: 1024, height: 768 }, "full")).toEqual([100]);
    expect(roomFor({ width: 320, height: 500 }, "tall")).toEqual([100]);
    expect(shownScale(130, [100, 115])).toBe(115);
    expect(shownScale(100, [100, 115])).toBe(100);
  });
});

describe("what was kept", () => {
  it("is not trusted", () => {
    for (const odd of [null, 7, "fast", [], { preset: "ultra", calm: "yes", fastOffered: 1, scale: 200, language: "de" }]) {
      expect(pictureFrom(odd)).toEqual({ preset: "balanced", calm: null, fastOffered: false });
      expect(scaleFrom(odd)).toBe(100);
      expect(languageFrom(odd)).toBeNull();
    }
    expect(pictureFrom({ preset: "fast", calm: false, fastOffered: true })).toEqual({ preset: "fast", calm: false, fastOffered: true });
  });
});

describe("a store that is being cleared", () => {
  it("takes nothing more once it is empty, and works on when the clearing failed", async () => {
    const memory = createMemoryStorage();
    const storage = clearableStorage(memory);
    expect((await storage.writeMeta("a", 1)).ok).toBe(true);
    const emptied = storage.empty();
    expect((await storage.writeMeta("a", 2)).ok).toBe(false);
    expect(await emptied).toBe(true);
    expect((await storage.writeMeta("a", 3)).ok).toBe(false);
    expect(await memory.readMeta("a")).toEqual({ ok: true, value: null });

    const broken = clearableStorage({ ...createMemoryStorage(), clear: () => Promise.reject(new Error("no")) });
    expect(await broken.empty()).toBe(false);
    expect((await broken.writeMeta("a", 1)).ok).toBe(true);
  });
});

describe("the page's settings", () => {
  const FACTS = { pixelRatio: 1, byFinger: false, lessMovement: false, finePointer: true, fullScreen: false, homeScreen: null, box: { width: 1280, height: 800 }, shape: "full" } as const;
  function page(options: Partial<PageSettingsOptions> & { facts?: Partial<ReturnType<SettingsDevice["facts"]>> } = {}) {
    const store = options.store ?? createMemoryStorage();
    let tell = (): void => undefined;
    let facts: ReturnType<SettingsDevice["facts"]> = { ...FACTS, ...options.facts };
    const settings = createPageSettings({
      store, asked: options.asked ?? { language: null, scroll: null }, soundDefaults: { musicPercent: 50, voicePercent: 80 }, keys: [],
      device: { facts: () => facts, setFullScreen: () => undefined, putOnHomeScreen: () => undefined, onChange: (listener) => void (tell = listener) },
    });
    const seen: SettingsSnapshot[] = [];
    settings.settings.subscribe((now) => void seen.push(now));
    const last = (): SettingsSnapshot => seen[seen.length - 1] as SettingsSnapshot;
    return { store, settings, last, turn: (next: Partial<typeof facts>) => { facts = { ...facts, ...next }; tell(); } };
  }

  it("keep how the subjects of the messages come, only where it is not the usual way, and which hints were had", async () => {
    const first = page();
    await first.settings.read;
    expect(first.last().messages.find((subject) => subject.id === "daily")?.shows).toBe("log");
    first.settings.settings.setSubjectShows("purse", "log");
    first.settings.settings.setSubjectShows("daily", "card");
    first.settings.settings.setSubjectShows("daily", "log");
    first.settings.settings.hintSeen("turn");
    expect(await first.store.readMeta("settings.messages")).toEqual({ ok: true, value: { shows: { purse: "log" } } });
    const second = page({ store: first.store });
    await second.settings.read;
    expect(second.settings.subjectShows("purse")).toBe("log");
    expect(second.last()).toMatchObject({ hints: { on: true, seen: ["turn"] }, changed: { messages: true } });
    second.settings.settings.setHintsOn(false);
    second.settings.settings.reset("messages");
    // The usual values bring the hints back on, and not the ones that were had: that has its own button.
    expect(second.last()).toMatchObject({ hints: { on: true, seen: ["turn"] }, changed: { messages: false } });
    second.settings.settings.hintsAgain();
    expect(second.last().hints.seen).toEqual([]);
  });

  it("come back on the next visit, and each page goes back to its usual values alone", async () => {
    const first = page();
    await first.settings.read;
    first.settings.settings.setPreset("fast");
    first.settings.settings.setCalm(true);
    first.settings.settings.setScale(115);
    first.settings.settings.setLanguage("en");
    first.settings.scroll.set("pan");
    first.settings.controls.setPace("quick");
    const second = page({ store: first.store });
    await second.settings.read;
    expect(second.last()).toMatchObject({ preset: "fast", calm: true, scale: 115, language: "en", changed: { picture: true, interface: true, controls: true } });
    expect(second.settings.input).toMatchObject({ scrollGesture: "pan", panPace: "quick" });
    second.settings.settings.reset("interface");
    expect(second.last()).toMatchObject({ preset: "fast", scale: 100, language: "en", changed: { picture: true, interface: false, controls: true } });
    second.settings.settings.reset("picture");
    second.settings.settings.reset("controls");
    expect(second.last().changed).toEqual({ picture: false, interface: false, messages: false, controls: false });
    expect(second.settings.language).toBe("en");
  });

  it("follow the system in calm until the player says otherwise, and the window in size", async () => {
    const { settings, last, turn } = page({ facts: { lessMovement: true } });
    await settings.read;
    expect(last().calm).toBe(true);
    turn({ lessMovement: false });
    expect(last().calm).toBe(false);
    settings.settings.setCalm(false);
    turn({ lessMovement: true });
    expect(last().calm).toBe(false);
    settings.settings.setScale(130);
    turn({ box: { width: 1024, height: 768 } });
    expect(last()).toMatchObject({ scale: 130, shownScale: 100 });
    turn({ box: { width: 1280, height: 800 } });
    expect(last().shownScale).toBe(130);
  });

  it("let the address win for a visit without keeping it", async () => {
    const { store, settings } = page({ asked: { language: "en", scroll: "zoom" } });
    await settings.read;
    expect(settings.language).toBe("en");
    expect(settings.input.scrollGesture).toBe("zoom");
    expect(await store.readMeta(LANGUAGE_KEY)).toEqual({ ok: true, value: null });
    // Another setting of the same record is kept without the address's word.
    settings.controls.setEdgeScroll(false);
    expect(await store.readMeta(INPUT_SETTINGS_KEY)).toMatchObject({ value: { scrollGesture: "auto", edgeScroll: false } });
    settings.settings.setLanguage("ru");
    expect(settings.language).toBe("ru");
  });

  it("do not undo what the player set before the store answered", async () => {
    const store = createMemoryStorage();
    await store.writeMeta(PICTURE_SETTINGS_KEY, { preset: "sharp", calm: null, fastOffered: false });
    await store.writeMeta(INTERFACE_SETTINGS_KEY, { scale: 115 });
    const { settings, last } = page({ store });
    settings.settings.setPreset("fast");
    await settings.read;
    expect(last()).toMatchObject({ preset: "fast", scale: 115 });
  });

  it("offer the fast picture once, ever, and never switch by themselves", async () => {
    const first = page();
    await first.settings.read;
    first.settings.pictureIsSlow();
    expect(first.last()).toMatchObject({ offerFast: true, preset: "balanced" });
    first.settings.settings.answerFast(false);
    expect(first.last()).toMatchObject({ offerFast: false, preset: "balanced" });
    first.settings.pictureIsSlow();
    expect(first.last().offerFast).toBe(false);
    const second = page({ store: first.store });
    await second.settings.read;
    second.settings.pictureIsSlow();
    expect(second.last().offerFast).toBe(false);
    const third = page();
    await third.settings.read;
    third.settings.pictureIsSlow();
    third.settings.settings.answerFast(true);
    expect(third.last()).toMatchObject({ offerFast: false, preset: "fast" });
  });

  it("count and clear what the shell keeps, and say when it did not work", async () => {
    const { settings, last } = page();
    await settings.read;
    let works = false;
    settings.connectData({ count: () => Promise.resolve({ towns: 1, saves: 3, protected: true }), clear: () => Promise.resolve(works) });
    settings.settings.readData();
    await Promise.resolve().then(() => undefined).then(() => undefined);
    expect(last().kept).toEqual({ towns: 1, saves: 3, protected: true });
    settings.settings.clearData();
    expect(last().clearing).toBe("working");
    await new Promise((done) => setTimeout(done, 0));
    expect(last().clearing).toBe("failed");
    works = true;
    settings.settings.clearData();
    await new Promise((done) => setTimeout(done, 0));
    expect(last().clearing).toBe("working");
  });
});
