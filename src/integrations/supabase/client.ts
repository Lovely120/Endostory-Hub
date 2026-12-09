import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anonKey);

// Seules l'URL et la clé "anon" (publique) sont exposées au navigateur.
// Toutes les autorisations sont appliquées côté base par RLS.
export const supabase = createClient(url ?? "http://localhost:54321", anonKey ?? "missing-anon-key", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const DOCUMENTS_BUCKET = "documents";
export const AVATARS_BUCKET = "avatars";
