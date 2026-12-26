import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image as ImageIcon,
  ImageOff,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize,
  RotateCcw,
  RotateCw,
  Download,
  Loader2,
  Save,
  Copy,
  Calendar,
} from "lucide-react";
import {
  Button,
  Radio,
  RadioGroup,
  Tooltip,
  cn,
  fileName,
  keepWindowState,
  placeFrom,
  readWindowState,
  reportFileFailure,
  useFileDialog,
  useOpenIntent,
  useElementSize,
  useConfirm,
  useSaveHotkey,
  useSystem,
  useUnsavedGuard,
} from "@imbatranim/ui";
import { DateGrid, type TileSource } from "./DateGrid";
import { listDir } from "./api/listDir";
import type { FsEntry } from "./api/types";
import { isImagePath, parentDir, clamp } from "./lib/imagePath";
import { canPan, clampPan, NO_PAN, renderedSize, type Offset } from "./lib/pan";
import { isJpeg, useFolderDates } from "./lib/useFolderDates";
import { orientationTransform } from "./lib/exifThumbnail";
import { thumbnailUrl } from "./lib/thumbnailUrl";
import { canSaveInPlace, copyName, encodeMime, noSaveReason, rotatedCanvasSize } from "./lib/encode";

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const ZOOM_STEP = 0.25;

type ZoomMode = "fit" | "manual";
type Size = { width: number; height: number };
type View = "single" | "date";

export function ImageViewer({ windowId: _windowId }: { windowId: string }) {
  const system = useSystem();

  const opened = useOpenIntent();
  /** The picture the window showed before a reload. */
  const [kept] = useState(() => {
    const state = readWindowState(system.window);
    const place = placeFrom(state?.root, state?.path);
    return place && isImagePath(place.path) ? place : null;
  });
  const source = opened ?? kept;

  const { openFile, saveFile } = useFileDialog();
  const pickFile = () =>
    void openFile({
      extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif", "ico"],
    });
  const [siblings, setSiblings] = useState<FsEntry[] | null>(null);
  const [listFailed, setListFailed] = useState(false);
  const [listTry, setListTry] = useState(0);
  const retryList = useCallback(() => {
    setListFailed(false);
    setSiblings(null);
    setListTry((n) => n + 1);
  }, []);
  const [cur, setCur] = useState<string | null>(null);
  const [view, setView] = useState<View>("single");
  const [dateOrder, setDateOrder] = useState<FsEntry[] | null>(null);
  const [datesWanted, setDatesWanted] = useState(false);

  const [rotation, setRotation] = useState(0);
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit");
  const [zoom, setZoom] = useState(1);

  const [containerSize, attachScroll] = useElementSize();
  const [naturalSize, setNaturalSize] = useState<Size | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [savedRotation, setSavedRotation] = useState(0);
  const [saving, setSaving] = useState(false);
  const [offset, setOffset] = useState<Offset>(NO_PAN);
  const [dragging, setDragging] = useState(false);

  const focusRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    from: Offset;
  } | null>(null);

  const currentRoot = source?.root ?? null;
  const dates = useFolderDates(system, currentRoot, siblings, datesWanted);
  const dateList = useMemo(() => dates.groups.flatMap((g) => g.items.map((i) => i.entry)), [dates.groups]);
  const tileSource = (entry: FsEntry): TileSource | null => {
    if (!currentRoot) return null;
    const { path } = entry;
    const preview = dates.previews.get(path);
    if (preview) return { src: preview.url, transform: orientationTransform(preview.orientation) };
    if (preview === undefined && dates.reading && isJpeg(path)) return null;
    const file = system.fs.downloadUrl(currentRoot, path);
    const small = thumbnailUrl(file, entry);
    return small ? { src: small, fallback: file } : { src: file };
  };
  const stepList = useMemo(
    () => (siblings && siblings.length > 0 ? (dateOrder ?? siblings) : []),
    [siblings, dateOrder],
  );
  const found = stepList.findIndex((e) => e.path === (cur ?? source?.path));
  const index = found >= 0 ? found : 0;
  const currentPath = stepList.length > 0 ? (stepList[index]?.path ?? null) : (source?.path ?? null);

  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    void (async () => {
      try {
        if (source === kept) await system.fs.reopenRecent(source.root, source.path);
        const dir = parentDir(source.path);
        const entries = await listDir(system.http, source.root, dir);
        const images = entries
          .filter((e) => e.type === "file" && isImagePath(e.name))
          .sort((a, b) => a.name.localeCompare(b.name));
        if (cancelled) return;
        if (images.some((e) => e.path === source.path)) {
          setSiblings(images);
        } else {
          setSiblings([]);
        }
      } catch (err) {
        // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
        console.error("[image-viewer] failed to list folder", err);
        if (!cancelled) {
          setSiblings([]);
          setListFailed(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [source, kept, system, listTry]);

  useEffect(() => {
    if (currentRoot && currentPath) keepWindowState(system.window, { root: currentRoot, path: currentPath });
  }, [system, currentRoot, currentPath]);

  const [resetForPath, setResetForPath] = useState<string | null>(null);
  if (currentPath !== resetForPath) {
    setResetForPath(currentPath);
    setRotation(0);
    setZoomMode("fit");
    setZoom(1);
    setNaturalSize(null);
    setLoading(true);
    setError(null);
    setOffset(NO_PAN);
    setSavedRotation(0);
  }

  useEffect(() => {
    if (source) focusRef.current?.focus();
  }, [source]);

  const { confirm, confirmDialog } = useConfirm();
  const confirmDiscard = useCallback(async () => {
    if (rotation === savedRotation) return true;
    return confirm({
      title: "Unsaved rotation",
      message: "This image has an unsaved rotation. Move to the next image without saving?",
      confirmLabel: "Discard rotation",
      destructive: true,
    });
  }, [rotation, savedRotation, confirm]);

  const step = useCallback(
    async (by: 1 | -1) => {
      if (stepList.length === 0 || !(await confirmDiscard())) return;
      const next = stepList[(index + by + stepList.length) % stepList.length];
      if (next) setCur(next.path);
    },
    [stepList, index, confirmDiscard],
  );
  const goPrev = useCallback(() => step(-1), [step]);
  const goNext = useCallback(() => step(1), [step]);

  const showView = (next: View) => {
    if (next === "date") setDatesWanted(true);
    setView(next);
  };
  const openFromGrid = useCallback(
    async (path: string) => {
      if (path !== currentPath && !(await confirmDiscard())) return;
      setDateOrder(dateList);
      setCur(path);
      setView("single");
      focusRef.current?.focus();
    },
    [currentPath, confirmDiscard, dateList],
  );

  const contentWidth = naturalSize ? (rotation % 180 === 0 ? naturalSize.width : naturalSize.height) : 0;
  const contentHeight = naturalSize ? (rotation % 180 === 0 ? naturalSize.height : naturalSize.width) : 0;
  const fitScale =
    naturalSize && contentWidth > 0 && contentHeight > 0 && containerSize.width > 0 && containerSize.height > 0
      ? clamp(Math.min(containerSize.width / contentWidth, containerSize.height / contentHeight), MIN_ZOOM, MAX_ZOOM)
      : 1;
  const scale = zoomMode === "fit" ? fitScale : zoom;

  const content = renderedSize(naturalSize, scale, rotation);
  const pannable = canPan(content, containerSize);
  const pan = clampPan(offset, content, containerSize);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!pannable) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, from: pan };
      setDragging(true);
    },
    [pannable, pan],
  );

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    setOffset({
      x: drag.from.x + (e.clientX - drag.startX),
      y: drag.from.y + (e.clientY - drag.startY),
    });
  }, []);

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  }, []);

  const zoomIn = useCallback(() => {
    setZoom((z) => clamp((zoomMode === "fit" ? fitScale : z) + ZOOM_STEP, MIN_ZOOM, MAX_ZOOM));
    setZoomMode("manual");
  }, [zoomMode, fitScale]);
  const zoomOut = useCallback(() => {
    setZoom((z) => clamp((zoomMode === "fit" ? fitScale : z) - ZOOM_STEP, MIN_ZOOM, MAX_ZOOM));
    setZoomMode("manual");
  }, [zoomMode, fitScale]);
  const fitToWindow = useCallback(() => setZoomMode("fit"), []);
  const zoomActual = useCallback(() => {
    setZoomMode("manual");
    setZoom(1);
  }, []);
  const rotateLeft = useCallback(() => {
    setRotation((r) => (r - 90 + 360) % 360);
    setOffset(NO_PAN);
  }, []);
  const rotateRight = useCallback(() => {
    setRotation((r) => (r + 90) % 360);
    setOffset(NO_PAN);
  }, []);

  const dirty = rotation !== savedRotation;
  const savable = currentPath ? canSaveInPlace(currentPath) : false;
  const cannotSaveWhy = currentPath ? noSaveReason(currentPath) : null;

  const encodeRotated = useCallback(
    async (mime: string): Promise<ArrayBuffer> => {
      const img = imgRef.current;
      if (!img || !naturalSize) throw new Error("The image is not loaded yet.");
      const size = rotatedCanvasSize(naturalSize, rotation);
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This browser would not provide a 2D canvas.");
      ctx.translate(size.width / 2, size.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -naturalSize.width / 2, -naturalSize.height / 2);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), mime, 0.92));
      if (!blob) throw new Error("The image could not be re-encoded.");
      return blob.arrayBuffer();
    },
    [naturalSize, rotation],
  );

  const saveRotation = useCallback(async () => {
    if (!currentRoot || !currentPath || !dirty || saving || !savable) return;
    const turnedTo = rotation;
    setSaving(true);
    setError(null);
    try {
      const bytes = await encodeRotated(encodeMime(currentPath));
      await system.fs.upload(currentRoot, currentPath, bytes, fileName(currentPath, "image"));
      setSavedRotation(turnedTo);
    } catch (err) {
      setError(
        reportFileFailure(system, "save", err, {
          noun: "image",
          name: fileName(currentPath, "image"),
        }),
      );
    } finally {
      setSaving(false);
    }
  }, [currentRoot, currentPath, dirty, saving, savable, rotation, encodeRotated, system]);

  useSaveHotkey(saveRotation);

  const unsavedDialog = useUnsavedGuard(
    dirty,
    currentPath ? fileName(currentPath, "image") : "",
    savable ? saveRotation : undefined,
  );

  const saveCopy = useCallback(async () => {
    if (!currentPath || saving || !naturalSize) return;
    const choice = await saveFile({
      title: "Save a rotated copy",
      suggestedName: copyName(currentPath, rotation),
      extensions: ["png"],
    });
    if (!choice) return;
    setSaving(true);
    setError(null);
    try {
      const bytes = await encodeRotated("image/png");
      await system.fs.upload(choice.root, choice.path, bytes, fileName(choice.path, "image.png"));
    } catch (err) {
      setError(
        reportFileFailure(system, "save", err, {
          noun: "image copy",
          name: fileName(choice.path, "image.png"),
        }),
      );
    } finally {
      setSaving(false);
    }
  }, [currentPath, saving, naturalSize, rotation, saveFile, encodeRotated, system]);

  function handleImgLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const img = e.currentTarget;
    setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
    setLoading(false);
  }
  function handleImgError() {
    setLoading(false);
    setError("Could not load this image.");
  }

  function triggerDownload() {
    if (!currentRoot || !currentPath) return;
    const url = system.fs.downloadUrl(currentRoot, currentPath);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName(currentPath, "image");
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (view === "date" || (e.target as HTMLElement).closest('[role="radiogroup"]')) return;
    switch (e.key) {
      case "ArrowLeft":
        e.preventDefault();
        void goPrev();
        break;
      case "ArrowRight":
        e.preventDefault();
        void goNext();
        break;
      case "+":
      case "=":
        e.preventDefault();
        zoomIn();
        break;
      case "-":
      case "_":
        e.preventDefault();
        zoomOut();
        break;
      case "0":
        e.preventDefault();
        fitToWindow();
        break;
      case "r":
      case "R":
        e.preventDefault();
        rotateRight();
        break;
      default:
        break;
    }
  }

  const hasSiblingNav = !!siblings && siblings.length > 1;
  const zoomLabel = zoomMode === "fit" ? "Fit" : `${Math.round(scale * 100)}%`;

  if (!source) {
    return (
      <div className="bg-surface-container-lowest text-on-surface-variant flex h-full flex-col items-center justify-center gap-2 text-center">
        <ImageIcon size={40} strokeWidth={1} />
        <span className="font-ui text-control">Nothing open</span>
        <Button size="sm" variant="primary" onClick={pickFile}>
          Open an image
        </Button>
      </div>
    );
  }

  return (
    <div
      ref={focusRef}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="bg-surface-container-lowest flex h-full flex-col outline-none"
    >
      <div className="border-outline-variant bg-surface-container-low phone:flex-wrap flex items-center gap-1 border-b px-2 py-1">
        <RadioGroup<View>
          aria-label="View"
          value={view}
          onValueChange={showView}
          className="border-outline-variant flex shrink-0 items-center overflow-hidden rounded-sm border"
        >
          {(
            [
              ["single", "Single", ImageIcon],
              ["date", "By date", Calendar],
            ] as const
          ).map(([value, label, Icon]) => (
            <Radio
              key={value}
              value={value}
              aria-label={label}
              className={({ checked }) =>
                cn(
                  "font-ui text-label flex h-5 items-center gap-1 px-1.5",
                  checked ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container-high",
                )
              }
            >
              <Icon size={11} aria-hidden />
              {label}
            </Radio>
          ))}
        </RadioGroup>

        {view === "single" && (
          <>
            <div className="bg-outline-variant mx-1 h-4 w-px" />
            <Tooltip content="Previous image">
              <Button
                variant="ghost"
                size="sm"
                className="h-5 w-5 p-0"
                onClick={() => void goPrev()}
                disabled={!hasSiblingNav}
              >
                <ChevronLeft size={13} />
              </Button>
            </Tooltip>
            <span className="font-ui text-on-surface-variant text-label min-w-[48px] text-center tabular-nums">
              {siblings && siblings.length > 0 ? `${index + 1} / ${siblings.length}` : "— / —"}
            </span>
            <Tooltip content="Next image">
              <Button
                variant="ghost"
                size="sm"
                className="h-5 w-5 p-0"
                onClick={() => void goNext()}
                disabled={!hasSiblingNav}
              >
                <ChevronRight size={13} />
              </Button>
            </Tooltip>

            <div className="bg-outline-variant mx-1 h-4 w-px" />

            <Tooltip content="Zoom out">
              <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={zoomOut}>
                <ZoomOut size={13} />
              </Button>
            </Tooltip>
            <span className="font-ui text-on-surface-variant text-label min-w-[40px] text-center tabular-nums">
              {zoomLabel}
            </span>
            <Tooltip content="Zoom in">
              <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={zoomIn}>
                <ZoomIn size={13} />
              </Button>
            </Tooltip>
            <Tooltip content="Fit to window">
              <Button
                variant={zoomMode === "fit" ? "selected" : "ghost"}
                size="sm"
                className="h-5 w-5 p-0"
                onClick={fitToWindow}
              >
                <Maximize size={13} />
              </Button>
            </Tooltip>
            <Tooltip content="Actual size (100%)">
              <Button
                variant={zoomMode === "manual" && zoom === 1 ? "selected" : "ghost"}
                size="sm"
                className="font-ui text-label h-5 px-1.5"
                onClick={zoomActual}
              >
                100%
              </Button>
            </Tooltip>

            <div className="bg-outline-variant mx-1 h-4 w-px" />

            <Tooltip content="Rotate left">
              <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={rotateLeft}>
                <RotateCcw size={13} />
              </Button>
            </Tooltip>
            <Tooltip content="Rotate right">
              <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={rotateRight}>
                <RotateCw size={13} />
              </Button>
            </Tooltip>

            {dirty && (
              <>
                {savable ? (
                  <Tooltip content="Save the rotation to the file (Ctrl+S)">
                    <Button
                      variant="primary"
                      size="sm"
                      className="ml-1 flex h-5 items-center gap-1 px-1.5"
                      aria-label="Save rotation"
                      disabled={saving}
                      onClick={() => void saveRotation()}
                    >
                      {saving ? <Loader2 size={11} className="motion-safe:animate-spin" /> : <Save size={11} />}
                      Save
                    </Button>
                  </Tooltip>
                ) : (
                  <span className="font-ui text-on-surface-variant text-label ml-1 max-w-[280px] truncate">
                    {cannotSaveWhy}
                  </span>
                )}
                <Tooltip content="Save a rotated copy as PNG">
                  <Button
                    variant={savable ? "default" : "primary"}
                    size="sm"
                    className="flex h-5 items-center gap-1 px-1.5"
                    aria-label="Save a rotated copy"
                    disabled={saving}
                    onClick={() => void saveCopy()}
                  >
                    <Copy size={11} />
                    Copy
                  </Button>
                </Tooltip>
              </>
            )}
          </>
        )}

        <div className="flex-1" />

        {view === "single" && (
          <>
            <span className="font-ui text-on-surface-variant text-label phone:hidden mr-1 max-w-[160px] truncate">
              {fileName(currentPath ?? source.path, "image")}
            </span>
            <Tooltip content="Download">
              <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={triggerDownload}>
                <Download size={13} />
              </Button>
            </Tooltip>
          </>
        )}
      </div>

      {view === "date" && (
        <DateGrid
          groups={siblings === null ? null : dates.groups}
          failed={listFailed}
          onRetry={retryList}
          currentPath={currentPath}
          sourceFor={tileSource}
          reading={dates.reading}
          done={dates.done}
          total={dates.total}
          onOpen={(path) => void openFromGrid(path)}
        />
      )}
      <div
        ref={attachScroll}
        className={cn("flex min-h-0 flex-1 items-center justify-center overflow-hidden", view === "date" && "hidden")}
      >
        {loading && !error && (
          <div className="text-on-surface-variant font-ui text-control flex items-center gap-2">
            <Loader2 size={16} className="motion-safe:animate-spin" />
            Loading image…
          </div>
        )}
        {error && (
          <div className="flex flex-col items-center gap-3 px-6 text-center">
            <ImageOff size={40} strokeWidth={1} className="text-on-surface-variant" />
            <span className="text-error font-ui text-control">{error}</span>
          </div>
        )}
        {currentRoot && currentPath && (
          <img
            key={currentPath}
            ref={imgRef}
            src={system.fs.downloadUrl(currentRoot, currentPath)}
            alt={fileName(currentPath)}
            draggable={false}
            onLoad={handleImgLoad}
            onError={handleImgError}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className={cn(
              loading || error ? "hidden" : "select-none",
              pannable && (dragging ? "cursor-grabbing" : "cursor-grab"),
            )}
            style={{
              ...(naturalSize ? { width: naturalSize.width * scale, height: naturalSize.height * scale } : null),
              flexShrink: 0,
              maxWidth: "none",
              maxHeight: "none",
              transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg)`,
              transformOrigin: "center center",
              touchAction: pannable ? "none" : undefined,
            }}
          />
        )}
      </div>

      {confirmDialog}
      {unsavedDialog}
    </div>
  );
}
