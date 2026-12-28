import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DailyReport } from '../types/alpla.ts';
import {
  buildComparisonDataset,
  classifyTrendDirection,
  computeEfficiencyScore,
  computeLinearSlope,
  extractComparisonOptions,
} from './comparisonMetrics.ts';

const MOCK_REPORTS: DailyReport[] = [
  {
    id: 'r1',
    reportDate: '2026-12-01',
    shift: 'diurno',
    reportType: 'produccion',
    operatorName: 'Ana Pérez',
    createdAt: '2026-12-01T12:00:00Z',
    shiftDurationMinutes: 720,
    stops: [
      {
        id: 's1',
        reportId: 'r1',
        lineCode: '07',
        lineName: 'Línea 07',
        productName: 'Agua 355ml',
        hasStop: true,
        motors: [4],
        downtimeMinutes: 60,
        stopCategory: 'mecanica',
        speedTierAtStop: 'alta',
      },
      {
        id: 's2',
        reportId: 'r1',
        lineCode: '08',
        lineName: 'Línea 08',
        productName: 'Coca 2L',
        hasStop: false,
        motors: [],
        downtimeMinutes: 0,
      },
    ],
    activities: [],
  },
  {
    id: 'r2',
    reportDate: '2026-12-02',
    shift: 'diurno',
    reportType: 'produccion',
    operatorName: 'Luis Gómez',
    createdAt: '2026-12-02T12:00:00Z',
    shiftDurationMinutes: 720,
    stops: [
      {
        id: 's3',
        reportId: 'r2',
        lineCode: '07',
        lineName: 'Línea 07',
        productName: 'Agua 355ml',
        hasStop: true,
        motors: [4],
        downtimeMinutes: 30,
        stopCategory: 'electrica',
        speedTierAtStop: 'media',
      },
      {
        id: 's4',
        reportId: 'r2',
        lineCode: '08',
        lineName: 'Línea 08',
        productName: 'Coca 2L',
        hasStop: false,
        motors: [],
        downtimeMinutes: 0,
      },
    ],
    activities: [],
  },
  {
    id: 'r3',
    reportDate: '2026-12-03',
    shift: 'nocturno',
    reportType: 'produccion',
    operatorName: 'Ana Pérez',
    createdAt: '2026-12-03T12:00:00Z',
    shiftDurationMinutes: 720,
    stops: [
      {
        id: 's5',
        reportId: 'r3',
        lineCode: '07',
        lineName: 'Línea 07',
        productName: 'Agua 355ml',
        hasStop: true,
        motors: [10],
        downtimeMinutes: 10,
        stopCategory: 'mecanica',
        speedTierAtStop: 'alta',
      },
    ],
    activities: [],
  },
];

describe('comparisonMetrics', () => {
  it('calcula pendiente lineal y dirección de tendencia correctamente', () => {
    const downSlope = computeLinearSlope([60, 30, 10]);
    assert.ok(downSlope < 0);
    assert.equal(classifyTrendDirection(downSlope, 33.3), 'improving');

    const upSlope = computeLinearSlope([10, 30, 60]);
    assert.ok(upSlope > 0);
    assert.equal(classifyTrendDirection(upSlope, 33.3), 'worsening');

    assert.equal(classifyTrendDirection(0.5, 20), 'stable');
    assert.equal(computeLinearSlope([40]), 0);
  });

  it('calcula score de eficiencia normalizado entre 0 y 100', () => {
    assert.equal(computeEfficiencyScore(100, 100, 0), 100);
    const mid = computeEfficiencyScore(90, 50, 60);
    assert.equal(mid, 70);
  });

  it('extrae opciones únicas por dimensión ordenadas por frecuencia', () => {
    const lineOpts = extractComparisonOptions(MOCK_REPORTS, 'line');
    assert.equal(lineOpts.length, 2);
    assert.equal(lineOpts[0].key, '07');
    assert.equal(lineOpts[0].count, 3);

    const opOpts = extractComparisonOptions(MOCK_REPORTS, 'operator');
    assert.equal(opOpts.length, 2);
  });

  it('compara líneas con métricas de eficiencia, tendencia y Pareto de categorías', () => {
    const ds = buildComparisonDataset(MOCK_REPORTS, {
      dimension: 'line',
      granularity: 'day',
      rangeA: { from: '2026-12-01', to: '2026-12-03' },
      selectedEntities: ['07', '08'],
      lineFilter: [],
      operatorFilter: [],
      productFilter: [],
      shifts: [],
    });

    assert.equal(ds.entities.length, 2);
    const line07 = ds.entities[0];
    const line08 = ds.entities[1];

    assert.equal(line07.downtimeMinutes, 100);
    assert.equal(line07.stopEvents, 3);
    assert.equal(line07.trendDirection, 'improving');
    assert.equal(line07.sampleSizeWarning, false);

    assert.equal(line08.downtimeMinutes, 0);
    assert.equal(line08.availabilityPct, 100);
    assert.equal(line08.sampleSizeWarning, true); // solo 2 líneas-turno

    assert.ok(ds.deltaAB !== null);
    assert.equal(ds.deltaAB.downtimeDeltaMin, 100);
    assert.equal(ds.categoryRows[0].category, 'mecanica');
    assert.equal(ds.categoryRows[0].totalMinutes, 70);
  });

  it('compara períodos A vs B alineando puntos relativos', () => {
    const ds = buildComparisonDataset(MOCK_REPORTS, {
      dimension: 'period',
      granularity: 'day',
      rangeA: { from: '2026-12-02', to: '2026-12-03' },
      rangeB: { from: '2026-12-01', to: '2026-12-01' },
      selectedEntities: [],
      lineFilter: [],
      operatorFilter: [],
      productFilter: [],
      shifts: [],
    });

    assert.equal(ds.entities.length, 2);
    assert.equal(ds.trendPoints.length, 2);
    assert.equal(ds.trendPoints[0].label, 'Día 1');
    assert.equal(ds.entities[0].downtimeMinutes, 40);
    assert.equal(ds.entities[1].downtimeMinutes, 60);
    assert.equal(ds.deltaAB?.downtimeDeltaMin, -20);
  });
});
