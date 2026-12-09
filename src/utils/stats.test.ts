import { describe, expect, it } from "vitest";
import type { CalendarEvent, Project, ProgressSnapshot, Task } from "@/types";
import { computeDashboardStats, computeTaskProgress, isOverdue, monthlyAverageProgress, workloadPercent } from "./stats";
import { detectDocumentType, sanitizeFileName, slugify } from "./format";
import { sanitizeSearch } from "@/services/base";

const task = (over: Partial<Task>): Task => ({
  id: crypto.randomUUID(), project_id: "p1", title: "t", description: "", assigned_to: null, created_by: null,
  priority: "normal", status: "todo", position: 0, start_date: null, due_date: null, due_time: null,
  time_spent_hours: 0, completed_at: null, created_at: "2026-10-01T10:00:00Z", updated_at: "2026-10-01T10:00:00Z", ...over,
});
const project = (over: Partial<Project>): Project => ({
  id: crypto.randomUUID(), name: "P", slug: "p", description: "", category: "", objectives: "", status: "in_progress",
  progress: 0, progress_mode: "auto", color: "#56007D", start_date: null, end_date: null, archived_at: null,
  created_by: null, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", ...over,
});

describe("computeTaskProgress", () => {
  it("retourne 0 sans tâche", () => expect(computeTaskProgress([])).toBe(0));
  it("ignore les tâches annulées", () => {
    expect(computeTaskProgress([task({ status: "done" }), task({ status: "todo" }), task({ status: "cancelled" })])).toBe(50);
  });
  it("vaut 0 si toutes les tâches sont annulées", () => expect(computeTaskProgress([task({ status: "cancelled" })])).toBe(0));
  it("arrondit", () => expect(computeTaskProgress([task({ status: "done" }), task({}), task({})])).toBe(33));
});

describe("isOverdue", () => {
  it("détecte une tâche ouverte dépassée", () => expect(isOverdue(task({ due_date: "2026-10-01" }), "2026-10-30")).toBe(true));
  it("ignore les tâches terminées ou annulées", () => {
    expect(isOverdue(task({ due_date: "2026-10-01", status: "done" }), "2026-10-30")).toBe(false);
    expect(isOverdue(task({ due_date: "2026-10-01", status: "cancelled" }), "2026-10-30")).toBe(false);
  });
});

describe("computeDashboardStats", () => {
  const now = new Date("2026-10-30T12:00:00");
  it("calcule les indicateurs à partir des données", () => {
    const projects = [project({}), project({ status: "done" }), project({ archived_at: "2026-10-01T00:00:00Z" }), project({ status: "to_initialize" })];
    const tasks = [
      task({ due_date: "2026-10-30" }),
      task({ due_date: "2026-10-30", status: "done", completed_at: "2026-10-30T09:00:00", time_spent_hours: 3 }),
      task({ due_date: "2026-11-02" }),
      task({ due_date: "2026-10-20" }),
      task({ due_date: "2026-10-30", status: "cancelled" }),
    ];
    const events = [
      { type: "meeting", start_at: "2026-10-29T09:00:00" },
      { type: "meeting", start_at: "2026-11-10T09:00:00" },
      { type: "deadline", start_at: "2026-11-03T09:00:00" },
    ] as CalendarEvent[];
    const s = computeDashboardStats(projects, tasks, events, now);
    expect(s.activeProjects).toBe(2); // ni archivé, ni terminé
    expect(s.doneProjects).toBe(1);
    expect(s.tasksToday).toBe(2); // annulée exclue
    expect(s.tasksTodayOpen).toBe(1);
    expect(s.meetingsThisWeek).toBe(1);
    expect(s.overdueTasks).toBe(1);
    expect(s.upcomingDeadlines).toBe(3); // 2 tâches ouvertes (30/10, 02/11) + 1 événement échéance
    expect(s.hoursThisMonth).toBe(3);
  });
});

describe("monthlyAverageProgress", () => {
  it("utilise la dernière valeur connue de chaque projet par mois", () => {
    const p1 = project({ id: "a", created_at: "2026-05-01T00:00:00Z" });
    const p2 = project({ id: "b", created_at: "2026-09-15T00:00:00Z" });
    const snaps: ProgressSnapshot[] = [
      { id: "1", project_id: "a", progress: 0, recorded_at: "2026-05-01T00:00:00Z" },
      { id: "2", project_id: "a", progress: 40, recorded_at: "2026-08-10T00:00:00Z" },
      { id: "3", project_id: "b", progress: 0, recorded_at: "2026-09-15T00:00:00Z" },
      { id: "4", project_id: "b", progress: 20, recorded_at: "2026-10-05T00:00:00Z" },
    ];
    const res = monthlyAverageProgress([p1, p2], snaps, 6, new Date("2026-10-30T12:00:00Z"));
    expect(res.map((r) => r.value)).toEqual([0, 0, 0, 40, 20, 30]);
  });
  it("renvoie null pour un mois sans projet", () => {
    const res = monthlyAverageProgress([project({ created_at: "2026-10-01T00:00:00Z" })], [], 2, new Date("2026-10-30T12:00:00Z"));
    expect(res[0].value).toBeNull();
  });
});

describe("utilitaires", () => {
  it("charge plafonnée à 100 %", () => {
    expect(workloadPercent(5)).toBe(50);
    expect(workloadPercent(25)).toBe(100);
  });
  it("slugify retire accents et symboles", () => expect(slugify("MédiaJeune & Co !")).toBe("mediajeune-co"));
  it("détecte le type de document", () => {
    expect(detectDocumentType("a.pdf", "")).toBe("pdf");
    expect(detectDocumentType("b.xlsx", "")).toBe("spreadsheet");
    expect(detectDocumentType("c.pptx", "")).toBe("presentation");
    expect(detectDocumentType("d.zip", "")).toBe("archive");
    expect(detectDocumentType("e.png", "image/png")).toBe("image");
  });
  it("nettoie les noms de fichiers (pas de traversée de chemin)", () => {
    expect(sanitizeFileName("../../etc/passwd")).not.toContain("/");
    expect(sanitizeFileName("Rapport été.pdf")).toBe("Rapport_ete.pdf");
  });
  it("neutralise les caractères de filtre PostgREST", () => {
    expect(sanitizeSearch("a%,b(c)")).toBe("a  b c");
  });
});
