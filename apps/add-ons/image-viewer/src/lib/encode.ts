function extensionOf(path: string): string {
  const base = path.split("/").pop() ?? path;
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return "";
  return base.slice(dot + 1).toLowerCase();
}

/**
 * Output MIME for a path.
 *
 * Anything the browser cannot *encode* becomes PNG, which is lossless and
 * universally supported. Re-encoding a JPEG as JPEG is a generation loss, but
 * silently turning the user's `photo.jpg` into a PNG under the same name is
 * worse — the extension would lie about the bytes.
 */
export function encodeMime(path: string): string {
  switch (extensionOf(path)) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "png":
      return "image/png";
    default:
      return "image/png";
  }
}

export function canSaveInPlace(path: string): boolean {
  return ["png", "jpg", "jpeg", "webp"].includes(extensionOf(path));
}

export function noSaveReason(path: string): string | null {
  const ext = extensionOf(path);
  if (canSaveInPlace(path)) return null;
  if (ext === "svg") return "SVG is vector, so rotation stays a view setting.";
  if (ext === "gif") return "Saving a GIF would keep one frame. Save a copy as PNG instead.";
  if (ext === "ico") return "An .ico holds several sizes. Save a copy as PNG instead.";
  return `Rotation cannot be written back to .${ext || "this format"}. Save a copy as PNG instead.`;
}

export function copyName(path: string, rotation: number): string {
  const base = path.split("/").pop() ?? path;
  const dot = base.lastIndexOf(".");
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const turns = ((rotation % 360) + 360) % 360 || 0;
  return `${stem}-rotated${turns ? `-${turns}` : ""}.png`;
}

export function rotatedCanvasSize(
  natural: { width: number; height: number },
  rotation: number,
): { width: number; height: number } {
  const quarterTurn = Math.abs(rotation % 180) === 90;
  return quarterTurn
    ? { width: natural.height, height: natural.width }
    : { width: natural.width, height: natural.height };
}
