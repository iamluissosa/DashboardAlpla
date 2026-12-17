import {
  SEED_LINES,
  SEED_OPERATORS,
  SEED_PRODUCTS,
  SEED_REPORTS,
} from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { readLocalCatalogs } from './catalogsService';
import type {
  DailyReport,
  OperatorProfile,
  OperatorRole,
  ParsedReportDraft,
  ProductCatalogItem,
  ProductionLine,
} from '../types/alpla';

const STORAGE_KEY = 'alpla_dashboard_reports_v1';

interface SupabaseReportRow {
  id: string;
  report_date: string;
  shift: DailyReport['shift'];
  report_type: DailyReport['reportType'];
  operator_name: string;
  raw_text: string | null;
  created_at: string;
  shift_duration_minutes?: number | null;
  handover_status?: DailyReport['handoverStatus'] | null;
  handover_notes?: string | null;
  handover_signed_by?: string | null;
  handover_signed_at?: string | null;
  production_stops?: Array<{
    id: string;
    report_id: string;
    line_code: string;
    product_name: string;
    has_stop: boolean;
    motors: number[];
    downtime_minutes: number;
    stop_category?: DailyReport['stops'][number]['stopCategory'] | null;
    root_cause?: string | null;
    speed_tier_at_stop?: DailyReport['stops'][number]['speedTierAtStop'] | null;
    notes: string | null;
  }>;
  maintenance_activities?: Array<{
    id: string;
    report_id: string;
    line_code: string;
    category: DailyReport['activities'][number]['category'];
    description: string;
    motors_affected: number[];
    all_motors: boolean;
    is_external_damage: boolean;
    responsible_party: string | null;
  }>;
}

function formatLineName(code: string): string {
  return code === 'fresh' ? 'Línea Fresh' : `Línea ${code}`;
}

function mapSupabaseRow(row: SupabaseReportRow): DailyReport {
  return {
    id: row.id,
    reportDate: row.report_date,
    shift: row.shift,
    reportType: row.report_type,
    operatorName: row.operator_name,
    rawText: row.raw_text ?? undefined,
    createdAt: row.created_at,
    shiftDurationMinutes: row.shift_duration_minutes ?? undefined,
    handoverStatus: row.handover_status ?? undefined,
    handoverNotes: row.handover_notes ?? undefined,
    handoverSignedBy: row.handover_signed_by ?? undefined,
    handoverSignedAt: row.handover_signed_at ?? undefined,
    stops: (row.production_stops ?? []).map((s) => ({
      id: s.id,
      reportId: s.report_id,
      lineCode: s.line_code,
      lineName: formatLineName(s.line_code),
      productName: s.product_name,
      hasStop: s.has_stop,
      motors: s.motors ?? [],
      downtimeMinutes: s.downtime_minutes,
      stopCategory: s.stop_category ?? undefined,
      rootCause: s.root_cause ?? undefined,
      speedTierAtStop: s.speed_tier_at_stop ?? undefined,
      notes: s.notes ?? undefined,
    })),
    activities: (row.maintenance_activities ?? []).map((a) => ({
      id: a.id,
      reportId: a.report_id,
      lineCode: a.line_code,
      lineName: formatLineName(a.line_code),
      category: a.category,
      description: a.description,
      motorsAffected: a.motors_affected ?? [],
      allMotors: a.all_motors,
      isExternalDamage: a.is_external_damage,
      responsibleParty: a.responsible_party ?? undefined,
    })),
  };
}

function readLocalReports(): DailyReport[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_REPORTS));
      return SEED_REPORTS;
    }
    return JSON.parse(raw) as DailyReport[];
  } catch {
    return SEED_REPORTS;
  }
}

function writeLocalReports(reports: DailyReport[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
  } catch {
    // Ignorar errores de cuota en modo privado
  }
}

export interface FetchReportsOptions {
  dateFrom?: string;
  dateTo?: string;
  reportType?: DailyReport['reportType'];
  limit?: number;
  offset?: number;
}

export async function fetchReports(options: FetchReportsOptions = {}): Promise<{
  reports: DailyReport[];
  totalCount: number;
  source: 'supabase' | 'local';
  error?: string;
}> {
  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from('daily_reports')
      .select('*, production_stops(*), maintenance_activities(*)', { count: 'exact' })
      .order('report_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (options.dateFrom) {
      query = query.gte('report_date', options.dateFrom);
    }
    if (options.dateTo) {
      query = query.lte('report_date', options.dateTo);
    }
    if (options.reportType) {
      query = query.eq('report_type', options.reportType);
    }
    if (typeof options.limit === 'number' && options.limit > 0) {
      const from = Math.max(0, options.offset ?? 0);
      query = query.range(from, from + options.limit - 1);
    }

    const { data, count, error } = await query;

    if (!error && data) {
      return {
        reports: (data as SupabaseReportRow[]).map(mapSupabaseRow),
        totalCount: count ?? data.length,
        source: 'supabase',
      };
    }

    const localFallback = readLocalReports();
    return {
      reports: localFallback,
      totalCount: localFallback.length,
      source: 'local',
      error: error?.message ?? 'No se pudo consultar Supabase; usando respaldo local.',
    };
  }

  let local = readLocalReports();
  if (options.dateFrom) {
    local = local.filter((r) => r.reportDate >= options.dateFrom!);
  }
  if (options.dateTo) {
    local = local.filter((r) => r.reportDate <= options.dateTo!);
  }
  if (options.reportType) {
    local = local.filter((r) => r.reportType === options.reportType);
  }
  const totalCount = local.length;
  if (typeof options.limit === 'number' && options.limit > 0) {
    const from = Math.max(0, options.offset ?? 0);
    local = local.slice(from, from + options.limit);
  }

  return {
    reports: local,
    totalCount,
    source: 'local',
  };
}

export async function saveParsedDrafts(drafts: ParsedReportDraft[]): Promise<DailyReport[]> {
  const created: DailyReport[] = [];

  if (isSupabaseConfigured && supabase) {
    // Inserción en lote (batch) para soportar cientos de reportes en pocos requests
    const { data: insertedReports, error: repError } = await supabase
      .from('daily_reports')
      .insert(
        drafts.map((draft) => ({
          report_date: draft.reportDate,
          shift: draft.shift,
          report_type: draft.reportType,
          operator_name: draft.operatorName,
          raw_text: draft.rawText,
        })),
      )
      .select('id');

    if (repError || !insertedReports) {
      throw new Error(repError?.message ?? 'Error al guardar cabeceras en Supabase');
    }

    const stopsPayload: Array<{
      report_id: string;
      line_code: string;
      product_name: string;
      has_stop: boolean;
      motors: number[];
      downtime_minutes: number;
      stop_category: string;
      root_cause: string | null;
      speed_tier_at_stop: string | null;
      notes: string | null;
    }> = [];

    const activitiesPayload: Array<{
      report_id: string;
      line_code: string;
      category: string;
      description: string;
      motors_affected: number[];
      all_motors: boolean;
      is_external_damage: boolean;
      responsible_party: string | null;
    }> = [];

    drafts.forEach((draft, idx) => {
      const reportId = insertedReports[idx]?.id as string | undefined;
      if (!reportId) return;

      for (const s of draft.stops) {
        stopsPayload.push({
          report_id: reportId,
          line_code: s.lineCode,
          product_name: s.productName,
          has_stop: s.hasStop,
          motors: s.motors,
          downtime_minutes: s.downtimeMinutes,
          stop_category: s.stopCategory ?? 'mecanica',
          root_cause: s.rootCause ?? null,
          speed_tier_at_stop: s.speedTierAtStop ?? null,
          notes: s.notes ?? null,
        });
      }

      for (const a of draft.activities) {
        activitiesPayload.push({
          report_id: reportId,
          line_code: a.lineCode,
          category: a.category,
          description: a.description,
          motors_affected: a.motorsAffected,
          all_motors: a.allMotors,
          is_external_damage: a.isExternalDamage,
          responsible_party: a.responsibleParty ?? null,
        });
      }
    });

    if (stopsPayload.length > 0) {
      const { error: stopErr } = await supabase.from('production_stops').insert(stopsPayload);
      if (stopErr) throw new Error(stopErr.message);
    }

    if (activitiesPayload.length > 0) {
      const { error: actErr } = await supabase
        .from('maintenance_activities')
        .insert(activitiesPayload);
      if (actErr) throw new Error(actErr.message);
    }

    const refreshed = await fetchReports();
    return refreshed.reports;
  }

  // Modo Local
  const existing = readLocalReports();
  for (const draft of drafts) {
    const id = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newReport: DailyReport = {
      id,
      reportDate: draft.reportDate,
      shift: draft.shift,
      reportType: draft.reportType,
      operatorName: draft.operatorName,
      rawText: draft.rawText,
      createdAt: new Date().toISOString(),
      stops: draft.stops.map((s, idx) => ({ ...s, id: `${id}-s-${idx}`, reportId: id })),
      activities: draft.activities.map((a, idx) => ({ ...a, id: `${id}-a-${idx}`, reportId: id })),
    };
    created.push(newReport);
  }

  const next = [...created, ...existing];
  writeLocalReports(next);
  return next;
}

export function resetLocalDemoData(): DailyReport[] {
  writeLocalReports(SEED_REPORTS);
  return SEED_REPORTS;
}

export async function clearAllReports(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('daily_reports')
      .delete()
      .not('id', 'is', null);

    if (error) {
      throw new Error(error.message ?? 'No se pudieron eliminar los reportes en Supabase.');
    }
    return;
  }

  writeLocalReports([]);
}

export async function deleteReportsByIds(reportIds: string[]): Promise<DailyReport[]> {
  if (reportIds.length === 0) {
    const current = await fetchReports();
    return current.reports;
  }

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('daily_reports')
      .delete()
      .in('id', reportIds);

    if (error) {
      throw new Error(error.message ?? 'No se pudieron eliminar los reportes seleccionados en Supabase.');
    }

    const refreshed = await fetchReports();
    return refreshed.reports;
  }

  const idSet = new Set(reportIds);
  const next = readLocalReports().filter((r) => !idSet.has(r.id));
  writeLocalReports(next);
  return next;
}

export async function updateDailyReport(updated: DailyReport): Promise<DailyReport[]> {
  const operatorName = updated.operatorName.trim();
  if (!operatorName) {
    throw new Error('El nombre del operador o responsable es obligatorio.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(updated.reportDate)) {
    throw new Error('La fecha del reporte debe tener formato YYYY-MM-DD.');
  }

  if (isSupabaseConfigured && supabase) {
    const { error: repError } = await supabase
      .from('daily_reports')
      .update({
        report_date: updated.reportDate,
        shift: updated.shift,
        operator_name: operatorName,
      })
      .eq('id', updated.id);

    if (repError) {
      throw new Error(repError.message ?? 'No se pudo actualizar la cabecera del reporte.');
    }

    const { error: delStopsErr } = await supabase
      .from('production_stops')
      .delete()
      .eq('report_id', updated.id);

    if (delStopsErr) {
      throw new Error(delStopsErr.message ?? 'No se pudieron actualizar las paradas de producción.');
    }

    if (updated.stops.length > 0) {
      const stopsPayload = updated.stops.map((s) => ({
        report_id: updated.id,
        line_code: s.lineCode,
        product_name: s.productName.trim() || formatLineName(s.lineCode),
        has_stop: s.hasStop,
        motors: s.hasStop ? s.motors : [],
        downtime_minutes: s.hasStop ? Math.max(0, Math.round(s.downtimeMinutes)) : 0,
        stop_category: s.stopCategory ?? 'mecanica',
        root_cause: s.rootCause?.trim() ? s.rootCause.trim() : null,
        speed_tier_at_stop: s.hasStop ? (s.speedTierAtStop ?? null) : null,
        notes: s.notes?.trim() ? s.notes.trim() : null,
      }));

      const { error: insStopsErr } = await supabase
        .from('production_stops')
        .insert(stopsPayload);

      if (insStopsErr) {
        throw new Error(insStopsErr.message ?? 'Error al guardar las paradas corregidas.');
      }
    }

    const { error: delActErr } = await supabase
      .from('maintenance_activities')
      .delete()
      .eq('report_id', updated.id);

    if (delActErr) {
      throw new Error(delActErr.message ?? 'No se pudieron actualizar las actividades de mantenimiento.');
    }

    if (updated.activities.length > 0) {
      const activitiesPayload = updated.activities.map((a) => ({
        report_id: updated.id,
        line_code: a.lineCode,
        category: a.category,
        description: a.description.trim(),
        motors_affected: a.allMotors ? [] : a.motorsAffected,
        all_motors: a.allMotors,
        is_external_damage: a.isExternalDamage,
        responsible_party: a.responsibleParty?.trim() ? a.responsibleParty.trim() : null,
      }));

      const { error: insActErr } = await supabase
        .from('maintenance_activities')
        .insert(activitiesPayload);

      if (insActErr) {
        throw new Error(insActErr.message ?? 'Error al guardar las actividades corregidas.');
      }
    }

    const refreshed = await fetchReports();
    return refreshed.reports;
  }

  const normalizedReport: DailyReport = {
    ...updated,
    operatorName,
    stops: updated.stops.map((s, idx) => ({
      ...s,
      id: s.id || `${updated.id}-s-${Date.now()}-${idx}`,
      reportId: updated.id,
      lineName: formatLineName(s.lineCode),
      productName: s.productName.trim() || formatLineName(s.lineCode),
      motors: s.hasStop ? s.motors : [],
      downtimeMinutes: s.hasStop ? Math.max(0, Math.round(s.downtimeMinutes)) : 0,
      notes: s.notes?.trim() || undefined,
    })),
    activities: updated.activities.map((a, idx) => ({
      ...a,
      id: a.id || `${updated.id}-a-${Date.now()}-${idx}`,
      reportId: updated.id,
      lineName: formatLineName(a.lineCode),
      description: a.description.trim(),
      motorsAffected: a.allMotors ? [] : a.motorsAffected,
      responsibleParty: a.responsibleParty?.trim() || undefined,
    })),
  };

  const existing = readLocalReports();
  const next = existing.map((r) => (r.id === updated.id ? normalizedReport : r));
  writeLocalReports(next);
  return next;
}

interface SupabaseOperatorRow {
  id: string;
  full_name: string;
  role: OperatorRole;
  role_label?: string | null;
  work_group?: string | null;
  shift_schedule?: string | null;
  rotation_pattern?: string | null;
  is_active: boolean;
}

const DEFAULT_ROLE_LABELS: Record<OperatorRole, string> = {
  operador: 'Operador',
  electronico: 'Electrónico',
  electromecanico_supervisor: 'Electromecánico Supervisor',
  tecnico: 'Técnico',
  supervisor: 'Supervisor',
};

function mapSupabaseOperatorRow(row: SupabaseOperatorRow): OperatorProfile {
  const isFixedWeek =
    row.role === 'electronico' ||
    row.role === 'electromecanico_supervisor' ||
    row.role === 'supervisor';

  return {
    id: row.id,
    fullName: row.full_name,
    role: row.role,
    roleLabel: row.role_label?.trim() || DEFAULT_ROLE_LABELS[row.role] || 'Operador',
    workGroup: row.work_group?.trim() || undefined,
    shiftSchedule:
      row.shift_schedule?.trim() ||
      (isFixedWeek
        ? '7:00 am a 4:00 pm'
        : 'Mañana: 6:00 am a 6:00 pm · Noche: 6:00 pm a 6:00 am'),
    rotationPattern:
      row.rotation_pattern?.trim() ||
      (isFixedWeek
        ? 'Lunes a viernes'
        : '4to grupo (2 días de día, 2 días de noche, 4 días de descanso)'),
    isActive: row.is_active,
  };
}

export async function fetchOperators(): Promise<{
  operators: OperatorProfile[];
  source: 'supabase' | 'local';
}> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('operators')
      .select('*')
      .eq('is_active', true)
      .order('work_group', { ascending: true, nullsFirst: false })
      .order('full_name', { ascending: true });

    if (!error && data && data.length > 0) {
      return {
        operators: (data as SupabaseOperatorRow[]).map(mapSupabaseOperatorRow),
        source: 'supabase',
      };
    }
  }

  return {
    operators: SEED_OPERATORS,
    source: 'local',
  };
}

interface SupabaseLineRow {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  default_product?: string | null;
}

interface SupabaseProductRow {
  id: string;
  name: string;
  is_active: boolean;
}

interface SupabaseLineProductRow {
  line_id: string;
  product_id: string;
  is_default: boolean;
}

export async function fetchCatalogs(): Promise<{
  lines: ProductionLine[];
  products: ProductCatalogItem[];
  source: 'supabase' | 'local';
  hasProductsTable: boolean;
}> {
  if (isSupabaseConfigured && supabase) {
    const [linesRes, productsRes, relationsRes] = await Promise.all([
      supabase
        .from('production_lines')
        .select('*')
        .eq('is_active', true)
        .order('code', { ascending: true }),
      supabase
        .from('products')
        .select('id, name, is_active')
        .eq('is_active', true)
        .order('name', { ascending: true }),
      supabase.from('line_products').select('line_id, product_id, is_default'),
    ]);

    const rawLines = !linesRes.error && linesRes.data ? (linesRes.data as SupabaseLineRow[]) : [];
    const lines: ProductionLine[] =
      rawLines.length > 0
        ? rawLines.map((l) => ({
            id: l.id,
            code: l.code,
            name: l.name,
            isActive: l.is_active,
          }))
        : SEED_LINES;

    const hasProductsTable = !productsRes.error && Array.isArray(productsRes.data);
    if (hasProductsTable && (productsRes.data as SupabaseProductRow[]).length > 0) {
      const relations =
        !relationsRes.error && relationsRes.data
          ? (relationsRes.data as SupabaseLineProductRow[])
          : [];

      const lineIdsByProduct = new Map<string, string[]>();
      const defaultLineIdsByProduct = new Map<string, string[]>();
      for (const rel of relations) {
        const list = lineIdsByProduct.get(rel.product_id) ?? [];
        list.push(rel.line_id);
        lineIdsByProduct.set(rel.product_id, list);

        if (rel.is_default) {
          const defList = defaultLineIdsByProduct.get(rel.product_id) ?? [];
          defList.push(rel.line_id);
          defaultLineIdsByProduct.set(rel.product_id, defList);
        }
      }

      const products: ProductCatalogItem[] = (productsRes.data as SupabaseProductRow[]).map(
        (p) => ({
          id: p.id,
          name: p.name,
          isActive: p.is_active,
          lineIds: lineIdsByProduct.get(p.id) ?? [],
          defaultLineIds: defaultLineIdsByProduct.get(p.id) ?? [],
        }),
      );

      return {
        lines,
        products,
        source: rawLines.length > 0 ? 'supabase' : 'local',
        hasProductsTable: true,
      };
    }

    // Fallback previo a migración si production_lines aún conserva default_product
    if (rawLines.length > 0) {
      const legacyProductsMap = new Map<string, ProductCatalogItem>();
      for (const row of rawLines) {
        const prodName = row.default_product?.trim();
        if (!prodName) continue;
        const existing = legacyProductsMap.get(prodName) ?? {
          id: `legacy-${prodName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: prodName,
          isActive: true,
          lineIds: [],
          defaultLineIds: [],
        };
        existing.lineIds.push(row.id);
        existing.defaultLineIds.push(row.id);
        legacyProductsMap.set(prodName, existing);
      }

      return {
        lines,
        products:
          legacyProductsMap.size > 0 ? Array.from(legacyProductsMap.values()) : SEED_PRODUCTS,
        source: 'supabase',
        hasProductsTable: false,
      };
    }
  }

  const local = readLocalCatalogs();
  return {
    lines: local.lines.filter((l) => l.isActive),
    products: local.products.filter((p) => p.isActive),
    source: 'local',
    hasProductsTable: true,
  };
}

export async function updateReportHandover(
  reportId: string,
  handoverStatus: NonNullable<DailyReport['handoverStatus']>,
  signedBy: string,
  handoverNotes?: string,
): Promise<DailyReport[]> {
  const signedAt = new Date().toISOString();
  const cleanNotes = handoverNotes?.trim() || undefined;
  const cleanSignedBy = signedBy.trim() || 'Supervisor';

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('daily_reports')
      .update({
        handover_status: handoverStatus,
        handover_notes: cleanNotes ?? null,
        handover_signed_by: cleanSignedBy,
        handover_signed_at: signedAt,
      })
      .eq('id', reportId);

    if (error) {
      throw new Error(`No se pudo actualizar la entrega de turno: ${error.message}`);
    }

    const refreshed = await fetchReports();
    return refreshed.reports;
  }

  const next = readLocalReports().map((rep) =>
    rep.id === reportId
      ? {
          ...rep,
          handoverStatus,
          handoverNotes: cleanNotes,
          handoverSignedBy: cleanSignedBy,
          handoverSignedAt: signedAt,
        }
      : rep,
  );
  writeLocalReports(next);
  return next;
}
