import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, CalendarRange, CheckCircle2, FileText, Lightbulb, ListPlus, Loader2, Mic, MicOff, Send, ShieldAlert, Sparkles, Target, TriangleAlert, Users } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { TASK_RELATED, useAppMutation, useProjects } from "@/hooks/useData";
import { askAssistant, getAiStatus, type ChatMessage, type ProposedTask } from "@/services/ai";
import { createTask } from "@/services/tasks";
import { cn } from "@/utils/cn";
import { errorMessage, formatDate } from "@/utils/format";
import { TASK_PRIORITY } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Badge, Skeleton } from "@/components/ui/display";
import { NativeSelect } from "@/components/ui/form-controls";
import { EmptyState } from "@/components/common";

interface Turn extends ChatMessage {
  tasks?: ProposedTask[];
  error?: boolean;
}

const SUGGESTIONS = [
  { icon: FileText, label: "Résumer les projets", prompt: "Résume l'avancement des projets en points clés, avec les faits marquants." },
  { icon: CalendarRange, label: "Générer une roadmap", prompt: "Génère une roadmap pour le prochain semestre à partir des données disponibles." },
  { icon: ListPlus, label: "Créer des tâches", prompt: "Propose 5 tâches concrètes et prioritaires à créer, avec une échéance réaliste." },
  { icon: BarChart3, label: "Analyser les KPI", prompt: "Analyse les KPI disponibles et indique les données manquantes." },
  { icon: Users, label: "Préparer une réunion", prompt: "Prépare l'ordre du jour de la prochaine réunion de suivi, à partir des tâches et échéances." },
  { icon: TriangleAlert, label: "Identifier les risques", prompt: "Identifie les risques : tâches en retard, projets bloqués, échéances proches." },
];

/** Rendu Markdown minimal (titres, listes, gras) sans HTML injecté. */
function RichText({ text }: { text: string }) {
  const inline = (s: string, key: number) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? <strong key={`${key}-${i}`}>{part.slice(2, -2)}</strong> : <span key={`${key}-${i}`}>{part}</span>,
    );
  return (
    <div className="space-y-2 text-[15px] leading-relaxed">
      {text.split("\n").map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        const h = line.match(/^#{1,4}\s+(.*)/);
        if (h) return <h3 key={i} className="pt-2 font-display font-semibold">{inline(h[1], i)}</h3>;
        const li = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
        if (li) return <div key={i} className="flex gap-2 pl-2"><span className="text-brand-mauve">•</span><span>{inline(li[1], i)}</span></div>;
        return <p key={i}>{inline(line, i)}</p>;
      })}
    </div>
  );
}

function ProposedTasks({ tasks, projects }: { tasks: ProposedTask[]; projects: { id: string; name: string }[] }) {
  const { isFacilitator, leadProjectId } = useAuth();
  const [created, setCreated] = useState<Set<number>>(new Set());
  const create = useAppMutation(
    ({ t }: { t: ProposedTask; i: number }) =>
      createTask({
        title: t.title,
        description: t.description ?? "",
        project_id: t.project_id ?? (isFacilitator ? null : leadProjectId),
        assigned_to: null,
        priority: t.priority ?? "normal",
        status: "todo",
        start_date: null,
        due_date: t.due_date ?? null,
        due_time: null,
        time_spent_hours: 0,
      }),
    { success: "Tâche créée", invalidate: TASK_RELATED, onSuccess: (_, { i }) => setCreated((s) => new Set(s).add(i)) },
  );
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-brand-mauve/40 p-4">
      <p className="mb-3 flex items-center gap-2 text-sm font-medium"><Lightbulb className="size-4 text-brand-mauve" /> Tâches proposées — rien n'est créé sans ta confirmation</p>
      <ul className="space-y-2">
        {tasks.map((t, i) => (
          <li key={i} className="flex flex-col gap-2 rounded-xl bg-muted/50 p-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <div className="font-medium">{t.title}</div>
              <div className="mt-1 flex flex-wrap gap-2 text-xs text-muted-foreground">
                {t.priority && <Badge className={TASK_PRIORITY[t.priority].badge}>{TASK_PRIORITY[t.priority].label}</Badge>}
                {t.due_date && <span>Échéance {formatDate(t.due_date)}</span>}
                <span>{projects.find((p) => p.id === t.project_id)?.name ?? (isFacilitator ? "EndoStory (général)" : "Mon projet")}</span>
              </div>
            </div>
            {created.has(i) ? (
              <Badge className="bg-brand-turquoise/25 text-[#0A5868] dark:text-brand-turquoise"><CheckCircle2 className="size-3" /> Créée</Badge>
            ) : (
              <Button size="sm" variant="outline" loading={create.isPending && create.variables?.i === i} onClick={() => create.mutate({ t, i })}>Créer la tâche</Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Dictée vocale (Web Speech API), si le navigateur la supporte.
type SpeechRecognitionLike = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null };
function getRecognition(): SpeechRecognitionLike | null {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

export default function AssistantPage() {
  const { profile, isFacilitator, leadProjectId } = useAuth();
  const location = useLocation();
  const { data: projects = [] } = useProjects();
  const status = useQuery({ queryKey: ["ai-status"], queryFn: getAiStatus, staleTime: 60_000, retry: false });
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [scope, setScope] = useState<string>(isFacilitator ? "" : leadProjectId ?? "");
  const [listening, setListening] = useState(false);
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const autoSent = useRef(false);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || pending) return;
    const history: Turn[] = [...turns.filter((t) => !t.error), { role: "user", content }];
    setTurns(history);
    setInput("");
    setPending(true);
    try {
      const res = await askAssistant(history.map(({ role, content: c }) => ({ role, content: c })), scope || null);
      setTurns((t) => [...t, { role: "assistant", content: res.reply + (res.truncated ? "\n\n_(réponse tronquée)_" : ""), tasks: res.tasks }]);
    } catch (e) {
      setTurns((t) => [...t, { role: "assistant", content: errorMessage(e), error: true }]);
    } finally {
      setPending(false);
    }
  };

  // Prompt transmis depuis la carte IA du dashboard.
  useEffect(() => {
    const prompt = (location.state as { prompt?: string } | null)?.prompt;
    if (prompt && status.data?.configured && !autoSent.current) {
      autoSent.current = true;
      void send(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.data?.configured]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, pending]);

  const toggleMic = () => {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const rec = getRecognition();
    if (!rec) return;
    rec.lang = "fr-FR";
    rec.interimResults = false;
    rec.onresult = (e) => setInput((v) => `${v} ${e.results[0][0].transcript}`.trim());
    rec.onend = () => setListening(false);
    recognition.current = rec;
    setListening(true);
    rec.start();
  };
  const micSupported = typeof window !== "undefined" && !!getRecognition();

  if (status.isLoading) return <div className="mx-auto max-w-4xl space-y-6"><Skeleton className="mx-auto h-20 w-20 rounded-3xl" /><Skeleton className="h-12" /><Skeleton className="h-32" /></div>;

  if (!status.data?.configured) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={ShieldAlert}
          title="Assistant IA non configuré"
          description={
            status.error
              ? `Le service IA est injoignable (${errorMessage(status.error)}). Vérifiez que l'Edge Function « ai-assistant » est déployée.`
              : "Aucune clé d'API n'est configurée côté serveur. Un administrateur doit définir le secret ANTHROPIC_API_KEY de l'Edge Function « ai-assistant » (voir README). Aucune réponse n'est simulée."
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col">
      {!turns.length && (
        <div className="py-6 text-center">
          <div className="mx-auto flex size-20 items-center justify-center rounded-3xl bg-brand-diag text-white shadow-glow">
            <Sparkles className="size-9" />
          </div>
          <h1 className="mt-6 font-display text-3xl font-extrabold tracking-tight sm:text-[44px] sm:leading-tight">
            Bonjour {profile?.first_name}, comment puis-je <span className="text-gradient">t'aider</span> ?
          </h1>
          <p className="mt-2 text-muted-foreground">Ton copilote EndoStory synthétise, propose et anticipe pour toi.</p>
        </div>
      )}

      {turns.length > 0 && (
        <div className="space-y-5 pb-6" aria-live="polite">
          {turns.map((t, i) => (
            <div key={i} className={cn("flex gap-3", t.role === "user" && "justify-end")}>
              {t.role === "assistant" && (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-diag text-white"><Sparkles className="size-4" /></span>
              )}
              <div className={cn("max-w-[85%] rounded-[20px] px-5 py-4", t.role === "user" ? "bg-brand text-white" : t.error ? "border border-destructive/30 bg-destructive/5" : "card-surface")}>
                {t.role === "user" ? <p className="whitespace-pre-line">{t.content}</p> : <RichText text={t.content} />}
                {t.tasks && t.tasks.length > 0 && <ProposedTasks tasks={t.tasks} projects={projects} />}
              </div>
            </div>
          ))}
          {pending && (
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Analyse des données autorisées en cours…
            </div>
          )}
          <div ref={bottom} />
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="card-surface sticky bottom-4 p-4"
      >
        <label htmlFor="ai-input" className="sr-only">Message pour l'assistant</label>
        <textarea
          id="ai-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={2}
          maxLength={4000}
          placeholder="Demande à l'IA — exemple : Résume-moi l'avancement de mon projet."
          className="w-full resize-none bg-transparent px-2 py-1 text-[15px] placeholder:text-muted-foreground focus-visible:outline-none"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {isFacilitator && (
            <NativeSelect aria-label="Périmètre de l'analyse" value={scope} onChange={(e) => setScope(e.target.value)} className="h-9 w-56 text-xs">
              <option value="">Tous les projets</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </NativeSelect>
          )}
          <span className="hidden text-xs text-muted-foreground sm:inline">
            <Target className="mr-1 inline size-3" /> {isFacilitator ? "Analyse de tous les projets autorisés" : "Analyse limitée à ton projet"}
          </span>
          <div className="ml-auto flex gap-2">
            {micSupported && (
              <Button type="button" variant="outline" size="icon" onClick={toggleMic} aria-label={listening ? "Arrêter la dictée" : "Dicter"} aria-pressed={listening}>
                {listening ? <MicOff /> : <Mic />}
              </Button>
            )}
            <Button type="submit" size="icon" aria-label="Envoyer" disabled={!input.trim() || pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Send />}
            </Button>
          </div>
        </div>
      </form>

      {!turns.length && (
        <section className="mt-8" aria-labelledby="suggestions">
          <h2 id="suggestions" className="mb-4 text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">Suggestions</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {SUGGESTIONS.map((s, i) => (
              <button key={s.label} onClick={() => void send(s.prompt)} className="card-surface flex items-center gap-4 p-5 text-left transition hover:-translate-y-0.5 hover:shadow-lg">
                <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-full", i % 3 === 0 ? "bg-brand-rose/25 text-brand-mauve" : i % 3 === 1 ? "bg-brand-violet/10 text-brand-violet dark:text-brand-rose" : "bg-brand-turquoise/25 text-[#0A5868] dark:text-brand-turquoise")}>
                  <s.icon className="size-5" />
                </span>
                <span className="font-medium">{s.label}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
