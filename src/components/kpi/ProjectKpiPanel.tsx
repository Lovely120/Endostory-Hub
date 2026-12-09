import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Line, LineChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { Lightbulb, Plus, Target, Trash2 } from "lucide-react";
import type { KpiDefinition, Project } from "@/types";
import { useAuth } from "@/contexts/AuthContext";
import { useAppMutation, useKpis } from "@/hooks/useData";
import { addKpiValue, createKpi, createKpis, deleteKpi, deleteKpiValue } from "@/services/kpis";
import { formatDate, isoDay } from "@/utils/format";
import { SUGGESTED_KPIS } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressBar, Skeleton } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form-controls";
import { ConfirmDialog, Dialog, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/overlays";
import { EmptyState } from "@/components/common";

const KPI_KEYS = [["kpis"], ["activity"]];

const defSchema = z.object({
  name: z.string().trim().min(1, "Nom requis").max(120),
  unit: z.string().trim().max(30),
  target: z.string().refine((v) => v === "" || (!Number.isNaN(Number(v)) && Number(v) >= 0), "Nombre positif attendu"),
});
const valueSchema = z.object({
  value: z.string().refine((v) => v !== "" && !Number.isNaN(Number(v)), "Nombre attendu"),
  date: z.string().min(1, "Date requise"),
});

function KpiDefinitionDialog({ open, onOpenChange, projectId }: { open: boolean; onOpenChange: (o: boolean) => void; projectId: string }) {
  const { register, handleSubmit, reset, formState } = useForm<z.infer<typeof defSchema>>({
    resolver: zodResolver(defSchema),
    defaultValues: { name: "", unit: "", target: "" },
  });
  const save = useAppMutation(
    (v: z.infer<typeof defSchema>) => createKpi({ project_id: projectId, name: v.name, unit: v.unit, target_value: v.target === "" ? null : Number(v.target) }),
    { success: "KPI ajouté", invalidate: KPI_KEYS, onSuccess: () => { reset(); onOpenChange(false); } },
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader title="Nouveau KPI" description="Définissez un indicateur propre à ce projet." />
        <form onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4" noValidate>
          <Field label="Nom" htmlFor="k-name" error={formState.errors.name?.message}><Input id="k-name" {...register("name")} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Unité" htmlFor="k-unit"><Input id="k-unit" placeholder="ex. %, inscrits" {...register("unit")} /></Field>
            <Field label="Objectif (optionnel)" htmlFor="k-target" error={formState.errors.target?.message}><Input id="k-target" inputMode="decimal" {...register("target")} /></Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" loading={save.isPending}>Ajouter</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function KpiValueDialog({ kpi, onOpenChange }: { kpi: KpiDefinition | null; onOpenChange: (o: boolean) => void }) {
  const { register, handleSubmit, reset, formState } = useForm<z.infer<typeof valueSchema>>({
    resolver: zodResolver(valueSchema),
    defaultValues: { value: "", date: isoDay() },
  });
  const save = useAppMutation((v: z.infer<typeof valueSchema>) => addKpiValue(kpi!.id, Number(v.value), v.date), {
    success: "Valeur enregistrée",
    invalidate: KPI_KEYS,
    onSuccess: () => { reset({ value: "", date: isoDay() }); onOpenChange(false); },
  });
  return (
    <Dialog open={!!kpi} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader title={`Saisir une valeur · ${kpi?.name ?? ""}`} description="Renseignez une mesure réelle à une date donnée." />
        <form onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4" noValidate>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Valeur${kpi?.unit ? ` (${kpi.unit})` : ""}`} htmlFor="kv-value" error={formState.errors.value?.message}><Input id="kv-value" inputMode="decimal" autoFocus {...register("value")} /></Field>
            <Field label="Date de mesure" htmlFor="kv-date" error={formState.errors.date?.message}><Input id="kv-date" type="date" {...register("date")} /></Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" loading={save.isPending}>Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function KpiCard({ kpi, canDefine, onAddValue, onDelete }: { kpi: KpiDefinition; canDefine: boolean; onAddValue: () => void; onDelete: () => void }) {
  const { profile } = useAuth();
  const values = kpi.kpi_values ?? [];
  const last = values.at(-1);
  const removeValue = useAppMutation((id: string) => deleteKpiValue(id), { success: "Valeur supprimée", invalidate: KPI_KEYS });
  const pct = last && kpi.target_value ? Math.min(100, Math.round((Number(last.value) / Number(kpi.target_value)) * 100)) : null;
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-full bg-brand-rose/20 text-brand-mauve"><Target className="size-4" /></span>
          <h4 className="font-display font-semibold">{kpi.name}</h4>
        </div>
        {canDefine && (
          <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label={`Supprimer le KPI ${kpi.name}`}><Trash2 /></Button>
        )}
      </div>
      <div className="mt-4 font-display text-3xl font-bold">
        {last ? Number(last.value).toLocaleString("fr-FR") : "—"} <span className="text-base font-medium text-muted-foreground">{kpi.unit}</span>
      </div>
      <div className="text-xs text-muted-foreground">
        {last ? `Mesuré le ${formatDate(last.recorded_at)}` : "Aucune valeur saisie"}
        {kpi.target_value !== null && ` · objectif ${Number(kpi.target_value).toLocaleString("fr-FR")} ${kpi.unit}`}
      </div>
      {pct !== null && <ProgressBar value={pct} className="mt-3" label={`Atteinte de l'objectif ${kpi.name}`} />}
      {values.length > 1 && (
        <div className="mt-4 h-20">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={values.map((v) => ({ date: formatDate(v.recorded_at, "d MMM"), value: Number(v.value) }))}>
              <XAxis dataKey="date" hide />
              <YAxis hide domain={["auto", "auto"]} />
              <ChartTooltip contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--popover))" }} />
              <Line type="monotone" dataKey="value" stroke="#B72AAC" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      {values.length > 0 && (
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer text-muted-foreground">Historique ({values.length})</summary>
          <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto">
            {[...values].reverse().map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2">
                <span>{formatDate(v.recorded_at)} : <strong>{Number(v.value).toLocaleString("fr-FR")}</strong></span>
                {(canDefine || v.created_by === profile?.id) && (
                  <button className="text-destructive hover:underline" onClick={() => removeValue.mutate(v.id)}>Retirer</button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="mt-auto pt-4">
        <Button variant="outline" size="sm" className="w-full" onClick={onAddValue}>
          <Plus /> Saisir une valeur
        </Button>
      </div>
    </Card>
  );
}

export function ProjectKpiPanel({ project }: { project: Project }) {
  const { isFacilitator } = useAuth();
  const { data: kpis = [], isLoading } = useKpis(project.id);
  const [creating, setCreating] = useState(false);
  const [valueFor, setValueFor] = useState<KpiDefinition | null>(null);
  const [toDelete, setToDelete] = useState<KpiDefinition | null>(null);
  const suggestions = (SUGGESTED_KPIS[project.slug] ?? []).filter((s) => !kpis.some((k) => k.name === s.name));

  const addSuggestions = useAppMutation(() => createKpis(suggestions.map((s) => ({ ...s, project_id: project.id }))), {
    success: "KPI suggérés ajoutés (sans valeur)",
    invalidate: KPI_KEYS,
  });
  const remove = useAppMutation((id: string) => deleteKpi(id), { success: "KPI supprimé", invalidate: KPI_KEYS, onSuccess: () => setToDelete(null) });

  if (isLoading) return <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48" />)}</div>;

  return (
    <div className="space-y-5">
      {isFacilitator && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setCreating(true)}><Plus /> Nouveau KPI</Button>
          {suggestions.length > 0 && (
            <Button
              variant="outline"
              loading={addSuggestions.isPending}
              onClick={() => addSuggestions.mutate(undefined)}
              title={suggestions.map((s) => s.name).join(", ")}
            >
              <Lightbulb /> Ajouter les KPI suggérés ({suggestions.length})
            </Button>
          )}
        </div>
      )}
      {!kpis.length ? (
        <EmptyState
          icon={Target}
          title="Aucun KPI défini"
          description={isFacilitator ? "Définissez les indicateurs propres à ce projet. Les valeurs seront saisies au fil de l'eau — aucune donnée n'est pré-remplie." : "Un facilitateur doit définir les KPI de ce projet."}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {kpis.map((k) => (
            <KpiCard key={k.id} kpi={k} canDefine={isFacilitator} onAddValue={() => setValueFor(k)} onDelete={() => setToDelete(k)} />
          ))}
        </div>
      )}
      <KpiDefinitionDialog open={creating} onOpenChange={setCreating} projectId={project.id} />
      <KpiValueDialog kpi={valueFor} onOpenChange={(o) => !o && setValueFor(null)} />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Supprimer ce KPI ?"
        description={`« ${toDelete?.name ?? ""} » et tout son historique de valeurs seront supprimés.`}
        confirmLabel="Supprimer"
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
      />
    </div>
  );
}
