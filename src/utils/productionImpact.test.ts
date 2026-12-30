import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  ConveyorRecipe,
  DailyReport,
  ProductCatalogItem,
  ProductionLine,
} from '../types/alpla.ts';
import {
  computeLostBottles,
  computeProductionLossSummary,
  resolveTargetBph,
} from './productionImpact.ts';

const LINES: ProductionLine[] = [
  { id: 'line-08', code: '08', name: 'Línea 08', isActive: true, defaultBph: 10000 },
  { id: 'line-07', code: '07', name: 'Línea 07', isActive: true, defaultBph: 8000 },
];

const PRODUCTS: ProductCatalogItem[] = [
  {
    id: 'prod-coca-2l',
    name: 'Coca-Cola 2 Lts',
    isActive: true,
    lineIds: ['line-08'],
    defaultLineIds: ['line-08'],
    targetBphByLineId: { 'line-08': 12000 },
  },
  {
    id: 'prod-agua-355',
    name: 'Agua Nevada 355 ML',
    isActive: true,
    lineIds: ['line-07'],
    defaultLineIds: ['line-07'],
  },
];

const RECIPES: ConveyorRecipe[] = [
  {
    id: 'rec-08',
    lineId: 'line-08',
    lineCode: '08',
    lineName: 'Línea 08',
    productId: 'prod-coca-2l',
    productName: 'Coca-Cola 2 Lts',
    recipeDate: '2026-11-24',
    shift: 'diurno',
    effectivePeriod: '24/11/26',
    status: 'activa',
    motorCount: 32,
    targetBph: 15000,
    rows: [],
  },
];

describe('productionImpact', () => {
  it('aplica jerarquía BPH: receta > línea+producto > línea default', () => {
    const fromRecipe = resolveTargetBph({
      lineCode: '08',
      productName: 'Coca-Cola 2 Lts',
      reportDate: '2026-11-24',
      shift: 'diurno',
      lines: LINES,
      products: PRODUCTS,
      recipes: RECIPES,
    });
    assert.deepEqual(fromRecipe, { bph: 15000, source: 'receta' });

    const fromLineProduct = resolveTargetBph({
      lineCode: '08',
      productName: 'Coca-Cola 2 Lts',
      lines: LINES,
      products: PRODUCTS,
      recipes: [],
    });
    assert.deepEqual(fromLineProduct, { bph: 12000, source: 'linea_producto' });

    const fromLineDefault = resolveTargetBph({
      lineCode: '07',
      productName: 'Agua Nevada 355 ML',
      lines: LINES,
      products: PRODUCTS,
      recipes: [],
    });
    assert.deepEqual(fromLineDefault, { bph: 8000, source: 'linea_default' });
  });

  it('calcula botellas dejadas de producir correctamente', () => {
    assert.equal(computeLostBottles(15, 12000), 3000);
    assert.equal(computeLostBottles(10, 15000), 2500);
    assert.equal(computeLostBottles(10, undefined), 0);
  });

  it('incluye líneas con receta activa aunque no tengan paradas en el reporte', () => {
    const reports: DailyReport[] = [
      {
        id: 'rep-1',
        reportDate: '2026-11-24',
        shift: 'diurno',
        reportType: 'produccion',
        operatorName: 'Operador',
        createdAt: '2026-11-24T12:00:00Z',
        shiftDurationMinutes: 720,
        stops: [
          {
            id: 's1',
            reportId: 'rep-1',
            lineCode: '07',
            lineName: 'Línea 07',
            productName: 'Agua Nevada 355 ML',
            hasStop: true,
            motors: [17],
            downtimeMinutes: 6,
          },
        ],
        activities: [],
      },
    ];

    const summary = computeProductionLossSummary({
      reports,
      lines: LINES,
      products: PRODUCTS,
      recipes: RECIPES,
    });

    assert.equal(summary.totalLostBottles, 800);
    assert.equal(
      summary.byLine.some((l) => l.lineCode === '08' && l.hasRecipeForPeriod),
      true,
    );
  });
});
