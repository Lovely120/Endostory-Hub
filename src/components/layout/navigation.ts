import {
  BarChart3,
  Bell,
  CalendarDays,
  FileText,
  FolderKanban,
  LayoutGrid,
  ListChecks,
  Settings,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/types";

export interface NavItem {
  to: string;
  label: string;
  /** Libellé spécifique au chef de projet (vision limitée à son projet). */
  leadLabel?: string;
  icon: LucideIcon;
  roles: Role[];
  badge?: "ai" | "notifications";
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutGrid, roles: ["facilitator", "project_lead"] },
  { to: "/projects", label: "Projets", leadLabel: "Mon projet", icon: FolderKanban, roles: ["facilitator", "project_lead"] },
  { to: "/tasks", label: "Tâches", icon: ListChecks, roles: ["facilitator", "project_lead"] },
  { to: "/calendar", label: "Calendrier", icon: CalendarDays, roles: ["facilitator", "project_lead"] },
  { to: "/team", label: "Équipe", icon: Users, roles: ["facilitator"] },
  { to: "/documents", label: "Documents", icon: FileText, roles: ["facilitator", "project_lead"] },
  { to: "/kpi", label: "KPI", icon: BarChart3, roles: ["facilitator", "project_lead"] },
  { to: "/assistant", label: "Assistant IA", icon: Sparkles, roles: ["facilitator", "project_lead"], badge: "ai" },
  { to: "/notifications", label: "Notifications", icon: Bell, roles: ["facilitator", "project_lead"], badge: "notifications" },
  { to: "/settings", label: "Paramètres", icon: Settings, roles: ["facilitator", "project_lead"] },
];

export const PAGE_TITLES: Record<string, string> = {
  "": "Dashboard",
  projects: "Projets",
  tasks: "Tâches",
  calendar: "Calendrier",
  team: "Équipe",
  documents: "Documents",
  kpi: "KPI",
  assistant: "Assistant IA",
  notifications: "Notifications",
  settings: "Paramètres",
};
