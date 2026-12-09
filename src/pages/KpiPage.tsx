import { useMemo, useState } from "react";
import { endOfMonth, format, startOfMonth, subMonths } from "date-fns";
import { fr } from "date-fns/locale";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, CalendarDays, CheckCircle2, FolderX, Gauge, Trophy } from "lucide-react";
import type { Project, Task } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useEvents, useKpis, useProjects, useSnapshots, useTasks } from "@/hooks/useData";
import { computeTaskProgress, isOverdue, monthlyAverageProgress } from "@/utils/stats";
import { toDate } from "@/utils/format";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/display";
import { NativeSelect } from "@/components/ui/form-controls";
import { EmptyState, ErrorState, PageHeader } from "@/components/common";
import { ProgressChart, StatusDonut } from "@/components/dashboard/Widgets";
import { ProjectKpiPanel } from "@/components/kpi/ProjectKpiPanel";

const tooltipStyle = { borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--popover))" };
const axisTick = { fontSize: 12, fill: "hsl(var(--muted-foreground))" };

function MetricGroup({ icon: Icon, title, metrics, tint }: { icon: typeof Activity; title: string; metrics: { label: string; value: string | number }[]; tint: string }) {
  return (
    <Card className="p-6">
      <div className="mb-5 flex items-center gap-3">
        <span className={`flex size-10 items-center justify-center rounded-full ${tint}`}><Icon className="size-5" /></span>
        <h2 className="font-display text-lg font-semibold">{title}</h2>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
        {metrics.map((m) => (
          <div key={m.label}>
            <dt className="text-xs text-muted-foreground">{m.label}</dt>
            <dd className="mt-1 font-display text-2xl font-bold tabular-nums">{m.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function monthlyTaskFlow(tasks: Task[], months = 6) {
  const now = new Date();
  return Array.from({ length: months }).map((_, idx) => {
    const m = subMonths(now, months - 1 - idx);
    const from = startOfMonth(m);
    const to = endOfMonth(m);
    const inMonth = (v: string | null) => {
      const d = toDate(v);
      return !!d && d >= from && d <= to;
    };
    const label = format(m, "MMM", { locale: fr });
    return {
      month: label.charAt(0).toUpperCase() + label.slice(1),
      "Tâches créées": tasks.filter((t) => inMonth(t.created_at)).length,
      "Tâches terminées": tasks.filter((t) => inMonth(t.completed_at)).length,
    };
  });
}

export default function KpiPage() {
  const { isFacilitator, leadProjectId } = useAuth();
  const { resolved } = useTheme();
  const projectsQ = useProjects();
  const { data: tasks = [] } = useTasks();
  const { data: events = [] } = useEvents();
  const { data: kpis = [] } = useKpis();
  const { data: snapshots = [] } = useSnapshots("2000-01-01");
  const [selected, setSelected] = useState<string>("");
  const projects = projectsQ.data ?? [];
  const primary = resolved === "dark" ? "#FA93E0" : "#56007D";

  const stats = useMemo(() => {
    const live = projects.filter((p) => !p.archived_at);
    const counted = tasks.filter((t) => t.status !== "cancelled");
    const done = counted.filter((t) => t.status === "done");
    const now = new Date();
    const withTarget = kpis.filter((k) => k.target_value !== null && (k.kpi_values?.length ?? 0) > 0);
    const reached = withTarget.filter((k) => Number(k.kpi_values!.at(-1)!.value) >= Number(k.target_value));
    return {
      active: live.filter((p) => p.status !== "done").length,
      avgProgress: live.length ? Math.round(live.reduce((s, p) => s + p.progress, 0) / live.length) : 0,
      done: live.filter((p) => p.status === "done").length,
      objectives: withTarget.length ? `${reached.length}/${withTarget.length}` : "—",
      created: tasks.length,
      completed: done.length,
      overdue: tasks.filter((t) => isOverdue(t)).length,
      rate: counted.length ? `${Math.round((done.length / counted.length) * 100)} %` : "—",
      events: events.length,
      meetingsHeld: events.filter((e) => e.type === "meeting" && new Date(e.start_at) < now).length,
      upcoming: events.filter((e) => new Date(e.start_at) >= now).length,
    };
  }, [projects, tasks, events, kpis]);

  const perProject = useMemo(
    () =>
      projects
        .filter((p) => !p.archived_at)
        .map((p: Project) => {
          const pt = tasks.filter((t) => t.project_id === p.id);
          return { name: p.name, Avancement: p.progress, "Tâches terminées (%)": computeTaskProgress(pt), "Tâches ouvertes": pt.filter((t) => t.status !== "done" && t.status !== "cancelled").length };
        }),
    [projects, tasks],
  );
  const trend = useMemo(() => monthlyAverageProgress(projects, snapshots), [projects, snapshots]);
  const flow = useMemo(() => monthlyTaskFlow(tasks), [tasks]);

  if (projectsQ.isLoading) return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56" />)}</div>;
  if (projectsQ.error) return <ErrorState error={projectsQ.error} onRetry={() => void projectsQ.refetch()} />;

  // ----- Vue chef de projet : uniquement les indicateurs de son projet -----
  if (!isFacilitator) {
    const project = projects.find((p) => p.id === leadProjectId);
    if (!project) return <EmptyState icon={FolderX} title="Aucun projet attribué" description="Les KPI apparaîtront lorsqu'un projet te sera attribué." />;
    return (
      <>
        <PageHeader title="KPI du projet" subtitle={`Indicateurs de ${project.name}`} />
        <div className="mb-6 grid gap-5 md:grid-cols-2">
          <MetricGroup icon={Gauge} title="Avancement" tint="bg-brand-violet/10 text-brand-violet dark:text-brand-rose" metrics={[
            { label: "Progression", value: `${project.progress} %` },
            { label: "Mode", value: project.progress_mode === "auto" ? "Calculé" : "Manuel" },
          ]} />
          <MetricGroup icon={CheckCircle2} title="Exécution" tint="bg-brand-turquoise/25 text-[#0A5868] dark:text-brand-turquoise" metrics={[
            { label: "Tâches terminées", value: stats.completed },
            { label: "Taux de réalisation", value: stats.rate },
            { label: "Tâches en retard", value: stats.overdue },
            { label: "Événements à venir", value: stats.upcoming },
          ]} />
        </div>
        <ProjectKpiPanel project={project} />
      </>
    );
  }

  const selectedProject = projects.find((p) => p.id === selected) ?? projects[0];

  return (
    <>
      <PageHeader title="KPI & Statistiques" subtitle="Indicateurs calculés en temps réel à partir des données EndoStory" />

      <section aria-label="Synthèse" className="grid gap-5 md:grid-cols-2 2xl:grid-cols-4">
        <MetricGroup icon={Activity} title="Santé de l'incubateur" tint="bg-brand-violet/10 text-brand-violet dark:text-brand-rose" metrics={[
          { label: "Projets actifs", value: stats.active },
          { label: "Progression globale", value: `${stats.avgProgress} %` },
          { label: "Projets terminés", value: stats.done },
          { label: "Objectifs KPI atteints", value: stats.objectives },
        ]} />
        <MetricGroup icon={CheckCircle2} title="Exécution" tint="bg-brand-rose/25 text-brand-mauve" metrics={[
          { label: "Tâches créées", value: stats.created },
          { label: "Tâches terminées", value: stats.completed },
          { label: "Tâches en retard", value: stats.overdue },
          { label: "Taux de réalisation", value: stats.rate },
        ]} />
        <MetricGroup icon={CalendarDays} title="Événements" tint="bg-brand-turquoise/25 text-[#0A5868] dark:text-brand-turquoise" metrics={[
          { label: "Événements", value: stats.events },
          { label: "Réunions organisées", value: stats.meetingsHeld },
          { label: "À venir", value: stats.upcoming },
        ]} />
        <MetricGroup icon={Trophy} title="Projets" tint="bg-brand-mauve/15 text-brand-mauve" metrics={[
          { label: "Projets suivis", value: projects.length },
          { label: "Sans chef de projet", value: projects.filter((p) => !p.members?.some((m) => m.project_role === "lead")).length },
          { label: "KPI définis", value: kpis.length },
          { label: "Mesures saisies", value: kpis.reduce((n, k) => n + (k.kpi_values?.length ?? 0), 0) },
        ]} />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Comparaison des projets" subtitle="Avancement et taux de tâches terminées" />
          <CardContent className="h-[380px]">
            {perProject.length < 3 ? (
              <p className="text-sm text-muted-foreground">Au moins 3 projets sont nécessaires pour le radar.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={perProject} outerRadius="72%">
                  <PolarGrid stroke="hsl(var(--border))" />
                  <PolarAngleAxis dataKey="name" tick={axisTick} />
                  <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10 }} angle={30} />
                  <Radar name="Avancement" dataKey="Avancement" stroke={primary} fill="#B72AAC" fillOpacity={0.3} />
                  <Radar name="Tâches terminées (%)" dataKey="Tâches terminées (%)" stroke="#3CC9E6" fill="#7BE8FE" fillOpacity={0.25} />
                  <Legend />
                  <ChartTooltip contentStyle={tooltipStyle} />
                </RadarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Avancement par projet" subtitle="Sur 100" />
          <CardContent className="h-[380px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={perProject} layout="vertical" margin={{ left: 16, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                <XAxis type="number" domain={[0, 100]} tick={axisTick} />
                <YAxis type="category" dataKey="name" tick={axisTick} width={90} />
                <ChartTooltip contentStyle={tooltipStyle} />
                <Bar dataKey="Avancement" fill="#B72AAC" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_1fr_0.8fr]">
        <ProgressChart data={trend} />
        <Card>
          <CardHeader title="Flux de tâches" subtitle="Créées vs terminées · 6 mois" />
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={flow} margin={{ left: -20, right: 8, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={axisTick} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={axisTick} />
                <ChartTooltip contentStyle={tooltipStyle} />
                <Legend />
                <Line type="monotone" dataKey="Tâches créées" stroke="#FA93E0" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="Tâches terminées" stroke={primary} strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <StatusDonut projects={projects} />
      </div>

      <section className="mt-10" aria-labelledby="custom-kpi">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="custom-kpi" className="font-display text-2xl font-bold">KPI personnalisés</h2>
            <p className="text-sm text-muted-foreground">Indicateurs propres à chaque projet — propositions configurables, sans résultat pré-rempli.</p>
          </div>
          <NativeSelect aria-label="Projet" value={selectedProject?.id ?? ""} onChange={(e) => setSelected(e.target.value)} className="sm:w-64">
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </NativeSelect>
        </div>
        {selectedProject && <ProjectKpiPanel project={selectedProject} />}
      </section>
    </>
  );
}
