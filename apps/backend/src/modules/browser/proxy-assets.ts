import { epoxyPath } from "@mercuryworkshop/epoxy-transport";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { dirname, join } from "path";

export interface ProxyAsset {
  file: string;
  type: string;
}

function distOf(entry: string): string {
  return dirname(require.resolve(entry));
}

const JS = "text/javascript; charset=utf-8";

export function proxyAssets(): ReadonlyMap<string, ProxyAsset> {
  const ours = join(__dirname, "static");
  const bareMux = distOf("@mercuryworkshop/bare-mux");
  return new Map<string, ProxyAsset>([
    ["/host.html", { file: join(ours, "host.html"), type: "text/html; charset=utf-8" }],
    ["/host.js", { file: join(ours, "host.js"), type: JS }],
    ["/sw.js", { file: join(ours, "sw.js"), type: JS }],
    ["/scram/scramjet.all.js", { file: join(scramjetPath, "scramjet.all.js"), type: JS }],
    ["/scram/scramjet.sync.js", { file: join(scramjetPath, "scramjet.sync.js"), type: JS }],
    [
      "/scram/scramjet.wasm.wasm",
      {
        file: join(scramjetPath, "scramjet.wasm.wasm"),
        type: "application/wasm",
      },
    ],
    ["/baremux/index.js", { file: join(bareMux, "index.js"), type: JS }],
    ["/baremux/worker.js", { file: join(bareMux, "worker.js"), type: JS }],
    ["/epoxy/index.mjs", { file: join(epoxyPath, "index.mjs"), type: JS }],
  ]);
}
