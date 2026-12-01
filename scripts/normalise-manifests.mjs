#!/usr/bin/env node

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const NORMAL_VERSION = "0.0.0";

const json = (data) => `${JSON.stringify(data, null, 2)}\n`;

export function normalisePackageJson(text) {
  const data = JSON.parse(text);
  if ("version" in data) data.version = NORMAL_VERSION;
  return json(data);
}

export function normaliseLockfile(text) {
  const data = JSON.parse(text);
  if ("version" in data) data.version = NORMAL_VERSION;
  if (data.packages?.[""]?.version !== undefined) data.packages[""].version = NORMAL_VERSION;
  return json(data);
}

export function normaliseDockerfile(text) {
  return text
    .replace(/(org\.opencontainers\.image\.version=")[^"]*(")/g, `$1${NORMAL_VERSION}$2`)
    .replace(/(IMAGE_VERSION=)\S+/g, `$1${NORMAL_VERSION}`);
}

function main(dir) {
  for (const [file, normalise] of [
    ["package.json", normalisePackageJson],
    ["package-lock.json", normaliseLockfile],
  ]) {
    const full = path.join(dir, file);
    writeFileSync(full, normalise(readFileSync(full, "utf8")));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("usage: normalise-manifests.mjs <dir>");
    process.exit(2);
  }
  main(dir);
}
