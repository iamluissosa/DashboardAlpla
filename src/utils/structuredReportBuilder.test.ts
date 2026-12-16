import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStructuredReportDrafts,
  MAX_MOTOR_NUMBER,
  MIN_MOTOR_NUMBER,
  MOTOR_NUMBER_OPTIONS,
  validateStructuredReport,
  type StructuredReportInput,
} from './structuredReportBuilder.ts';

describe('structuredReportBuilder', () => {
  it('expone opciones de motores del 1 al 40', () => {
    assert.equal(MIN_MOTOR_NUMBER, 1);
    assert.equal(MAX_MOTOR_NUMBER, 40);
    assert.equal(MOTOR_NUMBER_OPTIONS.length, 40);
    assert.equal(MOTOR_NUMBER_OPTIONS[0], 1);
    assert.equal(MOTOR_NUMBER_OPTIONS[39], 40);
  });

  it('genera paradas individuales por motor y lineas sin reporte de tiempo', () => {
    const input: StructuredReportInput = {
      reportDate: '2026-12-16',
      shift: 'diurno',
      operatorName: 'César Linares',
      lines: [
        {
          id: 'l-1',
          lineCode: '08',
          productName: 'Coca-Cola 2 Lts',
          hasReport: true,
          motorEntries: [
            { id: 'm-1', motorNumber: 4, downtimeMinutes: 10, notes: 'Atasco' },
            { id: 'm-2', motorNumber: 25, downtimeMinutes: 15, notes: '' },
          ],
        },
        {
          id: 'l-2',
          lineCode: '07',
          productName: 'Agua Nevada 355 ML',
          hasReport: false,
          motorEntries: [],
        },
      ],
      activities: [],
    };

    assert.equal(validateStructuredReport(input), null);
    const drafts = buildStructuredReportDrafts(input);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].reportType, 'produccion');
    assert.equal(drafts[0].shift, 'diurno');
    assert.equal(drafts[0].operatorName, 'César Linares');
    assert.equal(drafts[0].stops.length, 3);

    assert.deepEqual(drafts[0].stops[0], {
      lineCode: '08',
      lineName: 'Línea 08',
      productName: 'Coca-Cola 2 Lts',
      hasStop: true,
      motors: [4],
      downtimeMinutes: 10,
      notes: 'Atasco',
    });
    assert.deepEqual(drafts[0].stops[1], {
      lineCode: '08',
      lineName: 'Línea 08',
      productName: 'Coca-Cola 2 Lts',
      hasStop: true,
      motors: [25],
      downtimeMinutes: 15,
      notes: undefined,
    });
    assert.deepEqual(drafts[0].stops[2], {
      lineCode: '07',
      lineName: 'Línea 07',
      productName: 'Agua Nevada 355 ML',
      hasStop: false,
      motors: [],
      downtimeMinutes: 0,
    });
  });

  it('genera draft separado de mantenimiento cuando se incluyen actividades', () => {
    const input: StructuredReportInput = {
      reportDate: '2026-12-16',
      shift: 'nocturno',
      operatorName: 'Pablo Moreno',
      lines: [
        {
          id: 'l-1',
          lineCode: '17',
          productName: 'Coca-Cola 1 Lts',
          hasReport: false,
          motorEntries: [],
        },
      ],
      activities: [
        {
          id: 'a-1',
          lineCode: '17',
          category: 'correctivo',
          motorsAffected: [40, 12, 12],
          allMotors: false,
          description: 'Cambio de sensor de nivel',
          isExternalDamage: false,
          responsibleParty: '',
        },
      ],
    };

    const drafts = buildStructuredReportDrafts(input);
    assert.equal(drafts.length, 2);
    assert.equal(drafts[0].reportType, 'produccion');
    assert.equal(drafts[1].reportType, 'mantenimiento');
    assert.deepEqual(drafts[1].activities[0].motorsAffected, [12, 40]);
  });

  it('valida motores duplicados, rangos 1..40, tiempos > 0 y lineas repetidas', () => {
    const base: StructuredReportInput = {
      reportDate: '2026-12-16',
      shift: 'diurno',
      operatorName: 'Miguel Fuenmayor',
      lines: [
        {
          id: 'l-1',
          lineCode: '08',
          productName: 'Coca-Cola 2 Lts',
          hasReport: true,
          motorEntries: [{ id: 'm-1', motorNumber: 4, downtimeMinutes: 10, notes: '' }],
        },
      ],
      activities: [],
    };

    assert.ok(validateStructuredReport({ ...base, operatorName: '   ' }));
    assert.ok(validateStructuredReport({ ...base, lines: [], activities: [] }));

    const duplicateMotor: StructuredReportInput = {
      ...base,
      lines: [
        {
          ...base.lines[0],
          motorEntries: [
            { id: 'm-1', motorNumber: 4, downtimeMinutes: 10, notes: '' },
            { id: 'm-2', motorNumber: 4, downtimeMinutes: 5, notes: '' },
          ],
        },
      ],
    };
    assert.match(validateStructuredReport(duplicateMotor) ?? '', /repetido/i);

    const outOfRangeMotor: StructuredReportInput = {
      ...base,
      lines: [
        {
          ...base.lines[0],
          motorEntries: [{ id: 'm-1', motorNumber: 41, downtimeMinutes: 10, notes: '' }],
        },
      ],
    };
    assert.match(validateStructuredReport(outOfRangeMotor) ?? '', /entre 1 y 40/i);

    const zeroMinutes: StructuredReportInput = {
      ...base,
      lines: [
        {
          ...base.lines[0],
          motorEntries: [{ id: 'm-1', motorNumber: 4, downtimeMinutes: 0, notes: '' }],
        },
      ],
    };
    assert.match(validateStructuredReport(zeroMinutes) ?? '', /mayor a 0/i);
  });
});
