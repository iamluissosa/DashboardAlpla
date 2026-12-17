import { SEED_MOTORS } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { LineMotor, MotorSpeedProfile, ProductionLine } from '../types/alpla';
import { sortMotorSpeeds, type SaveLineMotorInput } from '../utils/motorCatalog';
import { readLocalCatalogs } from './catalogsService';

const DEMO_MOTORS_KEY = 'alpla_demo_line_motors_v1';

interface SupabaseMotorSpeedRow {
  id: string;
  motor_id: string;
  speed_tier: MotorSpeedProfile['speedTier'];
  label: string;
  rpm: number | null;
  frequency_hz: number | null;
  expected_current_a: number | null;
  line_speed_units_per_min: number | null;
  is_default: boolean;
  sort_order: number;
}

interface SupabaseLineMotorRow {
  id: string;
  line_id: string;
  motor_number: number;
  name: string;
  position_label: string | null;
  manufacturer: string | null;
  model: string | null;
  serial_number: string | null;
  motor_type: LineMotor['motorType'];
  power_kw: number | null;
  power_hp: number | null;
  voltage_v: number | null;
  rated_current_a: number | null;
  nominal_rpm: number | null;
  frequency_hz: number | null;
  frame_size: string | null;
  insulation_class: string | null;
  ip_rating: string | null;
  drive_type: LineMotor['driveType'];
  criticality: LineMotor['criticality'];
  installation_date: string | null;
  last_maintenance_date: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  production_lines?: { id: string; code: string; name: string } | null;
  motor_speeds?: SupabaseMotorSpeedRow[];
}

function readLocalMotors(): LineMotor[] {
  try {
    const raw = localStorage.getItem(DEMO_MOTORS_KEY);
    if (!raw) {
      localStorage.setItem(DEMO_MOTORS_KEY, JSON.stringify(SEED_MOTORS));
      return SEED_MOTORS;
    }
    const parsed = JSON.parse(raw) as LineMotor[];
    return Array.isArray(parsed) ? parsed : SEED_MOTORS;
  } catch {
    return SEED_MOTORS;
  }
}

function writeLocalMotors(motors: LineMotor[]): void {
  try {
    localStorage.setItem(DEMO_MOTORS_KEY, JSON.stringify(motors));
  } catch {
    // Ignorar errores de cuota
  }
}

function mapSupabaseMotorRow(
  row: SupabaseLineMotorRow,
  linesById: Map<string, ProductionLine>,
): LineMotor {
  const line = row.production_lines ?? linesById.get(row.line_id);
  const speeds = sortMotorSpeeds(
    (row.motor_speeds ?? []).map((s) => ({
      id: s.id,
      motorId: s.motor_id,
      speedTier: s.speed_tier,
      label: s.label,
      rpm: s.rpm ?? undefined,
      frequencyHz: s.frequency_hz !== null ? Number(s.frequency_hz) : undefined,
      expectedCurrentA:
        s.expected_current_a !== null ? Number(s.expected_current_a) : undefined,
      lineSpeedUnitsPerMin: s.line_speed_units_per_min ?? undefined,
      isDefault: s.is_default,
      sortOrder: s.sort_order,
    })),
  );

  return {
    id: row.id,
    lineId: row.line_id,
    lineCode: line?.code ?? '—',
    lineName: line?.name ?? 'Línea desconocida',
    motorNumber: row.motor_number,
    name: row.name,
    positionLabel: row.position_label ?? undefined,
    manufacturer: row.manufacturer ?? undefined,
    model: row.model ?? undefined,
    serialNumber: row.serial_number ?? undefined,
    motorType: row.motor_type,
    powerKw: row.power_kw !== null ? Number(row.power_kw) : undefined,
    powerHp: row.power_hp !== null ? Number(row.power_hp) : undefined,
    voltageV: row.voltage_v ?? undefined,
    ratedCurrentA: row.rated_current_a !== null ? Number(row.rated_current_a) : undefined,
    nominalRpm: row.nominal_rpm ?? undefined,
    frequencyHz: row.frequency_hz ?? undefined,
    frameSize: row.frame_size ?? undefined,
    insulationClass: row.insulation_class ?? undefined,
    ipRating: row.ip_rating ?? undefined,
    driveType: row.drive_type,
    criticality: row.criticality,
    installationDate: row.installation_date ?? undefined,
    lastMaintenanceDate: row.last_maintenance_date ?? undefined,
    notes: row.notes ?? undefined,
    isActive: row.is_active,
    speeds,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function buildSupabaseMotorPayload(input: SaveLineMotorInput) {
  return {
    line_id: input.lineId,
    motor_number: input.motorNumber,
    name: input.name.trim(),
    position_label: input.positionLabel?.trim() || null,
    manufacturer: input.manufacturer?.trim() || null,
    model: input.model?.trim() || null,
    serial_number: input.serialNumber?.trim() || null,
    motor_type: input.motorType,
    power_kw: input.powerKw ?? null,
    power_hp: input.powerHp ?? null,
    voltage_v: input.voltageV ?? null,
    rated_current_a: input.ratedCurrentA ?? null,
    nominal_rpm: input.nominalRpm ?? null,
    frequency_hz: input.frequencyHz ?? null,
    frame_size: input.frameSize?.trim() || null,
    insulation_class: input.insulationClass?.trim() || null,
    ip_rating: input.ipRating?.trim() || null,
    drive_type: input.driveType,
    criticality: input.criticality,
    installation_date: input.installationDate?.trim() || null,
    last_maintenance_date: input.lastMaintenanceDate?.trim() || null,
    notes: input.notes?.trim() || null,
    is_active: input.isActive,
  };
}

export async function fetchLineMotors(lines: ProductionLine[]): Promise<{
  motors: LineMotor[];
  source: 'supabase' | 'local';
  needsSqlSetup?: boolean;
  error?: string;
}> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('line_motors')
      .select('*, production_lines(id, code, name), motor_speeds(*)')
      .order('motor_number', { ascending: true });

    if (error) {
      const needsSql =
        error.message.includes('line_motors') ||
        error.message.includes('schema cache') ||
        error.code === '42P01';
      return {
        motors: [],
        source: 'supabase',
        needsSqlSetup: needsSql,
        error: needsSql
          ? 'Falta ejecutar la migración SQL de motores (20261216193000_line_motors_and_speeds.sql) en Supabase.'
          : `No se pudieron cargar los motores: ${error.message}`,
      };
    }

    const linesById = new Map(lines.map((l) => [l.id, l]));
    const motors = ((data ?? []) as SupabaseLineMotorRow[])
      .map((row) => mapSupabaseMotorRow(row, linesById))
      .sort((a, b) => a.lineCode.localeCompare(b.lineCode) || a.motorNumber - b.motorNumber);

    return { motors, source: 'supabase' };
  }

  const localLines = readLocalCatalogs().lines;
  const linesById = new Map(localLines.map((l) => [l.id, l]));
  const motors = readLocalMotors()
    .map((m) => {
      const line = linesById.get(m.lineId);
      return {
        ...m,
        lineCode: line?.code ?? m.lineCode,
        lineName: line?.name ?? m.lineName,
        speeds: sortMotorSpeeds(m.speeds),
      };
    })
    .sort((a, b) => a.lineCode.localeCompare(b.lineCode) || a.motorNumber - b.motorNumber);

  return { motors, source: 'local' };
}

export async function createLineMotor(
  input: SaveLineMotorInput,
  lines: ProductionLine[],
): Promise<LineMotor[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('line_motors')
      .insert(buildSupabaseMotorPayload(input))
      .select('id')
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new Error(`Ya existe el Motor #${input.motorNumber} en la línea seleccionada.`);
      }
      throw new Error(error?.message ?? 'No se pudo registrar el motor.');
    }

    const motorId = data.id as string;
    const speedRows = sortMotorSpeeds(input.speeds).map((s, idx) => ({
      motor_id: motorId,
      speed_tier: s.speedTier,
      label: s.label.trim(),
      rpm: s.rpm ?? null,
      frequency_hz: s.frequencyHz ?? null,
      expected_current_a: s.expectedCurrentA ?? null,
      line_speed_units_per_min: s.lineSpeedUnitsPerMin ?? null,
      is_default: s.isDefault,
      sort_order: idx + 1,
    }));

    const { error: spdError } = await supabase.from('motor_speeds').insert(speedRows);
    if (spdError) {
      await supabase.from('line_motors').delete().eq('id', motorId);
      throw new Error(`No se pudieron guardar las velocidades del motor: ${spdError.message}`);
    }

    const refreshed = await fetchLineMotors(lines);
    if (refreshed.error) throw new Error(refreshed.error);
    return refreshed.motors;
  }

  const current = readLocalMotors();
  if (current.some((m) => m.lineId === input.lineId && m.motorNumber === input.motorNumber)) {
    throw new Error(`Ya existe el Motor #${input.motorNumber} en la línea seleccionada.`);
  }

  const localLines = readLocalCatalogs().lines;
  const line = localLines.find((l) => l.id === input.lineId);
  const motorId = `motor-${Date.now()}`;
  const created: LineMotor = {
    id: motorId,
    lineId: input.lineId,
    lineCode: line?.code ?? '—',
    lineName: line?.name ?? 'Línea',
    motorNumber: input.motorNumber,
    name: input.name.trim(),
    positionLabel: input.positionLabel?.trim() || undefined,
    manufacturer: input.manufacturer?.trim() || undefined,
    model: input.model?.trim() || undefined,
    serialNumber: input.serialNumber?.trim() || undefined,
    motorType: input.motorType,
    powerKw: input.powerKw,
    powerHp: input.powerHp,
    voltageV: input.voltageV,
    ratedCurrentA: input.ratedCurrentA,
    nominalRpm: input.nominalRpm,
    frequencyHz: input.frequencyHz,
    frameSize: input.frameSize?.trim() || undefined,
    insulationClass: input.insulationClass?.trim() || undefined,
    ipRating: input.ipRating?.trim() || undefined,
    driveType: input.driveType,
    criticality: input.criticality,
    installationDate: input.installationDate?.trim() || undefined,
    lastMaintenanceDate: input.lastMaintenanceDate?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    isActive: input.isActive,
    speeds: sortMotorSpeeds(input.speeds).map((s, idx) => ({
      ...s,
      id: `spd-${motorId}-${s.speedTier}`,
      motorId,
      label: s.label.trim(),
      sortOrder: idx + 1,
    })),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const next = [...current, created].sort(
    (a, b) => a.lineCode.localeCompare(b.lineCode) || a.motorNumber - b.motorNumber,
  );
  writeLocalMotors(next);
  return next;
}

export async function updateLineMotor(
  motorId: string,
  input: SaveLineMotorInput,
  lines: ProductionLine[],
): Promise<LineMotor[]> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('line_motors')
      .update(buildSupabaseMotorPayload(input))
      .eq('id', motorId);

    if (error) {
      if (error.code === '23505') {
        throw new Error(`Ya existe el Motor #${input.motorNumber} en la línea seleccionada.`);
      }
      throw new Error(`No se pudo actualizar el motor: ${error.message}`);
    }

    const { error: delSpdError } = await supabase
      .from('motor_speeds')
      .delete()
      .eq('motor_id', motorId);
    if (delSpdError) {
      throw new Error(`No se pudieron actualizar las velocidades: ${delSpdError.message}`);
    }

    const speedRows = sortMotorSpeeds(input.speeds).map((s, idx) => ({
      motor_id: motorId,
      speed_tier: s.speedTier,
      label: s.label.trim(),
      rpm: s.rpm ?? null,
      frequency_hz: s.frequencyHz ?? null,
      expected_current_a: s.expectedCurrentA ?? null,
      line_speed_units_per_min: s.lineSpeedUnitsPerMin ?? null,
      is_default: s.isDefault,
      sort_order: idx + 1,
    }));

    const { error: insSpdError } = await supabase.from('motor_speeds').insert(speedRows);
    if (insSpdError) {
      throw new Error(`No se pudieron guardar las velocidades: ${insSpdError.message}`);
    }

    const refreshed = await fetchLineMotors(lines);
    if (refreshed.error) throw new Error(refreshed.error);
    return refreshed.motors;
  }

  const current = readLocalMotors();
  if (
    current.some(
      (m) => m.id !== motorId && m.lineId === input.lineId && m.motorNumber === input.motorNumber,
    )
  ) {
    throw new Error(`Ya existe el Motor #${input.motorNumber} en la línea seleccionada.`);
  }

  const localLines = readLocalCatalogs().lines;
  const line = localLines.find((l) => l.id === input.lineId);

  const next = current
    .map((m) =>
      m.id === motorId
        ? {
            ...m,
            lineId: input.lineId,
            lineCode: line?.code ?? m.lineCode,
            lineName: line?.name ?? m.lineName,
            motorNumber: input.motorNumber,
            name: input.name.trim(),
            positionLabel: input.positionLabel?.trim() || undefined,
            manufacturer: input.manufacturer?.trim() || undefined,
            model: input.model?.trim() || undefined,
            serialNumber: input.serialNumber?.trim() || undefined,
            motorType: input.motorType,
            powerKw: input.powerKw,
            powerHp: input.powerHp,
            voltageV: input.voltageV,
            ratedCurrentA: input.ratedCurrentA,
            nominalRpm: input.nominalRpm,
            frequencyHz: input.frequencyHz,
            frameSize: input.frameSize?.trim() || undefined,
            insulationClass: input.insulationClass?.trim() || undefined,
            ipRating: input.ipRating?.trim() || undefined,
            driveType: input.driveType,
            criticality: input.criticality,
            installationDate: input.installationDate?.trim() || undefined,
            lastMaintenanceDate: input.lastMaintenanceDate?.trim() || undefined,
            notes: input.notes?.trim() || undefined,
            isActive: input.isActive,
            speeds: sortMotorSpeeds(input.speeds).map((s, idx) => ({
              ...s,
              id: `spd-${motorId}-${s.speedTier}`,
              motorId,
              label: s.label.trim(),
              sortOrder: idx + 1,
            })),
            updatedAt: new Date().toISOString(),
          }
        : m,
    )
    .sort((a, b) => a.lineCode.localeCompare(b.lineCode) || a.motorNumber - b.motorNumber);

  writeLocalMotors(next);
  return next;
}

export async function deleteLineMotor(
  motorId: string,
  lines: ProductionLine[],
): Promise<LineMotor[]> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('line_motors').delete().eq('id', motorId);
    if (error) {
      throw new Error(`No se pudo eliminar el motor: ${error.message}`);
    }
    const refreshed = await fetchLineMotors(lines);
    if (refreshed.error) throw new Error(refreshed.error);
    return refreshed.motors;
  }

  const next = readLocalMotors().filter((m) => m.id !== motorId);
  writeLocalMotors(next);
  return next;
}
