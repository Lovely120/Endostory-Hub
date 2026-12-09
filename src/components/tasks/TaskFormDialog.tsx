import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Trash2 } from "lucide-react";
import type { Task } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { TASK_RELATED, useAppMutation, useProfiles, useProjects } from "@/hooks/useData";
import { createTask, deleteTask, updateTask, type TaskInput } from "@/services/tasks";
import { fullName } from "@/utils/format";
import { TASK_PRIORITY, TASK_STATUS } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { ConfirmDialog, Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/overlays";

const schema = z
  .object({
    title: z.string().trim().min(1, "Le titre est requis").max(200),
    description: z.string().max(4000),
    project_id: z.string(),
    assigned_to: z.string(),
    priority: z.enum(["low", "normal", "high", "urgent"]),
    status: z.enum(["todo", "in_progress", "waiting", "done", "cancelled"]),
    start_date: z.string(),
    due_date: z.string(),
    due_time: z.string(),
    time_spent_hours: z.number().min(0).max(9999),
  })
  .refine((v) => !v.start_date || !v.due_date || v.due_date >= v.start_date, {
    message: "L'échéance doit suivre la date de début",
    path: ["due_date"],
  });
type Values = z.infer<typeof schema>;

export interface TaskDefaults {
  project_id?: string | null;
  due_date?: string;
  title?: string;
  description?: string;
  priority?: Task["priority"];
}

export function TaskFormDialog({
  open,
  onOpenChange,
  task,
  defaults,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task | null;
  defaults?: TaskDefaults;
}) {
  const { isFacilitator, leadProjectId } = useAuth();
  const { data: projects = [] } = useProjects();
  const { data: profiles = [] } = useProfiles();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editing = !!task;

  const { register, handleSubmit, reset, watch, formState } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    reset({
      title: task?.title ?? defaults?.title ?? "",
      description: task?.description ?? defaults?.description ?? "",
      project_id: task?.project_id ?? defaults?.project_id ?? (isFacilitator ? "" : leadProjectId ?? ""),
      assigned_to: task?.assigned_to ?? "",
      priority: task?.priority ?? defaults?.priority ?? "normal",
      status: task?.status ?? "todo",
      start_date: task?.start_date ?? "",
      due_date: task?.due_date ?? defaults?.due_date ?? "",
      due_time: task?.due_time?.slice(0, 5) ?? "",
      time_spent_hours: Number(task?.time_spent_hours ?? 0),
    });
  }, [open, task, defaults, reset, isFacilitator, leadProjectId]);

  const projectId = watch("project_id");
  // Responsables possibles : membres du projet + facilitateurs (règle revérifiée par la base).
  const assignees = useMemo(() => {
    const project = projects.find((p) => p.id === projectId);
    const memberIds = new Set(project?.members?.map((m) => m.user_id) ?? []);
    return profiles.filter((p) => p.is_active && (p.role === "facilitator" || memberIds.has(p.id)));
  }, [projects, profiles, projectId]);

  const save = useAppMutation(
    (v: Values) => {
      const input: TaskInput = {
        title: v.title,
        description: v.description,
        project_id: v.project_id || null,
        assigned_to: v.assigned_to || null,
        priority: v.priority,
        status: v.status,
        start_date: v.start_date || null,
        due_date: v.due_date || null,
        due_time: v.due_time || null,
        time_spent_hours: Number.isFinite(v.time_spent_hours) ? v.time_spent_hours : 0,
      };
      return editing ? updateTask(task.id, input) : createTask(input);
    },
    { success: editing ? "Tâche mise à jour" : "Tâche créée", invalidate: TASK_RELATED, onSuccess: () => onOpenChange(false) },
  );

  const remove = useAppMutation(() => deleteTask(task!.id), {
    success: "Tâche supprimée",
    invalidate: TASK_RELATED,
    onSuccess: () => {
      setConfirmDelete(false);
      onOpenChange(false);
    },
  });

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size="lg">
          <DialogHeader title={editing ? "Modifier la tâche" : "Nouvelle tâche"} />
          <form onSubmit={handleSubmit((v) => save.mutate(v))} className="grid gap-5 sm:grid-cols-2" noValidate>
            <Field label="Titre" htmlFor="t-title" error={formState.errors.title?.message} className="sm:col-span-2">
              <Input id="t-title" autoFocus aria-invalid={!!formState.errors.title} {...register("title")} />
            </Field>
            <Field label="Description" htmlFor="t-desc" className="sm:col-span-2">
              <Textarea id="t-desc" rows={3} {...register("description")} />
            </Field>
            <Field label="Projet" htmlFor="t-project">
              <NativeSelect id="t-project" {...register("project_id")}>
                {isFacilitator && <option value="">EndoStory (général)</option>}
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Responsable" htmlFor="t-assignee">
              <NativeSelect id="t-assignee" {...register("assigned_to")}>
                <option value="">Non assignée</option>
                {assignees.map((p) => (
                  <option key={p.id} value={p.id}>{fullName(p)}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Priorité" htmlFor="t-priority">
              <NativeSelect id="t-priority" {...register("priority")}>
                {Object.entries(TASK_PRIORITY).map(([k, p]) => (
                  <option key={k} value={k}>{p.label}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Statut" htmlFor="t-status">
              <NativeSelect id="t-status" {...register("status")}>
                {Object.entries(TASK_STATUS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Date de début" htmlFor="t-start">
              <Input id="t-start" type="date" {...register("start_date")} />
            </Field>
            <Field label="Échéance" htmlFor="t-due" error={formState.errors.due_date?.message}>
              <Input id="t-due" type="date" {...register("due_date")} />
            </Field>
            <Field label="Heure" htmlFor="t-time">
              <Input id="t-time" type="time" {...register("due_time")} />
            </Field>
            <Field label="Temps passé (heures)" htmlFor="t-hours">
              <Input id="t-hours" type="number" min={0} step={0.25} {...register("time_spent_hours", { valueAsNumber: true })} />
            </Field>
            <DialogFooter className="sm:col-span-2 sm:justify-between">
              {editing ? (
                <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
                  <Trash2 /> Supprimer
                </Button>
              ) : (
                <span />
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
                <Button type="submit" loading={save.isPending}>{editing ? "Enregistrer" : "Créer la tâche"}</Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Supprimer cette tâche ?"
        description={`« ${task?.title ?? ""} » sera définitivement supprimée.`}
        confirmLabel="Supprimer"
        loading={remove.isPending}
        onConfirm={() => remove.mutate(undefined)}
      />
    </>
  );
}
