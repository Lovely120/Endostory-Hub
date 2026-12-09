import { DOCUMENTS_BUCKET, supabase } from "@/integrations/supabase/client";
import type { ActivityLog, Project, ProgressMode, ProgressSnapshot, ProjectStatus } from "@/types";
import { PROFILE_SUMMARY, unwrap } from "./base";

const PROJECT_SELECT = `*, members:project_members(id, project_id, user_id, project_role, created_at, profile:profiles(${PROFILE_SUMMARY}))`;

export interface ProjectInput {
  name: string;
  slug: string;
  description: string;
  category: string;
  objectives: string;
  status: ProjectStatus;
  progress_mode: ProgressMode;
  progress: number;
  start_date: string | null;
  end_date: string | null;
  color: string;
}

export async function listProjects(includeArchived = false): Promise<Project[]> {
  let query = supabase.from("projects").select(PROJECT_SELECT).order("created_at");
  if (!includeArchived) query = query.is("archived_at", null);
  return unwrap(await query) as Project[];
}

export async function getProject(id: string): Promise<Project | null> {
  return unwrap(await supabase.from("projects").select(PROJECT_SELECT).eq("id", id).maybeSingle()) as Project | null;
}

export async function createProject(input: ProjectInput, leadId: string | null): Promise<Project> {
  const project = unwrap(await supabase.from("projects").insert(input).select().single()) as Project;
  if (leadId) await setProjectLead(project.id, leadId);
  return project;
}

export async function updateProject(id: string, patch: Partial<ProjectInput>): Promise<Project> {
  return unwrap(await supabase.from("projects").update(patch).eq("id", id).select().single()) as Project;
}

export async function setArchived(id: string, archived: boolean): Promise<void> {
  unwrap(await supabase.from("projects").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id));
}

export async function deleteProject(id: string): Promise<void> {
  // Les métadonnées partent en cascade ; les fichiers du bucket privé doivent être retirés explicitement.
  const docs = unwrap(await supabase.from("documents").select("storage_path").eq("project_id", id)) as { storage_path: string }[];
  if (docs.length) {
    const { error } = await supabase.storage.from(DOCUMENTS_BUCKET).remove(docs.map((d) => d.storage_path));
    if (error) throw error;
  }
  unwrap(await supabase.from("projects").delete().eq("id", id));
}

/** Remplace le chef de projet (null = non attribué). Réservé aux facilitateurs par RLS. */
export async function setProjectLead(projectId: string, userId: string | null): Promise<void> {
  // Transaction côté base : l'ancien chef n'est retiré que si le nouveau est accepté.
  const { error } = await supabase.rpc("set_project_lead", { p_project: projectId, p_user: userId });
  if (error) throw error;
}

export async function addProjectMember(projectId: string, userId: string): Promise<void> {
  unwrap(await supabase.from("project_members").insert({ project_id: projectId, user_id: userId, project_role: "member" }));
}

export async function removeProjectMember(memberId: string): Promise<void> {
  unwrap(await supabase.from("project_members").delete().eq("id", memberId));
}

export async function listSnapshots(since: string): Promise<ProgressSnapshot[]> {
  return unwrap(
    await supabase.from("project_progress_snapshots").select("*").gte("recorded_at", since).order("recorded_at"),
  ) as ProgressSnapshot[];
}

export async function listActivity(projectId: string | null, limit = 20): Promise<ActivityLog[]> {
  let query = supabase
    .from("activity_logs")
    .select(`*, actor:profiles(${PROFILE_SUMMARY})`)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (projectId) query = query.eq("project_id", projectId);
  return unwrap(await query) as ActivityLog[];
}
