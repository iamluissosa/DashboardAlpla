import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildShiftDurationMap,
  DEFAULT_SHIFT_CONFIGS,
  formatMinutesAsHours,
  resolveShiftDurationMinutes,
  validateShiftConfig,
} from './shiftConfig.ts';
import { computeIndustrialKpis } from './chartMetrics.ts';
import type { DailyReport } from '../types/alpla.ts';

describe('shiftConfig helpers', () => {
  it('genera el mapa de duración desde la configuración de turnos', () => {
    const map = buildShiftDurationMap(DEFAULT_SHIFT_CONFIGS);
    assert.equal(map.diurno, 720);
    assert.equal(map.nocturno, 720);
    assert.equal(map.vespertino, 480);
  });

  it('prioriza la configuración del turno sobre el valor por defecto del reporte', () => {
    const duration = resolveShiftDurationMinutes('diurno', {
      reportDurationMinutes: 720,
      shiftDurationMap: { diurno: 480, nocturno: 720 },
    });
    assert.equal(duration, 480);
  });

  it('recurre a la duración del reporte cuando no hay configuración de turno', () => {
    const duration = resolveShiftDurationMinutes('nocturno', {
      reportDurationMinutes: 600,
    });
    assert.equal(duration, 600);
  });

  it('formatea minutos como horas legibles', () => {
    assert.equal(formatMinutesAsHours(720), '12 h');
    assert.equal(formatMinutesAsHours(450), '7.5 h');
  });

  it('valida nombre y rango de duración permitidos', () => {
    assert.equal(validateShiftConfig({ label: 'Mañana', durationMinutes: 720 }), null);
    assert.ok(validateShiftConfig({ label: '', durationMinutes: 720 }));
    assert.ok(validateShiftConfig({ label: 'Mañana', durationMinutes: 0 }));
    assert.ok(validateShiftConfig({ label: 'Mañana', durationMinutes: 1500 }));
  });

  it('afecta el cálculo de disponibilidad en computeIndustrialKpis según el turno configurado', () => {
    const sampleReport: DailyReport = {
      id: 'r1',
      reportDate: '2026-12-30',
      shift: 'diurno',
      reportType: 'produccion',
      operatorName: 'Operador A',
      createdAt: '2026-12-30T00:00:00Z',
      shiftDurationMinutes: 720,
      stops: [
        {
          id: 's1',
          reportId: 'r1',
          lineCode: '08',
          lineName: 'Línea 08',
          productName: 'Coca Cola',
          hasStop: true,
          motors: [1],
          downtimeMinutes: 60,
        },
      ],
      activities: [],
    };

    const kpi12h = computeIndustrialKpis([sampleReport], undefined, { diurno: 720 });
    const kpi8h = computeIndustrialKpis([sampleReport], undefined, { diurno: 480 });

    assert.equal(kpi12h.scheduledMinutes, 720);
    assert.equal(kpi12h.availabilityPct, 91.7);
    assert.equal(kpi8h.scheduledMinutes, 480);
    assert.equal(kpi8h.availabilityPct, 87.5);
  });
});
