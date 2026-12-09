import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { addDays, addMonths, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from "date-fns";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { CalendarDays, CalendarPlus, Flag, ListChecks, Plus, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import type { CalendarEvent, Profile, Project, Task } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { TASK_RELATED, useAppMutation } from "@/hooks/useData";
import { createTask } from "@/services/tasks";
import { cn } from "@/utils/cn";
import { formatDate, fullName, isoDay, toDate } from "@/utils/format";
import { AVAILABILITY, EVENT_TYPES, PROJECT_STATUS } from "@/utils/labels";
import { countByStatus, isOpen, workloadPercent } from "@/utils/stats";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge, ProgressBar, Segmented } from "@/components/ui/display";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/form-controls";
import { EmptyState, UserAvatar } from "@/components/common";
import { TaskRow } from "@/components/tasks/TaskRow";

// ------------------------------------------------------------------ Aperçu des projets
export function ProjectsOverview({ projects }: { projects: Project[] }) {
  return (
    <Card className="flex flex-col">
      <CardHeader title="Aperçu des projets" subtitle="Progression actuelle" action={<Link to="/projects" className="text-sm font-medium text-brand-violet hover:underline dark:text-brand-rose">Voir tout</Link>} />
      <CardContent className="flex-1 space-y-5">
        {!projects.length && <p className="text-sm text-muted-foreground">Aucun projet actif.</p>}
        {projects.map((p) => (
          <Link key={p.id} to={`/projects/${p.id}`} className="block rounded-xl transition hover:opacity-80">
            <div className="mb-2 flex items-center gap-3">
              <span className={cn("size-2 rounded-full", PROJECT_STATUS[p.status].dot)} aria-hidden />
              <span className="flex-1 truncate font-medium">{p.name}</span>
              <span className="text-xs text-muted-foreground">{PROJECT_STATUS[p.status].label}</span>
              <span className="w-11 text-right font-display font-semibold tabular-nums">{p.progress}%</span>
            </div>
            <ProgressBar value={p.progress} label={`Avancement ${p.name}`} />
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------ To-do intelligente
type Period = "day" | "week" | "month" | "semester";

export function filterByPeriod(tasks: Task[], period: Period, now = new Date()): Task[] {
  const today = isoDay(now);
  const ranges: Record<Period, [string, string]> = {
    day: [today, today],
    week: [isoDay(startOfWeek(now, { weekStartsOn: 1 })), isoDay(endOfWeek(now, { weekStartsOn: 1 }))],
    month: [isoDay(startOfMonth(now)), isoDay(endOfMonth(now))],
    semester: [today, isoDay(addMonths(now, 6))],
  };
  const [from, to] = ranges[period];
  return tasks
    .filter((t) => t.status !== "cancelled" && t.due_date && t.due_date >= from && t.due_date <= to)
    .sort((a, b) => `${a.due_date}${a.due_time ?? "99"}`.localeCompare(`${b.due_date}${b.due_time ?? "99"}`));
}

export const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: "day", label: "Jour" },
  { value: "week", label: "Semaine" },
  { value: "month", label: "Mois" },
  { value: "semester", label: "Sem." },
];

export function SmartTodo({ tasks, projects, onOpenTask, fixedProjectId }: { tasks: Task[]; projects: Project[]; onOpenTask: (t: Task) => void; fixedProjectId?: string | null }) {
  const { isFacilitator } = useAuth();
  const [period, setPeriod] = useState<Period>("day");
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState(fixedProjectId ?? "");
  const visible = filterByPeriod(tasks, period).slice(0, 8);

  const add = useAppMutation(
    () =>
      createTask({
        title: title.trim(),
        description: "",
        project_id: (fixedProjectId ?? projectId) || null,
        assigned_to: null,
        priority: "normal",
        status: "todo",
        start_date: null,
        due_date: isoDay(),
        due_time: null,
        time_spent_hours: 0,
      }),
    { success: "Tâche ajoutée pour aujourd'hui", invalidate: TASK_RELATED, onSuccess: () => setTitle("") },
  );

  return (
    <Card className="flex flex-col">
      <CardHeader title="To-do intelligente" subtitle="Tâches à échéance" action={<Link to="/tasks" className="text-sm font-medium text-brand-violet hover:underline dark:text-brand-rose">Voir tout</Link>} />
      <CardContent className="flex flex-1 flex-col gap-3">
        <Segmented ariaLabel="Période" value={period} onChange={setPeriod} options={PERIOD_OPTIONS} className="w-full justify-between" />
        <div className="flex-1 space-y-0.5">
          {visible.length ? (
            visible.map((t) => <TaskRow key={t.id} task={t} onOpen={onOpenTask} compact showDate={period !== "day"} />)
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">Aucune tâche sur cette période.</p>
          )}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) add.mutate(undefined);
          }}
        >
          <label htmlFor="quick-task" className="sr-only">Ajouter une tâche</label>
          <input
            id="quick-task"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ajouter une tâche…"
            maxLength={200}
            className="h-11 min-w-0 flex-1 rounded-2xl border bg-card px-4 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {!fixedProjectId && (
            <NativeSelect aria-label="Projet" value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-36 shrink-0">
              {isFacilitator && <option value="">Aucun projet</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </NativeSelect>
          )}
          <Button type="submit" size="icon" aria-label="Ajouter la tâche" loading={add.isPending} disabled={!title.trim()}>
            {!add.isPending && <Plus />}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------ Carte assistant IA
export function AssistantCard({ actions }: { actions: { label: string; prompt: string }[] }) {
  const navigate = useNavigate();
  const go = (prompt?: string) => navigate("/assistant", { state: prompt ? { prompt } : undefined });
  return (
    <div className="relative flex flex-col overflow-hidden rounded-[20px] bg-brand-diag p-6 text-white shadow-glow">
      <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl" aria-hidden />
      <Badge className="w-fit bg-white/20 text-white"><Sparkles className="size-3" /> ASSISTANT IA</Badge>
      <h2 className="mt-4 font-display text-2xl font-bold leading-tight">Que souhaites-tu accomplir aujourd'hui ?</h2>
      <p className="mt-2 text-sm text-white/85">Résumés, roadmaps, idées, analyses KPI — ton copilote EndoStory est prêt.</p>
      <Button variant="outline" size="lg" className="mt-6 border-0 bg-white font-semibold text-brand-violet hover:bg-white/90 hover:text-brand-violet" onClick={() => go()}>
        <Sparkles /> Demander à l'IA
      </Button>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {actions.map((a) => (
          <button key={a.label} onClick={() => go(a.prompt)} className="rounded-full bg-white/15 px-3 py-2 text-xs font-medium backdrop-blur transition hover:bg-white/25">
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Avancement moyen
export function ProgressChart({ data }: { data: { month: string; value: number | null }[] }) {
  const { resolved } = useTheme();
  const stroke = resolved === "dark" ? "#FA93E0" : "#56007D";
  const values = data.map((d) => d.value).filter((v): v is number => v !== null);
  const last = values.at(-1) ?? 0;
  const prev = values.at(-2);
  const delta = prev === undefined ? null : last - prev;
  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Avancement moyen"
        subtitle="6 derniers mois · historique réel"
        action={
          <Badge className="bg-brand-rose/25 text-brand-violet dark:text-brand-rose">
            {last}% {delta !== null && delta !== 0 && (delta > 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />)}
          </Badge>
        }
      />
      <CardContent className="h-72 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ left: -20, right: 8, top: 8 }}>
            <defs>
              <linearGradient id="progressFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B72AAC" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#FA93E0" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
            <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
            <ChartTooltip formatter={(v) => [`${v}%`, "Moyenne"]} contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--popover))" }} />
            <Area type="monotone" dataKey="value" stroke={stroke} strokeWidth={2.5} fill="url(#progressFill)" connectNulls dot={{ r: 3, fill: stroke }} activeDot={{ r: 5 }} />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------ Répartition par statut
export function StatusDonut({ projects }: { projects: Project[] }) {
  const counts = countByStatus(projects);
  const data = (Object.keys(counts) as (keyof typeof counts)[])
    .filter((k) => counts[k] > 0)
    .map((k) => ({ key: k, name: PROJECT_STATUS[k].label, value: counts[k], color: PROJECT_STATUS[k].chart }));
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <Card className="flex flex-col">
      <CardHeader title="Statut projets" subtitle="Répartition actuelle" />
      <CardContent className="flex flex-1 flex-col">
        <div className="relative h-52">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={3} strokeWidth={0}>
                {data.map((d) => (
                  <Cell key={d.key} fill={d.color} />
                ))}
              </Pie>
              <ChartTooltip contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--popover))" }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-3xl font-bold">{total}</span>
            <span className="text-xs text-muted-foreground">projets</span>
          </div>
        </div>
        <ul className="mt-4 space-y-2 text-sm">
          {data.map((d) => (
            <li key={d.key} className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: d.color }} aria-hidden />
              <span className="flex-1">{d.name}</span>
              <span className="font-display font-semibold tabular-nums">{d.value}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------ Prochaines échéances
interface Deadline {
  id: string;
  title: string;
  date: Date;
  kind: "task" | "event";
  color: string;
  href: string;
  sub: string;
}

export function UpcomingDeadlines({ tasks, events, onAddEvent, limit = 5 }: { tasks: Task[]; events: CalendarEvent[]; onAddEvent?: () => void; limit?: number }) {
  const items = useMemo<Deadline[]>(() => {
    const now = new Date();
    const horizon = addDays(now, 90);
    const fromTasks = tasks
      .filter((t) => isOpen(t) && t.due_date && t.due_date >= isoDay(now))
      .map((t) => ({ id: t.id, title: t.title, date: toDate(t.due_date)!, kind: "task" as const, color: "#B72AAC", href: `/tasks?task=${t.id}`, sub: t.project?.name ?? "EndoStory" }));
    const fromEvents = events
      .filter((e) => {
        const d = toDate(e.start_at);
        return d && d >= now && d <= horizon;
      })
      .map((e) => ({ id: e.id, title: e.title, date: toDate(e.start_at)!, kind: "event" as const, color: EVENT_TYPES[e.type].color, href: `/calendar?event=${e.id}&date=${e.start_at.slice(0, 10)}`, sub: EVENT_TYPES[e.type].label }));
    return [...fromTasks, ...fromEvents].sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, limit);
  }, [tasks, events, limit]);

  return (
    <Card className="flex flex-col">
      <CardHeader title="Prochaines échéances" subtitle="Tâches et événements à venir" />
      <CardContent className="flex flex-1 flex-col gap-1">
        {!items.length && <p className="py-6 text-center text-sm text-muted-foreground">Aucune échéance à venir.</p>}
        {items.map((d) => (
          <Link key={`${d.kind}-${d.id}`} to={d.href} className="flex items-center gap-4 rounded-2xl p-2 transition hover:bg-accent/60">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full" style={{ background: `${d.color}22`, color: d.color }}>
              {d.kind === "event" ? <CalendarDays className="size-5" /> : <ListChecks className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{d.title}</span>
              <span className="block text-xs text-muted-foreground">
                {formatDate(d.date, "d MMM")} · {d.sub}
              </span>
            </span>
            <Flag className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        ))}
        {onAddEvent && (
          <Button variant="outline" className="mt-auto border-dashed" onClick={onAddEvent}>
            <CalendarPlus /> Ajouter un événement
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------ Équipe & charge
export function TeamLoad({ profiles, projects, tasks }: { profiles: Profile[]; projects: Project[]; tasks: Task[] }) {
  const leads = profiles.filter((p) => p.role === "project_lead" && p.is_active);
  const projectOf = (id: string) => projects.find((p) => p.members?.some((m) => m.user_id === id && m.project_role === "lead"));
  return (
    <Card>
      <CardHeader
        title="Équipe & charge"
        subtitle="Chefs de projet · charge estimée (tâches ouvertes / 10)"
        action={<Link to="/team" className="text-sm font-medium text-brand-violet hover:underline dark:text-brand-rose">Voir l'équipe →</Link>}
      />
      <CardContent>
        {!leads.length ? (
          <EmptyState icon={ListChecks} title="Aucun chef de projet" description="Invitez les chefs de projet depuis la page Équipe." className="py-8" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            {leads.map((p) => {
              const open = tasks.filter((t) => t.assigned_to === p.id && isOpen(t)).length;
              const load = workloadPercent(open);
              return (
                <div key={p.id} className="rounded-2xl border p-4">
                  <div className="flex items-center gap-3">
                    <UserAvatar profile={p} className="size-11" />
                    <div className="min-w-0">
                      <div className="truncate font-display font-semibold">{fullName(p)}</div>
                      <div className="truncate text-xs text-muted-foreground">{projectOf(p.id)?.name ?? "Aucun projet"}</div>
                    </div>
                  </div>
                  <Badge className={cn("mt-3", AVAILABILITY[p.availability].badge)}>{AVAILABILITY[p.availability].label}</Badge>
                  <div className="mb-1.5 mt-3 flex justify-between text-xs">
                    <span className="text-muted-foreground">Charge · {open} tâche{open > 1 ? "s" : ""}</span>
                    <span className="font-semibold">{load}%</span>
                  </div>
                  <ProgressBar value={load} label={`Charge de ${fullName(p)}`} />
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
