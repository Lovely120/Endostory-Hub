import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { listProjects, getProject, listActivity, listSnapshots } from "@/services/projects";
import { listTasks } from "@/services/tasks";
import { listEvents } from "@/services/events";
import { listDocuments } from "@/services/documents";
import { listKpis } from "@/services/kpis";
import { listNotifications } from "@/services/notifications";
import { listProfiles } from "@/services/profiles";
import { errorMessage } from "@/utils/format";

export const keys = {
  projects: ["projects"] as const,
  project: (id: string) => ["projects", id] as const,
  tasks: (projectId?: string | null) => ["tasks", projectId ?? "all"] as const,
  events: (projectId?: string | null) => ["events", projectId ?? "all"] as const,
  documents: (projectId?: string | null) => ["documents", projectId ?? "all"] as const,
  kpis: (projectId?: string | null) => ["kpis", projectId ?? "all"] as const,
  notifications: ["notifications"] as const,
  profiles: ["profiles"] as const,
  activity: (projectId?: string | null) => ["activity", projectId ?? "all"] as const,
  snapshots: ["snapshots"] as const,
};

export function useProjects(includeArchived = false) {
  return useQuery({ queryKey: [...keys.projects, { includeArchived }], queryFn: () => listProjects(includeArchived) });
}

export function useProject(id: string | undefined | null) {
  return useQuery({ queryKey: keys.project(id ?? ""), queryFn: () => getProject(id!), enabled: !!id });
}

export function useTasks(projectId?: string | null) {
  return useQuery({ queryKey: keys.tasks(projectId), queryFn: () => listTasks(projectId) });
}

export function useEvents(projectId?: string | null) {
  return useQuery({ queryKey: keys.events(projectId), queryFn: () => listEvents(undefined, undefined, projectId) });
}

export function useDocuments(projectId?: string | null) {
  return useQuery({ queryKey: keys.documents(projectId), queryFn: () => listDocuments(projectId) });
}

export function useKpis(projectId?: string | null) {
  return useQuery({ queryKey: keys.kpis(projectId), queryFn: () => listKpis(projectId) });
}

export function useProfiles() {
  return useQuery({ queryKey: keys.profiles, queryFn: listProfiles });
}

export function useActivity(projectId?: string | null, limit = 20) {
  return useQuery({ queryKey: [...keys.activity(projectId), limit], queryFn: () => listActivity(projectId ?? null, limit) });
}

export function useSnapshots(since: string) {
  return useQuery({ queryKey: [...keys.snapshots, since], queryFn: () => listSnapshots(since) });
}

export function useNotifications() {
  const { profile } = useAuth();
  return useQuery({ queryKey: keys.notifications, queryFn: () => listNotifications(), enabled: !!profile });
}

/** Abonnement temps réel aux notifications : à monter UNE seule fois (AppLayout). */
export function useNotificationsRealtime() {
  const userId = useAuth().profile?.id;
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => void qc.invalidateQueries({ queryKey: keys.notifications }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, qc]);
}

/** Mutation standard : toast de succès/erreur et invalidation des requêtes concernées. */
export function useAppMutation<TVars, TResult = unknown>(
  fn: (vars: TVars) => Promise<TResult>,
  options: { success?: string | ((r: TResult, v: TVars) => string); invalidate?: QueryKey[]; onSuccess?: (r: TResult, v: TVars) => void } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (result, vars) => {
      const msg = typeof options.success === "function" ? options.success(result, vars) : options.success;
      if (msg) toast.success(msg);
      for (const key of options.invalidate ?? []) void qc.invalidateQueries({ queryKey: key });
      options.onSuccess?.(result, vars);
    },
    onError: (error) => {
      toast.error(errorMessage(error));
    },
  });
}

/** Clés à invalider après un changement de tâches (impacte progression et activité). */
export const TASK_RELATED: QueryKey[] = [["tasks"], ["projects"], ["activity"], ["snapshots"], ["notifications"]];
export const EVENT_RELATED: QueryKey[] = [["events"], ["activity"], ["notifications"]];
export const PROJECT_RELATED: QueryKey[] = [["projects"], ["activity"], ["snapshots"], ["notifications"]];
