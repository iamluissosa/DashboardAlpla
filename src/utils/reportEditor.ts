import type { DailyReport } from '../types/alpla';

export const LINE_OPTIONS: Array<{ code: string; label: string; defaultProduct: string }> = [
  { code: '07', label: 'Línea 07', defaultProduct: 'Agua Nevada 355 ML' },
  { code: '08', label: 'Línea 08', defaultProduct: 'Coca-Cola 2 Lts' },
  { code: '17', label: 'Línea 17', defaultProduct: 'Coca-Cola 1 Lts' },
  { code: 'fresh', label: 'Línea Fresh', defaultProduct: 'Fresh 500 ML' },
];

export function formatLineLabel(code: string): string {
  return LINE_OPTIONS.find((l) => l.code === code)?.label ?? `Línea ${code}`;
}

/**
 * Convierte una cadena de motores separados por coma o espacio (ej. "4, 10, 11" o "M04 M10")
 * en una lista ordenada y sin duplicados de enteros positivos.
 */
export function parseMotorsInput(input: string): number[] {
  const matches = input.match(/\d+/g);
  if (!matches) return [];
  const unique = new Set<number>();
  for (const token of matches) {
    const num = Number(token);
    if (Number.isInteger(num) && num > 0) {
      unique.add(num);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

export function validateEditedReport(report: DailyReport): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(report.reportDate)) {
    return 'La fecha del reporte es inválida. Usa el formato AAAA-MM-DD.';
  }
  if (!report.operatorName.trim()) {
    return 'El nombre del operador o técnico es obligatorio.';
  }

  for (let i = 0; i < report.stops.length; i += 1) {
    const stop = report.stops[i];
    if (!stop.productName.trim()) {
      return `El producto de la parada #${i + 1} es obligatorio.`;
    }
    if (stop.hasStop) {
      if (stop.downtimeMinutes < 0 || Number.isNaN(stop.downtimeMinutes)) {
        return `Los minutos de parada en ${formatLineLabel(stop.lineCode)} deben ser 0 o mayores.`;
      }
      if (stop.motors.length === 0) {
        return `Indica al menos un número de motor afectado en ${formatLineLabel(stop.lineCode)}.`;
      }
    }
  }

  for (let i = 0; i < report.activities.length; i += 1) {
    const act = report.activities[i];
    if (!act.description.trim()) {
      return `La descripción de la actividad #${i + 1} es obligatoria.`;
    }
  }

  return null;
}
