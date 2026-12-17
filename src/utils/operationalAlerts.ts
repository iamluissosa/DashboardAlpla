import type { DailyReport, MotorMetric } from '../types/alpla';

export interface OperationalAlert {
  id: string;
  severity: 'critica' | 'advertencia';
  title: string;
  detail: string;
  targetModule: 'motores' | 'operacion' | 'mantenimiento';
}

export function buildOperationalAlerts(
  reports: DailyReport[],
  motorMetrics: MotorMetric[],
): OperationalAlert[] {
  const alerts: OperationalAlert[] = [];

  for (const m of motorMetrics) {
    if (m.stopCount >= 3 || m.totalMinutes >= 45) {
      alerts.push({
        id: `motor-${m.lineCode}-${m.motorNumber}`,
        severity: 'critica',
        title: `Motor reincidente M-${String(m.motorNumber).padStart(2, '0')} (${m.lineName})`,
        detail: `Acumula ${m.stopCount} paradas y ${m.totalMinutes} min en el período filtrado.`,
        targetModule: 'motores',
      });
    }
  }

  for (const rep of reports) {
    for (const stop of rep.stops) {
      if (stop.hasStop && stop.downtimeMinutes >= 30) {
        alerts.push({
          id: `long-stop-${stop.id}`,
          severity: 'advertencia',
          title: `Parada prolongada en ${stop.lineName} (${stop.downtimeMinutes} min)`,
          detail: `${rep.reportDate} · Operador: ${rep.operatorName}${
            stop.rootCause ? ` · ${stop.rootCause}` : ''
          }`,
          targetModule: 'operacion',
        });
      }
    }

    for (const act of rep.activities) {
      if (act.isExternalDamage) {
        alerts.push({
          id: `ext-${act.id}`,
          severity: 'advertencia',
          title: `Daño externo en ${act.lineName}`,
          detail: `${rep.reportDate} · ${
            act.responsibleParty ? `Responsable: ${act.responsibleParty}` : act.description
          }`,
          targetModule: 'mantenimiento',
        });
      }
    }
  }

  return alerts;
}
