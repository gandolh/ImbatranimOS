import type { SystemFs } from "@imbatranim/ui";

export async function loadCaptureCanvas(fs: SystemFs, root: string, path: string): Promise<HTMLCanvasElement> {
  const bytes = await fs.read(root, path);
  const bitmap = await createImageBitmap(new Blob([bytes]));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}
