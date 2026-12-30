import type { ShiftConfig, ShiftType } from '../types/alpla';

export const DEFAULT_SHIFT_MINUTES = 720;

export const DEFAULT_SHIFT_CONFIGS: ShiftConfig[] = [
  {
    shift: 'diurno',
    label: 'Turno Mañana (Diurno)',
    durationMinutes: 720,
    startTime: '06:00',
    endTime: '18:00',
    isActive: true,
  },
  {
    shift: 'nocturno',
    label: 'Turno Noche (Nocturno)',
    durationMinutes: 720,
    startTime: '18:00',
    endTime: '06:00',
    isActive: true,
  },
  {
    shift: 'vespertino',
    label: 'Turno Vespertino / Mantenimiento',
    durationMinutes: 480,
    startTime: '14:00',
    endTime: '22:00',
    isActive: false,
  },
];

export type ShiftDurationMap = Partial<Record<ShiftType, number>>;

export function buildShiftDurationMap(configs: ShiftConfig[]): ShiftDurationMap {
  const map: ShiftDurationMap = {};
  for (const cfg of configs) {
    if (Number.isFinite(cfg.durationMinutes) && cfg.durationMinutes > 0) {
      map[cfg.shift] = Math.round(cfg.durationMinutes);
    }
  }
  return map;
}

export function resolveShiftDurationMinutes(
  shift: ShiftType,
  options?: {
    reportDurationMinutes?: number;
    shiftDurationMap?: ShiftDurationMap;
    fallbackMinutes?: number;
  },
): number {
  const configured = options?.shiftDurationMap?.[shift];
  if (typeof configured === 'number' && Number.isFinite(configured) && configured > 0) {
    return Math.round(configured);
  }
  const reportDur = options?.reportDurationMinutes;
  if (typeof reportDur === 'number' && Number.isFinite(reportDur) && reportDur > 0) {
    return Math.round(reportDur);
  }
  const fallback = options?.fallbackMinutes;
  if (typeof fallback === 'number' && Number.isFinite(fallback) && fallback > 0) {
    return Math.round(fallback);
  }
  return DEFAULT_SHIFT_MINUTES;
}

export function formatMinutesAsHours(minutes: number): string {
  const hours = minutes / 60;
  return Number.isInteger(hours) ? `${hours} h` : `${hours.toFixed(1)} h`;
}

export function validateShiftConfig(config: Pick<ShiftConfig, 'label' | 'durationMinutes'>): string | null {
  if (!config.label.trim()) {
    return 'El nombre del turno es obligatorio.';
  }
  if (!Number.isFinite(config.durationMinutes) || config.durationMinutes <= 0) {
    return 'La duración debe ser mayor a 0 minutos.';
  }
  if (config.durationMinutes > 1440) {
    return 'La duración máxima permitida por turno es 24 horas (1440 min).';
  }
  return null;
}
