import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        "nano",
        "micro",
        "tiny",
        "label",
        "control",
        "body",
        "subhead",
        "lead",
        "index",
        "title",
        "display-sm",
        "display",
        "display-lg",
        "display-xl",
        "note",
        "prose",
        "heading",
        "headline",
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
