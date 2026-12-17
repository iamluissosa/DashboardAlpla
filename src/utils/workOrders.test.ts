import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  advanceDateByFrequency,
  computePreventiveDueStatus,
  computeWorkOrderSummary,
  generateWorkOrderCode,
  validateWorkOrderInput,
} from './workOrders.ts';

describe('workOrders', () => {
  it('genera códigos correlativos OT-YYYY-NNNN sin colisiones', () => {
    const code = generateWorkOrderCode(
      [{ orderCode: 'OT-2026-0001' }, { orderCode: 'OT-2026-0007' }],
      '2026-12-16',
    );
    assert.equal(code, 'OT-2026-0008');
  });

  it('valida campos obligatorios y exige responsable en daños externos', () => {
    const invalid = validateWorkOrderInput({
      lineCode: '08',
      title: 'Reparar guarda',
      orderType: 'dano_externo',
      priority: 'alta',
      status: 'abierta',
      isExternalDamage: true,
      responsibleParty: '',
    });
    assert.equal(invalid.valid, false);
    assert.ok(invalid.errors.length >= 1);

    const ok = validateWorkOrderInput({
      lineCode: '08',
      title: 'Reparar guarda',
      orderType: 'dano_externo',
      priority: 'alta',
      status: 'abierta',
      isExternalDamage: true,
      responsibleParty: 'FEMSA (montacargas)',
    });
    assert.equal(ok.valid, true);
  });

  it('calcula resumen de órdenes abiertas, críticas y vencidas', () => {
    const summary = computeWorkOrderSummary(
      [
        {
          id: '1',
          orderCode: 'OT-2026-0001',
          lineCode: '08',
          lineName: 'Línea 08',
          title: 'Falla M-04',
          orderType: 'correctivo',
          priority: 'critica',
          status: 'abierta',
          dueDate: '2026-12-10',
          isExternalDamage: false,
          createdAt: '2026-12-09T10:00:00Z',
        },
        {
          id: '2',
          orderCode: 'OT-2026-0002',
          lineCode: '07',
          lineName: 'Línea 07',
          title: 'Ajuste M-17',
          orderType: 'preventivo',
          priority: 'media',
          status: 'verificada',
          dueDate: '2026-12-10',
          isExternalDamage: false,
          createdAt: '2026-12-09T10:00:00Z',
        },
      ],
      '2026-12-16',
    );

    assert.equal(summary.total, 2);
    assert.equal(summary.openCount, 1);
    assert.equal(summary.closedCount, 1);
    assert.equal(summary.criticalOpenCount, 1);
    assert.equal(summary.overdueCount, 1);
  });

  it('evalúa estado de vencimiento de preventivos y avanza la próxima fecha', () => {
    assert.equal(
      computePreventiveDueStatus({ nextDueDate: '2026-12-15' }, '2026-12-16'),
      'vencido',
    );
    assert.equal(
      computePreventiveDueStatus({ nextDueDate: '2026-12-20' }, '2026-12-16'),
      'proximo',
    );
    assert.equal(
      computePreventiveDueStatus({ nextDueDate: '2027-01-10' }, '2026-12-16'),
      'al_dia',
    );
    assert.equal(advanceDateByFrequency('2026-12-16', 30), '2027-01-15');
  });
});
