import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlarmClock, Bell, CalendarPlus, CheckCheck, FolderSync, ListPlus, MailOpen, Trash2, UserPlus, UserRoundCheck, type LucideIcon } from "lucide-react";
import type { AppNotification, NotificationType } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { useAppMutation, useNotifications } from "@/hooks/useData";
import { deleteNotification, markAllNotificationsRead, markNotificationRead } from "@/services/notifications";
import { cn } from "@/utils/cn";
import { fromNow } from "@/utils/format";
import { NOTIFICATION_TYPES } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Segmented, Skeleton } from "@/components/ui/display";
import { EmptyState, ErrorState, PageHeader } from "@/components/common";

const ICONS: Record<NotificationType, LucideIcon> = {
  new_task: ListPlus,
  task_assigned: UserRoundCheck,
  due_soon: AlarmClock,
  overdue: AlarmClock,
  new_event: CalendarPlus,
  invitation: UserPlus,
  project_update: FolderSync,
};

export default function NotificationsPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { data = [], isLoading, error, refetch } = useNotifications();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const unread = data.filter((n) => !n.is_read).length;
  const visible = filter === "unread" ? data.filter((n) => !n.is_read) : data;

  const markRead = useAppMutation((v: { id: string; read: boolean }) => markNotificationRead(v.id, v.read), { invalidate: [["notifications"]] });
  const markAll = useAppMutation(() => markAllNotificationsRead(profile!.id), { success: "Toutes les notifications sont lues", invalidate: [["notifications"]] });
  const remove = useAppMutation((id: string) => deleteNotification(id), { invalidate: [["notifications"]] });

  const open = (n: AppNotification) => {
    if (!n.is_read) markRead.mutate({ id: n.id, read: true });
    if (n.link) navigate(n.link);
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle={unread ? `${unread} non lue${unread > 1 ? "s" : ""}` : "Tout est à jour"}
        actions={<Button variant="outline" disabled={!unread} loading={markAll.isPending} onClick={() => markAll.mutate(undefined)}><CheckCheck /> Tout marquer comme lu</Button>}
      />
      <Segmented ariaLabel="Filtre" value={filter} onChange={setFilter} options={[{ value: "all", label: "Toutes" }, { value: "unread", label: `Non lues (${unread})` }]} className="mb-5" />

      {isLoading ? (
        <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !visible.length ? (
        <EmptyState icon={Bell} title={filter === "unread" ? "Aucune notification non lue" : "Aucune notification"} description="Tâches assignées, échéances, événements et mises à jour de projet apparaîtront ici." />
      ) : (
        <ul className="card-surface divide-y overflow-hidden">
          {visible.map((n) => {
            const Icon = ICONS[n.type];
            return (
              <li key={n.id} className={cn("group flex items-start gap-4 p-4 transition sm:p-5", !n.is_read && "bg-brand-rose/[0.07]")}>
                <span className={cn("mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full", n.type === "overdue" ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" : "bg-brand-rose/20 text-brand-mauve")}>
                  <Icon className="size-5" />
                </span>
                <button className="min-w-0 flex-1 text-left" onClick={() => open(n)}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("font-medium", !n.is_read && "font-semibold")}>{n.title}</span>
                    {!n.is_read && <span className="size-2 rounded-full bg-brand-mauve" aria-label="Non lue" />}
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{n.message}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{NOTIFICATION_TYPES[n.type]} · {fromNow(n.created_at)}</p>
                </button>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon-sm" onClick={() => markRead.mutate({ id: n.id, read: !n.is_read })} aria-label={n.is_read ? "Marquer comme non lue" : "Marquer comme lue"}>
                    {n.is_read ? <Bell /> : <MailOpen />}
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => remove.mutate(n.id)} aria-label="Supprimer la notification"><Trash2 /></Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
