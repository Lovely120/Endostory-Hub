import { supabase } from "@/integrations/supabase/client";
import { sanitizeSearch } from "./base";

export interface SearchResult {
  id: string;
  kind: "project" | "task" | "event" | "document";
  title: string;
  subtitle: string;
  href: string;
}

/** Recherche globale : chaque requête passe par RLS, donc seuls les éléments autorisés reviennent. */
export async function globalSearch(raw: string): Promise<SearchResult[]> {
  const q = sanitizeSearch(raw);
  if (q.length < 2) return [];
  const pattern = `%${q}%`;
  const [projects, tasks, events, documents] = await Promise.all([
    supabase.from("projects").select("id, name, category").ilike("name", pattern).limit(5),
    supabase.from("tasks").select("id, title, project:projects(name)").ilike("title", pattern).limit(6),
    supabase.from("events").select("id, title, start_at").ilike("title", pattern).limit(5),
    supabase.from("documents").select("id, name, project_id").ilike("name", pattern).limit(5),
  ]);

  const results: SearchResult[] = [];
  for (const p of projects.data ?? []) {
    results.push({ id: p.id, kind: "project", title: p.name, subtitle: p.category, href: `/projects/${p.id}` });
  }
  for (const t of (tasks.data ?? []) as unknown as { id: string; title: string; project: { name: string } | null }[]) {
    results.push({ id: t.id, kind: "task", title: t.title, subtitle: t.project?.name ?? "EndoStory", href: `/tasks?task=${t.id}` });
  }
  for (const e of events.data ?? []) {
    results.push({
      id: e.id,
      kind: "event",
      title: e.title,
      subtitle: new Date(e.start_at).toLocaleDateString("fr-FR", { dateStyle: "medium" }),
      href: `/calendar?event=${e.id}&date=${e.start_at.slice(0, 10)}`,
    });
  }
  for (const d of documents.data ?? []) {
    results.push({ id: d.id, kind: "document", title: d.name, subtitle: "Document", href: `/documents?q=${encodeURIComponent(d.name)}` });
  }
  return results;
}
