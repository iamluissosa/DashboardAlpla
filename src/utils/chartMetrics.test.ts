import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DailyReport, OperatorProfile } from '../types/alpla.ts';
import {
  buildDailyTrendMetrics,
  buildGroupDowntimeMetrics,
  buildLineShiftMetrics,
  buildMaintenanceCategoryMetrics,
  buildOperationalSummary,
  buildOperatorMetrics,
  buildProductDowntimeMetrics,
  computeIndustrialKpis,
} from './chartMetrics.ts';

const MOCK_REPORTS: DailyReport[] = [
  {
    id: 'r1',
    reportDate: '2026-11-24',
    shift: 'diurno',
    reportType: 'produccion',
    operatorName: 'Operador A',
    createdAt: '2026-11-24T12:00:00Z',
    stops: [
      {
        id: 's1',
        reportId: 'r1',
        lineCode: '07',
        lineName: 'Línea 07',
        productName: 'Agua Nevada',
        hasStop: true,
        motors: [3, 5],
        downtimeMinutes: 45,
      },
      {
        id: 's2',
        reportId: 'r1',
        lineCode: '08',
        lineName: 'Línea 08',
        productName: 'Coca-Cola 2L',
        hasStop: false,
        motors: [],
        downtimeMinutes: 0,
      },
    ],
    activities: [],
  },
  {
    id: 'r2',
    reportDate: '2026-11-25',
    shift: 'nocturno',
    reportType: 'produccion',
    operatorName: 'Operador B',
    createdAt: '2026-11-25T23:00:00Z',
    stops: [
      {
        id: 's3',
        reportId: 'r2',
        lineCode: '07',
        lineName: 'Línea 07',
        productName: 'Agua Nevada',
        hasStop: true,
        motors: [3],
        downtimeMinutes: 15,
      },
    ],
    activities: [],
  },
  {
    id: 'r3',
    reportDate: '2026-11-25',
    shift: 'diurno',
    reportType: 'mantenimiento',
    operatorName: 'Técnico C',
    createdAt: '2026-11-25T14:00:00Z',
    stops: [],
    activities: [
      {
        id: 'a1',
        reportId: 'r3',
        lineCode: '07',
        lineName: 'Línea 07',
        category: 'preventivo',
        description: 'Lubricación de cadena',
        motorsAffected: [3],
        allMotors: false,
        isExternalDamage: false,
      },
      {
        id: 'a2',
        reportId: 'r3',
        lineCode: '08',
        lineName: 'Línea 08',
        category: 'dano_externo',
        description: 'Sensor dañado',
        motorsAffected: [],
        allMotors: false,
        isExternalDamage: true,
      },
    ],
  },
];

describe('chartMetrics', () => {
  it('calcula tendencia diaria ordenada cronológicamente', () => {
    const trend = buildDailyTrendMetrics(MOCK_REPORTS);
    assert.equal(trend.length, 2);
    assert.equal(trend[0].date, '2026-11-24');
    assert.equal(trend[0].totalMinutes, 45);
    assert.equal(trend[0].stopEvents, 1);
    assert.equal(trend[0].cleanShifts, 1);

    assert.equal(trend[1].date, '2026-11-25');
    assert.equal(trend[1].totalMinutes, 15);
  });

  it('agrupa minutos por línea y turno', () => {
    const lines = buildLineShiftMetrics(MOCK_REPORTS);
    assert.equal(lines.length, 2);
    assert.equal(lines[0].lineCode, '07');
    assert.equal(lines[0].diurnoMin, 45);
    assert.equal(lines[0].nocturnoMin, 15);
    assert.equal(lines[0].totalMin, 60);
    assert.equal(lines[0].stopCount, 2);
  });

  it('calcula continuidad operativa y porcentaje por turno', () => {
    const summary = buildOperationalSummary(MOCK_REPORTS);
    assert.equal(summary.totalLineShifts, 3);
    assert.equal(summary.cleanLineShifts, 1);
    assert.equal(summary.stopLineShifts, 2);
    assert.equal(summary.continuityRate, 33);
    assert.equal(summary.totalMinutes, 60);
    assert.equal(summary.shiftShares[0].minutes, 45);
    assert.equal(summary.shiftShares[0].percentage, 75);
  });

  it('agrupa actividades de mantenimiento por categoría', () => {
    const cats = buildMaintenanceCategoryMetrics(MOCK_REPORTS);
    assert.equal(cats.length, 2);
    assert.equal(cats[0].count, 1);
    assert.equal(cats[0].percentage, 50);
  });

  it('calcula desempeño por turno y motores afectados por operador', () => {
    const extendedReports: DailyReport[] = [
      ...MOCK_REPORTS,
      {
        id: 'r4',
        reportDate: '2026-11-26',
        shift: 'nocturno',
        reportType: 'produccion',
        operatorName: 'Operador A',
        createdAt: '2026-11-26T23:00:00Z',
        stops: [
          {
            id: 's4',
            reportId: 'r4',
            lineCode: '07',
            lineName: 'Línea 07',
            productName: 'Agua Nevada',
            hasStop: true,
            motors: [3, 8],
            downtimeMinutes: 20,
          },
          {
            id: 's5',
            reportId: 'r4',
            lineCode: '17',
            lineName: 'Línea 17',
            productName: 'Coca-Cola 1L',
            hasStop: false,
            motors: [],
            downtimeMinutes: 0,
          },
        ],
        activities: [],
      },
    ];

    const operators = buildOperatorMetrics(extendedReports);
    // Ignora reportes de mantenimiento (Técnico C) y ordena por minutos totales desc
    assert.equal(operators.length, 2);
    assert.equal(operators[0].operatorName, 'Operador A');
    assert.equal(operators[0].totalReports, 2);
    assert.equal(operators[0].totalLineShifts, 4);
    assert.equal(operators[0].cleanLineShifts, 2);
    assert.equal(operators[0].stopLineShifts, 2);
    assert.equal(operators[0].continuityRate, 50);
    assert.equal(operators[0].totalMinutes, 65);

    const diurno = operators[0].shifts.find((s) => s.shift === 'diurno');
    const nocturno = operators[0].shifts.find((s) => s.shift === 'nocturno');
    assert.equal(diurno?.downtimeMinutes, 45);
    assert.equal(diurno?.continuityRate, 50);
    assert.equal(nocturno?.downtimeMinutes, 20);
    assert.equal(nocturno?.continuityRate, 50);

    // Motor 3 de Línea 07 tuvo 2 paradas (45 + 20 = 65 min)
    assert.equal(operators[0].topMotors[0].motorNumber, 3);
    assert.equal(operators[0].topMotors[0].lineCode, '07');
    assert.equal(operators[0].topMotors[0].stopCount, 2);
    assert.equal(operators[0].topMotors[0].totalMinutes, 65);

    assert.equal(operators[1].operatorName, 'Operador B');
    assert.equal(operators[1].totalMinutes, 15);
  });

  it('agrupa paradas y minutos por grupo de trabajo incluyendo grupos sin incidentes', () => {
    const mockOperators: OperatorProfile[] = [
      {
        id: 'op-a',
        fullName: 'Operador A',
        role: 'operador',
        roleLabel: 'Operador',
        workGroup: 'Grupo A',
        shiftSchedule: '6am-6pm',
        rotationPattern: '4to grupo',
        isActive: true,
      },
      {
        id: 'op-b',
        fullName: 'operador b',
        role: 'operador',
        roleLabel: 'Operador',
        workGroup: 'Grupo B',
        shiftSchedule: '6am-6pm',
        rotationPattern: '4to grupo',
        isActive: true,
      },
      {
        id: 'op-c',
        fullName: 'Operador C',
        role: 'operador',
        roleLabel: 'Operador',
        workGroup: 'Grupo C',
        shiftSchedule: '6am-6pm',
        rotationPattern: '4to grupo',
        isActive: true,
      },
    ];

    const groups = buildGroupDowntimeMetrics(MOCK_REPORTS, mockOperators);
    assert.equal(groups.length, 3);
    assert.equal(groups[0].groupName, 'Grupo A');
    assert.equal(groups[0].totalMinutes, 45);
    assert.equal(groups[0].stopCount, 1);
    assert.equal(groups[0].continuityRate, 50);

    assert.equal(groups[1].groupName, 'Grupo B');
    assert.equal(groups[1].totalMinutes, 15);
    assert.equal(groups[1].stopCount, 1);
    assert.equal(groups[1].continuityRate, 0);

    assert.equal(groups[2].groupName, 'Grupo C');
    assert.equal(groups[2].totalMinutes, 0);
    assert.equal(groups[2].stopCount, 0);
  });

  it('agrupa paradas y minutos por producto', () => {
    const products = buildProductDowntimeMetrics(MOCK_REPORTS);
    assert.equal(products.length, 2);
    assert.equal(products[0].productName, 'Agua Nevada');
    assert.equal(products[0].totalMinutes, 60);
    assert.equal(products[0].stopCount, 2);
    assert.equal(products[0].continuityRate, 0);
    assert.deepEqual(products[0].lineNames, ['Línea 07']);

    assert.equal(products[1].productName, 'Coca-Cola 2L');
    assert.equal(products[1].totalMinutes, 0);
    assert.equal(products[1].stopCount, 0);
    assert.equal(products[1].continuityRate, 100);
  });

  it('agrupa multiples motores de la misma linea como una sola linea-turno', () => {
    const multiMotorReport: DailyReport[] = [
      {
        id: 'r-multi',
        reportDate: '2026-12-16',
        shift: 'diurno',
        reportType: 'produccion',
        operatorName: 'Operador A',
        createdAt: '2026-12-16T12:00:00Z',
        stops: [
          {
            id: 'sm-1',
            reportId: 'r-multi',
            lineCode: '08',
            lineName: 'Línea 08',
            productName: 'Coca-Cola 2 Lts',
            hasStop: true,
            motors: [4],
            downtimeMinutes: 10,
          },
          {
            id: 'sm-2',
            reportId: 'r-multi',
            lineCode: '08',
            lineName: 'Línea 08',
            productName: 'Coca-Cola 2 Lts',
            hasStop: true,
            motors: [15],
            downtimeMinutes: 20,
          },
          {
            id: 'sm-3',
            reportId: 'r-multi',
            lineCode: '07',
            lineName: 'Línea 07',
            productName: 'Agua Nevada 355 ML',
            hasStop: false,
            motors: [],
            downtimeMinutes: 0,
          },
        ],
        activities: [],
      },
    ];

    const summary = buildOperationalSummary(multiMotorReport);
    assert.equal(summary.totalLineShifts, 2);
    assert.equal(summary.stopLineShifts, 1);
    assert.equal(summary.cleanLineShifts, 1);
    assert.equal(summary.continuityRate, 50);
    assert.equal(summary.totalMinutes, 30);

    const ops = buildOperatorMetrics(multiMotorReport);
    assert.equal(ops[0].totalLineShifts, 2);
    assert.equal(ops[0].totalMinutes, 30);
    assert.equal(ops[0].topMotors.length, 2);
    assert.equal(ops[0].topMotors[0].motorNumber, 15);
    assert.equal(ops[0].topMotors[0].totalMinutes, 20);
    assert.equal(ops[0].topMotors[1].motorNumber, 4);
    assert.equal(ops[0].topMotors[1].totalMinutes, 10);
  });

  it('calcula KPIs industriales (Disponibilidad, MTTR, MTBF, Pareto y Velocidad)', () => {
    const kpis = computeIndustrialKpis([
      {
        id: 'rep-ind-1',
        reportDate: '2026-12-16',
        shift: 'diurno',
        reportType: 'produccion',
        operatorName: 'César Linares',
        createdAt: '2026-12-16T12:00:00Z',
        shiftDurationMinutes: 720,
        stops: [
          {
            id: 's1',
            reportId: 'rep-ind-1',
            lineCode: '08',
            lineName: 'Línea 08',
            productName: 'Coca-Cola 2 Lts',
            hasStop: true,
            motors: [4],
            downtimeMinutes: 30,
            stopCategory: 'electrica',
            speedTierAtStop: 'alta',
          },
          {
            id: 's2',
            reportId: 'rep-ind-1',
            lineCode: '07',
            lineName: 'Línea 07',
            productName: 'Agua Nevada 355 ML',
            hasStop: false,
            motors: [],
            downtimeMinutes: 0,
          },
        ],
        activities: [],
      },
    ]);

    assert.equal(kpis.scheduledMinutes, 1440);
    assert.equal(kpis.downtimeMinutes, 30);
    assert.equal(kpis.operatingMinutes, 1410);
    assert.equal(kpis.availabilityPct, 97.9);
    assert.equal(kpis.mttrMinutes, 30);
    assert.equal(kpis.mtbfMinutes, 1410);
    assert.equal(kpis.paretoByCategory[0].category, 'electrica');
    assert.equal(kpis.paretoByCategory[0].sharePct, 100);
    assert.equal(kpis.stopsBySpeedTier[0].speedTier, 'alta');
  });
});
