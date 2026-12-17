import type {
  ParsedReportDraft,
  ProductCatalogItem,
  ProductionLine,
  ShiftType,
  StopCategory,
} from '../types/alpla.ts';
import { formatLineLabel, LINE_OPTIONS } from './reportEditor.ts';
import {
  getDefaultProductForLine,
  MAX_MOTOR_NUMBER,
  MIN_MOTOR_NUMBER,
} from './structuredReportBuilder.ts';

export const MOBILE_DRAFT_STORAGE_KEY = 'alpla_mobile_stop_draft_v1';

export interface MobileStopItem {
  id: string;
  lineCode: string;
  productName: string;
  hasStop: boolean;
  motors: number[];
  downtimeMinutes: number;
  stopCategory: StopCategory;
  rootCause: string;
  notes: string;
}

export interface MobileStopDraftState {
  reportDate: string;
  shift: ShiftType;
  operatorName: string;
  items: MobileStopItem[];
}

export function getTodayIsoLocal(date: Date = new Date()): string {
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 10);
}

export function inferDefaultShift(date: Date = new Date()): ShiftType {
  const hour = date.getHours();
  if (hour >= 6 && hour < 14) return 'diurno';
  if (hour >= 14 && hour < 22) return 'vespertino';
  return 'nocturno';
}

export function createMobileStopItem(
  lineCode: string = LINE_OPTIONS[0].code,
  lines: ProductionLine[] = [],
  products: ProductCatalogItem[] = [],
): MobileStopItem {
  return {
    id: `mob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    lineCode,
    productName: getDefaultProductForLine(lineCode, lines, products),
    hasStop: true,
    motors: [],
    downtimeMinutes: 0,
    stopCategory: 'mecanica',
    rootCause: '',
    notes: '',
  };
}

export function validateMobileStopDraft(state: MobileStopDraftState): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(state.reportDate)) {
    return 'La fecha del reporte es inválida. Usa formato AAAA-MM-DD.';
  }
  if (!state.operatorName.trim()) {
    return 'Selecciona o escribe el nombre del operador.';
  }
  if (state.items.length === 0) {
    return 'Agrega al menos una línea de producción.';
  }

  for (let i = 0; i < state.items.length; i += 1) {
    const item = state.items[i];
    const lineLabel = formatLineLabel(item.lineCode);
    if (!item.lineCode.trim()) {
      return `Selecciona la línea en el registro #${i + 1}.`;
    }
    if (!item.productName.trim()) {
      return `El producto en ${lineLabel} es obligatorio.`;
    }
    if (item.hasStop) {
      if (item.motors.length === 0) {
        return `Selecciona al menos un motor afectado en ${lineLabel} o marca "Sin parada".`;
      }
      for (const m of item.motors) {
        if (!Number.isInteger(m) || m < MIN_MOTOR_NUMBER || m > MAX_MOTOR_NUMBER) {
          return `El motor ${m} en ${lineLabel} debe estar entre ${MIN_MOTOR_NUMBER} y ${MAX_MOTOR_NUMBER}.`;
        }
      }
      if (!Number.isFinite(item.downtimeMinutes) || item.downtimeMinutes <= 0) {
        return `Ingresa los minutos de parada (> 0) en ${lineLabel}.`;
      }
    }
  }

  return null;
}

export function buildMobileStopDraft(state: MobileStopDraftState): ParsedReportDraft {
  const error = validateMobileStopDraft(state);
  if (error) {
    throw new Error(error);
  }

  const operatorName = state.operatorName.trim();
  const rawLines: string[] = [
    `[Captura Móvil] Producción ${state.reportDate} · Turno ${state.shift} · Operador ${operatorName}`,
  ];

  const stops: ParsedReportDraft['stops'] = state.items.map((item) => {
    const lineName = formatLineLabel(item.lineCode);
    const productName = item.productName.trim();

    if (!item.hasStop) {
      rawLines.push(`${lineName} (${productName}): sin reporte`);
      return {
        lineCode: item.lineCode,
        lineName,
        productName,
        hasStop: false,
        motors: [],
        downtimeMinutes: 0,
      };
    }

    const sortedMotors = Array.from(new Set(item.motors)).sort((a, b) => a - b);
    const minutes = Math.round(item.downtimeMinutes);
    const rootCause = item.rootCause.trim();
    const notes = item.notes.trim();

    rawLines.push(
      `${lineName} (${productName}) [${item.stopCategory}]: motores ${sortedMotors.join(', ')} - ${minutes} min${
        rootCause ? ` · ${rootCause}` : ''
      }${notes ? ` (${notes})` : ''}`,
    );

    return {
      lineCode: item.lineCode,
      lineName,
      productName,
      hasStop: true,
      motors: sortedMotors,
      downtimeMinutes: minutes,
      stopCategory: item.stopCategory,
      rootCause: rootCause || undefined,
      notes: notes || undefined,
    };
  });

  return {
    reportDate: state.reportDate,
    shift: state.shift,
    reportType: 'produccion',
    operatorName,
    rawText: rawLines.join('\n'),
    stops,
    activities: [],
    warnings: [],
  };
}
