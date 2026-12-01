import { lazy } from "react";
import { Calculator as CalculatorIcon } from "lucide-react";
import type { AddonManifest } from "@imbatranim/core";

export const manifest: AddonManifest = {
  id: "calculator",
  name: "Calculator",
  description: "Arithmetic, a scientific mode, and a programmer mode with bases + bitwise ops",
  meta: [
    "math",
    "arithmetic",
    "scientific",
    "trig",
    "sin",
    "cos",
    "log",
    "hex",
    "binary",
    "octal",
    "bitwise",
    "programmer",
  ],
  icon: CalculatorIcon,
  component: lazy(() => import("./Calculator").then((m) => ({ default: m.Calculator }))),
  multiInstance: false,
  defaultSize: { width: 340, height: 560 },
  minSize: { width: 300, height: 430 },
};
