import { useSearchParams } from "react-router-dom";
import { useDocuments } from "@/hooks/useData";
import { PageHeader } from "@/components/common";
import { DocumentsPanel } from "@/components/documents/DocumentsPanel";

export default function DocumentsPage() {
  const [params] = useSearchParams();
  const { data = [] } = useDocuments();
  return (
    <>
      <PageHeader title="Documents" subtitle={`${data.length} fichier${data.length > 1 ? "s" : ""} · stockage privé sécurisé`} />
      <DocumentsPanel initialQuery={params.get("q") ?? ""} />
    </>
  );
}
