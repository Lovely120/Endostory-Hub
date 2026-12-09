import { AVATARS_BUCKET, supabase } from "@/integrations/supabase/client";
import type { Availability, NotificationPrefs, Profile, Role, ThemePreference } from "@/types";
import { invokeFunction, unwrap } from "./base";

export async function getProfile(id: string): Promise<Profile | null> {
  return unwrap(await supabase.from("profiles").select("*").eq("id", id).maybeSingle()) as Profile | null;
}

export async function listProfiles(): Promise<Profile[]> {
  return unwrap(await supabase.from("profiles").select("*").order("first_name")) as Profile[];
}

export interface ProfilePatch {
  first_name?: string;
  last_name?: string;
  job_title?: string | null;
  avatar_url?: string | null;
  availability?: Availability;
  theme?: ThemePreference;
  notification_prefs?: NotificationPrefs;
}

export async function updateMyProfile(id: string, patch: ProfilePatch): Promise<Profile> {
  return unwrap(await supabase.from("profiles").update(patch).eq("id", id).select().single()) as Profile;
}

export async function uploadAvatar(userId: string, file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choisissez une image.");
  if (file.size > 2 * 1024 * 1024) throw new Error("L'image ne doit pas dépasser 2 Mo.");
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(AVATARS_BUCKET).upload(path, file, { upsert: true, contentType: file.type });
  if (error) throw error;
  return supabase.storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl;
}

// ---- Opérations privilégiées : Edge Function admin-users (vérification serveur) ----

export interface InviteInput {
  email: string;
  first_name: string;
  last_name: string;
  role: Role;
  project_id: string | null;
}

export function inviteUser(input: InviteInput) {
  return invokeFunction<{ user_id: string }>("admin-users", { action: "invite", ...input });
}

export function setUserRole(userId: string, role: Role) {
  return invokeFunction<{ ok: true }>("admin-users", { action: "set_role", user_id: userId, role });
}

export function setUserActive(userId: string, active: boolean) {
  return invokeFunction<{ ok: true }>("admin-users", { action: "set_active", user_id: userId, active });
}
