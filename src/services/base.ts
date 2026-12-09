import type { PostgrestError } from "@supabase/supabase-js";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export function unwrap<T>(result: { data: T | null; error: PostgrestError | null }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

export const PROFILE_SUMMARY = "id, first_name, last_name, avatar_url, email";

/** Appelle une Edge Function et remonte un message d'erreur lisible. */
export async function invokeFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => null);
      const err = new Error(payload?.error ?? "Erreur du serveur") as Error & { status?: number; payload?: unknown };
      err.status = error.context.status;
      err.payload = payload;
      throw err;
    }
    throw new Error(error.message || "Service indisponible");
  }
  return data as T;
}

/** Retire les caractères ayant un sens dans les filtres PostgREST. */
export function sanitizeSearch(q: string): string {
  return q.replace(/[%_,()*\\]/g, " ").trim().slice(0, 80);
}
