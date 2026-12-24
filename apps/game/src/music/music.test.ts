// The page's music: the player's setting, the first press, and the pieces as they ship.
import type { MusicContextLike } from "@rc/audio";
import { loadMusic, loadMusicFiles } from "@rc/content";
import { createMemoryStorage } from "@rc/save";
import type { MusicSnapshot } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createPageMusic, pieceOf, sharedContext } from "./music";
import { MUSIC_SETTINGS_KEY, keepMusicSettings } from "./settings";
import type { SettingsStore } from "../voice/settings";

const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

function page(store: SettingsStore = createMemoryStorage()) {
  const asked: string[] = [];
  let run: () => void = () => undefined;
  let time = 0;
  const node = { connect: () => undefined, disconnect: () => undefined };
  const context = {
    state: "suspended", get currentTime() { return time / 1000; }, destination: null,
    resume() {
      context.state = "running";
      return Promise.resolve();
    },
    createGain: () => ({ ...node, gain: { value: 0, setValueAtTime: () => undefined, linearRampToValueAtTime: () => undefined } }),
    createBufferSource: () => ({ ...node, buffer: null, onended: null, loop: false, loopStart: 0, loopEnd: 0, start: () => undefined, stop: () => undefined }),
    decodeAudioData: (_bytes: ArrayBuffer, done: (buffer: unknown) => void) => done("sound"),
  };
  const music = createPageMusic({
    music: loadMusic(), files: loadMusicFiles(), store, createContext: () => context as unknown as MusicContextLike,
    load(url) {
      asked.push(url);
      return Promise.resolve(new ArrayBuffer(4));
    },
    now: () => time, random: () => 0.5, every: (_ms, tick) => { run = tick; }, watchHidden: (told) => told(false),
  });
  const pass = async (ms: number): Promise<void> => {
    for (let gone = 0; gone < ms; gone += 250) {
      time += 250;
      run();
      await settle();
    }
  };
  return { music, asked, pass };
}

describe("the music of the page", () => {
  it("asks for the opening piece after the first press and not before", async () => {
    const { music, asked, pass } = page();
    await pass(2000);
    expect(asked).toEqual([]);
    expect(music.facts().state).toBe("waiting");
    music.unlock();
    await pass(1000);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/^\.\/music\/desert_theme\.[0-9a-f]{10}\.m4a$/);
    expect(music.facts()).toMatchObject({ mood: "start", state: "playing", piece: "desert_theme", volumePercent: loadMusic().play.defaultVolumePercent });
  });

  it("a player who turned the music off hears none of it and downloads none", async () => {
    const store = createMemoryStorage();
    keepMusicSettings(store, { volumePercent: 30, muted: true });
    await settle();
    const { music, asked, pass } = page(store);
    music.unlock();
    await pass(3000);
    expect(asked).toEqual([]);
    expect(music.facts()).toMatchObject({ state: "off", volumePercent: 30, muted: true });
    const seen: MusicSnapshot[] = [];
    const stop = music.subscribe((snapshot) => seen.push(snapshot));
    music.setMuted(false);
    await pass(1000);
    expect(music.facts().state).toBe("playing");
    music.setVolume(0);
    expect(music.facts().state).toBe("off");
    expect(seen.map((snapshot) => [snapshot.volumePercent, snapshot.muted])).toEqual([[30, true], [30, false], [0, false]]);
    stop();
    await settle();
    const kept = await store.readMeta(MUSIC_SETTINGS_KEY);
    expect(kept.ok && kept.value).toEqual({ volumePercent: 0, muted: false });
  });

  it("goes on with the default when the storage fails", async () => {
    const { music, pass } = page({ readMeta: () => Promise.reject(new Error("shut")), writeMeta: () => Promise.reject(new Error("shut")) });
    music.unlock();
    await pass(1000);
    expect(music.facts().state).toBe("playing");
    expect(() => music.setVolume(20)).not.toThrow();
  });
});

describe("the pieces", () => {
  it("a loop jumps back by exactly one round from inside the stretch its file carries twice", () => {
    const def = loadMusic().pieces.find((piece) => piece.rounds > 1);
    if (def === undefined) throw new Error("no loop");
    const { loop, lengthMs } = pieceOf(def, "music/x.m4a");
    const round = def.endMs - def.startMs;
    expect(lengthMs).toBe(round * def.rounds);
    expect((loop?.endMs ?? 0) - (loop?.startMs ?? 0)).toBe(round);
    expect(loop?.endMs ?? 0).toBeLessThan(round + def.wrapMs);
    expect(loop?.startMs ?? 0).toBeGreaterThan(0);
  });

  it("one context is made for all sound, at the first call", () => {
    let made = 0;
    const context = sharedContext(() => ({ number: ++made }));
    expect(made).toBe(0);
    expect(context()).toBe(context());
    expect(made).toBe(1);
  });
});
