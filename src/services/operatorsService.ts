import { SEED_OPERATORS } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { OperatorProfile, OperatorRole } from '../types/alpla';
import { fetchOperators } from './reportsService';

const DEMO_OPERATORS_KEY = 'alpla_demo_operators_v1';

export const OPERATOR_ROLE_LABELS: Record<OperatorRole, string> = {
  operador: 'Operador',
  electronico: 'Electrónico',
  electromecanico_supervisor: 'Electromecánico Supervisor',
  tecnico: 'Técnico',
  supervisor: 'Supervisor',
};

export interface SaveOperatorInput {
  fullName: string;
  role: OperatorRole;
  workGroup?: string;
  shiftSchedule: string;
  rotationPattern: string;
  isActive: boolean;
}

function readLocalOperators(): OperatorProfile[] {
  try {
    const raw = localStorage.getItem(DEMO_OPERATORS_KEY);
    if (!raw) {
      localStorage.setItem(DEMO_OPERATORS_KEY, JSON.stringify(SEED_OPERATORS));
      return SEED_OPERATORS;
    }
    const parsed = JSON.parse(raw) as OperatorProfile[];
    return Array.isArray(parsed) ? parsed : SEED_OPERATORS;
  } catch {
    return SEED_OPERATORS;
  }
}

function writeLocalOperators(items: OperatorProfile[]): void {
  try {
    localStorage.setItem(DEMO_OPERATORS_KEY, JSON.stringify(items));
  } catch {
    // Ignorar error de cuota
  }
}

export async function createOperator(input: SaveOperatorInput): Promise<OperatorProfile[]> {
  const fullName = input.fullName.trim();
  if (!fullName) throw new Error('El nombre del personal es obligatorio.');

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('operators').insert({
      full_name: fullName,
      role: input.role,
      role_label: OPERATOR_ROLE_LABELS[input.role],
      work_group: input.workGroup?.trim() || null,
      shift_schedule: input.shiftSchedule.trim(),
      rotation_pattern: input.rotationPattern.trim(),
      is_active: input.isActive,
    });
    if (error) {
      if (error.code === '23505') {
        throw new Error(`Ya existe un registro para "${fullName}".`);
      }
      throw new Error(`No se pudo registrar al personal: ${error.message}`);
    }
    const refreshed = await fetchOperators();
    return refreshed.operators;
  }

  const current = readLocalOperators();
  if (current.some((o) => o.fullName.toLowerCase() === fullName.toLowerCase())) {
    throw new Error(`Ya existe un registro para "${fullName}".`);
  }

  const created: OperatorProfile = {
    id: `op-${Date.now()}`,
    fullName,
    role: input.role,
    roleLabel: OPERATOR_ROLE_LABELS[input.role],
    workGroup: input.workGroup?.trim() || undefined,
    shiftSchedule: input.shiftSchedule.trim(),
    rotationPattern: input.rotationPattern.trim(),
    isActive: input.isActive,
  };
  const next = [...current, created];
  writeLocalOperators(next);
  return next;
}

export async function updateOperator(
  operatorId: string,
  input: SaveOperatorInput,
): Promise<OperatorProfile[]> {
  const fullName = input.fullName.trim();
  if (!fullName) throw new Error('El nombre del personal es obligatorio.');

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('operators')
      .update({
        full_name: fullName,
        role: input.role,
        role_label: OPERATOR_ROLE_LABELS[input.role],
        work_group: input.workGroup?.trim() || null,
        shift_schedule: input.shiftSchedule.trim(),
        rotation_pattern: input.rotationPattern.trim(),
        is_active: input.isActive,
      })
      .eq('id', operatorId);

    if (error) {
      throw new Error(`No se pudo actualizar el registro: ${error.message}`);
    }
    const refreshed = await fetchOperators();
    return refreshed.operators;
  }

  const next = readLocalOperators().map((o) =>
    o.id === operatorId
      ? {
          ...o,
          fullName,
          role: input.role,
          roleLabel: OPERATOR_ROLE_LABELS[input.role],
          workGroup: input.workGroup?.trim() || undefined,
          shiftSchedule: input.shiftSchedule.trim(),
          rotationPattern: input.rotationPattern.trim(),
          isActive: input.isActive,
        }
      : o,
  );
  writeLocalOperators(next);
  return next;
}
