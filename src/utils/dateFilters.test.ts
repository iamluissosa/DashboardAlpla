import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDateFilterOptions,
  getIsoWeekInfo,
  getPeriodKey,
  matchesDateFilter,
} from './dateFilters.ts';

describe('dateFilters', () => {
  const sampleDates = [
    '2025-12-31',
    '2026-01-01',
    '2026-11-16',
    '2026-11-23',
    '2026-11-24',
    '2026-11-29',
  ];

  it('calcula correctamente la semana ISO incluyendo cambio de año', () => {
    const info2025End = getIsoWeekInfo('2025-12-31');
    assert.ok(info2025End);
    assert.equal(info2025End.key, '2026-W01');

    const infoNov24 = getIsoWeekInfo('2026-11-24');
    assert.ok(infoNov24);
    assert.equal(infoNov24.key, '2026-W48');
    assert.equal(infoNov24.startLabel, '23 nov');
    assert.equal(infoNov24.endLabel, '29 nov');
  });

  it('genera claves de período por día, semana, mes y año', () => {
    assert.equal(getPeriodKey('2026-11-24', 'day'), '2026-11-24');
    assert.equal(getPeriodKey('2026-11-24', 'week'), '2026-W48');
    assert.equal(getPeriodKey('2026-11-24', 'month'), '2026-11');
    assert.equal(getPeriodKey('2026-11-24', 'year'), '2026');
  });

  it('construye opciones únicas ordenadas de más reciente a más antigua', () => {
    const dayOpts = buildDateFilterOptions(sampleDates, 'day');
    assert.equal(dayOpts.length, 6);
    assert.equal(dayOpts[0].value, '2026-11-29');

    const weekOpts = buildDateFilterOptions(sampleDates, 'week');
    assert.deepEqual(
      weekOpts.map((o) => o.value),
      ['2026-W48', '2026-W47', '2026-W01'],
    );

    const monthOpts = buildDateFilterOptions(sampleDates, 'month');
    assert.deepEqual(
      monthOpts.map((o) => o.value),
      ['2026-11', '2026-01', '2025-12'],
    );
    assert.equal(monthOpts[0].label, 'Noviembre 2026');

    const yearOpts = buildDateFilterOptions(sampleDates, 'year');
    assert.deepEqual(
      yearOpts.map((o) => o.value),
      ['2026', '2025'],
    );
  });

  it('filtra fechas correctamente según el modo seleccionado', () => {
    assert.equal(matchesDateFilter('2026-11-24', 'all', 'all'), true);
    assert.equal(matchesDateFilter('2026-11-24', 'day', '2026-11-24'), true);
    assert.equal(matchesDateFilter('2026-11-23', 'day', '2026-11-24'), false);

    assert.equal(matchesDateFilter('2026-11-23', 'week', '2026-W48'), true);
    assert.equal(matchesDateFilter('2026-11-29', 'week', '2026-W48'), true);
    assert.equal(matchesDateFilter('2026-11-16', 'week', '2026-W48'), false);

    assert.equal(matchesDateFilter('2026-11-16', 'month', '2026-11'), true);
    assert.equal(matchesDateFilter('2026-01-01', 'month', '2026-11'), false);

    assert.equal(matchesDateFilter('2026-01-01', 'year', '2026'), true);
    assert.equal(matchesDateFilter('2025-12-31', 'year', '2026'), false);
  });
});
