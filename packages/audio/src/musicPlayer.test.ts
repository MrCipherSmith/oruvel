// What comes next and when, with a clock that is moved by hand and chances that are given.
import { describe, expect, it } from "vitest";

import type { MusicOutput, MusicRequest, MusicSoundState } from "./musicOutput";
import { createMusicPlayer, type MusicPlayerTunables } from "./musicPlayer";

type Mood = "start" | "routine" | "trouble";

const play: MusicPlayerTunables = {
  crossfadeMs: 6000, softStartMs: 2000, switchFadeMs: 400, hiddenFadeMs: 250, gapMinSeconds: 20, gapMaxSeconds: 60, repeatGapPercent: 200, gapCapSeconds: 150,
  maxInRow: 2, moodStaySeconds: 45, duckPercent: 35, duckMs: 300, unduckMs: 1500, unduckDelayMs: 1000, pausePercent: 60, pauseMs: 800, loadTimeoutMs: 20_000, retrySeconds: 120,
};

function stage(options: { missing?: string[]; random?: () => number; off?: boolean; ready?: boolean; hang?: string[] } = {}) {
  let time = 0;
  let ready = options.ready ?? true;
  const missing = new Set(options.missing ?? []);
  const sounds: { request: MusicRequest; began: number; stopsAt: number; fade: number | null; state: () => MusicSoundState }[] = [];
  const levels: { level: number; ms: number }[] = [];
  const output: MusicOutput = {
    get ready() { return ready; },
    play(request) {
      const lost = missing.has(request.url);
      const hangs = options.hang?.includes(request.url) === true;
      const entry = { request, began: time, stopsAt: time + request.lengthMs - request.fromMs, fade: null as number | null, state: (): MusicSoundState => (lost ? "failed" : hangs ? "loading" : time >= entry.stopsAt ? "ended" : "playing") };
      sounds.push(entry);
      return {
        get state() { return entry.state(); },
        get playedMs() { return request.fromMs + time - entry.began; },
        get level() { return 1; },
        stop(ms) {
          entry.fade = ms;
          entry.stopsAt = Math.min(entry.stopsAt, time + ms);
        },
      };
    },
    setLevel: (level, ms) => void levels.push({ level, ms }),
    setVolume: () => undefined,
  };
  const player = createMusicPlayer<Mood>({
    pieces: [
      { id: "calm", url: "calm", lengthMs: 90_000, loop: null },
      { id: "daily", url: "daily", lengthMs: 120_000, loop: null },
      { id: "tense", url: "tense", lengthMs: 128_000, loop: { startMs: 1000, endMs: 65_000 } },
    ],
    moods: { start: [{ piece: "calm", weight: 1 }], routine: [{ piece: "daily", weight: 3 }, { piece: "calm", weight: 1 }], trouble: [{ piece: "tense", weight: 1 }] },
    mood: "start", urgent: "trouble", play, output, now: () => time, random: options.random ?? (() => 0.5), off: options.off ?? false,
  });
  const run = (seconds: number): void => {
    for (let i = 0; i < seconds * 4; i++) {
      time += 250;
      player.tick();
    }
  };
  player.tick();
  player.tick();
  return { player, sounds, levels, run, missing, wake: () => { ready = true; }, now: () => time };
}

describe("the music player", () => {
  it("waits for the first press and then opens with the mood's first piece", () => {
    const { player, sounds, run, wake } = stage({ ready: false });
    run(30);
    expect(sounds).toHaveLength(0);
    expect(player.facts().state).toBe("waiting");
    wake();
    run(1);
    expect(player.facts()).toMatchObject({ state: "playing", piece: "calm", begun: ["calm"] });
    expect(sounds[0]?.request.fadeInMs).toBe(play.softStartMs);
  });

  it("leaves 20 to 60 seconds of silence after a piece, and longer ones the more often it repeats", () => {
    const { player, sounds, run } = stage();
    run(91);
    expect(player.facts()).toMatchObject({ state: "silence", piece: null });
    run(600);
    const gaps = sounds.slice(1).map((sound, i) => (sound.began - (sounds[i]?.began ?? 0) - 90_000) / 1000);
    expect(Math.round(gaps[0] ?? 0)).toBe(40);
    expect(Math.round(gaps[1] ?? 0)).toBe(80);
    expect(Math.round(gaps[2] ?? 0)).toBe(150); // the cap
  });

  it("goes over to trouble at once with a crossfade, and back only after a while", () => {
    const { player, sounds, run } = stage();
    run(10);
    player.setMood("trouble");
    run(0.5);
    expect(player.facts()).toMatchObject({ mood: "trouble", piece: "tense" });
    expect(player.facts().sounding.map((sound) => sound.piece)).toEqual(["tense", "calm"]);
    expect(sounds[0]?.fade).toBe(play.crossfadeMs);
    expect(sounds[1]?.request).toMatchObject({ fadeInMs: play.crossfadeMs, fadeOutMs: play.crossfadeMs });
    player.setMood("routine");
    run(30);
    expect(player.facts()).toMatchObject({ mood: "trouble", wanted: "routine", piece: "tense" });
    run(20);
    expect(player.facts()).toMatchObject({ mood: "routine", piece: "daily" });
  });

  it("a piece that belongs to the next mood too plays on, and that mood's own first piece follows it", () => {
    const { player, sounds, run } = stage({ random: () => 0.99 });
    run(5);
    player.setMood("routine");
    run(60);
    expect(player.facts()).toMatchObject({ mood: "routine", piece: "calm" });
    run(100);
    expect(sounds.map((sound) => sound.request.url)).toEqual(["calm", "daily"]);
  });

  it("speaks up at once for trouble in a silence, and waits the silence out for the everyday", () => {
    const { player, run } = stage();
    run(92);
    player.setMood("routine");
    run(5);
    expect(player.facts()).toMatchObject({ mood: "routine", state: "silence" });
    player.setMood("trouble");
    run(1);
    expect(player.facts()).toMatchObject({ mood: "trouble", piece: "tense" });
  });

  it("draws by weight and plays nothing three times in a row", () => {
    let seed = 7;
    const { player, run } = stage({ random: () => ((seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647) });
    player.setMood("routine");
    run(3 * 3600);
    const { begun } = player.facts();
    expect(new Set(begun)).toEqual(new Set(["daily", "calm"]));
    expect(begun.filter((piece) => piece === "daily").length).toBeGreaterThan(begun.length / 2);
    for (let i = 2; i < begun.length; i++) expect(begun[i] === begun[i - 1] && begun[i] === begun[i - 2]).toBe(false);
  });

  it("goes under the herald's words and comes back a moment after them; a pause makes it quieter", () => {
    const { player, levels, run } = stage();
    player.setDucked(true);
    expect(levels).toEqual([{ level: 0.35, ms: 300 }]);
    player.setPaused(true);
    player.setDucked(false);
    run(0.5);
    player.setDucked(true); // the next line of the herald: the music did not come up between
    player.setDucked(false);
    run(0.5);
    expect(levels).toHaveLength(1);
    run(2);
    expect(levels[1]).toEqual({ level: 0.6, ms: 1500 });
    player.setPaused(false);
    expect(levels[2]).toEqual({ level: 1, ms: 1500 });
  });

  it("stops with a hidden page and goes on from the same place", () => {
    const { player, sounds, run } = stage();
    run(30);
    player.setHidden(true);
    expect(sounds[0]?.fade).toBe(play.hiddenFadeMs);
    run(500);
    expect(sounds).toHaveLength(1);
    expect(player.facts().state).toBe("hidden");
    player.setHidden(false);
    run(1);
    expect(sounds[1]?.request).toMatchObject({ url: "calm", fromMs: 30_000 });
    expect(player.facts().begun).toEqual(["calm"]);
  });

  it("is silent and asks for nothing while it is off, and begins when it is turned on", () => {
    const { player, sounds, run } = stage({ off: true });
    run(100);
    expect(sounds).toHaveLength(0);
    player.setOff(false);
    run(1);
    expect(player.facts().piece).toBe("calm");
    player.setOff(true);
    expect(sounds[0]?.fade).toBe(play.switchFadeMs);
    run(1);
    expect(player.facts()).toMatchObject({ state: "off", sounding: [] });
  });

  it("skips a piece that cannot be had, takes another of the mood, and asks again later", () => {
    const { player, sounds, run, missing } = stage({ missing: ["daily", "tense"] });
    player.setMood("trouble");
    run(5);
    expect(player.facts()).toMatchObject({ mood: "trouble", piece: "calm", skipped: 1 }); // what was playing plays on
    run(100);
    expect(player.facts().piece).toBeNull();
    missing.clear();
    run(140);
    expect(player.facts().piece).toBe("tense");
    expect(sounds.length).toBeLessThan(6);
    const hanging = stage({ hang: ["calm"] });
    hanging.run(25);
    expect(hanging.player.facts()).toMatchObject({ skipped: 1, state: "silence" });
  });
});
