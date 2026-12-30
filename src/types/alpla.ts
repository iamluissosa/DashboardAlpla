export type ShiftType = 'diurno' | 'vespertino' | 'nocturno';

export interface ShiftConfig {
  shift: ShiftType;
  label: string;
  durationMinutes: number;
  startTime?: string;
  endTime?: string;
  isActive: boolean;
  updatedAt?: string;
}

export type ReportType = 'produccion' | 'mantenimiento';

export type StopCategory =
  | 'mecanica'
  | 'electrica'
  | 'neumatica'
  | 'proceso_calidad'
  | 'cambio_formato'
  | 'insumos'
  | 'externo'
  | 'otro';

export type HandoverStatus = 'abierto' | 'entregado' | 'recibido';

export type MaintenanceCategory =
  | 'preventivo'
  | 'correctivo'
  | 'limpieza'
  | 'inspeccion'
  | 'ajuste'
  | 'dano_externo';

export interface ProductionLine {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  defaultBph?: number;
}

export interface ProductCatalogItem {
  id: string;
  name: string;
  isActive: boolean;
  lineIds: string[];
  defaultLineIds: string[];
  targetBphByLineId?: Record<string, number>;
}

export interface ProductionStop {
  id: string;
  reportId: string;
  lineId?: string;
  lineCode: string;
  lineName: string;
  productId?: string;
  productName: string;
  hasStop: boolean;
  motors: number[];
  downtimeMinutes: number;
  stopCategory?: StopCategory;
  rootCause?: string;
  speedTierAtStop?: MotorSpeedTier;
  notes?: string;
}

export interface MaintenanceActivity {
  id: string;
  reportId: string;
  lineCode: string;
  lineName: string;
  category: MaintenanceCategory;
  description: string;
  motorsAffected: number[];
  allMotors: boolean;
  isExternalDamage: boolean;
  responsibleParty?: string;
}

export interface DailyReport {
  id: string;
  reportDate: string; // YYYY-MM-DD
  shift: ShiftType;
  reportType: ReportType;
  operatorName: string;
  rawText?: string;
  createdAt: string;
  shiftDurationMinutes?: number;
  handoverStatus?: HandoverStatus;
  handoverNotes?: string;
  handoverSignedBy?: string;
  handoverSignedAt?: string;
  stops: ProductionStop[];
  activities: MaintenanceActivity[];
}

export interface ParsedReportDraft {
  reportDate: string;
  shift: ShiftType;
  reportType: ReportType;
  operatorName: string;
  rawText: string;
  stops: Omit<ProductionStop, 'id' | 'reportId'>[];
  activities: Omit<MaintenanceActivity, 'id' | 'reportId'>[];
  warnings: string[];
}

export interface MotorMetric {
  lineCode: string;
  lineName: string;
  motorNumber: number;
  stopCount: number;
  totalMinutes: number;
}

export type OperatorRole =
  | 'operador'
  | 'electronico'
  | 'electromecanico_supervisor'
  | 'tecnico'
  | 'supervisor';

export interface OperatorProfile {
  id: string;
  fullName: string;
  role: OperatorRole;
  roleLabel: string;
  workGroup?: string;
  shiftSchedule: string;
  rotationPattern: string;
  isActive: boolean;
}

export type MotorType =
  | 'inducion_ac'
  | 'servomotor'
  | 'motorreductor'
  | 'dc'
  | 'otro';

export type MotorDriveType =
  | 'directo'
  | 'arrancador_suave'
  | 'vfd'
  | 'servodrive';

export type MotorCriticality = 'alta' | 'media' | 'baja';

export type MotorSpeedTier = 'baja' | 'media' | 'alta';

export interface MotorSpeedProfile {
  id: string;
  motorId: string;
  speedTier: MotorSpeedTier;
  label: string;
  rpm?: number;
  frequencyHz?: number;
  expectedCurrentA?: number;
  lineSpeedUnitsPerMin?: number;
  isDefault: boolean;
  sortOrder: number;
}

export interface LineMotor {
  id: string;
  lineId: string;
  lineCode: string;
  lineName: string;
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
  speeds: MotorSpeedProfile[];
  createdAt?: string;
  updatedAt?: string;
}

export type WorkOrderType =
  | 'preventivo'
  | 'correctivo'
  | 'predictivo'
  | 'mejora'
  | 'dano_externo';

export type WorkOrderPriority = 'critica' | 'alta' | 'media' | 'baja';

export type WorkOrderStatus =
  | 'abierta'
  | 'en_proceso'
  | 'espera_refaccion'
  | 'resuelta'
  | 'verificada';

export interface WorkOrder {
  id: string;
  orderCode: string;
  lineId?: string;
  lineCode: string;
  lineName: string;
  motorId?: string;
  motorNumber?: number;
  sourceStopId?: string;
  title: string;
  description?: string;
  orderType: WorkOrderType;
  priority: WorkOrderPriority;
  status: WorkOrderStatus;
  assignedTo?: string;
  dueDate?: string;
  estimatedMinutes?: number;
  actualMinutes?: number;
  isExternalDamage: boolean;
  responsibleParty?: string;
  resolutionNotes?: string;
  closedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PreventivePlan {
  id: string;
  lineId?: string;
  lineCode: string;
  lineName: string;
  motorId?: string;
  motorNumber?: number;
  title: string;
  frequencyDays: number;
  nextDueDate: string;
  lastCompletedDate?: string;
  assignedTo?: string;
  checklist?: string;
  isActive: boolean;
  createdAt?: string;
}

export type AuditAction = 'INSERT' | 'UPDATE' | 'DELETE';

export interface AuditLogEntry {
  id: string;
  tableName: string;
  recordId: string;
  action: AuditAction;
  oldData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
  performedBy?: string;
  performedByEmail?: string;
  createdAt: string;
}

export type IncomingDraftStatus = 'pendiente' | 'aprobado' | 'descartado';

export interface IncomingReportDraft {
  id: string;
  sourceChannel: 'whatsapp' | 'api' | 'manual';
  senderName?: string;
  rawText: string;
  status: IncomingDraftStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export type ConveyorRecipeStatus = 'borrador' | 'activa' | 'archivada';

export interface ConveyorRecipeRow {
  id?: string;
  recipeId?: string;
  motorNumber: number;
  hmiVr?: number;
  hmiVMinus?: number;
  hmiVPlus?: number;
  hmiVPlusPlus?: number;
  sensorLogic?: string;
  timeT1?: number;
  timeT2?: number;
  timeT3?: number;
  timeT4?: number;
}

export interface ConveyorRecipe {
  id: string;
  lineId: string;
  lineCode: string;
  lineName: string;
  productId: string;
  productName: string;
  referenceName?: string;
  recipeDate: string; // YYYY-MM-DD
  shift?: ShiftType;
  effectivePeriod: string; // ej: '02/10/26'
  status: ConveyorRecipeStatus;
  motorCount: number;
  targetBph?: number;
  notes?: string;
  rows: ConveyorRecipeRow[];
  createdAt?: string;
  updatedAt?: string;
}

export interface LineProductionLoss {
  lineCode: string;
  lineName: string;
  productName: string;
  bph?: number;
  bphSource?: 'receta' | 'linea_producto' | 'linea_default';
  scheduledMinutes: number;
  downtimeMinutes: number;
  theoreticalBottles: number;
  lostBottles: number;
  estimatedProducedBottles: number;
  stopEvents: number;
  hasRecipeForPeriod: boolean;
}

export interface ProductionLossSummary {
  totalTheoreticalBottles: number;
  totalLostBottles: number;
  totalEstimatedProducedBottles: number;
  stopsWithBph: number;
  stopsWithoutBph: number;
  hasAnyBphConfigured: boolean;
  byLine: LineProductionLoss[];
}

export type KpiMetricKey =
  | 'downtimeMinutes'
  | 'stopEvents'
  | 'availabilityPct'
  | 'continuityRate'
  | 'mttrMinutes'
  | 'minutesPerLineShift';

export type KpiOperator = 'lte' | 'lt' | 'gte' | 'gt';

export interface KpiTarget {
  id: string;
  metricKey: KpiMetricKey;
  lineCode?: string; // undefined = aplica a todas las líneas
  shift?: ShiftType; // undefined = aplica a todos los turnos
  operator: KpiOperator;
  targetValue: number;
  label: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}


