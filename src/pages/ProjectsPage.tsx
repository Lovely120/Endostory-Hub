import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Archive, FolderKanban, Plus, Search } from "lucide-react";
import type { ProjectStatus } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { useProjects, useTasks } from "@/hooks/useData";
import { PROJECT_STATUS } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/display";
import { Switch } from "@/components/ui/form-controls";
import { CardsSkeleton, EmptyState, ErrorState, PageHeader } from "@/components/common";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { ProjectFormDialog } from "@/components/projects/ProjectFormDialog";

type Filter = "all" | ProjectStatus;

export default function ProjectsPage() {
  const { isFacilitator, leadProjectId } = useAuth();
  const [showArchived, setShowArchived] = useState(false);
  const { data: projects = [], isLoading, error, refetch } = useProjects(showArchived);
  const { data: tasks = [] } = useTasks();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter(
      (p) => (filter === "all" || p.status === filter) && (!q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)),
    );
  }, [projects, filter, query]);

  // Un chef de projet est redirigé directement vers la fiche de son projet.
  if (!isFacilitator && leadProjectId) return <Navigate to={`/projects/${leadProjectId}`} replace />;

  const active = projects.filter((p) => !p.archived_at);
  const inProgress = active.filter((p) => p.status === "in_progress").length;

  return (
    <>
      <PageHeader
        title={isFacilitator ? "Projets" : "Mon projet"}
        subtitle={`${active.length} projet${active.length > 1 ? "s" : ""} · ${inProgress} en cours`}
        actions={
          isFacilitator && (
            <Button size="lg" onClick={() => setCreating(true)}>
              <Plus /> Nouveau projet
            </Button>
          )
        }
      />

      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative lg:w-96">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un projet…"
            aria-label="Rechercher un projet"
            className="h-11 w-full rounded-full border bg-card pl-11 pr-4 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <Segmented<Filter>
          ariaLabel="Filtrer par statut"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Tous" },
            ...(Object.keys(PROJECT_STATUS) as ProjectStatus[]).map((s) => ({ value: s, label: s === "done" ? "Terminés" : PROJECT_STATUS[s].label })),
          ]}
        />
        {isFacilitator && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground lg:ml-auto">
            <Switch checked={showArchived} onCheckedChange={setShowArchived} aria-label="Afficher les projets archivés" />
            <Archive className="size-4" /> Archivés
          </label>
        )}
      </div>

      {isLoading ? (
        <CardsSkeleton count={6} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !visible.length ? (
        <EmptyState
          icon={FolderKanban}
          title={projects.length ? "Aucun projet ne correspond" : "Aucun projet"}
          description={projects.length ? "Modifiez la recherche ou le filtre." : isFacilitator ? "Créez le premier projet de l'incubateur." : "Aucun projet ne vous est encore attribué."}
          action={isFacilitator && !projects.length ? <Button onClick={() => setCreating(true)}><Plus /> Nouveau projet</Button> : undefined}
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((p) => (
            <ProjectCard key={p.id} project={p} taskCount={tasks.filter((t) => t.project_id === p.id && t.status !== "cancelled").length} />
          ))}
        </div>
      )}

      <ProjectFormDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
