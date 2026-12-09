import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { EmptyState } from "@/components/common";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <EmptyState
      icon={Compass}
      title="Page introuvable"
      description="Cette page n'existe pas ou vous n'y avez pas accès."
      action={
        <Button asChild>
          <Link to="/">Retour au dashboard</Link>
        </Button>
      }
    />
  );
}
