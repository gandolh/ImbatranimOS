import { useState } from "react";
import { Plus, Trash2, Info, BellOff } from "lucide-react";
import { Button, Checkbox, Input, Toggle, cn } from "@imbatranim/ui";
import { DAY_LETTERS, EVERY_DAY, NO_REPEAT, WEEKDAYS, describeDays, repeatsOn, toggleDay } from "../alarmSchedule";
import { currentHHmm } from "../format";
import {
  useAlarmsQuery,
  useCreateAlarmMutation,
  useDeleteAlarmMutation,
  usePatchAlarmMutation,
} from "../queries/clockQueries";
import type { Alarm } from "../types";

const PRESETS: { label: string; mask: string }[] = [
  { label: "Once", mask: NO_REPEAT },
  { label: "Every day", mask: EVERY_DAY },
  { label: "Weekdays", mask: WEEKDAYS },
];

function DayPicker({
  mask,
  onChange,
  showPresets = false,
}: {
  mask: string;
  onChange: (mask: string) => void;
  showPresets?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1">
        {DAY_LETTERS.map((letter, index) => {
          const on = repeatsOn(mask, index);
          return (
            <Toggle
              key={index}
              pressed={on}
              aria-label={`Repeat on ${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][index]}`}
              onPressedChange={() => onChange(toggleDay(mask, index))}
              className={cn(
                "focus-visible:ring-primary font-ui rounded-control text-tiny h-6 w-6 border font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset",
                on
                  ? "border-primary bg-primary-container text-on-primary-container"
                  : "border-outline-variant text-on-surface-variant hover:text-on-surface",
              )}
            >
              {letter}
            </Toggle>
          );
        })}
        {showPresets && (
          <div className="ml-1 flex items-center gap-1">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChange(preset.mask)}
                className={cn(
                  "focus-visible:ring-primary rounded-control font-ui text-tiny border px-1.5 py-0.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset",
                  mask === preset.mask
                    ? "border-outline text-on-surface"
                    : "border-outline-variant text-on-surface-variant hover:text-on-surface",
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="font-ui text-on-surface-variant text-tiny">
        {describeDays(mask)}
        {showPresets && mask === NO_REPEAT && " — rings at the next time it comes round, then turns itself off"}
      </p>
    </div>
  );
}

function AddAlarmRow() {
  const create = useCreateAlarmMutation();
  const [label, setLabel] = useState("");
  const [time, setTime] = useState("07:00");
  const [days, setDays] = useState(NO_REPEAT);

  const handleAdd = () => {
    if (!time) return;
    create.mutate({ label: label.trim(), time, days });
    setLabel("");
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-40 shrink-0">
          <Input label="Time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div className="min-w-24 flex-1 basis-0">
          <Input
            label="Label"
            placeholder="Wake up (optional)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <Button variant="primary" size="sm" onClick={handleAdd} disabled={!time || create.isPending}>
          <Plus size={12} strokeWidth={2} />
          Add
        </Button>
      </div>
      <DayPicker mask={days} onChange={setDays} showPresets />
    </div>
  );
}

function AlarmRow({ alarm }: { alarm: Alarm }) {
  const patch = usePatchAlarmMutation();
  const remove = useDeleteAlarmMutation();

  const snoozedUntilHHmm = alarm.snoozedUntil !== null ? currentHHmm(new Date(alarm.snoozedUntil)) : null;

  return (
    <div className="border-outline-variant group flex items-start justify-between gap-2 border-b px-3 py-2">
      <div className="flex min-w-0 items-start gap-3">
        <Checkbox
          checked={alarm.enabled}
          aria-label={`${alarm.enabled ? "Disable" : "Enable"} the ${alarm.time} alarm`}
          onCheckedChange={(next) =>
            patch.mutate({
              id: alarm.id,
              patch: { enabled: next === true, snoozedUntil: null },
            })
          }
        />
        <div className="min-w-0">
          <p
            className={cn(
              "text-lead font-mono tabular-nums",
              alarm.enabled ? "text-on-surface" : "text-on-surface-variant line-through",
            )}
          >
            {alarm.time}
          </p>
          {alarm.label && <p className="font-ui text-on-surface-variant text-label truncate">{alarm.label}</p>}
          <div className="mt-1">
            <DayPicker mask={alarm.days} onChange={(days) => patch.mutate({ id: alarm.id, patch: { days } })} />
          </div>
          {snoozedUntilHHmm !== null && (
            <p className="font-ui text-primary text-tiny mt-1">Snoozed — rings again at {snoozedUntilHHmm}</p>
          )}
          {!alarm.enabled && alarm.lastFiredAt !== null && alarm.days === NO_REPEAT && (
            <p className="font-ui text-on-surface-variant text-tiny mt-1 flex items-center gap-1">
              <BellOff size={10} strokeWidth={2} />
              Already rang — tick it to arm it again
            </p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={() => remove.mutate(alarm.id)}
        title="Remove alarm"
        aria-label={`Remove the ${alarm.time} alarm`}
        className="text-on-surface-variant hover:text-error shrink-0 p-1 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
      >
        <Trash2 size={12} strokeWidth={2} />
      </button>
    </div>
  );
}

export function Alarms() {
  const { data: alarms, isPending, isError } = useAlarmsQuery();

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-col gap-2 p-3">
        <p className="font-ui text-on-surface-variant text-label font-semibold tracking-wider uppercase">New alarm</p>
        <AddAlarmRow />
      </div>

      <div className="border-outline-variant bg-surface-container-low flex items-start gap-2 border-y px-3 py-2">
        <Info size={12} strokeWidth={2} className="text-on-surface-variant mt-0.5 shrink-0" />
        <p className="font-ui text-on-surface-variant text-label">
          Alarms fire while the desktop is open — this window can be closed. Closing the browser tab silences them. The
          alarms themselves are saved in your computer, so they are the same from any browser you open it in.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto">
        {isError ? (
          <p className="font-ui text-error text-control flex h-full items-center justify-center px-4 text-center">
            Could not load your alarms.
          </p>
        ) : isPending ? (
          <p className="font-ui text-on-surface-variant text-control flex h-full items-center justify-center">
            Loading…
          </p>
        ) : alarms.length === 0 ? (
          <p className="font-ui text-on-surface-variant text-control flex h-full items-center justify-center">
            No alarms set
          </p>
        ) : (
          alarms.map((a) => <AlarmRow key={a.id} alarm={a} />)
        )}
      </div>
    </div>
  );
}
