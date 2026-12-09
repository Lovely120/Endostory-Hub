import { useMemo, useRef, useState } from "react";
import { Archive, Download, File, FileImage, FileSpreadsheet, FileText, Loader2, Presentation, Search, Trash2, Upload, type LucideIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { DocumentRecord, DocumentType } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { useAppMutation, useDocuments, useProjects } from "@/hooks/useData";
import { deleteDocument, getDownloadUrl, MAX_DOCUMENT_SIZE, uploadDocument } from "@/services/documents";
import { cn } from "@/utils/cn";
import { errorMessage, formatBytes, formatDate, fullName } from "@/utils/format";
import { DOCUMENT_TYPES } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Badge, Skeleton } from "@/components/ui/display";
import { NativeSelect } from "@/components/ui/form-controls";
import { ConfirmDialog } from "@/components/ui/overlays";
import { EmptyState, ErrorState } from "@/components/common";

const TYPE_ICONS: Record<DocumentType, LucideIcon> = {
  pdf: FileText,
  image: FileImage,
  office: FileText,
  spreadsheet: FileSpreadsheet,
  presentation: Presentation,
  archive: Archive,
  other: File,
};

export function DocumentsPanel({ projectId, initialQuery = "" }: { projectId?: string | null; initialQuery?: string }) {
  const { profile, isFacilitator, leadProjectId, memberships } = useAuth();
  const qc = useQueryClient();
  const fixed = projectId !== undefined;
  const { data: projects = [] } = useProjects();
  const { data: documents = [], isLoading, error, refetch } = useDocuments(fixed ? projectId : undefined);
  const [query, setQuery] = useState(initialQuery);
  const [type, setType] = useState<"all" | DocumentType>("all");
  const [filterProject, setFilterProject] = useState("all");
  const [uploadProject, setUploadProject] = useState<string>(projectId ?? (isFacilitator ? "" : leadProjectId ?? ""));
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [toDelete, setToDelete] = useState<DocumentRecord | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter(
      (d) =>
        (!q || d.name.toLowerCase().includes(q)) &&
        (type === "all" || d.file_type === type) &&
        (fixed || filterProject === "all" || (filterProject === "general" ? !d.project_id : d.project_id === filterProject)),
    );
  }, [documents, query, type, filterProject, fixed]);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const target = fixed ? projectId ?? null : uploadProject || null;
    if (!isFacilitator && !target) {
      toast.error("Choisissez le projet auquel associer le document.");
      return;
    }
    const list = Array.from(files);
    setUploading(list.length);
    let ok = 0;
    for (const file of list) {
      try {
        await uploadDocument(file, target);
        ok += 1;
      } catch (e) {
        toast.error(`${file.name} : ${errorMessage(e)}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (ok) toast.success(`${ok} document${ok > 1 ? "s" : ""} importé${ok > 1 ? "s" : ""}`);
    void qc.invalidateQueries({ queryKey: ["documents"] });
    void qc.invalidateQueries({ queryKey: ["activity"] });
    if (inputRef.current) inputRef.current.value = "";
  };

  const download = async (doc: DocumentRecord) => {
    try {
      const url = await getDownloadUrl(doc);
      window.location.assign(url);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const remove = useAppMutation((doc: DocumentRecord) => deleteDocument(doc), {
    success: "Document supprimé",
    invalidate: [["documents"], ["activity"]],
    onSuccess: () => setToDelete(null),
  });

  const canDelete = (d: DocumentRecord) =>
    isFacilitator || d.uploaded_by === profile?.id || memberships.some((m) => m.project_id === d.project_id && m.project_role === "lead");

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-[20px] border-2 border-dashed px-6 py-10 text-center transition",
          dragging ? "border-brand-mauve bg-brand-rose/10" : "border-border",
        )}
      >
        <div className="flex size-16 items-center justify-center rounded-2xl bg-brand-diag text-white shadow-glow">
          {uploading > 0 ? <Loader2 className="size-7 animate-spin" /> : <Upload className="size-7" />}
        </div>
        <h3 className="mt-4 font-display text-lg font-semibold">{uploading > 0 ? `Import en cours (${uploading})…` : "Glissez vos fichiers ici"}</h3>
        <p className="mt-1 text-sm text-muted-foreground">ou importez-les depuis votre appareil · PDF, images, bureautique, tableurs, présentations, archives · {formatBytes(MAX_DOCUMENT_SIZE)} max.</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {!fixed && (
            <NativeSelect aria-label="Projet associé" value={uploadProject} onChange={(e) => setUploadProject(e.target.value)} className="w-56">
              {isFacilitator && <option value="">EndoStory (général)</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </NativeSelect>
          )}
          <Button onClick={() => inputRef.current?.click()} disabled={uploading > 0}>
            <Upload /> Importer
          </Button>
          <input ref={inputRef} type="file" multiple className="sr-only" onChange={(e) => void handleFiles(e.target.files)} aria-label="Choisir des fichiers" />
        </div>
      </div>

      <div className="flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un document…"
            aria-label="Rechercher un document"
            className="h-11 w-full rounded-full border bg-card pl-11 pr-4 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <NativeSelect aria-label="Filtrer par type" value={type} onChange={(e) => setType(e.target.value as typeof type)} className="md:w-48">
          <option value="all">Tous les types</option>
          {Object.entries(DOCUMENT_TYPES).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </NativeSelect>
        {!fixed && projects.length > 1 && (
          <NativeSelect aria-label="Filtrer par projet" value={filterProject} onChange={(e) => setFilterProject(e.target.value)} className="md:w-52">
            <option value="all">Tous les projets</option>
            {isFacilitator && <option value="general">EndoStory (général)</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </NativeSelect>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !visible.length ? (
        <EmptyState icon={FileText} title={documents.length ? "Aucun document ne correspond" : "Aucun document pour l'instant"} description={documents.length ? "Modifiez vos filtres." : "Les documents importés apparaîtront ici."} />
      ) : (
        <div className="card-surface overflow-hidden">
          <table className="w-full text-sm">
            <caption className="sr-only">Documents</caption>
            <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">Nom</th>
                <th scope="col" className="hidden px-3 py-3 font-medium md:table-cell">Type</th>
                <th scope="col" className="hidden px-3 py-3 font-medium sm:table-cell">Taille</th>
                {!fixed && <th scope="col" className="hidden px-3 py-3 font-medium lg:table-cell">Projet</th>}
                <th scope="col" className="hidden px-3 py-3 font-medium lg:table-cell">Auteur</th>
                <th scope="col" className="hidden px-3 py-3 font-medium md:table-cell">Importé le</th>
                <th scope="col" className="px-5 py-3 text-right font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visible.map((d) => {
                const Icon = TYPE_ICONS[d.file_type];
                return (
                  <tr key={d.id} className="transition hover:bg-accent/40">
                    <td className="px-5 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-rose/20 text-brand-mauve">
                          <Icon className="size-4" />
                        </span>
                        <span className="truncate font-medium" title={d.name}>{d.name}</span>
                      </div>
                    </td>
                    <td className="hidden px-3 py-3 md:table-cell"><Badge className="bg-muted text-muted-foreground">{DOCUMENT_TYPES[d.file_type]}</Badge></td>
                    <td className="hidden px-3 py-3 tabular-nums text-muted-foreground sm:table-cell">{formatBytes(d.file_size)}</td>
                    {!fixed && <td className="hidden px-3 py-3 lg:table-cell">{d.project?.name ?? "EndoStory"}</td>}
                    <td className="hidden px-3 py-3 text-muted-foreground lg:table-cell">{d.uploader ? fullName(d.uploader) : "—"}</td>
                    <td className="hidden px-3 py-3 text-muted-foreground md:table-cell">{formatDate(d.created_at)}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" onClick={() => void download(d)} aria-label={`Télécharger ${d.name}`}>
                          <Download />
                        </Button>
                        {canDelete(d) && (
                          <Button variant="ghost" size="icon-sm" className="text-destructive" onClick={() => setToDelete(d)} aria-label={`Supprimer ${d.name}`}>
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Supprimer ce document ?"
        description={`« ${toDelete?.name ?? ""} » sera définitivement supprimé du stockage.`}
        confirmLabel="Supprimer"
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete)}
      />
    </div>
  );
}
