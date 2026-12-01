import { useEffect, useRef } from "react";
import { useSystem } from "@imbatranim/ui";
import { getClockState, useClockStore } from "./clockStore";
import { dueOccurrence, firedPatch, SNOOZE_LABEL } from "./alarmSchedule";
import { formatClockDuration } from "./format";
import { completionBody, isDue } from "./timerModel";
import { patchAlarm } from "./api/clockApi";
import { applyAlarmPatchLocally, invalidateAlarms, peekAlarms, useAlarmsQuery } from "./queries/clockQueries";

const ALARMS_REFETCH_MS = 60_000;

export function ClockBackground() {
  const system = useSystem();
  useAlarmsQuery({ refetchIntervalMs: ALARMS_REFETCH_MS });

  const lastTickRef = useRef(0);

  useEffect(() => {
    lastTickRef.current = Date.now();
    const id = setInterval(() => {
      const now = new Date();
      const since = lastTickRef.current;
      lastTickRef.current = now.getTime();

      for (const alarm of peekAlarms()) {
        const due = dueOccurrence(alarm, now, since);
        if (due === null) continue;

        const patch = firedPatch(alarm, new Date(due.occurrenceMs));
        applyAlarmPatchLocally(alarm.id, patch);
        void patchAlarm(system.http, alarm.id, patch)
          .catch(() => undefined)
          .finally(() => invalidateAlarms());

        useClockStore.getState().ringAlarm({
          alarmId: alarm.id,
          label: alarm.label,
          time: alarm.time,
          at: due.occurrenceMs,
        });

        void system.schedule.claim("clock", String(alarm.id), due.occurrenceMs).then((claimed) => {
          if (!claimed) return;
          system.notify({
            title: due.reason === "snooze" ? "Alarm (snoozed)" : "Alarm",
            body: alarm.label ? `${alarm.label} — ${alarm.time}` : `It's ${alarm.time}`,
            level: "info",
            actions: [{ label: SNOOZE_LABEL, payload: { action: "snooze", alarmId: alarm.id } }],
          });
        });
      }

      const nowMs = now.getTime();
      for (const timer of getClockState().timers) {
        if (!isDue(timer, nowMs)) continue;
        useClockStore.getState().completeTimer(timer.id);
        system.notify({
          title: "Timer finished",
          body: completionBody(timer, formatClockDuration(timer.durationMs)),
          level: "info",
        });
      }
    }, 1000);

    return () => clearInterval(id);
  }, [system]);

  return null;
}
