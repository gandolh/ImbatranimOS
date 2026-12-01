export type Cue = { start: number; end: number; text: string };

export const SUBTITLE_EXTENSIONS = ["vtt", "srt"] as const;

export function stripExtension(path: string): string {
  const at = path.lastIndexOf(".");
  const slash = path.lastIndexOf("/");
  return at > slash ? path.slice(0, at) : path;
}

export function findSubtitle(paths: string[], videoPath: string): string | null {
  const base = stripExtension(videoPath);
  for (const ext of SUBTITLE_EXTENSIONS) {
    const match = paths.find((p) => stripExtension(p) === base && p.toLowerCase().endsWith(`.${ext}`));
    if (match) return match;
  }
  return null;
}

export function parseTimestamp(raw: string): number | null {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(raw.trim());
  if (!match) return null;
  const [, h, m, s, ms] = match;
  const millis = ms ? Number(ms.padEnd(3, "0")) : 0;
  return Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + millis / 1000;
}

const TIMING = /^(.+?)\s*-->\s*([^\s]+)(?:\s+(.*))?$/;

export function parseSubtitles(source: string): Cue[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const cues: Cue[] = [];
  for (let i = 0; i < lines.length; i++) {
    const timing = TIMING.exec(lines[i]);
    if (!timing) continue;
    const start = parseTimestamp(timing[1]);
    const end = parseTimestamp(timing[2]);
    if (start === null || end === null || end <= start) continue;
    const text: string[] = [];
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].trim() === "") break;
      if (TIMING.test(lines[j])) break;
      text.push(lines[j]);
      i = j;
    }
    if (text.length === 0) continue;
    cues.push({ start, end, text: text.join("\n") });
  }
  return cues;
}

export function stripSsaOverrides(text: string): string {
  return text.replace(/\{\\[^}]*\}/g, "").trim();
}
