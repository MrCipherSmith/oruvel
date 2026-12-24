// The music through Web Audio, with a stand-in for the context: nothing before the first
// press, fades along straight lines that can be turned round, loops, and files that fail.
import { describe, expect, it } from "vitest";

import { createWebMusicOutput, type MusicContextLike, type MusicRequest, type MusicSourceLike } from "./musicOutput";

interface FakeSource extends MusicSourceLike { began: { at: number; offset: number } | null; stopsAt: number | null }

function fake() {
  const context = {
    state: "suspended", currentTime: 0, destination: "speakers", sources: [] as FakeSource[], gains: 0, decodeFails: false,
    resume() {
      context.state = "running";
      return Promise.resolve();
    },
    createGain() {
      context.gains += 1;
      return { gain: { value: 1, setValueAtTime: () => undefined, linearRampToValueAtTime: () => undefined }, connect: () => undefined, disconnect: () => undefined };
    },
    createBufferSource() {
      const source: FakeSource = {
        buffer: null, onended: null, loop: false, loopStart: 0, loopEnd: 0, began: null, stopsAt: null, connect: () => undefined, disconnect: () => undefined,
        start(at, offset) { source.began = { at: at ?? 0, offset: offset ?? 0 }; },
        stop(at) { source.stopsAt = at ?? context.currentTime; },
      };
      context.sources.push(source);
      return source;
    },
    decodeAudioData(_bytes: ArrayBuffer, done: (buffer: unknown) => void, failed: (error: unknown) => void) {
      if (context.decodeFails) failed(new Error("not audio"));
      else done("sound");
    },
  };
  return context;
}
const settle = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};
const request = (patch: Partial<MusicRequest> = {}): MusicRequest => ({ url: "a", fromMs: 0, lengthMs: 100_000, fadeInMs: 4000, fadeOutMs: 0, loop: null, ...patch });
const make = (context: ReturnType<typeof fake>, load: () => Promise<ArrayBuffer> = () => Promise.resolve(new ArrayBuffer(8))) =>
  createWebMusicOutput({ createContext: () => context as unknown as MusicContextLike, load, volumePercent: 50 });

describe("the music's output", () => {
  it("makes no context and asks for no file before the first press, and never throws without Web Audio", () => {
    const context = fake();
    const output = make(context);
    expect(output.ready).toBe(false);
    expect(output.stats.context).toBe("none");
    expect(output.play(request()).state).toBe("failed");
    expect(output.stats.requested).toBe(0);
    output.unlock();
    expect(output.ready).toBe(true);
    const none = createWebMusicOutput({ createContext: () => null, load: () => Promise.reject(new Error("no")), volumePercent: 50 });
    none.unlock();
    none.unlock();
    none.setLevel(0.5, 100);
    none.setVolume(20);
    expect(none.ready).toBe(false);
    const broken = createWebMusicOutput({ createContext: () => { throw new Error("refused"); }, load: () => Promise.reject(new Error("no")), volumePercent: 50 });
    expect(() => broken.unlock()).not.toThrow();
  });

  it("fades a piece in, and a fade that is turned round goes on from where it is", async () => {
    const context = fake();
    const output = make(context);
    output.unlock();
    const sound = output.play(request());
    expect(sound.state).toBe("loading");
    await settle();
    expect(sound.state).toBe("playing");
    context.currentTime = 2;
    expect(sound.level).toBeCloseTo(0.5);
    expect(sound.playedMs).toBe(2000);
    sound.stop(6000);
    context.currentTime = 5;
    expect(sound.level).toBeCloseTo(0.25);
    expect(context.sources[0]?.stopsAt).toBe(8);
    context.sources[0]?.onended?.();
    expect(sound.state).toBe("ended");
    expect(context.sources[0]?.buffer).toBeNull();
  });

  it("loops inside the file, fades the last round out, and finds its place in a later round", async () => {
    const context = fake();
    const output = make(context);
    output.unlock();
    const loop = { startMs: 1000, endMs: 65_000 };
    const sound = output.play(request({ lengthMs: 128_000, fadeOutMs: 6000, loop }));
    output.play(request({ lengthMs: 128_000, fadeOutMs: 6000, loop, fromMs: 66_000 }));
    await settle();
    expect(context.sources[0]).toMatchObject({ loop: true, loopStart: 1, loopEnd: 65, stopsAt: 128, began: { offset: 0 } });
    expect(context.sources[1]).toMatchObject({ stopsAt: 62, began: { offset: 2 } });
    context.currentTime = 125;
    expect(sound.level).toBeCloseTo(0.5);
  });

  it("moves the common level and the volume along lines", () => {
    const context = fake();
    const output = make(context);
    output.unlock();
    expect(output.stats.volume).toBeCloseTo(0.25);
    output.setLevel(0.35, 1000);
    context.currentTime = 0.5;
    expect(output.stats.level).toBeCloseTo(0.675);
    context.currentTime = 9;
    expect(output.stats.level).toBeCloseTo(0.35);
    output.setVolume(100);
    context.currentTime = 10;
    expect(output.stats.volume).toBe(1);
  });

  it("a file that does not come or is no sound fails quietly; one stopped before it came never sounds", async () => {
    const context = fake();
    const missing = make(context, () => Promise.reject(new Error("404")));
    missing.unlock();
    const lost = missing.play(request());
    await settle();
    expect(lost.state).toBe("failed");
    const output = make(context);
    output.unlock();
    const early = output.play(request());
    early.stop(500);
    await settle();
    expect(early.state).toBe("ended");
    expect(context.sources).toHaveLength(0);
    context.decodeFails = true;
    const noise = output.play(request());
    await settle();
    expect(noise.state).toBe("failed");
  });
});
