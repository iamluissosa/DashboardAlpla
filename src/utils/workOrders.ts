import type {
  PreventivePlan,
  WorkOrder,
  WorkOrderPriority,
  WorkOrderStatus,
  WorkOrderType,
} from '../types/alpla';

export const WORK_ORDER_TYPE_LABELS: Record<WorkOrderType, string> = {
  preventivo: 'Preventivo',
  correctivo: 'Correctivo',
  predictivo: 'Predictivo',
  mejora: 'Mejora / Ajuste',
  dano_externo: 'Daño Externo',
};

export const WORK_ORDER_PRIORITY_LABELS: Record<WorkOrderPriority, string> = {
  critica: 'Crítica',
  alta: 'Alta',
  media: 'Media',
  baja: 'Baja',
};

export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  abierta: 'Abierta',
  en_proceso: 'En Proceso',
  espera_refaccion: 'Espera Refacción',
  resuelta: 'Resuelta',
  verificada: 'Verificada',
};

export interface SaveWorkOrderInput {
  lineId?: string;
  lineCode: string;
  motorId?: string;
  motorNumber?: number;
  sourceStopId?: string;
  title: string;
  description?: string;
  orderType: WorkOrderType;
  priority: WorkOrderPriority;
  status: WorkOrderStatus;
  assignedTo?: string;
  dueDate?: string;
  estimatedMinutes?: number;
  actualMinutes?: number;
  isExternalDamage: boolean;
  responsibleParty?: string;
  resolutionNotes?: string;
}

export function generateWorkOrderCode(
  existingOrders: Array<Pick<WorkOrder, 'orderCode'>>,
  referenceDate = new Date().toISOString().slice(0, 10),
): string {
  const year = referenceDate.slice(0, 4) || String(new Date().getFullYear());
  const prefix = `OT-${year}-`;
  let maxSeq = 0;

  for (const order of existingOrders) {
    if (!order.orderCode.startsWith(prefix)) continue;
    const suffix = Number(order.orderCode.slice(prefix.length));
    if (Number.isInteger(suffix) && suffix > maxSeq) {
      maxSeq = suffix;
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function validateWorkOrderInput(input: SaveWorkOrderInput): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!input.lineCode.trim()) {
    errors.push('Debes seleccionar una línea de producción.');
  }
  if (!input.title.trim()) {
    errors.push('El título de la orden de trabajo es obligatorio.');
  }
  if (
    input.estimatedMinutes !== undefined &&
    (!Number.isFinite(input.estimatedMinutes) || input.estimatedMinutes < 0)
  ) {
    errors.push('El tiempo estimado debe ser mayor o igual a 0.');
  }
  if (
    input.actualMinutes !== undefined &&
    (!Number.isFinite(input.actualMinutes) || input.actualMinutes < 0)
  ) {
    errors.push('El tiempo real debe ser mayor o igual a 0.');
  }
  if (input.isExternalDamage && !input.responsibleParty?.trim()) {
    errors.push('Para daños externos debes indicar el responsable o tercero.');
  }

  return { valid: errors.length === 0, errors };
}

export function isWorkOrderClosed(status: WorkOrderStatus): boolean {
  return status === 'resuelta' || status === 'verificada';
}

export interface WorkOrderSummary {
  total: number;
  openCount: number;
  inProgressCount: number;
  waitingPartsCount: number;
  closedCount: number;
  criticalOpenCount: number;
  overdueCount: number;
}

export function computeWorkOrderSummary(
  orders: WorkOrder[],
  todayStr = new Date().toISOString().slice(0, 10),
): WorkOrderSummary {
  let openCount = 0;
  let inProgressCount = 0;
  let waitingPartsCount = 0;
  let closedCount = 0;
  let criticalOpenCount = 0;
  let overdueCount = 0;

  for (const wo of orders) {
    if (wo.status === 'abierta') openCount += 1;
    else if (wo.status === 'en_proceso') inProgressCount += 1;
    else if (wo.status === 'espera_refaccion') waitingPartsCount += 1;
    else closedCount += 1;

    if (!isWorkOrderClosed(wo.status)) {
      if (wo.priority === 'critica') {
        criticalOpenCount += 1;
      }
      if (wo.dueDate && wo.dueDate < todayStr) {
        overdueCount += 1;
      }
    }
  }

  return {
    total: orders.length,
    openCount,
    inProgressCount,
    waitingPartsCount,
    closedCount,
    criticalOpenCount,
    overdueCount,
  };
}

export type PreventiveDueStatus = 'vencido' | 'proximo' | 'al_dia';

export function computePreventiveDueStatus(
  plan: Pick<PreventivePlan, 'nextDueDate'>,
  todayStr = new Date().toISOString().slice(0, 10),
): PreventiveDueStatus {
  if (plan.nextDueDate < todayStr) return 'vencido';

  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  const dueMs = Date.parse(`${plan.nextDueDate}T00:00:00Z`);
  if (!Number.isFinite(todayMs) || !Number.isFinite(dueMs)) return 'al_dia';

  const diffDays = Math.round((dueMs - todayMs) / (1000 * 60 * 60 * 24));
  return diffDays <= 7 ? 'proximo' : 'al_dia';
}

export function advanceDateByFrequency(dateStr: string, frequencyDays: number): string {
  const baseMs = Date.parse(`${dateStr}T00:00:00Z`);
  if (!Number.isFinite(baseMs)) return dateStr;
  const nextDate = new Date(baseMs + Math.max(1, frequencyDays) * 24 * 60 * 60 * 1000);
  return nextDate.toISOString().slice(0, 10);
}
