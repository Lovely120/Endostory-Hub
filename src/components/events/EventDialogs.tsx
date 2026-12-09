import { useEffect, useState } from "react";
import { format } from "date-fns";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CalendarDays, Clock, FolderKanban, Link2, MapPin, Pencil, Trash2, User } from "lucide-react";
import type { CalendarEvent, EventType } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { EVENT_RELATED, useAppMutation, useProjects } from "@/hooks/useData";
import { createEvent, deleteEvent, updateEvent } from "@/services/events";
import { formatDate, fullName, toDate } from "@/utils/format";
import { EVENT_TYPES } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/display";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/form-controls";
import { ConfirmDialog, Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/overlays";

const schema = z
  .object({
    title: z.string().trim().min(1, "Le titre est requis").max(200),
    description: z.string().max(4000),
    project_id: z.string(),
    type: z.enum(["meeting", "workshop", "training", "deadline", "event", "defense", "other"]),
    date: z.string().min(1, "La date est requise"),
    start_time: z.string().min(1, "Heure de début requise"),
    end_time: z.string(),
    location: z.string().max(500),
  })
  .refine((v) => !v.end_time || v.end_time > v.start_time, { message: "L'heure de fin doit suivre le début", path: ["end_time"] });
type Values = z.infer<typeof schema>;

export function EventFormDialog({
  open,
  onOpenChange,
  event,
  defaultDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event?: CalendarEvent | null;
  defaultDate?: Date;
}) {
  const { isFacilitator, leadProjectId } = useAuth();
  const { data: projects = [] } = useProjects();
  const editing = !!event;
  const { register, handleSubmit, reset, formState } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    const start = toDate(event?.start_at) ?? defaultDate ?? new Date();
    const end = toDate(event?.end_at);
    reset({
      title: event?.title ?? "",
      description: event?.description ?? "",
      project_id: event?.project_id ?? (isFacilitator ? "" : leadProjectId ?? ""),
      type: event?.type ?? "meeting",
      date: format(start, "yyyy-MM-dd"),
      start_time: event ? format(start, "HH:mm") : "09:00",
      end_time: end ? format(end, "HH:mm") : event ? "" : "10:00",
      location: event?.location ?? "",
    });
  }, [open, event, defaultDate, reset, isFacilitator, leadProjectId]);

  const save = useAppMutation(
    (v: Values) => {
      const input = {
        title: v.title,
        description: v.description,
        project_id: v.project_id || null,
        type: v.type as EventType,
        start_at: new Date(`${v.date}T${v.start_time}`).toISOString(),
        end_at: v.end_time ? new Date(`${v.date}T${v.end_time}`).toISOString() : null,
        location: v.location || null,
      };
      return editing ? updateEvent(event.id, input) : createEvent(input);
    },
    { success: editing ? "Événement mis à jour" : "Événement créé", invalidate: EVENT_RELATED, onSuccess: () => onOpenChange(false) },
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader title={editing ? "Modifier l'événement" : "Nouvel événement"} />
        <form onSubmit={handleSubmit((v) => save.mutate(v))} className="grid gap-5 sm:grid-cols-2" noValidate>
          <Field label="Titre" htmlFor="e-title" error={formState.errors.title?.message} className="sm:col-span-2">
            <Input id="e-title" autoFocus {...register("title")} />
          </Field>
          <Field label="Type" htmlFor="e-type">
            <NativeSelect id="e-type" {...register("type")}>
              {Object.entries(EVENT_TYPES).map(([k, t]) => (
                <option key={k} value={k}>{t.label}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Projet" htmlFor="e-project">
            <NativeSelect id="e-project" {...register("project_id")}>
              {isFacilitator && <option value="">EndoStory (général)</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Date" htmlFor="e-date" error={formState.errors.date?.message}>
            <Input id="e-date" type="date" {...register("date")} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Début" htmlFor="e-start" error={formState.errors.start_time?.message}>
              <Input id="e-start" type="time" {...register("start_time")} />
            </Field>
            <Field label="Fin" htmlFor="e-end" error={formState.errors.end_time?.message}>
              <Input id="e-end" type="time" {...register("end_time")} />
            </Field>
          </div>
          <Field label="Lieu ou lien de visioconférence" htmlFor="e-location" className="sm:col-span-2">
            <Input id="e-location" placeholder="Salle B12 ou https://meet…" {...register("location")} />
          </Field>
          <Field label="Description" htmlFor="e-desc" className="sm:col-span-2">
            <Textarea id="e-desc" rows={3} {...register("description")} />
          </Field>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" loading={save.isPending}>{editing ? "Enregistrer" : "Créer l'événement"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EventDetailDialog({
  event,
  onOpenChange,
  onEdit,
}: {
  event: CalendarEvent | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (e: CalendarEvent) => void;
}) {
  const { profile, isFacilitator, memberships } = useAuth();
  const [confirm, setConfirm] = useState(false);
  const remove = useAppMutation(() => deleteEvent(event!.id), {
    success: "Événement supprimé",
    invalidate: EVENT_RELATED,
    onSuccess: () => {
      setConfirm(false);
      onOpenChange(false);
    },
  });
  if (!event) return null;

  const isLead = memberships.some((m) => m.project_id === event.project_id && m.project_role === "lead");
  const canEdit = isFacilitator || event.created_by === profile?.id || isLead;
  const isUrl = !!event.location && /^https?:\/\//i.test(event.location);
  const type = EVENT_TYPES[event.type];

  return (
    <>
      <Dialog open={!!event} onOpenChange={onOpenChange}>
        <DialogContent>
          <div className="space-y-2 pr-8">
            <Badge className={type.chip}>{type.label}</Badge>
            <DialogHeader title={event.title} />
          </div>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center gap-3">
              <CalendarDays className="size-4 text-brand-mauve" aria-hidden />
              <dt className="sr-only">Date</dt>
              <dd className="capitalize">{formatDate(event.start_at, "EEEE d MMMM yyyy")}</dd>
            </div>
            <div className="flex items-center gap-3">
              <Clock className="size-4 text-brand-mauve" aria-hidden />
              <dt className="sr-only">Horaire</dt>
              <dd>
                {formatDate(event.start_at, "HH:mm")}
                {event.end_at ? ` – ${formatDate(event.end_at, "HH:mm")}` : ""}
              </dd>
            </div>
            <div className="flex items-center gap-3">
              <FolderKanban className="size-4 text-brand-mauve" aria-hidden />
              <dt className="sr-only">Projet</dt>
              <dd>{event.project?.name ?? "EndoStory (général)"}</dd>
            </div>
            {event.location && (
              <div className="flex items-center gap-3">
                {isUrl ? <Link2 className="size-4 text-brand-mauve" aria-hidden /> : <MapPin className="size-4 text-brand-mauve" aria-hidden />}
                <dt className="sr-only">Lieu</dt>
                <dd className="min-w-0 truncate">
                  {isUrl ? (
                    <a href={event.location} target="_blank" rel="noopener noreferrer" className="text-brand-mauve underline">
                      Rejoindre la visioconférence
                    </a>
                  ) : (
                    event.location
                  )}
                </dd>
              </div>
            )}
            <div className="flex items-center gap-3">
              <User className="size-4 text-brand-mauve" aria-hidden />
              <dt className="sr-only">Organisateur</dt>
              <dd>Organisé par {event.organizer ? fullName(event.organizer) : "—"}</dd>
            </div>
          </dl>
          {event.description && <p className="whitespace-pre-line rounded-2xl bg-muted/60 p-4 text-sm">{event.description}</p>}
          {canEdit && (
            <DialogFooter>
              <Button variant="ghost" className="text-destructive" onClick={() => setConfirm(true)}>
                <Trash2 /> Supprimer
              </Button>
              <Button variant="outline" onClick={() => onEdit(event)}>
                <Pencil /> Modifier
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Supprimer cet événement ?"
        description={`« ${event.title} » sera retiré du calendrier.`}
        confirmLabel="Supprimer"
        loading={remove.isPending}
        onConfirm={() => remove.mutate(undefined)}
      />
    </>
  );
}
