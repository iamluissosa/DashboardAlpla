import type {
  DailyReport,
  MotorSpeedTier,
  ShiftType,
  StopCategory,
} from '../types/alpla';
import {
  DEFAULT_SHIFT_MINUTES,
  resolveShiftDurationMinutes,
  type ShiftDurationMap,
} from './shiftConfig.ts';

export type ComparisonDimension =
  | 'period'
  | 'month'
  | 'line'
  | 'shift'
  | 'operator'
  | 'product';

export const SHIFT_LABELS_ES: Record<ShiftType, string> = {
  diurno: 'Turno Día (Mañana)',
  nocturno: 'Turno Noche',
  vespertino: 'Turno Tarde (Vespertino)',
};
export type TrendGranularity = 'day' | 'week' | 'month';
export type TrendDirection = 'improving' | 'stable' | 'worsening';
export type ComparisonChartType = 'line' | 'bar' | 'area' | 'stacked';
export type ComparisonMetricKey =
  | 'downtimeMinutes'
  | 'stopEvents'
  | 'availabilityPct'
  | 'continuityRate'
  | 'mttrMinutes'
  | 'minutesPerLineShift';

export interface DateRange {
  from: string; // YYYY-MM-DD
  to: string;   // YYYY-MM-DD
}

export interface ComparisonFilterState {
  dimension: ComparisonDimension;
  granularity: TrendGranularity;
  rangeA: DateRange;
  rangeB?: DateRange;
  selectedEntities: string[];
  lineFilter: string[];
  operatorFilter: string[];
  productFilter: string[];
  shifts: ShiftType[];
}

export interface ComparisonOption {
  key: string;
  label: string;
  count: number;
}

export interface NormalizedStopRecord {
  reportId: string;
  reportDate: string;
  shift: ShiftType;
  operatorName: string;
  lineCode: string;
  lineName: string;
  productName: string;
  hasStop: boolean;
  downtimeMinutes: number;
  shiftDurationMinutes: number;
  stopCategory: StopCategory;
  speedTierAtStop: MotorSpeedTier | 'no_especificada';
  motors: number[];
}

export interface EntityEfficiencySummary {
  key: string;
  label: string;
  color: string;
  scheduledMinutes: number;
  operatingMinutes: number;
  downtimeMinutes: number;
  totalLineShifts: number;
  cleanLineShifts: number;
  stopEvents: number;
  availabilityPct: number;
  continuityRate: number;
  mttrMinutes: number;
  mtbfMinutes: number;
  stopsPer100h: number;
  minutesPerLineShift: number;
  efficiencyScore: number;
  sampleSizeWarning: boolean;
  trendDirection: TrendDirection;
  trendSlopeMinutes: number;
  topCategory: StopCategory | null;
  topCategoryLabel: string | null;
}

export interface MultiSeriesBucketValue {
  downtimeMinutes: number;
  stopEvents: number;
  availabilityPct: number;
  continuityRate: number;
  mttrMinutes: number;
  minutesPerLineShift: number;
  movingAvgMinutes: number;
  scheduledMinutes: number;
  totalLineShifts: number;
  cleanLineShifts: number;
}

export interface MultiSeriesTrendPoint {
  bucketKey: string;
  label: string;
  values: Record<string, MultiSeriesBucketValue>;
}

export interface ComparisonKpiDelta {
  availabilityDeltaPct: number;
  continuityDeltaPct: number;
  downtimeDeltaMin: number;
  downtimeDeltaPct: number | null;
  mttrDeltaMin: number;
  mtbfDeltaMin: number;
  stopEventsDelta: number;
  efficiencyScoreDelta: number;
}

export interface CategoryComparisonRow {
  category: StopCategory;
  label: string;
  totalMinutes: number;
  totalEvents: number;
  byEntity: Record<string, { minutes: number; events: number; sharePct: number }>;
}

export interface SpeedTierComparisonRow {
  speedTier: MotorSpeedTier | 'no_especificada';
  label: string;
  totalMinutes: number;
  totalEvents: number;
  byEntity: Record<string, { minutes: number; events: number; sharePct: number }>;
}

export interface ComparisonDataset {
  entities: EntityEfficiencySummary[];
  trendPoints: MultiSeriesTrendPoint[];
  deltaAB: ComparisonKpiDelta | null;
  categoryRows: CategoryComparisonRow[];
  speedTierRows: SpeedTierComparisonRow[];
  totalRecords: number;
}

export const COMPARISON_PALETTE = [
  '#38bdf8', // sky
  '#fbbf24', // amber
  '#34d399', // emerald
  '#a78bfa', // violet
  '#fb7185', // rose
] as const;

export const MAX_COMPARISON_ENTITIES = 5;

export const STOP_CATEGORY_LABELS_MAP: Record<StopCategory, string> = {
  mecanica: 'Falla Mecánica',
  electrica: 'Falla Eléctrica',
  neumatica: 'Falla Neumática',
  proceso_calidad: 'Proceso / Calidad',
  cambio_formato: 'Cambio de Formato',
  insumos: 'Falta de Insumos',
  externo: 'Daño Externo',
  otro: 'Otro',
};

const SPEED_TIER_LABELS: Record<MotorSpeedTier | 'no_especificada', string> = {
  alta: 'Alta',
  media: 'Media',
  baja: 'Baja',
  no_especificada: 'Sin especificar',
};

export interface ComparisonMonthOption {
  key: string;       // YYYY-MM
  year: number;
  month: number;     // 1..12
  monthName: string; // Enero..Diciembre
  label: string;     // Enero 2026
  count: number;
}

export const FULL_MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

const SHORT_MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

function parseIsoUtc(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}

function toIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const parsed = parseIsoUtc(dateStr);
  if (!parsed) return dateStr;
  parsed.setUTCDate(parsed.getUTCDate() + deltaDays);
  return toIsoDate(parsed);
}

export function formatShortBucketLabel(
  bucketKey: string,
  granularity: TrendGranularity,
): string {
  if (granularity === 'day') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bucketKey);
    if (!match) return bucketKey;
    return `${match[3]} ${SHORT_MONTHS_ES[Number(match[2]) - 1] ?? match[2]}`;
  }
  if (granularity === 'week') {
    const match = /^(\d{4})-W(\d{2})$/.exec(bucketKey);
    if (!match) return bucketKey;
    return `S${match[2]} '${match[1].slice(-2)}`;
  }
  const match = /^(\d{4})-(\d{2})$/.exec(bucketKey);
  if (!match) return bucketKey;
  return `${SHORT_MONTHS_ES[Number(match[2]) - 1] ?? match[2]} '${match[1].slice(-2)}`;
}

export function getTrendBucketKey(
  dateStr: string,
  granularity: TrendGranularity,
): string {
  if (granularity === 'day') return dateStr;
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!parts) return dateStr;
  if (granularity === 'month') return `${parts[1]}-${parts[2]}`;

  const utcDate = parseIsoUtc(dateStr);
  if (!utcDate) return dateStr;
  const dayOfWeek = utcDate.getUTCDay() || 7;
  const thursday = new Date(utcDate.getTime());
  thursday.setUTCDate(utcDate.getUTCDate() + (4 - dayOfWeek));
  const isoYear = thursday.getUTCFullYear();
  const jan1 = new Date(Date.UTC(isoYear, 0, 1));
  const diffDays = Math.floor((thursday.getTime() - jan1.getTime()) / 86_400_000);
  const weekNumber = Math.floor(diffDays / 7) + 1;
  return `${isoYear}-W${String(weekNumber).padStart(2, '0')}`;
}

export function isDateInRange(dateStr: string, range: DateRange): boolean {
  if (range.from && dateStr < range.from) return false;
  if (range.to && dateStr > range.to) return false;
  return true;
}

export function getAvailableDateBounds(reports: DailyReport[]): DateRange {
  const dates = reports
    .filter((r) => r.reportType === 'produccion')
    .map((r) => r.reportDate)
    .sort((a, b) => a.localeCompare(b));

  if (dates.length === 0) {
    const today = toIsoDate(new Date());
    return { from: shiftIsoDate(today, -13), to: today };
  }

  return {
    from: dates[0],
    to: dates[dates.length - 1],
  };
}

export type ComparisonPresetId =
  | 'last7'
  | 'last14'
  | 'last30'
  | 'last3m'
  | 'last4m'
  | 'last5m'
  | 'last6m'
  | 'all';

export function shiftIsoMonths(dateStr: string, deltaMonths: number): string {
  const parsed = parseIsoUtc(dateStr);
  if (!parsed) return dateStr;
  const targetDay = parsed.getUTCDate();
  const target = new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth() + deltaMonths, 1),
  );
  const lastDayOfMonth = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(targetDay, lastDayOfMonth));
  return toIsoDate(target);
}

export function formatMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return monthKey;
  const monthIdx = Number(match[2]) - 1;
  return `${FULL_MONTHS_ES[monthIdx] ?? match[2]} ${match[1]}`;
}

export function getMonthDateRange(monthKey: string): DateRange {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return { from: monthKey, to: monthKey };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    from: `${match[1]}-${match[2]}-01`,
    to: `${match[1]}-${match[2]}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function extractMonthOptions(reports: DailyReport[]): ComparisonMonthOption[] {
  const map = new Map<string, number>();

  for (const rep of reports) {
    if (rep.reportType !== 'produccion') continue;
    const match = /^(\d{4})-(\d{2})/.exec(rep.reportDate.trim());
    if (!match) continue;
    const key = `${match[1]}-${match[2]}`;
    map.set(key, (map.get(key) ?? 0) + Math.max(1, rep.stops.length));
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, count]) => {
      const [yearStr, monthStr] = key.split('-');
      const year = Number(yearStr);
      const month = Number(monthStr);
      const monthName = FULL_MONTHS_ES[month - 1] ?? monthStr;
      return {
        key,
        year,
        month,
        monthName,
        label: `${monthName} ${year}`,
        count,
      };
    });
}

export function buildPresetRanges(
  reports: DailyReport[],
  preset: ComparisonPresetId,
): { rangeA: DateRange; rangeB: DateRange } {
  const bounds = getAvailableDateBounds(reports);
  if (preset === 'all') {
    const fromDate = parseIsoUtc(bounds.from);
    const toDate = parseIsoUtc(bounds.to);
    const totalDays =
      fromDate && toDate
        ? Math.max(1, Math.round((toDate.getTime() - fromDate.getTime()) / 86_400_000) + 1)
        : 7;
    const half = Math.max(1, Math.floor(totalDays / 2));
    const rangeB: DateRange = {
      from: bounds.from,
      to: shiftIsoDate(bounds.from, half - 1),
    };
    const rangeA: DateRange = {
      from: shiftIsoDate(bounds.from, half),
      to: bounds.to,
    };
    return { rangeA, rangeB };
  }

  if (
    preset === 'last3m' ||
    preset === 'last4m' ||
    preset === 'last5m' ||
    preset === 'last6m'
  ) {
    const monthsCount =
      preset === 'last3m' ? 3 : preset === 'last4m' ? 4 : preset === 'last5m' ? 5 : 6;
    const rangeA: DateRange = {
      from: shiftIsoMonths(bounds.to, -monthsCount),
      to: bounds.to,
    };
    const rangeB: DateRange = {
      from: shiftIsoMonths(rangeA.from, -monthsCount),
      to: shiftIsoDate(rangeA.from, -1),
    };
    return { rangeA, rangeB };
  }

  const days = preset === 'last7' ? 7 : preset === 'last14' ? 14 : 30;
  const rangeA: DateRange = {
    from: shiftIsoDate(bounds.to, -(days - 1)),
    to: bounds.to,
  };
  const rangeB: DateRange = {
    from: shiftIsoDate(rangeA.from, -days),
    to: shiftIsoDate(rangeA.from, -1),
  };
  return { rangeA, rangeB };
}

export function flattenProductionStops(
  reports: DailyReport[],
  defaultShiftMinutes = DEFAULT_SHIFT_MINUTES,
  shiftDurationMap?: ShiftDurationMap,
): NormalizedStopRecord[] {
  const records: NormalizedStopRecord[] = [];

  for (const rep of reports) {
    if (rep.reportType !== 'produccion') continue;
    const shiftDurationMinutes = resolveShiftDurationMinutes(rep.shift, {
      reportDurationMinutes: rep.shiftDurationMinutes,
      shiftDurationMap,
      fallbackMinutes: defaultShiftMinutes,
    });
    const operatorName = rep.operatorName.trim() || 'Sin operador';

    for (const stop of rep.stops) {
      records.push({
        reportId: rep.id,
        reportDate: rep.reportDate,
        shift: rep.shift,
        operatorName,
        lineCode: stop.lineCode,
        lineName: stop.lineName.trim() || `Línea ${stop.lineCode}`,
        productName: stop.productName.trim() || 'Sin producto',
        hasStop: stop.hasStop,
        downtimeMinutes: Math.max(0, stop.downtimeMinutes),
        shiftDurationMinutes,
        stopCategory: stop.stopCategory ?? 'mecanica',
        speedTierAtStop: stop.speedTierAtStop ?? 'no_especificada',
        motors: stop.motors ?? [],
      });
    }
  }

  return records;
}

export function applyCrossFilters(
  records: NormalizedStopRecord[],
  filters: Pick<
    ComparisonFilterState,
    'lineFilter' | 'operatorFilter' | 'productFilter' | 'shifts'
  >,
): NormalizedStopRecord[] {
  const lineSet = filters.lineFilter.length > 0 ? new Set(filters.lineFilter) : null;
  const opSet =
    filters.operatorFilter.length > 0 ? new Set(filters.operatorFilter) : null;
  const prodSet =
    filters.productFilter.length > 0 ? new Set(filters.productFilter) : null;
  const shiftSet = filters.shifts.length > 0 ? new Set(filters.shifts) : null;

  return records.filter((rec) => {
    if (lineSet && !lineSet.has(rec.lineCode)) return false;
    if (opSet && !opSet.has(rec.operatorName)) return false;
    if (prodSet && !prodSet.has(rec.productName)) return false;
    if (shiftSet && !shiftSet.has(rec.shift)) return false;
    return true;
  });
}

export function extractComparisonOptions(
  reports: DailyReport[],
  dimension: Exclude<ComparisonDimension, 'period' | 'month'>,
): ComparisonOption[] {
  const records = flattenProductionStops(reports);
  const map = new Map<string, { label: string; count: number }>();

  for (const rec of records) {
    const key =
      dimension === 'line'
        ? rec.lineCode
        : dimension === 'shift'
          ? rec.shift
          : dimension === 'operator'
            ? rec.operatorName
            : rec.productName;
    const label =
      dimension === 'line'
        ? rec.lineName
        : dimension === 'shift'
          ? SHIFT_LABELS_ES[rec.shift] ?? rec.shift
          : dimension === 'operator'
            ? rec.operatorName
            : rec.productName;

    const prev = map.get(key) ?? { label, count: 0 };
    prev.count += 1;
    map.set(key, prev);
  }

  return Array.from(map.entries())
    .map(([key, val]) => ({ key, label: val.label, count: val.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/**
 * Calcula la pendiente lineal (mínimos cuadrados) de una serie numérica.
 * Positivo => más minutos de parada (empeora); negativo => menos minutos (mejora).
 */
export function computeLinearSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i += 1) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }

  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return 0;
  return Number(((n * sumXY - sumX * sumY) / denom).toFixed(2));
}

export function classifyTrendDirection(
  slopeMinutes: number,
  avgMinutes: number,
): TrendDirection {
  const threshold = Math.max(2, avgMinutes * 0.08);
  if (slopeMinutes <= -threshold) return 'improving';
  if (slopeMinutes >= threshold) return 'worsening';
  return 'stable';
}

function round1(value: number): number {
  return Number(value.toFixed(1));
}

/**
 * Índice compuesto normalizado (0..100) combinando:
 * - 50% Disponibilidad operativa
 * - 30% Continuidad (líneas-turno sin parada)
 * - 20% Factor de contención de MTTR (100 si MTTR=0, decae suavemente hasta 0 en 120 min)
 */
export function computeEfficiencyScore(
  availabilityPct: number,
  continuityRate: number,
  mttrMinutes: number,
): number {
  const clampedAvail = Math.max(0, Math.min(100, availabilityPct));
  const clampedCont = Math.max(0, Math.min(100, continuityRate));
  const mttrScore = Math.max(0, Math.min(100, 100 - (mttrMinutes / 120) * 100));
  return round1(clampedAvail * 0.5 + clampedCont * 0.3 + mttrScore * 0.2);
}

function summarizeEntityRecords(
  key: string,
  label: string,
  color: string,
  records: NormalizedStopRecord[],
  seriesMinutes: number[],
): EntityEfficiencySummary {
  let scheduledMinutes = 0;
  let downtimeMinutes = 0;
  let stopEvents = 0;
  let cleanLineShifts = 0;
  const categoryTotals = new Map<StopCategory, number>();

  for (const rec of records) {
    scheduledMinutes += rec.shiftDurationMinutes;
    if (rec.hasStop) {
      stopEvents += 1;
      downtimeMinutes += rec.downtimeMinutes;
      categoryTotals.set(
        rec.stopCategory,
        (categoryTotals.get(rec.stopCategory) ?? 0) + rec.downtimeMinutes,
      );
    } else {
      cleanLineShifts += 1;
    }
  }

  const totalLineShifts = records.length;
  const operatingMinutes = Math.max(0, scheduledMinutes - downtimeMinutes);
  const availabilityPct =
    scheduledMinutes > 0
      ? round1(Math.max(0, Math.min(100, (operatingMinutes / scheduledMinutes) * 100)))
      : 0;
  const continuityRate =
    totalLineShifts > 0 ? round1((cleanLineShifts / totalLineShifts) * 100) : 0;
  const mttrMinutes = stopEvents > 0 ? round1(downtimeMinutes / stopEvents) : 0;
  const mtbfMinutes =
    stopEvents > 0 ? round1(operatingMinutes / stopEvents) : scheduledMinutes;
  const operatingHours = operatingMinutes / 60;
  const stopsPer100h =
    operatingHours > 0 ? round1((stopEvents / operatingHours) * 100) : stopEvents > 0 ? stopEvents : 0;
  const minutesPerLineShift =
    totalLineShifts > 0 ? round1(downtimeMinutes / totalLineShifts) : 0;

  const avgSeriesMin =
    seriesMinutes.length > 0
      ? seriesMinutes.reduce((acc, v) => acc + v, 0) / seriesMinutes.length
      : 0;
  const trendSlopeMinutes = computeLinearSlope(seriesMinutes);
  const trendDirection = classifyTrendDirection(trendSlopeMinutes, avgSeriesMin);

  let topCategory: StopCategory | null = null;
  let topCatMin = -1;
  for (const [cat, min] of categoryTotals.entries()) {
    if (min > topCatMin) {
      topCatMin = min;
      topCategory = cat;
    }
  }

  const efficiencyScore =
    totalLineShifts > 0
      ? computeEfficiencyScore(availabilityPct, continuityRate, mttrMinutes)
      : 0;

  return {
    key,
    label,
    color,
    scheduledMinutes,
    operatingMinutes,
    downtimeMinutes,
    totalLineShifts,
    cleanLineShifts,
    stopEvents,
    availabilityPct,
    continuityRate,
    mttrMinutes,
    mtbfMinutes,
    stopsPer100h,
    minutesPerLineShift,
    efficiencyScore,
    sampleSizeWarning: totalLineShifts > 0 && totalLineShifts < 3,
    trendDirection,
    trendSlopeMinutes,
    topCategory,
    topCategoryLabel: topCategory ? STOP_CATEGORY_LABELS_MAP[topCategory] : null,
  };
}

interface BucketAccumulator {
  downtimeMinutes: number;
  stopEvents: number;
  scheduledMinutes: number;
  totalLineShifts: number;
  cleanLineShifts: number;
}

function buildBucketMap(
  records: NormalizedStopRecord[],
  granularity: TrendGranularity,
): Map<string, BucketAccumulator> {
  const map = new Map<string, BucketAccumulator>();

  for (const rec of records) {
    const bucketKey = getTrendBucketKey(rec.reportDate, granularity);
    const prev = map.get(bucketKey) ?? {
      downtimeMinutes: 0,
      stopEvents: 0,
      scheduledMinutes: 0,
      totalLineShifts: 0,
      cleanLineShifts: 0,
    };
    prev.scheduledMinutes += rec.shiftDurationMinutes;
    prev.totalLineShifts += 1;
    if (rec.hasStop) {
      prev.stopEvents += 1;
      prev.downtimeMinutes += rec.downtimeMinutes;
    } else {
      prev.cleanLineShifts += 1;
    }
    map.set(bucketKey, prev);
  }

  return map;
}

function toBucketValue(
  acc: BucketAccumulator | undefined,
  movingAvgMinutes: number,
): MultiSeriesBucketValue {
  if (!acc) {
    return {
      downtimeMinutes: 0,
      stopEvents: 0,
      availabilityPct: 0,
      continuityRate: 0,
      mttrMinutes: 0,
      minutesPerLineShift: 0,
      movingAvgMinutes,
      scheduledMinutes: 0,
      totalLineShifts: 0,
      cleanLineShifts: 0,
    };
  }
  const availabilityPct =
    acc.scheduledMinutes > 0
      ? round1(
          Math.max(
            0,
            Math.min(100, ((acc.scheduledMinutes - acc.downtimeMinutes) / acc.scheduledMinutes) * 100),
          ),
        )
      : 0;
  const continuityRate =
    acc.totalLineShifts > 0 ? round1((acc.cleanLineShifts / acc.totalLineShifts) * 100) : 0;
  const mttrMinutes =
    acc.stopEvents > 0 ? round1(acc.downtimeMinutes / acc.stopEvents) : 0;
  const minutesPerLineShift =
    acc.totalLineShifts > 0 ? round1(acc.downtimeMinutes / acc.totalLineShifts) : 0;

  return {
    downtimeMinutes: acc.downtimeMinutes,
    stopEvents: acc.stopEvents,
    availabilityPct,
    continuityRate,
    mttrMinutes,
    minutesPerLineShift,
    movingAvgMinutes,
    scheduledMinutes: acc.scheduledMinutes,
    totalLineShifts: acc.totalLineShifts,
    cleanLineShifts: acc.cleanLineShifts,
  };
}

function computeMovingAverage(values: number[], windowSize = 3): number[] {
  return values.map((_, idx) => {
    const start = Math.max(0, idx - windowSize + 1);
    const slice = values.slice(start, idx + 1);
    const avg = slice.reduce((acc, v) => acc + v, 0) / slice.length;
    return round1(avg);
  });
}

function buildCategoryAndSpeedRows(
  entityGroups: Array<{ key: string; records: NormalizedStopRecord[]; totalDowntime: number }>,
): { categoryRows: CategoryComparisonRow[]; speedTierRows: SpeedTierComparisonRow[] } {
  const categoryMap = new Map<StopCategory, CategoryComparisonRow>();
  const speedMap = new Map<MotorSpeedTier | 'no_especificada', SpeedTierComparisonRow>();

  for (const group of entityGroups) {
    for (const rec of group.records) {
      if (!rec.hasStop) continue;

      let catRow = categoryMap.get(rec.stopCategory);
      if (!catRow) {
        catRow = {
          category: rec.stopCategory,
          label: STOP_CATEGORY_LABELS_MAP[rec.stopCategory],
          totalMinutes: 0,
          totalEvents: 0,
          byEntity: {},
        };
        categoryMap.set(rec.stopCategory, catRow);
      }
      catRow.totalMinutes += rec.downtimeMinutes;
      catRow.totalEvents += 1;
      const catEnt = catRow.byEntity[group.key] ?? { minutes: 0, events: 0, sharePct: 0 };
      catEnt.minutes += rec.downtimeMinutes;
      catEnt.events += 1;
      catRow.byEntity[group.key] = catEnt;

      let speedRow = speedMap.get(rec.speedTierAtStop);
      if (!speedRow) {
        speedRow = {
          speedTier: rec.speedTierAtStop,
          label: SPEED_TIER_LABELS[rec.speedTierAtStop],
          totalMinutes: 0,
          totalEvents: 0,
          byEntity: {},
        };
        speedMap.set(rec.speedTierAtStop, speedRow);
      }
      speedRow.totalMinutes += rec.downtimeMinutes;
      speedRow.totalEvents += 1;
      const speedEnt = speedRow.byEntity[group.key] ?? { minutes: 0, events: 0, sharePct: 0 };
      speedEnt.minutes += rec.downtimeMinutes;
      speedEnt.events += 1;
      speedRow.byEntity[group.key] = speedEnt;
    }
  }

  for (const group of entityGroups) {
    for (const row of categoryMap.values()) {
      const cell = row.byEntity[group.key];
      if (cell) {
        cell.sharePct =
          group.totalDowntime > 0 ? Math.round((cell.minutes / group.totalDowntime) * 100) : 0;
      }
    }
    for (const row of speedMap.values()) {
      const cell = row.byEntity[group.key];
      if (cell) {
        cell.sharePct =
          group.totalDowntime > 0 ? Math.round((cell.minutes / group.totalDowntime) * 100) : 0;
      }
    }
  }

  return {
    categoryRows: Array.from(categoryMap.values()).sort(
      (a, b) => b.totalMinutes - a.totalMinutes || b.totalEvents - a.totalEvents,
    ),
    speedTierRows: Array.from(speedMap.values()).sort(
      (a, b) => b.totalMinutes - a.totalMinutes || b.totalEvents - a.totalEvents,
    ),
  };
}

function buildDelta(
  primary: EntityEfficiencySummary | undefined,
  baseline: EntityEfficiencySummary | undefined,
): ComparisonKpiDelta | null {
  if (!primary || !baseline) return null;
  const downtimeDeltaMin = primary.downtimeMinutes - baseline.downtimeMinutes;
  const downtimeDeltaPct =
    baseline.downtimeMinutes > 0
      ? round1((downtimeDeltaMin / baseline.downtimeMinutes) * 100)
      : null;

  return {
    availabilityDeltaPct: round1(primary.availabilityPct - baseline.availabilityPct),
    continuityDeltaPct: round1(primary.continuityRate - baseline.continuityRate),
    downtimeDeltaMin,
    downtimeDeltaPct,
    mttrDeltaMin: round1(primary.mttrMinutes - baseline.mttrMinutes),
    mtbfDeltaMin: round1(primary.mtbfMinutes - baseline.mtbfMinutes),
    stopEventsDelta: primary.stopEvents - baseline.stopEvents,
    efficiencyScoreDelta: round1(primary.efficiencyScore - baseline.efficiencyScore),
  };
}

export function buildComparisonDataset(
  reports: DailyReport[],
  filters: ComparisonFilterState,
  defaultShiftMinutes = DEFAULT_SHIFT_MINUTES,
  shiftDurationMap?: ShiftDurationMap,
): ComparisonDataset {
  const baseRecords = applyCrossFilters(
    flattenProductionStops(reports, defaultShiftMinutes, shiftDurationMap),
    filters,
  );

  // Modo Período A vs Período B: alinea ambos períodos en un eje relativo (P1..PN)
  if (filters.dimension === 'period') {
    const recordsA = baseRecords.filter((r) => isDateInRange(r.reportDate, filters.rangeA));
    const rangeB: DateRange = filters.rangeB ?? {
      from: shiftIsoDate(filters.rangeA.from, -7),
      to: shiftIsoDate(filters.rangeA.from, -1),
    };
    const recordsB = baseRecords.filter((r) => isDateInRange(r.reportDate, rangeB));

    const mapA = buildBucketMap(recordsA, filters.granularity);
    const mapB = buildBucketMap(recordsB, filters.granularity);
    const keysA = Array.from(mapA.keys()).sort((a, b) => a.localeCompare(b));
    const keysB = Array.from(mapB.keys()).sort((a, b) => a.localeCompare(b));
    const maxLen = Math.max(keysA.length, keysB.length);

    const minsA: number[] = [];
    const minsB: number[] = [];
    for (let i = 0; i < maxLen; i += 1) {
      minsA.push(keysA[i] ? (mapA.get(keysA[i])?.downtimeMinutes ?? 0) : 0);
      minsB.push(keysB[i] ? (mapB.get(keysB[i])?.downtimeMinutes ?? 0) : 0);
    }

    const maA = computeMovingAverage(minsA, 3);
    const maB = computeMovingAverage(minsB, 3);
    const prefix =
      filters.granularity === 'day'
        ? 'Día'
        : filters.granularity === 'week'
          ? 'Sem.'
          : 'Mes';

    const trendPoints: MultiSeriesTrendPoint[] = Array.from({ length: maxLen }, (_, idx) => {
      const a = keysA[idx] ? mapA.get(keysA[idx]) : undefined;
      const b = keysB[idx] ? mapB.get(keysB[idx]) : undefined;

      return {
        bucketKey: `slot-${idx + 1}`,
        label: `${prefix} ${idx + 1}`,
        values: {
          periodo_a: toBucketValue(a, maA[idx] ?? 0),
          periodo_b: toBucketValue(b, maB[idx] ?? 0),
        },
      };
    });

    const summaryA = summarizeEntityRecords(
      'periodo_a',
      `Período A (${filters.rangeA.from} a ${filters.rangeA.to})`,
      COMPARISON_PALETTE[0],
      recordsA,
      keysA.map((k) => mapA.get(k)?.downtimeMinutes ?? 0),
    );
    const summaryB = summarizeEntityRecords(
      'periodo_b',
      `Período B (${rangeB.from} a ${rangeB.to})`,
      COMPARISON_PALETTE[1],
      recordsB,
      keysB.map((k) => mapB.get(k)?.downtimeMinutes ?? 0),
    );

    const { categoryRows, speedTierRows } = buildCategoryAndSpeedRows([
      { key: summaryA.key, records: recordsA, totalDowntime: summaryA.downtimeMinutes },
      { key: summaryB.key, records: recordsB, totalDowntime: summaryB.downtimeMinutes },
    ]);

    return {
      entities: [summaryA, summaryB],
      trendPoints,
      deltaAB: buildDelta(summaryA, summaryB),
      categoryRows,
      speedTierRows,
      totalRecords: recordsA.length + recordsB.length,
    };
  }

  // Modo Meses específicos (Enero, Febrero, Marzo, ...): compara hasta 5 meses alineados por día o semana del mes
  if (filters.dimension === 'month') {
    const groupedMonths = new Map<string, NormalizedStopRecord[]>();
    for (const rec of baseRecords) {
      const mKey = rec.reportDate.slice(0, 7);
      const list = groupedMonths.get(mKey) ?? [];
      list.push(rec);
      groupedMonths.set(mKey, list);
    }

    const orderedMonths =
      filters.selectedEntities.length > 0
        ? filters.selectedEntities.slice(0, MAX_COMPARISON_ENTITIES)
        : Array.from(groupedMonths.keys())
            .sort((a, b) => b.localeCompare(a))
            .slice(0, MAX_COMPARISON_ENTITIES)
            .sort((a, b) => a.localeCompare(b));

    const monthBucketGranularity: TrendGranularity =
      filters.granularity === 'week' ? 'week' : filters.granularity === 'month' ? 'month' : 'day';

    const monthBucketMaps = new Map<string, Map<string, BucketAccumulator>>();
    const monthBucketKeys = new Map<string, string[]>();
    let maxLen = 0;

    for (const mKey of orderedMonths) {
      const recs = groupedMonths.get(mKey) ?? [];
      const bMap = buildBucketMap(recs, monthBucketGranularity);
      const keys = Array.from(bMap.keys()).sort((a, b) => a.localeCompare(b));
      monthBucketMaps.set(mKey, bMap);
      monthBucketKeys.set(mKey, keys);
      maxLen = Math.max(maxLen, keys.length);
    }

    const movingAvgByMonth = new Map<string, number[]>();
    const rawSeriesByMonth = new Map<string, number[]>();
    for (const mKey of orderedMonths) {
      const bMap = monthBucketMaps.get(mKey);
      const keys = monthBucketKeys.get(mKey) ?? [];
      const series = Array.from({ length: maxLen }, (_, idx) =>
        keys[idx] ? (bMap?.get(keys[idx])?.downtimeMinutes ?? 0) : 0,
      );
      rawSeriesByMonth.set(
        mKey,
        keys.map((k) => bMap?.get(k)?.downtimeMinutes ?? 0),
      );
      movingAvgByMonth.set(mKey, computeMovingAverage(series, 3));
    }

    const prefix =
      monthBucketGranularity === 'day'
        ? 'Día'
        : monthBucketGranularity === 'week'
          ? 'Sem.'
          : 'Total';

    const trendPoints: MultiSeriesTrendPoint[] = Array.from({ length: maxLen }, (_, idx) => {
      const values: Record<string, MultiSeriesBucketValue> = {};
      for (const mKey of orderedMonths) {
        const bMap = monthBucketMaps.get(mKey);
        const keys = monthBucketKeys.get(mKey) ?? [];
        const bucket = keys[idx] ? bMap?.get(keys[idx]) : undefined;
        values[mKey] = toBucketValue(bucket, movingAvgByMonth.get(mKey)?.[idx] ?? 0);
      }
      return {
        bucketKey: `month-slot-${idx + 1}`,
        label: monthBucketGranularity === 'month' ? 'Mes completo' : `${prefix} ${idx + 1}`,
        values,
      };
    });

    const entities: EntityEfficiencySummary[] = orderedMonths.map((mKey, idx) =>
      summarizeEntityRecords(
        mKey,
        formatMonthLabel(mKey),
        COMPARISON_PALETTE[idx % COMPARISON_PALETTE.length],
        groupedMonths.get(mKey) ?? [],
        rawSeriesByMonth.get(mKey) ?? [],
      ),
    );

    const { categoryRows, speedTierRows } = buildCategoryAndSpeedRows(
      entities.map((ent) => ({
        key: ent.key,
        records: groupedMonths.get(ent.key) ?? [],
        totalDowntime: ent.downtimeMinutes,
      })),
    );

    const totalRecords = orderedMonths.reduce(
      (sum, mKey) => sum + (groupedMonths.get(mKey)?.length ?? 0),
      0,
    );

    return {
      entities,
      trendPoints,
      deltaAB: entities.length >= 2 ? buildDelta(entities[0], entities[1]) : null,
      categoryRows,
      speedTierRows,
      totalRecords,
    };
  }

  // Modos por Línea, Operador o Producto dentro de rangeA
  const rangedRecords = baseRecords.filter((r) => isDateInRange(r.reportDate, filters.rangeA));
  const grouped = new Map<string, { label: string; records: NormalizedStopRecord[] }>();

  for (const rec of rangedRecords) {
    const key =
      filters.dimension === 'line'
        ? rec.lineCode
        : filters.dimension === 'shift'
          ? rec.shift
          : filters.dimension === 'operator'
            ? rec.operatorName
            : rec.productName;
    const label =
      filters.dimension === 'line'
        ? rec.lineName
        : filters.dimension === 'shift'
          ? SHIFT_LABELS_ES[rec.shift] ?? rec.shift
          : filters.dimension === 'operator'
            ? rec.operatorName
            : rec.productName;

    const prev = grouped.get(key) ?? { label, records: [] };
    prev.records.push(rec);
    grouped.set(key, prev);
  }

  const orderedKeys =
    filters.selectedEntities.length > 0
      ? filters.selectedEntities.slice(0, MAX_COMPARISON_ENTITIES)
      : Array.from(grouped.entries())
          .sort(([, a], [, b]) => {
            const minA = a.records.reduce((s, r) => s + (r.hasStop ? r.downtimeMinutes : 0), 0);
            const minB = b.records.reduce((s, r) => s + (r.hasStop ? r.downtimeMinutes : 0), 0);
            return minB - minA || b.records.length - a.records.length;
          })
          .slice(0, MAX_COMPARISON_ENTITIES)
          .map(([key]) => key);

  const allBucketsSet = new Set<string>();
  const entityBucketMaps = new Map<
    string,
    ReturnType<typeof buildBucketMap>
  >();

  for (const key of orderedKeys) {
    const recs = grouped.get(key)?.records ?? [];
    const bMap = buildBucketMap(recs, filters.granularity);
    entityBucketMaps.set(key, bMap);
    for (const bucketKey of bMap.keys()) {
      allBucketsSet.add(bucketKey);
    }
  }

  const sortedBuckets = Array.from(allBucketsSet).sort((a, b) => a.localeCompare(b));
  const movingAvgByEntity = new Map<string, number[]>();
  const rawSeriesByEntity = new Map<string, number[]>();

  for (const key of orderedKeys) {
    const bMap = entityBucketMaps.get(key);
    const series = sortedBuckets.map((b) => bMap?.get(b)?.downtimeMinutes ?? 0);
    rawSeriesByEntity.set(key, series);
    movingAvgByEntity.set(key, computeMovingAverage(series, 3));
  }

  const trendPoints: MultiSeriesTrendPoint[] = sortedBuckets.map((bucketKey, idx) => {
    const values: Record<string, MultiSeriesBucketValue> = {};
    for (const key of orderedKeys) {
      const b = entityBucketMaps.get(key)?.get(bucketKey);
      values[key] = toBucketValue(b, movingAvgByEntity.get(key)?.[idx] ?? 0);
    }
    return {
      bucketKey,
      label: formatShortBucketLabel(bucketKey, filters.granularity),
      values,
    };
  });

  const entities: EntityEfficiencySummary[] = orderedKeys.map((key, idx) => {
    const group = grouped.get(key);
    const label =
      group?.label ??
      (filters.dimension === 'line'
        ? `Línea ${key}`
        : filters.dimension === 'shift'
          ? SHIFT_LABELS_ES[key as ShiftType] ?? key
          : key);
    const color = COMPARISON_PALETTE[idx % COMPARISON_PALETTE.length];
    return summarizeEntityRecords(
      key,
      label,
      color,
      group?.records ?? [],
      rawSeriesByEntity.get(key) ?? [],
    );
  });

  const { categoryRows, speedTierRows } = buildCategoryAndSpeedRows(
    entities.map((ent) => ({
      key: ent.key,
      records: grouped.get(ent.key)?.records ?? [],
      totalDowntime: ent.downtimeMinutes,
    })),
  );

  return {
    entities,
    trendPoints,
    deltaAB: entities.length >= 2 ? buildDelta(entities[0], entities[1]) : null,
    categoryRows,
    speedTierRows,
    totalRecords: rangedRecords.length,
  };
}
