import { required } from "./lib/required";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Brush,
  Circle,
  Crop,
  Eraser,
  FilePlus,
  FolderOpen,
  Minus,
  PaintBucket,
  Pencil,
  Pipette,
  Redo2,
  Save,
  SlidersHorizontal,
  Square,
  SquareDashed,
  Type,
  Undo2,
} from "lucide-react";
import {
  Button,
  Checkbox,
  Popover,
  Select,
  Tooltip,
  cn,
  fileName,
  reportFileFailure,
  reportFileRefusal,
  useConfirm,
  useFileDialog,
  useRegisteredHotkeys,
  useSaveHotkey,
  useSystem,
  useUnsavedGuard,
  Radio,
  RadioGroup,
} from "@imbatranim/ui";
import { floodFill } from "./lib/floodFill";
import {
  canRedo,
  canUndo,
  createUndoStack,
  push as pushUndo,
  redo as redoStack,
  undo as undoStack,
  type UndoStack,
} from "./lib/undoStack";
import { MAX_DIMENSION, canvasPoint, dragRect, fitZoom, isCroppable, type Rect } from "./lib/geometry";
import { PHONE, useMedia } from "./lib/useMedia";
import { patchFor, patchWithin, presentFor, withinBytes, type Patch } from "./lib/patches";

type Tool = "pencil" | "brush" | "line" | "rect" | "ellipse" | "fill" | "text" | "eraser" | "eyedropper" | "select";

const SWATCHES = ["#000000", "#666666", "#ffffff", "#0ea5e9", "#10b981", "#f59e0b", "#f43f5e", "#8b5cf6", "#94a3b8"];

const SIZES = [1, 3, 6, 12];
const ZOOMS = [0.5, 1, 2, 4];
const FIT = "fit";
/** The canvas area's padding on both sides of an axis (`p-3`, 12 px each, at the 13 px root). */
const CANVAS_PAD = 24;
const TOUCH = "[@media(hover:none)_and_(pointer:coarse)]";
const UNDO_CAP = 30;
const UNDO_BYTES = 256 * 1024 * 1024;

type Doc = { root: string; path: string };

function cropImage(image: ImageData, rect: Rect): ImageData {
  const out = new ImageData(rect.width, rect.height);
  const row = rect.width * 4;
  for (let y = 0; y < rect.height; y++) {
    const from = ((rect.y + y) * image.width + rect.x) * 4;
    out.data.set(image.data.subarray(from, from + row), y * row);
  }
  return out;
}

function hexToRgba(hex: string): [number, number, number, number] {
  const v = hex.replace("#", "");
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16), 255];
}

function formatFor(path: string): { mime: string; quality?: number } {
  return /\.(jpe?g)$/i.test(path) ? { mime: "image/jpeg", quality: 0.92 } : { mime: "image/png" };
}

const TOOLS: { id: Tool; icon: typeof Pencil; label: string }[] = [
  { id: "pencil", icon: Pencil, label: "Pencil" },
  { id: "brush", icon: Brush, label: "Brush" },
  { id: "line", icon: Minus, label: "Line" },
  { id: "rect", icon: Square, label: "Rectangle" },
  { id: "ellipse", icon: Circle, label: "Ellipse" },
  { id: "fill", icon: PaintBucket, label: "Fill" },
  { id: "text", icon: Type, label: "Text" },
  { id: "eraser", icon: Eraser, label: "Eraser" },
  { id: "eyedropper", icon: Pipette, label: "Pick colour" },
  { id: "select", icon: SquareDashed, label: "Select (for crop)" },
];

export function Paint({ windowId: _windowId }: { windowId: string }) {
  const system = useSystem();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<Tool>("pencil");
  const [color, setColor] = useState("#000000");
  const [size, setSize] = useState(3);
  const [fillShapes, setFillShapes] = useState(false);
  const [zoomChoice, setZoomChoice] = useState(FIT);
  const [avail, setAvail] = useState({ width: 0, height: 0 });
  const scrollerRef = useRef<HTMLDivElement>(null);
  const phone = useMedia(PHONE);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [dirty, setDirty] = useState(false);
  const [dims, setDims] = useState({ width: 800, height: 600 });
  const [selection, setSelection] = useState<Rect | null>(null);
  const [textAt, setTextAt] = useState<{ x: number; y: number } | null>(null);
  const [textValue, setTextValue] = useState("");
  const undoRef = useRef<UndoStack<Patch<ImageData>>>(createUndoStack(UNDO_CAP));
  const pendingRef = useRef<ImageData | null>(null);
  const [undoFlags, setUndoFlags] = useState({ undo: false, redo: false });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } | null>(null);
  const zoom =
    zoomChoice === FIT
      ? fitZoom(dims.width, dims.height, avail.width - CANVAS_PAD, avail.height - CANVAS_PAD)
      : Number(zoomChoice);
  const { openFile, saveFile } = useFileDialog();
  const { confirm, confirmDialog } = useConfirm();

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => setAvail({ width: el.clientWidth, height: el.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const ctx = () =>
    required(
      required(canvasRef.current, "the canvas").getContext("2d", { willReadFrequently: true }),
      "the 2d context",
    );

  const syncUndoFlags = () => setUndoFlags({ undo: canUndo(undoRef.current), redo: canRedo(undoRef.current) });

  const commit = useCallback((within?: Rect) => {
    const before = pendingRef.current;
    if (!before) return;
    pendingRef.current = null;
    const c = required(canvasRef.current, "the canvas");
    const step =
      within && before.width === c.width && before.height === c.height
        ? patchWithin(before, within, cropImage)
        : patchFor(before, ctx().getImageData(0, 0, c.width, c.height), cropImage);
    if (!step) return;
    undoRef.current = withinBytes(pushUndo(undoRef.current, step), UNDO_BYTES);
    setUndoFlags({ undo: canUndo(undoRef.current), redo: canRedo(undoRef.current) });
  }, []);

  const snapshot = useCallback(() => {
    commit();
    const c = required(canvasRef.current, "the canvas");
    pendingRef.current = ctx().getImageData(0, 0, c.width, c.height);
  }, [commit]);

  const blank = useCallback((width: number, height: number) => {
    const c = required(canvasRef.current, "the canvas");
    c.width = width;
    c.height = height;
    const g = ctx();
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, width, height);
    setDims({ width, height });
    pendingRef.current = null;
    undoRef.current = createUndoStack(UNDO_CAP);
    setUndoFlags({ undo: false, redo: false });
    setSelection(null);
    setDirty(false);
  }, []);

  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect */
    blank(800, 600);
  }, [blank]);

  const loadImage = useCallback(
    async (root: string, path: string) => {
      try {
        const img = new Image();
        img.src = system.fs.downloadUrl(root, path);
        await img.decode();
        if (img.naturalWidth > MAX_DIMENSION || img.naturalHeight > MAX_DIMENSION) {
          reportFileRefusal(
            system,
            `is ${img.naturalWidth}×${img.naturalHeight}. Paint edits bitmaps whole and clamps at ${MAX_DIMENSION}px a side`,
            { name: fileName(path) },
          );
          return;
        }
        blank(img.naturalWidth, img.naturalHeight);
        ctx().drawImage(img, 0, 0);
        setDoc({ root, path });
        setDirty(false);
      } catch (err) {
        reportFileFailure(system, "open", err, { noun: "image", name: fileName(path) });
      }
    },
    [blank, system],
  );

  const consumedRef = useRef(false);
  useEffect(() => {
    if (consumedRef.current) return;
    consumedRef.current = true;
    const intent = system.intents.consume<{ openPath?: string; root?: string; dataUrl?: string }>();
    /* eslint-disable react-hooks/set-state-in-effect */
    if (intent?.openPath && intent.root) {
      void loadImage(intent.root, intent.openPath);
    } else if (intent?.dataUrl) {
      const img = new Image();
      img.onload = () => {
        blank(Math.min(img.naturalWidth, MAX_DIMENSION), Math.min(img.naturalHeight, MAX_DIMENSION));
        ctx().drawImage(img, 0, 0);
        setDirty(true);
      };
      img.src = intent.dataUrl;
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [system]);

  const point = (e: { clientX: number; clientY: number }) => {
    const rect = required(canvasRef.current, "the canvas").getBoundingClientRect();
    return canvasPoint(e.clientX, e.clientY, rect, dims.width, dims.height);
  };

  const strokeStyle = (g: CanvasRenderingContext2D) => {
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = tool === "pencil" ? 1 : size;
    g.lineCap = "round";
    g.lineJoin = "round";
  };

  const clearOverlay = () => {
    const o = required(overlayRef.current, "the overlay");
    required(o.getContext("2d"), "the 2d context").clearRect(0, 0, o.width, o.height);
  };

  const drawShapePreview = (g: CanvasRenderingContext2D, x: number, y: number) => {
    const d = required(dragRef.current, "the drag");
    strokeStyle(g);
    g.beginPath();
    if (tool === "line") {
      g.moveTo(d.startX + 0.5, d.startY + 0.5);
      g.lineTo(x + 0.5, y + 0.5);
      g.stroke();
      return;
    }
    const r = dragRect(d.startX, d.startY, x, y, dims.width, dims.height);
    if (tool === "rect") {
      if (fillShapes) g.fillRect(r.x, r.y, r.width, r.height);
      else g.strokeRect(r.x + 0.5, r.y + 0.5, Math.max(1, r.width - 1), Math.max(1, r.height - 1));
      return;
    }
    if (tool === "ellipse") {
      g.ellipse(r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2, 0, 0, 2 * Math.PI);
      if (fillShapes) g.fill();
      else g.stroke();
      return;
    }
    if (tool === "select") {
      g.setLineDash([4, 3]);
      g.lineWidth = 1;
      g.strokeStyle = "#000000";
      g.strokeRect(r.x + 0.5, r.y + 0.5, r.width, r.height);
      g.setLineDash([]);
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = point(e);

    if (tool === "eyedropper") {
      const [r, g, b] = ctx().getImageData(x, y, 1, 1).data;
      setColor(`#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`);
      return;
    }
    if (tool === "fill") {
      snapshot();
      const c = required(canvasRef.current, "the canvas");
      const image = ctx().getImageData(0, 0, c.width, c.height);
      if (floodFill(image, x, y, hexToRgba(color))) {
        ctx().putImageData(image, 0, 0);
        setDirty(true);
      }
      commit();
      return;
    }
    if (tool === "text") {
      setTextAt({ x, y });
      setTextValue("");
      return;
    }

    dragRef.current = { startX: x, startY: y, lastX: x, lastY: y, minX: x, minY: y, maxX: x, maxY: y };
    if (tool === "pencil" || tool === "brush" || tool === "eraser") {
      snapshot();
      const g = ctx();
      strokeStyle(g);
      if (tool === "eraser") {
        g.strokeStyle = "#ffffff";
        g.lineWidth = Math.max(6, size * 2);
      }
      g.beginPath();
      g.moveTo(x + 0.5, y + 0.5);
      g.lineTo(x + 0.5, y + 0.5);
      g.stroke();
      setDirty(true);
    } else {
      setSelection(null);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const { x, y } = point(e);
    if (tool === "pencil" || tool === "brush" || tool === "eraser") {
      const g = ctx();
      strokeStyle(g);
      if (tool === "eraser") {
        g.strokeStyle = "#ffffff";
        g.lineWidth = Math.max(6, size * 2);
      }
      g.beginPath();
      g.moveTo(d.lastX + 0.5, d.lastY + 0.5);
      g.lineTo(x + 0.5, y + 0.5);
      g.stroke();
      d.lastX = x;
      d.lastY = y;
      d.minX = Math.min(d.minX, x);
      d.minY = Math.min(d.minY, y);
      d.maxX = Math.max(d.maxX, x);
      d.maxY = Math.max(d.maxY, y);
      return;
    }
    clearOverlay();
    drawShapePreview(required(required(overlayRef.current, "the overlay").getContext("2d"), "the 2d context"), x, y);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    const { x, y } = point(e);
    if (tool === "pencil" || tool === "brush" || tool === "eraser") {
      const width = tool === "pencil" ? 1 : tool === "eraser" ? Math.max(6, size * 2) : size;
      const reach = Math.ceil(width / 2) + 2;
      commit({
        x: d.minX - reach,
        y: d.minY - reach,
        width: d.maxX - d.minX + 2 * reach + 1,
        height: d.maxY - d.minY + 2 * reach + 1,
      });
      return;
    }
    if (tool === "line" || tool === "rect" || tool === "ellipse") {
      clearOverlay();
      snapshot();
      drawShapePreview(ctx(), x, y);
      commit();
      setDirty(true);
      return;
    }
    if (tool === "select") {
      clearOverlay();
      const r = dragRect(d.startX, d.startY, x, y, dims.width, dims.height);
      const g = required(required(overlayRef.current, "the overlay").getContext("2d"), "the 2d context");
      g.setLineDash([4, 3]);
      g.strokeStyle = "#000000";
      g.strokeRect(r.x + 0.5, r.y + 0.5, r.width, r.height);
      g.setLineDash([]);
      setSelection(isCroppable(r) ? r : null);
    }
  };

  const commitText = () => {
    if (textAt && textValue.trim()) {
      snapshot();
      const g = ctx();
      g.fillStyle = color;
      g.font = `${12 + size * 4}px system-ui, sans-serif`;
      g.textBaseline = "top";
      g.fillText(textValue, textAt.x, textAt.y);
      commit();
      setDirty(true);
    }
    setTextAt(null);
    setTextValue("");
  };

  const crop = () => {
    if (!isCroppable(selection)) return;
    snapshot();
    const image = ctx().getImageData(selection.x, selection.y, selection.width, selection.height);
    const c = required(canvasRef.current, "the canvas");
    c.width = selection.width;
    c.height = selection.height;
    ctx().putImageData(image, 0, 0);
    commit();
    setDims({ width: selection.width, height: selection.height });
    setSelection(null);
    clearOverlay();
    setDirty(true);
  };

  const applyUndo = useCallback(
    (direction: "undo" | "redo") => {
      commit();
      const c = required(canvasRef.current, "the canvas");
      const stack = undoRef.current;
      const top = direction === "undo" ? stack.past.at(-1) : stack.future.at(-1);
      if (!top) return;
      const present = presentFor(top, c, (r) => ctx().getImageData(r.x, r.y, r.width, r.height));
      const result = direction === "undo" ? undoStack(stack, present) : redoStack(stack, present);
      if (!result) return;
      undoRef.current = result.stack;
      const step = result.state;
      if (step.canvasWidth !== c.width || step.canvasHeight !== c.height) {
        c.width = step.canvasWidth;
        c.height = step.canvasHeight;
      }
      ctx().putImageData(step.pixels, step.rect.x, step.rect.y);
      setDims({ width: step.canvasWidth, height: step.canvasHeight });
      setSelection(null);
      clearOverlay();
      setDirty(true);
      syncUndoFlags();
    },
    [commit],
  );

  const toBlob = (): Promise<Blob> =>
    new Promise((resolve, reject) => {
      const fmt = formatFor(doc?.path ?? ".png");
      required(canvasRef.current, "the canvas").toBlob(
        (b) => (b ? resolve(b) : reject(new Error("encode failed"))),
        fmt.mime,
        fmt.quality,
      );
    });

  const saveTo = useCallback(
    async (target: Doc) => {
      try {
        const blob = await toBlob();
        const bytes = new Uint8Array(await blob.arrayBuffer());
        await system.fs.upload(target.root, target.path, bytes, fileName(target.path));
        setDoc(target);
        setDirty(false);
        system.notify({ title: "Saved", body: fileName(target.path), level: "info" });
      } catch (err) {
        reportFileFailure(system, "save", err, { noun: "image", name: fileName(target.path) });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doc, system],
  );

  const save = useCallback(async () => {
    if (doc) return saveTo(doc);
    const choice = await saveFile({
      title: "Save image as",
      extensions: ["png", "jpg", "jpeg"],
      suggestedName: "untitled.png",
    });
    if (choice) {
      const path = /\.(png|jpe?g)$/i.test(choice.path) ? choice.path : `${choice.path}.png`;
      await saveTo({ root: choice.root, path });
    }
  }, [doc, saveTo, saveFile]);

  const open = useCallback(async () => {
    if (
      dirty &&
      !(await confirm({
        title: "Discard changes?",
        message: "Unsaved edits will be lost.",
        confirmLabel: "Discard",
        destructive: true,
      }))
    )
      return;
    const choice = await openFile({
      title: "Open image",
      extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp"],
    });
    if (choice) await loadImage(choice.root, choice.path);
  }, [dirty, confirm, openFile, loadImage]);

  const fresh = useCallback(async () => {
    if (
      dirty &&
      !(await confirm({
        title: "Discard changes?",
        message: "Unsaved edits will be lost.",
        confirmLabel: "Discard",
        destructive: true,
      }))
    )
      return;
    setDoc(null);
    blank(800, 600);
  }, [dirty, confirm, blank]);

  useSaveHotkey(() => void save());
  const unsavedDialog = useUnsavedGuard(dirty, doc ? fileName(doc.path) : "untitled", save);

  const actionsRef = useRef({ undo: () => {}, redo: () => {} });
  useEffect(() => {
    actionsRef.current = { undo: () => applyUndo("undo"), redo: () => applyUndo("redo") };
  });
  useRegisteredHotkeys([
    {
      id: "paint.undo",
      keys: "mod+z",
      description: "Undo, in Paint",
      scope: "Editing",
      handler: () => actionsRef.current.undo(),
    },
    {
      id: "paint.redo",
      keys: "mod+shift+z",
      description: "Redo, in Paint",
      scope: "Editing",
      handler: () => actionsRef.current.redo(),
    },
  ]);

  const swatches = (cls: string) =>
    SWATCHES.map((hex) => (
      <button
        key={hex}
        type="button"
        aria-label={`Colour ${hex}`}
        onClick={() => setColor(hex)}
        className={cn(
          "focus-visible:ring-primary rounded-small border-outline-variant border outline-none focus-visible:ring-2 focus-visible:ring-inset",
          cls,
          `${TOUCH}:size-target`,
          color === hex && "ring-primary ring-2 ring-offset-1",
        )}
        style={{ backgroundColor: hex }}
      />
    ));
  const customColour = (cls: string) => (
    <input
      type="color"
      aria-label="Custom colour"
      value={color}
      onChange={(e) => setColor(e.target.value)}
      className={cn(
        "rounded-small border-outline-variant focus-visible:outline-primary cursor-pointer border bg-transparent p-0.5 focus-visible:outline-2 focus-visible:outline-offset-2",
        cls,
        `${TOUCH}:size-target`,
      )}
    />
  );
  const fillShapesField = (
    <label className="font-ui text-on-surface-variant text-label flex items-center gap-1">
      <Checkbox checked={fillShapes} onCheckedChange={(v) => setFillShapes(v === true)} />
      Fill shapes
    </label>
  );
  const strokeField = (
    <Select
      aria-label="Stroke size"
      className="w-16"
      value={String(size)}
      onValueChange={(v) => setSize(Number(v))}
      options={SIZES.map((s) => ({ value: String(s), label: `${s} px` }))}
    />
  );
  const zoomField = (
    <Select
      aria-label="Zoom"
      className="w-20"
      value={zoomChoice}
      onValueChange={(v) => setZoomChoice(String(v))}
      options={[{ value: FIT, label: "Fit" }, ...ZOOMS.map((z) => ({ value: String(z), label: `${z * 100}%` }))]}
    />
  );

  return (
    <div className="bg-surface flex h-full flex-col">
      <div
        className={cn(
          "border-outline-variant bg-surface-container-low flex flex-none flex-wrap items-center border-b px-2 py-1",
          phone ? "gap-1" : "gap-1.5",
        )}
      >
        <Tooltip content="New canvas">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0"
            aria-label="New canvas"
            onClick={() => void fresh()}
          >
            <FilePlus size={13} />
          </Button>
        </Tooltip>
        <Tooltip content="Open image">
          <Button size="sm" variant="ghost" className="h-6 w-6 p-0" aria-label="Open image" onClick={() => void open()}>
            <FolderOpen size={13} />
          </Button>
        </Tooltip>
        <Tooltip content="Save (Ctrl+S)">
          <Button size="sm" variant="ghost" className="h-6 w-6 p-0" aria-label="Save" onClick={() => void save()}>
            <Save size={13} />
          </Button>
        </Tooltip>
        {!phone && <div className="bg-outline-variant mx-0.5 h-4 w-px" />}
        <Tooltip content="Undo (Ctrl+Z)">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0"
            aria-label="Undo"
            disabled={!undoFlags.undo}
            onClick={() => applyUndo("undo")}
          >
            <Undo2 size={13} />
          </Button>
        </Tooltip>
        <Tooltip content="Redo (Ctrl+Shift+Z)">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0"
            aria-label="Redo"
            disabled={!undoFlags.redo}
            onClick={() => applyUndo("redo")}
          >
            <Redo2 size={13} />
          </Button>
        </Tooltip>
        {isCroppable(selection) && (
          <Button size="sm" variant="primary" onClick={crop}>
            <Crop size={12} /> Crop
          </Button>
        )}
        {!phone && <div className="bg-outline-variant mx-0.5 h-4 w-px" />}
        {phone ? (
          <Popover
            side="bottom"
            align="start"
            label="Colours"
            trigger={
              <Button
                size="sm"
                variant="ghost"
                aria-label="Colours"
                className={cn("h-6 w-6 p-0", `${TOUCH}:size-target`)}
              >
                <span
                  className="rounded-small border-outline-variant block h-4 w-4 border"
                  style={{ backgroundColor: color }}
                />
              </Button>
            }
          >
            <div className="grid grid-cols-5 gap-1 p-2">
              {swatches("h-8 w-8")}
              {customColour("h-8 w-8")}
            </div>
          </Popover>
        ) : (
          <>
            {swatches("h-5 w-5")}
            {customColour("h-6 w-7")}
          </>
        )}
        <div className="flex-1" />
        {phone ? (
          <Popover
            side="bottom"
            align="end"
            label="Paint options"
            trigger={
              <Button size="sm" variant="ghost" className="h-6 w-6 p-0" aria-label="Options">
                <SlidersHorizontal size={13} />
              </Button>
            }
          >
            <div className="flex flex-col gap-2 p-2">
              {fillShapesField}
              {strokeField}
              {zoomField}
            </div>
          </Popover>
        ) : (
          <>
            {fillShapesField}
            {strokeField}
            {zoomField}
          </>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        <RadioGroup<Tool>
          aria-label="Tool"
          value={tool}
          onValueChange={(next) => {
            setTool(next);
            if (next !== "select") {
              setSelection(null);
              clearOverlay();
            }
          }}
          className="border-outline-variant bg-surface-container-low flex min-h-0 w-9 flex-none flex-col items-center gap-0.5 overflow-x-hidden overflow-y-auto border-r py-1 [@media(hover:none)_and_(pointer:coarse)]:w-auto"
        >
          {TOOLS.map((t) => {
            const Icon = t.icon;
            return (
              <Tooltip key={t.id} content={t.label}>
                <Radio
                  value={t.id}
                  aria-label={t.label}
                  nativeButton
                  render={
                    <Button
                      size="sm"
                      variant={tool === t.id ? "selected" : "ghost"}
                      className="h-7 w-7 justify-center p-0"
                    />
                  }
                >
                  <Icon size={14} />
                </Radio>
              </Tooltip>
            );
          })}
        </RadioGroup>

        <div ref={scrollerRef} className="bg-surface-container relative min-h-0 flex-1 overflow-auto p-3">
          <div className="relative inline-block" style={{ width: dims.width * zoom, height: dims.height * zoom }}>
            <canvas
              ref={canvasRef}
              className="border-outline-variant absolute top-0 left-0 border bg-white"
              style={{
                width: dims.width * zoom,
                height: dims.height * zoom,
                imageRendering: zoom > 1 ? "pixelated" : "auto",
              }}
            />
            <canvas
              ref={overlayRef}
              width={dims.width}
              height={dims.height}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              className="absolute top-0 left-0 cursor-crosshair touch-none"
              style={{ width: dims.width * zoom, height: dims.height * zoom }}
            />
            {textAt && (
              <input
                autoFocus
                value={textValue}
                onChange={(e) => setTextValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitText();
                  else if (e.key === "Escape") {
                    setTextAt(null);
                    setTextValue("");
                  }
                }}
                onBlur={commitText}
                placeholder="Type, Enter commits"
                className="border-primary font-ui focus-visible:ring-primary text-control absolute border bg-white/90 px-1 text-black outline-none focus-visible:ring-2 focus-visible:ring-inset"
                style={{ left: textAt.x * zoom, top: textAt.y * zoom, minWidth: 120 }}
              />
            )}
          </div>
        </div>
      </div>

      <div className="border-outline-variant bg-surface-container-low text-on-surface-variant text-label flex h-5 flex-none items-center gap-2 border-t px-2">
        <span>
          {dims.width}×{dims.height}
          {doc ? ` · ${fileName(doc.path)}` : " · untitled"}
          {dirty ? " •" : ""}
        </span>
        <div className="flex-1" />
        {formatFor(doc?.path ?? ".png").mime === "image/jpeg" && <span>JPEG re-encodes on save (quality 92)</span>}
      </div>
      {confirmDialog}
      {unsavedDialog}
    </div>
  );
}
