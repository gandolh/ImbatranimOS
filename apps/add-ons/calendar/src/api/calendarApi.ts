import type { SystemHttp } from "@imbatranim/ui";
import type { CalendarEvent, CalendarEventInput } from "../types";

export async function fetchEvents(http: SystemHttp): Promise<CalendarEvent[]> {
  const res = await http.get<CalendarEvent[]>("/calendar/events");
  return res.data;
}

export async function createEvent(http: SystemHttp, input: CalendarEventInput): Promise<CalendarEvent> {
  const res = await http.post<CalendarEvent>("/calendar/events", input);
  return res.data;
}

export async function patchEvent(
  http: SystemHttp,
  id: number,
  patch: Partial<CalendarEventInput>,
): Promise<CalendarEvent> {
  const res = await http.patch<CalendarEvent>(`/calendar/events/${id}`, patch);
  return res.data;
}

export async function deleteEvent(http: SystemHttp, id: number): Promise<void> {
  await http.delete(`/calendar/events/${id}`);
}

export type ImportResponse = { imported: number; skipped: "not-empty" | null };

export async function importEvents(
  http: SystemHttp,
  events: CalendarEventInput[],
  onlyIfEmpty = false,
): Promise<ImportResponse> {
  const res = await http.post<ImportResponse>("/calendar/import", { events, onlyIfEmpty });
  return res.data;
}
