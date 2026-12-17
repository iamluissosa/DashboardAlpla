import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildOperationalAlerts } from './operationalAlerts.ts';
import { buildMaintenanceActivitiesCsv, buildProductionStopsCsv } from './csvExport.ts';

describe('operationalAlerts y csvExport', () => {
  it('detecta motores reincidentes, paradas prolongadas y daños externos', () => {
    const alerts = buildOperationalAlerts(
      [
        {
          id: 'r1',
          reportDate: '2026-12-16',
          shift: 'diurno',
          reportType: 'produccion',
          operatorName: 'César Linares',
          createdAt: '2026-12-16T12:00:00Z',
          stops: [
            {
              id: 's1',
              reportId: 'r1',
              lineCode: '08',
              lineName: 'Línea 08',
              productName: 'Coca-Cola 2 Lts',
              hasStop: true,
              motors: [4],
              downtimeMinutes: 35,
              rootCause: 'Sobrecarga térmica',
            },
          ],
          activities: [
            {
              id: 'a1',
              reportId: 'r1',
              lineCode: '07',
              lineName: 'Línea 07',
              category: 'dano_externo',
              description: 'Sensor roto',
              motorsAffected: [],
              allMotors: false,
              isExternalDamage: true,
              responsibleParty: 'FEMSA',
            },
          ],
        },
      ],
      [
        {
          lineCode: '08',
          lineName: 'Línea 08',
          motorNumber: 4,
          stopCount: 3,
          totalMinutes: 50,
        },
      ],
    );

    assert.equal(alerts.length, 3);
    assert.equal(alerts[0].severity, 'critica');
    assert.equal(alerts[0].targetModule, 'motores');
  });

  it('genera CSV UTF-8 con BOM y escape de comas para paradas y mantenimiento', () => {
    const prodCsv = buildProductionStopsCsv([
      {
        id: 'r1',
        reportDate: '2026-12-16',
        shift: 'diurno',
        reportType: 'produccion',
        operatorName: 'César Linares',
        createdAt: '2026-12-16T12:00:00Z',
        stops: [
          {
            id: 's1',
            reportId: 'r1',
            lineCode: '08',
            lineName: 'Línea 08',
            productName: 'Coca-Cola 2 Lts',
            hasStop: true,
            motors: [4, 10],
            downtimeMinutes: 15,
            stopCategory: 'electrica',
            speedTierAtStop: 'alta',
            rootCause: 'Falla en variador, revisar',
          },
        ],
        activities: [],
      },
    ]);

    assert.ok(prodCsv.startsWith('\uFEFFFecha,Turno,Operador'));
    assert.ok(prodCsv.includes('"Falla en variador, revisar"'));
    assert.ok(prodCsv.includes('M04 M10'));

    const mntCsv = buildMaintenanceActivitiesCsv([
      {
        id: 'r2',
        reportDate: '2026-12-16',
        shift: 'nocturno',
        reportType: 'mantenimiento',
        operatorName: 'Pablo Moreno',
        createdAt: '2026-12-16T22:00:00Z',
        stops: [],
        activities: [
          {
            id: 'a1',
            reportId: 'r2',
            lineCode: '07',
            lineName: 'Línea 07',
            category: 'preventivo',
            description: 'Ajuste de velocidades',
            motorsAffected: [],
            allMotors: true,
            isExternalDamage: false,
          },
        ],
      },
    ]);

    assert.ok(mntCsv.startsWith('\uFEFFFecha,Turno,Responsable'));
    assert.ok(mntCsv.includes('Todos'));
  });
});
