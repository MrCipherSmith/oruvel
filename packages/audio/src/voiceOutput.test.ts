// The voice through Web Audio, with a stand-in for the context and for the fetch: nothing
// before the first click, one request for one line, a fade on stop, and a file that fails.
import { describe, expect, it } from "vitest";

import { busGain, createWebVoiceOutput, type AudioContextLike, type BufferSourceLike, type GainNodeLike } from "./voiceOutput";

interface FakeGain extends GainNodeLike {
  readonly ramps: { value: number; time: number }[];
  connected: unknown;
}

interface FakeSource extends BufferSourceLike {
  startedAt: number | null;
  stoppedAt: number | null;
}

interface FakeContext extends AudioContextLike {
  state: string;
  currentTime: number;
  readonly gains: FakeGain[];
  readonly sources: FakeSource[];
  decodeFails: boolean;
}

function fakeContext(): FakeContext {
  const context: FakeContext = {
    state: "suspended",
    currentTime: 0,
    destination: "speakers",
    gains: [],
    sources: [],
    decodeFails: false,
    resume() {
      context.state = "running";
      return Promise.resolve();
    },
    createGain() {
      const ramps: { value: number; time: number }[] = [];
      const gain: FakeGain = {
        ramps,
        connected: null,
        gain: { value: 1, setValueAtTime: () => undefined, linearRampToValueAtTime: (value, time) => ramps.push({ value, time }) },
        connect(to) { gain.connected = to; },
        disconnect() { gain.connected = null; },
      };
      context.gains.push(gain);
      return gain;
    },
    createBufferSource() {
      const source: FakeSource = {
        buffer: null, onended: null, startedAt: null, stoppedAt: null,
        connect: () => undefined,
        disconnect: () => undefined,
        start() { source.startedAt = context.currentTime; },
        stop(when) { source.stoppedAt = when ?? context.currentTime; },
      };
      context.sources.push(source);
      return source;
    },
    decodeAudioData(bytes, done, failed) {
      if (context.decodeFails) failed(new Error("not audio"));
      else done({ bytes: bytes.byteLength });
    },
  };
  return context;
}

/** Lets the promises of a load run. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

function setUp(load: (url: string) => Promise<ArrayBuffer> = () => Promise.resolve(new ArrayBuffer(8))) {
  const context = fakeContext();
  const loaded: string[] = [];
  let made = 0;
  const output = createWebVoiceOutput({
    volumePercent: 80,
    createContext() {
      made += 1;
      return context;
    },
    load(url) {
      loaded.push(url);
      return load(url);
    },
  });
  return { context, output, loaded, made: () => made };
}

describe("the voice output", () => {
  it("makes no context and asks for nothing before the first click", () => {
    const { output, loaded, made } = setUp();
    expect(output.unlocked).toBe(false);
    expect(made()).toBe(0);
    expect(output.play("voice/a.m4a").state).toBe("failed");
    expect(loaded).toEqual([]);
    expect(output.stats).toMatchObject({ requested: 0, started: 0, context: "none" });
  });

  it("is unlocked by a click, once, and sets the bus to the volume", () => {
    const { output, context, made } = setUp();
    output.unlock();
    output.unlock();
    expect(made()).toBe(1);
    expect(output.unlocked).toBe(true);
    expect(context.gains[0]?.gain.value).toBeCloseTo(0.64, 5);
    expect(context.gains[0]?.connected).toBe("speakers");
    output.setVolume(50);
    expect(context.gains[0]?.gain.value).toBeCloseTo(0.25, 5);
  });

  it("wakes a context that was put to sleep", () => {
    const { output, context } = setUp();
    output.unlock();
    context.state = "suspended";
    expect(output.unlocked).toBe(false);
    output.unlock();
    expect(output.unlocked).toBe(true);
  });

  it("asks for a recording once, plays it and says when it has ended", async () => {
    const { output, context, loaded } = setUp();
    output.unlock();
    const sound = output.play("voice/a.m4a");
    expect(sound.state).toBe("loading");
    await settle();
    expect(loaded).toEqual(["voice/a.m4a"]);
    expect(sound.state).toBe("playing");
    expect(context.sources[0]?.startedAt).toBe(0);
    context.sources[0]?.onended?.();
    expect(sound.state).toBe("ended");
    expect(output.stats).toMatchObject({ requested: 1, started: 1, ended: 1, failed: 0, context: "running" });
  });

  it("fades a sound that is stopped", async () => {
    const { output, context } = setUp();
    output.unlock();
    const sound = output.play("voice/a.m4a");
    await settle();
    context.currentTime = 2;
    sound.stop(250);
    expect(sound.state).toBe("ended");
    expect(context.gains[1]?.ramps).toEqual([{ value: 0, time: 2.25 }]);
    expect(context.sources[0]?.stoppedAt).toBe(2.25);
  });

  it("does not start a sound that was stopped while it loaded", async () => {
    const { output, context } = setUp();
    output.unlock();
    const sound = output.play("voice/a.m4a");
    sound.stop(250);
    await settle();
    expect(sound.state).toBe("ended");
    expect(context.sources).toHaveLength(0);
    expect(output.stats.started).toBe(0);
  });

  it("says so when a file cannot be had or is no sound", async () => {
    const missing = setUp(() => Promise.reject(new Error("404")));
    missing.output.unlock();
    const lost = missing.output.play("voice/none.m4a");
    await settle();
    expect(lost.state).toBe("failed");

    const broken = setUp();
    broken.output.unlock();
    broken.context.decodeFails = true;
    const bad = broken.output.play("voice/bad.m4a");
    await settle();
    expect(bad.state).toBe("failed");
    expect(broken.output.stats).toMatchObject({ requested: 1, started: 0, failed: 1 });
  });

  it("stays silent where the browser has no Web Audio", () => {
    const output = createWebVoiceOutput({ volumePercent: 80, createContext: () => null, load: () => Promise.reject(new Error("unused")) });
    output.unlock();
    expect(output.unlocked).toBe(false);
    expect(output.play("voice/a.m4a").state).toBe("failed");
  });

  it("reads the slider as loudness: half the way is a quarter of the gain", () => {
    expect(busGain(100)).toBe(1);
    expect(busGain(50)).toBe(0.25);
    expect(busGain(0)).toBe(0);
    expect(busGain(140)).toBe(1);
  });
});
