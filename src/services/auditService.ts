import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AuditLogEntry, IncomingDraftStatus, IncomingReportDraft } from '../types/alpla';

const DEMO_INCOMING_DRAFTS_KEY = 'alpla_demo_incoming_drafts_v1';

const SEED_INCOMING_DRAFTS: IncomingReportDraft[] = [
  {
    id: 'draft-demo-1',
    sourceChannel: 'whatsapp',
    senderName: 'César Linares (Grupo C)',
    rawText: `Buenos días producción 16/12/26

línea 08 Coca-Cola 2 lts
parada motores 4
tiempo 12 minutos

línea 07 agua nevada 355 ML
sin reporte

operador César Linares`,
    status: 'pendiente',
    createdAt: '2026-12-16T18:15:00Z',
  },
];

const SEED_AUDIT_DEMO: AuditLogEntry[] = [
  {
    id: 'audit-demo-1',
    tableName: 'line_motors',
    recordId: 'motor-08-04',
    action: 'INSERT',
    newData: { line_code: '08', motor_number: 4, name: 'Transportador Principal Entrada' },
    performedByEmail: 'admin@alpla.local',
    createdAt: '2026-12-16T14:20:00Z',
  },
  {
    id: 'audit-demo-2',
    tableName: 'work_orders',
    recordId: 'wo-seed-1',
    action: 'UPDATE',
    oldData: { status: 'abierta' },
    newData: { status: 'en_proceso', order_code: 'OT-2026-0001' },
    performedByEmail: 'admin@alpla.local',
    createdAt: '2026-12-16T16:45:00Z',
  },
];

interface SupabaseAuditRow {
  id: string;
  table_name: string;
  record_id: string;
  action: AuditLogEntry['action'];
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  performed_by: string | null;
  performed_by_email: string | null;
  created_at: string;
}

interface SupabaseIncomingDraftRow {
  id: string;
  source_channel: IncomingReportDraft['sourceChannel'];
  sender_name: string | null;
  raw_text: string;
  status: IncomingDraftStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

function readLocalIncomingDrafts(): IncomingReportDraft[] {
  try {
    const raw = localStorage.getItem(DEMO_INCOMING_DRAFTS_KEY);
    if (!raw) {
      localStorage.setItem(DEMO_INCOMING_DRAFTS_KEY, JSON.stringify(SEED_INCOMING_DRAFTS));
      return SEED_INCOMING_DRAFTS;
    }
    const parsed = JSON.parse(raw) as IncomingReportDraft[];
    return Array.isArray(parsed) ? parsed : SEED_INCOMING_DRAFTS;
  } catch {
    return SEED_INCOMING_DRAFTS;
  }
}

function writeLocalIncomingDrafts(items: IncomingReportDraft[]): void {
  try {
    localStorage.setItem(DEMO_INCOMING_DRAFTS_KEY, JSON.stringify(items));
  } catch {
    // Ignorar error de cuota
  }
}

export async function fetchAuditLogs(limit = 100): Promise<{
  logs: AuditLogEntry[];
  needsSqlSetup?: boolean;
  error?: string;
}> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      const needsSql =
        error.message.includes('audit_logs') ||
        error.message.includes('schema cache') ||
        error.code === '42P01';
      return {
        logs: [],
        needsSqlSetup: needsSql,
        error: needsSql
          ? 'Falta ejecutar la migración SQL de Fase 4 (20261216223000_fase4_audit_logs_and_ingest.sql).'
          : `Error cargando auditoría: ${error.message}`,
      };
    }

    return {
      logs: ((data ?? []) as SupabaseAuditRow[]).map((r) => ({
        id: r.id,
        tableName: r.table_name,
        recordId: r.record_id,
        action: r.action,
        oldData: r.old_data,
        newData: r.new_data,
        performedBy: r.performed_by ?? undefined,
        performedByEmail: r.performed_by_email ?? undefined,
        createdAt: r.created_at,
      })),
    };
  }

  return { logs: SEED_AUDIT_DEMO };
}

export async function fetchIncomingDrafts(): Promise<{
  drafts: IncomingReportDraft[];
  needsSqlSetup?: boolean;
  error?: string;
}> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('incoming_report_drafts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      const needsSql =
        error.message.includes('incoming_report_drafts') ||
        error.message.includes('schema cache') ||
        error.code === '42P01';
      return {
        drafts: [],
        needsSqlSetup: needsSql,
        error: needsSql
          ? 'Falta ejecutar la migración SQL de Fase 4 (20261216223000_fase4_audit_logs_and_ingest.sql).'
          : `Error cargando bandeja de ingesta: ${error.message}`,
      };
    }

    return {
      drafts: ((data ?? []) as SupabaseIncomingDraftRow[]).map((r) => ({
        id: r.id,
        sourceChannel: r.source_channel,
        senderName: r.sender_name ?? undefined,
        rawText: r.raw_text,
        status: r.status,
        reviewedBy: r.reviewed_by ?? undefined,
        reviewedAt: r.reviewed_at ?? undefined,
        createdAt: r.created_at,
      })),
    };
  }

  return { drafts: readLocalIncomingDrafts() };
}

export async function createIncomingDraft(
  rawText: string,
  senderName?: string,
  sourceChannel: IncomingReportDraft['sourceChannel'] = 'whatsapp',
): Promise<IncomingReportDraft[]> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('incoming_report_drafts').insert({
      source_channel: sourceChannel,
      sender_name: senderName?.trim() || null,
      raw_text: rawText.trim(),
      status: 'pendiente',
    });
    if (error) throw new Error(`No se pudo registrar el borrador: ${error.message}`);
    const refreshed = await fetchIncomingDrafts();
    return refreshed.drafts;
  }

  const created: IncomingReportDraft = {
    id: `draft-${Date.now()}`,
    sourceChannel,
    senderName: senderName?.trim() || undefined,
    rawText: rawText.trim(),
    status: 'pendiente',
    createdAt: new Date().toISOString(),
  };
  const next = [created, ...readLocalIncomingDrafts()];
  writeLocalIncomingDrafts(next);
  return next;
}

export async function updateIncomingDraftStatus(
  draftId: string,
  status: IncomingDraftStatus,
  reviewedBy: string,
): Promise<IncomingReportDraft[]> {
  const reviewedAt = new Date().toISOString();

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('incoming_report_drafts')
      .update({
        status,
        reviewed_by: reviewedBy.trim() || 'Supervisor',
        reviewed_at: reviewedAt,
      })
      .eq('id', draftId);
    if (error) throw new Error(`No se pudo actualizar el borrador: ${error.message}`);
    const refreshed = await fetchIncomingDrafts();
    return refreshed.drafts;
  }

  const next = readLocalIncomingDrafts().map((d) =>
    d.id === draftId
      ? {
          ...d,
          status,
          reviewedBy: reviewedBy.trim() || 'Supervisor',
          reviewedAt,
        }
      : d,
  );
  writeLocalIncomingDrafts(next);
  return next;
}
