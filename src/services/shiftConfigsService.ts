import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ShiftConfig, ShiftType } from '../types/alpla';
import { DEFAULT_SHIFT_CONFIGS, validateShiftConfig } from '../utils/shiftConfig';

const DEMO_SHIFT_CONFIGS_KEY = 'alpla_demo_shift_configs_v1';

interface SupabaseShiftConfigRow {
  shift: ShiftType;
  label: string;
  duration_minutes: number;
  start_time?: string | null;
  end_time?: string | null;
  is_active: boolean;
  updated_at?: string | null;
}

const SHIFT_ORDER: Record<ShiftType, number> = {
  diurno: 0,
  nocturno: 1,
  vespertino: 2,
};

function sortConfigs(configs: ShiftConfig[]): ShiftConfig[] {
  return [...configs].sort((a, b) => (SHIFT_ORDER[a.shift] ?? 9) - (SHIFT_ORDER[b.shift] ?? 9));
}

function mapRow(row: SupabaseShiftConfigRow): ShiftConfig {
  return {
    shift: row.shift,
    label: row.label,
    durationMinutes: Number(row.duration_minutes),
    startTime: row.start_time ?? undefined,
    endTime: row.end_time ?? undefined,
    isActive: Boolean(row.is_active),
    updatedAt: row.updated_at ?? undefined,
  };
}

function readLocalShiftConfigs(): ShiftConfig[] {
  try {
    const raw = localStorage.getItem(DEMO_SHIFT_CONFIGS_KEY);
    if (!raw) return DEFAULT_SHIFT_CONFIGS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_SHIFT_CONFIGS;
    return sortConfigs(parsed as ShiftConfig[]);
  } catch {
    return DEFAULT_SHIFT_CONFIGS;
  }
}

function writeLocalShiftConfigs(configs: ShiftConfig[]): void {
  try {
    localStorage.setItem(DEMO_SHIFT_CONFIGS_KEY, JSON.stringify(configs));
  } catch {
    // Ignorar errores de almacenamiento local
  }
}

function mergeWithDefaults(configs: ShiftConfig[]): ShiftConfig[] {
  const byShift = new Map<ShiftType, ShiftConfig>();
  for (const def of DEFAULT_SHIFT_CONFIGS) {
    byShift.set(def.shift, def);
  }
  for (const item of configs) {
    byShift.set(item.shift, item);
  }
  return sortConfigs(Array.from(byShift.values()));
}

export async function fetchShiftConfigs(): Promise<{
  configs: ShiftConfig[];
  source: 'supabase' | 'local';
  needsSqlSetup?: boolean;
  error?: string;
}> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('shift_configs')
      .select('shift, label, duration_minutes, start_time, end_time, is_active, updated_at');

    if (error) {
      const missingTable =
        error.code === '42P01' ||
        error.message.includes('shift_configs') ||
        error.message.includes('schema cache');
      return {
        configs: readLocalShiftConfigs(),
        source: 'local',
        needsSqlSetup: missingTable,
        error: missingTable
          ? 'La tabla shift_configs aún no está creada en Supabase.'
          : error.message,
      };
    }

    const mapped = ((data ?? []) as SupabaseShiftConfigRow[]).map(mapRow);
    return {
      configs: mergeWithDefaults(mapped),
      source: 'supabase',
    };
  }

  return {
    configs: mergeWithDefaults(readLocalShiftConfigs()),
    source: 'local',
  };
}

export async function saveShiftConfigs(configs: ShiftConfig[]): Promise<{
  configs: ShiftConfig[];
  source: 'supabase' | 'local';
  error?: string;
}> {
  for (const cfg of configs) {
    const validationError = validateShiftConfig(cfg);
    if (validationError) {
      return { configs, source: isSupabaseConfigured ? 'supabase' : 'local', error: validationError };
    }
  }

  const normalized = sortConfigs(
    configs.map((cfg) => ({
      ...cfg,
      label: cfg.label.trim(),
      durationMinutes: Math.round(cfg.durationMinutes),
      startTime: cfg.startTime?.trim() || undefined,
      endTime: cfg.endTime?.trim() || undefined,
    })),
  );

  if (isSupabaseConfigured && supabase) {
    const payload = normalized.map((cfg) => ({
      shift: cfg.shift,
      label: cfg.label,
      duration_minutes: cfg.durationMinutes,
      start_time: cfg.startTime ?? null,
      end_time: cfg.endTime ?? null,
      is_active: cfg.isActive,
    }));

    const { data, error } = await supabase
      .from('shift_configs')
      .upsert(payload, { onConflict: 'shift' })
      .select('shift, label, duration_minutes, start_time, end_time, is_active, updated_at');

    if (error) {
      return { configs: normalized, source: 'supabase', error: error.message };
    }

    const saved = mergeWithDefaults(((data ?? []) as SupabaseShiftConfigRow[]).map(mapRow));
    writeLocalShiftConfigs(saved);
    return { configs: saved, source: 'supabase' };
  }

  writeLocalShiftConfigs(normalized);
  return { configs: normalized, source: 'local' };
}
