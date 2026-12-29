import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  RotateCcw,
  Send,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type {
  OperatorProfile,
  ParsedReportDraft,
  ProductCatalogItem,
  ProductionLine,
  ShiftType,
  StopCategory,
} from '../types/alpla';
import { STOP_CATEGORY_LABELS } from '../utils/chartMetrics';
import { LINE_OPTIONS } from '../utils/reportEditor';
import {
  buildMobileStopDraft,
  createMobileStopItem,
  getTodayIsoLocal,
  inferDefaultShift,
  MOBILE_DRAFT_STORAGE_KEY,
  type MobileStopDraftState,
  type MobileStopItem,
  validateMobileStopDraft,
} from '../utils/mobileStopBuilder';
import {
  getDefaultProductForLine,
  MOTOR_NUMBER_OPTIONS,
  PRODUCT_SUGGESTIONS,
} from '../utils/structuredReportBuilder';

interface MobileStopCaptureProps {
  operators: OperatorProfile[];
  linesCatalog: ProductionLine[];
  productsCatalog: ProductCatalogItem[];
  currentUserName?: string;
  onSaveDrafts: (drafts: ParsedReportDraft[]) => Promise<void>;
  onNavigateToLog: () => void;
}

const SHIFT_OPTIONS: Array<{ value: ShiftType; label: string; hours: string }> = [
  { value: 'diurno', label: 'Diurno', hours: '06:00 - 14:00' },
  { value: 'vespertino', label: 'Vespertino', hours: '14:00 - 22:00' },
  { value: 'nocturno', label: 'Nocturno', hours: '22:00 - 06:00' },
];

const QUICK_MINUTES = [5, 10, 15, 30, 60];

const STOP_CATEGORIES = Object.entries(STOP_CATEGORY_LABELS) as Array<[StopCategory, string]>;

function readSavedDraft(): MobileStopDraftState | null {
  try {
    const raw = localStorage.getItem(MOBILE_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MobileStopDraftState;
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function MobileStopCapture({
  operators,
  linesCatalog,
  productsCatalog,
  currentUserName,
  onSaveDrafts,
  onNavigateToLog,
}: MobileStopCaptureProps) {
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

  const initialOperator = useMemo(() => {
    if (currentUserName) {
      const matched = activeOperators.find(
        (op) => op.fullName.toLowerCase() === currentUserName.toLowerCase(),
      );
      if (matched) return matched.fullName;
    }
    return activeOperators[0]?.fullName ?? currentUserName ?? '';
  }, [activeOperators, currentUserName]);

  const [savedDraft] = useState<MobileStopDraftState | null>(() => readSavedDraft());

  const [reportDate, setReportDate] = useState<string>(
    () => savedDraft?.reportDate || getTodayIsoLocal(),
  );
  const [shift, setShift] = useState<ShiftType>(
    () => savedDraft?.shift || inferDefaultShift(),
  );
  const [operatorName, setOperatorName] = useState<string>(
    () => savedDraft?.operatorName || initialOperator,
  );
  const [customOperator, setCustomOperator] = useState<boolean>(() => {
    const name = savedDraft?.operatorName || initialOperator;
    return Boolean(name) && !activeOperators.some((op) => op.fullName === name);
  });
  const [items, setItems] = useState<MobileStopItem[]>(
    () =>
      savedDraft?.items ?? [
        createMobileStopItem(
          availableLines[0]?.code ?? LINE_OPTIONS[0].code,
          linesCatalog,
          productsCatalog,
        ),
      ],
  );

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<{
    linesCount: number;
    totalMinutes: number;
  } | null>(null);

  useEffect(() => {
    try {
      const payload: MobileStopDraftState = {
        reportDate,
        shift,
        operatorName,
        items,
      };
      localStorage.setItem(MOBILE_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignorar errores de cuota de almacenamiento
    }
  }, [reportDate, shift, operatorName, items]);

  const totalMinutes = useMemo(
    () =>
      items.reduce(
        (acc, item) => acc + (item.hasStop ? Math.max(0, Number(item.downtimeMinutes) || 0) : 0),
        0,
      ),
    [items],
  );

  const updateItem = (id: string, patch: Partial<MobileStopItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    setErrorMsg(null);
  };

  const handleSelectLine = (id: string, lineCode: string) => {
    const defaultProduct = getDefaultProductForLine(lineCode, linesCatalog, productsCatalog);
    updateItem(id, {
      lineCode,
      productName: defaultProduct || productOptions[0] || '',
    });
  };

  const handleToggleMotor = (id: string, motorNumber: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const exists = item.motors.includes(motorNumber);
        const nextMotors = exists
          ? item.motors.filter((m) => m !== motorNumber)
          : [...item.motors, motorNumber].sort((a, b) => a - b);
        return { ...item, motors: nextMotors };
      }),
    );
    setErrorMsg(null);
  };

  const handleAddItem = () => {
    const used = new Set(items.map((i) => i.lineCode));
    const nextLine =
      availableLines.find((l) => !used.has(l.code))?.code ??
      availableLines[0]?.code ??
      LINE_OPTIONS[0].code;
    setItems((prev) => [...prev, createMobileStopItem(nextLine, linesCatalog, productsCatalog)]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleResetForm = () => {
    const freshItem = createMobileStopItem(
      availableLines[0]?.code ?? LINE_OPTIONS[0].code,
      linesCatalog,
      productsCatalog,
    );
    setReportDate(getTodayIsoLocal());
    setShift(inferDefaultShift());
    setItems([freshItem]);
    setErrorMsg(null);
    setSavedSuccess(null);
    try {
      localStorage.removeItem(MOBILE_DRAFT_STORAGE_KEY);
    } catch {
      // Ignorar
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const state: MobileStopDraftState = {
      reportDate,
      shift,
      operatorName,
      items,
    };

    const validationError = validateMobileStopDraft(state);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const draft = buildMobileStopDraft(state);
      await onSaveDrafts([draft]);
      setSavedSuccess({
        linesCount: items.length,
        totalMinutes,
      });
      const freshItem = createMobileStopItem(
        availableLines[0]?.code ?? LINE_OPTIONS[0].code,
        linesCatalog,
        productsCatalog,
      );
      setItems([freshItem]);
      try {
        localStorage.removeItem(MOBILE_DRAFT_STORAGE_KEY);
      } catch {
        // Ignorar
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la parada. Tu borrador quedó guardado localmente para reintentar.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (savedSuccess) {
    return (
      <section className="mx-auto max-w-lg space-y-5 rounded-2xl border border-emerald-500/30 bg-[var(--surface-card)] p-6 text-center shadow-xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-white">Parada registrada con éxito</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Se guardaron {savedSuccess.linesCount}{' '}
            {savedSuccess.linesCount === 1 ? 'línea' : 'líneas'} ({savedSuccess.totalMinutes} min
            totales) en el turno {shift}.
          </p>
        </div>
        <div className="flex flex-col gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setSavedSuccess(null)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white transition active:scale-[0.99] hover:bg-[var(--accent)]"
          >
            <Plus className="h-4 w-4" />
            Registrar otra parada
          </button>
          <button
            type="button"
            onClick={onNavigateToLog}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-sm font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
          >
            Ver bitácora de paradas
          </button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-lg space-y-4 pb-28">
      {/* Cabecera compacta móvil */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">Registro Rápido de Paradas</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Borrador guardado automáticamente en este dispositivo
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleResetForm}
          title="Limpiar formulario"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      {/* Bloque 1: Contexto del Turno */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
        <h3 className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          1. Datos del turno
        </h3>

        <div className="space-y-1.5">
          <label htmlFor="mob-date" className="block text-xs font-medium text-[var(--text-secondary)]">
            Fecha de producción
          </label>
          <input
            id="mob-date"
            type="date"
            value={reportDate}
            onChange={(e) => setReportDate(e.target.value)}
            className="min-h-[46px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-base text-white focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-secondary)]">Turno</span>
          <div className="grid grid-cols-3 gap-2">
            {SHIFT_OPTIONS.map((opt) => {
              const active = shift === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setShift(opt.value)}
                  className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span className="text-xs font-semibold">{opt.label}</span>
                  <span className="text-[10px] opacity-75">{opt.hours}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="mob-operator" className="block text-xs font-medium text-[var(--text-secondary)]">
              Operador / Responsable
            </label>
            {activeOperators.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCustomOperator((prev) => !prev);
                  if (customOperator && activeOperators[0]) {
                    setOperatorName(activeOperators[0].fullName);
                  }
                }}
                className="text-[11px] font-medium text-[var(--accent)] hover:text-[var(--accent)]"
              >
                {customOperator ? 'Elegir de lista' : 'Escribir otro nombre'}
              </button>
            )}
          </div>

          {!customOperator && activeOperators.length > 0 ? (
            <select
              id="mob-operator"
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-base text-white focus:border-[var(--accent)] focus:outline-none"
            >
              {activeOperators.map((op) => (
                <option key={op.id} value={op.fullName}>
                  {op.fullName}
                </option>
              ))}
            </select>
          ) : (
            <input
              id="mob-operator"
              type="text"
              placeholder="Nombre completo del operador"
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-base text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          )}
        </div>
      </section>

      {/* Bloque 2: Líneas y Paradas */}
      {items.map((item, idx) => (
        <section
          key={item.id}
          className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                Línea #{idx + 1}
              </h3>
            </div>
            {items.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemoveItem(item.id)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Quitar
              </button>
            )}
          </div>

          {/* Selector táctil de línea */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">Selecciona la línea</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {availableLines.map((line) => {
                const selected = item.lineCode === line.code;
                return (
                  <button
                    key={line.code}
                    type="button"
                    onClick={() => handleSelectLine(item.id, line.code)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {line.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Producto */}
          <div className="space-y-1.5">
            <label
              htmlFor={`mob-product-${item.id}`}
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Producto en corrida
            </label>
            <input
              id={`mob-product-${item.id}`}
              list={`mob-products-list-${item.id}`}
              type="text"
              value={item.productName}
              onChange={(e) => updateItem(item.id, { productName: e.target.value })}
              placeholder="Ej. Coca-Cola 2 Lts"
              className="min-h-[46px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-base text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            <datalist id={`mob-products-list-${item.id}`}>
              {productOptions.map((prod) => (
                <option key={prod} value={prod} />
              ))}
            </datalist>
          </div>

          {/* Estado: Con parada / Sin parada */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => updateItem(item.id, { hasStop: true })}
              className={`min-h-[46px] rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                item.hasStop
                  ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)]'
              }`}
            >
              Hubo parada
            </button>
            <button
              type="button"
              onClick={() =>
                updateItem(item.id, {
                  hasStop: false,
                  motors: [],
                  downtimeMinutes: 0,
                })
              }
              className={`min-h-[46px] rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                !item.hasStop
                  ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)]'
              }`}
            >
              Sin parada (Normal)
            </button>
          </div>

          {item.hasStop && (
            <div className="space-y-4 border-t border-[var(--border-subtle)] pt-3">
              {/* Motores táctiles */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Motores afectados ({item.motors.length} selec.)
                  </span>
                  {item.motors.length > 0 && (
                    <button
                      type="button"
                      onClick={() => updateItem(item.id, { motors: [] })}
                      className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">
                  {MOTOR_NUMBER_OPTIONS.map((num) => {
                    const selected = item.motors.includes(num);
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => handleToggleMotor(item.id, num)}
                        className={`flex min-h-[42px] items-center justify-center rounded-lg border text-xs font-semibold transition ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        M{num}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Minutos de parada + botones rápidos */}
              <div className="space-y-2">
                <label
                  htmlFor={`mob-mins-${item.id}`}
                  className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
                >
                  <Clock className="h-3.5 w-3.5 text-amber-400" />
                  Tiempo de parada (minutos)
                </label>
                <input
                  id={`mob-mins-${item.id}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={item.downtimeMinutes || ''}
                  onChange={(e) =>
                    updateItem(item.id, {
                      downtimeMinutes: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  placeholder="0"
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-base font-semibold text-white focus:border-[var(--accent)] focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_MINUTES.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        updateItem(item.id, {
                          downtimeMinutes: (Number(item.downtimeMinutes) || 0) + mins,
                        })
                      }
                      className="min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                    >
                      +{mins}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Categoría de parada */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Categoría de la falla
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {STOP_CATEGORIES.map(([catKey, catLabel]) => {
                    const selected = item.stopCategory === catKey;
                    return (
                      <button
                        key={catKey}
                        type="button"
                        onClick={() => updateItem(item.id, { stopCategory: catKey })}
                        className={`min-h-[42px] rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {catLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Causa raíz y notas */}
              <div className="space-y-2">
                <label
                  htmlFor={`mob-cause-${item.id}`}
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Causa raíz / Observación (opcional)
                </label>
                <input
                  id={`mob-cause-${item.id}`}
                  type="text"
                  value={item.rootCause}
                  onChange={(e) => updateItem(item.id, { rootCause: e.target.value })}
                  placeholder="Ej. Sensor obstruido, cambio de banda..."
                  className="min-h-[46px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-base text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={item.notes}
                  onChange={(e) => updateItem(item.id, { notes: e.target.value })}
                  placeholder="Notas adicionales de turno (opcional)"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-base text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>
          )}
        </section>
      ))}

      <button
        type="button"
        onClick={handleAddItem}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3 text-sm font-medium text-[var(--accent)] transition hover:border-[var(--accent-border)] hover:bg-[var(--surface-hover)]"
      >
        <Plus className="h-4 w-4" />
        Agregar otra línea en este turno
      </button>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3.5 text-xs text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Barra fija inferior para enviar con el pulgar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 backdrop-blur lg:static lg:rounded-2xl lg:border lg:p-4">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-[var(--text-muted)]">
              {items.length} {items.length === 1 ? 'línea' : 'líneas'}
            </p>
            <p className="text-sm font-bold text-white">{totalMinutes} min totales</p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[48px] flex-1 max-w-[230px] items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-white shadow-lg transition active:scale-[0.99] hover:bg-[var(--accent)] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {saving ? 'Guardando...' : 'Guardar Parada'}
          </button>
        </div>
      </div>
    </form>
  );
}
