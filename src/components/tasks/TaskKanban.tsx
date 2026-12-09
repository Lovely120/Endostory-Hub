import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CalendarDays, GripVertical } from "lucide-react";
import type { Task, TaskStatus } from "@/types";
import { cn } from "@/utils/cn";
import { errorMessage, formatDate } from "@/utils/format";
import { isOverdue } from "@/utils/stats";
import { TASK_RELATED } from "@/hooks/useData";
import { updateTask } from "@/services/tasks";
import { PriorityBadge, UserAvatar } from "@/components/common";

const COLUMNS: { status: TaskStatus; label: string; accent: string }[] = [
  { status: "todo", label: "À faire", accent: "bg-brand-rose" },
  { status: "in_progress", label: "En cours", accent: "bg-brand-mauve" },
  { status: "waiting", label: "En attente", accent: "bg-brand-turquoise" },
  { status: "done", label: "Terminées", accent: "bg-brand-violet" },
];

function KanbanCard({ task, onOpen, overlay = false }: { task: Task; onOpen?: (t: Task) => void; overlay?: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id, disabled: overlay });
  const overdue = isOverdue(task);
  return (
    <div
      ref={overlay ? undefined : setNodeRef}
      className={cn(
        "rounded-2xl border bg-card p-4 shadow-sm transition",
        isDragging && "opacity-40",
        overlay && "rotate-2 shadow-xl",
        task.priority === "urgent" && task.status !== "done" && "border-rose-300 dark:border-rose-500/40",
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          className="-ml-1 mt-0.5 cursor-grab rounded p-0.5 text-muted-foreground hover:bg-accent active:cursor-grabbing"
          aria-label={`Déplacer « ${task.title} »`}
          {...listeners}
          {...attributes}
        >
          <GripVertical className="size-4" />
        </button>
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen?.(task)}>
          <div className={cn("text-sm font-medium", task.status === "done" && "text-muted-foreground line-through")}>{task.title}</div>
          <div className="mt-1 truncate text-xs text-muted-foreground">{task.project?.name ?? "EndoStory"}</div>
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PriorityBadge priority={task.priority} />
          {task.due_date && (
            <span className={cn("inline-flex items-center gap-1 text-xs", overdue ? "font-medium text-rose-600" : "text-muted-foreground")}>
              {overdue ? <AlertTriangle className="size-3" /> : <CalendarDays className="size-3" />}
              {formatDate(task.due_date, "d MMM")}
            </span>
          )}
        </div>
        {task.assignee && <UserAvatar profile={task.assignee} className="size-6 text-[9px]" />}
      </div>
    </div>
  );
}

function Column({ status, label, accent, tasks, onOpen }: { status: TaskStatus; label: string; accent: string; tasks: Task[]; onOpen: (t: Task) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={`Colonne ${label}`}
      className={cn("flex min-h-[320px] w-[85vw] shrink-0 flex-col rounded-[20px] bg-muted/60 p-3 transition sm:w-auto", isOver && "ring-2 ring-brand-mauve")}
    >
      <header className="mb-3 flex items-center gap-2 px-1">
        <span className={cn("size-2.5 rounded-full", accent)} aria-hidden />
        <h3 className="font-display text-sm font-semibold">{label}</h3>
        <span className="ml-auto rounded-full bg-card px-2 text-xs text-muted-foreground">{tasks.length}</span>
      </header>
      <div className="flex flex-1 flex-col gap-3">
        {tasks.map((t) => (
          <KanbanCard key={t.id} task={t} onOpen={onOpen} />
        ))}
        {!tasks.length && <p className="px-2 py-6 text-center text-xs text-muted-foreground">Déposez une tâche ici</p>}
      </div>
    </section>
  );
}

export function TaskKanban({ tasks, onOpen }: { tasks: Task[]; onOpen: (t: Task) => void }) {
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const active = tasks.find((t) => t.id === activeId) ?? null;

  const onDragEnd = async ({ active: a, over }: DragEndEvent) => {
    setActiveId(null);
    const task = tasks.find((t) => t.id === a.id);
    const target = over?.id as TaskStatus | undefined;
    if (!task || !target || task.status === target) return;

    // Mise à jour optimiste, puis enregistrement immédiat dans Supabase.
    const snapshot = qc.getQueriesData<Task[]>({ queryKey: ["tasks"] });
    qc.setQueriesData<Task[]>({ queryKey: ["tasks"] }, (old) => old?.map((t) => (t.id === task.id ? { ...t, status: target } : t)));
    try {
      await updateTask(task.id, { status: target });
      toast.success(`« ${task.title} » → ${COLUMNS.find((c) => c.status === target)?.label}`);
    } catch (e) {
      for (const [key, data] of snapshot) qc.setQueryData(key, data);
      toast.error(errorMessage(e));
    } finally {
      for (const key of TASK_RELATED) void qc.invalidateQueries({ queryKey: key });
    }
  };

  return (
    <DndContext sensors={sensors} onDragStart={(e) => setActiveId(String(e.active.id))} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
      <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 xl:grid-cols-4">
        {COLUMNS.map((c) => (
          <Column key={c.status} {...c} tasks={tasks.filter((t) => t.status === c.status)} onOpen={onOpen} />
        ))}
      </div>
      <DragOverlay>{active ? <KanbanCard task={active} overlay /> : null}</DragOverlay>
    </DndContext>
  );
}
