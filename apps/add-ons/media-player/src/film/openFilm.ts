/**
 * Plays a film the browser's own player can't open. The file is read in ranges, the picture is copied into fragmented MP4,
 * the sound is copied or encoded again, and both go to the same `<video>` through Media Source Extensions.
 *
 * Every time is the film's own: the pieces carry it, so the playhead, what is buffered and a new start after a seek need no
 * offset.
 */
import {
  AudioSampleSink,
  AudioSampleSource,
  canEncodeAudio,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  MATROSKA,
  MP4,
  Mp4OutputFormat,
  MPEG_TS,
  NullTarget,
  Output,
  QTFF,
  Quality,
  WEBM,
  type AudioCodec,
  type EncodedPacket,
  type InputAudioTrack,
  type InputVideoTrack,
  type VideoCodec,
} from "mediabunny";
import { bufferedRanges } from "../lib/transport";
import { fitsAhead, isWithinReach, letGoBefore } from "./bufferWindow";
import { fileInRanges, Unread } from "./fileInRanges";
import { withColours } from "./filmColours";
import { Lane } from "./lane";

/** How far the sound may be read past the picture: near enough that both come from the same part of the file. */
const SOUND_LEAD_S = 1;
const SOUND_QUALITY = new Quality({ bitrate: 160e3 });
/** What sound is encoded to, the first that the browser both makes and plays. Chrome on Linux makes no AAC. */
const SOUND_CODECS = [
  { codec: "aac", mime: 'audio/mp4; codecs="mp4a.40.2"' },
  { codec: "opus", mime: 'audio/mp4; codecs="opus"' },
] as const;
/** Sound that no browser plays, by the name people know. */
const SOUND_NAMES: Partial<Record<AudioCodec, string>> = { dts: "DTS", truehd: "Dolby TrueHD" };

type PicturePlan = { track: InputVideoTrack; codec: VideoCodec };
/** `codec` is what the browser gets: the film's own, or what its sound is encoded to. */
type SoundPlan = { track: InputAudioTrack; mime: string } & (
  { isCopied: true; codec: AudioCodec } | { isCopied: false; codec: (typeof SOUND_CODECS)[number]["codec"] }
);

/** "not this way": no picture in it, or one that Media Source Extensions don't take. */
export type FilmStart = "playing" | "no HEVC" | "not this way";

export type FilmOptions = {
  /** Its abort closes the film: the reads end and the element is empty. */
  signal: AbortSignal;
  /** The second to begin at, once the film's length is known. */
  from: (duration: number) => number;
  /** Called once, when a film that was playing can't go on. */
  onFailed: (cause: "network" | "decode") => void;
  /** Called once, when a film that plays has sound and none of it can be played: the main one's name, or null without one. */
  onSilent: (sound: string | null) => void;
};

/** One conversion, from a second of the film to its end. A seek outside what is held ends it and starts another. */
class Run {
  readonly from: number;
  isStopped = false;
  isDone = false;
  /** The film's second up to which the picture was read. */
  readTo: number;
  private isPictureRead = false;
  private readonly outputs: Output[] = [];
  private readonly film: Film;

  constructor(from: number, film: Film) {
    this.from = from;
    this.film = film;
    this.readTo = from;
  }

  async go(): Promise<void> {
    const sink = new EncodedPacketSink(this.film.picture.track);
    const key =
      (await sink.getKeyPacket(this.from, { verifyKeyPackets: true })) ??
      (await sink.getFirstKeyPacket({ verifyKeyPackets: true }));
    if (this.isStopped || !key) return;
    await Promise.all([this.copyPicture(sink, key), this.sendSound(key.timestamp)]);
    if (this.isStopped) return;
    this.isDone = true;
    await this.film.end(this);
  }

  stop(): void {
    this.isStopped = true;
    for (const output of this.outputs) {
      if (output.state === "started") void output.cancel().catch(() => undefined);
    }
  }

  /** An MP4 of one track whose pieces go to `lane` as they close. A piece closes when the next key frame comes. */
  private outputTo(lane: Lane): Output {
    let head = new Uint8Array(0);
    let start = 0;
    const send = (data: Uint8Array, at: number | null) => {
      lane.append(joined(head, data), at, () => !this.isStopped).catch((err: unknown) => this.film.fail(err, this));
      head = new Uint8Array(0);
    };
    const output = new Output({
      target: new NullTarget(),
      format: new Mp4OutputFormat({
        fastStart: "fragmented",
        minimumFragmentDuration: 1,
        onFtyp: (data) => void (head = joined(head, data)),
        onMoov: (data) => send(data, null),
        onMoof: (data, _position, timestamp) => {
          head = joined(head, data);
          start = timestamp;
        },
        onMdat: (data) => send(data, start),
      }),
    });
    this.outputs.push(output);
    return output;
  }

  private async copyPicture(sink: EncodedPacketSink, key: EncodedPacket): Promise<void> {
    const { picture, pictureLane: lane } = this.film;
    const output = this.outputTo(lane);
    const source = new EncodedVideoPacketSource(picture.codec);
    output.addVideoTrack(source);
    await output.start();
    const config = await picture.track.getDecoderConfig();
    const meta = { decoderConfig: config ? withColours(config, picture.codec) : undefined };
    for await (const packet of sink.packets(key, undefined, { verifyKeyPackets: true })) {
      // The frames of an open group that belong before its key frame can't be decoded without the group before.
      if (packet.timestamp < key.timestamp) continue;
      await this.film.room(this, () => this.film.fits(packet.timestamp));
      if (this.isStopped) return;
      this.readTo = Math.max(this.readTo, packet.timestamp);
      this.film.wake();
      await source.add(packet, meta);
      await lane.settled();
    }
    if (this.isStopped) return;
    this.isPictureRead = true;
    this.film.wake();
    await output.finalize();
    await lane.settled();
  }

  private async sendSound(from: number): Promise<void> {
    const { sound, soundLane: lane } = this.film;
    if (!sound || !lane) return;
    const output = this.outputTo(lane);
    await (sound.isCopied ? this.copySound(sound, from, output, lane) : this.encodeSound(sound, from, output, lane));
    if (this.isStopped) return;
    await output.finalize();
    await lane.settled();
  }

  private async copySound({ track, codec }: SoundPlan, from: number, output: Output, lane: Lane): Promise<void> {
    const source = new EncodedAudioPacketSource(codec);
    output.addAudioTrack(source);
    await output.start();
    const meta = { decoderConfig: (await track.getDecoderConfig()) ?? undefined };
    const sink = new EncodedPacketSink(track);
    const first = (await sink.getPacket(from)) ?? (await sink.getFirstPacket());
    if (!first) return;
    for await (const packet of sink.packets(first)) {
      await this.soundRoom(packet.timestamp);
      if (this.isStopped) return;
      await source.add(packet, meta);
      await lane.settled();
    }
  }

  private async encodeSound({ track, codec }: SoundPlan, from: number, output: Output, lane: Lane): Promise<void> {
    const source = new AudioSampleSource({ codec, quality: SOUND_QUALITY, transform: { numberOfChannels: 2 } });
    output.addAudioTrack(source);
    await output.start();
    for await (const sample of new AudioSampleSink(track).samples(from)) {
      try {
        await this.soundRoom(sample.timestamp);
        if (this.isStopped) return;
        await source.add(sample);
      } finally {
        sample.close();
      }
      await lane.settled();
    }
  }

  private soundRoom(time: number): Promise<void> {
    return this.film.room(
      this,
      () => this.film.fits(time) && (this.isPictureRead || time <= this.readTo + SOUND_LEAD_S),
    );
  }
}

class Film {
  readonly picture: PicturePlan;
  readonly sound: SoundPlan | null;
  pictureLane!: Lane;
  soundLane: Lane | null = null;
  private run: Run | null = null;
  private wanted: number | null = null;
  private isRestarting = false;
  private isClosed = false;
  private readonly media = new MediaSource();
  private readonly waiting = new Set<() => void>();
  private readonly video: HTMLVideoElement;
  private readonly onFailed: FilmOptions["onFailed"];

  constructor(
    video: HTMLVideoElement,
    picture: PicturePlan,
    sound: SoundPlan | null,
    onFailed: FilmOptions["onFailed"],
  ) {
    this.video = video;
    this.picture = picture;
    this.sound = sound;
    this.onFailed = onFailed;
  }

  async open(pictureMime: string, duration: number, from: number): Promise<void> {
    const url = URL.createObjectURL(this.media);
    const opened = new Promise<void>((resolve, reject) => {
      this.media.addEventListener("sourceopen", () => resolve(), { once: true });
      // A page whose policy has no `media-src blob:` gets an error here and never a `sourceopen`.
      this.video.addEventListener("error", () => reject(new Error("the browser refused the film")), { once: true });
    });
    this.video.src = url;
    await opened;
    URL.revokeObjectURL(url);
    this.media.duration = duration;
    this.pictureLane = new Lane(this.media.addSourceBuffer(pictureMime));
    if (this.sound) this.soundLane = new Lane(this.media.addSourceBuffer(this.sound.mime));
    if (from > 0) this.video.currentTime = from;
    this.video.addEventListener("timeupdate", this.tick);
    this.video.addEventListener("seeking", this.sought);
    this.start(from);
  }

  close(): void {
    this.isClosed = true;
    this.video.removeEventListener("timeupdate", this.tick);
    this.video.removeEventListener("seeking", this.sought);
    this.run?.stop();
    this.wake();
    this.video.removeAttribute("src");
    this.video.load();
  }

  fits(time: number): boolean {
    const now = this.video.currentTime;
    return fitsAhead(time, now, this.pictureLane.bytesAhead(now));
  }

  /** Resolves when `isThere`, or when `run` was stopped. The playhead and the picture's reading ask again. */
  async room(run: Run, isThere: () => boolean): Promise<void> {
    while (!run.isStopped && !isThere()) {
      await new Promise<void>((resolve) => this.waiting.add(resolve));
    }
  }

  wake(): void {
    const waiting = [...this.waiting];
    this.waiting.clear();
    for (const resolve of waiting) resolve();
  }

  /** Tells the browser that all of the film is there. It throws while a buffer is at work, a removal included. */
  async end(run: Run): Promise<void> {
    await Promise.all([this.pictureLane.settled(), this.soundLane?.settled()]);
    if (!run.isStopped && this.media.readyState === "open") this.media.endOfStream();
  }

  fail(err: unknown, run: Run): void {
    if (run.isStopped) return;
    run.stop();
    this.wake();
    this.onFailed(err instanceof Unread ? "network" : "decode");
  }

  private start(from: number): void {
    const run = new Run(from, this);
    this.run = run;
    run.go().catch((err: unknown) => this.fail(err, run));
  }

  /** A closed element refuses its buffers, which is no failure. */
  private readonly broke = (err: unknown): void => {
    if (!this.isClosed && this.run) this.fail(err, this.run);
  };

  private readonly tick = (): void => {
    const now = this.video.currentTime;
    const cut = letGoBefore(now, this.pictureLane.starts, this.pictureLane.bytesBehind(now));
    if (cut !== null) this.letGo(cut).catch(this.broke);
    this.wake();
  };

  private readonly sought = (): void => {
    const to = this.video.currentTime;
    const coming = this.run?.isStopped === false ? this.run : null;
    if (isWithinReach(to, bufferedRanges(this.video), coming)) return this.wake();
    this.wanted = to;
    if (!this.isRestarting) this.restart().catch(this.broke);
  };

  /** The last seek wins: while one restart empties the buffers, later seeks only move the goal. */
  private async restart(): Promise<void> {
    this.isRestarting = true;
    while (this.wanted !== null) {
      this.run?.stop();
      this.wake();
      await this.remove(0, Infinity);
      if (this.isClosed) return;
      const from = this.wanted;
      this.wanted = null;
      this.start(from);
    }
    this.isRestarting = false;
  }

  private async letGo(before: number): Promise<void> {
    await this.remove(0, before);
    // A removal opens a film that had ended, and an open one never comes to its end.
    if (this.run?.isDone) await this.end(this.run);
  }

  private async remove(from: number, to: number): Promise<void> {
    await Promise.all([this.pictureLane.remove(from, to), this.soundLane?.remove(from, to)]);
  }
}

export async function openFilm(video: HTMLVideoElement, url: string, options: FilmOptions): Promise<FilmStart> {
  const { signal, from, onFailed, onSilent } = options;
  signal.throwIfAborted();
  const input = new Input({ formats: [MATROSKA, WEBM, MP4, QTFF, MPEG_TS], source: fileInRanges(url) });
  signal.addEventListener("abort", () => input.dispose(), { once: true });

  let isPlaying = false;
  try {
    const picture = await input.getPrimaryVideoTrack();
    const codec = await picture?.getCodec();
    if (!picture || !codec) return "not this way";
    const mime = `video/mp4; codecs="${await picture.getCodecParameterString()}"`;
    if (!MediaSource.isTypeSupported(mime)) return codec === "hevc" ? "no HEVC" : "not this way";

    const main = await input.getPrimaryAudioTrack();
    const mainCodec = await main?.getCodec();
    const sound = main && (await chooseSound(input, main));
    const duration = (await input.getDurationFromMetadata()) ?? (await input.computeDuration());
    signal.throwIfAborted();
    const film = new Film(video, { track: picture, codec }, sound, onFailed);
    signal.addEventListener("abort", () => film.close(), { once: true });
    await film.open(mime, duration, from(duration));
    isPlaying = true;
    if (main && !sound) onSilent((mainCodec && SOUND_NAMES[mainCodec]) ?? null);
    return "playing";
  } finally {
    if (!isPlaying) input.dispose();
  }
}

/**
 * The film's main sound. When that one can't be played, the first in the same language that can, so a film never changes its
 * language by itself. Tracks for people who can't hear or see well, and commentaries, are left out: nobody asked for one.
 */
async function chooseSound(input: Input, main: InputAudioTrack): Promise<SoundPlan | null> {
  const plan = await planSound(main);
  if (plan) return plan;

  const language = oneForm(await main.getLanguageCode());
  for (const track of await input.getAudioTracks()) {
    if (track.id === main.id || oneForm(await track.getLanguageCode()) !== language) continue;
    const { commentary, hearingImpaired, visuallyImpaired } = await track.getDisposition();
    if (commentary || hearingImpaired || visuallyImpaired) continue;
    const other = await planSound(track);
    if (other) return other;
  }
  return null;
}

/** Files write Romanian as `ron`, `rum` or `ro`, and the browser knows them as one. What is no language stays as it is. */
function oneForm(language: string): string {
  try {
    return Intl.getCanonicalLocales(language)[0];
  } catch {
    return language;
  }
}

/** Null for sound that neither the browser nor the Dolby decoder knows. */
async function planSound(track: InputAudioTrack): Promise<SoundPlan | null> {
  const codec = await track.getCodec();
  const mime = `audio/mp4; codecs="${await track.getCodecParameterString()}"`;
  if (codec && MediaSource.isTypeSupported(mime)) return { track, mime, isCopied: true, codec };

  if (codec === "ac3" || codec === "eac3") {
    const { readyDolby } = await import("./dolby");
    readyDolby();
  }
  if (!(await track.canDecode())) return null;
  const sampleRate = await track.getSampleRate();
  for (const to of SOUND_CODECS) {
    if (!MediaSource.isTypeSupported(to.mime)) continue;
    const canEncode = await canEncodeAudio(to.codec, { numberOfChannels: 2, sampleRate, quality: SOUND_QUALITY });
    if (canEncode) return { track, mime: to.mime, isCopied: false, codec: to.codec };
  }
  return null;
}

function joined(a: Uint8Array, b: Uint8Array): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(a.byteLength + b.byteLength);
  all.set(a, 0);
  all.set(b, a.byteLength);
  return all;
}
