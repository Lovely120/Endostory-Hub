import { supabase } from "@/integrations/supabase/client";
import type { CalendarEvent, EventType } from "@/types";
import { PROFILE_SUMMARY, unwrap } from "./base";

const EVENT_SELECT = `*, project:projects(id, name, color), organizer:profiles!events_created_by_fkey(${PROFILE_SUMMARY})`;

export interface EventInput {
  title: string;
  description: string;
  project_id: string | null;
  type: EventType;
  start_at: string;
  end_at: string | null;
  location: string | null;
}

export async function listEvents(from?: string, to?: string, projectId?: string | null): Promise<CalendarEvent[]> {
  let query = supabase.from("events").select(EVENT_SELECT).order("start_at").limit(2000);
  if (from) query = query.gte("start_at", from);
  if (to) query = query.lte("start_at", to);
  if (projectId) query = query.eq("project_id", projectId);
  return unwrap(await query) as CalendarEvent[];
}

export async function createEvent(input: EventInput): Promise<CalendarEvent> {
  return unwrap(await supabase.from("events").insert(input).select(EVENT_SELECT).single()) as CalendarEvent;
}

export async function updateEvent(id: string, patch: Partial<EventInput>): Promise<CalendarEvent> {
  return unwrap(await supabase.from("events").update(patch).eq("id", id).select(EVENT_SELECT).single()) as CalendarEvent;
}

export async function deleteEvent(id: string): Promise<void> {
  unwrap(await supabase.from("events").delete().eq("id", id));
}
