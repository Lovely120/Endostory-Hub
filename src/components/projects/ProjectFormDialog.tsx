import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { Project, ProjectStatus } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { PROJECT_RELATED, useAppMutation, useProfiles, useProjects } from "@/hooks/useData";
import { createProject, setProjectLead, updateProject, type ProjectInput } from "@/services/projects";
import { fullName, slugify } from "@/utils/format";
import { PROJECT_STATUS } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Switch, Textarea } from "@/components/ui/form-controls";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/overlays";
import { projectLead } from "./ProjectCard";

const schema = z
  .object({
    name: z.string().trim().min(2, "2 caractères minimum").max(120),
    description: z.string().max(4000),
    category: z.string().trim().max(120),
    objectives: z.string().max(4000),
    start_date: z.string(),
    end_date: z.string(),
    status: z.enum(["to_initialize", "in_progress", "ahead", "at_risk", "late", "done"]),
    progress_mode: z.enum(["auto", "manual"]),
    progress: z.number().int().min(0).max(100),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    lead_id: z.string(),
  })
  .refine((v) => !v.start_date || !v.end_date || v.end_date >= v.start_date, {
    message: "La date de fin doit suivre la date de début",
    path: ["end_date"],
  });
type Values = z.infer<typeof schema>;

export function ProjectFormDialog({
  open,
  onOpenChange,
  project,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: Project | null;
}) {
  const { isFacilitator } = useAuth();
  const navigate = useNavigate();
  const { data: profiles = [] } = useProfiles();
  const { data: projects = [] } = useProjects();
  const editing = !!project;

  const { register, handleSubmit, reset, control, watch, formState } = useForm<Values>({
    resolver: zodResolver(schema),
  });

  useEffect(() => {
    if (!open) return;
    reset({
      name: project?.name ?? "",
      description: project?.description ?? "",
      category: project?.category ?? "",
      objectives: project?.objectives ?? "",
      start_date: project?.start_date ?? "",
      end_date: project?.end_date ?? "",
      status: project?.status ?? "to_initialize",
      progress_mode: project?.progress_mode ?? "auto",
      progress: project?.progress ?? 0,
      color: project?.color ?? "#56007D",
      lead_id: (project && projectLead(project)?.id) ?? "",
    });
  }, [open, project, reset]);

  // Un chef de projet ne peut mener qu'un projet actif : on ne propose que les disponibles.
  const busyLeads = new Set(
    projects
      .filter((p) => p.id !== project?.id && !p.archived_at)
      .flatMap((p) => p.members?.filter((m) => m.project_role === "lead").map((m) => m.user_id) ?? []),
  );
  const leadOptions = profiles.filter((p) => p.role === "project_lead" && p.is_active && !busyLeads.has(p.id));
  const mode = watch("progress_mode");

  const mutation = useAppMutation(
    async (values: Values) => {
      const input: ProjectInput = {
        name: values.name,
        slug: project?.slug ?? `${slugify(values.name) || "projet"}-${Math.random().toString(36).slice(2, 6)}`,
        description: values.description,
        category: values.category,
        objectives: values.objectives,
        status: values.status as ProjectStatus,
        progress_mode: values.progress_mode,
        progress: values.progress,
        start_date: values.start_date || null,
        end_date: values.end_date || null,
        color: values.color,
      };
      if (!editing) return createProject(input, values.lead_id || null);
      // Le chef de projet ne transmet que les champs autorisés (la base revérifie).
      const patch: Partial<ProjectInput> = isFacilitator
        ? input
        : { description: input.description, objectives: input.objectives, status: input.status, progress_mode: input.progress_mode, progress: input.progress };
      if (patch.progress_mode === "auto") delete patch.progress;
      delete patch.slug;
      const updated = await updateProject(project.id, patch);
      const currentLead = projectLead(project)?.id ?? "";
      if (isFacilitator && values.lead_id !== currentLead) await setProjectLead(project.id, values.lead_id || null);
      return updated;
    },
    {
      success: editing ? "Projet mis à jour" : "Projet créé",
      invalidate: PROJECT_RELATED,
      onSuccess: (p) => {
        onOpenChange(false);
        if (!editing && p) navigate(`/projects/${p.id}`);
      },
    },
  );

  const readOnlyForLead = !isFacilitator;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader
          title={editing ? `Modifier ${project.name}` : "Nouveau projet"}
          description={readOnlyForLead ? "En tant que chef de projet, vous pouvez modifier la description, les objectifs, le statut et l'avancement." : undefined}
        />
        <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="grid gap-5 sm:grid-cols-2" noValidate>
          <Field label="Nom" htmlFor="p-name" error={formState.errors.name?.message} className="sm:col-span-2">
            <Input id="p-name" disabled={readOnlyForLead} {...register("name")} />
          </Field>
          <Field label="Catégorie" htmlFor="p-cat">
            <Input id="p-cat" disabled={readOnlyForLead} placeholder="Ex. Santé digitale" {...register("category")} />
          </Field>
          <Field label="Statut" htmlFor="p-status">
            <NativeSelect id="p-status" {...register("status")}>
              {Object.entries(PROJECT_STATUS).map(([k, s]) => (
                <option key={k} value={k}>{s.label}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Description" htmlFor="p-desc" className="sm:col-span-2">
            <Textarea id="p-desc" rows={3} {...register("description")} />
          </Field>
          <Field label="Objectifs" htmlFor="p-obj" className="sm:col-span-2">
            <Textarea id="p-obj" rows={3} {...register("objectives")} />
          </Field>
          <Field label="Date de début" htmlFor="p-start">
            <Input id="p-start" type="date" disabled={readOnlyForLead} {...register("start_date")} />
          </Field>
          <Field label="Date de fin prévue" htmlFor="p-end" error={formState.errors.end_date?.message}>
            <Input id="p-end" type="date" disabled={readOnlyForLead} {...register("end_date")} />
          </Field>
          {isFacilitator && (
            <Field label="Chef de projet" htmlFor="p-lead" hint={!leadOptions.length ? "Invitez un chef de projet depuis la page Équipe." : undefined}>
              <NativeSelect id="p-lead" {...register("lead_id")}>
                <option value="">Non attribué</option>
                {project && projectLead(project) && (
                  <option value={projectLead(project)!.id}>{fullName(projectLead(project))}</option>
                )}
                {leadOptions
                  .filter((p) => p.id !== (project && projectLead(project)?.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>{fullName(p)}</option>
                  ))}
              </NativeSelect>
            </Field>
          )}
          {isFacilitator && (
            <Field label="Couleur" htmlFor="p-color">
              <Input id="p-color" type="color" className="h-11 cursor-pointer p-1.5" {...register("color")} />
            </Field>
          )}
          <div className="rounded-2xl border p-4 sm:col-span-2">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium">Progression calculée automatiquement</div>
                <div className="text-xs text-muted-foreground">
                  % de tâches terminées (les tâches annulées ne sont pas comptées).
                </div>
              </div>
              <Controller
                control={control}
                name="progress_mode"
                render={({ field }) => (
                  <Switch
                    checked={field.value === "auto"}
                    onCheckedChange={(c) => field.onChange(c ? "auto" : "manual")}
                    aria-label="Progression automatique"
                  />
                )}
              />
            </div>
            {mode === "manual" && (
              <Field label="Avancement manuel (%)" htmlFor="p-progress" className="mt-4" error={formState.errors.progress?.message}>
                <Input id="p-progress" type="number" min={0} max={100} {...register("progress", { valueAsNumber: true })} />
              </Field>
            )}
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" loading={mutation.isPending}>{editing ? "Enregistrer" : "Créer le projet"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
