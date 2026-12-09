import type {
  Availability,
  DocumentType,
  EventType,
  NotificationType,
  ProjectStatus,
  Role,
  TaskPriority,
  TaskStatus,
} from "@/types";

export const ROLE_LABELS: Record<Role, string> = {
  facilitator: "Facilitateur",
  project_lead: "Chef de projet",
};

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; dot: string; badge: string; chart: string }> = {
  to_initialize: { label: "À initialiser", dot: "bg-slate-400", badge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200", chart: "#A69CB0" },
  in_progress: { label: "En cours", dot: "bg-brand-violet dark:bg-brand-rose", badge: "bg-brand-violet/10 text-brand-violet dark:bg-brand-rose/15 dark:text-brand-rose", chart: "#56007D" },
  ahead: { label: "En avance", dot: "bg-brand-turquoise", badge: "bg-brand-turquoise/25 text-[#0A5868] dark:text-brand-turquoise", chart: "#3CC9E6" },
  at_risk: { label: "À surveiller", dot: "bg-brand-rose", badge: "bg-brand-rose/25 text-[#8E1B79] dark:text-brand-rose", chart: "#FA93E0" },
  late: { label: "En retard", dot: "bg-rose-600", badge: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300", chart: "#E11D48" },
  done: { label: "Terminé", dot: "bg-brand-mauve", badge: "bg-brand-mauve/15 text-brand-mauve dark:text-[#E77DDB]", chart: "#B72AAC" },
};

export const TASK_STATUS: Record<TaskStatus, string> = {
  todo: "À faire",
  in_progress: "En cours",
  waiting: "En attente",
  done: "Terminée",
  cancelled: "Annulée",
};

export const TASK_PRIORITY: Record<TaskPriority, { label: string; dot: string; badge: string; rank: number }> = {
  low: { label: "Basse", dot: "bg-brand-turquoise", badge: "bg-brand-turquoise/20 text-[#0A5868] dark:text-brand-turquoise", rank: 0 },
  normal: { label: "Normale", dot: "bg-brand-rose", badge: "bg-brand-rose/20 text-[#8E1B79] dark:text-brand-rose", rank: 1 },
  high: { label: "Haute", dot: "bg-brand-mauve", badge: "bg-brand-mauve/15 text-brand-mauve dark:text-[#E77DDB]", rank: 2 },
  urgent: { label: "Urgente", dot: "bg-rose-600", badge: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300", rank: 3 },
};

export const EVENT_TYPES: Record<EventType, { label: string; chip: string; color: string }> = {
  meeting: { label: "Réunion", chip: "bg-brand-violet/10 text-brand-violet dark:bg-brand-violet/40 dark:text-white", color: "#56007D" },
  workshop: { label: "Atelier", chip: "bg-brand-mauve/15 text-brand-mauve dark:text-[#F0A6E8]", color: "#B72AAC" },
  training: { label: "Formation", chip: "bg-brand-turquoise/25 text-[#0A5868] dark:text-brand-turquoise", color: "#3CC9E6" },
  deadline: { label: "Échéance", chip: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300", color: "#E11D48" },
  event: { label: "Événement", chip: "bg-brand-rose/25 text-[#8E1B79] dark:text-brand-rose", color: "#FA93E0" },
  defense: { label: "Soutenance", chip: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", color: "#D97706" },
  other: { label: "Autre", chip: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200", color: "#64748B" },
};

export const DOCUMENT_TYPES: Record<DocumentType, string> = {
  pdf: "PDF",
  image: "Image",
  office: "Document",
  spreadsheet: "Tableur",
  presentation: "Présentation",
  archive: "Archive",
  other: "Autre",
};

export const AVAILABILITY: Record<Availability, { label: string; badge: string }> = {
  available: { label: "Disponible", badge: "bg-brand-turquoise/25 text-[#0A5868] dark:text-brand-turquoise" },
  busy: { label: "Occupé·e", badge: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
  meeting: { label: "En réunion", badge: "bg-brand-rose/25 text-[#8E1B79] dark:text-brand-rose" },
  focus: { label: "Focus", badge: "bg-brand-violet/10 text-brand-violet dark:bg-brand-violet/40 dark:text-white" },
  away: { label: "Absent·e", badge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200" },
};

export const NOTIFICATION_TYPES: Record<NotificationType, string> = {
  new_task: "Nouvelle tâche",
  task_assigned: "Tâche assignée",
  due_soon: "Échéance proche",
  overdue: "Tâche en retard",
  new_event: "Nouvel événement",
  invitation: "Invitation",
  project_update: "Mise à jour de projet",
};

/** KPI proposés par projet (configurables, sans valeur pré-remplie). */
export const SUGGESTED_KPIS: Record<string, { name: string; unit: string }[]> = {
  endopulse: [
    { name: "Utilisatrices inscrites", unit: "utilisatrices" },
    { name: "Fonctionnalités développées", unit: "fonctionnalités" },
    { name: "Tests réalisés", unit: "tests" },
  ],
  endocom: [
    { name: "Publications réalisées", unit: "publications" },
    { name: "Événements organisés", unit: "événements" },
    { name: "Croissance des réseaux sociaux", unit: "%" },
  ],
  mediajeune: [
    { name: "Articles publiés", unit: "articles" },
    { name: "Interviews réalisées", unit: "interviews" },
    { name: "Audience", unit: "vues" },
  ],
  certibloom: [
    { name: "Élèves accompagnés", unit: "élèves" },
    { name: "Certifications obtenues", unit: "certifications" },
    { name: "Taux de réussite", unit: "%" },
  ],
  endoleague: [
    { name: "Compétitions réalisées", unit: "compétitions" },
    { name: "Participants", unit: "participants" },
    { name: "Scores obtenus", unit: "points" },
  ],
  inca: [
    { name: "Scripts publiés", unit: "scripts" },
    { name: "Téléchargements", unit: "téléchargements" },
    { name: "Utilisateurs actifs", unit: "utilisateurs" },
  ],
};
