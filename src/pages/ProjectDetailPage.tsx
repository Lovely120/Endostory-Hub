import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Archive, ArchiveRestore, CalendarDays, CheckCircle2, FolderLock, History, MoreHorizontal, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import type { CalendarEvent, Project } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { PROJECT_RELATED, useActivity, useAppMutation, useEvents, useProject, useTasks } from "@/hooks/useData";
import { deleteProject, setArchived } from "@/services/projects";
import { formatDate, fromNow, fullName } from "@/utils/format";
import { EVENT_TYPES } from "@/utils/labels";
import { computeTaskProgress, isOpen, isOverdue } from "@/utils/stats";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge, ProgressBar, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/display";
import { Input } from "@/components/ui/form-controls";
import { ConfirmDialog, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/overlays";
import { EmptyState, ProjectStatusBadge, UserAvatar } from "@/components/common";
import { ProjectFormDialog } from "@/components/projects/ProjectFormDialog";
import { ProjectInitial, projectLead } from "@/components/projects/ProjectCard";
import { TaskBoard } from "@/components/tasks/TaskBoard";
import { EventDetailDialog, EventFormDialog } from "@/components/events/EventDialogs";
import { DocumentsPanel } from "@/components/documents/DocumentsPanel";
import { ProjectKpiPanel } from "@/components/kpi/ProjectKpiPanel";

const ACTION_LABELS: Record<string, string> = {
  created: "a créé",
  updated: "a modifié",
  deleted: "a supprimé",
  completed: "a terminé",
  status_changed: "a changé le statut de",
  progress_changed: "a mis à jour l'avancement de",
  uploaded: "a importé",
  member_added: "a ajouté au projet",
  member_removed: "a retiré du projet",
};
const ENTITY_LABELS: Record<string, string> = { project: "le projet", task: "la tâche", event: "l'événement", document: "le document", member: "", kpi: "le KPI" };

function ActivityList({ projectId, limit }: { projectId: string; limit: number }) {
  const { data = [], isLoading } = useActivity(projectId, limit);
  if (isLoading) return <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>;
  if (!data.length) return <p className="text-sm text-muted-foreground">Aucune activité enregistrée.</p>;
  return (
    <ol className="relative space-y-4 border-l pl-5">
      {data.map((a) => (
        <li key={a.id} className="relative text-sm">
          <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full bg-brand-mauve ring-4 ring-card" aria-hidden />
          <span className="font-medium">{a.actor ? fullName(a.actor) : "Système"}</span>{" "}
          <span className="text-muted-foreground">{ACTION_LABELS[a.action] ?? a.action} {ENTITY_LABELS[a.entity_type] ?? ""}</span>{" "}
          <span className="font-medium">{a.summary}</span>
          <div className="text-xs text-muted-foreground">{fromNow(a.created_at)}</div>
        </li>
      ))}
    </ol>
  );
}

function Roadmap({ projectId }: { projectId: string }) {
  const { data: tasks = [] } = useTasks(projectId);
  const { data: events = [] } = useEvents(projectId);
  const items = useMemo(() => {
    const list = [
      ...tasks.filter((t) => t.due_date && t.status !== "cancelled").map((t) => ({ id: t.id, date: t.due_date!, title: t.title, kind: "Tâche", done: t.status === "done", late: isOverdue(t), color: "#B72AAC" })),
      ...events
        .filter((e) => ["deadline", "defense", "event", "workshop", "training"].includes(e.type))
        .map((e) => ({ id: e.id, date: e.start_at.slice(0, 10), title: e.title, kind: EVENT_TYPES[e.type].label, done: new Date(e.start_at) < new Date(), late: false, color: EVENT_TYPES[e.type].color })),
    ].sort((a, b) => a.date.localeCompare(b.date));
    const byMonth = new Map<string, typeof list>();
    for (const i of list) byMonth.set(i.date.slice(0, 7), [...(byMonth.get(i.date.slice(0, 7)) ?? []), i]);
    return [...byMonth.entries()];
  }, [tasks, events]);

  if (!items.length) {
    return <EmptyState icon={CalendarDays} title="Roadmap vide" description="Ajoutez des échéances aux tâches ou des jalons (échéance, soutenance, atelier…) au calendrier pour construire la roadmap." />;
  }
  return (
    <div className="space-y-6">
      {items.map(([month, list]) => (
        <section key={month} className="card-surface p-5">
          <h3 className="mb-4 font-display text-lg font-semibold capitalize">{formatDate(`${month}-01`, "MMMM yyyy")}</h3>
          <ol className="relative space-y-3 border-l-2 border-brand-rose/40 pl-6">
            {list.map((i) => (
              <li key={i.kind + i.id} className="relative">
                <span className="absolute -left-[33px] top-1 flex size-4 items-center justify-center rounded-full ring-4 ring-card" style={{ background: i.color }} aria-hidden>
                  {i.done && <CheckCircle2 className="size-3 text-white" />}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={i.done ? "text-muted-foreground line-through" : "font-medium"}>{i.title}</span>
                  <Badge className="bg-muted text-muted-foreground">{i.kind}</Badge>
                  {i.late && <Badge className="bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">En retard</Badge>}
                </div>
                <div className="text-xs text-muted-foreground">{formatDate(i.date, "EEEE d MMMM")}</div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function ProjectEvents({ projectId }: { projectId: string }) {
  const { data: events = [], isLoading } = useEvents(projectId);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [selected, setSelected] = useState<CalendarEvent | null>(null);
  const now = new Date();
  const upcoming = events.filter((e) => new Date(e.start_at) >= now);
  const past = events.filter((e) => new Date(e.start_at) < now).reverse();

  const Row = ({ e }: { e: CalendarEvent }) => (
    <button onClick={() => setSelected(e)} className="flex w-full items-center gap-4 rounded-2xl p-3 text-left transition hover:bg-accent/50">
      <span className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-brand-rose/20 py-1.5 text-brand-violet dark:text-brand-rose">
        <span className="text-[10px] font-semibold uppercase">{formatDate(e.start_at, "MMM")}</span>
        <span className="font-display text-lg font-bold leading-none">{formatDate(e.start_at, "d")}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{e.title}</span>
        <span className="text-xs text-muted-foreground">{formatDate(e.start_at, "HH:mm")} · {e.location || "Lieu non précisé"}</span>
      </span>
      <Badge className={EVENT_TYPES[e.type].chip}>{EVENT_TYPES[e.type].label}</Badge>
    </button>
  );

  return (
    <div className="space-y-5">
      <Button onClick={() => setCreating(true)}><Plus /> Nouvel événement</Button>
      {isLoading ? (
        <Skeleton className="h-40" />
      ) : !events.length ? (
        <EmptyState icon={CalendarDays} title="Aucun événement" description="Planifiez réunions, ateliers et soutenances du projet." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card><CardHeader title="À venir" /><CardContent className="space-y-1">{upcoming.length ? upcoming.map((e) => <Row key={e.id} e={e} />) : <p className="text-sm text-muted-foreground">Rien de prévu.</p>}</CardContent></Card>
          <Card><CardHeader title="Passés" /><CardContent className="space-y-1">{past.length ? past.slice(0, 10).map((e) => <Row key={e.id} e={e} />) : <p className="text-sm text-muted-foreground">Aucun.</p>}</CardContent></Card>
        </div>
      )}
      <EventFormDialog open={creating || !!editing} onOpenChange={(o) => { if (!o) { setCreating(false); setEditing(null); } }} event={editing} />
      <EventDetailDialog event={selected} onOpenChange={(o) => !o && setSelected(null)} onEdit={(e) => { setSelected(null); setEditing(e); }} />
    </div>
  );
}

function Overview({ project, onEdit, canManage }: { project: Project; onEdit: () => void; canManage: boolean }) {
  const { data: tasks = [] } = useTasks(project.id);
  const { data: events = [] } = useEvents(project.id);
  const lead = projectLead(project);
  const members = project.members?.filter((m) => m.project_role === "member") ?? [];
  const computed = computeTaskProgress(tasks);
  const open = tasks.filter(isOpen);
  const nextDeadlines = open.filter((t) => t.due_date).sort((a, b) => a.due_date!.localeCompare(b.due_date!)).slice(0, 4);
  const nextEvents = events.filter((e) => new Date(e.start_at) >= new Date()).slice(0, 3);

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <Card>
          <CardHeader title="Description" action={canManage && <Button variant="ghost" size="sm" onClick={onEdit}><Pencil /> Modifier</Button>} />
          <CardContent className="space-y-5">
            <p className="whitespace-pre-line text-sm leading-relaxed">{project.description || "Aucune description."}</p>
            <div>
              <h3 className="mb-2 font-display font-semibold">Objectifs</h3>
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{project.objectives || "Objectifs non renseignés."}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Avancement" subtitle={project.progress_mode === "auto" ? "Mode automatique : % de tâches terminées (hors annulées)" : `Mode manuel · calcul automatique indicatif : ${computed}%`} />
          <CardContent>
            <div className="mb-2 flex items-end justify-between">
              <span className="font-display text-4xl font-bold">{project.progress}%</span>
              <Badge className="bg-muted text-muted-foreground">{project.progress_mode === "auto" ? "Calculé" : "Manuel"}</Badge>
            </div>
            <ProgressBar value={project.progress} />
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: "Tâches", value: tasks.filter((t) => t.status !== "cancelled").length },
                { label: "Ouvertes", value: open.length },
                { label: "Terminées", value: tasks.filter((t) => t.status === "done").length },
                { label: "En retard", value: tasks.filter((t) => isOverdue(t)).length },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl bg-muted/60 p-4">
                  <div className="font-display text-2xl font-bold">{s.value}</div>
                  <div className="text-xs text-muted-foreground">{s.label}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Dernières activités" />
          <CardContent><ActivityList projectId={project.id} limit={8} /></CardContent>
        </Card>
      </div>
      <div className="space-y-6">
        <Card>
          <CardHeader title="Équipe projet" />
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              {lead ? <UserAvatar profile={lead} className="size-11" /> : <span className="flex size-11 items-center justify-center rounded-full border border-dashed"><UserRound className="size-5 text-muted-foreground" /></span>}
              <div>
                <div className="font-medium">{lead ? fullName(lead) : "Non attribué"}</div>
                <div className="text-xs text-muted-foreground">Chef de projet</div>
              </div>
            </div>
            {members.map((m) => (
              <div key={m.id} className="flex items-center gap-3">
                <UserAvatar profile={m.profile} className="size-9" />
                <span className="text-sm">{fullName(m.profile)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Échéances" />
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Début</span><span>{formatDate(project.start_date)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Fin prévue</span><span>{formatDate(project.end_date)}</span></div>
            <div className="border-t pt-3">
              {!nextDeadlines.length && !nextEvents.length && <p className="text-muted-foreground">Aucune échéance à venir.</p>}
              {nextDeadlines.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 py-1">
                  <span className="truncate">{t.title}</span>
                  <Badge className={isOverdue(t) ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" : "bg-muted text-muted-foreground"}>{formatDate(t.due_date, "d MMM")}</Badge>
                </div>
              ))}
              {nextEvents.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-2 py-1">
                  <span className="truncate">{e.title}</span>
                  <Badge className={EVENT_TYPES[e.type].chip}>{formatDate(e.start_at, "d MMM")}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Informations" />
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Catégorie</span><span className="text-right">{project.category || "—"}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Créé le</span><span>{formatDate(project.created_at)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Mis à jour</span><span>{fromNow(project.updated_at)}</span></div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isFacilitator, memberships } = useAuth();
  const { data: project, isLoading } = useProject(id);
  const [editing, setEditing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteText, setDeleteText] = useState("");

  const archive = useAppMutation((archived: boolean) => setArchived(project!.id, archived), {
    success: (_, archived) => (archived ? "Projet archivé" : "Projet réactivé"),
    invalidate: PROJECT_RELATED,
    onSuccess: () => setConfirmArchive(false),
  });
  const remove = useAppMutation(() => deleteProject(project!.id), {
    success: "Projet supprimé",
    invalidate: PROJECT_RELATED,
    onSuccess: () => navigate("/projects", { replace: true }),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32" />
        <Skeleton className="h-12 w-[520px] max-w-full" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  // RLS renvoie null si le projet n'existe pas OU si l'utilisateur n'y a pas accès (URL modifiée).
  if (!project) {
    return <EmptyState icon={FolderLock} title="Projet introuvable ou accès refusé" description="Ce projet n'existe pas, ou vous n'êtes pas autorisé·e à le consulter." />;
  }

  const canManage = isFacilitator || memberships.some((m) => m.project_id === project.id && m.project_role === "lead");

  return (
    <>
      <div className="card-surface mb-6 flex flex-col gap-5 p-6 md:flex-row md:items-center">
        <ProjectInitial project={project} className="size-16 text-xl" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-extrabold tracking-tight">{project.name}</h1>
            <ProjectStatusBadge status={project.status} />
            {project.archived_at && <Badge className="bg-muted text-muted-foreground"><Archive className="size-3" /> Archivé</Badge>}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{project.category}</p>
        </div>
        <div className="flex items-center gap-4 md:w-72">
          <div className="flex-1">
            <div className="mb-1.5 flex justify-between text-sm"><span className="text-muted-foreground">Avancement</span><span className="font-display font-bold">{project.progress}%</span></div>
            <ProgressBar value={project.progress} />
          </div>
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Modifier</Button>
            {isFacilitator && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="Plus d'actions"><MoreHorizontal /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setConfirmArchive(true)}>
                    {project.archived_at ? <><ArchiveRestore /> Réactiver</> : <><Archive /> Archiver</>}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={() => setConfirmDelete(true)}><Trash2 /> Supprimer</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}
      </div>

      <Tabs defaultValue="overview">
        <TabsList aria-label="Sections du projet">
          <TabsTrigger value="overview">Vue d'ensemble</TabsTrigger>
          <TabsTrigger value="tasks">Tâches</TabsTrigger>
          <TabsTrigger value="roadmap">Roadmap</TabsTrigger>
          <TabsTrigger value="events">Événements</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="kpi">KPI</TabsTrigger>
          <TabsTrigger value="history"><History /> Historique</TabsTrigger>
        </TabsList>
        <TabsContent value="overview"><Overview project={project} canManage={canManage} onEdit={() => setEditing(true)} /></TabsContent>
        <TabsContent value="tasks"><TaskBoard projectId={project.id} /></TabsContent>
        <TabsContent value="roadmap"><Roadmap projectId={project.id} /></TabsContent>
        <TabsContent value="events"><ProjectEvents projectId={project.id} /></TabsContent>
        <TabsContent value="documents"><DocumentsPanel projectId={project.id} /></TabsContent>
        <TabsContent value="kpi"><ProjectKpiPanel project={project} /></TabsContent>
        <TabsContent value="history">
          <Card><CardHeader title="Historique" subtitle="Journal d'activité du projet" /><CardContent><ActivityList projectId={project.id} limit={100} /></CardContent></Card>
        </TabsContent>
      </Tabs>

      <ProjectFormDialog open={editing} onOpenChange={setEditing} project={project} />
      <ConfirmDialog
        open={confirmArchive}
        onOpenChange={setConfirmArchive}
        title={project.archived_at ? "Réactiver ce projet ?" : "Archiver ce projet ?"}
        description={project.archived_at ? "Le projet réapparaîtra dans les listes et statistiques." : "Le projet sera masqué des listes et statistiques. Ses données sont conservées et le chef de projet pourra être réaffecté."}
        confirmLabel={project.archived_at ? "Réactiver" : "Archiver"}
        destructive={false}
        loading={archive.isPending}
        onConfirm={() => archive.mutate(!project.archived_at)}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={(o) => { setConfirmDelete(o); setDeleteText(""); }}
        title="Supprimer définitivement ce projet ?"
        description={
          <span className="block space-y-3">
            <span className="block">Toutes ses tâches, événements, documents, KPI et son historique seront supprimés. Cette action est irréversible.</span>
            <span className="block">Tapez <strong>{project.name}</strong> pour confirmer :</span>
            <Input value={deleteText} onChange={(e) => setDeleteText(e.target.value)} aria-label="Nom du projet pour confirmer" />
          </span>
        }
        confirmLabel="Supprimer"
        loading={remove.isPending}
        onConfirm={() => deleteText === project.name && remove.mutate(undefined)}
      />
    </>
  );
}
