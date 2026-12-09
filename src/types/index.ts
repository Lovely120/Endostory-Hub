export type Role = "facilitator" | "project_lead";
export type Availability = "available" | "busy" | "meeting" | "focus" | "away";
export type ThemePreference = "light" | "dark" | "system";

export type ProjectStatus = "to_initialize" | "in_progress" | "ahead" | "at_risk" | "late" | "done";
export type ProgressMode = "auto" | "manual";
export type TaskStatus = "todo" | "in_progress" | "waiting" | "done" | "cancelled";
export type TaskPriority = "low" | "normal" | "high" | "urgent";
export type EventType = "meeting" | "workshop" | "training" | "deadline" | "event" | "defense" | "other";
export type DocumentType = "pdf" | "image" | "office" | "spreadsheet" | "presentation" | "archive" | "other";
export type NotificationType =
  | "new_task"
  | "task_assigned"
  | "due_soon"
  | "overdue"
  | "new_event"
  | "invitation"
  | "project_update";

export interface NotificationPrefs {
  task_assigned: boolean;
  due_soon: boolean;
  overdue: boolean;
  new_event: boolean;
  project_update: boolean;
}

export interface Profile {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  avatar_url: string | null;
  job_title: string | null;
  role: Role;
  availability: Availability;
  theme: ThemePreference;
  notification_prefs: NotificationPrefs;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type ProfileSummary = Pick<Profile, "id" | "first_name" | "last_name" | "avatar_url" | "email">;

export interface ProjectMember {
  id: string;
  project_id: string;
  user_id: string;
  project_role: "lead" | "member";
  created_at: string;
  profile?: ProfileSummary | null;
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  objectives: string;
  status: ProjectStatus;
  progress: number;
  progress_mode: ProgressMode;
  color: string;
  start_date: string | null;
  end_date: string | null;
  archived_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  members?: ProjectMember[];
}

export interface Task {
  id: string;
  project_id: string | null;
  title: string;
  description: string;
  assigned_to: string | null;
  created_by: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  position: number;
  start_date: string | null;
  due_date: string | null;
  due_time: string | null;
  time_spent_hours: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  project?: Pick<Project, "id" | "name" | "color"> | null;
  assignee?: ProfileSummary | null;
}

export interface CalendarEvent {
  id: string;
  project_id: string | null;
  title: string;
  description: string;
  type: EventType;
  start_at: string;
  end_at: string | null;
  location: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  project?: Pick<Project, "id" | "name" | "color"> | null;
  organizer?: ProfileSummary | null;
}

export interface DocumentRecord {
  id: string;
  project_id: string | null;
  name: string;
  storage_path: string;
  file_type: DocumentType;
  mime_type: string | null;
  file_size: number;
  uploaded_by: string | null;
  created_at: string;
  project?: Pick<Project, "id" | "name"> | null;
  uploader?: ProfileSummary | null;
}

export interface KpiValue {
  id: string;
  kpi_id: string;
  value: number;
  recorded_at: string;
  created_by: string | null;
  created_at: string;
}

export interface KpiDefinition {
  id: string;
  project_id: string;
  name: string;
  unit: string;
  target_value: number | null;
  created_at: string;
  kpi_values?: KpiValue[];
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: NotificationType;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  user_id: string | null;
  project_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  created_at: string;
  actor?: ProfileSummary | null;
}

export interface ProgressSnapshot {
  id: string;
  project_id: string;
  progress: number;
  recorded_at: string;
}
