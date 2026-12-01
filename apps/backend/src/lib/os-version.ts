import * as fs from "fs";
import * as path from "path";

export function osVersion(): string {
  if (process.env.IMAGE_VERSION) return process.env.IMAGE_VERSION;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf8")) as {
      version?: string;
    };
    return pkg.version ?? "unknown";
  } catch {
    return "unknown";
  }
}
