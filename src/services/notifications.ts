import { supabase } from "@/integrations/supabase/client";
import type { AppNotification } from "@/types";
import { unwrap } from "./base";

export async function listNotifications(limit = 100): Promise<AppNotification[]> {
  return unwrap(
    await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(limit),
  ) as AppNotification[];
}

export async function markNotificationRead(id: string, isRead = true) {
  unwrap(await supabase.from("notifications").update({ is_read: isRead }).eq("id", id));
}

export async function markAllNotificationsRead(userId: string) {
  unwrap(await supabase.from("notifications").update({ is_read: true }).eq("user_id", userId).eq("is_read", false));
}

export async function deleteNotification(id: string) {
  unwrap(await supabase.from("notifications").delete().eq("id", id));
}

/** Génère (sans doublon) les alertes d'échéance de l'utilisateur courant. */
export async function refreshDeadlineNotifications() {
  await supabase.rpc("refresh_my_deadline_notifications");
}
