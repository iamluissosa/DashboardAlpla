import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { KpiMetricKey, KpiOperator, KpiTarget, ShiftType } from '../types/alpla';
import { DEFAULT_KPI_TARGETS, validateKpiTarget } from '../utils/kpiTargets';

const DEMO_KPI_TARGETS_KEY = 'alpla_demo_kpi_targets_v1';

interface SupabaseKpiTargetRow {
  id: string;
  metric_key: KpiMetricKey;
  line_code?: string | null;
  shift?: ShiftType | null;
  operator: KpiOperator;
  target_value: number | string;
  label: string;
  is_active: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

function mapRow(row: SupabaseKpiTargetRow): KpiTarget {
  return {
    id: row.id,
    metricKey: row.metric_key,
    lineCode: row.line_code ?? undefined,
    shift: row.shift ?? undefined,
    operator: row.operator,
    targetValue: Number(row.target_value),
    label: row.label,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

function sortTargets(targets: KpiTarget[]): KpiTarget[] {
  return [...targets].sort((a, b) => {
    if (a.metricKey !== b.metricKey) return a.metricKey.localeCompare(b.metricKey);
    const lineA = a.lineCode ?? '';
    const lineB = b.lineCode ?? '';
    if (lineA !== lineB) return lineA.localeCompare(lineB);
    const shiftA = a.shift ?? '';
    const shiftB = b.shift ?? '';
    return shiftA.localeCompare(shiftB);
  });
}

function readLocalKpiTargets(): KpiTarget[] {
  try {
    const raw = localStorage.getItem(DEMO_KPI_TARGETS_KEY);
    if (!raw) return DEFAULT_KPI_TARGETS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_KPI_TARGETS;
    return sortTargets(parsed as KpiTarget[]);
  } catch {
    return DEFAULT_KPI_TARGETS;
  }
}

function writeLocalKpiTargets(targets: KpiTarget[]): void {
  try {
    localStorage.setItem(DEMO_KPI_TARGETS_KEY, JSON.stringify(targets));
  } catch {
    // Ignorar errores de almacenamiento local
  }
}

export async function fetchKpiTargets(): Promise<{
  targets: KpiTarget[];
  source: 'supabase' | 'local';
  needsSqlSetup?: boolean;
  error?: string;
}> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('kpi_targets')
      .select('id, metric_key, line_code, shift, operator, target_value, label, is_active, created_at, updated_at');

    if (error) {
      const missingTable =
        error.code === '42P01' ||
        error.message.includes('kpi_targets') ||
        error.message.includes('schema cache');
      return {
        targets: readLocalKpiTargets(),
        source: 'local',
        needsSqlSetup: missingTable,
        error: missingTable
          ? 'La tabla kpi_targets aún no está creada en Supabase.'
          : error.message,
      };
    }

    const mapped = ((data ?? []) as SupabaseKpiTargetRow[]).map(mapRow);
    const resolved = mapped.length > 0 ? sortTargets(mapped) : DEFAULT_KPI_TARGETS;
    if (mapped.length > 0) writeLocalKpiTargets(resolved);
    return {
      targets: resolved,
      source: 'supabase',
    };
  }

  return {
    targets: readLocalKpiTargets(),
    source: 'local',
  };
}

export interface SaveKpiTargetInput {
  id?: string;
  metricKey: KpiMetricKey;
  lineCode?: string;
  shift?: ShiftType;
  operator: KpiOperator;
  targetValue: number;
  label: string;
  isActive: boolean;
}

export async function saveKpiTarget(
  input: SaveKpiTargetInput,
  currentTargets: KpiTarget[],
): Promise<{
  targets: KpiTarget[];
  source: 'supabase' | 'local';
  error?: string;
}> {
  const validationError = validateKpiTarget(input);
  if (validationError) {
    return {
      targets: currentTargets,
      source: isSupabaseConfigured ? 'supabase' : 'local',
      error: validationError,
    };
  }

  const normalized = {
    metricKey: input.metricKey,
    lineCode: input.lineCode?.trim() || undefined,
    shift: input.shift || undefined,
    operator: input.operator,
    targetValue: Number(input.targetValue),
    label: input.label.trim(),
    isActive: input.isActive,
  };

  if (isSupabaseConfigured && supabase) {
    const payload = {
      metric_key: normalized.metricKey,
      line_code: normalized.lineCode ?? null,
      shift: normalized.shift ?? null,
      operator: normalized.operator,
      target_value: normalized.targetValue,
      label: normalized.label,
      is_active: normalized.isActive,
    };

    const isPersistedUuid =
      Boolean(input.id) &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id ?? '');

    const query = isPersistedUuid
      ? supabase
          .from('kpi_targets')
          .update(payload)
          .eq('id', input.id as string)
          .select('id, metric_key, line_code, shift, operator, target_value, label, is_active, created_at, updated_at')
          .single()
      : supabase
          .from('kpi_targets')
          .insert(payload)
          .select('id, metric_key, line_code, shift, operator, target_value, label, is_active, created_at, updated_at')
          .single();

    const { data, error } = await query;

    if (error) {
      return {
        targets: currentTargets,
        source: 'supabase',
        error:
          error.code === '23505'
            ? 'Ya existe un KPI configurado para esa misma métrica, línea y turno.'
            : error.message,
      };
    }

    const saved = mapRow(data as SupabaseKpiTargetRow);
    const next = sortTargets(
      isPersistedUuid
        ? currentTargets.map((t) => (t.id === saved.id ? saved : t))
        : [...currentTargets.filter((t) => !t.id.startsWith('default-') || t.id !== input.id), saved],
    );
    writeLocalKpiTargets(next);
    return { targets: next, source: 'supabase' };
  }

  // Modo local / demo
  const nextId = input.id ?? `local-kpi-${Date.now()}`;
  const duplicate = currentTargets.find(
    (t) =>
      t.id !== nextId &&
      t.metricKey === normalized.metricKey &&
      (t.lineCode ?? '') === (normalized.lineCode ?? '') &&
      (t.shift ?? '') === (normalized.shift ?? ''),
  );
  if (duplicate) {
    return {
      targets: currentTargets,
      source: 'local',
      error: 'Ya existe un KPI configurado para esa misma métrica, línea y turno.',
    };
  }

  const savedItem: KpiTarget = {
    id: nextId,
    ...normalized,
    updatedAt: new Date().toISOString(),
  };

  const exists = currentTargets.some((t) => t.id === nextId);
  const next = sortTargets(
    exists
      ? currentTargets.map((t) => (t.id === nextId ? savedItem : t))
      : [...currentTargets, savedItem],
  );
  writeLocalKpiTargets(next);
  return { targets: next, source: 'local' };
}

export async function deleteKpiTarget(
  id: string,
  currentTargets: KpiTarget[],
): Promise<{
  targets: KpiTarget[];
  source: 'supabase' | 'local';
  error?: string;
}> {
  if (isSupabaseConfigured && supabase && !id.startsWith('default-') && !id.startsWith('local-kpi-')) {
    const { error } = await supabase.from('kpi_targets').delete().eq('id', id);
    if (error) {
      return { targets: currentTargets, source: 'supabase', error: error.message };
    }
    const next = currentTargets.filter((t) => t.id !== id);
    writeLocalKpiTargets(next);
    return { targets: next, source: 'supabase' };
  }

  const next = currentTargets.filter((t) => t.id !== id);
  writeLocalKpiTargets(next);
  return { targets: next, source: 'local' };
}
