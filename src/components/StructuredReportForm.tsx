import { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Trash2, Wrench } from 'lucide-react';
import type {
  MaintenanceCategory,
  OperatorProfile,
  ParsedReportDraft,
  ProductCatalogItem,
  ProductionLine,
  ShiftType,
} from '../types/alpla';
import { LINE_OPTIONS, parseMotorsInput } from '../utils/reportEditor';
import {
  buildStructuredReportDrafts,
  createLineEntry,
  createMaintenanceEntry,
  createMotorEntry,
  getDefaultProductForLine,
  MAX_MOTOR_NUMBER,
  MIN_MOTOR_NUMBER,
  MOTOR_NUMBER_OPTIONS,
  PRODUCT_SUGGESTIONS,
  type StructuredLineEntry,
  type StructuredMaintenanceEntry,
  validateStructuredReport,
} from '../utils/structuredReportBuilder';

interface StructuredReportFormProps {
  operators: OperatorProfile[];
  linesCatalog: ProductionLine[];
  productsCatalog: ProductCatalogItem[];
  saving: boolean;
  onCancel: () => void;
  onSubmit: (drafts: ParsedReportDraft[]) => Promise<void>;
}

const SHIFT_OPTIONS: Array<{ value: ShiftType; label: string }> = [
  { value: 'diurno', label: 'Diurno (Mañana)' },
  { value: 'vespertino', label: 'Vespertino (Tarde)' },
  { value: 'nocturno', label: 'Nocturno (Noche)' },
];

const CATEGORY_OPTIONS: Array<{ value: MaintenanceCategory; label: string }> = [
  { value: 'preventivo', label: 'Preventivo' },
  { value: 'correctivo', label: 'Correctivo' },
  { value: 'limpieza', label: 'Limpieza' },
  { value: 'inspeccion', label: 'Inspección' },
  { value: 'ajuste', label: 'Ajuste' },
  { value: 'dano_externo', label: 'Daño Externo' },
];

function getTodayIso(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

export function StructuredReportForm({
  operators,
  linesCatalog,
  productsCatalog,
  saving,
  onCancel,
  onSubmit,
}: StructuredReportFormProps) {
  const activeOperators = useMemo(
    () => operators.filter((op) => op.isActive),
    [operators],
  );

  const availableLines = useMemo(
    () =>
      linesCatalog.length > 0
        ? linesCatalog.filter((l) => l.isActive).map((l) => ({ code: l.code, label: l.name }))
        : LINE_OPTIONS.map((l) => ({ code: l.code, label: l.label })),
    [linesCatalog],
  );

  const productOptions = useMemo(() => {
    const activeNames = productsCatalog.filter((p) => p.isActive).map((p) => p.name);
    return activeNames.length > 0 ? activeNames : PRODUCT_SUGGESTIONS;
  }, [productsCatalog]);

  const [reportDate, setReportDate] = useState<string>(getTodayIso);
  const [shift, setShift] = useState<ShiftType>('diurno');
  const [selectedOperatorOption, setSelectedOperatorOption] = useState<string>(
    () => activeOperators[0]?.fullName ?? '__custom__',
  );
  const [customOperatorName, setCustomOperatorName] = useState<string>('');
  const [lines, setLines] = useState<StructuredLineEntry[]>(() => [
    createLineEntry(
      availableLines[0]?.code ?? LINE_OPTIONS[0].code,
      linesCatalog,
      productsCatalog,
    ),
  ]);
  const [activities, setActivities] = useState<
    Array<StructuredMaintenanceEntry & { motorsText: string }>
  >([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveOperatorName =
    selectedOperatorOption === '__custom__' ? customOperatorName : selectedOperatorOption;

  const totalMinutes = useMemo(
    () =>
      lines.reduce(
        (sum, line) =>
          sum +
          (line.hasReport
            ? line.motorEntries.reduce((mSum, m) => mSum + (Number(m.downtimeMinutes) || 0), 0)
            : 0),
        0,
      ),
    [lines],
  );

  const handleAddLine = () => {
    const usedCodes = new Set(lines.map((l) => l.lineCode));
    const nextLine =
      availableLines.find((opt) => !usedCodes.has(opt.code)) ??
      availableLines[0] ??
      LINE_OPTIONS[0];
    setLines((prev) => [
      ...prev,
      createLineEntry(nextLine.code, linesCatalog, productsCatalog),
    ]);
    setErrorMsg(null);
  };

  const handleRemoveLine = (lineId: string) => {
    setLines((prev) => prev.filter((l) => l.id !== lineId));
    setErrorMsg(null);
  };

  const handleLineCodeChange = (lineId: string, nextCode: string) => {
    const suggestedProduct = getDefaultProductForLine(
      nextCode,
      linesCatalog,
      productsCatalog,
    );
    setLines((prev) =>
      prev.map((line) =>
        line.id === lineId
          ? {
              ...line,
              lineCode: nextCode,
              productName: suggestedProduct || line.productName,
            }
          : line,
      ),
    );
    setErrorMsg(null);
  };

  const handleToggleHasReport = (lineId: string, hasReport: boolean) => {
    setLines((prev) =>
      prev.map((line) => {
        if (line.id !== lineId) return line;
        return {
          ...line,
          hasReport,
          motorEntries:
            hasReport && line.motorEntries.length === 0
              ? [createMotorEntry(1)]
              : line.motorEntries,
        };
      }),
    );
    setErrorMsg(null);
  };

  const handleAddMotor = (lineId: string) => {
    setLines((prev) =>
      prev.map((line) => {
        if (line.id !== lineId) return line;
        const used = new Set(line.motorEntries.map((m) => m.motorNumber));
        const nextMotor =
          MOTOR_NUMBER_OPTIONS.find((n) => !used.has(n)) ?? MIN_MOTOR_NUMBER;
        return {
          ...line,
          hasReport: true,
          motorEntries: [...line.motorEntries, createMotorEntry(nextMotor)],
        };
      }),
    );
    setErrorMsg(null);
  };

  const handleUpdateMotor = (
    lineId: string,
    motorId: string,
    patch: Partial<{ motorNumber: number; downtimeMinutes: number; notes: string }>,
  ) => {
    setLines((prev) =>
      prev.map((line) =>
        line.id === lineId
          ? {
              ...line,
              motorEntries: line.motorEntries.map((m) =>
                m.id === motorId ? { ...m, ...patch } : m,
              ),
            }
          : line,
      ),
    );
    setErrorMsg(null);
  };

  const handleRemoveMotor = (lineId: string, motorId: string) => {
    setLines((prev) =>
      prev.map((line) =>
        line.id === lineId
          ? {
              ...line,
              motorEntries: line.motorEntries.filter((m) => m.id !== motorId),
            }
          : line,
      ),
    );
    setErrorMsg(null);
  };

  const handleAddMaintenance = () => {
    const defaultLine = lines[0]?.lineCode ?? LINE_OPTIONS[0].code;
    setActivities((prev) => [
      ...prev,
      { ...createMaintenanceEntry(defaultLine), motorsText: '' },
    ]);
    setErrorMsg(null);
  };

  const handleUpdateMaintenance = (
    actId: string,
    patch: Partial<StructuredMaintenanceEntry & { motorsText: string }>,
  ) => {
    setActivities((prev) =>
      prev.map((act) => {
        if (act.id !== actId) return act;
        const next = { ...act, ...patch };
        if (patch.motorsText !== undefined) {
          next.motorsAffected = parseMotorsInput(patch.motorsText).filter(
            (n) => n >= MIN_MOTOR_NUMBER && n <= MAX_MOTOR_NUMBER,
          );
        }
        return next;
      }),
    );
    setErrorMsg(null);
  };

  const handleRemoveMaintenance = (actId: string) => {
    setActivities((prev) => prev.filter((a) => a.id !== actId));
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      reportDate,
      shift,
      operatorName: effectiveOperatorName,
      lines,
      activities,
    };

    const validationError = validateStructuredReport(payload);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    try {
      setErrorMsg(null);
      const drafts = buildStructuredReportDrafts(payload);
      await onSubmit(drafts);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar el reporte');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <datalist id="alpla-product-suggestions">
        {productOptions.map((product) => (
          <option key={product} value={product} />
        ))}
      </datalist>

      {/* Cabecera: Fecha, Turno y Operador */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="structured-report-date"
            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
          >
            Fecha del reporte
          </label>
          <input
            id="structured-report-date"
            type="date"
            required
            value={reportDate}
            onChange={(e) => setReportDate(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="structured-shift"
            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
          >
            Turno trabajado
          </label>
          <select
            id="structured-shift"
            value={shift}
            onChange={(e) => setShift(e.target.value as ShiftType)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          >
            {SHIFT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="structured-operator"
            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
          >
            Operador / Responsable
          </label>
          <select
            id="structured-operator"
            value={selectedOperatorOption}
            onChange={(e) => setSelectedOperatorOption(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          >
            {activeOperators.map((op) => (
              <option key={op.id} value={op.fullName}>
                {op.fullName} ({op.roleLabel})
              </option>
            ))}
            <option value="__custom__">Otro operador...</option>
          </select>

          {selectedOperatorOption === '__custom__' && (
            <input
              type="text"
              value={customOperatorName}
              onChange={(e) => setCustomOperatorName(e.target.value)}
              placeholder="Nombre completo del operador"
              className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none"
            />
          )}
        </div>
      </div>

      {/* Sección: Líneas y paradas de motores */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Líneas y Paradas de Motores
            </h4>
            <p className="text-[11px] text-[var(--text-muted)]">
              Motores disponibles del 1 al 40. Puedes cargar varios motores por línea o indicar sin reporte de tiempo.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddLine}
            disabled={lines.length >= availableLines.length}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Agregar línea
          </button>
        </div>

        {lines.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
            No hay líneas agregadas. Haz clic en &quot;Agregar línea&quot; si deseas registrar paradas de producción.
          </div>
        ) : (
          <div className="space-y-3 max-h-[38vh] overflow-y-auto pr-1">
            {lines.map((line) => {
              const lineTotalMin = line.hasReport
                ? line.motorEntries.reduce((s, m) => s + (Number(m.downtimeMinutes) || 0), 0)
                : 0;

              return (
                <div
                  key={line.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                    <div className="sm:col-span-4">
                      <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                        Línea afectada
                      </label>
                      <select
                        value={line.lineCode}
                        onChange={(e) => handleLineCodeChange(line.id, e.target.value)}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                      >
                        {availableLines.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-5">
                      <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                        Producto corriendo
                      </label>
                      <input
                        type="text"
                        list="alpla-product-suggestions"
                        value={line.productName}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, productName: e.target.value } : l,
                            ),
                          )
                        }
                        placeholder="Ej: Coca-Cola 2 Lts"
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">
                        {line.hasReport ? `${lineTotalMin} min` : '0 min'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveLine(line.id)}
                        title="Eliminar línea"
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Quitar
                      </button>
                    </div>
                  </div>

                  {/* Selector: Con paradas vs Sin reporte de tiempo */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleHasReport(line.id, true)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        line.hasReport
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'bg-[var(--surface-card)] text-[var(--text-muted)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Con paradas de motor
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleHasReport(line.id, false)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        !line.hasReport
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-[var(--surface-card)] text-[var(--text-muted)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Sin reporte de tiempo
                    </button>
                  </div>

                  {line.hasReport ? (
                    <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3">
                      {line.motorEntries.map((motor) => (
                        <div
                          key={motor.id}
                          className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center"
                        >
                          <div className="sm:col-span-3">
                            <label className="mb-0.5 block text-[10px] text-[var(--text-muted)]">
                              Motor afectado
                            </label>
                            <select
                              value={motor.motorNumber}
                              onChange={(e) =>
                                handleUpdateMotor(line.id, motor.id, {
                                  motorNumber: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                            >
                              {MOTOR_NUMBER_OPTIONS.map((num) => (
                                <option key={num} value={num}>
                                  Motor {num}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-3">
                            <label className="mb-0.5 block text-[10px] text-[var(--text-muted)]">
                              Tiempo (min)
                            </label>
                            <input
                              type="number"
                              min={1}
                              step={1}
                              value={motor.downtimeMinutes || ''}
                              onChange={(e) =>
                                handleUpdateMotor(line.id, motor.id, {
                                  downtimeMinutes: Number(e.target.value),
                                })
                              }
                              placeholder="Ej: 15"
                              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-5">
                            <label className="mb-0.5 block text-[10px] text-[var(--text-muted)]">
                              Observación (opcional)
                            </label>
                            <input
                              type="text"
                              value={motor.notes}
                              onChange={(e) =>
                                handleUpdateMotor(line.id, motor.id, {
                                  notes: e.target.value,
                                })
                              }
                              placeholder="Ej: Atasco en banda, falla térmica..."
                              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-1 flex justify-end pt-3 sm:pt-4">
                            <button
                              type="button"
                              onClick={() => handleRemoveMotor(line.id, motor.id)}
                              disabled={line.motorEntries.length <= 1}
                              title="Eliminar motor"
                              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-rose-400 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => handleAddMotor(line.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Agregar otro motor en esta línea
                      </button>
                    </div>
                  ) : (
                    <p className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-300">
                      Esta línea se registrará sin reporte de tiempo (operación normal sin paradas).
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sección opcional: Actividades de Mantenimiento */}
      <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-violet-400" />
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Actividades de Mantenimiento (Opcional)
            </h4>
          </div>
          <button
            type="button"
            onClick={handleAddMaintenance}
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 text-xs font-medium text-violet-300 hover:bg-violet-500/20"
          >
            <Plus className="h-3.5 w-3.5" />
            Agregar mantenimiento
          </button>
        </div>

        {activities.length > 0 && (
          <div className="space-y-3">
            {activities.map((act) => (
              <div
                key={act.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 space-y-2.5"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Línea</label>
                    <select
                      value={act.lineCode}
                      onChange={(e) =>
                        handleUpdateMaintenance(act.id, { lineCode: e.target.value })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      {availableLines.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Categoría</label>
                    <select
                      value={act.category}
                      onChange={(e) =>
                        handleUpdateMaintenance(act.id, {
                          category: e.target.value as MaintenanceCategory,
                        })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      {CATEGORY_OPTIONS.map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                      Motores (1-40, sep. por coma)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={act.allMotors}
                        value={act.motorsText}
                        onChange={(e) =>
                          handleUpdateMaintenance(act.id, { motorsText: e.target.value })
                        }
                        placeholder="Ej: 4, 12, 35"
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none disabled:opacity-40"
                      />
                      <label className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                        <input
                          type="checkbox"
                          checked={act.allMotors}
                          onChange={(e) =>
                            handleUpdateMaintenance(act.id, { allMotors: e.target.checked })
                          }
                          className="rounded border-[var(--border-strong)] bg-[var(--surface-card)]"
                        />
                        Todos
                      </label>
                    </div>
                  </div>

                  <div className="sm:col-span-1 flex items-end justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveMaintenance(act.id)}
                      title="Eliminar mantenimiento"
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Descripción del trabajo realizado
                  </label>
                  <input
                    type="text"
                    value={act.description}
                    onChange={(e) =>
                      handleUpdateMaintenance(act.id, { description: e.target.value })
                    }
                    placeholder="Ej: Ajuste de sensores y limpieza de banda transportadora"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={act.isExternalDamage}
                      onChange={(e) =>
                        handleUpdateMaintenance(act.id, { isExternalDamage: e.target.checked })
                      }
                      className="rounded border-[var(--border-strong)] bg-[var(--surface-card)]"
                    />
                    Daño externo
                  </label>

                  {act.isExternalDamage && (
                    <input
                      type="text"
                      value={act.responsibleParty}
                      onChange={(e) =>
                        handleUpdateMaintenance(act.id, { responsibleParty: e.target.value })
                      }
                      placeholder="Responsable (ej: FEMSA montacargas)"
                      className="flex-1 min-w-[200px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none"
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {errorMsg && (
        <p className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
          {errorMsg}
        </p>
      )}

      {/* Footer con resumen y acciones */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
        <div className="text-xs text-[var(--text-muted)]">
          Resumen: <strong className="text-[var(--text-primary)]">{lines.length}</strong> línea(s) ·{' '}
          <strong className="text-amber-300">{totalMinutes} min</strong> totales ·{' '}
          <strong className="text-violet-300">{activities.length}</strong> mantenimiento(s)
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || (lines.length === 0 && activities.length === 0)}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? 'Guardando...' : 'Guardar reporte'}
          </button>
        </div>
      </div>
    </form>
  );
}
