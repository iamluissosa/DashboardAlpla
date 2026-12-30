import type { KpiMetricKey, KpiOperator, KpiTarget, ShiftType } from '../types/alpla';

export const KPI_METRIC_META: Record<
  KpiMetricKey,
  {
    label: string;
    shortLabel: string;
    unit: string;
    isPercent: boolean;
    defaultOperator: KpiOperator;
    defaultValue: number;
    description: string;
  }
> = {
  downtimeMinutes: {
    label: 'Minutos de parada',
    shortLabel: 'Parada (min)',
    unit: 'min',
    isPercent: false,
    defaultOperator: 'lt',
    defaultValue: 10,
    description: 'Tiempo máximo de parada por línea y turno',
  },
  minutesPerLineShift: {
    label: 'Minutos / Línea-turno',
    shortLabel: 'Min/Turno',
    unit: 'min',
    isPercent: false,
    defaultOperator: 'lt',
    defaultValue: 10,
    description: 'Promedio de minutos detenidos por línea-turno',
  },
  availabilityPct: {
    label: 'Disponibilidad %',
    shortLabel: 'Disponib.',
    unit: '%',
    isPercent: true,
    defaultOperator: 'gte',
    defaultValue: 98,
    description: 'Porcentaje mínimo de tiempo operativo respecto al programado',
  },
  continuityRate: {
    label: 'Continuidad %',
    shortLabel: 'Continuidad',
    unit: '%',
    isPercent: true,
    defaultOperator: 'gte',
    defaultValue: 90,
    description: 'Porcentaje mínimo de líneas-turno sin ninguna parada',
  },
  mttrMinutes: {
    label: 'MTTR (min)',
    shortLabel: 'MTTR',
    unit: 'min',
    isPercent: false,
    defaultOperator: 'lte',
    defaultValue: 15,
    description: 'Tiempo medio de reparación máximo por evento',
  },
  stopEvents: {
    label: 'Paradas (eventos)',
    shortLabel: 'Eventos',
    unit: 'ev.',
    isPercent: false,
    defaultOperator: 'lte',
    defaultValue: 2,
    description: 'Cantidad máxima de eventos de parada por período',
  },
};

export const KPI_OPERATOR_SYMBOLS: Record<KpiOperator, string> = {
  lt: '<',
  lte: '≤',
  gt: '>',
  gte: '≥',
};

export const KPI_OPERATOR_LABELS: Record<KpiOperator, string> = {
  lt: 'Menor que (<)',
  lte: 'Menor o igual (≤)',
  gt: 'Mayor que (>)',
  gte: 'Mayor o igual (≥)',
};

export const DEFAULT_KPI_TARGETS: KpiTarget[] = [
  {
    id: 'default-downtime-global',
    metricKey: 'downtimeMinutes',
    operator: 'lt',
    targetValue: 10,
    label: 'Parada por línea y turno (< 10 min)',
    isActive: true,
  },
  {
    id: 'default-availability-global',
    metricKey: 'availabilityPct',
    operator: 'gte',
    targetValue: 98,
    label: 'Disponibilidad mínima de línea (>= 98%)',
    isActive: true,
  },
  {
    id: 'default-mttr-global',
    metricKey: 'mttrMinutes',
    operator: 'lte',
    targetValue: 15,
    label: 'MTTR máximo promedio (<= 15 min)',
    isActive: true,
  },
  {
    id: 'default-continuity-global',
    metricKey: 'continuityRate',
    operator: 'gte',
    targetValue: 90,
    label: 'Continuidad mínima (>= 90%)',
    isActive: true,
  },
];

export function formatKpiValue(metricKey: KpiMetricKey, value: number): string {
  const meta = KPI_METRIC_META[metricKey];
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return meta.unit === '%' ? `${rounded}%` : `${rounded} ${meta.unit}`;
}

export function formatKpiRule(target: Pick<KpiTarget, 'metricKey' | 'operator' | 'targetValue'>): string {
  return `${KPI_OPERATOR_SYMBOLS[target.operator]} ${formatKpiValue(target.metricKey, target.targetValue)}`;
}

export function getKpiScopeLabel(
  target: Pick<KpiTarget, 'lineCode' | 'shift'>,
  lineNameByCode?: Record<string, string>,
): string {
  const lineText = target.lineCode
    ? lineNameByCode?.[target.lineCode] ?? target.lineCode
    : 'Todas las líneas';
  const shiftLabels: Record<ShiftType, string> = {
    diurno: 'Turno Mañana',
    nocturno: 'Turno Noche',
    vespertino: 'Turno Vespertino',
  };
  const shiftText = target.shift ? shiftLabels[target.shift] : 'Todos los turnos';
  return `${lineText} · ${shiftText}`;
}

/**
 * Resuelve el objetivo KPI más específico aplicable.
 * Precedencia: Línea + Turno > Solo Línea > Solo Turno > Global.
 */
export function resolveKpiTarget(
  targets: KpiTarget[],
  metricKey: KpiMetricKey,
  scope?: { lineCode?: string; shift?: ShiftType },
): KpiTarget | null {
  const candidates = targets.filter((t) => t.isActive && t.metricKey === metricKey);
  if (candidates.length === 0) return null;

  const lineCode = scope?.lineCode;
  const shift = scope?.shift;

  const exactMatch =
    lineCode && shift
      ? candidates.find((t) => t.lineCode === lineCode && t.shift === shift)
      : undefined;
  if (exactMatch) return exactMatch;

  const lineOnly = lineCode
    ? candidates.find((t) => t.lineCode === lineCode && !t.shift)
    : undefined;
  if (lineOnly) return lineOnly;

  const shiftOnly = shift
    ? candidates.find((t) => !t.lineCode && t.shift === shift)
    : undefined;
  if (shiftOnly) return shiftOnly;

  return candidates.find((t) => !t.lineCode && !t.shift) ?? candidates[0] ?? null;
}

/**
 * Evalúa si un valor medido cumple el objetivo KPI.
 */
export function evaluateKpiTarget(
  value: number,
  target: Pick<KpiTarget, 'operator' | 'targetValue'>,
): boolean {
  switch (target.operator) {
    case 'lt':
      return value < target.targetValue;
    case 'lte':
      return value <= target.targetValue;
    case 'gt':
      return value > target.targetValue;
    case 'gte':
      return value >= target.targetValue;
  }
}

export function validateKpiTarget(
  target: Pick<KpiTarget, 'metricKey' | 'label' | 'targetValue'>,
): string | null {
  if (!target.label.trim()) {
    return 'El nombre o descripción del KPI es obligatorio.';
  }
  if (!Number.isFinite(target.targetValue) || target.targetValue < 0) {
    return 'El valor objetivo debe ser un número mayor o igual a 0.';
  }
  if (KPI_METRIC_META[target.metricKey].isPercent && target.targetValue > 100) {
    return 'El valor objetivo para métricas porcentuales no puede superar 100%.';
  }
  return null;
}
