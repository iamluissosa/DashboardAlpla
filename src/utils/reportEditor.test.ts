import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DailyReport } from '../types/alpla.ts';
import { parseMotorsInput, validateEditedReport } from './reportEditor.ts';

describe('reportEditor', () => {
  it('parsea cadenas de motores ordenando y eliminando duplicados', () => {
    assert.deepEqual(parseMotorsInput('11, 4, 10, 4'), [4, 10, 11]);
    assert.deepEqual(parseMotorsInput('M08 M02 15'), [2, 8, 15]);
    assert.deepEqual(parseMotorsInput('0, sin motores'), []);
  });

  it('valida correctamente un reporte de producción válido', () => {
    const validReport: DailyReport = {
      id: 'rep-1',
      reportDate: '2026-11-24',
      shift: 'diurno',
      reportType: 'produccion',
      operatorName: 'César Linares',
      createdAt: '2026-11-24T12:00:00Z',
      stops: [
        {
          id: 'stop-1',
          reportId: 'rep-1',
          lineCode: '08',
          lineName: 'Línea 08',
          productName: 'Coca-Cola 2 Lts',
          hasStop: true,
          motors: [4, 10],
          downtimeMinutes: 15,
        },
      ],
      activities: [],
    };

    assert.equal(validateEditedReport(validReport), null);
  });

  it('rechaza fechas inválidas, operadores vacíos o paradas sin motores', () => {
    const base: DailyReport = {
      id: 'rep-2',
      reportDate: '2026-11-24',
      shift: 'nocturno',
      reportType: 'produccion',
      operatorName: 'Luis Alfredi',
      createdAt: '2026-11-24T12:00:00Z',
      stops: [],
      activities: [],
    };

    assert.ok(validateEditedReport({ ...base, reportDate: '24/11/2026' }));
    assert.ok(validateEditedReport({ ...base, operatorName: '   ' }));
    assert.ok(
      validateEditedReport({
        ...base,
        stops: [
          {
            id: 's1',
            reportId: 'rep-2',
            lineCode: '07',
            lineName: 'Línea 07',
            productName: 'Agua Nevada 355 ML',
            hasStop: true,
            motors: [],
            downtimeMinutes: 5,
          },
        ],
      }),
    );
  });
});
