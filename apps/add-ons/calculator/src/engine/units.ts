export type UnitId = string;

export type Unit = {
  id: UnitId;
  label: string;
  symbol: string;
  factor?: number;
};

export type Category = {
  id: string;
  label: string;
  units: Unit[];
  defaults: [UnitId, UnitId];
};

export const CATEGORIES: Category[] = [
  {
    id: "length",
    label: "Length",
    units: [
      { id: "mm", label: "Millimetre", symbol: "mm", factor: 0.001 },
      { id: "cm", label: "Centimetre", symbol: "cm", factor: 0.01 },
      { id: "m", label: "Metre", symbol: "m", factor: 1 },
      { id: "km", label: "Kilometre", symbol: "km", factor: 1000 },
      { id: "in", label: "Inch", symbol: "in", factor: 0.0254 },
      { id: "ft", label: "Foot", symbol: "ft", factor: 0.3048 },
      { id: "yd", label: "Yard", symbol: "yd", factor: 0.9144 },
      { id: "mi", label: "Mile", symbol: "mi", factor: 1609.344 },
      { id: "nmi", label: "Nautical mile", symbol: "nmi", factor: 1852 },
    ],
    defaults: ["m", "ft"],
  },
  {
    id: "mass",
    label: "Mass",
    units: [
      { id: "mg", label: "Milligram", symbol: "mg", factor: 0.000001 },
      { id: "g", label: "Gram", symbol: "g", factor: 0.001 },
      { id: "kg", label: "Kilogram", symbol: "kg", factor: 1 },
      { id: "t", label: "Tonne", symbol: "t", factor: 1000 },
      { id: "oz", label: "Ounce", symbol: "oz", factor: 0.028349523125 },
      { id: "lb", label: "Pound", symbol: "lb", factor: 0.45359237 },
      { id: "st", label: "Stone", symbol: "st", factor: 6.35029318 },
    ],
    defaults: ["kg", "lb"],
  },
  {
    id: "temperature",
    label: "Temperature",
    units: [
      { id: "c", label: "Celsius", symbol: "°C" },
      { id: "f", label: "Fahrenheit", symbol: "°F" },
      { id: "k", label: "Kelvin", symbol: "K" },
    ],
    defaults: ["c", "f"],
  },
  {
    id: "data",
    label: "Data",
    units: [
      { id: "b", label: "Bit", symbol: "bit", factor: 0.125 },
      { id: "B", label: "Byte", symbol: "B", factor: 1 },
      { id: "kB", label: "Kilobyte (1000)", symbol: "kB", factor: 1e3 },
      { id: "MB", label: "Megabyte (1000²)", symbol: "MB", factor: 1e6 },
      { id: "GB", label: "Gigabyte (1000³)", symbol: "GB", factor: 1e9 },
      { id: "TB", label: "Terabyte (1000⁴)", symbol: "TB", factor: 1e12 },
      { id: "KiB", label: "Kibibyte (1024)", symbol: "KiB", factor: 1024 },
      { id: "MiB", label: "Mebibyte (1024²)", symbol: "MiB", factor: 1024 ** 2 },
      { id: "GiB", label: "Gibibyte (1024³)", symbol: "GiB", factor: 1024 ** 3 },
      { id: "TiB", label: "Tebibyte (1024⁴)", symbol: "TiB", factor: 1024 ** 4 },
    ],
    defaults: ["MB", "MiB"],
  },
];

export function categoryById(id: string): Category {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
}

export function unitById(category: Category, id: UnitId): Unit | undefined {
  return category.units.find((u) => u.id === id);
}

function toCelsius(value: number, from: UnitId): number {
  if (from === "f") return (value - 32) / 1.8;
  if (from === "k") return value - 273.15;
  return value;
}

function fromCelsius(celsius: number, to: UnitId): number {
  if (to === "f") return celsius * 1.8 + 32;
  if (to === "k") return celsius + 273.15;
  return celsius;
}

export function convert(categoryId: string, value: number, from: UnitId, to: UnitId): number | null {
  if (!Number.isFinite(value)) return null;
  const category = categoryById(categoryId);
  const a = unitById(category, from);
  const b = unitById(category, to);
  if (!a || !b) return null;

  if (category.id === "temperature") {
    return fromCelsius(toCelsius(value, from), to);
  }
  if (a.factor === undefined || b.factor === undefined) return null;
  return (value * a.factor) / b.factor;
}

export function formatResult(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs >= 1e15 || abs < 1e-9) return value.toExponential(6).replace(/e\+?/, "e");
  const rounded = Number(value.toPrecision(12));
  return String(rounded);
}
