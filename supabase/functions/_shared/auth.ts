// Accès Supabase sans dépendance : appels HTTP directs à Auth (GoTrue) et PostgREST.
// Pas de téléchargement de paquet au démarrage du worker : boot rapide et fiable.

export interface Caller {
  id: string;
  email: string;
  role: "facilitator" | "project_lead";
  first_name: string;
  is_active: boolean;
}

const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

export class SupabaseHttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(path: string, token: string, apikey: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${url}${path}`, {
    ...init,
    headers: {
      apikey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new SupabaseHttpError(res.status, data?.msg ?? data?.message ?? data?.error_description ?? `HTTP ${res.status}`);
  }
  return data as T;
}

/** Client PostgREST minimal. `asUser` : requêtes soumises à RLS ; sinon service_role (contourne RLS). */
export function db(token: string | null) {
  const bearer = token ?? serviceKey;
  const apikey = token ? anonKey : serviceKey;
  return {
    select: <T>(table: string, query: string) => call<T[]>(`/rest/v1/${table}?${query}`, bearer, apikey),
    insert: <T>(table: string, body: unknown) =>
      call<T[]>(`/rest/v1/${table}`, bearer, apikey, { method: "POST", body: JSON.stringify(body), headers: { Prefer: "return=representation" } }),
    update: <T>(table: string, query: string, body: unknown) =>
      call<T[]>(`/rest/v1/${table}?${query}`, bearer, apikey, { method: "PATCH", body: JSON.stringify(body), headers: { Prefer: "return=representation" } }),
    count: async (table: string, query: string) => {
      const res = await fetch(`${url}/rest/v1/${table}?${query}&select=id`, {
        method: "HEAD",
        headers: { apikey, Authorization: `Bearer ${bearer}`, Prefer: "count=exact" },
      });
      return Number(res.headers.get("content-range")?.split("/")[1] ?? 0);
    },
  };
}

/** API d'administration Auth (service_role, serveur uniquement). */
export const authAdmin = {
  invite: (email: string, data: Record<string, unknown>, redirectTo: string) =>
    call<{ id: string }>(`/auth/v1/invite?redirect_to=${encodeURIComponent(redirectTo)}`, serviceKey, serviceKey, {
      method: "POST",
      body: JSON.stringify({ email, data }),
    }),
  updateUser: (id: string, attrs: Record<string, unknown>) =>
    call<unknown>(`/auth/v1/admin/users/${id}`, serviceKey, serviceKey, { method: "PUT", body: JSON.stringify(attrs) }),
};

export function bearerToken(req: Request): string | null {
  return req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") || null;
}

/** Vérifie le JWT auprès d'Auth et renvoie le profil de l'appelant (null si non authentifié ou désactivé). */
export async function getCaller(req: Request): Promise<Caller | null> {
  const token = bearerToken(req);
  if (!token) return null;
  try {
    const user = await call<{ id: string }>("/auth/v1/user", token, anonKey);
    const [profile] = await db(null).select<Caller>("profiles", `id=eq.${user.id}&select=id,email,role,first_name,is_active`);
    return profile && profile.is_active ? profile : null;
  } catch {
    return null;
  }
}
