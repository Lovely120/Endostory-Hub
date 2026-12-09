import { NavLink } from "react-router-dom";
import { ChevronsLeft, ChevronsRight, LogOut, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications } from "@/hooks/useData";
import { cn } from "@/utils/cn";
import { fullName } from "@/utils/format";
import { ROLE_LABELS } from "@/utils/labels";
import { Logo, UserAvatar } from "@/components/common";
import { Tooltip } from "@/components/ui/overlays";
import { NAV_ITEMS } from "./navigation";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  const { profile, signOut, isFacilitator } = useAuth();
  const { data: notifications } = useNotifications();
  const unread = notifications?.filter((n) => !n.is_read).length ?? 0;
  const items = NAV_ITEMS.filter((i) => profile && i.roles.includes(profile.role));

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-[#1b0326]/40 lg:hidden" onClick={onCloseMobile} aria-hidden />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r bg-[hsl(var(--sidebar))] transition-[width,transform] duration-300",
          collapsed ? "lg:w-[88px]" : "lg:w-[280px]",
          "w-[280px]",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
        aria-label="Navigation principale"
      >
        <div className={cn("flex h-[84px] items-center border-b px-6", collapsed && "lg:justify-center lg:px-0")}>
          <div className={cn(collapsed && "lg:hidden")}>
            <Logo />
          </div>
          <div className={cn("hidden", collapsed && "lg:block")}>
            <Logo compact />
          </div>
          <button
            onClick={onCloseMobile}
            className="ml-auto rounded-full p-2 text-muted-foreground hover:bg-accent lg:hidden"
            aria-label="Fermer le menu"
          >
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5 scrollbar-thin">
          {items.map((item) => {
            const label = !isFacilitator && item.leadLabel ? item.leadLabel : item.label;
            const link = (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  cn(
                    "group flex h-12 items-center gap-3 rounded-full px-4 text-[15px] font-medium transition-all",
                    collapsed && "lg:justify-center lg:px-0",
                    isActive
                      ? "bg-brand text-white shadow-glow"
                      : "text-foreground/80 hover:bg-accent hover:text-foreground",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon className="size-5 shrink-0" aria-hidden />
                    <span className={cn("flex-1 truncate", collapsed && "lg:sr-only")}>{label}</span>
                    {item.badge === "ai" && (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          isActive ? "bg-white/25 text-white" : "bg-brand-turquoise/30 text-[#0A5868] dark:text-brand-turquoise",
                          collapsed && "lg:hidden",
                        )}
                      >
                        IA
                      </span>
                    )}
                    {item.badge === "notifications" && unread > 0 && (
                      <span
                        className={cn(
                          "min-w-6 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold",
                          isActive ? "bg-white/25 text-white" : "bg-brand-rose/30 text-brand-violet dark:text-brand-rose",
                          collapsed && "lg:absolute lg:ml-6 lg:-mt-6 lg:min-w-5 lg:px-1",
                        )}
                        aria-label={`${unread} non lues`}
                      >
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
            return collapsed ? (
              <Tooltip key={item.to} content={label}>
                {link}
              </Tooltip>
            ) : (
              link
            );
          })}
        </nav>

        <div className="border-t p-3">
          <div className={cn("flex items-center gap-3 rounded-2xl p-2", collapsed && "lg:flex-col")}>
            <UserAvatar profile={profile} className="size-11" />
            <div className={cn("min-w-0 flex-1", collapsed && "lg:hidden")}>
              <div className="truncate font-display text-[15px] font-semibold">{fullName(profile)}</div>
              <div className="truncate text-xs text-muted-foreground">
                {profile?.job_title || (profile ? ROLE_LABELS[profile.role] : "")}
              </div>
            </div>
            <button
              onClick={() => void signOut()}
              className="rounded-full p-2 text-muted-foreground transition hover:bg-accent hover:text-foreground"
              aria-label="Se déconnecter"
              title="Se déconnecter"
            >
              <LogOut className="size-5" />
            </button>
          </div>
          <button
            onClick={onToggleCollapsed}
            className="mt-2 hidden h-10 w-full items-center justify-center gap-2 rounded-full border border-dashed text-sm text-muted-foreground transition hover:bg-accent hover:text-foreground lg:flex"
            aria-label={collapsed ? "Déplier la barre latérale" : "Réduire la barre latérale"}
          >
            {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
            <span className={cn(collapsed && "sr-only")}>Réduire</span>
          </button>
        </div>
      </aside>
    </>
  );
}
