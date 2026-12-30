import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { KpiTarget } from '../types/alpla.ts';
import {
  DEFAULT_KPI_TARGETS,
  evaluateKpiTarget,
  formatKpiRule,
  resolveKpiTarget,
  validateKpiTarget,
} from './kpiTargets.ts';

describe('kpiTargets', () => {
  const sampleTargets: KpiTarget[] = [
    {
      id: 'g',
      metricKey: 'downtimeMinutes',
      operator: 'lt',
      targetValue: 10,
      label: 'Global < 10',
      isActive: true,
    },
    {
      id: 's',
      metricKey: 'downtimeMinutes',
      shift: 'nocturno',
      operator: 'lt',
      targetValue: 12,
      label: 'Nocturno < 12',
      isActive: true,
    },
    {
      id: 'l',
      metricKey: 'downtimeMinutes',
      lineCode: 'L08',
      operator: 'lt',
      targetValue: 8,
      label: 'L08 < 8',
      isActive: true,
    },
    {
      id: 'ls',
      metricKey: 'downtimeMinutes',
      lineCode: 'L08',
      shift: 'nocturno',
      operator: 'lte',
      targetValue: 6,
      label: 'L08 Nocturno <= 6',
      isActive: true,
    },
    {
      id: 'inactive',
      metricKey: 'downtimeMinutes',
      lineCode: 'L01',
      operator: 'lt',
      targetValue: 2,
      label: 'Inactiva',
      isActive: false,
    },
  ];

  it('resuelve por precedencia: línea+turno > línea > turno > global', () => {
    assert.equal(resolveKpiTarget(sampleTargets, 'downtimeMinutes', { lineCode: 'L08', shift: 'nocturno' })?.id, 'ls');
    assert.equal(resolveKpiTarget(sampleTargets, 'downtimeMinutes', { lineCode: 'L08', shift: 'diurno' })?.id, 'l');
    assert.equal(resolveKpiTarget(sampleTargets, 'downtimeMinutes', { lineCode: 'L02', shift: 'nocturno' })?.id, 's');
    assert.equal(resolveKpiTarget(sampleTargets, 'downtimeMinutes', { lineCode: 'L02', shift: 'diurno' })?.id, 'g');
    assert.equal(resolveKpiTarget(sampleTargets, 'downtimeMinutes', { lineCode: 'L01' })?.id, 'g');
  });

  it('evalúa correctamente los operadores lt, lte, gt, gte', () => {
    assert.equal(evaluateKpiTarget(9, { operator: 'lt', targetValue: 10 }), true);
    assert.equal(evaluateKpiTarget(10, { operator: 'lt', targetValue: 10 }), false);
    assert.equal(evaluateKpiTarget(10, { operator: 'lte', targetValue: 10 }), true);
    assert.equal(evaluateKpiTarget(98, { operator: 'gte', targetValue: 98 }), true);
    assert.equal(evaluateKpiTarget(97.9, { operator: 'gte', targetValue: 98 }), false);
    assert.equal(evaluateKpiTarget(10, { operator: 'gt', targetValue: 10 }), false);
  });

  it('valida etiquetas, rangos negativos y porcentajes > 100', () => {
    assert.equal(validateKpiTarget({ metricKey: 'downtimeMinutes', label: 'Meta', targetValue: 10 }), null);
    assert.ok(validateKpiTarget({ metricKey: 'downtimeMinutes', label: '  ', targetValue: 10 }));
    assert.ok(validateKpiTarget({ metricKey: 'downtimeMinutes', label: 'Meta', targetValue: -1 }));
    assert.ok(validateKpiTarget({ metricKey: 'availabilityPct', label: 'Disp', targetValue: 105 }));
  });

  it('formatea reglas KPI e incluye metas por defecto', () => {
    assert.equal(formatKpiRule(DEFAULT_KPI_TARGETS[0]), '< 10 min');
    assert.equal(formatKpiRule(DEFAULT_KPI_TARGETS[1]), '≥ 98%');
  });
});
