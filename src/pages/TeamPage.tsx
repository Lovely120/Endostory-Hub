import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Briefcase, FolderKanban, ListChecks, Mail, MoreHorizontal, Plus, Search, ShieldCheck, UserCheck, UserPlus, UserX, Users } from "lucide-react";
import type { Profile, Role } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { useAppMutation, useProfiles, useProjects, useTasks } from "@/hooks/useData";
import { inviteUser, setUserActive, setUserRole, type InviteInput } from "@/services/profiles";
import { addProjectMember, setProjectLead } from "@/services/projects";
import { cn } from "@/utils/cn";
import { fullName } from "@/utils/format";
import { AVAILABILITY, ROLE_LABELS } from "@/utils/labels";
import { isOpen, workloadPercent } from "@/utils/stats";
import { Button } from "@/components/ui/button";
import { Badge, ProgressBar, Segmented } from "@/components/ui/display";
import { Field, Input, NativeSelect } from "@/components/ui/form-controls";
import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { CardsSkeleton, EmptyState, ErrorState, PageHeader, UserAvatar } from "@/components/common";
import { TaskRow } from "@/components/tasks/TaskRow";
import { TaskFormDialog } from "@/components/tasks/TaskFormDialog";

const TEAM_KEYS = [["profiles"], ["projects"], ["activity"]];

const inviteSchema = z.object({
  first_name: z.string().trim().min(1, "Prénom requis").max(80),
  last_name: z.string().trim().max(80),
  email: z.string().trim().email("Adresse email invalide"),
  role: z.enum(["facilitator", "project_lead"]),
  project_id: z.string(),
});
type InviteValues = z.infer<typeof inviteSchema>;

function InviteDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data: projects = [] } = useProjects();
  const { register, handleSubmit, reset, watch, formState } = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { first_name: "", last_name: "", email: "", role: "project_lead", project_id: "" },
  });
  const role = watch("role");
  const freeProjects = projects.filter((p) => !p.members?.some((m) => m.project_role === "lead"));

  const invite = useAppMutation((v: InviteValues) => inviteUser({ ...v, project_id: v.project_id || null } as InviteInput), {
    success: (_, v) => `Invitation envoyée à ${v.email}`,
    invalidate: TEAM_KEYS,
    onSuccess: () => {
      reset();
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader title="Inviter un utilisateur" description="Un email d'invitation est envoyé par le serveur ; la personne choisit elle-même son mot de passe." />
        <form onSubmit={handleSubmit((v) => invite.mutate(v))} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Prénom" htmlFor="i-first" error={formState.errors.first_name?.message}><Input id="i-first" {...register("first_name")} /></Field>
          <Field label="Nom" htmlFor="i-last"><Input id="i-last" {...register("last_name")} /></Field>
          <Field label="Email" htmlFor="i-email" error={formState.errors.email?.message} className="sm:col-span-2"><Input id="i-email" type="email" {...register("email")} /></Field>
          <Field label="Rôle" htmlFor="i-role">
            <NativeSelect id="i-role" {...register("role")}>
              <option value="project_lead">Chef de projet</option>
              <option value="facilitator">Facilitateur</option>
            </NativeSelect>
          </Field>
          <Field label="Projet" htmlFor="i-project" hint={role === "project_lead" ? "Projets sans chef de projet." : "Optionnel."}>
            <NativeSelect id="i-project" {...register("project_id")}>
              <option value="">Aucun pour l'instant</option>
              {(role === "project_lead" ? freeProjects : projects).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </NativeSelect>
          </Field>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" loading={invite.isPending}><Mail /> Envoyer l'invitation</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AssignDialog({ user, onOpenChange }: { user: Profile | null; onOpenChange: (o: boolean) => void }) {
  const { data: projects = [] } = useProjects();
  const [projectId, setProjectId] = useState("");
  const asLead = user?.role === "project_lead";
  const assign = useAppMutation(() => (asLead ? setProjectLead(projectId, user!.id) : addProjectMember(projectId, user!.id)), {
    success: "Projet attribué",
    invalidate: TEAM_KEYS,
    onSuccess: () => {
      setProjectId("");
      onOpenChange(false);
    },
  });
  return (
    <Dialog open={!!user} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          title={`Attribuer un projet à ${fullName(user)}`}
          description={asLead ? "Un chef de projet ne peut mener qu'un seul projet actif. S'il mène déjà un projet, retirez-le d'abord via la fiche de ce projet." : "Le facilitateur sera ajouté comme membre du projet."}
        />
        <Field label="Projet" htmlFor="a-project">
          <NativeSelect id="a-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Choisir…</option>
            {projects.map((p) => {
              const lead = p.members?.find((m) => m.project_role === "lead");
              return (
                <option key={p.id} value={p.id}>
                  {p.name}{lead ? ` (chef actuel : ${fullName(lead.profile)})` : ""}
                </option>
              );
            })}
          </NativeSelect>
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button disabled={!projectId} loading={assign.isPending} onClick={() => assign.mutate(undefined)}>Attribuer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function TeamPage() {
  const { profile: me } = useAuth();
  const { data: profiles = [], isLoading, error, refetch } = useProfiles();
  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks();
  const [inviting, setInviting] = useState(false);
  const [assigning, setAssigning] = useState<Profile | null>(null);
  const [tasksOf, setTasksOf] = useState<Profile | null>(null);
  const [openTask, setOpenTask] = useState<(typeof tasks)[number] | null>(null);
  const [roleChange, setRoleChange] = useState<{ user: Profile; role: Role } | null>(null);
  const [activeChange, setActiveChange] = useState<Profile | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | Role | "inactive">("all");

  const changeRole = useAppMutation((v: { user: Profile; role: Role }) => setUserRole(v.user.id, v.role), {
    success: "Rôle mis à jour",
    invalidate: TEAM_KEYS,
    onSuccess: () => setRoleChange(null),
  });
  const toggleActive = useAppMutation((u: Profile) => setUserActive(u.id, !u.is_active), {
    success: (_, u) => (u.is_active ? "Compte désactivé" : "Compte réactivé"),
    invalidate: TEAM_KEYS,
    onSuccess: () => setActiveChange(null),
  });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter(
      (p) =>
        (!q || fullName(p).toLowerCase().includes(q) || p.email.toLowerCase().includes(q)) &&
        (filter === "all" ? p.is_active : filter === "inactive" ? !p.is_active : p.role === filter && p.is_active),
    );
  }, [profiles, query, filter]);

  const projectsOf = (id: string) => projects.filter((p) => p.members?.some((m) => m.user_id === id));
  const activeCount = profiles.filter((p) => p.is_active).length;

  return (
    <>
      <PageHeader
        title="Équipe"
        subtitle={`${activeCount} membre${activeCount > 1 ? "s" : ""} actif${activeCount > 1 ? "s" : ""}`}
        actions={<Button size="lg" onClick={() => setInviting(true)}><Plus /> Inviter</Button>}
      />

      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-80">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un membre…" aria-label="Rechercher un membre"
            className="h-11 w-full rounded-full border bg-card pl-11 pr-4 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </div>
        <Segmented ariaLabel="Filtrer" value={filter} onChange={setFilter} options={[
          { value: "all", label: "Tous" },
          { value: "facilitator", label: "Facilitateurs" },
          { value: "project_lead", label: "Chefs de projet" },
          { value: "inactive", label: "Désactivés" },
        ]} />
      </div>

      {isLoading ? (
        <CardsSkeleton count={6} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !visible.length ? (
        <EmptyState icon={Users} title="Aucun membre" description="Invitez les chefs de projet de l'incubateur." action={<Button onClick={() => setInviting(true)}><UserPlus /> Inviter</Button>} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((p) => {
            const open = tasks.filter((t) => t.assigned_to === p.id && isOpen(t)).length;
            const load = workloadPercent(open);
            const userProjects = projectsOf(p.id);
            const isMe = p.id === me?.id;
            return (
              <article key={p.id} className={cn("card-surface flex flex-col p-6", !p.is_active && "opacity-70")}>
                <div className="flex items-start gap-4">
                  <UserAvatar profile={p} className="size-16 text-lg" />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-display text-lg font-semibold">{fullName(p)}{isMe && <span className="text-sm font-normal text-muted-foreground"> (vous)</span>}</h3>
                    <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground"><Briefcase className="size-3.5 shrink-0" />{p.job_title || ROLE_LABELS[p.role]}</p>
                    <p className="truncate text-xs text-muted-foreground">{p.email}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge className={p.role === "facilitator" ? "bg-brand-violet text-white" : "bg-brand-rose/25 text-brand-violet dark:text-brand-rose"}>{ROLE_LABELS[p.role]}</Badge>
                      {p.is_active ? <Badge className={AVAILABILITY[p.availability].badge}>{AVAILABILITY[p.availability].label}</Badge> : <Badge className="bg-muted text-muted-foreground">Désactivé</Badge>}
                    </div>
                  </div>
                  {!isMe && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${fullName(p)}`}><MoreHorizontal /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setAssigning(p)} disabled={!p.is_active}><FolderKanban /> Attribuer un projet</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setTasksOf(p)}><ListChecks /> Tâches assignées</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setRoleChange({ user: p, role: p.role === "facilitator" ? "project_lead" : "facilitator" })} disabled={!p.is_active}>
                          <ShieldCheck /> {p.role === "facilitator" ? "Passer chef de projet" : "Promouvoir facilitateur"}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem destructive={p.is_active} onSelect={() => setActiveChange(p)}>
                          {p.is_active ? <><UserX /> Désactiver le compte</> : <><UserCheck /> Réactiver le compte</>}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
                <div className="mt-4 text-sm">
                  <span className="text-muted-foreground">Projet : </span>
                  {userProjects.length ? userProjects.map((x) => x.name).join(", ") : <span className="text-muted-foreground">aucun</span>}
                </div>
                <div className="mb-1.5 mt-4 flex justify-between text-sm">
                  <span className="text-muted-foreground">Charge estimée · {open} tâche{open > 1 ? "s" : ""} ouverte{open > 1 ? "s" : ""}</span>
                  <span className="font-semibold">{load}%</span>
                </div>
                <ProgressBar value={load} label={`Charge de ${fullName(p)}`} />
                <div className="mt-5 grid grid-cols-2 gap-2">
                  <Button variant="outline" size="sm" asChild><a href={`mailto:${p.email}`}><Mail /> Email</a></Button>
                  <Button variant="outline" size="sm" onClick={() => setTasksOf(p)}><ListChecks /> Tâches</Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <InviteDialog open={inviting} onOpenChange={setInviting} />
      <AssignDialog user={assigning} onOpenChange={(o) => !o && setAssigning(null)} />

      <Dialog open={!!tasksOf} onOpenChange={(o) => !o && setTasksOf(null)}>
        <DialogContent size="lg">
          <DialogHeader title={`Tâches assignées à ${fullName(tasksOf)}`} />
          <div className="max-h-[60vh] overflow-y-auto">
            {tasks.filter((t) => t.assigned_to === tasksOf?.id).length ? (
              tasks.filter((t) => t.assigned_to === tasksOf?.id).map((t) => <TaskRow key={t.id} task={t} onOpen={setOpenTask} showDate />)
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">Aucune tâche assignée.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <TaskFormDialog open={!!openTask} onOpenChange={(o) => !o && setOpenTask(null)} task={openTask} />

      <ConfirmDialog
        open={!!roleChange}
        onOpenChange={(o) => !o && setRoleChange(null)}
        title="Modifier le rôle ?"
        description={roleChange ? `${fullName(roleChange.user)} deviendra ${ROLE_LABELS[roleChange.role].toLowerCase()}. ${roleChange.role === "facilitator" ? "Il ou elle aura accès à tous les projets et à la gestion des utilisateurs." : "Son accès sera limité aux projets dont il ou elle est membre."}` : ""}
        confirmLabel="Confirmer"
        destructive={roleChange?.role === "facilitator"}
        loading={changeRole.isPending}
        onConfirm={() => roleChange && changeRole.mutate(roleChange)}
      />
      <ConfirmDialog
        open={!!activeChange}
        onOpenChange={(o) => !o && setActiveChange(null)}
        title={activeChange?.is_active ? "Désactiver ce compte ?" : "Réactiver ce compte ?"}
        description={activeChange?.is_active ? `${fullName(activeChange)} ne pourra plus se connecter ni accéder aux données. Ses contributions sont conservées.` : `${fullName(activeChange)} pourra de nouveau se connecter.`}
        confirmLabel={activeChange?.is_active ? "Désactiver" : "Réactiver"}
        destructive={!!activeChange?.is_active}
        loading={toggleActive.isPending}
        onConfirm={() => activeChange && toggleActive.mutate(activeChange)}
      />
    </>
  );
}
