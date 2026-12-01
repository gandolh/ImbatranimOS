import { basename } from "path";

export function closureSpeaksX11(pathInfo: string): boolean {
  return pathInfo.split("\n").some((line) => /^[0-9a-z]{32}-libx11-\d/i.test(basename(line.trim())));
}
