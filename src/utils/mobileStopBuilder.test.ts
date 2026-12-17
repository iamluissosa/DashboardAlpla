import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildMobileStopDraft,
  createMobileStopItem,
  inferDefaultShift,
  validateMobileStopDraft,
} from './mobileStopBuilder.ts';

describe('mobileStopBuilder', () => {
  it('infiere correctamente el turno según la hora del dispositivo', () => {
    assert.equal(inferDefaultShift(new Date('2026-12-17T08:30:00')), 'diurno');
    assert.equal(inferDefaultShift(new Date('2026-12-17T16:15:00')), 'vespertino');
    assert.equal(inferDefaultShift(new Date('2026-12-17T23:45:00')), 'nocturno');
    assert.equal(inferDefaultShift(new Date('2026-12-17T03:10:00')), 'nocturno');
  });

  it('valida campos obligatorios en captura móvil', () => {
    const baseItem = createMobileStopItem('08');
    baseItem.productName = 'Coca-Cola 2 Lts';

    assert.match(
      validateMobileStopDraft({
        reportDate: '2026-12-17',
        shift: 'diurno',
        operatorName: '',
        items: [baseItem],
      }) ?? '',
      /operador/i,
    );

    assert.match(
      validateMobileStopDraft({
        reportDate: '2026-12-17',
        shift: 'diurno',
        operatorName: 'César Linares',
        items: [baseItem],
      }) ?? '',
      /motor/i,
    );

    baseItem.motors = [4, 10];
    assert.match(
      validateMobileStopDraft({
        reportDate: '2026-12-17',
        shift: 'diurno',
        operatorName: 'César Linares',
        items: [baseItem],
      }) ?? '',
      /minutos/i,
    );
  });

  it('construye un ParsedReportDraft válido con categoría, causa raíz y sin reporte', () => {
    const stopItem = createMobileStopItem('08');
    stopItem.productName = 'Coca-Cola 2 Lts';
    stopItem.hasStop = true;
    stopItem.motors = [10, 4];
    stopItem.downtimeMinutes = 15;
    stopItem.stopCategory = 'electrica';
    stopItem.rootCause = 'Falla en variador';
    stopItem.notes = 'Reinicio de drive';

    const cleanItem = createMobileStopItem('07');
    cleanItem.productName = 'Agua Nevada 355 ML';
    cleanItem.hasStop = false;

    const draft = buildMobileStopDraft({
      reportDate: '2026-12-17',
      shift: 'diurno',
      operatorName: 'César Linares',
      items: [stopItem, cleanItem],
    });

    assert.equal(draft.reportType, 'produccion');
    assert.equal(draft.stops.length, 2);
    assert.deepEqual(draft.stops[0].motors, [4, 10]);
    assert.equal(draft.stops[0].downtimeMinutes, 15);
    assert.equal(draft.stops[0].stopCategory, 'electrica');
    assert.equal(draft.stops[0].rootCause, 'Falla en variador');
    assert.equal(draft.stops[1].hasStop, false);
    assert.equal(draft.stops[1].downtimeMinutes, 0);
  });
});
