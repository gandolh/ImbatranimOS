#!/usr/bin/env node

import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, unwatchFile, watchFile, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normaliseDockerfile, normaliseLockfile, normalisePackageJson } from "./normalise-manifests.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "infrastructure", ".dev-deps");

const COPIES = [
  { from: "package.json", to: "package.json", normalise: normalisePackageJson },
  { from: "package-lock.json", to: "package-lock.json", normalise: normaliseLockfile },
  { from: "infrastructure/Dockerfile", to: "Dockerfile", normalise: normaliseDockerfile },
];

function read(file) {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

function refresh() {
  for (const { from, to, normalise } of COPIES) {
    const source = read(path.join(root, from));
    if (source === null) continue;
    let next;
    try {
      next = normalise(source);
    } catch {
      continue;
    }
    const target = path.join(out, to);
    if (read(target) !== next) writeFileSync(target, next);
  }
}

mkdirSync(out, { recursive: true });
refresh();
for (const { from } of COPIES) watchFile(path.join(root, from), { interval: 1000 }, refresh);

const compose = spawn(
  "docker",
  ["compose", "-f", "infrastructure/docker-compose.yml", "--profile", "dev", "watch", ...process.argv.slice(2)],
  { cwd: root, stdio: "inherit" },
);

process.on("SIGINT", () => {});
process.on("SIGTERM", () => compose.kill("SIGTERM"));
compose.on("exit", (code, signal) => {
  for (const { from } of COPIES) unwatchFile(path.join(root, from));
  process.exit(code ?? (signal ? 1 : 0));
});
compose.on("error", (err) => {
  console.error(`dev: could not start docker compose: ${err.message}`);
  process.exit(1);
});
