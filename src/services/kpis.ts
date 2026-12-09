import { supabase } from "@/integrations/supabase/client";
import type { KpiDefinition } from "@/types";
import { unwrap } from "./base";

export async function listKpis(projectId?: string | null): Promise<KpiDefinition[]> {
  let query = supabase
    .from("kpi_definitions")
    .select("*, kpi_values(*)")
    .order("created_at")
    .order("recorded_at", { referencedTable: "kpi_values", ascending: true });
  if (projectId) query = query.eq("project_id", projectId);
  return unwrap(await query) as KpiDefinition[];
}

export async function createKpi(input: { project_id: string; name: string; unit: string; target_value: number | null }) {
  unwrap(await supabase.from("kpi_definitions").insert(input));
}

export async function createKpis(inputs: { project_id: string; name: string; unit: string }[]) {
  unwrap(await supabase.from("kpi_definitions").upsert(inputs, { onConflict: "project_id,name", ignoreDuplicates: true }));
}

export async function updateKpi(id: string, patch: { name?: string; unit?: string; target_value?: number | null }) {
  unwrap(await supabase.from("kpi_definitions").update(patch).eq("id", id));
}

export async function deleteKpi(id: string) {
  unwrap(await supabase.from("kpi_definitions").delete().eq("id", id));
}

export async function addKpiValue(kpiId: string, value: number, recordedAt: string) {
  unwrap(await supabase.from("kpi_values").insert({ kpi_id: kpiId, value, recorded_at: recordedAt }));
}

export async function deleteKpiValue(id: string) {
  unwrap(await supabase.from("kpi_values").delete().eq("id", id));
}
