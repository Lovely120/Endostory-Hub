// Edge Function : administration des comptes (réservée aux facilitateurs).
// Les opérations privilégiées (invitation, rôle, activation) passent ici,
// avec la clé service_role qui ne quitte jamais le serveur.
import { authAdmin, db, getCaller, SupabaseHttpError } from "../_shared/auth.ts";
import { corsHeaders, json } from "../_shared/cors.ts";

type Role = "facilitator" | "project_lead";
const ROLES: Role[] = ["facilitator", "project_lead"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const caller = await getCaller(req);
  if (!caller) return json({ error: "Authentification requise" }, 401);
  if (caller.role !== "facilitator") return json({ error: "Action réservée aux facilitateurs" }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Corps de requête invalide" }, 400);
  }

  const admin = db(null);

  try {
    switch (body.action) {
      case "invite": {
        const email = String(body.email ?? "").trim().toLowerCase();
        const firstName = String(body.first_name ?? "").trim().slice(0, 80);
        const lastName = String(body.last_name ?? "").trim().slice(0, 80);
        const role = body.role as Role;
        const projectId = body.project_id ? String(body.project_id) : null;
        if (!EMAIL_RE.test(email)) return json({ error: "Adresse email invalide" }, 400);
        if (!firstName) return json({ error: "Le prénom est requis" }, 400);
        if (!ROLES.includes(role)) return json({ error: "Rôle invalide" }, 400);
        if (projectId && !UUID_RE.test(projectId)) return json({ error: "Projet invalide" }, 400);

        const existing = await admin.select("profiles", `email=eq.${encodeURIComponent(email)}&select=id`);
        if (existing.length) return json({ error: "Un compte existe déjà avec cet email" }, 409);

        if (projectId) {
          const [project] = await admin.select<{ id: string; archived_at: string | null }>("projects", `id=eq.${projectId}&select=id,archived_at`);
          if (!project) return json({ error: "Projet introuvable" }, 404);
          if (project.archived_at) return json({ error: "Projet archivé" }, 400);
          if (role === "project_lead") {
            const leads = await admin.select("project_members", `project_id=eq.${projectId}&project_role=eq.lead&select=id`);
            if (leads.length) return json({ error: "Ce projet a déjà un chef de projet" }, 409);
          }
        }

        const siteUrl = Deno.env.get("SITE_URL") ?? "http://localhost:5173";
        const invited = await authAdmin.invite(email, { first_name: firstName, last_name: lastName }, `${siteUrl}/reset-password`);
        const userId = invited.id;

        // Le profil est créé par trigger (rôle par défaut : chef de projet) ; seul le serveur peut fixer le rôle.
        await admin.update("profiles", `id=eq.${userId}`, { role, first_name: firstName, last_name: lastName });

        if (projectId) {
          await admin.insert("project_members", {
            project_id: projectId,
            user_id: userId,
            project_role: role === "project_lead" ? "lead" : "member",
          });
        }

        await admin.insert("notifications", {
          user_id: userId,
          type: "invitation",
          title: "Bienvenue sur EndoStory Hub",
          message: `${caller.first_name || "Un facilitateur"} vous a invité(e) à rejoindre l'incubateur.`,
          link: "/",
        });
        return json({ user_id: userId });
      }

      case "set_role": {
        const userId = String(body.user_id ?? "");
        const role = body.role as Role;
        if (!UUID_RE.test(userId) || !ROLES.includes(role)) return json({ error: "Paramètres invalides" }, 400);
        if (userId === caller.id) return json({ error: "Vous ne pouvez pas modifier votre propre rôle" }, 403);
        if (role === "project_lead") {
          const others = await admin.count("profiles", `role=eq.facilitator&is_active=eq.true&id=neq.${userId}`);
          if (!others) return json({ error: "Il doit rester au moins un facilitateur actif" }, 400);
        }
        await admin.update("profiles", `id=eq.${userId}`, { role });
        return json({ ok: true });
      }

      case "set_active": {
        const userId = String(body.user_id ?? "");
        const active = body.active === true;
        if (!UUID_RE.test(userId)) return json({ error: "Utilisateur invalide" }, 400);
        if (userId === caller.id) return json({ error: "Vous ne pouvez pas désactiver votre propre compte" }, 403);
        await admin.update("profiles", `id=eq.${userId}`, { is_active: active });
        // Bloque aussi la connexion côté Auth.
        await authAdmin.updateUser(userId, { ban_duration: active ? "none" : "876000h" });
        return json({ ok: true });
      }

      default:
        return json({ error: "Action inconnue" }, 400);
    }
  } catch (e) {
    if (e instanceof SupabaseHttpError) {
      const status = e.status === 422 || e.status === 409 ? 409 : e.status >= 500 ? 502 : 400;
      return json({ error: e.message }, status);
    }
    console.error(e);
    return json({ error: "Erreur serveur" }, 500);
  }
});
