import { format, formatDistanceToNow, isValid, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import type { DocumentType, ProfileSummary } from "@/types";

export function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = typeof value === "string" ? parseISO(value) : value;
  return isValid(d) ? d : null;
}

export function formatDate(value: string | Date | null | undefined, pattern = "d MMM yyyy"): string {
  const d = toDate(value);
  return d ? format(d, pattern, { locale: fr }) : "—";
}

export function formatTime(value: string | null | undefined): string {
  if (!value) return "";
  return value.slice(0, 5);
}

export function fromNow(value: string | null | undefined): string {
  const d = toDate(value);
  return d ? formatDistanceToNow(d, { addSuffix: true, locale: fr }) : "";
}

/** Date locale au format AAAA-MM-JJ (évite les décalages UTC de toISOString). */
export function isoDay(d: Date = new Date()): string {
  return format(d, "yyyy-MM-dd");
}

export function fullName(p: Pick<ProfileSummary, "first_name" | "last_name"> | null | undefined): string {
  if (!p) return "Non attribué";
  return `${p.first_name} ${p.last_name}`.trim() || "Sans nom";
}

export function initials(p: Pick<ProfileSummary, "first_name" | "last_name"> | null | undefined, fallback = "?"): string {
  if (!p) return fallback;
  const value = `${p.first_name?.[0] ?? ""}${p.last_name?.[0] ?? ""}`.toUpperCase();
  return value || fallback;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function detectDocumentType(fileName: string, mime: string): DocumentType {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (mime.startsWith("image/")) return "image";
  if (["xls", "xlsx", "csv", "ods", "numbers"].includes(ext)) return "spreadsheet";
  if (["ppt", "pptx", "odp", "key"].includes(ext)) return "presentation";
  if (["doc", "docx", "odt", "rtf", "txt", "md", "pages"].includes(ext)) return "office";
  if (["zip", "rar", "7z", "tar", "gz", "tgz"].includes(ext)) return "archive";
  return "other";
}

export function sanitizeFileName(name: string): string {
  const cleaned = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .slice(-120);
  return cleaned || "fichier";
}

export function errorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    const msg = error.message;
    if (msg.includes("row-level security") || msg.includes("permission denied")) {
      return "Action non autorisée pour votre rôle.";
    }
    if (msg.includes("duplicate key")) return "Cet élément existe déjà.";
    return msg;
  }
  return "Une erreur inattendue est survenue.";
}
