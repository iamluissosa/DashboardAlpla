export type DateFilterMode = 'all' | 'day' | 'week' | 'month' | 'year';

export interface DateFilterOption {
  value: string;
  label: string;
}

const MONTH_NAMES_ES = [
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
];

const SHORT_MONTH_NAMES_ES = [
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

/**
 * Parsea una fecha YYYY-MM-DD a componentes numéricos sin depender de la zona horaria local.
 */
function parseIsoDateParts(dateStr: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/**
 * Calcula la clave de semana ISO 8601 (YYYY-Www) y las fechas límite (lunes a domingo) en UTC.
 */
export function getIsoWeekInfo(dateStr: string): {
  key: string;
  isoYear: number;
  weekNumber: number;
  startLabel: string;
  endLabel: string;
} | null {
  const parts = parseIsoDateParts(dateStr);
  if (!parts) return null;

  const utcDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  // Validar que la fecha sea real (ej. evitar 2026-02-31)
  if (
    utcDate.getUTCFullYear() !== parts.year ||
    utcDate.getUTCMonth() !== parts.month - 1 ||
    utcDate.getUTCDate() !== parts.day
  ) {
    return null;
  }

  // Día de la semana ISO: 1 (lunes) .. 7 (domingo)
  const dayOfWeek = utcDate.getUTCDay() || 7;

  // Jueves de la semana actual determina el año ISO
  const thursday = new Date(utcDate.getTime());
  thursday.setUTCDate(utcDate.getUTCDate() + (4 - dayOfWeek));
  const isoYear = thursday.getUTCFullYear();

  const jan1 = new Date(Date.UTC(isoYear, 0, 1));
  const diffDays = Math.floor((thursday.getTime() - jan1.getTime()) / 86_400_000);
  const weekNumber = Math.floor(diffDays / 7) + 1;

  // Lunes y domingo de esa semana
  const monday = new Date(utcDate.getTime());
  monday.setUTCDate(utcDate.getUTCDate() - (dayOfWeek - 1));
  const sunday = new Date(monday.getTime());
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const formatShort = (d: Date) =>
    `${String(d.getUTCDate()).padStart(2, '0')} ${SHORT_MONTH_NAMES_ES[d.getUTCMonth()]}`;

  const key = `${isoYear}-W${String(weekNumber).padStart(2, '0')}`;

  return {
    key,
    isoYear,
    weekNumber,
    startLabel: formatShort(monday),
    endLabel: formatShort(sunday),
  };
}

export function getPeriodKey(dateStr: string, mode: Exclude<DateFilterMode, 'all'>): string | null {
  const parts = parseIsoDateParts(dateStr);
  if (!parts) return null;

  switch (mode) {
    case 'day':
      return dateStr;
    case 'week':
      return getIsoWeekInfo(dateStr)?.key ?? null;
    case 'month':
      return `${parts.year}-${String(parts.month).padStart(2, '0')}`;
    case 'year':
      return String(parts.year);
  }
}

export function formatPeriodLabel(key: string, mode: Exclude<DateFilterMode, 'all'>, sampleDate?: string): string {
  switch (mode) {
    case 'day': {
      const parts = parseIsoDateParts(key);
      if (!parts) return key;
      return `${String(parts.day).padStart(2, '0')} ${SHORT_MONTH_NAMES_ES[parts.month - 1]} ${parts.year}`;
    }
    case 'week': {
      const info = sampleDate ? getIsoWeekInfo(sampleDate) : null;
      if (info) {
        return `Sem. ${String(info.weekNumber).padStart(2, '0')} · ${info.isoYear} (${info.startLabel} - ${info.endLabel})`;
      }
      return key;
    }
    case 'month': {
      const match = /^(\d{4})-(\d{2})$/.exec(key);
      if (!match) return key;
      const year = match[1];
      const monthIndex = Number(match[2]) - 1;
      const monthName = MONTH_NAMES_ES[monthIndex] ?? match[2];
      return `${monthName} ${year}`;
    }
    case 'year':
      return key;
  }
}

/**
 * Construye las opciones únicas de períodos ordenadas de más reciente a más antigua.
 */
export function buildDateFilterOptions(
  dates: string[],
  mode: Exclude<DateFilterMode, 'all'>,
): DateFilterOption[] {
  const seen = new Map<string, string>(); // key -> sampleDate

  for (const dateStr of dates) {
    const key = getPeriodKey(dateStr, mode);
    if (key && !seen.has(key)) {
      seen.set(key, dateStr);
    }
  }

  return Array.from(seen.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, sampleDate]) => ({
      value: key,
      label: formatPeriodLabel(key, mode, sampleDate),
    }));
}

/**
 * Determina si una fecha YYYY-MM-DD coincide con el filtro seleccionado.
 */
export function matchesDateFilter(
  reportDate: string,
  mode: DateFilterMode,
  selectedValue: string,
): boolean {
  if (mode === 'all' || !selectedValue || selectedValue === 'all') {
    return true;
  }
  const key = getPeriodKey(reportDate, mode);
  return key === selectedValue;
}
