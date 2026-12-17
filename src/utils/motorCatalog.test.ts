import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeMotorPredictiveHealth,
  createDefaultSpeedProfiles,
  sortMotorSpeeds,
  validateMotorForm,
  type SaveLineMotorInput,
} from './motorCatalog.ts';

function buildValidMotorInput(): SaveLineMotorInput {
  return {
    lineId: 'line-08',
    motorNumber: 4,
    name: 'Motor Principal Transportador',
    positionLabel: 'Zona de Entrada',
    manufacturer: 'SEW-Eurodrive',
    model: 'DRE100M4',
    motorType: 'motorreductor',
    powerKw: 2.2,
    powerHp: 3,
    voltageV: 440,
    ratedCurrentA: 4.5,
    nominalRpm: 1750,
    frequencyHz: 60,
    driveType: 'vfd',
    criticality: 'alta',
    isActive: true,
    speeds: createDefaultSpeedProfiles('2_speeds', 1750, 60),
  };
}

describe('motorCatalog', () => {
  it('genera perfiles por defecto de 2 y 3 velocidades correctamente', () => {
    const twoSpeeds = createDefaultSpeedProfiles('2_speeds', 1800, 60);
    assert.equal(twoSpeeds.length, 2);
    assert.deepEqual(
      twoSpeeds.map((s) => s.speedTier),
      ['baja', 'alta'],
    );
    assert.equal(twoSpeeds.filter((s) => s.isDefault).length, 1);

    const threeSpeeds = createDefaultSpeedProfiles('3_speeds', 1800, 60);
    assert.equal(threeSpeeds.length, 3);
    assert.deepEqual(
      threeSpeeds.map((s) => s.speedTier),
      ['baja', 'media', 'alta'],
    );
    assert.equal(threeSpeeds.filter((s) => s.isDefault).length, 1);
  });

  it('ordena velocidades en secuencia baja -> media -> alta', () => {
    const sorted = sortMotorSpeeds([
      { speedTier: 'alta', sortOrder: 3 },
      { speedTier: 'baja', sortOrder: 1 },
      { speedTier: 'media', sortOrder: 2 },
    ]);
    assert.deepEqual(
      sorted.map((s) => s.speedTier),
      ['baja', 'media', 'alta'],
    );
  });

  it('valida correctamente un motor válido y advierte si corriente esperada supera >15% nominal', () => {
    const input = buildValidMotorInput();
    const ok = validateMotorForm(input);
    assert.equal(ok.valid, true);
    assert.equal(ok.errors.length, 0);
    assert.equal(ok.warnings.length, 0);

    input.speeds[1].expectedCurrentA = 6.0; // > 4.5 * 1.15
    const withWarning = validateMotorForm(input);
    assert.equal(withWarning.valid, true);
    assert.equal(withWarning.warnings.length, 1);
  });

  it('rechaza número de motor fuera de rango, velocidades duplicadas o sin velocidad por defecto', () => {
    const invalid = buildValidMotorInput();
    invalid.motorNumber = 0;
    invalid.name = '   ';
    invalid.speeds[0].isDefault = false;
    invalid.speeds[1].isDefault = false;
    invalid.speeds.push({
      speedTier: 'baja',
      label: 'Baja Duplicada',
      isDefault: false,
      sortOrder: 3,
    });

    const res = validateMotorForm(invalid);
    assert.equal(res.valid, false);
    assert.ok(res.errors.length >= 4);
  });

  it('calcula riesgo predictivo y completitud técnica cruzando con métricas de paradas', () => {
    const health = computeMotorPredictiveHealth(
      {
        lineCode: '08',
        motorNumber: 4,
        criticality: 'alta',
        manufacturer: 'SEW-Eurodrive',
        powerKw: 2.2,
        voltageV: 440,
        ratedCurrentA: 4.5,
        nominalRpm: 1750,
        speeds: [
          {
            id: 'sp-1',
            motorId: 'm-1',
            speedTier: 'baja',
            label: 'Baja',
            isDefault: false,
            sortOrder: 1,
          },
          {
            id: 'sp-2',
            motorId: 'm-1',
            speedTier: 'alta',
            label: 'Alta',
            isDefault: true,
            sortOrder: 2,
          },
        ],
      },
      [
        {
          lineCode: '08',
          lineName: 'Línea 08',
          motorNumber: 4,
          stopCount: 2,
          totalMinutes: 18,
        },
      ],
    );

    assert.equal(health.stopCount, 2);
    assert.equal(health.totalMinutes, 18);
    assert.equal(health.riskLevel, 'critico');
    assert.equal(health.technicalCompletenessPct, 100);
  });
});
