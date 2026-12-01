export type WorldClock = {
  id: number;
  label: string;
  timeZone: string;
};

export type Alarm = {
  id: number;
  label: string;
  time: string;
  enabled: boolean;
  days: string;
  lastFiredAt: string | null;
  snoozedUntil: number | null;
};

export type AlarmPatch = {
  label?: string;
  time?: string;
  enabled?: boolean;
  days?: string;
  lastFiredAt?: string | null;
  snoozedUntil?: number | null;
};
