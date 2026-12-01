import type { SystemFs } from "@imbatranim/ui";

const SCREENSHOTS_DIR = "Pictures/Screenshots";

export function screenshotFilename(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const ms = String(now.getMilliseconds()).padStart(3, "0");
  const stamp =
    `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}` +
    `-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}-${ms}`;
  return `screenshot-${stamp}.png`;
}

export async function saveScreenshot(
  fs: SystemFs,
  blob: Blob,
  picked: () => void = () => undefined,
): Promise<string | null> {
  const name = screenshotFilename();
  const choice = await fs.pickSave({
    title: "Save screenshot",
    suggestedName: name,
    extensions: ["png"],
    startIn: { root: "home", path: SCREENSHOTS_DIR },
  });
  picked();
  if (!choice) return null;
  const saved = choice.path.split("/").pop() ?? name;
  await fs.upload(choice.root, choice.path, await blob.arrayBuffer(), saved);
  return choice.root === "home" ? `~/${choice.path}` : `${choice.root}:${choice.path}`;
}
