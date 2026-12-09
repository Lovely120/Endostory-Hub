import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlarmClock, CheckCircle2, Clock3, FileText, FolderKanban, FolderX, ListChecks, ListTodo, Plus, Target, Timer, Trophy, Video } from "lucide-react";
import type { Task } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { useDocuments, useEvents, useKpis, useNotifications, useProfiles, useProject, useProjects, useSnapshots, useTasks } from "@/hooks/useData";
import { computeDashboardStats, isOpen, isOverdue, monthlyAverageProgress } from "@/utils/stats";
import { formatBytes, formatDate, fromNow } from "@/utils/format";
import { DOCUMENT_TYPES, EVENT_TYPES } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge, ProgressBar, Skeleton } from "@/components/ui/display";
import { EmptyState, ErrorState, ProjectStatusBadge, StatCard } from "@/components/common";
import { AssistantCard, ProgressChart, ProjectsOverview, SmartTodo, StatusDonut, TeamLoad, UpcomingDeadlines } from "@/components/dashboard/Widgets";
import { TaskFormDialog } from "@/components/tasks/TaskFormDialog";
import { ProjectFormDialog } from "@/components/projects/ProjectFormDialog";
import { EventFormDialog } from "@/components/events/EventDialogs";
import { ProjectInitial } from "@/components/projects/ProjectCard";

function Greeting({ subtitle, action }: { subtitle: React.ReactNode; action?: React.ReactNode }) {
  const { profile } = useAuth();
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
          Bonjour {profile?.first_name || ""} <span aria-hidden>👋</span>
        </h1>
        <p className="mt-2 text-lg text-muted-foreground">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <Skeleton className="h-16 w-80" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-[20px]" />)}
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-96 rounded-[20px]" />)}
      </div>
    </div>
  );
}

const FACILITATOR_AI_ACTIONS = [
  { label: "Résumer les projets", prompt: "Résume l'avancement de tous les projets de l'incubateur en quelques points clés." },
  { label: "Générer des tâches", prompt: "Propose des tâches prioritaires pour les projets qui en ont le plus besoin." },
  { label: "Créer une roadmap", prompt: "Génère une roadmap pour le prochain semestre à partir des projets et échéances existants." },
  { label: "Analyser les KPI", prompt: "Analyse les KPI disponibles et signale les données manquantes." },
];

function FacilitatorDashboard() {
  const projectsQ = useProjects();
  const tasksQ = useTasks();
  const eventsQ = useEvents();
  const { data: profiles = [] } = useProfiles();
  const { data: snapshots = [] } = useSnapshots("2000-01-01");
  const { data: notifications = [] } = useNotifications();
  const [taskOpen, setTaskOpen] = useState<Task | null | undefined>(undefined);
  const [newProject, setNewProject] = useState(false);
  const [newEvent, setNewEvent] = useState(false);

  const projects = projectsQ.data ?? [];
  const tasks = tasksQ.data ?? [];
  const events = eventsQ.data ?? [];
  const stats = useMemo(() => computeDashboardStats(projects, tasks, events), [projects, tasks, events]);
  const trend = useMemo(() => monthlyAverageProgress(projects, snapshots), [projects, snapshots]);
  const unread = notifications.filter((n) => !n.is_read).length;

  if (projectsQ.isLoading || tasksQ.isLoading || eventsQ.isLoading) return <DashboardSkeleton />;
  if (projectsQ.error) return <ErrorState error={projectsQ.error} onRetry={() => void projectsQ.refetch()} />;

  return (
    <>
      <Greeting
        subtitle={
          <>
            Voici ce qui se passe aujourd'hui chez <strong className="font-semibold text-foreground">EndoStory</strong>
            {unread > 0 && (
              <>
                {" · "}
                <Link to="/notifications" className="font-medium text-brand-violet hover:underline dark:text-brand-rose">
                  {unread} notification{unread > 1 ? "s" : ""}
                </Link>
              </>
            )}
            .
          </>
        }
        action={
          <Button size="lg" onClick={() => setNewProject(true)}>
            <Plus /> Nouveau projet
          </Button>
        }
      />

      <section aria-label="Indicateurs clés" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard icon={FolderKanban} value={stats.activeProjects} label="Projets actifs" hint={`+${stats.activeProjectsNewThisMonth} ce mois`} tint={0} to="/projects" />
        <StatCard icon={ListTodo} value={stats.tasksToday} label="Tâches du jour" hint={`${stats.tasksTodayOpen} à faire`} tint={1} to="/tasks" />
        <StatCard icon={Video} value={stats.meetingsThisWeek} label="Réunions" hint="Cette semaine" tint={2} to="/calendar" />
        <StatCard icon={AlarmClock} value={stats.upcomingDeadlines} label="Échéances" hint={stats.overdueTasks ? `${stats.overdueTasks} en retard` : "7 prochains jours"} tint={3} to="/tasks" />
        <StatCard icon={Trophy} value={stats.doneProjects} label="Projets terminés" hint="Statut « Terminé »" tint={0} to="/projects" />
        <StatCard icon={Timer} value={`${Math.round(stats.hoursThisMonth)}h`} label="Temps consacré" hint="Tâches terminées ce mois" tint={1} to="/kpi" />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.25fr_1fr_0.85fr]">
        <ProjectsOverview projects={projects} />
        <SmartTodo tasks={tasks} projects={projects} onOpenTask={setTaskOpen} />
        <AssistantCard actions={FACILITATOR_AI_ACTIONS} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr_1fr]">
        <ProgressChart data={trend} />
        <StatusDonut projects={projects} />
        <UpcomingDeadlines tasks={tasks} events={events} onAddEvent={() => setNewEvent(true)} />
      </div>

      <div className="mt-6">
        <TeamLoad profiles={profiles} projects={projects} tasks={tasks} />
      </div>

      <TaskFormDialog open={taskOpen !== undefined} onOpenChange={(o) => !o && setTaskOpen(undefined)} task={taskOpen} />
      <ProjectFormDialog open={newProject} onOpenChange={setNewProject} />
      <EventFormDialog open={newEvent} onOpenChange={setNewEvent} />
    </>
  );
}

const LEAD_AI_ACTIONS = [
  { label: "Résumer mon projet", prompt: "Résume-moi l'avancement de mon projet en 3 points clés." },
  { label: "Générer des tâches", prompt: "Propose les prochaines tâches prioritaires pour mon projet." },
  { label: "Créer une roadmap", prompt: "Génère une roadmap pour mon projet sur les prochains mois." },
  { label: "Identifier les risques", prompt: "Identifie les risques et les tâches en retard de mon projet." },
];

function LeadDashboard() {
  const { leadProjectId } = useAuth();
  const projectQ = useProject(leadProjectId);
  const tasksQ = useTasks(leadProjectId);
  const { data: events = [] } = useEvents(leadProjectId);
  const { data: documents = [] } = useDocuments(leadProjectId);
  const { data: kpis = [] } = useKpis(leadProjectId);
  const [taskOpen, setTaskOpen] = useState<Task | null | undefined>(undefined);
  const [newEvent, setNewEvent] = useState(false);

  if (!leadProjectId) {
    return (
      <>
        <Greeting subtitle="Bienvenue sur EndoStory Hub." />
        <EmptyState icon={FolderX} title="Aucun projet attribué" description="Un facilitateur doit t'associer à un projet. Tu verras ici son avancement dès que ce sera fait." />
      </>
    );
  }
  if (projectQ.isLoading || tasksQ.isLoading) return <DashboardSkeleton />;
  const project = projectQ.data;
  if (!project) return <ErrorState error={projectQ.error ?? new Error("Projet introuvable.")} onRetry={() => void projectQ.refetch()} />;

  const tasks = tasksQ.data ?? [];
  const inProgress = tasks.filter((t) => t.status === "in_progress" || t.status === "todo" || t.status === "waiting").length;
  const done = tasks.filter((t) => t.status === "done").length;
  const overdue = tasks.filter((t) => isOverdue(t)).length;
  const upcomingEvents = events.filter((e) => new Date(e.start_at) >= new Date()).slice(0, 4);

  return (
    <>
      <Greeting subtitle="Voici l'avancement de ton projet." />

      <Link to={`/projects/${project.id}`} className="card-surface flex flex-col gap-6 p-6 transition hover:shadow-lg md:flex-row md:items-center">
        <ProjectInitial project={project} className="size-16 text-xl" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-2xl font-bold">{project.name}</h2>
            <ProjectStatusBadge status={project.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{project.category}</p>
        </div>
        <div className="w-full md:w-80">
          <div className="mb-2 flex justify-between text-sm">
            <span className="text-muted-foreground">Avancement ({project.progress_mode === "auto" ? "calculé" : "manuel"})</span>
            <span className="font-display text-lg font-bold">{project.progress}%</span>
          </div>
          <ProgressBar value={project.progress} />
        </div>
      </Link>

      <section aria-label="Indicateurs du projet" className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Clock3} value={inProgress} label="Tâches en cours" tint={0} to="/tasks" />
        <StatCard icon={CheckCircle2} value={done} label="Tâches terminées" tint={1} to="/tasks" />
        <StatCard icon={AlarmClock} value={overdue} label="Tâches en retard" tint={2} to="/tasks" />
        <StatCard icon={ListChecks} value={tasks.filter(isOpen).filter((t) => t.due_date).length} label="Échéances ouvertes" tint={3} to="/calendar" />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_1fr_0.85fr]">
        <SmartTodo tasks={tasks} projects={[project]} onOpenTask={setTaskOpen} fixedProjectId={project.id} />
        <UpcomingDeadlines tasks={tasks} events={events} onAddEvent={() => setNewEvent(true)} />
        <AssistantCard actions={LEAD_AI_ACTIONS} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader title="Objectifs" />
          <CardContent>
            <p className="whitespace-pre-line text-sm text-muted-foreground">{project.objectives || "Aucun objectif renseigné pour le moment."}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Indicateurs" subtitle="KPI du projet" action={<Link to="/kpi" className="text-sm text-brand-violet hover:underline dark:text-brand-rose">Détails</Link>} />
          <CardContent className="space-y-3">
            {!kpis.length && <p className="text-sm text-muted-foreground">Aucun KPI défini. Un facilitateur peut en configurer.</p>}
            {kpis.map((k) => {
              const last = k.kpi_values?.at(-1);
              return (
                <div key={k.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2"><Target className="size-4 text-brand-mauve" />{k.name}</span>
                  <span className="font-display font-semibold">{last ? `${last.value} ${k.unit}` : "—"}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Événements" action={<Link to="/calendar" className="text-sm text-brand-violet hover:underline dark:text-brand-rose">Calendrier</Link>} />
          <CardContent className="space-y-3">
            {!upcomingEvents.length && <p className="text-sm text-muted-foreground">Aucun événement à venir.</p>}
            {upcomingEvents.map((e) => (
              <Link key={e.id} to={`/calendar?event=${e.id}&date=${e.start_at.slice(0, 10)}`} className="flex items-center justify-between gap-2 text-sm hover:underline">
                <span className="truncate">{e.title}</span>
                <Badge className={EVENT_TYPES[e.type].chip}>{formatDate(e.start_at, "d MMM HH:mm")}</Badge>
              </Link>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Documents récents" action={<Link to="/documents" className="text-sm text-brand-violet hover:underline dark:text-brand-rose">Tout voir</Link>} />
          <CardContent className="space-y-3">
            {!documents.length && <p className="text-sm text-muted-foreground">Aucun document importé.</p>}
            {documents.slice(0, 4).map((d) => (
              <div key={d.id} className="flex items-center gap-3 text-sm">
                <FileText className="size-4 shrink-0 text-brand-mauve" />
                <span className="min-w-0 flex-1 truncate">{d.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground" title={`${DOCUMENT_TYPES[d.file_type]} · ${formatBytes(d.file_size)}`}>{fromNow(d.created_at)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <TaskFormDialog open={taskOpen !== undefined} onOpenChange={(o) => !o && setTaskOpen(undefined)} task={taskOpen} />
      <EventFormDialog open={newEvent} onOpenChange={setNewEvent} />
    </>
  );
}

export default function DashboardPage() {
  const { isFacilitator } = useAuth();
  return isFacilitator ? <FacilitatorDashboard /> : <LeadDashboard />;
}
