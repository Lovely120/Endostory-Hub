import { DOCUMENTS_BUCKET, supabase } from "@/integrations/supabase/client";
import type { DocumentRecord } from "@/types";
import { detectDocumentType, sanitizeFileName } from "@/utils/format";
import { PROFILE_SUMMARY, unwrap } from "./base";

export const MAX_DOCUMENT_SIZE = 20 * 1024 * 1024;

export async function listDocuments(projectId?: string | null): Promise<DocumentRecord[]> {
  let query = supabase
    .from("documents")
    .select(`*, project:projects(id, name), uploader:profiles!documents_uploaded_by_fkey(${PROFILE_SUMMARY})`)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (projectId) query = query.eq("project_id", projectId);
  return unwrap(await query) as DocumentRecord[];
}

/** Importe le fichier dans le bucket privé puis enregistre ses métadonnées. */
export async function uploadDocument(file: File, projectId: string | null): Promise<void> {
  if (file.size > MAX_DOCUMENT_SIZE) throw new Error(`« ${file.name} » dépasse la taille maximale de 20 Mo.`);
  const path = `${projectId ?? "general"}/${crypto.randomUUID()}-${sanitizeFileName(file.name)}`;
  const { error: uploadError } = await supabase.storage.from(DOCUMENTS_BUCKET).upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (uploadError) throw uploadError;

  const { error } = await supabase.from("documents").insert({
    project_id: projectId,
    name: file.name.slice(0, 255),
    storage_path: path,
    file_type: detectDocumentType(file.name, file.type),
    mime_type: file.type || null,
    file_size: file.size,
  });
  if (error) {
    await supabase.storage.from(DOCUMENTS_BUCKET).remove([path]);
    throw error;
  }
}

/** URL signée de courte durée : les fichiers ne sont jamais publics. */
export async function getDownloadUrl(doc: DocumentRecord): Promise<string> {
  const { data, error } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(doc.storage_path, 60, { download: doc.name });
  if (error) throw error;
  return data.signedUrl;
}

export async function deleteDocument(doc: DocumentRecord): Promise<void> {
  const { error } = await supabase.storage.from(DOCUMENTS_BUCKET).remove([doc.storage_path]);
  if (error) throw error;
  unwrap(await supabase.from("documents").delete().eq("id", doc.id));
}
