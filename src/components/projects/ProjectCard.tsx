import { Link } from "react-router-dom";
import { Archive, CalendarDays, ListChecks } from "lucide-react";
import type { Project } from "@/types";
import { formatDate, fullName } from "@/utils/format";
import { Badge, ProgressBar } from "@/components/ui/display";
import { ProjectStatusBadge, UserAvatar } from "@/components/common";

export function projectLead(project: Project) {
  return project.members?.find((m) => m.project_role === "lead")?.profile ?? null;
}

export function ProjectInitial({ project, className = "size-14 text-lg" }: { project: Pick<Project, "name" | "color">; className?: string }) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full font-display font-bold text-white ${className}`}
      style={{ background: `linear-gradient(135deg, ${project.color} 0%, #B72AAC 60%, #FA93E0 100%)` }}
      aria-hidden
    >
      {project.name.slice(0, 2)}
    </div>
  );
}

export function ProjectCard({ project, taskCount }: { project: Project; taskCount: number }) {
  const lead = projectLead(project);
  return (
    <Link
      to={`/projects/${project.id}`}
      className="card-surface group flex flex-col p-6 transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2"
    >
      <div className="flex items-start justify-between gap-3">
        <ProjectInitial project={project} />
        <div className="flex flex-wrap justify-end gap-1.5">
          {project.archived_at && (
            <Badge className="bg-muted text-muted-foreground">
              <Archive className="size-3" /> Archivé
            </Badge>
          )}
          <ProjectStatusBadge status={project.status} />
        </div>
      </div>
      <h3 className="mt-4 font-display text-xl font-semibold group-hover:text-brand-mauve">{project.name}</h3>
      <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-brand-mauve/90 dark:text-brand-rose">{project.category || "Sans catégorie"}</p>
      <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{project.description || "Aucune description."}</p>

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Avancement <span className="text-xs">({project.progress_mode === "auto" ? "auto" : "manuel"})</span>
          </span>
          <span className="font-display font-semibold">{project.progress}%</span>
        </div>
        <ProgressBar value={project.progress} label={`Avancement de ${project.name}`} />
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-sm">
        <div className="flex min-w-0 items-center gap-2">
          {lead ? <UserAvatar profile={lead} className="size-8" /> : <div className="size-8 rounded-full border border-dashed" aria-hidden />}
          <span className="truncate text-muted-foreground">{lead ? fullName(lead) : "Chef de projet non attribué"}</span>
        </div>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1" title="Tâches">
            <ListChecks className="size-3.5" /> {taskCount}
          </span>
          <span className="inline-flex items-center gap-1" title="Date de création">
            <CalendarDays className="size-3.5" /> {formatDate(project.created_at, "d MMM yy")}
          </span>
        </div>
      </div>
    </Link>
  );
}
