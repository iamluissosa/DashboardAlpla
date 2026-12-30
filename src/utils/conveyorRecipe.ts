import type {
  ConveyorRecipe,
  ConveyorRecipeRow,
  ConveyorRecipeStatus,
  ShiftType,
} from '../types/alpla';

export const DEFAULT_RECIPE_MOTOR_COUNT = 32;

export interface SaveConveyorRecipeInput {
  lineId: string;
  productId: string;
  referenceName?: string;
  recipeDate: string; // YYYY-MM-DD
  shift?: ShiftType;
  effectivePeriod: string;
  status: ConveyorRecipeStatus;
  motorCount: number;
  targetBph?: number;
  notes?: string;
  rows: ConveyorRecipeRow[];
}

export interface RecipeValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Genera una plantilla vacía de filas numeradas del 1 al `motorCount`
 * replicando el formato físico "RECETAS TRANSPORTADOR" de la Línea 08.
 */
export function buildEmptyRecipeRows(
  motorCount = DEFAULT_RECIPE_MOTOR_COUNT,
): ConveyorRecipeRow[] {
  const count = Math.min(100, Math.max(1, Math.trunc(motorCount)));
  return Array.from({ length: count }, (_, idx) => ({
    motorNumber: idx + 1,
  }));
}

/**
 * Garantiza que existan todas las filas del 1 al `motorCount`, preservando
 * los datos ya cargados y ordenando ascendentemente por `motorNumber`.
 */
export function normalizeRecipeRows(
  rows: ConveyorRecipeRow[],
  motorCount: number,
): ConveyorRecipeRow[] {
  const count = Math.min(100, Math.max(1, Math.trunc(motorCount)));
  const byNumber = new Map<number, ConveyorRecipeRow>();
  for (const row of rows) {
    if (Number.isInteger(row.motorNumber) && row.motorNumber >= 1 && row.motorNumber <= 100) {
      byNumber.set(row.motorNumber, row);
    }
  }

  return Array.from({ length: count }, (_, idx) => {
    const motorNumber = idx + 1;
    const existing = byNumber.get(motorNumber);
    return existing ? { ...existing, motorNumber } : { motorNumber };
  });
}

/**
 * Clona una receta existente hacia otra línea, producto, fecha o turno
 * manteniendo sus valores HMI, sensores y tiempos.
 */
export function cloneRecipeInput(
  source: ConveyorRecipe,
  overrides: Partial<Pick<SaveConveyorRecipeInput, 'lineId' | 'productId' | 'recipeDate' | 'shift' | 'effectivePeriod' | 'referenceName' | 'status' | 'targetBph'>>,
): SaveConveyorRecipeInput {
  return {
    lineId: overrides.lineId ?? source.lineId,
    productId: overrides.productId ?? source.productId,
    referenceName:
      overrides.referenceName ??
      (source.referenceName ? `${source.referenceName} (Copia)` : 'Copia de receta'),
    recipeDate: overrides.recipeDate ?? new Date().toISOString().slice(0, 10),
    shift: overrides.shift ?? source.shift,
    effectivePeriod: overrides.effectivePeriod ?? source.effectivePeriod,
    status: overrides.status ?? 'borrador',
    motorCount: source.motorCount,
    targetBph: overrides.targetBph ?? source.targetBph,
    notes: source.notes,
    rows: normalizeRecipeRows(
      source.rows.map((r) => ({
        motorNumber: r.motorNumber,
        hmiVr: r.hmiVr,
        hmiVMinus: r.hmiVMinus,
        hmiVPlus: r.hmiVPlus,
        hmiVPlusPlus: r.hmiVPlusPlus,
        sensorLogic: r.sensorLogic,
        timeT1: r.timeT1,
        timeT2: r.timeT2,
        timeT3: r.timeT3,
        timeT4: r.timeT4,
      })),
      source.motorCount,
    ),
  };
}

export function validateConveyorRecipe(
  input: SaveConveyorRecipeInput,
): RecipeValidationResult {
  const errors: string[] = [];

  if (!input.lineId.trim()) {
    errors.push('Debes seleccionar una línea de producción.');
  }
  if (!input.productId.trim()) {
    errors.push('Debes seleccionar un producto / presentación.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.recipeDate.trim())) {
    errors.push('La fecha de la receta debe tener formato YYYY-MM-DD.');
  }
  if (!input.effectivePeriod.trim()) {
    errors.push('El campo Mes/Año es obligatorio (ej: 02/10/26 o 2026-10).');
  }
  if (!Number.isInteger(input.motorCount) || input.motorCount < 1 || input.motorCount > 100) {
    errors.push('La cantidad de motores debe estar entre 1 y 100.');
  }
  if (input.targetBph !== undefined && (!Number.isFinite(input.targetBph) || input.targetBph < 0)) {
    errors.push('La producción por hora (BPH) debe ser un número mayor o igual a 0.');
  }

  const seen = new Set<number>();
  for (const row of input.rows) {
    if (!Number.isInteger(row.motorNumber) || row.motorNumber < 1 || row.motorNumber > 100) {
      errors.push(`Número de motor inválido: ${row.motorNumber}.`);
      continue;
    }
    if (seen.has(row.motorNumber)) {
      errors.push(`El motor #${row.motorNumber} está duplicado en la receta.`);
    }
    seen.add(row.motorNumber);

    const fields: Array<[string, number | undefined]> = [
      ['VR', row.hmiVr],
      ['V-', row.hmiVMinus],
      ['V+', row.hmiVPlus],
      ['V++', row.hmiVPlusPlus],
      ['T1', row.timeT1],
      ['T2', row.timeT2],
      ['T3', row.timeT3],
      ['T4', row.timeT4],
    ];
    for (const [label, val] of fields) {
      if (val !== undefined && (!Number.isFinite(val) || val < 0)) {
        errors.push(`Motor #${row.motorNumber}: ${label} no puede ser negativo.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function countFilledRecipeRows(rows: ConveyorRecipeRow[]): number {
  return rows.filter(
    (r) =>
      r.hmiVr !== undefined ||
      r.hmiVMinus !== undefined ||
      r.hmiVPlus !== undefined ||
      r.hmiVPlusPlus !== undefined ||
      Boolean(r.sensorLogic?.trim()) ||
      r.timeT1 !== undefined ||
      r.timeT2 !== undefined ||
      r.timeT3 !== undefined ||
      r.timeT4 !== undefined,
  ).length;
}

export function buildConveyorRecipeCsv(recipe: ConveyorRecipe): string {
  const escape = (val: string | number | undefined | null) => {
    const str = val === undefined || val === null ? '' : String(val);
    const safeStr =
      typeof val !== 'number' && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return safeStr.includes(',') || safeStr.includes('"') || safeStr.includes('\n')
      ? `"${safeStr.replace(/"/g, '""')}"`
      : safeStr;
  };

  const shiftLabel =
    recipe.shift === 'diurno'
      ? 'Mañana'
      : recipe.shift === 'vespertino'
        ? 'Tarde'
        : recipe.shift === 'nocturno'
          ? 'Noche'
          : 'General';

  const headerLines = [
    ['ALPLA de Venezuela - RECETAS TRANSPORTADOR'],
    ['Referencia', recipe.referenceName ?? '', 'Mes/Año', recipe.effectivePeriod],
    ['Línea', recipe.lineName, 'Producto', recipe.productName],
    ['Fecha', recipe.recipeDate, 'Turno', shiftLabel, 'BPH', recipe.targetBph ?? ''],
    [],
    ['MOTOR', 'VR', 'V-', 'V+', 'V++', 'LOGICA', 'T1', 'T2', 'T3', 'T4'],
  ];

  const dataLines = normalizeRecipeRows(recipe.rows, recipe.motorCount).map((row) => [
    row.motorNumber,
    row.hmiVr ?? '',
    row.hmiVMinus ?? '',
    row.hmiVPlus ?? '',
    row.hmiVPlusPlus ?? '',
    row.sensorLogic ?? '',
    row.timeT1 ?? '',
    row.timeT2 ?? '',
    row.timeT3 ?? '',
    row.timeT4 ?? '',
  ]);

  return [...headerLines, ...dataLines]
    .map((cols) => cols.map((c) => escape(c)).join(','))
    .join('\n');
}
