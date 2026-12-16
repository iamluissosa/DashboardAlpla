import type {
  MaintenanceCategory,
  ParsedReportDraft,
  ProductCatalogItem,
  ProductionLine,
  ShiftType,
} from '../types/alpla.ts';
import { formatLineLabel, LINE_OPTIONS } from './reportEditor.ts';

export const MIN_MOTOR_NUMBER = 1;
export const MAX_MOTOR_NUMBER = 40;

export const MOTOR_NUMBER_OPTIONS: number[] = Array.from(
  { length: MAX_MOTOR_NUMBER - MIN_MOTOR_NUMBER + 1 },
  (_, idx) => MIN_MOTOR_NUMBER + idx,
);

export const PRODUCT_SUGGESTIONS: string[] = Array.from(
  new Set(LINE_OPTIONS.map((line) => line.defaultProduct)),
);

export interface StructuredMotorEntry {
  id: string;
  motorNumber: number;
  downtimeMinutes: number;
  notes: string;
}

export interface StructuredLineEntry {
  id: string;
  lineCode: string;
  productName: string;
  /** true = reporta paradas por motor; false = sin reporte de tiempo */
  hasReport: boolean;
  motorEntries: StructuredMotorEntry[];
}

export interface StructuredMaintenanceEntry {
  id: string;
  lineCode: string;
  category: MaintenanceCategory;
  motorsAffected: number[];
  allMotors: boolean;
  description: string;
  isExternalDamage: boolean;
  responsibleParty: string;
}

export interface StructuredReportInput {
  reportDate: string;
  shift: ShiftType;
  operatorName: string;
  lines: StructuredLineEntry[];
  activities: StructuredMaintenanceEntry[];
}

export function getDefaultProductForLine(
  lineCode: string,
  lines: ProductionLine[] = [],
  products: ProductCatalogItem[] = [],
): string {
  const line = lines.find((l) => l.code === lineCode);
  if (line) {
    const defaultProduct = products.find(
      (p) => p.isActive && p.defaultLineIds.includes(line.id),
    );
    if (defaultProduct) return defaultProduct.name;
    const assignedProduct = products.find((p) => p.isActive && p.lineIds.includes(line.id));
    if (assignedProduct) return assignedProduct.name;
  }
  return LINE_OPTIONS.find((l) => l.code === lineCode)?.defaultProduct ?? '';
}

export function createMotorEntry(motorNumber = 1): StructuredMotorEntry {
  return {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    motorNumber,
    downtimeMinutes: 0,
    notes: '',
  };
}

export function createLineEntry(
  lineCode = LINE_OPTIONS[0].code,
  lines: ProductionLine[] = [],
  products: ProductCatalogItem[] = [],
): StructuredLineEntry {
  return {
    id: `l-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    lineCode,
    productName: getDefaultProductForLine(lineCode, lines, products),
    hasReport: true,
    motorEntries: [createMotorEntry(1)],
  };
}

export function createMaintenanceEntry(
  lineCode = LINE_OPTIONS[0].code,
): StructuredMaintenanceEntry {
  return {
    id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    lineCode,
    category: 'preventivo',
    motorsAffected: [],
    allMotors: false,
    description: '',
    isExternalDamage: false,
    responsibleParty: '',
  };
}

export function validateStructuredReport(input: StructuredReportInput): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.reportDate)) {
    return 'La fecha del reporte es inválida. Usa el formato AAAA-MM-DD.';
  }
  if (!input.operatorName.trim()) {
    return 'Selecciona o ingresa el nombre del operador.';
  }
  if (input.lines.length === 0 && input.activities.length === 0) {
    return 'Agrega al menos una línea de producción o una actividad de mantenimiento.';
  }

  const seenLines = new Set<string>();
  for (const line of input.lines) {
    const label = formatLineLabel(line.lineCode);
    if (seenLines.has(line.lineCode)) {
      return `La ${label} está duplicada. Agrega todos sus motores dentro del mismo bloque de línea.`;
    }
    seenLines.add(line.lineCode);

    if (!line.productName.trim()) {
      return `El producto que está corriendo en ${label} es obligatorio.`;
    }

    if (line.hasReport) {
      if (line.motorEntries.length === 0) {
        return `Agrega al menos un motor con su tiempo en ${label}, o marca "Sin reporte de tiempo".`;
      }

      const seenMotors = new Set<number>();
      for (const entry of line.motorEntries) {
        if (
          !Number.isInteger(entry.motorNumber) ||
          entry.motorNumber < MIN_MOTOR_NUMBER ||
          entry.motorNumber > MAX_MOTOR_NUMBER
        ) {
          return `El motor en ${label} debe estar entre ${MIN_MOTOR_NUMBER} y ${MAX_MOTOR_NUMBER}.`;
        }
        if (seenMotors.has(entry.motorNumber)) {
          return `El Motor ${entry.motorNumber} está repetido en ${label}.`;
        }
        seenMotors.add(entry.motorNumber);

        if (!Number.isFinite(entry.downtimeMinutes) || entry.downtimeMinutes <= 0) {
          return `El tiempo del Motor ${entry.motorNumber} en ${label} debe ser mayor a 0 minutos.`;
        }
      }
    }
  }

  for (let i = 0; i < input.activities.length; i += 1) {
    const act = input.activities[i];
    if (!act.description.trim()) {
      return `La descripción de la actividad de mantenimiento #${i + 1} es obligatoria.`;
    }
    if (!act.allMotors) {
      for (const m of act.motorsAffected) {
        if (!Number.isInteger(m) || m < MIN_MOTOR_NUMBER || m > MAX_MOTOR_NUMBER) {
          return `Los motores afectados en mantenimiento #${i + 1} deben estar entre ${MIN_MOTOR_NUMBER} y ${MAX_MOTOR_NUMBER}.`;
        }
      }
    }
  }

  return null;
}

export function buildStructuredReportDrafts(input: StructuredReportInput): ParsedReportDraft[] {
  const validationError = validateStructuredReport(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const operatorName = input.operatorName.trim();
  const drafts: ParsedReportDraft[] = [];

  if (input.lines.length > 0) {
    const stops: ParsedReportDraft['stops'] = [];
    const rawLines: string[] = [
      `[Carga guiada] Producción ${input.reportDate} · Turno ${input.shift} · Operador ${operatorName}`,
    ];

    for (const line of input.lines) {
      const lineName = formatLineLabel(line.lineCode);
      const productName = line.productName.trim();

      if (!line.hasReport) {
        stops.push({
          lineCode: line.lineCode,
          lineName,
          productName,
          hasStop: false,
          motors: [],
          downtimeMinutes: 0,
        });
        rawLines.push(`${lineName} (${productName}): sin reporte de tiempo`);
        continue;
      }

      for (const entry of line.motorEntries) {
        const minutes = Math.round(entry.downtimeMinutes);
        const notes = entry.notes.trim();
        stops.push({
          lineCode: line.lineCode,
          lineName,
          productName,
          hasStop: true,
          motors: [entry.motorNumber],
          downtimeMinutes: minutes,
          notes: notes || undefined,
        });
        rawLines.push(
          `${lineName} (${productName}): Motor ${entry.motorNumber} - ${minutes} min${notes ? ` (${notes})` : ''}`,
        );
      }
    }

    drafts.push({
      reportDate: input.reportDate,
      shift: input.shift,
      reportType: 'produccion',
      operatorName,
      rawText: rawLines.join('\n'),
      stops,
      activities: [],
      warnings: [],
    });
  }

  if (input.activities.length > 0) {
    const activities: ParsedReportDraft['activities'] = [];
    const rawLines: string[] = [
      `[Carga guiada] Mantenimiento ${input.reportDate} · Turno ${input.shift} · Responsable ${operatorName}`,
    ];

    for (const act of input.activities) {
      const lineName = formatLineLabel(act.lineCode);
      const description = act.description.trim();
      const responsibleParty = act.responsibleParty.trim();
      const motorsAffected = act.allMotors
        ? []
        : Array.from(new Set(act.motorsAffected)).sort((a, b) => a - b);

      activities.push({
        lineCode: act.lineCode,
        lineName,
        category: act.category,
        description,
        motorsAffected,
        allMotors: act.allMotors,
        isExternalDamage: act.isExternalDamage,
        responsibleParty: responsibleParty || undefined,
      });

      const scope = act.allMotors
        ? 'todos los motores'
        : motorsAffected.length > 0
          ? `motores ${motorsAffected.join(', ')}`
          : 'general';
      rawLines.push(`${lineName} [${act.category}] (${scope}): ${description}`);
    }

    drafts.push({
      reportDate: input.reportDate,
      shift: input.shift,
      reportType: 'mantenimiento',
      operatorName,
      rawText: rawLines.join('\n'),
      stops: [],
      activities,
      warnings: [],
    });
  }

  return drafts;
}
