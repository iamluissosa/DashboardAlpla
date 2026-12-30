import type {
  DailyReport,
  MaintenanceCategory,
  MotorSpeedTier,
  OperatorProfile,
  ShiftType,
  StopCategory,
} from '../types/alpla';
import {
  DEFAULT_SHIFT_MINUTES,
  resolveShiftDurationMinutes,
  type ShiftDurationMap,
} from './shiftConfig.ts';

export interface DailyTrendPoint {
  date: string;
  shortLabel: string;
  totalMinutes: number;
  stopEvents: number;
  cleanShifts: number;
}

export interface LineShiftMetric {
  lineCode: string;
  lineName: string;
  productName: string;
  diurnoMin: number;
  vespertinoMin: number;
  nocturnoMin: number;
  totalMin: number;
  stopCount: number;
}

export interface ShiftShareMetric {
  shift: 'diurno' | 'vespertino' | 'nocturno';
  label: string;
  minutes: number;
  percentage: number;
  color: string;
}

export interface OperationalSummary {
  totalLineShifts: number;
  cleanLineShifts: number;
  stopLineShifts: number;
  continuityRate: number;
  totalMinutes: number;
  shiftShares: ShiftShareMetric[];
}

export interface MaintenanceCategoryMetric {
  category: MaintenanceCategory;
  label: string;
  count: number;
  percentage: number;
  color: string;
}

export interface OperatorShiftMetric {
  shift: ShiftType;
  label: string;
  color: string;
  reportsCount: number;
  lineShifts: number;
  cleanLineShifts: number;
  stopLineShifts: number;
  continuityRate: number;
  downtimeMinutes: number;
}

export interface OperatorMotorMetric {
  lineCode: string;
  lineName: string;
  motorNumber: number;
  stopCount: number;
  totalMinutes: number;
}

export interface OperatorMetric {
  operatorName: string;
  totalReports: number;
  totalLineShifts: number;
  cleanLineShifts: number;
  stopLineShifts: number;
  continuityRate: number;
  totalMinutes: number;
  shifts: OperatorShiftMetric[];
  topMotors: OperatorMotorMetric[];
}

export interface GroupDowntimeMetric {
  groupName: string;
  operatorNames: string[];
  totalReports: number;
  totalLineShifts: number;
  cleanLineShifts: number;
  stopCount: number;
  totalMinutes: number;
  continuityRate: number;
}

export interface ProductDowntimeMetric {
  productName: string;
  lineNames: string[];
  totalLineShifts: number;
  cleanLineShifts: number;
  stopCount: number;
  totalMinutes: number;
  continuityRate: number;
}

const SHIFT_CONFIG: Record<ShiftType, { label: string; color: string }> = {
  diurno: { label: 'Mañana', color: '#38bdf8' },
  vespertino: { label: 'Tarde', color: '#fbbf24' },
  nocturno: { label: 'Noche', color: '#818cf8' },
};

const SHIFT_ORDER: ShiftType[] = ['diurno', 'vespertino', 'nocturno'];

const SHORT_MONTHS = [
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

const CATEGORY_CONFIG: Record<MaintenanceCategory, { label: string; color: string }> = {
  preventivo: { label: 'Preventivo', color: '#38bdf8' },
  limpieza: { label: 'Limpieza', color: '#34d399' },
  inspeccion: { label: 'Inspección', color: '#a78bfa' },
  ajuste: { label: 'Ajuste', color: '#fbbf24' },
  correctivo: { label: 'Correctivo', color: '#fb923c' },
  dano_externo: { label: 'Daño Externo', color: '#fb7185' },
};

function formatShortDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const monthIdx = Number(match[2]) - 1;
  return `${match[3]} ${SHORT_MONTHS[monthIdx] ?? match[2]}`;
}

export function buildDailyTrendMetrics(reports: DailyReport[]): DailyTrendPoint[] {
  const byDate = new Map<string, DailyTrendPoint>();

  for (const rep of reports) {
    if (rep.reportType !== 'produccion') continue;
    const current = byDate.get(rep.reportDate) ?? {
      date: rep.reportDate,
      shortLabel: formatShortDate(rep.reportDate),
      totalMinutes: 0,
      stopEvents: 0,
      cleanShifts: 0,
    };

    for (const stop of rep.stops) {
      current.totalMinutes += stop.downtimeMinutes;
      if (stop.hasStop) {
        current.stopEvents += 1;
      } else {
        current.cleanShifts += 1;
      }
    }

    byDate.set(rep.reportDate, current);
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function buildLineShiftMetrics(reports: DailyReport[]): LineShiftMetric[] {
  const lineMap = new Map<string, LineShiftMetric>();

  for (const rep of reports) {
    if (rep.reportType !== 'produccion') continue;
    for (const stop of rep.stops) {
      const current = lineMap.get(stop.lineCode) ?? {
        lineCode: stop.lineCode,
        lineName: stop.lineName,
        productName: stop.productName,
        diurnoMin: 0,
        vespertinoMin: 0,
        nocturnoMin: 0,
        totalMin: 0,
        stopCount: 0,
      };

      if (rep.shift === 'diurno') current.diurnoMin += stop.downtimeMinutes;
      if (rep.shift === 'vespertino') current.vespertinoMin += stop.downtimeMinutes;
      if (rep.shift === 'nocturno') current.nocturnoMin += stop.downtimeMinutes;
      current.totalMin += stop.downtimeMinutes;
      if (stop.hasStop) current.stopCount += 1;

      lineMap.set(stop.lineCode, current);
    }
  }

  return Array.from(lineMap.values()).sort(
    (a, b) => b.totalMin - a.totalMin || b.stopCount - a.stopCount,
  );
}

export function buildOperationalSummary(reports: DailyReport[]): OperationalSummary {
  let totalLineShifts = 0;
  let cleanLineShifts = 0;
  let stopLineShifts = 0;
  let diurnoMin = 0;
  let vespertinoMin = 0;
  let nocturnoMin = 0;

  for (const rep of reports) {
    if (rep.reportType !== 'produccion') continue;
    const lineStatus = new Map<string, boolean>();
    for (const stop of rep.stops) {
      const prevHasStop = lineStatus.get(stop.lineCode) ?? false;
      lineStatus.set(stop.lineCode, prevHasStop || stop.hasStop);

      if (rep.shift === 'diurno') diurnoMin += stop.downtimeMinutes;
      if (rep.shift === 'vespertino') vespertinoMin += stop.downtimeMinutes;
      if (rep.shift === 'nocturno') nocturnoMin += stop.downtimeMinutes;
    }

    for (const hasStop of lineStatus.values()) {
      totalLineShifts += 1;
      if (hasStop) {
        stopLineShifts += 1;
      } else {
        cleanLineShifts += 1;
      }
    }
  }

  const totalMinutes = diurnoMin + vespertinoMin + nocturnoMin;
  const continuityRate =
    totalLineShifts > 0 ? Math.round((cleanLineShifts / totalLineShifts) * 100) : 0;

  const toPct = (min: number) =>
    totalMinutes > 0 ? Math.round((min / totalMinutes) * 100) : 0;

  const rawShares: ShiftShareMetric[] = [
    {
      shift: 'diurno',
      label: 'Mañana',
      minutes: diurnoMin,
      percentage: toPct(diurnoMin),
      color: '#38bdf8',
    },
    {
      shift: 'vespertino',
      label: 'Tarde',
      minutes: vespertinoMin,
      percentage: toPct(vespertinoMin),
      color: '#fbbf24',
    },
    {
      shift: 'nocturno',
      label: 'Noche',
      minutes: nocturnoMin,
      percentage: toPct(nocturnoMin),
      color: '#818cf8',
    },
  ];
  const shiftShares = rawShares.filter((s) => s.minutes > 0 || s.shift !== 'vespertino');

  return {
    totalLineShifts,
    cleanLineShifts,
    stopLineShifts,
    continuityRate,
    totalMinutes,
    shiftShares,
  };
}

export function buildMaintenanceCategoryMetrics(
  reports: DailyReport[],
): MaintenanceCategoryMetric[] {
  const counts = new Map<MaintenanceCategory, number>();
  let total = 0;

  for (const rep of reports) {
    if (rep.reportType !== 'mantenimiento') continue;
    for (const act of rep.activities) {
      counts.set(act.category, (counts.get(act.category) ?? 0) + 1);
      total += 1;
    }
  }

  if (total === 0) return [];

  return Array.from(counts.entries())
    .map(([category, count]) => ({
      category,
      label: CATEGORY_CONFIG[category].label,
      count,
      percentage: Math.round((count / total) * 100),
      color: CATEGORY_CONFIG[category].color,
    }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Construye métricas de desempeño por turno y motores afectados para cada operador.
 */
export function buildOperatorMetrics(reports: DailyReport[]): OperatorMetric[] {
  interface OperatorAccumulator {
    operatorName: string;
    totalReports: number;
    totalLineShifts: number;
    cleanLineShifts: number;
    stopLineShifts: number;
    totalMinutes: number;
    shifts: Record<
      ShiftType,
      {
        reportsCount: number;
        lineShifts: number;
        cleanLineShifts: number;
        stopLineShifts: number;
        downtimeMinutes: number;
      }
    >;
    motorsMap: Map<string, OperatorMotorMetric>;
  }

  const operators = new Map<string, OperatorAccumulator>();

  for (const rep of reports) {
    if (rep.reportType !== 'produccion') continue;
    const name = rep.operatorName.trim() || 'Sin operador';

    let acc = operators.get(name);
    if (!acc) {
      acc = {
        operatorName: name,
        totalReports: 0,
        totalLineShifts: 0,
        cleanLineShifts: 0,
        stopLineShifts: 0,
        totalMinutes: 0,
        shifts: {
          diurno: { reportsCount: 0, lineShifts: 0, cleanLineShifts: 0, stopLineShifts: 0, downtimeMinutes: 0 },
          vespertino: { reportsCount: 0, lineShifts: 0, cleanLineShifts: 0, stopLineShifts: 0, downtimeMinutes: 0 },
          nocturno: { reportsCount: 0, lineShifts: 0, cleanLineShifts: 0, stopLineShifts: 0, downtimeMinutes: 0 },
        },
        motorsMap: new Map(),
      };
      operators.set(name, acc);
    }

    acc.totalReports += 1;
    const shiftAcc = acc.shifts[rep.shift];
    shiftAcc.reportsCount += 1;

    const lineStatus = new Map<string, boolean>();
    for (const stop of rep.stops) {
      const prevHasStop = lineStatus.get(stop.lineCode) ?? false;
      lineStatus.set(stop.lineCode, prevHasStop || stop.hasStop);

      if (stop.hasStop) {
        acc.totalMinutes += stop.downtimeMinutes;
        shiftAcc.downtimeMinutes += stop.downtimeMinutes;

        for (const motor of stop.motors) {
          const motorKey = `${stop.lineCode}-${motor}`;
          const prevMotor = acc.motorsMap.get(motorKey) ?? {
            lineCode: stop.lineCode,
            lineName: stop.lineName,
            motorNumber: motor,
            stopCount: 0,
            totalMinutes: 0,
          };
          prevMotor.stopCount += 1;
          prevMotor.totalMinutes += stop.downtimeMinutes;
          acc.motorsMap.set(motorKey, prevMotor);
        }
      }
    }

    for (const hasStop of lineStatus.values()) {
      acc.totalLineShifts += 1;
      shiftAcc.lineShifts += 1;
      if (hasStop) {
        acc.stopLineShifts += 1;
        shiftAcc.stopLineShifts += 1;
      } else {
        acc.cleanLineShifts += 1;
        shiftAcc.cleanLineShifts += 1;
      }
    }
  }

  return Array.from(operators.values())
    .map((acc): OperatorMetric => {
      const continuityRate =
        acc.totalLineShifts > 0
          ? Math.round((acc.cleanLineShifts / acc.totalLineShifts) * 100)
          : 0;

      const shifts: OperatorShiftMetric[] = SHIFT_ORDER.map((shift) => {
        const s = acc.shifts[shift];
        return {
          shift,
          label: SHIFT_CONFIG[shift].label,
          color: SHIFT_CONFIG[shift].color,
          reportsCount: s.reportsCount,
          lineShifts: s.lineShifts,
          cleanLineShifts: s.cleanLineShifts,
          stopLineShifts: s.stopLineShifts,
          continuityRate:
            s.lineShifts > 0 ? Math.round((s.cleanLineShifts / s.lineShifts) * 100) : 0,
          downtimeMinutes: s.downtimeMinutes,
        };
      });

      const topMotors = Array.from(acc.motorsMap.values()).sort(
        (a, b) =>
          b.stopCount - a.stopCount ||
          b.totalMinutes - a.totalMinutes ||
          a.motorNumber - b.motorNumber,
      );

      return {
        operatorName: acc.operatorName,
        totalReports: acc.totalReports,
        totalLineShifts: acc.totalLineShifts,
        cleanLineShifts: acc.cleanLineShifts,
        stopLineShifts: acc.stopLineShifts,
        continuityRate,
        totalMinutes: acc.totalMinutes,
        shifts,
        topMotors,
      };
    })
    .sort(
      (a, b) =>
        b.totalMinutes - a.totalMinutes ||
        b.stopLineShifts - a.stopLineShifts ||
        b.totalLineShifts - a.totalLineShifts ||
        a.operatorName.localeCompare(b.operatorName),
    );
}

/**
 * Agrupa las paradas de producción por grupo de trabajo (workGroup) cruzando el operador del reporte.
 */
export function buildGroupDowntimeMetrics(
  reports: DailyReport[],
  operators: OperatorProfile[],
): GroupDowntimeMetric[] {
  interface GroupAccumulator {
    groupName: string;
    operatorNames: Set<string>;
    totalReports: number;
    totalLineShifts: number;
    cleanLineShifts: number;
    stopCount: number;
    totalMinutes: number;
  }

  const operatorToGroup = new Map<string, string>();
  const groups = new Map<string, GroupAccumulator>();

  const ensureGroup = (groupName: string): GroupAccumulator => {
    let acc = groups.get(groupName);
    if (!acc) {
      acc = {
        groupName,
        operatorNames: new Set<string>(),
        totalReports: 0,
        totalLineShifts: 0,
        cleanLineShifts: 0,
        stopCount: 0,
        totalMinutes: 0,
      };
      groups.set(groupName, acc);
    }
    return acc;
  };

  for (const op of operators) {
    const group = op.workGroup?.trim();
    if (!group) continue;
    const normalizedName = op.fullName.trim().toLowerCase();
    if (normalizedName) {
      operatorToGroup.set(normalizedName, group);
    }
    const acc = ensureGroup(group);
    if (op.fullName.trim()) {
      acc.operatorNames.add(op.fullName.trim());
    }
  }

  for (const rep of reports) {
    if (rep.reportType !== 'produccion') continue;
    const rawOpName = rep.operatorName.trim();
    const groupName = operatorToGroup.get(rawOpName.toLowerCase()) ?? 'Sin grupo';
    const acc = ensureGroup(groupName);

    if (rawOpName) {
      acc.operatorNames.add(rawOpName);
    }
    acc.totalReports += 1;

    for (const stop of rep.stops) {
      acc.totalLineShifts += 1;
      if (stop.hasStop) {
        acc.stopCount += 1;
        acc.totalMinutes += stop.downtimeMinutes;
      } else {
        acc.cleanLineShifts += 1;
      }
    }
  }

  return Array.from(groups.values())
    .map((acc): GroupDowntimeMetric => ({
      groupName: acc.groupName,
      operatorNames: Array.from(acc.operatorNames).sort((a, b) => a.localeCompare(b)),
      totalReports: acc.totalReports,
      totalLineShifts: acc.totalLineShifts,
      cleanLineShifts: acc.cleanLineShifts,
      stopCount: acc.stopCount,
      totalMinutes: acc.totalMinutes,
      continuityRate:
        acc.totalLineShifts > 0
          ? Math.round((acc.cleanLineShifts / acc.totalLineShifts) * 100)
          : 0,
    }))
    .sort(
      (a, b) =>
        b.totalMinutes - a.totalMinutes ||
        b.stopCount - a.stopCount ||
        a.groupName.localeCompare(b.groupName),
    );
}

/**
 * Agrupa las paradas de producción por producto envasado.
 */
export function buildProductDowntimeMetrics(reports: DailyReport[]): ProductDowntimeMetric[] {
  interface ProductAccumulator {
    productName: string;
    lineNames: Set<string>;
    totalLineShifts: number;
    cleanLineShifts: number;
    stopCount: number;
    totalMinutes: number;
  }

  const products = new Map<string, ProductAccumulator>();

  for (const rep of reports) {
    if (rep.reportType !== 'produccion') continue;

    for (const stop of rep.stops) {
      const productName = stop.productName.trim() || 'Sin producto';
      let acc = products.get(productName);
      if (!acc) {
        acc = {
          productName,
          lineNames: new Set<string>(),
          totalLineShifts: 0,
          cleanLineShifts: 0,
          stopCount: 0,
          totalMinutes: 0,
        };
        products.set(productName, acc);
      }

      if (stop.lineName.trim()) {
        acc.lineNames.add(stop.lineName.trim());
      }
      acc.totalLineShifts += 1;
      if (stop.hasStop) {
        acc.stopCount += 1;
        acc.totalMinutes += stop.downtimeMinutes;
      } else {
        acc.cleanLineShifts += 1;
      }
    }
  }

  return Array.from(products.values())
    .map((acc): ProductDowntimeMetric => ({
      productName: acc.productName,
      lineNames: Array.from(acc.lineNames).sort((a, b) => a.localeCompare(b)),
      totalLineShifts: acc.totalLineShifts,
      cleanLineShifts: acc.cleanLineShifts,
      stopCount: acc.stopCount,
      totalMinutes: acc.totalMinutes,
      continuityRate:
        acc.totalLineShifts > 0
          ? Math.round((acc.cleanLineShifts / acc.totalLineShifts) * 100)
          : 0,
    }))
    .sort(
      (a, b) =>
        b.totalMinutes - a.totalMinutes ||
        b.stopCount - a.stopCount ||
        a.productName.localeCompare(b.productName),
    );
}

export const STOP_CATEGORY_LABELS: Record<StopCategory, string> = {
  mecanica: 'Falla Mecánica',
  electrica: 'Falla Eléctrica',
  neumatica: 'Falla Neumática',
  proceso_calidad: 'Proceso / Calidad',
  cambio_formato: 'Cambio de Formato',
  insumos: 'Falta de Insumos',
  externo: 'Daño Externo',
  otro: 'Otro',
};

export interface StopCategoryParetoItem {
  category: StopCategory;
  label: string;
  stopEvents: number;
  totalMinutes: number;
  sharePct: number;
}

export interface SpeedTierStopMetric {
  speedTier: MotorSpeedTier | 'no_especificada';
  label: string;
  stopEvents: number;
  totalMinutes: number;
}

export interface IndustrialKpiMetrics {
  scheduledMinutes: number;
  downtimeMinutes: number;
  operatingMinutes: number;
  availabilityPct: number;
  stopEvents: number;
  mttrMinutes: number;
  mtbfMinutes: number;
  paretoByCategory: StopCategoryParetoItem[];
  stopsBySpeedTier: SpeedTierStopMetric[];
}

export function computeIndustrialKpis(
  reports: DailyReport[],
  defaultShiftMinutes = DEFAULT_SHIFT_MINUTES,
  shiftDurationMap?: ShiftDurationMap,
): IndustrialKpiMetrics {
  const productionReports = reports.filter((r) => r.reportType === 'produccion');
  let scheduledMinutes = 0;
  let downtimeMinutes = 0;
  let stopEvents = 0;

  const categoryMap = new Map<StopCategory, { events: number; minutes: number }>();
  const speedMap = new Map<MotorSpeedTier | 'no_especificada', { events: number; minutes: number }>();

  for (const rep of productionReports) {
    const shiftDur = resolveShiftDurationMinutes(rep.shift, {
      reportDurationMinutes: rep.shiftDurationMinutes,
      shiftDurationMap,
      fallbackMinutes: defaultShiftMinutes,
    });
    const lineShiftsCount = Math.max(1, rep.stops.length);
    scheduledMinutes += lineShiftsCount * shiftDur;

    for (const stop of rep.stops) {
      if (!stop.hasStop) continue;
      stopEvents += 1;
      downtimeMinutes += stop.downtimeMinutes;

      const cat: StopCategory = stop.stopCategory ?? 'mecanica';
      const catPrev = categoryMap.get(cat) ?? { events: 0, minutes: 0 };
      catPrev.events += 1;
      catPrev.minutes += stop.downtimeMinutes;
      categoryMap.set(cat, catPrev);

      const tier: MotorSpeedTier | 'no_especificada' = stop.speedTierAtStop ?? 'no_especificada';
      const tierPrev = speedMap.get(tier) ?? { events: 0, minutes: 0 };
      tierPrev.events += 1;
      tierPrev.minutes += stop.downtimeMinutes;
      speedMap.set(tier, tierPrev);
    }
  }

  const operatingMinutes = Math.max(0, scheduledMinutes - downtimeMinutes);
  const availabilityPct =
    scheduledMinutes > 0
      ? Number(Math.max(0, Math.min(100, (operatingMinutes / scheduledMinutes) * 100)).toFixed(1))
      : 100;
  const mttrMinutes = stopEvents > 0 ? Number((downtimeMinutes / stopEvents).toFixed(1)) : 0;
  const mtbfMinutes =
    stopEvents > 0
      ? Number((operatingMinutes / stopEvents).toFixed(1))
      : scheduledMinutes;

  const paretoByCategory: StopCategoryParetoItem[] = Array.from(categoryMap.entries())
    .map(([category, val]) => ({
      category,
      label: STOP_CATEGORY_LABELS[category],
      stopEvents: val.events,
      totalMinutes: val.minutes,
      sharePct:
        downtimeMinutes > 0 ? Math.round((val.minutes / downtimeMinutes) * 100) : 0,
    }))
    .sort((a, b) => b.totalMinutes - a.totalMinutes || b.stopEvents - a.stopEvents);

  const speedLabels: Record<MotorSpeedTier | 'no_especificada', string> = {
    alta: 'Alta',
    media: 'Media',
    baja: 'Baja',
    no_especificada: 'Sin especificar',
  };

  const stopsBySpeedTier: SpeedTierStopMetric[] = Array.from(speedMap.entries())
    .map(([speedTier, val]) => ({
      speedTier,
      label: speedLabels[speedTier],
      stopEvents: val.events,
      totalMinutes: val.minutes,
    }))
    .sort((a, b) => b.totalMinutes - a.totalMinutes);

  return {
    scheduledMinutes,
    downtimeMinutes,
    operatingMinutes,
    availabilityPct,
    stopEvents,
    mttrMinutes,
    mtbfMinutes,
    paretoByCategory,
    stopsBySpeedTier,
  };
}
