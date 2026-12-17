import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Gauge,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  createLineMotor,
  deleteLineMotor,
  fetchLineMotors,
  updateLineMotor,
} from '../services/motorsService';
import type {
  LineMotor,
  MotorCriticality,
  MotorDriveType,
  MotorMetric,
  MotorSpeedTier,
  MotorType,
  ProductionLine,
} from '../types/alpla';
import {
  computeMotorPredictiveHealth,
  createDefaultSpeedProfiles,
  MOTOR_CRITICALITY_LABELS,
  MOTOR_DRIVE_LABELS,
  MOTOR_TYPE_LABELS,
  sortMotorSpeeds,
  SPEED_TIER_DEFAULT_LABELS,
  validateMotorForm,
  type MotorSpeedInput,
  type SaveLineMotorInput,
  type SpeedPresetMode,
} from '../utils/motorCatalog';

interface MotorsCatalogModalProps {
  open: boolean;
  inline?: boolean;
  source: 'supabase' | 'local';
  lines: ProductionLine[];
  motorMetrics: MotorMetric[];
  canEdit: boolean;
  canDelete: boolean;
  onClose: () => void;
}

interface MotorFormState {
  id: string | null;
  lineId: string;
  motorNumber: string;
  name: string;
  positionLabel: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  motorType: MotorType;
  powerKw: string;
  powerHp: string;
  voltageV: string;
  ratedCurrentA: string;
  nominalRpm: string;
  frequencyHz: string;
  frameSize: string;
  insulationClass: string;
  ipRating: string;
  driveType: MotorDriveType;
  criticality: MotorCriticality;
  installationDate: string;
  lastMaintenanceDate: string;
  notes: string;
  isActive: boolean;
  speeds: MotorSpeedInput[];
}

function createEmptyForm(defaultLineId: string): MotorFormState {
  return {
    id: null,
    lineId: defaultLineId,
    motorNumber: '1',
    name: '',
    positionLabel: '',
    manufacturer: '',
    model: '',
    serialNumber: '',
    motorType: 'inducion_ac',
    powerKw: '',
    powerHp: '',
    voltageV: '440',
    ratedCurrentA: '',
    nominalRpm: '1750',
    frequencyHz: '60',
    frameSize: '',
    insulationClass: 'F',
    ipRating: 'IP55',
    driveType: 'vfd',
    criticality: 'media',
    installationDate: '',
    lastMaintenanceDate: '',
    notes: '',
    isActive: true,
    speeds: createDefaultSpeedProfiles('2_speeds', 1750, 60),
  };
}

function motorToFormState(motor: LineMotor): MotorFormState {
  return {
    id: motor.id,
    lineId: motor.lineId,
    motorNumber: String(motor.motorNumber),
    name: motor.name,
    positionLabel: motor.positionLabel ?? '',
    manufacturer: motor.manufacturer ?? '',
    model: motor.model ?? '',
    serialNumber: motor.serialNumber ?? '',
    motorType: motor.motorType,
    powerKw: motor.powerKw !== undefined ? String(motor.powerKw) : '',
    powerHp: motor.powerHp !== undefined ? String(motor.powerHp) : '',
    voltageV: motor.voltageV !== undefined ? String(motor.voltageV) : '',
    ratedCurrentA: motor.ratedCurrentA !== undefined ? String(motor.ratedCurrentA) : '',
    nominalRpm: motor.nominalRpm !== undefined ? String(motor.nominalRpm) : '',
    frequencyHz: motor.frequencyHz !== undefined ? String(motor.frequencyHz) : '',
    frameSize: motor.frameSize ?? '',
    insulationClass: motor.insulationClass ?? '',
    ipRating: motor.ipRating ?? '',
    driveType: motor.driveType,
    criticality: motor.criticality,
    installationDate: motor.installationDate ?? '',
    lastMaintenanceDate: motor.lastMaintenanceDate ?? '',
    notes: motor.notes ?? '',
    isActive: motor.isActive,
    speeds:
      motor.speeds.length > 0
        ? sortMotorSpeeds(motor.speeds).map((s) => ({
            speedTier: s.speedTier,
            label: s.label,
            rpm: s.rpm,
            frequencyHz: s.frequencyHz,
            expectedCurrentA: s.expectedCurrentA,
            lineSpeedUnitsPerMin: s.lineSpeedUnitsPerMin,
            isDefault: s.isDefault,
            sortOrder: s.sortOrder,
          }))
        : createDefaultSpeedProfiles('2_speeds', motor.nominalRpm, motor.frequencyHz),
  };
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : undefined;
}

export function MotorsCatalogModal({
  open,
  inline = false,
  source,
  lines,
  motorMetrics,
  canEdit,
  canDelete,
  onClose,
}: MotorsCatalogModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [motors, setMotors] = useState<LineMotor[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [needsSqlSetup, setNeedsSqlSetup] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningList, setWarningList] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [filterLineId, setFilterLineId] = useState<string>('all');
  const [filterCriticality, setFilterCriticality] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<MotorFormState>(() => createEmptyForm(lines[0]?.id ?? ''));
  const [confirmDelete, setConfirmDelete] = useState<LineMotor | null>(null);

  useEffect(() => {
    if (inline) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, inline]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setErrorMsg(null);
      setSuccessMsg(null);
      const res = await fetchLineMotors(lines);
      if (cancelled) return;
      setMotors(res.motors);
      setNeedsSqlSetup(Boolean(res.needsSqlSetup));
      if (res.error) setErrorMsg(res.error);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, lines]);

  const filteredMotors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return motors.filter((m) => {
      if (filterLineId !== 'all' && m.lineId !== filterLineId) return false;
      if (filterCriticality !== 'all' && m.criticality !== filterCriticality) return false;
      if (!q) return true;
      return (
        String(m.motorNumber).includes(q) ||
        `m-${String(m.motorNumber).padStart(2, '0')}`.includes(q) ||
        m.name.toLowerCase().includes(q) ||
        (m.manufacturer ?? '').toLowerCase().includes(q) ||
        (m.model ?? '').toLowerCase().includes(q) ||
        (m.positionLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [motors, filterLineId, filterCriticality, searchQuery]);

  const handleOpenCreate = () => {
    setErrorMsg(null);
    setWarningList([]);
    setSuccessMsg(null);
    const defaultLine = filterLineId !== 'all' ? filterLineId : lines[0]?.id ?? '';
    setForm(createEmptyForm(defaultLine));
    setFormOpen(true);
  };

  const handleOpenEdit = (motor: LineMotor) => {
    setErrorMsg(null);
    setWarningList([]);
    setSuccessMsg(null);
    setForm(motorToFormState(motor));
    setFormOpen(true);
  };

  const handleApplySpeedPreset = (preset: SpeedPresetMode) => {
    const rpm = parseOptionalNumber(form.nominalRpm);
    const freq = parseOptionalNumber(form.frequencyHz) ?? 60;
    setForm((prev) => ({
      ...prev,
      speeds: createDefaultSpeedProfiles(preset, rpm, freq),
    }));
  };

  const handleAddMissingSpeedTier = (tier: MotorSpeedTier) => {
    if (form.speeds.some((s) => s.speedTier === tier)) return;
    setForm((prev) => ({
      ...prev,
      speeds: sortMotorSpeeds([
        ...prev.speeds,
        {
          speedTier: tier,
          label: SPEED_TIER_DEFAULT_LABELS[tier],
          isDefault: prev.speeds.length === 0,
          sortOrder: prev.speeds.length + 1,
        },
      ]),
    }));
  };

  const handleRemoveSpeedTier = (tier: MotorSpeedTier) => {
    setForm((prev) => {
      const remaining = prev.speeds.filter((s) => s.speedTier !== tier);
      if (remaining.length > 0 && !remaining.some((s) => s.isDefault)) {
        remaining[0] = { ...remaining[0], isDefault: true };
      }
      return { ...prev, speeds: remaining };
    });
  };

  const handleSpeedFieldChange = (
    tier: MotorSpeedTier,
    field: keyof MotorSpeedInput,
    value: string | boolean,
  ) => {
    setForm((prev) => ({
      ...prev,
      speeds: prev.speeds.map((s) => {
        if (field === 'isDefault') {
          return { ...s, isDefault: s.speedTier === tier };
        }
        if (s.speedTier !== tier) return s;
        if (field === 'label') {
          return { ...s, label: String(value) };
        }
        return {
          ...s,
          [field]: parseOptionalNumber(String(value)),
        };
      }),
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload: SaveLineMotorInput = {
      lineId: form.lineId,
      motorNumber: Number(form.motorNumber),
      name: form.name,
      positionLabel: form.positionLabel || undefined,
      manufacturer: form.manufacturer || undefined,
      model: form.model || undefined,
      serialNumber: form.serialNumber || undefined,
      motorType: form.motorType,
      powerKw: parseOptionalNumber(form.powerKw),
      powerHp: parseOptionalNumber(form.powerHp),
      voltageV: parseOptionalNumber(form.voltageV),
      ratedCurrentA: parseOptionalNumber(form.ratedCurrentA),
      nominalRpm: parseOptionalNumber(form.nominalRpm),
      frequencyHz: parseOptionalNumber(form.frequencyHz),
      frameSize: form.frameSize || undefined,
      insulationClass: form.insulationClass || undefined,
      ipRating: form.ipRating || undefined,
      driveType: form.driveType,
      criticality: form.criticality,
      installationDate: form.installationDate || undefined,
      lastMaintenanceDate: form.lastMaintenanceDate || undefined,
      notes: form.notes || undefined,
      isActive: form.isActive,
      speeds: form.speeds,
    };

    const validation = validateMotorForm(payload);
    setWarningList(validation.warnings);
    if (!validation.valid) {
      setErrorMsg(validation.errors[0]);
      return;
    }

    setSubmitting(true);
    try {
      const updated = form.id
        ? await updateLineMotor(form.id, payload, lines)
        : await createLineMotor(payload, lines);
      setMotors(updated);
      setFormOpen(false);
      setSuccessMsg(
        form.id
          ? `Motor #${payload.motorNumber} actualizado correctamente.`
          : `Motor #${payload.motorNumber} asociado a la línea correctamente.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el motor.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const updated = await deleteLineMotor(confirmDelete.id, lines);
      setMotors(updated);
      setSuccessMsg(`Motor #${confirmDelete.motorNumber} eliminado.`);
      setConfirmDelete(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar el motor.');
    } finally {
      setSubmitting(false);
    }
  };

  const missingSpeedTiers = (['baja', 'media', 'alta'] as MotorSpeedTier[]).filter(
    (tier) => !form.speeds.some((s) => s.speedTier === tier),
  );

  const content = (
    <>
      <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/15 text-sky-400">
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Catálogo Técnico de Motores y Velocidades
            </h2>
            <p className="text-xs text-slate-400">
              Asocia motores a líneas, configura 2 o 3 velocidades y registra datos de placa para
              mantenimiento predictivo ({source === 'supabase' ? 'Supabase Live' : 'Modo Demo Local'}).
            </p>
          </div>
        </div>
        {!inline && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Cerrar modal de motores"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className={`${inline ? 'space-y-4 p-6' : 'max-h-[78vh] space-y-4 overflow-y-auto px-6 py-5'}`}>
        {needsSqlSetup && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            Ejecuta la migración{' '}
            <code className="rounded bg-slate-900 px-1.5 py-0.5 text-amber-100">
              supabase/migrations/20261216193000_line_motors_and_speeds.sql
            </code>{' '}
            en el SQL Editor de Supabase para habilitar la persistencia en la nube.
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {warningList.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <ul className="list-disc pl-4">
              {warningList.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {!formOpen ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar motor, marca, modelo..."
                    className="w-60 rounded-lg border border-slate-800 bg-slate-900 py-2 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Filtrar motores por línea"
                  value={filterLineId}
                  onChange={(e) => setFilterLineId(e.target.value)}
                  className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                >
                  <option value="all">Todas las líneas</option>
                  {lines.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar motores por criticidad"
                  value={filterCriticality}
                  onChange={(e) => setFilterCriticality(e.target.value)}
                  className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                >
                  <option value="all">Todas las criticidades</option>
                  <option value="alta">Criticidad Alta</option>
                  <option value="media">Criticidad Media</option>
                  <option value="baja">Criticidad Baja</option>
                </select>
              </div>

              {canEdit && (
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  disabled={lines.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                  Asociar Motor a Línea
                </button>
              )}
            </div>

            {loading ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Cargando ficha técnica de motores...
              </div>
            ) : filteredMotors.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 py-12 text-center">
                <Cpu className="mx-auto mb-2 h-8 w-8 text-slate-600" />
                <p className="text-sm font-medium text-slate-300">
                  No hay motores registrados con los filtros actuales
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Asocia motores a las líneas para registrar sus velocidades y datos técnicos.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {filteredMotors.map((motor) => {
                  const health = computeMotorPredictiveHealth(motor, motorMetrics);
                  return (
                    <article
                      key={motor.id}
                      className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 transition hover:border-slate-700"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border border-sky-500/30 bg-sky-500/15 px-2 py-0.5 font-mono text-xs font-bold text-sky-300">
                              M-{String(motor.motorNumber).padStart(2, '0')}
                            </span>
                            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-200">
                              {motor.lineName}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                motor.criticality === 'alta'
                                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                  : motor.criticality === 'media'
                                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                    : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {MOTOR_CRITICALITY_LABELS[motor.criticality]}
                            </span>
                            {!motor.isActive && (
                              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                                Inactivo
                              </span>
                            )}
                          </div>
                          <h3 className="mt-2 text-sm font-semibold text-white">{motor.name}</h3>
                          <p className="text-xs text-slate-400">
                            {motor.positionLabel ? `${motor.positionLabel} · ` : ''}
                            {motor.manufacturer || 'Marca N/D'}
                            {motor.model ? ` ${motor.model}` : ''}
                          </p>
                        </div>

                        {canEdit && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(motor)}
                              className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
                              title="Editar motor y velocidades"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(motor)}
                                className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                                title="Eliminar motor"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Datos técnicos de placa */}
                      <div className="mt-3 grid grid-cols-4 gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 p-2.5 text-[11px]">
                        <div>
                          <span className="block text-slate-500">Potencia</span>
                          <span className="font-mono font-medium text-slate-200">
                            {motor.powerKw ? `${motor.powerKw} kW` : '—'}
                            {motor.powerHp ? ` / ${motor.powerHp} HP` : ''}
                          </span>
                        </div>
                        <div>
                          <span className="block text-slate-500">Voltaje / Amp</span>
                          <span className="font-mono font-medium text-slate-200">
                            {motor.voltageV ? `${motor.voltageV}V` : '—'} ·{' '}
                            {motor.ratedCurrentA ? `${motor.ratedCurrentA}A` : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-slate-500">RPM Nominal</span>
                          <span className="font-mono font-medium text-slate-200">
                            {motor.nominalRpm ? `${motor.nominalRpm}` : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-slate-500">Control</span>
                          <span className="font-medium text-slate-200">
                            {motor.driveType.toUpperCase()}
                          </span>
                        </div>
                      </div>

                      {/* Perfiles de Velocidad */}
                      <div className="mt-3">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
                          <span className="inline-flex items-center gap-1 font-medium text-slate-300">
                            <Gauge className="h-3.5 w-3.5 text-sky-400" />
                            Velocidades ({motor.speeds.length})
                          </span>
                          <span>
                            Ficha predictiva: {health.technicalCompletenessPct}% completa
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sortMotorSpeeds(motor.speeds).map((sp) => (
                            <span
                              key={sp.id}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] ${
                                sp.isDefault
                                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                                  : 'border-slate-800 bg-slate-950/80 text-slate-300'
                              }`}
                            >
                              {sp.isDefault && <Star className="h-3 w-3 text-amber-400" />}
                              <span className="font-semibold">{sp.label}</span>
                              {sp.rpm !== undefined && (
                                <span className="font-mono text-slate-400">{sp.rpm} rpm</span>
                              )}
                              {sp.frequencyHz !== undefined && (
                                <span className="font-mono text-slate-400">
                                  · {sp.frequencyHz}Hz
                                </span>
                              )}
                              {sp.expectedCurrentA !== undefined && (
                                <span className="font-mono text-emerald-300">
                                  · {sp.expectedCurrentA}A
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Indicador predictivo cruzado con paradas */}
                      <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 text-slate-400">
                          <Activity className="h-3.5 w-3.5 text-slate-500" />
                          Historial:{' '}
                          <strong className="text-slate-200">{health.stopCount} paradas</strong> (
                          {health.totalMinutes} min)
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            health.riskLevel === 'critico'
                              ? 'bg-rose-500/15 text-rose-300'
                              : health.riskLevel === 'atencion'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {health.riskLevel === 'critico'
                            ? 'Riesgo Predictivo Alto'
                            : health.riskLevel === 'atencion'
                              ? 'En Seguimiento'
                              : 'Operación Estable'}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-white">
                {form.id ? `Editar Motor #${form.motorNumber}` : 'Nuevo Motor por Línea'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setErrorMsg(null);
                  setWarningList([]);
                }}
                className="text-xs text-slate-400 hover:text-white"
              >
                ← Volver al listado
              </button>
            </div>

            {/* Sección 1: Asociación e Identificación */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-sky-400">
                1. Asociación a Línea e Identificación
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Línea de Producción *</label>
                  <select
                    required
                    value={form.lineId}
                    onChange={(e) => setForm({ ...form, lineId: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    {lines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">N° de Motor (1-100) *</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={form.motorNumber}
                    onChange={(e) => setForm({ ...form, motorNumber: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="mb-1 block text-xs text-slate-300">
                    Nombre / Función del Motor *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Transportador Principal Entrada"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">Zona / Estación</label>
                  <input
                    type="text"
                    placeholder="Ej: Zona de Etiquetado"
                    value={form.positionLabel}
                    onChange={(e) => setForm({ ...form, positionLabel: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">Tipo de Motor</label>
                  <select
                    value={form.motorType}
                    onChange={(e) => setForm({ ...form, motorType: e.target.value as MotorType })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    {Object.entries(MOTOR_TYPE_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">Criticidad</label>
                  <select
                    value={form.criticality}
                    onChange={(e) =>
                      setForm({ ...form, criticality: e.target.value as MotorCriticality })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    {Object.entries(MOTOR_CRITICALITY_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      className="rounded border-slate-700 bg-slate-950 text-sky-500"
                    />
                    Motor activo en línea
                  </label>
                </div>
              </div>
            </div>

            {/* Sección 2: Datos Técnicos de Placa */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <h4 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
                <Zap className="h-3.5 w-3.5" />
                2. Datos Técnicos de Placa (Base para Mantenimiento Predictivo)
              </h4>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Marca</label>
                  <input
                    type="text"
                    placeholder="SEW, WEG, Siemens"
                    value={form.manufacturer}
                    onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Modelo</label>
                  <input
                    type="text"
                    placeholder="Ej: DRS100M4"
                    value={form.model}
                    onChange={(e) => setForm({ ...form, model: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">N° de Serie</label>
                  <input
                    type="text"
                    value={form.serialNumber}
                    onChange={(e) => setForm({ ...form, serialNumber: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Potencia (kW)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.powerKw}
                    onChange={(e) => setForm({ ...form, powerKw: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Potencia (HP)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.powerHp}
                    onChange={(e) => setForm({ ...form, powerHp: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Voltaje (V)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="220 / 440"
                    value={form.voltageV}
                    onChange={(e) => setForm({ ...form, voltageV: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Corriente Nominal (A)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.ratedCurrentA}
                    onChange={(e) => setForm({ ...form, ratedCurrentA: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">RPM Nominal</label>
                  <input
                    type="number"
                    min="0"
                    value={form.nominalRpm}
                    onChange={(e) => setForm({ ...form, nominalRpm: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Frecuencia (Hz)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.frequencyHz}
                    onChange={(e) => setForm({ ...form, frequencyHz: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Tipo de Variador</label>
                  <select
                    value={form.driveType}
                    onChange={(e) =>
                      setForm({ ...form, driveType: e.target.value as MotorDriveType })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    {Object.entries(MOTOR_DRIVE_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Carcasa / Frame</label>
                  <input
                    type="text"
                    placeholder="IEC 100M"
                    value={form.frameSize}
                    onChange={(e) => setForm({ ...form, frameSize: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Aislamiento</label>
                  <input
                    type="text"
                    placeholder="F / H"
                    value={form.insulationClass}
                    onChange={(e) => setForm({ ...form, insulationClass: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Grado IP</label>
                  <input
                    type="text"
                    placeholder="IP55 / IP65"
                    value={form.ipRating}
                    onChange={(e) => setForm({ ...form, ipRating: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Fecha Instalación</label>
                  <input
                    type="date"
                    value={form.installationDate}
                    onChange={(e) => setForm({ ...form, installationDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Último Mtto.</label>
                  <input
                    type="date"
                    value={form.lastMaintenanceDate}
                    onChange={(e) => setForm({ ...form, lastMaintenanceDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>
              <div className="mt-3">
                <label className="mb-1 block text-xs text-slate-300">Notas técnicas / observaciones</label>
                <input
                  type="text"
                  placeholder="Ej: Rodamientos SKF 6206, revisar temperatura de carcasa semanalmente"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Sección 3: Perfiles de Velocidad (2 o 3 velocidades) */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  <Gauge className="h-3.5 w-3.5" />
                  3. Velocidades del Motor (Alta / Baja o 3 Velocidades)
                </h4>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleApplySpeedPreset('2_speeds')}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Preset 2 Velocidades (Baja / Alta)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplySpeedPreset('3_speeds')}
                    className="rounded-lg border border-sky-500/30 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
                  >
                    Preset 3 Velocidades (Baja / Media / Alta)
                  </button>
                  {missingSpeedTiers.map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => handleAddMissingSpeedTier(tier)}
                      className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/20"
                    >
                      + Agregar {SPEED_TIER_DEFAULT_LABELS[tier]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                {sortMotorSpeeds(form.speeds).map((sp) => (
                  <div
                    key={sp.speedTier}
                    className="grid grid-cols-2 items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-950/70 p-3 sm:grid-cols-7"
                  >
                    <div>
                      <span className="mb-1 block text-[10px] uppercase text-slate-500">
                        Nivel ({sp.speedTier})
                      </span>
                      <input
                        type="text"
                        required
                        value={sp.label}
                        onChange={(e) =>
                          handleSpeedFieldChange(sp.speedTier, 'label', e.target.value)
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] uppercase text-slate-500">RPM</span>
                      <input
                        type="number"
                        min="0"
                        placeholder="Ej: 1750"
                        value={sp.rpm ?? ''}
                        onChange={(e) =>
                          handleSpeedFieldChange(sp.speedTier, 'rpm', e.target.value)
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] uppercase text-slate-500">
                        Frecuencia (Hz)
                      </span>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        placeholder="Ej: 60"
                        value={sp.frequencyHz ?? ''}
                        onChange={(e) =>
                          handleSpeedFieldChange(sp.speedTier, 'frequencyHz', e.target.value)
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] uppercase text-slate-500">
                        Amp. Esperado (A)
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Ej: 4.2"
                        value={sp.expectedCurrentA ?? ''}
                        onChange={(e) =>
                          handleSpeedFieldChange(sp.speedTier, 'expectedCurrentA', e.target.value)
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] uppercase text-slate-500">
                        Vel. Línea (u/min)
                      </span>
                      <input
                        type="number"
                        min="0"
                        placeholder="Ej: 240"
                        value={sp.lineSpeedUnitsPerMin ?? ''}
                        onChange={(e) =>
                          handleSpeedFieldChange(
                            sp.speedTier,
                            'lineSpeedUnitsPerMin',
                            e.target.value,
                          )
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div className="flex items-center justify-center pt-4">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-300">
                        <input
                          type="radio"
                          name="defaultSpeedTier"
                          checked={sp.isDefault}
                          onChange={() =>
                            handleSpeedFieldChange(sp.speedTier, 'isDefault', true)
                          }
                          className="text-sky-500"
                        />
                        Predeterminada
                      </label>
                    </div>
                    <div className="flex items-center justify-end pt-4">
                      {form.speeds.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSpeedTier(sp.speedTier)}
                          className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/20"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
              >
                {submitting ? 'Guardando...' : form.id ? 'Guardar Cambios' : 'Registrar Motor'}
              </button>
            </div>
          </form>
        )}

        {confirmDelete && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4">
            <p className="text-xs text-rose-200">
              ¿Eliminar el <strong>Motor #{confirmDelete.motorNumber}</strong> ({confirmDelete.name})
              de <strong>{confirmDelete.lineName}</strong>? Sus perfiles de velocidad también se
              eliminarán.
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={submitting}
                className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );

  if (inline) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/50 shadow-xl">
        {content}
      </section>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      className="m-auto w-full max-w-6xl rounded-2xl border border-slate-800 bg-slate-950 p-0 text-slate-100 shadow-2xl backdrop:bg-slate-950/80"
    >
      {content}
    </dialog>
  );
}
