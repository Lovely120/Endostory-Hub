import { supabase } from "@/integrations/supabase/client";
import type { Task, TaskPriority, TaskStatus } from "@/types";
import { PROFILE_SUMMARY, unwrap } from "./base";

const TASK_SELECT = `*, project:projects(id, name, color), assignee:profiles!tasks_assigned_to_fkey(${PROFILE_SUMMARY})`;

export interface TaskInput {
  title: string;
  description: string;
  project_id: string | null;
  assigned_to: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  start_date: string | null;
  due_date: string | null;
  due_time: string | null;
  time_spent_hours: number;
}

export async function listTasks(projectId?: string | null): Promise<Task[]> {
  let query = supabase
    .from("tasks")
    .select(TASK_SELECT)
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("due_time", { ascending: true, nullsFirst: false })
    .limit(2000);
  if (projectId) query = query.eq("project_id", projectId);
  return unwrap(await query) as Task[];
}

export async function createTask(input: TaskInput): Promise<Task> {
  return unwrap(await supabase.from("tasks").insert(input).select(TASK_SELECT).single()) as Task;
}

export async function updateTask(id: string, patch: Partial<TaskInput> & { position?: number }): Promise<Task> {
  return unwrap(await supabase.from("tasks").update(patch).eq("id", id).select(TASK_SELECT).single()) as Task;
}

export async function deleteTask(id: string): Promise<void> {
  unwrap(await supabase.from("tasks").delete().eq("id", id));
}
