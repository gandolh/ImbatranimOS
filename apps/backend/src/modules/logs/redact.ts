const SECRET_KEY =
  /pass|secret|token|otp|totp|code|cookie|authorization|hash|credential|salt|session|(?:api|auth|private|signing|access)[-_]?key/i;

export const MAX_VALUE_LENGTH = 512;
export const MAX_ENTRY_BYTES = 8 * 1024;
const MAX_DEPTH = 4;
const MAX_KEYS = 32;

export const REDACTED = "[redacted]";

export function redact(meta: unknown, depth = 0): unknown {
  if (meta === null || meta === undefined) return meta;
  if (typeof meta === "string") {
    return meta.length > MAX_VALUE_LENGTH ? `${meta.slice(0, MAX_VALUE_LENGTH)}…[${meta.length} chars]` : meta;
  }
  if (typeof meta === "number" || typeof meta === "boolean") return meta;
  if (typeof meta === "bigint") return meta.toString();
  if (meta instanceof Date) return meta.toISOString();
  if (meta instanceof Error) {
    return { name: meta.name, message: redact(meta.message, depth + 1) };
  }
  if (depth >= MAX_DEPTH) return "[nested]";
  if (Array.isArray(meta)) {
    return meta.slice(0, MAX_KEYS).map((v) => redact(v, depth + 1));
  }
  if (typeof meta === "object") {
    const out: Record<string, unknown> = {};
    let kept = 0;
    for (const [key, value] of Object.entries(meta)) {
      if (kept >= MAX_KEYS) {
        out["…"] = "more keys omitted";
        break;
      }
      kept++;
      out[key] = SECRET_KEY.test(key) ? REDACTED : redact(value, depth + 1);
    }
    return out;
  }
  return `[${typeof meta}]`;
}

export function isSecretKey(key: string): boolean {
  return SECRET_KEY.test(key);
}

export function serialiseEntry(entry: Record<string, unknown>): string {
  let line: string;
  try {
    line = JSON.stringify(entry);
  } catch {
    line = JSON.stringify({
      t: entry.t,
      level: entry.level,
      event: entry.event,
      source: entry.source,
      msg: entry.msg,
      meta: { error: "metadata could not be serialised" },
    });
  }
  if (line.length > MAX_ENTRY_BYTES) {
    line = JSON.stringify({
      t: entry.t,
      level: entry.level,
      event: entry.event,
      source: entry.source,
      msg: entry.msg,
      meta: {
        error: `entry too large (${line.length} bytes), metadata dropped`,
      },
    });
  }
  return `${line}\n`;
}
