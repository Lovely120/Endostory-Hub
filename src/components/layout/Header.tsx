import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, ChevronRight, LogOut, Menu, Moon, SlidersHorizontal, Settings, Sun, User } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useNotifications, useProject } from "@/hooks/useData";
import { fullName } from "@/utils/format";
import { ROLE_LABELS } from "@/utils/labels";
import { UserAvatar } from "@/components/common";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { GlobalSearch } from "./GlobalSearch";
import { PAGE_TITLES } from "./navigation";

function Breadcrumb() {
  const { pathname } = useLocation();
  const { isFacilitator } = useAuth();
  const [section, id] = pathname.split("/").filter(Boolean);
  const { data: project } = useProject(section === "projects" ? id : null);
  let title = PAGE_TITLES[section ?? ""] ?? "Page";
  if (section === "projects" && !isFacilitator) title = "Mon projet";

  return (
    <nav aria-label="Fil d'Ariane" className="hidden min-w-0 items-center gap-2 text-[15px] md:flex">
      <Link to="/" className="text-muted-foreground transition hover:text-foreground">
        ENDOSTORY
      </Link>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      {section === "projects" && id && isFacilitator ? (
        <>
          <Link to="/projects" className="text-muted-foreground transition hover:text-foreground">
            {title}
          </Link>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate font-medium" aria-current="page">{project?.name ?? "…"}</span>
        </>
      ) : (
        <span className="truncate font-medium" aria-current="page">{section === "projects" && id && project ? project.name : title}</span>
      )}
    </nav>
  );
}

export function Header({ onOpenMobile }: { onOpenMobile: () => void }) {
  const { profile, signOut } = useAuth();
  const { resolved, toggle } = useTheme();
  const navigate = useNavigate();
  const { data: notifications } = useNotifications();
  const unread = notifications?.filter((n) => !n.is_read).length ?? 0;

  return (
    <header className="sticky top-0 z-30 flex h-[84px] items-center gap-3 border-b bg-background/80 px-4 backdrop-blur-xl sm:px-6 lg:px-10">
      <button onClick={onOpenMobile} className="rounded-full p-2 hover:bg-accent lg:hidden" aria-label="Ouvrir le menu">
        <Menu className="size-5" />
      </button>
      <Breadcrumb />
      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <GlobalSearch className="hidden w-[min(420px,40vw)] sm:block" />
        <button
          onClick={toggle}
          className="flex size-11 items-center justify-center rounded-full border bg-card shadow-sm transition hover:bg-accent"
          aria-label={resolved === "dark" ? "Activer le mode clair" : "Activer le mode sombre"}
        >
          {resolved === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
        <Link
          to="/notifications"
          className="relative flex size-11 items-center justify-center rounded-full border bg-card shadow-sm transition hover:bg-accent"
          aria-label={`Notifications${unread ? ` (${unread} non lues)` : ""}`}
        >
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-brand-rose text-[11px] font-bold text-brand-violet ring-2 ring-background">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Link>

        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-3 rounded-full border bg-card p-1 pr-1 shadow-sm transition hover:bg-accent sm:pr-4" aria-label="Menu du profil">
            <UserAvatar profile={profile} className="size-9" />
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-sm font-semibold">{profile?.first_name || "Profil"}</span>
              <span className="block text-xs text-muted-foreground">{profile ? ROLE_LABELS[profile.role] : ""}</span>
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>
              <div className="font-display font-semibold">{fullName(profile)}</div>
              <div className="truncate text-xs text-muted-foreground">{profile?.email}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate("/settings?tab=profile")}>
              <User /> Mon profil
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate("/settings?tab=security")}>
              <Settings /> Mon compte
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate("/settings?tab=preferences")}>
              <SlidersHorizontal /> Préférences
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onSelect={() => void signOut()}>
              <LogOut /> Déconnexion
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
