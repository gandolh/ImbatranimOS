import rehypeHighlight from "rehype-highlight";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import go from "highlight.js/lib/languages/go";
import ini from "highlight.js/lib/languages/ini";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdown from "highlight.js/lib/languages/markdown";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import type { Options } from "react-markdown";
import "./highlight.css";

export type RehypePlugins = NonNullable<Options["rehypePlugins"]>;

export const HIGHLIGHT_PLUGINS: RehypePlugins = [
  [
    rehypeHighlight,
    {
      detect: false,
      languages: {
        bash,
        c,
        css,
        diff,
        dockerfile,
        go,
        ini,
        javascript,
        json,
        markdown,
        python,
        rust,
        sql,
        typescript,
        xml,
        yaml,
      },
    },
  ],
];
