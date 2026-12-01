import { createElement, useEffect, useState, type ComponentType, type MouseEvent, type ReactNode } from "react";
import { ImageOff } from "lucide-react";
import Markdown, { defaultUrlTransform, type Components, type ExtraProps, type UrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn, useSystem } from "@imbatranim/ui";
import { resolveRelative } from "../lib/assetPaths";
import { hasFencedCode } from "../lib/fences";
import type { RehypePlugins } from "../lib/highlight";
import type { Heading } from "../lib/outline";

type StampProps = ExtraProps & { children?: ReactNode };

function lineOf(props: ExtraProps): number | undefined {
  return props.node?.position?.start.line;
}

function stamped(tag: string): ComponentType<StampProps> {
  const Stamped = ({ node, children, ...rest }: StampProps) =>
    createElement(tag, { ...rest, "data-src-line": lineOf({ node }) }, children);
  return Stamped;
}

function heading(tag: string, slugs: Map<number, string>): ComponentType<StampProps> {
  const Heading = ({ node, children, ...rest }: StampProps) => {
    const line = lineOf({ node });
    return createElement(
      tag,
      { ...rest, id: line === undefined ? undefined : slugs.get(line), "data-src-line": line },
      children,
    );
  };
  return Heading;
}

/**
 * react-markdown strips every URL scheme it does not recognise, and `data:` is one of
 * them — which is why an inline base64 image silently rendered as nothing at all.
 *
 * That default is right for links and too strict for images: generated markdown embeds
 * `data:image/…` routinely, the desktop's CSP already allows `img-src data:`, and an SVG
 * loaded through `<img>` cannot run script. So `data:image/*` is allowed on an image
 * `src` and nowhere else — `data:text/html` in an `href` stays stripped, which the
 * tests pin down.
 */
const urlTransform: UrlTransform = (url, key, node) => {
  if (key === "src" && node.tagName === "img" && /^data:image\/[a-z0-9+.-]+[;,]/i.test(url)) {
    return url;
  }
  return defaultUrlTransform(url);
};

export function MarkdownPreview({
  text,
  root,
  docDir,
  headings,
  onToggleTaskLine,
  onOpenRelative,
  className,
}: {
  text: string;
  root: string;
  docDir: string;
  headings: Heading[];
  onToggleTaskLine: (line: number) => void;
  onOpenRelative: (path: string) => void;
  className?: string;
}) {
  const { fs } = useSystem();
  const slugs = new Map(headings.map((h) => [h.line, h.slug]));

  const [highlightPlugins, setHighlightPlugins] = useState<RehypePlugins | null>(null);
  const wantsHighlight = hasFencedCode(text);
  useEffect(() => {
    if (!wantsHighlight || highlightPlugins) return;
    let alive = true;
    void (async () => {
      try {
        const mod = await import("../lib/highlight");
        if (alive) setHighlightPlugins(mod.HIGHLIGHT_PLUGINS);
      } catch (err) {
        // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
        console.error("[notepad] failed to load the highlighter", err);
      }
    })();
    return () => {
      alive = false;
    };
  }, [wantsHighlight, highlightPlugins]);

  const components: Components = {
    h1: heading("h1", slugs),
    h2: heading("h2", slugs),
    h3: heading("h3", slugs),
    h4: heading("h4", slugs),
    h5: heading("h5", slugs),
    h6: heading("h6", slugs),
    p: stamped("p"),
    ul: stamped("ul"),
    ol: stamped("ol"),
    blockquote: stamped("blockquote"),
    pre: stamped("pre"),
    table: stamped("table"),
    hr: stamped("hr"),

    li: ({ node, children, ...rest }) => {
      const line = lineOf({ node });
      return (
        <li
          {...rest}
          data-src-line={line}
          onClick={(event: MouseEvent<HTMLLIElement>) => {
            const target = event.target as HTMLElement;
            if (target.tagName !== "INPUT" || line === undefined) return;
            onToggleTaskLine(line);
          }}
        >
          {children}
        </li>
      );
    },

    input: ({ node: _node, type, checked, disabled, ...rest }) =>
      type === "checkbox" ? (
        <input
          {...rest}
          type="checkbox"
          checked={Boolean(checked)}
          readOnly
          className="cursor-pointer"
          aria-label={checked ? "Task done — click to clear" : "Task not done — click to complete"}
        />
      ) : (
        <input {...rest} type={type} disabled={disabled} />
      ),

    img: ({ node, src, alt, ...rest }) => {
      const line = lineOf({ node });
      const raw = typeof src === "string" ? src : "";
      const resolved = resolveRelative(docDir, raw);
      if (resolved) {
        return <img {...rest} src={fs.downloadUrl(root, resolved)} alt={alt ?? ""} data-src-line={line} />;
      }
      if (raw.startsWith("data:")) {
        return <img {...rest} src={raw} alt={alt ?? ""} data-src-line={line} />;
      }
      return (
        <span
          data-src-line={line}
          data-external-image={raw || "empty"}
          className="rounded-small border-outline-variant bg-surface-container font-ui text-on-surface-variant text-tiny inline-flex max-w-full items-center gap-1 border px-1.5 py-0.5"
        >
          <ImageOff size={11} />
          <span className="truncate">{alt || "image"} — external image blocked by policy</span>
          {raw && !raw.startsWith("#") && (
            <a href={raw} target="_blank" rel="noopener noreferrer" className="underline">
              open
            </a>
          )}
        </span>
      );
    },

    a: ({ node, href, children, ...rest }) => {
      const line = lineOf({ node });
      const target = typeof href === "string" ? href : "";

      if (target.startsWith("#")) {
        return (
          <a
            {...rest}
            href={target}
            data-src-line={line}
            onClick={(event) => {
              event.preventDefault();
              const container = event.currentTarget.closest(".md-preview");
              container?.querySelector(`#${CSS.escape(target.slice(1))}`)?.scrollIntoView({ block: "start" });
            }}
          >
            {children}
          </a>
        );
      }

      const resolved = resolveRelative(docDir, target);
      if (resolved) {
        return (
          <a
            {...rest}
            href={fs.downloadUrl(root, resolved)}
            data-src-line={line}
            onClick={(event) => {
              event.preventDefault();
              onOpenRelative(resolved);
            }}
          >
            {children}
          </a>
        );
      }

      return (
        <a {...rest} href={target} data-src-line={line} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    },
  };

  return (
    <div
      className={cn(
        "md-preview",
        "prose prose-sm max-w-none p-6",
        "prose-headings:font-ui prose-headings:text-on-surface",
        "prose-p:text-on-surface prose-li:text-on-surface",
        "prose-strong:text-on-surface prose-blockquote:text-on-surface-variant",
        "prose-a:text-primary prose-code:text-on-surface",
        "prose-hr:border-outline-variant prose-blockquote:border-outline-variant",
        "prose-th:text-on-surface prose-td:text-on-surface-variant",
        "prose-pre:bg-surface-container prose-code:bg-surface-container",
        "prose-img:max-w-full",
        className,
      )}
    >
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={highlightPlugins ?? undefined}
        components={components}
        urlTransform={urlTransform}
      >
        {text}
      </Markdown>
    </div>
  );
}
