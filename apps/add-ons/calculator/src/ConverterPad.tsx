import { useMemo, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { Radio, RadioGroup, Select, cn } from "@imbatranim/ui";
import { CATEGORIES, categoryById, convert, formatResult, type UnitId } from "./engine/units";

export function ConverterPad({ windowId: _windowId }: { windowId: string }) {
  const [categoryId, setCategoryId] = useState(CATEGORIES[0].id);
  const category = useMemo(() => categoryById(categoryId), [categoryId]);
  const [from, setFrom] = useState<UnitId>(CATEGORIES[0].defaults[0]);
  const [to, setTo] = useState<UnitId>(CATEGORIES[0].defaults[1]);
  const [edited, setEdited] = useState<"from" | "to">("from");
  const [raw, setRaw] = useState("1");

  const parsed = Number(raw.trim());
  const valid = raw.trim() !== "" && Number.isFinite(parsed);
  const other = valid
    ? convert(category.id, parsed, edited === "from" ? from : to, edited === "from" ? to : from)
    : null;

  const fromValue = edited === "from" ? raw : other === null ? "" : formatResult(other);
  const toValue = edited === "to" ? raw : other === null ? "" : formatResult(other);

  function pickCategory(id: string) {
    const next = categoryById(id);
    setCategoryId(id);
    setFrom(next.defaults[0]);
    setTo(next.defaults[1]);
    setEdited("from");
    setRaw("1");
  }

  function swap() {
    const shown = edited === "from" ? fromValue : toValue;
    const otherShown = edited === "from" ? toValue : fromValue;
    setFrom(to);
    setTo(from);
    setRaw(edited === "from" ? otherShown : shown);
    setEdited("from");
  }

  return (
    <div className="flex h-full flex-col gap-2 p-2">
      <RadioGroup
        aria-label="Category"
        value={categoryId}
        onValueChange={pickCategory}
        className="flex flex-wrap gap-1"
      >
        {CATEGORIES.map((cat) => (
          <Radio
            key={cat.id}
            value={cat.id}
            className={({ checked }) =>
              cn(
                "focus-visible:ring-primary font-ui rounded-control text-label border px-2 py-0.5 focus-visible:ring-2 focus-visible:ring-inset",
                checked
                  ? "border-primary bg-primary-container text-on-primary-container"
                  : "border-outline-variant text-on-surface hover:bg-surface-container",
              )
            }
          >
            {cat.label}
          </Radio>
        ))}
      </RadioGroup>

      <Side
        label="From"
        value={fromValue}
        unit={from}
        units={category.units}
        onValue={(v) => {
          setEdited("from");
          setRaw(v);
        }}
        onUnit={setFrom}
      />

      <div className="flex justify-center">
        <button
          type="button"
          onClick={swap}
          aria-label="Swap the two units"
          title="Swap"
          className="rounded-control border-outline-variant text-on-surface-variant hover:text-on-surface focus-visible:ring-primary border p-1 outline-none focus-visible:ring-2 focus-visible:ring-inset"
        >
          <ArrowLeftRight size={13} />
        </button>
      </div>

      <Side
        label="To"
        value={toValue}
        unit={to}
        units={category.units}
        onValue={(v) => {
          setEdited("to");
          setRaw(v);
        }}
        onUnit={setTo}
      />

      {!valid && raw.trim() !== "" && <span className="font-ui text-error text-label">That is not a number.</span>}
    </div>
  );
}

function Side({
  label,
  value,
  unit,
  units,
  onValue,
  onUnit,
}: {
  label: string;
  value: string;
  unit: UnitId;
  units: { id: UnitId; label: string; symbol: string }[];
  onValue: (value: string) => void;
  onUnit: (unit: UnitId) => void;
}) {
  const unitOptions = units.map((u) => ({ value: u.id, label: `${u.symbol} · ${u.label}` }));
  return (
    <div className="flex flex-col gap-1">
      <span className="font-ui text-on-surface-variant text-label font-semibold tracking-wider uppercase">{label}</span>
      <div className="flex items-stretch gap-1">
        <input
          value={value}
          inputMode="decimal"
          aria-label={`${label} value`}
          onChange={(e) => onValue(e.target.value)}
          className="rounded-control border-outline-variant bg-surface-container-lowest text-on-surface focus-visible:ring-primary text-lead min-w-0 flex-1 border px-2 py-1 text-right font-mono outline-none focus-visible:ring-2 focus-visible:ring-inset"
        />
        <Select
          value={unit}
          aria-label={`${label} unit`}
          options={unitOptions}
          onValueChange={(next) => onUnit(next as UnitId)}
          className="font-ui text-on-surface text-label h-full shrink-0 px-1 py-0"
        />
      </div>
    </div>
  );
}
