import { SEED_PREVENTIVE_PLANS, SEED_WORK_ORDERS } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { PreventivePlan, WorkOrder, WorkOrderStatus } from '../types/alpla';
import {
  advanceDateByFrequency,
  generateWorkOrderCode,
  isWorkOrderClosed,
  type SaveWorkOrderInput,
} from '../utils/workOrders';

const DEMO_WORK_ORDERS_KEY = 'alpla_demo_work_orders_v1';
const DEMO_PREVENTIVES_KEY = 'alpla_demo_preventives_v1';

interface SupabaseWorkOrderRow {
  id: string;
  order_code: string;
  line_id: string | null;
  line_code: string;
  motor_id: string | null;
  motor_number: number | null;
  source_stop_id: string | null;
  title: string;
  description: string | null;
  order_type: WorkOrder['orderType'];
  priority: WorkOrder['priority'];
  status: WorkOrder['status'];
  assigned_to: string | null;
  due_date: string | null;
  estimated_minutes: number | null;
  actual_minutes: number | null;
  is_external_damage: boolean;
  responsible_party: string | null;
  resolution_notes: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface SupabasePreventiveRow {
  id: string;
  line_id: string | null;
  line_code: string;
  motor_id: string | null;
  motor_number: number | null;
  title: string;
  frequency_days: number;
  next_due_date: string;
  last_completed_date: string | null;
  assigned_to: string | null;
  checklist: string | null;
  is_active: boolean;
  created_at: string;
}

function formatLineName(code: string): string {
  return code === 'fresh' ? 'Línea Fresh' : `Línea ${code}`;
}

function readLocalWorkOrders(): WorkOrder[] {
  try {
    const raw = localStorage.getItem(DEMO_WORK_ORDERS_KEY);
    if (!raw) {
      localStorage.setItem(DEMO_WORK_ORDERS_KEY, JSON.stringify(SEED_WORK_ORDERS));
      return SEED_WORK_ORDERS;
    }
    const parsed = JSON.parse(raw) as WorkOrder[];
    return Array.isArray(parsed) ? parsed : SEED_WORK_ORDERS;
  } catch {
    return SEED_WORK_ORDERS;
  }
}

function writeLocalWorkOrders(items: WorkOrder[]): void {
  try {
    localStorage.setItem(DEMO_WORK_ORDERS_KEY, JSON.stringify(items));
  } catch {
    // Ignorar error de cuota
  }
}

function readLocalPreventives(): PreventivePlan[] {
  try {
    const raw = localStorage.getItem(DEMO_PREVENTIVES_KEY);
    if (!raw) {
      localStorage.setItem(DEMO_PREVENTIVES_KEY, JSON.stringify(SEED_PREVENTIVE_PLANS));
      return SEED_PREVENTIVE_PLANS;
    }
    const parsed = JSON.parse(raw) as PreventivePlan[];
    return Array.isArray(parsed) ? parsed : SEED_PREVENTIVE_PLANS;
  } catch {
    return SEED_PREVENTIVE_PLANS;
  }
}

function writeLocalPreventives(items: PreventivePlan[]): void {
  try {
    localStorage.setItem(DEMO_PREVENTIVES_KEY, JSON.stringify(items));
  } catch {
    // Ignorar error de cuota
  }
}

function mapWorkOrderRow(row: SupabaseWorkOrderRow): WorkOrder {
  return {
    id: row.id,
    orderCode: row.order_code,
    lineId: row.line_id ?? undefined,
    lineCode: row.line_code,
    lineName: formatLineName(row.line_code),
    motorId: row.motor_id ?? undefined,
    motorNumber: row.motor_number ?? undefined,
    sourceStopId: row.source_stop_id ?? undefined,
    title: row.title,
    description: row.description ?? undefined,
    orderType: row.order_type,
    priority: row.priority,
    status: row.status,
    assignedTo: row.assigned_to ?? undefined,
    dueDate: row.due_date ?? undefined,
    estimatedMinutes: row.estimated_minutes ?? undefined,
    actualMinutes: row.actual_minutes ?? undefined,
    isExternalDamage: row.is_external_damage,
    responsibleParty: row.responsible_party ?? undefined,
    resolutionNotes: row.resolution_notes ?? undefined,
    closedAt: row.closed_at ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPreventiveRow(row: SupabasePreventiveRow): PreventivePlan {
  return {
    id: row.id,
    lineId: row.line_id ?? undefined,
    lineCode: row.line_code,
    lineName: formatLineName(row.line_code),
    motorId: row.motor_id ?? undefined,
    motorNumber: row.motor_number ?? undefined,
    title: row.title,
    frequencyDays: row.frequency_days,
    nextDueDate: row.next_due_date,
    lastCompletedDate: row.last_completed_date ?? undefined,
    assignedTo: row.assigned_to ?? undefined,
    checklist: row.checklist ?? undefined,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

export async function fetchCmmsData(): Promise<{
  workOrders: WorkOrder[];
  preventivePlans: PreventivePlan[];
  source: 'supabase' | 'local';
  needsSqlSetup?: boolean;
  error?: string;
}> {
  if (isSupabaseConfigured && supabase) {
    const [woRes, prevRes] = await Promise.all([
      supabase
        .from('work_orders')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('preventive_plans')
        .select('*')
        .order('next_due_date', { ascending: true }),
    ]);

    if (woRes.error || prevRes.error) {
      const msg = woRes.error?.message ?? prevRes.error?.message ?? '';
      const needsSql =
        msg.includes('work_orders') ||
        msg.includes('preventive_plans') ||
        msg.includes('schema cache') ||
        woRes.error?.code === '42P01';
      return {
        workOrders: [],
        preventivePlans: [],
        source: 'supabase',
        needsSqlSetup: needsSql,
        error: needsSql
          ? 'Falta ejecutar la migración SQL de Fase 2 (20261216213000_fase2_work_orders_and_preventives.sql).'
          : `Error cargando CMMS: ${msg}`,
      };
    }

    return {
      workOrders: ((woRes.data ?? []) as SupabaseWorkOrderRow[]).map(mapWorkOrderRow),
      preventivePlans: ((prevRes.data ?? []) as SupabasePreventiveRow[]).map(mapPreventiveRow),
      source: 'supabase',
    };
  }

  return {
    workOrders: readLocalWorkOrders(),
    preventivePlans: readLocalPreventives(),
    source: 'local',
  };
}

export async function createWorkOrder(
  input: SaveWorkOrderInput,
  existingOrders: WorkOrder[],
): Promise<WorkOrder[]> {
  const orderCode = generateWorkOrderCode(existingOrders);
  const closedAt = isWorkOrderClosed(input.status) ? new Date().toISOString() : null;

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('work_orders').insert({
      order_code: orderCode,
      line_id: input.lineId ?? null,
      line_code: input.lineCode,
      motor_id: input.motorId ?? null,
      motor_number: input.motorNumber ?? null,
      source_stop_id: input.sourceStopId ?? null,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      order_type: input.orderType,
      priority: input.priority,
      status: input.status,
      assigned_to: input.assignedTo?.trim() || null,
      due_date: input.dueDate?.trim() || null,
      estimated_minutes: input.estimatedMinutes ?? null,
      actual_minutes: input.actualMinutes ?? null,
      is_external_damage: input.isExternalDamage,
      responsible_party: input.isExternalDamage ? input.responsibleParty?.trim() || null : null,
      resolution_notes: input.resolutionNotes?.trim() || null,
      closed_at: closedAt,
    });

    if (error) {
      throw new Error(`No se pudo crear la orden de trabajo: ${error.message}`);
    }

    const refreshed = await fetchCmmsData();
    if (refreshed.error) throw new Error(refreshed.error);
    return refreshed.workOrders;
  }

  const created: WorkOrder = {
    id: `wo-${Date.now()}`,
    orderCode,
    lineId: input.lineId,
    lineCode: input.lineCode,
    lineName: formatLineName(input.lineCode),
    motorId: input.motorId,
    motorNumber: input.motorNumber,
    sourceStopId: input.sourceStopId,
    title: input.title.trim(),
    description: input.description?.trim() || undefined,
    orderType: input.orderType,
    priority: input.priority,
    status: input.status,
    assignedTo: input.assignedTo?.trim() || undefined,
    dueDate: input.dueDate?.trim() || undefined,
    estimatedMinutes: input.estimatedMinutes,
    actualMinutes: input.actualMinutes,
    isExternalDamage: input.isExternalDamage,
    responsibleParty: input.isExternalDamage ? input.responsibleParty?.trim() || undefined : undefined,
    resolutionNotes: input.resolutionNotes?.trim() || undefined,
    closedAt: closedAt ?? undefined,
    createdAt: new Date().toISOString(),
  };

  const next = [created, ...readLocalWorkOrders()];
  writeLocalWorkOrders(next);
  return next;
}

export async function updateWorkOrderStatus(
  orderId: string,
  status: WorkOrderStatus,
  resolutionNotes?: string,
): Promise<WorkOrder[]> {
  const closedAt = isWorkOrderClosed(status) ? new Date().toISOString() : null;

  if (isSupabaseConfigured && supabase) {
    const payload: Record<string, unknown> = {
      status,
      closed_at: closedAt,
    };
    if (resolutionNotes !== undefined) {
      payload.resolution_notes = resolutionNotes.trim() || null;
    }

    const { error } = await supabase.from('work_orders').update(payload).eq('id', orderId);
    if (error) {
      throw new Error(`No se pudo actualizar el estado de la OT: ${error.message}`);
    }

    const refreshed = await fetchCmmsData();
    if (refreshed.error) throw new Error(refreshed.error);
    return refreshed.workOrders;
  }

  const next = readLocalWorkOrders().map((wo) =>
    wo.id === orderId
      ? {
          ...wo,
          status,
          closedAt: closedAt ?? undefined,
          resolutionNotes:
            resolutionNotes !== undefined ? resolutionNotes.trim() || undefined : wo.resolutionNotes,
          updatedAt: new Date().toISOString(),
        }
      : wo,
  );
  writeLocalWorkOrders(next);
  return next;
}

export async function deleteWorkOrder(orderId: string): Promise<WorkOrder[]> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('work_orders').delete().eq('id', orderId);
    if (error) throw new Error(`No se pudo eliminar la OT: ${error.message}`);
    const refreshed = await fetchCmmsData();
    if (refreshed.error) throw new Error(refreshed.error);
    return refreshed.workOrders;
  }

  const next = readLocalWorkOrders().filter((wo) => wo.id !== orderId);
  writeLocalWorkOrders(next);
  return next;
}

export interface SavePreventivePlanInput {
  lineId?: string;
  lineCode: string;
  motorId?: string;
  motorNumber?: number;
  title: string;
  frequencyDays: number;
  nextDueDate: string;
  assignedTo?: string;
  checklist?: string;
}

export async function createPreventivePlan(
  input: SavePreventivePlanInput,
): Promise<PreventivePlan[]> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('preventive_plans').insert({
      line_id: input.lineId ?? null,
      line_code: input.lineCode,
      motor_id: input.motorId ?? null,
      motor_number: input.motorNumber ?? null,
      title: input.title.trim(),
      frequency_days: Math.max(1, Math.round(input.frequencyDays)),
      next_due_date: input.nextDueDate,
      assigned_to: input.assignedTo?.trim() || null,
      checklist: input.checklist?.trim() || null,
      is_active: true,
    });
    if (error) throw new Error(`No se pudo crear el plan preventivo: ${error.message}`);
    const refreshed = await fetchCmmsData();
    if (refreshed.error) throw new Error(refreshed.error);
    return refreshed.preventivePlans;
  }

  const created: PreventivePlan = {
    id: `prev-${Date.now()}`,
    lineId: input.lineId,
    lineCode: input.lineCode,
    lineName: formatLineName(input.lineCode),
    motorId: input.motorId,
    motorNumber: input.motorNumber,
    title: input.title.trim(),
    frequencyDays: Math.max(1, Math.round(input.frequencyDays)),
    nextDueDate: input.nextDueDate,
    assignedTo: input.assignedTo?.trim() || undefined,
    checklist: input.checklist?.trim() || undefined,
    isActive: true,
  };

  const next = [...readLocalPreventives(), created].sort((a, b) =>
    a.nextDueDate.localeCompare(b.nextDueDate),
  );
  writeLocalPreventives(next);
  return next;
}

export async function completePreventivePlan(
  plan: PreventivePlan,
  completedDate = new Date().toISOString().slice(0, 10),
): Promise<PreventivePlan[]> {
  const nextDue = advanceDateByFrequency(completedDate, plan.frequencyDays);

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('preventive_plans')
      .update({
        last_completed_date: completedDate,
        next_due_date: nextDue,
      })
      .eq('id', plan.id);
    if (error) throw new Error(`No se pudo registrar la ejecución: ${error.message}`);
    const refreshed = await fetchCmmsData();
    if (refreshed.error) throw new Error(refreshed.error);
    return refreshed.preventivePlans;
  }

  const next = readLocalPreventives()
    .map((p) =>
      p.id === plan.id
        ? { ...p, lastCompletedDate: completedDate, nextDueDate: nextDue }
        : p,
    )
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  writeLocalPreventives(next);
  return next;
}
