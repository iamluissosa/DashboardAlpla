import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseDailyReportsText } from './reportParser.ts';

const SAMPLE_COMBINED_REPORT = `Buenos días producción 24/11/26

línea 08 Coca-Cola 2 lts 

parada motores 4,10,11

tiempo 10 minutos 

línea 17 Coca-Cola 1 lts 

sin reporte 

linea 07 agua nevada 355 ML

parada motores 17,19

tiempo 06 minutos 

operador cesar Linares 


En la noche 

línea 08 Coca-Cola 2 lts 

parada motores 06,9

tiempo 05 minutos 

línea 17 Coca-Cola 1 lts 

sin reporte 

línea fresh 500 ML

sin reporte 

línea 07 agua nevada 355 ML
parada motores 19,20

tiempo 05 minutos 

operador Luis Alfredi

Buenas tardes mantenimiento de hoy línea 07

se realizó cambio de guatas a todos los motores 

se realizó cambio de paral y guía de cuerpo en el tramo del motor 16 que fue dañado por los montacargas de femsa con las paletas de refresco 

se realizó limpieza al transportador en el tramo de los motores 01,02,03,

se realizó chequeo del funcionamiento de los sensores y se limpiaron los espejos 

se chequeo las velocidades de los motores y se ajustaron las mismas 

se chequeo el consumo de los motores`;

describe('parseDailyReportsText', () => {
  it('parsea correctamente turno mañana, noche y mantenimiento en un solo pegado', () => {
    const drafts = parseDailyReportsText(SAMPLE_COMBINED_REPORT, '2026-11-26');
    assert.equal(drafts.length, 3);

    // 1. Mañana
    const am = drafts[0];
    assert.equal(am.reportType, 'produccion');
    assert.equal(am.shift, 'diurno');
    assert.equal(am.reportDate, '2026-11-24');
    assert.equal(am.operatorName, 'Cesar Linares');
    assert.equal(am.stops.length, 3);
    assert.deepEqual(am.stops[0].motors, [4, 10, 11]);
    assert.equal(am.stops[0].downtimeMinutes, 10);
    assert.equal(am.stops[1].hasStop, false);
    assert.deepEqual(am.stops[2].motors, [17, 19]);
    assert.equal(am.stops[2].downtimeMinutes, 6);

    // 2. Noche
    const pm = drafts[1];
    assert.equal(pm.reportType, 'produccion');
    assert.equal(pm.shift, 'nocturno');
    assert.equal(pm.reportDate, '2026-11-24');
    assert.equal(pm.operatorName, 'Luis Alfredi');
    assert.equal(pm.stops.length, 4);
    assert.deepEqual(pm.stops[0].motors, [6, 9]);
    assert.equal(pm.stops[0].downtimeMinutes, 5);
    assert.equal(pm.stops[2].lineCode, 'fresh');
    assert.equal(pm.stops[2].hasStop, false);
    assert.deepEqual(pm.stops[3].motors, [19, 20]);

    // 3. Mantenimiento
    const mnt = drafts[2];
    assert.equal(mnt.reportType, 'mantenimiento');
    assert.equal(mnt.shift, 'vespertino');
    assert.equal(mnt.activities.length, 6);
    assert.equal(mnt.activities[1].isExternalDamage, true);
    assert.deepEqual(mnt.activities[1].motorsAffected, [16]);
    assert.equal(mnt.activities[1].responsibleParty, 'FEMSA (Montacargas)');
    assert.deepEqual(mnt.activities[2].motorsAffected, [1, 2, 3]);
  });

  it('ignora el timestamp de WhatsApp y extrae la fecha real del reporte (24/11/26)', () => {
    const whatsappText = `[25/11/26, 4:20:01\u202fp.\u202fm.] Guillermo Jimenez: Buenos días producción 24/11/26

línea 08 Coca-Cola 2 lts 
parada motores 4,10,11
tiempo 10 minutos 

línea 17 Coca-Cola 1 lts 
sin reporte 

linea 07 agua nevada 355 ML
parada motores 17,19
tiempo 06 minutos 

operador cesar Linares 

[25/11/26, 4:21:10\u202fp.\u202fm.] Guillermo Jimenez: En la noche 

línea 08 Coca-Cola 2 lts 
parada motores 06,9
tiempo 05 minutos 

línea 17 Coca-Cola 1 lts 
sin reporte 

línea fresh 500 ML
sin reporte 

línea 07 agua nevada 355 ML
parada motores 19,20
tiempo 05 minutos 

operador Luis Alfredi`;

    const drafts = parseDailyReportsText(whatsappText, '2026-11-26');
    assert.equal(drafts.length, 2);

    assert.equal(drafts[0].reportDate, '2026-11-24');
    assert.equal(drafts[0].shift, 'diurno');
    assert.equal(drafts[0].operatorName, 'Cesar Linares');

    assert.equal(drafts[1].reportDate, '2026-11-24');
    assert.equal(drafts[1].shift, 'nocturno');
    assert.equal(drafts[1].operatorName, 'Luis Alfredi');

    const totalMinutes = drafts
      .flatMap((d) => d.stops)
      .reduce((acc, s) => acc + s.downtimeMinutes, 0);
    assert.equal(totalMinutes, 26);
  });

  it('corrige fechas MM/DD/YY (ej. 04/20/26) y evita meses fuera de rango como 2026-20-04', () => {
    const usDateReport = `Buenos días producción 04/20/26
línea 08 Coca-Cola 2 lts
sin reporte
operador Cesar Linares`;

    const drafts = parseDailyReportsText(usDateReport, '2026-11-26');
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].reportDate, '2026-04-20');

    const invalidDateReport = `Buenos días producción 99/99/26
línea 08 Coca-Cola 2 lts
sin reporte`;
    const fallbackDrafts = parseDailyReportsText(invalidDateReport, '2026-11-26');
    assert.equal(fallbackDrafts[0].reportDate, '2026-11-26');
  });
});
