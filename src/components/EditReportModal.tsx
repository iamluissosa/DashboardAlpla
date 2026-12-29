import { useEffect, useRef, useState } from 'react';
import { Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import type {
  DailyReport,
  MaintenanceActivity,
  MaintenanceCategory,
  MotorSpeedTier,
  ProductionStop,
  StopCategory,
} from '../types/alpla';
import { STOP_CATEGORY_LABELS } from '../utils/chartMetrics';
import {
  formatLineLabel,
  LINE_OPTIONS,
  parseMotorsInput,
  validateEditedReport,
} from '../utils/reportEditor';

interface EditReportModalProps {
  report: DailyReport | null;
  focusItemId?: string | null;
  onClose: () => void;
  onSave: (updated: DailyReport) => Promise<void>;
}

interface EditableStop extends ProductionStop {
  motorsText: string;
}

interface EditableActivity extends MaintenanceActivity {
  motorsText: string;
}

const CATEGORY_OPTIONS: Array<{ value: MaintenanceCategory; label: string }> = [
  { value: 'preventivo', label: 'Preventivo' },
  { value: 'correctivo', label: 'Correctivo' },
  { value: 'limpieza', label: 'Limpieza' },
  { value: 'inspeccion', label: 'Inspección' },
  { value: 'ajuste', label: 'Ajuste' },
  { value: 'dano_externo', label: 'Daño Externo' },
];

export function EditReportModal({
  report,
  focusItemId,
  onClose,
  onSave,
}: EditReportModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reportDate, setReportDate] = useState('');
  const [shift, setShift] = useState<DailyReport['shift']>('diurno');
  const [operatorName, setOperatorName] = useState('');
  const [stops, setStops] = useState<EditableStop[]>([]);
  const [activities, setActivities] = useState<EditableActivity[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (report) {
      setReportDate(report.reportDate);
      setShift(report.shift);
      setOperatorName(report.operatorName);
      setStops(
        report.stops.map((s) => ({
          ...s,
          motorsText: s.motors.join(', '),
        })),
      );
      setActivities(
        report.activities.map((a) => ({
          ...a,
          motorsText: a.motorsAffected.join(', '),
        })),
      );
      setErrorMsg(null);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [report]);

  if (!report) {
    return (
      <dialog
        ref={dialogRef}
        onClose={onClose}
        className="m-auto w-full max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-[var(--surface-subtle)]"
      />
    );
  }

  const updateStop = (index: number, patch: Partial<EditableStop>) => {
    setStops((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const removeStop = (index: number) => {
    setStops((prev) => prev.filter((_, idx) => idx !== index));
  };

  const addStop = () => {
    const firstLine = LINE_OPTIONS[0];
    setStops((prev) => [
      ...prev,
      {
        id: `new-stop-${Date.now()}-${prev.length}`,
        reportId: report.id,
        lineCode: firstLine.code,
        lineName: firstLine.label,
        productName: firstLine.defaultProduct,
        hasStop: true,
        motors: [],
        motorsText: '',
        downtimeMinutes: 0,
        notes: '',
      },
    ]);
  };

  const updateActivity = (index: number, patch: Partial<EditableActivity>) => {
    setActivities((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const removeActivity = (index: number) => {
    setActivities((prev) => prev.filter((_, idx) => idx !== index));
  };

  const addActivity = () => {
    const firstLine = LINE_OPTIONS[0];
    setActivities((prev) => [
      ...prev,
      {
        id: `new-act-${Date.now()}-${prev.length}`,
        reportId: report.id,
        lineCode: firstLine.code,
        lineName: firstLine.label,
        category: 'preventivo',
        description: '',
        motorsAffected: [],
        motorsText: '',
        allMotors: false,
        isExternalDamage: false,
        responsibleParty: '',
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const normalizedStops: ProductionStop[] = stops.map(({ motorsText, ...rest }) => {
      const parsedMotors = rest.hasStop ? parseMotorsInput(motorsText) : [];
      return {
        ...rest,
        lineName: formatLineLabel(rest.lineCode),
        motors: parsedMotors,
        downtimeMinutes: rest.hasStop ? Number(rest.downtimeMinutes) || 0 : 0,
      };
    });

    const normalizedActivities: MaintenanceActivity[] = activities.map(
      ({ motorsText, ...rest }) => ({
        ...rest,
        lineName: formatLineLabel(rest.lineCode),
        motorsAffected: rest.allMotors ? [] : parseMotorsInput(motorsText),
      }),
    );

    const candidate: DailyReport = {
      ...report,
      reportDate,
      shift,
      operatorName,
      stops: normalizedStops,
      activities: normalizedActivities,
    };

    const validationError = validateEditedReport(candidate);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSaving(true);
    try {
      await onSave(candidate);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron guardar los cambios.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="edit-report-title"
      className="m-auto w-full max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-[var(--surface-subtle)]"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-[var(--accent-soft)] p-2 text-[var(--accent)]">
            <Pencil className="h-4 w-4" />
          </span>
          <div>
            <h3 id="edit-report-title" className="text-sm font-semibold text-white">
              Modificar reporte de{' '}
              {report.reportType === 'produccion' ? 'Producción' : 'Mantenimiento'}
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Corrige fecha, turno, operador o el detalle de los registros
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="Cerrar modal"
          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="max-h-[70vh] space-y-5 overflow-y-auto p-5 text-xs">
          {/* Cabecera */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="edit-report-date"
                className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
              >
                Fecha del reporte
              </label>
              <input
                id="edit-report-date"
                type="date"
                required
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="edit-report-shift"
                className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
              >
                Turno
              </label>
              <select
                id="edit-report-shift"
                value={shift}
                onChange={(e) => setShift(e.target.value as DailyReport['shift'])}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="diurno">Mañana (Diurno)</option>
                <option value="vespertino">Tarde (Vespertino)</option>
                <option value="nocturno">Noche (Nocturno)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-report-operator"
                className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
              >
                Operador / Responsable
              </label>
              <input
                id="edit-report-operator"
                type="text"
                required
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder="Nombre del operador"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          {/* Paradas de producción */}
          {report.reportType === 'produccion' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Paradas por línea ({stops.length})
                </h4>
                <button
                  type="button"
                  onClick={addStop}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar línea
                </button>
              </div>

              {stops.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[var(--border-subtle)] py-4 text-center text-[var(--text-muted)]">
                  No hay líneas registradas en este reporte.
                </p>
              ) : (
                <div className="space-y-3">
                  {stops.map((stop, idx) => {
                    const isFocused = focusItemId === stop.id;
                    return (
                      <div
                        key={stop.id}
                        className={`space-y-3 rounded-xl border p-3.5 ${
                          isFocused
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            Registro #{idx + 1}
                            {isFocused && (
                              <span className="ml-2 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] text-[var(--accent)]">
                                Seleccionado
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeStop(idx)}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3 w-3" />
                            Quitar
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                              Línea
                            </label>
                            <select
                              value={stop.lineCode}
                              onChange={(e) => {
                                const code = e.target.value;
                                const meta = LINE_OPTIONS.find((l) => l.code === code);
                                updateStop(idx, {
                                  lineCode: code,
                                  lineName: meta?.label ?? `Línea ${code}`,
                                  productName: meta?.defaultProduct ?? stop.productName,
                                });
                              }}
                              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                            >
                              {LINE_OPTIONS.map((l) => (
                                <option key={l.code} value={l.code}>
                                  {l.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                              Producto
                            </label>
                            <input
                              type="text"
                              required
                              value={stop.productName}
                              onChange={(e) =>
                                updateStop(idx, { productName: e.target.value })
                              }
                              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            id={`has-stop-${idx}`}
                            type="checkbox"
                            checked={stop.hasStop}
                            onChange={(e) =>
                              updateStop(idx, { hasStop: e.target.checked })
                            }
                            className="h-4 w-4 rounded border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--accent)] focus:ring-sky-500"
                          />
                          <label
                            htmlFor={`has-stop-${idx}`}
                            className="text-xs font-medium text-[var(--text-primary)]"
                          >
                            Tuvo parada de motor(es)
                          </label>
                        </div>

                        {stop.hasStop && (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                                Motores afectados (separados por coma)
                              </label>
                              <input
                                type="text"
                                value={stop.motorsText}
                                onChange={(e) =>
                                  updateStop(idx, { motorsText: e.target.value })
                                }
                                placeholder="Ej: 4, 10, 11"
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                                Tiempo de parada (minutos)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={stop.downtimeMinutes}
                                onChange={(e) =>
                                  updateStop(idx, {
                                    downtimeMinutes: Number(e.target.value),
                                  })
                                }
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                                Categoría / Causa de parada
                              </label>
                              <select
                                value={stop.stopCategory ?? 'mecanica'}
                                onChange={(e) =>
                                  updateStop(idx, {
                                    stopCategory: e.target.value as StopCategory,
                                  })
                                }
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                              >
                                {Object.entries(STOP_CATEGORY_LABELS).map(([val, label]) => (
                                  <option key={val} value={val}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                                Velocidad del motor al fallar
                              </label>
                              <select
                                value={stop.speedTierAtStop ?? ''}
                                onChange={(e) =>
                                  updateStop(idx, {
                                    speedTierAtStop: e.target.value
                                      ? (e.target.value as MotorSpeedTier)
                                      : undefined,
                                  })
                                }
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                              >
                                <option value="">Sin especificar</option>
                                <option value="baja">Baja</option>
                                <option value="media">Media</option>
                                <option value="alta">Alta</option>
                              </select>
                            </div>

                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                                Causa raíz / detalle técnico
                              </label>
                              <input
                                type="text"
                                value={stop.rootCause ?? ''}
                                onChange={(e) =>
                                  updateStop(idx, { rootCause: e.target.value })
                                }
                                placeholder="Ej: Sobrecarga térmica, sensor desalineado, banda rota..."
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Actividades de mantenimiento */}
          {report.reportType === 'mantenimiento' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Actividades de mantenimiento ({activities.length})
                </h4>
                <button
                  type="button"
                  onClick={addActivity}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar actividad
                </button>
              </div>

              {activities.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[var(--border-subtle)] py-4 text-center text-[var(--text-muted)]">
                  No hay actividades registradas en este reporte.
                </p>
              ) : (
                <div className="space-y-3">
                  {activities.map((act, idx) => {
                    const isFocused = focusItemId === act.id;
                    return (
                      <div
                        key={act.id}
                        className={`space-y-3 rounded-xl border p-3.5 ${
                          isFocused
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            Actividad #{idx + 1}
                            {isFocused && (
                              <span className="ml-2 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] text-[var(--accent)]">
                                Seleccionada
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeActivity(idx)}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3 w-3" />
                            Quitar
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                              Línea
                            </label>
                            <select
                              value={act.lineCode}
                              onChange={(e) => {
                                const code = e.target.value;
                                updateActivity(idx, {
                                  lineCode: code,
                                  lineName: formatLineLabel(code),
                                });
                              }}
                              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                            >
                              {LINE_OPTIONS.map((l) => (
                                <option key={l.code} value={l.code}>
                                  {l.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                              Categoría
                            </label>
                            <select
                              value={act.category}
                              onChange={(e) =>
                                updateActivity(idx, {
                                  category: e.target.value as MaintenanceCategory,
                                  isExternalDamage:
                                    e.target.value === 'dano_externo'
                                      ? true
                                      : act.isExternalDamage,
                                })
                              }
                              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                            >
                              {CATEGORY_OPTIONS.map((c) => (
                                <option key={c.value} value={c.value}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                            Descripción del trabajo
                          </label>
                          <textarea
                            rows={2}
                            required
                            value={act.description}
                            onChange={(e) =>
                              updateActivity(idx, { description: e.target.value })
                            }
                            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-primary)]">
                            <input
                              type="checkbox"
                              checked={act.allMotors}
                              onChange={(e) =>
                                updateActivity(idx, { allMotors: e.target.checked })
                              }
                              className="h-4 w-4 rounded border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--accent)]"
                            />
                            Todos los motores
                          </label>

                          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-primary)]">
                            <input
                              type="checkbox"
                              checked={act.isExternalDamage}
                              onChange={(e) =>
                                updateActivity(idx, {
                                  isExternalDamage: e.target.checked,
                                })
                              }
                              className="h-4 w-4 rounded border-[var(--border-strong)] bg-[var(--surface-card)] text-rose-500"
                            />
                            Daño externo
                          </label>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {!act.allMotors && (
                            <div>
                              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                                Motores / Tramos afectados
                              </label>
                              <input
                                type="text"
                                value={act.motorsText}
                                onChange={(e) =>
                                  updateActivity(idx, { motorsText: e.target.value })
                                }
                                placeholder="Ej: 1, 2, 3"
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                              />
                            </div>
                          )}

                          <div>
                            <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                              Responsable externo (opcional)
                            </label>
                            <input
                              type="text"
                              value={act.responsibleParty ?? ''}
                              onChange={(e) =>
                                updateActivity(idx, {
                                  responsibleParty: e.target.value,
                                })
                              }
                              placeholder="Ej: FEMSA (montacargas)"
                              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-200">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] shadow-sm transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
