import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Loader2, ShieldAlert } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import type { Role } from "@/types";
import { EmptyState } from "@/components/common";

export function RequireAuth() {
  const { session, profile, loading } = useAuth();
  const location = useLocation();
  if (loading || (session && !profile)) {
    return (
      <div className="flex min-h-dvh items-center justify-center" role="status" aria-label="Chargement de la session">
        <Loader2 className="size-7 animate-spin text-brand-mauve" />
      </div>
    );
  }
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

/** Garde d'affichage : la vraie protection des données est assurée par RLS. */
export function RequireRole({ role }: { role: Role }) {
  const { profile } = useAuth();
  if (profile?.role !== role) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Accès réservé"
        description="Cette section est réservée aux facilitateurs de l'incubateur."
      />
    );
  }
  return <Outlet />;
}
