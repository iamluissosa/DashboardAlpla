import type {
  LineMotor,
  MotorCriticality,
  MotorDriveType,
  MotorMetric,
  MotorSpeedProfile,
  MotorSpeedTier,
  MotorType,
} from '../types/alpla';

export type SpeedPresetMode = '2_speeds' | '3_speeds';

export interface MotorSpeedInput {
  speedTier: MotorSpeedTier;
  label: string;
  rpm?: number;
  frequencyHz?: number;
  expectedCurrentA?: number;
  lineSpeedUnitsPerMin?: number;
  isDefault: boolean;
  sortOrder: number;
}

export interface SaveLineMotorInput {
  lineId: string;
  motorNumber: number;
  name: string;
  positionLabel?: string;
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  motorType: MotorType;
  powerKw?: number;
  powerHp?: number;
  voltageV?: number;
  ratedCurrentA?: number;
  nominalRpm?: number;
  frequencyHz?: number;
  frameSize?: string;
  insulationClass?: string;
  ipRating?: string;
  driveType: MotorDriveType;
  criticality: MotorCriticality;
  installationDate?: string;
  lastMaintenanceDate?: string;
  notes?: string;
  isActive: boolean;
  speeds: MotorSpeedInput[];
}

export interface MotorValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export const MOTOR_TYPE_LABELS: Record<MotorType, string> = {
  inducion_ac: 'Inducción AC',
  servomotor: 'Servomotor',
  motorreductor: 'Motorreductor',
  dc: 'Corriente Directa (DC)',
  otro: 'Otro',
};

export const MOTOR_DRIVE_LABELS: Record<MotorDriveType, string> = {
  vfd: 'Variador de Frecuencia (VFD)',
  arrancador_suave: 'Arrancador Suave',
  directo: 'Arranque Directo',
  servodrive: 'Servo Drive',
};

export const MOTOR_CRITICALITY_LABELS: Record<MotorCriticality, string> = {
  alta: 'Alta (Crítico)',
  media: 'Media',
  baja: 'Baja',
};

export const SPEED_TIER_ORDER: Record<MotorSpeedTier, number> = {
  baja: 1,
  media: 2,
  alta: 3,
};

export const SPEED_TIER_DEFAULT_LABELS: Record<MotorSpeedTier, string> = {
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
};

export function createDefaultSpeedProfiles(
  preset: SpeedPresetMode,
  nominalRpm?: number,
  frequencyHz = 60,
): MotorSpeedInput[] {
  const baseRpm = nominalRpm && nominalRpm > 0 ? nominalRpm : 1750;
  const baseFreq = frequencyHz > 0 ? frequencyHz : 60;

  if (preset === '2_speeds') {
    return [
      {
        speedTier: 'baja',
        label: 'Baja',
        rpm: Math.round(baseRpm * 0.5),
        frequencyHz: Number((baseFreq * 0.5).toFixed(1)),
        isDefault: false,
        sortOrder: 1,
      },
      {
        speedTier: 'alta',
        label: 'Alta',
        rpm: baseRpm,
        frequencyHz: baseFreq,
        isDefault: true,
        sortOrder: 2,
      },
    ];
  }

  return [
    {
      speedTier: 'baja',
      label: 'Baja',
      rpm: Math.round(baseRpm * 0.45),
      frequencyHz: Number((baseFreq * 0.45).toFixed(1)),
      isDefault: false,
      sortOrder: 1,
    },
    {
      speedTier: 'media',
      label: 'Media',
      rpm: Math.round(baseRpm * 0.75),
      frequencyHz: Number((baseFreq * 0.75).toFixed(1)),
      isDefault: true,
      sortOrder: 2,
    },
    {
      speedTier: 'alta',
      label: 'Alta',
      rpm: baseRpm,
      frequencyHz: baseFreq,
      isDefault: false,
      sortOrder: 3,
    },
  ];
}

export function sortMotorSpeeds<T extends Pick<MotorSpeedProfile, 'speedTier' | 'sortOrder'>>(
  speeds: T[],
): T[] {
  return [...speeds].sort(
    (a, b) =>
      (SPEED_TIER_ORDER[a.speedTier] ?? a.sortOrder) -
      (SPEED_TIER_ORDER[b.speedTier] ?? b.sortOrder),
  );
}

export function validateMotorForm(input: SaveLineMotorInput): MotorValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input.lineId.trim()) {
    errors.push('Debes seleccionar una línea de producción.');
  }

  if (!Number.isInteger(input.motorNumber) || input.motorNumber < 1 || input.motorNumber > 100) {
    errors.push('El número de motor debe ser un entero entre 1 y 100.');
  }

  if (!input.name.trim()) {
    errors.push('El nombre o función del motor es obligatorio.');
  }

  const numericChecks: Array<[string, number | undefined]> = [
    ['La potencia (kW)', input.powerKw],
    ['La potencia (HP)', input.powerHp],
    ['El voltaje (V)', input.voltageV],
    ['La corriente nominal (A)', input.ratedCurrentA],
    ['Las RPM nominales', input.nominalRpm],
    ['La frecuencia nominal (Hz)', input.frequencyHz],
  ];

  for (const [label, value] of numericChecks) {
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
      errors.push(`${label} debe ser un valor numérico mayor o igual a 0.`);
    }
  }

  if (input.speeds.length === 0) {
    errors.push('Debes configurar al menos una velocidad para el motor.');
  }

  const seenTiers = new Set<MotorSpeedTier>();
  let defaultCount = 0;

  for (const speed of input.speeds) {
    if (seenTiers.has(speed.speedTier)) {
      errors.push(`El nivel de velocidad "${speed.speedTier}" está duplicado.`);
    }
    seenTiers.add(speed.speedTier);

    if (!speed.label.trim()) {
      errors.push(`La velocidad "${speed.speedTier}" debe tener una etiqueta.`);
    }

    if (speed.rpm !== undefined && (!Number.isFinite(speed.rpm) || speed.rpm < 0)) {
      errors.push(`Las RPM en velocidad ${speed.label || speed.speedTier} no pueden ser negativas.`);
    }
    if (
      speed.frequencyHz !== undefined &&
      (!Number.isFinite(speed.frequencyHz) || speed.frequencyHz < 0)
    ) {
      errors.push(
        `La frecuencia (Hz) en velocidad ${speed.label || speed.speedTier} no puede ser negativa.`,
      );
    }
    if (
      speed.expectedCurrentA !== undefined &&
      (!Number.isFinite(speed.expectedCurrentA) || speed.expectedCurrentA < 0)
    ) {
      errors.push(
        `La corriente esperada en velocidad ${speed.label || speed.speedTier} no puede ser negativa.`,
      );
    }

    if (
      input.ratedCurrentA !== undefined &&
      input.ratedCurrentA > 0 &&
      speed.expectedCurrentA !== undefined &&
      speed.expectedCurrentA > input.ratedCurrentA * 1.15
    ) {
      warnings.push(
        `La corriente esperada en velocidad ${speed.label} (${speed.expectedCurrentA} A) supera en >15% la corriente nominal de placa (${input.ratedCurrentA} A).`,
      );
    }

    if (speed.isDefault) {
      defaultCount += 1;
    }
  }

  if (input.speeds.length > 0 && defaultCount !== 1) {
    errors.push('Debes marcar exactamente una velocidad como predeterminada.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export interface MotorPredictiveHealth {
  stopCount: number;
  totalMinutes: number;
  riskLevel: 'normal' | 'atencion' | 'critico';
  technicalCompletenessPct: number;
}

/**
 * Calcula un resumen operativo y de completitud técnica para mantenimiento predictivo,
 * cruzando la ficha técnica del motor con las paradas reales registradas.
 */
export function computeMotorPredictiveHealth(
  motor: Pick<
    LineMotor,
    | 'lineCode'
    | 'motorNumber'
    | 'criticality'
    | 'manufacturer'
    | 'powerKw'
    | 'voltageV'
    | 'ratedCurrentA'
    | 'nominalRpm'
    | 'speeds'
  >,
  motorMetrics: MotorMetric[],
): MotorPredictiveHealth {
  const metric = motorMetrics.find(
    (m) => m.lineCode === motor.lineCode && m.motorNumber === motor.motorNumber,
  );
  const stopCount = metric?.stopCount ?? 0;
  const totalMinutes = metric?.totalMinutes ?? 0;

  let riskLevel: MotorPredictiveHealth['riskLevel'] = 'normal';
  if (stopCount >= 3 || totalMinutes >= 45 || (motor.criticality === 'alta' && stopCount >= 2)) {
    riskLevel = 'critico';
  } else if (stopCount >= 1 || totalMinutes >= 15) {
    riskLevel = 'atencion';
  }

  const fields = [
    Boolean(motor.manufacturer?.trim()),
    motor.powerKw !== undefined && motor.powerKw > 0,
    motor.voltageV !== undefined && motor.voltageV > 0,
    motor.ratedCurrentA !== undefined && motor.ratedCurrentA > 0,
    motor.nominalRpm !== undefined && motor.nominalRpm > 0,
    motor.speeds.length >= 2,
  ];
  const filled = fields.filter(Boolean).length;
  const technicalCompletenessPct = Math.round((filled / fields.length) * 100);

  return {
    stopCount,
    totalMinutes,
    riskLevel,
    technicalCompletenessPct,
  };
}
