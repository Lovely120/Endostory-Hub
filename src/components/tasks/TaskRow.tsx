import { AlertTriangle, Check } from "lucide-react";
import type { Task } from "@/types";
import { cn } from "@/utils/cn";
import { formatDate, formatTime, fullName } from "@/utils/format";
import { isOverdue } from "@/utils/stats";
import { TASK_PRIORITY } from "@/utils/labels";
import { TASK_RELATED, useAppMutation } from "@/hooks/useData";
import { updateTask } from "@/services/tasks";
import { Badge } from "@/components/ui/display";
import { UserAvatar } from "@/components/common";

export function TaskCheckbox({ task }: { task: Task }) {
  const done = task.status === "done";
  const toggle = useAppMutation(() => updateTask(task.id, { status: done ? "todo" : "done" }), {
    success: done ? "Tâche rouverte" : "Tâche terminée 🎉",
    invalidate: TASK_RELATED,
  });
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? `Rouvrir « ${task.title} »` : `Terminer « ${task.title} »`}
      disabled={toggle.isPending || task.status === "cancelled"}
      onClick={(e) => {
        e.stopPropagation();
        toggle.mutate(undefined);
      }}
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition",
        done ? "border-brand-violet bg-brand-violet text-white dark:border-brand-rose dark:bg-brand-rose dark:text-brand-violet" : "border-brand-violet/60 hover:bg-brand-violet/10 dark:border-brand-rose/70",
        toggle.isPending && "animate-pulse",
      )}
    >
      {done && <Check className="size-3.5" strokeWidth={3} />}
    </button>
  );
}

export function TaskRow({ task, onOpen, compact = false, showDate = false }: { task: Task; onOpen: (t: Task) => void; compact?: boolean; showDate?: boolean }) {
  const done = task.status === "done";
  const cancelled = task.status === "cancelled";
  const overdue = isOverdue(task);
  const urgent = task.priority === "urgent" && !done && !cancelled;

  return (
    <div
      className={cn(
        "group flex items-center gap-4 rounded-2xl px-3 py-3 transition hover:bg-accent/60",
        urgent && "bg-rose-50/70 dark:bg-rose-500/5",
      )}
    >
      <TaskCheckbox task={task} />
      <button type="button" onClick={() => onOpen(task)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-[15px]", (done || cancelled) && "text-muted-foreground line-through")}>{task.title}</span>
          {!compact && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              <span>{task.project?.name ?? "EndoStory"}</span>
              {task.assignee && <span>· {fullName(task.assignee)}</span>}
              {cancelled && <span>· Annulée</span>}
            </span>
          )}
        </span>
        {overdue && (
          <Badge className="bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            <AlertTriangle className="size-3" /> En retard
          </Badge>
        )}
        {!compact && urgent && <Badge className={TASK_PRIORITY.urgent.badge}>Urgente</Badge>}
        {!compact && task.assignee && <UserAvatar profile={task.assignee} className="hidden size-7 text-[10px] sm:flex" />}
        <span className="flex shrink-0 items-center gap-2 text-sm tabular-nums text-muted-foreground">
          <span className={cn("size-2 rounded-full", TASK_PRIORITY[task.priority].dot)} title={`Priorité ${TASK_PRIORITY[task.priority].label}`} aria-label={`Priorité ${TASK_PRIORITY[task.priority].label}`} />
          {showDate && task.due_date ? formatDate(task.due_date, "d MMM") : null}
          {task.due_time ? ` ${formatTime(task.due_time)}` : showDate ? "" : "—"}
        </span>
      </button>
    </div>
  );
}
