import { describe, expect, it } from "vitest";
import { normaliseClockIntent } from "./notificationIntent";

describe("normaliseClockIntent", () => {
  it("accepts the snooze payload the alarm toast sends", () => {
    expect(normaliseClockIntent({ action: "snooze", alarmId: 7 })).toEqual({
      action: "snooze",
      alarmId: 7,
    });
  });

  it("refuses anything else", () => {
    expect(normaliseClockIntent(null)).toBeNull();
    expect(normaliseClockIntent(undefined)).toBeNull();
    expect(normaliseClockIntent("snooze")).toBeNull();
    expect(normaliseClockIntent({ action: "dismiss", alarmId: 7 })).toBeNull();
    expect(normaliseClockIntent({})).toBeNull();
  });

  it("refuses a non-numeric or non-finite alarm id", () => {
    expect(normaliseClockIntent({ action: "snooze", alarmId: "7" })).toBeNull();
    expect(normaliseClockIntent({ action: "snooze", alarmId: Number.NaN })).toBeNull();
    expect(normaliseClockIntent({ action: "snooze" })).toBeNull();
  });
});
