import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { getProfile } from "@/services/profiles";
import { refreshDeadlineNotifications } from "@/services/notifications";
import type { Profile, ProjectMember } from "@/types";

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  memberships: ProjectMember[];
  /** Projet principal du chef de projet (null pour un facilitateur ou si non attribué). */
  leadProjectId: string | null;
  isFacilitator: boolean;
  loading: boolean;
  accessError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [memberships, setMemberships] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);

  const loadProfile = useCallback(async (userId: string) => {
    const [p, m] = await Promise.all([
      getProfile(userId),
      supabase.from("project_members").select("*").eq("user_id", userId),
    ]);
    if (!p || !p.is_active) {
      setAccessError(p ? "Votre compte a été désactivé. Contactez un facilitateur." : "Profil introuvable.");
      await supabase.auth.signOut();
      setProfile(null);
      setMemberships([]);
      return;
    }
    setAccessError(null);
    setProfile(p);
    setMemberships((m.data ?? []) as ProjectMember[]);
    void refreshDeadlineNotifications();
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session) await loadProfile(data.session.user.id);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === "SIGNED_OUT") {
        setProfile(null);
        setMemberships([]);
      } else if (next && (event === "SIGNED_IN" || event === "USER_UPDATED")) {
        // Différé pour ne pas appeler Supabase dans le callback d'auth (recommandation supabase-js).
        setTimeout(() => void loadProfile(next.user.id), 0);
      }
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    setAccessError(null);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await loadProfile(data.user.id);
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session) await loadProfile(session.user.id);
  }, [session, loadProfile]);

  const value = useMemo<AuthState>(() => {
    const isFacilitator = profile?.role === "facilitator";
    const lead = memberships.find((m) => m.project_role === "lead") ?? memberships[0];
    return {
      session,
      profile,
      memberships,
      leadProjectId: isFacilitator ? null : lead?.project_id ?? null,
      isFacilitator,
      loading,
      accessError,
      signIn,
      signOut,
      refreshProfile,
    };
  }, [session, profile, memberships, loading, accessError, signIn, signOut, refreshProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>");
  return ctx;
}
