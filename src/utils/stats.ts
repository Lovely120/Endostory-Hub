import { addDays, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { fr } from "date-fns/locale";
import type { CalendarEvent, Project, ProgressSnapshot, ProjectStatus, Task } from "@/types";
import { isoDay, toDate } from "./format";

/** Progression calculée : % de tâches terminées, hors tâches annulées. */
export function computeTaskProgress(tasks: Pick<Task, "status">[]): number {
  const counted = tasks.filter((t) => t.status !== "cancelled");
  if (!counted.length) return 0;
  return Math.round((counted.filter((t) => t.status === "done").length / counted.length) * 100);
}

export function isOpen(task: Pick<Task, "status">): boolean {
  return task.status !== "done" && task.status !== "cancelled";
}

export function isOverdue(task: Pick<Task, "status" | "due_date">, today = isoDay()): boolean {
  return isOpen(task) && !!task.due_date && task.due_date < today;
}

export function isActiveProject(p: Pick<Project, "status" | "archived_at">): boolean {
  return !p.archived_at && p.status !== "done";
}

export interface DashboardStats {
  activeProjects: number;
  activeProjectsNewThisMonth: number;
  tasksToday: number;
  tasksTodayOpen: number;
  meetingsThisWeek: number;
  upcomingDeadlines: number;
  overdueTasks: number;
  doneProjects: number;
  hoursThisMonth: number;
}

export function computeDashboardStats(
  projects: Project[],
  tasks: Task[],
  events: CalendarEvent[],
  now = new Date(),
): DashboardStats {
  const today = isoDay(now);
  const in7 = isoDay(addDays(now, 7));
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
  const monthStart = startOfMonth(now);
  const monthEnd = endOfMonth(now);

  const live = projects.filter((p) => !p.archived_at);
  const inRange = (d: Date | null, a: Date, b: Date) => !!d && d >= a && d <= b;

  return {
    activeProjects: live.filter(isActiveProject).length,
    activeProjectsNewThisMonth: live.filter((p) => isActiveProject(p) && inRange(toDate(p.created_at), monthStart, monthEnd)).length,
    tasksToday: tasks.filter((t) => t.status !== "cancelled" && t.due_date === today).length,
    tasksTodayOpen: tasks.filter((t) => isOpen(t) && t.due_date === today).length,
    meetingsThisWeek: events.filter((e) => e.type === "meeting" && inRange(toDate(e.start_at), weekStart, weekEnd)).length,
    upcomingDeadlines:
      tasks.filter((t) => isOpen(t) && !!t.due_date && t.due_date >= today && t.due_date <= in7).length +
      events.filter((e) => e.type === "deadline" && inRange(toDate(e.start_at), now, addDays(now, 7))).length,
    overdueTasks: tasks.filter((t) => isOverdue(t, today)).length,
    doneProjects: live.filter((p) => p.status === "done").length,
    hoursThisMonth: tasks
      .filter((t) => inRange(toDate(t.completed_at), monthStart, monthEnd))
      .reduce((sum, t) => sum + Number(t.time_spent_hours || 0), 0),
  };
}

export function countByStatus(projects: Project[]): Record<ProjectStatus, number> {
  const counts: Record<ProjectStatus, number> = {
    to_initialize: 0, in_progress: 0, ahead: 0, at_risk: 0, late: 0, done: 0,
  };
  for (const p of projects) if (!p.archived_at) counts[p.status] += 1;
  return counts;
}

/**
 * Évolution de la progression moyenne sur N mois, à partir de l'historique
 * réel. Pour chaque mois, on prend la dernière valeur connue de chaque projet
 * (projets créés avant la fin du mois). null si aucun projet n'existait.
 */
export function monthlyAverageProgress(
  projects: Pick<Project, "id" | "created_at" | "archived_at">[],
  snapshots: ProgressSnapshot[],
  months = 6,
  now = new Date(),
): { month: string; value: number | null }[] {
  const byProject = new Map<string, ProgressSnapshot[]>();
  for (const s of [...snapshots].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))) {
    const list = byProject.get(s.project_id) ?? [];
    list.push(s);
    byProject.set(s.project_id, list);
  }
  const result: { month: string; value: number | null }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const monthEnd = endOfMonth(subMonths(now, i)).toISOString();
    const values: number[] = [];
    for (const p of projects) {
      if (p.archived_at || p.created_at > monthEnd) continue;
      const history = byProject.get(p.id) ?? [];
      let last: number | null = null;
      for (const s of history) {
        if (s.recorded_at <= monthEnd) last = s.progress;
        else break;
      }
      values.push(last ?? 0);
    }
    const label = format(subMonths(now, i), "MMM", { locale: fr });
    result.push({
      month: label.charAt(0).toUpperCase() + label.slice(1),
      value: values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null,
    });
  }
  return result;
}

/** Charge estimée : tâches ouvertes assignées rapportées à une capacité de référence. */
export const WORKLOAD_CAPACITY = 10;
export function workloadPercent(openTasks: number): number {
  return Math.min(100, Math.round((openTasks / WORKLOAD_CAPACITY) * 100));
}
