import type { DailyReport, StopCategory } from '../types/alpla';
import type { EntityEfficiencySummary } from './comparisonMetrics';

const CATEGORY_LABELS: Record<StopCategory, string> = {
  mecanica: 'Falla Mecánica',
  electrica: 'Falla Eléctrica',
  neumatica: 'Falla Neumática',
  proceso_calidad: 'Proceso / Calidad',
  cambio_formato: 'Cambio de Formato',
  insumos: 'Falta de Insumos',
  externo: 'Daño Externo',
  otro: 'Otro',
};

function escapeCsvCell(value: string | number | boolean | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  // Neutraliza inyección de fórmulas CSV (CWE-1236) al abrir en Excel/Sheets,
  // manteniendo intactos valores numéricos puros.
  const isNumeric = typeof value === 'number';
  const safeStr = !isNumeric && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safeStr)) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

function toCsvLines(headers: string[], rows: Array<Array<string | number | boolean | undefined | null>>): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}

export function buildProductionStopsCsv(reports: DailyReport[]): string {
  const headers = [
    'Fecha',
    'Turno',
    'Operador',
    'Línea',
    'Producto',
    'Estado',
    'Motores',
    'Minutos Parada',
    'Categoría',
    'Velocidad Motor',
    'Causa Raíz',
    'Estado Relevo',
  ];

  const rows: Array<Array<string | number | undefined>> = [];
  for (const rep of reports) {
    if (rep.reportType !== 'produccion') continue;
    for (const stop of rep.stops) {
      rows.push([
        rep.reportDate,
        rep.shift,
        rep.operatorName,
        stop.lineName,
        stop.productName,
        stop.hasStop ? 'Con parada' : 'Sin reporte',
        stop.motors.map((m) => `M${String(m).padStart(2, '0')}`).join(' '),
        stop.downtimeMinutes,
        stop.hasStop && stop.stopCategory ? CATEGORY_LABELS[stop.stopCategory] : '',
        stop.speedTierAtStop ?? '',
        stop.rootCause ?? '',
        rep.handoverStatus ?? 'abierto',
      ]);
    }
  }

  return toCsvLines(headers, rows);
}

export function buildMaintenanceActivitiesCsv(reports: DailyReport[]): string {
  const headers = [
    'Fecha',
    'Turno',
    'Responsable',
    'Línea',
    'Categoría',
    'Descripción',
    'Motores Afectados',
    'Daño Externo',
    'Tercero Responsable',
  ];

  const rows: Array<Array<string | number | undefined>> = [];
  for (const rep of reports) {
    if (rep.reportType !== 'mantenimiento') continue;
    for (const act of rep.activities) {
      rows.push([
        rep.reportDate,
        rep.shift,
        rep.operatorName,
        act.lineName,
        act.category,
        act.description,
        act.allMotors
          ? 'Todos'
          : act.motorsAffected.map((m) => `M${String(m).padStart(2, '0')}`).join(' '),
        act.isExternalDamage ? 'Sí' : 'No',
        act.responsibleParty ?? '',
      ]);
    }
  }

  return toCsvLines(headers, rows);
}

export function buildComparisonCsv(entities: EntityEfficiencySummary[]): string {
  const headers = [
    'Entidad',
    'Líneas-Turno',
    'Limpios',
    'Paradas',
    'Min. Programados',
    'Min. Operativos',
    'Min. Parada',
    'Disponibilidad %',
    'Continuidad %',
    'MTTR (min)',
    'MTBF (min)',
    'Paradas / 100h',
    'Min / Línea-Turno',
    'Índice Eficiencia',
    'Tendencia',
    'Pendiente (min/período)',
    'Causa Principal',
  ];

  const trendLabels = {
    improving: 'Mejorando',
    stable: 'Estable',
    worsening: 'Empeorando',
  } as const;

  const rows = entities.map((e) => [
    e.label,
    e.totalLineShifts,
    e.cleanLineShifts,
    e.stopEvents,
    e.scheduledMinutes,
    e.operatingMinutes,
    e.downtimeMinutes,
    e.availabilityPct,
    e.continuityRate,
    e.mttrMinutes,
    e.mtbfMinutes,
    e.stopsPer100h,
    e.minutesPerLineShift,
    e.efficiencyScore,
    trendLabels[e.trendDirection],
    e.trendSlopeMinutes,
    e.topCategoryLabel ?? '',
  ]);

  return toCsvLines(headers, rows);
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
