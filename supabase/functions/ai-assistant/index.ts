// Edge Function : copilote IA EndoStory.
// - La clé ANTHROPIC_API_KEY reste côté serveur (secret Supabase).
// - Le contexte métier est lu avec le JWT de l'utilisateur : RLS garantit qu'on
//   ne transmet au modèle QUE les données auxquelles il a accès.
// - Le modèle ne modifie jamais la base : il peut proposer des tâches, que
//   l'utilisateur doit confirmer dans l'interface.
import { bearerToken, db, getCaller } from "../_shared/auth.ts";
import { corsHeaders, json } from "../_shared/cors.ts";

const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
const model = Deno.env.get("AI_MODEL") ?? "claude-opus-5-5";
const effort = Deno.env.get("AI_EFFORT") ?? "medium";
const MAX_HISTORY = 20;
const MAX_MESSAGE_CHARS = 4000;

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface ProposedTask {
  title: string;
  description?: string;
  priority?: "low" | "normal" | "high" | "urgent";
  due_date?: string;
  project_id?: string | null;
}

const SYSTEM_PROMPT = `Tu es le copilote d'EndoStory Hub, l'outil de pilotage d'EndoStory, un incubateur de projets étudiants (santé digitale, endométriose, empowerment féminin, tech à impact social).

Ton rôle : résumer l'avancement, identifier les tâches en retard et les risques, proposer des plans d'action, des roadmaps et des priorités, analyser les KPI disponibles, préparer des réunions.

Règles impératives :
- Tu ne t'appuies que sur les données fournies dans <donnees>. Tu n'inventes jamais de chiffre, de personne, de résultat ni de KPI.
- Si une donnée nécessaire est absente ou vide, dis-le explicitement (par exemple « aucun KPI n'a encore été renseigné pour ce projet ») puis propose comment la collecter.
- Distingue clairement les faits (issus des données) de tes suggestions.
- Tu ne modifies rien toi-même. Si tu proposes des tâches concrètes à créer, ajoute À LA FIN de ta réponse un bloc unique :
<propositions>{"tasks":[{"title":"...","description":"...","priority":"low|normal|high|urgent","due_date":"AAAA-MM-JJ ou null","project_id":"uuid d'un projet présent dans les données ou null"}]}</propositions>
  L'utilisateur choisira lesquelles créer. N'ajoute ce bloc que si des tâches sont pertinentes (8 au maximum).
- Réponds en français, de façon concise et structurée (titres courts, listes), en tutoyant l'utilisateur.`;

function isChatMessage(m: unknown): m is ChatMessage {
  if (typeof m !== "object" || m === null) return false;
  const r = m as Record<string, unknown>;
  return (r.role === "user" || r.role === "assistant") && typeof r.content === "string";
}

interface ProjectRow { id: string; name: string }
interface EventRow { project_id: string | null }
interface KpiRow { project_id: string; name: string; unit: string; target_value: number | null; kpi_values: { value: number; recorded_at: string }[] }

// Toutes les lectures utilisent le JWT de l'utilisateur : RLS filtre ce qui est transmis au modèle.
async function buildContext(token: string, projectId: string | null) {
  const q = db(token);
  const today = new Date();
  const past = new Date(today.getTime() - 30 * 86400000).toISOString();
  const future = new Date(today.getTime() + 90 * 86400000).toISOString();

  const projects = await q.select<ProjectRow>(
    "projects",
    `archived_at=is.null${projectId ? `&id=eq.${projectId}` : ""}&select=id,name,category,description,objectives,status,progress,progress_mode,start_date,end_date`,
  );
  const ids = projects.map((p) => p.id);
  const inIds = `in.(${(ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]).join(",")})`;

  const [tasks, events, kpis, members] = await Promise.all([
    q.select("tasks", `status=neq.cancelled&project_id=${inIds}&select=title,status,priority,due_date,due_time,project_id,assignee:profiles!tasks_assigned_to_fkey(first_name,last_name)&order=due_date.asc.nullslast&limit=300`),
    q.select<EventRow>("events", `start_at=gte.${encodeURIComponent(past)}&start_at=lte.${encodeURIComponent(future)}&select=title,type,start_at,end_at,project_id&order=start_at&limit=100`),
    q.select<KpiRow>("kpi_definitions", `project_id=${inIds}&select=name,unit,target_value,project_id,kpi_values(value,recorded_at)`),
    q.select("project_members", `project_id=${inIds}&select=project_id,project_role,profile:profiles(first_name,last_name)`),
  ]);

  const eventsFiltered = events.filter((e) => !projectId || e.project_id === projectId);
  const kpiData = kpis.map((k) => {
    const values = [...(k.kpi_values ?? [])].sort((a, b) => b.recorded_at.localeCompare(a.recorded_at));
    return {
      project_id: k.project_id,
      name: k.name,
      unit: k.unit,
      target_value: k.target_value,
      latest: values[0] ?? null,
      history_count: values.length,
    };
  });

  return {
    date_du_jour: today.toISOString().slice(0, 10),
    projets: projects,
    membres: members,
    taches: tasks,
    evenements: eventsFiltered,
    kpi: kpiData,
  };
}

function extractProposals(text: string, allowedProjectIds: Set<string>): { reply: string; tasks: ProposedTask[] } {
  const match = text.match(/<propositions>([\s\S]*?)<\/propositions>/);
  if (!match) return { reply: text.trim(), tasks: [] };
  const reply = text.replace(match[0], "").trim();
  try {
    const parsed = JSON.parse(match[1]) as { tasks?: unknown };
    const tasks = (Array.isArray(parsed.tasks) ? parsed.tasks : [])
      .filter((t): t is ProposedTask => typeof t === "object" && t !== null && typeof (t as ProposedTask).title === "string")
      .slice(0, 8)
      .map((t) => ({
        title: t.title.slice(0, 200),
        description: typeof t.description === "string" ? t.description.slice(0, 2000) : "",
        priority: ["low", "normal", "high", "urgent"].includes(t.priority ?? "") ? t.priority : "normal",
        due_date: typeof t.due_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.due_date) ? t.due_date : undefined,
        // On n'accepte qu'un projet réellement visible par l'utilisateur.
        project_id: t.project_id && allowedProjectIds.has(t.project_id) ? t.project_id : null,
      }));
    return { reply, tasks };
  } catch {
    return { reply, tasks: [] };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const caller = await getCaller(req);
  if (!caller) return json({ error: "Authentification requise" }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Corps de requête invalide" }, 400);
  }

  if (body.action === "status") return json({ configured: Boolean(apiKey), model: apiKey ? model : null });
  if (!apiKey) return json({ configured: false, error: "Assistant IA non configuré" }, 503);

  const history = Array.isArray(body.messages) ? body.messages.filter(isChatMessage) : [];
  const messages = history
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_CHARS) }));
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return json({ error: "Message utilisateur manquant" }, 400);
  }
  const projectId = typeof body.project_id === "string" && /^[0-9a-f-]{36}$/i.test(body.project_id) ? body.project_id : null;

  const context = await buildContext(bearerToken(req)!, projectId);
  const allowed = new Set(context.projets.map((p) => p.id));
  const roleLabel = caller.role === "facilitator"
    ? "facilitateur (vision sur tous les projets de l'incubateur)"
    : "chef de projet (vision limitée à son projet)";

  // Le contexte est placé dans le premier message utilisateur pour garder le prompt système stable (cache).
  const contextBlock = `<donnees>\nUtilisateur : ${caller.first_name || "—"}, ${roleLabel}.\n${JSON.stringify(context)}\n</donnees>`;
  const [first, ...rest] = messages;
  const apiMessages: ChatMessage[] = [
    { role: "user", content: `${contextBlock}\n\n${first.content}` },
    ...rest,
  ];
  if (apiMessages[0].role !== "user") return json({ error: "Historique invalide" }, 400);

  // SDK chargé à la demande : la fonction démarre (et répond à "status") même sans clé.
  const sdk = await import("npm:@anthropic-ai/sdk").catch((e) => {
    console.error("Chargement du SDK Anthropic impossible", e);
    return null;
  });
  if (!sdk) return json({ error: "Le module IA n'a pas pu être chargé sur le serveur" }, 502);
  const AnthropicSDK = sdk.default;
  const client = new AnthropicSDK({ apiKey });
  try {
    const params = {
      model,
      max_tokens: 16000,
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: apiMessages,
      output_config: { effort },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    } as unknown as Parameters<typeof client.beta.messages.create>[0];
    const response = await client.beta.messages.create(params);

    if (response.stop_reason === "refusal") {
      return json({ reply: "Je ne peux pas répondre à cette demande. Reformule-la en lien avec le pilotage des projets.", tasks: [] });
    }
    const text = response.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("")
      .trim();
    const { reply, tasks } = extractProposals(text, allowed);
    return json({ reply: reply || "Je n'ai pas pu générer de réponse.", tasks, truncated: response.stop_reason === "max_tokens" });
  } catch (e) {
    if (e instanceof AnthropicSDK.AuthenticationError) return json({ error: "Clé API IA invalide" }, 502);
    if (e instanceof AnthropicSDK.RateLimitError) return json({ error: "Limite d'utilisation de l'IA atteinte, réessaie dans un instant" }, 429);
    if (e instanceof AnthropicSDK.APIError) {
      console.error("Anthropic API error", e.status, e.message);
      return json({ error: "Le service IA est momentanément indisponible" }, 502);
    }
    console.error(e);
    return json({ error: "Erreur serveur" }, 500);
  }
});
