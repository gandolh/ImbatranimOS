/** What the tests of a film share: a small MKV made on the spot, its server, and a browser's media element and MediaSource. */
import {
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacket,
  EncodedVideoPacketSource,
  MkvOutputFormat,
  Output,
  type TrackDisposition,
} from "mediabunny";
import { vi } from "vitest";

const AVC = {
  codec: "avc1.42c00a",
  // An avcC with one SPS and one PPS of a 176x144 baseline picture.
  description: Uint8Array.from([
    1, 0x42, 0xc0, 0x0a, 0xff, 0xe1, 0, 8, 0x67, 0x42, 0xc0, 0x0a, 0xda, 0x0b, 0x13, 0x90, 1, 0, 4, 0x68, 0xce, 0x3c,
    0x80,
  ]),
};
const HEVC = {
  codec: "hev1.1.6.L93.B0",
  description: Uint8Array.from([
    1, 1, 0x60, 0, 0, 0, 0xb0, 0, 0, 0, 0, 0, 93, 0xf0, 0, 0xfc, 0xfd, 0xf8, 0xf8, 0, 0, 0x0f, 0,
  ]),
};
/** How a key frame's slice begins, and an ordinary one's. */
const KEY = { avc: [0x65, 0x88], hevc: [0x26, 0x01] };
const DELTA = { avc: [0x41, 0x9a], hevc: [0x02, 0x01] };

type Sound = "aac" | "ac3" | "dts" | "opus" | "truehd";
const SOUND: Record<Sound, { config: AudioDecoderConfig; frame: number[] }> = {
  aac: {
    config: { codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 2, description: Uint8Array.from([0x11, 0x90]) },
    frame: [0x21, 0x10, 0x04, 0x60, 0x8c, 0x1c],
  },
  // The head of a stereo sync frame at 48 kHz and 192 kbit/s.
  ac3: {
    config: { codec: "ac-3", sampleRate: 48000, numberOfChannels: 2 },
    frame: [0x0b, 0x77, 0, 0, 0x14, 0x40, 0x43, 0xe0],
  },
  // It begins with the sync word of a DTS core, and no browser knows it.
  dts: {
    config: { codec: "dtsc", sampleRate: 48000, numberOfChannels: 2 },
    frame: [0x7f, 0xfe, 0x80, 0x01, 0xfc, 0x3c, 0x3f, 0xf0],
  },
  opus: { config: { codec: "opus", sampleRate: 48000, numberOfChannels: 2 }, frame: [0xfc, 0xff, 0xfe] },
  // The head of an access unit with a major sync. No browser knows it either.
  truehd: {
    config: { codec: "mlpa", sampleRate: 48000, numberOfChannels: 2 },
    frame: [0xf0, 0x04, 0, 0, 0xf8, 0x72, 0x6f, 0xba],
  },
};

type SoundTrack = { codec: Sound; language?: string; disposition?: Partial<TrackDisposition> };

type FilmPlan = {
  seconds: number;
  keyEvery: number;
  picture?: "avc" | "hevc";
  /** One track, or several in their order in the file. */
  sound?: Sound | SoundTrack[];
  /** What the file calls its DTS sound, in five letters: a kind of sound that nobody knows. */
  dtsAs?: string;
  /** Of one picture. A film of small ones is read whole at once. */
  bytes?: number;
  /** Width and height, 176 by 144 when left out. */
  size?: [number, number];
  /** What the film says about its colours: nothing when left out. */
  colours?: VideoColorSpaceInit;
};

/** One picture a second, a key frame every `keyEvery` seconds, and one packet a second of each sound. */
export async function makeFilm(film: FilmPlan) {
  const codec = film.picture ?? "avc";
  const target = new BufferTarget();
  const output = new Output({ format: new MkvOutputFormat(), target });
  const picture = new EncodedVideoPacketSource(codec);
  output.addVideoTrack(picture);
  const tracks = typeof film.sound === "string" ? [{ codec: film.sound }] : (film.sound ?? []);
  const sounds = tracks.map(({ codec: name, language, disposition }: SoundTrack) => {
    const source = new EncodedAudioPacketSource(name);
    output.addAudioTrack(source, { languageCode: language, disposition });
    return { source, ...SOUND[name] };
  });
  await output.start();
  const [codedWidth, codedHeight] = film.size ?? [176, 144];
  const videoMeta = {
    decoderConfig: { ...(codec === "hevc" ? HEVC : AVC), codedWidth, codedHeight, colorSpace: film.colours },
  };
  for (let second = 0; second < film.seconds; second += 1) {
    const isKey = second % film.keyEvery === 0;
    const bytes = new Uint8Array(film.bytes ?? 8);
    new DataView(bytes.buffer).setUint32(0, bytes.length - 4);
    bytes.set((isKey ? KEY : DELTA)[codec], 4);
    await picture.add(new EncodedPacket(bytes, isKey ? "key" : "delta", second, 1), videoMeta);
    for (const { source, config, frame } of sounds) {
      await source.add(new EncodedPacket(Uint8Array.from(frame), "key", second, 1), { decoderConfig: config });
    }
  }
  await output.finalize();
  const file = new Uint8Array(target.buffer ?? []);
  if (film.dtsAs) file.set(lettersOf(film.dtsAs), placeOf("A_DTS", file));
  return file;
}

const lettersOf = (text: string) => [...text].map((letter) => letter.charCodeAt(0));

/** Where `text` begins in `data`, or -1. */
function placeOf(text: string, data: Uint8Array): number {
  const letters = lettersOf(text);
  return data.findIndex((_, i) => letters.every((code, j) => data[i + j] === code));
}

/**
 * How a body ends before its end: with an error, as a browser tells of it; without one, as after some proxies; or not until
 * the request is given up.
 */
type Cut = "error" | "no error" | "held";

/** The first half of `part`, cut there. */
function cutBody(part: Uint8Array<ArrayBuffer>, how: Cut, signal: AbortSignal | null | undefined) {
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(body) {
      body.enqueue(part.subarray(0, part.byteLength / 2));
      if (how === "no error") body.close();
      if (how === "held") signal?.addEventListener("abort", () => body.error(signal.reason), { once: true });
    },
    pull(body) {
      if (how === "error") body.error(new TypeError("network error"));
    },
  });
}

/**
 * The server's ranges of one file. `asked` holds the ranges; `down` answers like a server that is gone, and `cuts` says how
 * the next bodies are cut, one entry for each.
 */
export function serve(file: Uint8Array) {
  const server = { asked: [] as [number, number][], down: false, cuts: [] as Cut[] };
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    if (init.signal?.aborted) return Promise.reject(new DOMException("aborted", "AbortError"));
    if (server.down) return Promise.resolve(new Response(null, { status: 404 }));
    const { Range: range } = init.headers as Record<string, string>;
    const [, from, to] = (/^bytes=(\d+)-(\d+)$/.exec(range) ?? []).map(Number);
    const part = file.slice(from, to + 1);
    server.asked.push([from, from + part.byteLength]);
    const headers = { "Content-Range": `bytes ${from}-${from + part.byteLength - 1}/${file.byteLength}` };
    const cut = server.cuts.shift();
    const body = cut ? cutBody(part, cut, init.signal) : part;
    return Promise.resolve(new Response(body, { status: 206, headers }));
  });
  return server;
}

type Range = [number, number];

/** Reads the times out of the pieces themselves, as a browser does: `moov` names the scale, each `moof` its place. */
class FakeSourceBuffer extends EventTarget {
  updating = false;
  held: Range[] = [];
  /** What was put in first: the head of the MP4, with the first piece or alone. */
  first: Uint8Array | null = null;
  private scale = 0;
  private readonly source: Source;

  constructor(source: Source) {
    super();
    this.source = source;
  }

  appendBuffer(data: Uint8Array) {
    this.first ??= data;
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const at = (box: string) => placeOf(box, data);
    this.work(() => {
      const mdhd = at("mdhd");
      if (mdhd >= 0) this.scale = view.getUint32(mdhd + (data[mdhd + 4] === 1 ? 24 : 16));
      const tfdt = at("tfdt");
      if (tfdt < 0) return;
      const ticks = data[tfdt + 4] === 1 ? Number(view.getBigUint64(tfdt + 8)) : view.getUint32(tfdt + 8);
      const from = ticks / this.scale;
      this.held.push([from, from + view.getUint32(at("trun") + 8)]);
      this.held.sort((a, b) => a[0] - b[0]);
    });
  }

  /** A removal runs on to the next key frame, which is where a piece starts, and opens a source that had ended. */
  remove(from: number, to: number) {
    this.source.readyState = "open";
    this.work(() => {
      const end = this.held.find(([start]) => start >= to)?.[0] ?? Infinity;
      this.held = this.held.filter(([start]) => start < from || start >= end);
    });
  }

  private work(act: () => void) {
    if (this.updating) throw new DOMException("still at work", "InvalidStateError");
    this.updating = true;
    setTimeout(() => {
      act();
      this.updating = false;
      this.dispatchEvent(new Event("updateend"));
    }, 0);
  }
}

class Source extends EventTarget {
  static last: Source;
  static isTypeSupported = (mime: string) => /codecs="(avc1|mp4a|opus)/.test(mime);
  readyState = "closed";
  duration = NaN;
  buffers: FakeSourceBuffer[] = [];
  types: string[] = [];

  constructor() {
    super();
    Source.last = this;
  }
  open() {
    this.readyState = "open";
    this.dispatchEvent(new Event("sourceopen"));
  }
  addSourceBuffer(type: string) {
    const buffer = new FakeSourceBuffer(this);
    this.buffers.push(buffer);
    this.types.push(type);
    return buffer;
  }
  endOfStream() {
    if (this.readyState !== "open" || this.buffers.some((buffer) => buffer.updating)) {
      throw new DOMException("not now", "InvalidStateError");
    }
    this.readyState = "ended";
  }
}

/** A browser with Media Source Extensions, until `vi.unstubAllGlobals`. Its one film is `film()`. */
export function browserWithMediaSource() {
  vi.stubGlobal("MediaSource", Source);
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
    queueMicrotask(() => Source.last.open());
    return "blob:film";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  return { film: () => Source.last };
}

/** The media element as far as a film uses it. Moving it by hand is what playing does. */
export class Player extends EventTarget {
  src = "";
  playbackRate = 1;
  private at = 0;

  get currentTime() {
    return this.at;
  }
  set currentTime(second: number) {
    this.at = second;
    this.dispatchEvent(new Event("seeking"));
  }
  get buffered() {
    const joined: Range[] = [];
    for (const [from, to] of Source.last.buffers[0]?.held ?? []) {
      const last = joined.at(-1);
      if (last?.[1] === from) last[1] = to;
      else joined.push([from, to]);
    }
    return { length: joined.length, start: (i: number) => joined[i][0], end: (i: number) => joined[i][1] };
  }
  playTo(second: number) {
    this.at = second;
    this.dispatchEvent(new Event("timeupdate"));
  }
  removeAttribute(name: "src") {
    this[name] = "";
  }
  load() {
    this.at = 0;
  }
}

/** Waits until nothing moves any more: `look` gives the same answer for thirty turns of the event loop. */
export async function settled<T>(look: () => T): Promise<T> {
  let seen = JSON.stringify(look());
  for (let still = 0; still < 30; still += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const now = JSON.stringify(look());
    if (now !== seen) still = 0;
    seen = now;
  }
  return look();
}
