// Vérification de bout en bout des critères de validation, via l'API réelle
// (Auth, PostgREST, Storage, Edge Functions) — comme le ferait un attaquant
// qui contourne le frontend.
//
// Usage (stack locale) :
//   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/e2e-check.mjs
// La clé service_role sert UNIQUEMENT à définir le mot de passe du compte invité
// (l'équivalent du clic sur le lien d'invitation reçu par email).

const URL_ = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const FAC_EMAIL = process.env.FAC_EMAIL ?? "facilitateur@endostory.local";
const FAC_PASSWORD = process.env.FAC_PASSWORD ?? "EndoStory2026!";
if (!ANON || !SERVICE) {
  console.error("SUPABASE_ANON_KEY et SUPABASE_SERVICE_ROLE_KEY sont requis.");
  process.exit(2);
}

let failures = 0;
const check = (ok, label, extra = "") => {
  console.log(`${ok ? "✔" : "✘"} ${label}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures += 1;
};

async function api(path, { token, method = "GET", body, headers = {} } = {}) {
  const res = await fetch(`${URL_}${path}`, {
    method,
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${token ?? ANON}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === "string" || body instanceof Uint8Array ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

async function login(email, password) {
  const r = await api("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
  if (r.status !== 200) throw new Error(`Connexion impossible pour ${email} : ${JSON.stringify(r.data)}`);
  return r.data.access_token;
}

const stamp = Date.now();
const leadEmail = `chef.${stamp}@endostory.local`;
const leadPassword = `Chef-${stamp}-Ok`;

// 1. Le facilitateur se connecte et voit les six projets
const fac = await login(FAC_EMAIL, FAC_PASSWORD);
check(true, "Un facilitateur peut se connecter");
const projects = (await api("/rest/v1/projects?select=id,slug,name&archived_at=is.null", { token: fac })).data;
const bySlug = Object.fromEntries(projects.map((p) => [p.slug, p]));
const six = ["endopulse", "endocom", "mediajeune", "certibloom", "endoleague", "inca"];
check(six.every((s) => bySlug[s]), "Il consulte les six projets EndoStory", projects.map((p) => p.name).join(", "));

// 2. Il crée un projet
const created = await api("/rest/v1/projects", { token: fac, method: "POST", body: { name: `Projet test ${stamp}`, slug: `projet-test-${stamp}` } });
check(created.status === 201, "Il peut créer un nouveau projet", `HTTP ${created.status}`);
const testProject = created.data?.[0];

// 3. Il invite un chef de projet (Edge Function, clé admin côté serveur uniquement)
const inv = await api("/functions/v1/admin-users", {
  token: fac,
  method: "POST",
  body: { action: "invite", email: leadEmail, first_name: "Chef", last_name: "Test", role: "project_lead", project_id: testProject.id },
});
check(inv.status === 200 && inv.data?.user_id, "Il peut inviter un chef de projet et l'associer au projet", `HTTP ${inv.status} ${inv.status !== 200 ? JSON.stringify(inv.data) : ""}`);
const leadId = inv.data?.user_id;

// (simulation du clic sur le lien d'invitation : définition du mot de passe)
await fetch(`${URL_}/auth/v1/admin/users/${leadId}`, {
  method: "PUT",
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" },
  body: JSON.stringify({ password: leadPassword, email_confirm: true }),
});

// 4. Le chef de projet se connecte et ne voit que son projet
const lead = await login(leadEmail, leadPassword);
check(true, "Le chef de projet peut se connecter");
const leadProjects = (await api("/rest/v1/projects?select=id,name", { token: lead })).data;
check(leadProjects.length === 1 && leadProjects[0].id === testProject.id, "Il voit uniquement son projet", leadProjects.map((p) => p.name).join(", "));
const direct = (await api(`/rest/v1/projects?id=eq.${bySlug.endopulse.id}`, { token: lead })).data;
check(Array.isArray(direct) && direct.length === 0, "Appel direct à l'API sur un autre projet (id dans l'URL) : aucune donnée");
const hack = await api(`/rest/v1/projects?id=eq.${bySlug.endopulse.id}`, { token: lead, method: "PATCH", body: { description: "hack" } });
check(Array.isArray(hack.data) && hack.data.length === 0, "Modification d'un autre projet : aucune ligne affectée", `HTTP ${hack.status}`);

// 5. Il crée et modifie ses tâches, crée des événements
const t = await api("/rest/v1/tasks", { token: lead, method: "POST", body: { project_id: testProject.id, title: "Préparer le pitch", priority: "high", due_date: "2026-11-15" } });
check(t.status === 201, "Il peut créer une tâche", `HTTP ${t.status}`);
const taskId = t.data?.[0]?.id;
const upd = await api(`/rest/v1/tasks?id=eq.${taskId}`, { token: lead, method: "PATCH", body: { status: "done" } });
check(upd.status === 200 && upd.data?.[0]?.completed_at, "Il peut modifier/terminer sa tâche (completed_at renseigné)");
const otherTask = await api("/rest/v1/tasks", { token: lead, method: "POST", body: { project_id: bySlug.endocom.id, title: "intrusion" } });
check(otherTask.status === 403, "Création de tâche dans un autre projet refusée", `HTTP ${otherTask.status}`);
const ev = await api("/rest/v1/events", { token: lead, method: "POST", body: { project_id: testProject.id, title: "Point d'équipe", type: "meeting", start_at: "2026-11-05T09:00:00Z" } });
check(ev.status === 201, "Il peut créer un événement de son projet", `HTTP ${ev.status}`);
const escal = await api(`/rest/v1/profiles?id=eq.${leadId}`, { token: lead, method: "PATCH", body: { role: "facilitator" } });
check(escal.status === 401 || escal.status === 403, "Il ne peut pas s'attribuer le rôle facilitateur", `HTTP ${escal.status}`);
const adminFn = await api("/functions/v1/admin-users", { token: lead, method: "POST", body: { action: "set_role", user_id: leadId, role: "facilitator" } });
check(adminFn.status === 403, "L'Edge Function d'administration refuse un chef de projet", `HTTP ${adminFn.status}`);

// 6. Le facilitateur voit les modifications, la progression est recalculée
const facView = (await api(`/rest/v1/projects?id=eq.${testProject.id}&select=progress,progress_mode`, { token: fac })).data?.[0];
check(facView?.progress === 100, "Le facilitateur voit la progression recalculée depuis les tâches", `${facView?.progress}% (${facView?.progress_mode})`);
const facTasks = (await api(`/rest/v1/tasks?project_id=eq.${testProject.id}&select=title`, { token: fac })).data;
check(facTasks.length === 1, "Le facilitateur voit les tâches créées par le chef de projet");
const notifs = (await api("/rest/v1/notifications?select=type,title", { token: fac })).data;
check(notifs.some((n) => n.type === "new_event"), "Notification « nouvel événement » reçue par le facilitateur");

// 7. Documents stockés de manière sécurisée
const up = await api(`/storage/v1/object/documents/${testProject.id}/test.txt`, { token: lead, method: "POST", body: "contenu", headers: { "Content-Type": "text/plain" } });
check(up.status === 200, "Le chef de projet importe un document dans son projet", `HTTP ${up.status}`);
const upOther = await api(`/storage/v1/object/documents/${bySlug.endocom.id}/x.txt`, { token: lead, method: "POST", body: "x", headers: { "Content-Type": "text/plain" } });
check(upOther.status >= 400, "Import dans le dossier d'un autre projet refusé", `HTTP ${upOther.status}`);
const pub = await fetch(`${URL_}/storage/v1/object/public/documents/${testProject.id}/test.txt`);
check(pub.status >= 400, "Le fichier n'est pas accessible publiquement", `HTTP ${pub.status}`);
const anonRead = await api("/rest/v1/projects?select=id", {});
check(Array.isArray(anonRead.data) ? anonRead.data.length === 0 : anonRead.status >= 400, "Un visiteur non connecté ne lit aucune donnée");

// 8. Assistant IA : état explicite si non configuré
const ai = await api("/functions/v1/ai-assistant", { token: lead, method: "POST", body: { action: "status" } });
check(ai.status === 200 && typeof ai.data?.configured === "boolean", "L'assistant IA expose son état de configuration", JSON.stringify(ai.data));

// Nettoyage
await api(`/storage/v1/object/documents`, { token: fac, method: "DELETE", body: { prefixes: [`${testProject.id}/test.txt`] } });
await api(`/rest/v1/projects?id=eq.${testProject.id}`, { token: fac, method: "DELETE" });
await fetch(`${URL_}/auth/v1/admin/users/${leadId}`, { method: "DELETE", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });

console.log(failures ? `\n${failures} échec(s).` : "\nTous les critères vérifiés.");
process.exit(failures ? 1 : 0);
