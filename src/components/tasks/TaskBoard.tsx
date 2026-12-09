import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Columns3, List, ListChecks, Plus, Search } from "lucide-react";
import type { Task, TaskPriority, TaskStatus } from "@/types";
import { useProjects, useTasks } from "@/hooks/useData";
import { formatDate } from "@/utils/format";
import { isOverdue } from "@/utils/stats";
import { TASK_PRIORITY, TASK_STATUS } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Segmented, Skeleton } from "@/components/ui/display";
import { NativeSelect } from "@/components/ui/form-controls";
import { EmptyState, ErrorState } from "@/components/common";
import { filterByPeriod, PERIOD_OPTIONS } from "@/components/dashboard/Widgets";
import { TaskRow } from "./TaskRow";
import { TaskKanban } from "./TaskKanban";
import { TaskFormDialog } from "./TaskFormDialog";

type View = "day" | "week" | "month" | "semester" | "all" | "kanban";

export function TaskBoard({ projectId }: { projectId?: string }) {
  const fixed = !!projectId;
  const [params, setParams] = useSearchParams();
  const { data: tasks = [], isLoading, error, refetch } = useTasks(projectId);
  const { data: projects = [] } = useProjects();
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");
  const [project, setProject] = useState("all");
  const [priority, setPriority] = useState<"all" | TaskPriority>("all");
  const [status, setStatus] = useState<"all" | "open" | TaskStatus>("all");
  const [editing, setEditing] = useState<Task | null | undefined>(undefined);
  // Référence stable : le formulaire se réinitialise quand ses valeurs par défaut changent.
  const dialogDefaults = useMemo(() => (projectId ? { project_id: projectId } : undefined), [projectId]);

  // Ouverture directe d'une tâche via ?task=<id> (notifications, recherche globale).
  const taskParam = params.get("task");
  useEffect(() => {
    if (!taskParam || !tasks.length) return;
    const t = tasks.find((x) => x.id === taskParam);
    if (t) setEditing(t);
  }, [taskParam, tasks]);

  const closeDialog = () => {
    setEditing(undefined);
    if (taskParam) {
      params.delete("task");
      setParams(params, { replace: true });
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter(
      (t) =>
        (!q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)) &&
        (fixed || project === "all" || (project === "none" ? !t.project_id : t.project_id === project)) &&
        (priority === "all" || t.priority === priority) &&
        (status === "all" || (status === "open" ? t.status !== "done" && t.status !== "cancelled" : t.status === status)),
    );
  }, [tasks, query, project, priority, status, fixed]);

  const listed = useMemo(() => {
    if (view === "kanban") return filtered;
    if (view === "all") {
      return [...filtered].sort((a, b) => {
        const rank = (t: Task) => (t.status === "done" || t.status === "cancelled" ? 1 : 0);
        return rank(a) - rank(b) || TASK_PRIORITY[b.priority].rank - TASK_PRIORITY[a.priority].rank || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999");
      });
    }
    return filterByPeriod(filtered, view);
  }, [filtered, view]);

  const overdue = tasks.filter((t) => isOverdue(t));
  const urgent = tasks.filter((t) => t.priority === "urgent" && t.status !== "done" && t.status !== "cancelled");

  // Regroupement par jour pour les vues temporelles.
  const groups = useMemo(() => {
    if (view === "all" || view === "kanban" || view === "day") return null;
    const map = new Map<string, Task[]>();
    for (const t of listed) {
      const key = t.due_date ?? "";
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    return [...map.entries()];
  }, [listed, view]);

  return (
    <div className="space-y-5">
      {(overdue.length > 0 || urgent.length > 0) && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          <AlertTriangle className="size-4 shrink-0" />
          {overdue.length > 0 && <span><strong>{overdue.length}</strong> tâche{overdue.length > 1 ? "s" : ""} en retard</span>}
          {urgent.length > 0 && <span><strong>{urgent.length}</strong> urgente{urgent.length > 1 ? "s" : ""}</span>}
          <Button size="sm" variant="outline" className="ml-auto" onClick={() => { setStatus("open"); setView("all"); setPriority("all"); }}>
            Voir les tâches ouvertes
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
        <Segmented<View>
          ariaLabel="Vue"
          value={view}
          onChange={setView}
          options={[
            { value: "all", label: <><List /> Toutes</> },
            ...PERIOD_OPTIONS.map((o) => ({ value: o.value as View, label: o.value === "semester" ? "Semestre" : o.label })),
            { value: "kanban", label: <><Columns3 /> Kanban</> },
          ]}
        />
        <Button className="xl:ml-auto" onClick={() => setEditing(null)}>
          <Plus /> Nouvelle tâche
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une tâche…"
            aria-label="Rechercher une tâche"
            className="h-11 w-full rounded-2xl border bg-card pl-11 pr-4 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        {!fixed && (
          <NativeSelect aria-label="Filtrer par projet" value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="all">Tous les projets</option>
            <option value="none">EndoStory (général)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </NativeSelect>
        )}
        <NativeSelect aria-label="Filtrer par priorité" value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
          <option value="all">Toutes priorités</option>
          {Object.entries(TASK_PRIORITY).map(([k, p]) => (
            <option key={k} value={k}>{p.label}</option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Filtrer par statut" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">Tous statuts</option>
          <option value="open">Ouvertes</option>
          {Object.entries(TASK_STATUS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </NativeSelect>
      </div>

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : view === "kanban" ? (
        <TaskKanban tasks={listed.filter((t) => t.status !== "cancelled")} onOpen={setEditing} />
      ) : !listed.length ? (
        <EmptyState
          icon={ListChecks}
          title={tasks.length ? "Aucune tâche pour cette vue" : "Aucune tâche"}
          description={tasks.length ? "Changez de période ou de filtre." : "Créez la première tâche."}
          action={<Button onClick={() => setEditing(null)}><Plus /> Nouvelle tâche</Button>}
        />
      ) : groups ? (
        <div className="space-y-5">
          {groups.map(([day, items]) => (
            <section key={day} className="card-surface p-3 sm:p-4">
              <h3 className="mb-1 px-3 font-display text-sm font-semibold capitalize text-muted-foreground">{formatDate(day, "EEEE d MMMM")}</h3>
              {items.map((t) => <TaskRow key={t.id} task={t} onOpen={setEditing} />)}
            </section>
          ))}
        </div>
      ) : (
        <div className="card-surface p-3 sm:p-4">
          {listed.map((t) => <TaskRow key={t.id} task={t} onOpen={setEditing} showDate={view === "all"} />)}
        </div>
      )}

      <TaskFormDialog
        open={editing !== undefined}
        onOpenChange={(o) => !o && closeDialog()}
        task={editing}
        defaults={dialogDefaults}
      />
    </div>
  );
}
