import type { SnapRegion } from "./snapSplit";
import type { Frame, PersistedWindow, ScreenPlace } from "./windowStore";

const REGIONS: Record<SnapRegion, true> = {
  left: true,
  right: true,
  top: true,
  tl: true,
  tr: true,
  bl: true,
  br: true,
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isPair = (v: unknown, a: string, b: string) => isRecord(v) && Number.isFinite(v[a]) && Number.isFinite(v[b]);

function isFrame(v: unknown): v is Frame {
  return isRecord(v) && isPair(v.position, "x", "y") && isPair(v.size, "width", "height");
}

const isPlace = (v: unknown): v is ScreenPlace => isFrame(v);
const frameOf = (v: unknown) => (isFrame(v) ? v : undefined);

/** The half or quarter `v` names; none for anything else, so that the window floats at its place. */
function regionOf(v: unknown): SnapRegion | undefined {
  return typeof v === "string" && Object.hasOwn(REGIONS, v) ? (v as SnapRegion) : undefined;
}

function placesOf(v: unknown): Record<string, ScreenPlace> | undefined {
  if (!isRecord(v)) return undefined;
  const places = Object.entries(v).flatMap(([screen, p]): [string, ScreenPlace][] =>
    isPlace(p) ? [[screen, { ...p, snapState: regionOf(p.snapState), floating: frameOf(p.floating) }]] : [],
  );
  return places.length > 0 ? Object.fromEntries(places) : undefined;
}

/**
 * A window of a kept layout, the tab's own or the server's copy, for `flatMap`: none when it names no app. What an
 * older version didn't write, or what is damaged, gets a default, and a field this version doesn't know stays.
 */
export function readWindow(v: unknown, index: number): PersistedWindow[] {
  if (!isRecord(v) || typeof v.appId !== "string") return [];
  const place = isPlace(v) ? v : { position: { x: 0, y: 0 }, size: { width: 800, height: 600 } };
  return [
    {
      ...(v as PersistedWindow),
      title: typeof v.title === "string" ? v.title : v.appId,
      position: place.position,
      size: place.size,
      isMaximized: v.isMaximized === true,
      isVisible: v.isVisible !== false,
      zIndex: Number.isFinite(v.zIndex) ? Number(v.zIndex) : index + 1,
      snapState: regionOf(v.snapState),
      floating: frameOf(v.floating),
      elsewhere: placesOf(v.elsewhere),
    },
  ];
}
