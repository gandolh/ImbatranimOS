import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";
import { defineConfig, loadEnv, type Plugin, type ProxyOptions, type Rolldown } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import type { ISOLATION_HEADERS } from "../backend/src/security-headers.ts";

const CORE_DIR = fileURLToPath(new URL(".", import.meta.url));
const BACKEND_DIR = fileURLToPath(new URL("../backend", import.meta.url));
const CODE_EDITOR = new URL("../add-ons/code-editor/package.json", import.meta.url);

function devProxy(base: string, backendPort: string) {
  const prefix = base.replace(/\/+$/, "");
  const proxy: Record<string, ProxyOptions> = {
    [`${prefix}/api`]: {
      target: `http://localhost:${backendPort}`,
      ws: true,
      rewrite: (url) => url.slice(prefix.length),
    },
  };
  return proxy;
}

const brotli = promisify(brotliCompress);
const gzipped = promisify(gzip);

const COMPRESSIBLE = /\.(?:js|mjs|css|svg|json|wasm|ttf)$/;
const MIN_BYTES = 1024;

const BROTLI_FIRST_LOAD = constants.BROTLI_MAX_QUALITY;
const BROTLI_LATER = 9;

function firstLoad(bundle: Rolldown.OutputBundle): Set<string> {
  const names = new Set<string>();
  const visit = (fileName: string) => {
    if (names.has(fileName)) return;
    names.add(fileName);
    const file = bundle[fileName];
    if (file?.type !== "chunk") return;
    file.imports.forEach(visit);
    file.viteMetadata?.importedCss.forEach((css) => names.add(css));
  };
  for (const file of Object.values(bundle)) if (file.type === "chunk" && file.isEntry) visit(file.fileName);
  return names;
}

function precompress(): Plugin {
  return {
    name: "imbatranim:precompress",
    apply: "build",
    async writeBundle(options, bundle) {
      const dir = options.dir ?? "dist";
      const eager = firstLoad(bundle);
      const jobs = Object.values(bundle).flatMap((file) => {
        if (!file.fileName.startsWith("assets/") || !COMPRESSIBLE.test(file.fileName)) return [];
        const source = file.type === "chunk" ? file.code : file.source;
        const bytes = typeof source === "string" ? Buffer.from(source, "utf8") : Buffer.from(source);
        if (bytes.length < MIN_BYTES) return [];
        const path = join(dir, file.fileName);
        const write = async (suffix: string, made: Promise<Buffer>) => {
          const out = await made;
          if (out.length < bytes.length * 0.9) await writeFile(path + suffix, out);
        };
        return [
          write(
            ".br",
            brotli(bytes, {
              params: {
                [constants.BROTLI_PARAM_QUALITY]: eager.has(file.fileName) ? BROTLI_FIRST_LOAD : BROTLI_LATER,
                [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
              },
            }),
          ),
          write(".gz", gzipped(bytes, { level: constants.Z_BEST_COMPRESSION })),
        ];
      });
      await Promise.all(jobs);
    },
  };
}

/** The licence texts that `build.license` can't see, each copied out of the installed package so it follows its version. */
function licenceTexts(): Plugin {
  return {
    name: "imbatranim:licence-texts",
    apply: "build",
    async generateBundle() {
      // Each path starts from the file that the package's own name resolves to.
      const monaco = createRequire(CODE_EDITOR).resolve("monaco-editor");
      const texts = {
        "MONACO-NOTICES.txt": join(dirname(monaco), "../../ThirdPartyNotices.txt"),
        // Writes the desktop's stylesheet, and `build.license` reads scripts alone.
        "TAILWIND.txt": join(dirname(createRequire(import.meta.url).resolve("tailwindcss")), "../LICENSE"),
        // Copied into Monaco's own code, and not in its notices: the text of the DOMPurify that Monaco resolves.
        "DOMPURIFY.txt": join(dirname(createRequire(monaco).resolve("dompurify")), "../LICENSE"),
      };
      for (const [name, path] of Object.entries(texts)) {
        this.emitFile({ type: "asset", fileName: `licenses/${name}`, source: await readFile(path) });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const base = loadEnv(mode, CORE_DIR, "VITE_BASE").VITE_BASE || "/";
  const backendPort = loadEnv(mode, BACKEND_DIR, "PORT").PORT || "3001";

  return {
    base,
    plugins: [react(), tailwindcss(), precompress(), licenceTexts()],
    build: {
      chunkSizeWarningLimit: 2_800,
      license: { fileName: "licenses/PACKAGES.txt" },
    },
    server: {
      proxy: devProxy(base, backendPort),
      headers: {
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "require-corp",
      } satisfies typeof ISOLATION_HEADERS,
    },
  };
});
