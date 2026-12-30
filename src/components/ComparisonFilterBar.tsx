import { useState } from 'react';
import {
  Calendar,
  CalendarRange,
  Clock,
  Filter,
  Layers,
  Package,
  Plus,
  RotateCcw,
  Users,
} from 'lucide-react';
import type { ShiftType } from '../types/alpla';
import {
  COMPARISON_PALETTE,
  FULL_MONTHS_ES,
  MAX_COMPARISON_ENTITIES,
  type ComparisonDimension,
  type ComparisonFilterState,
  type ComparisonMonthOption,
  type ComparisonOption,
  type ComparisonPresetId,
  type TrendGranularity,
} from '../utils/comparisonMetrics';

interface ComparisonFilterBarProps {
  filters: ComparisonFilterState;
  entityOptions: ComparisonOption[];
  monthOptions: ComparisonMonthOption[];
  lineOptions: ComparisonOption[];
  operatorOptions: ComparisonOption[];
  productOptions: ComparisonOption[];
  onChange: (next: ComparisonFilterState) => void;
  onApplyPreset: (preset: ComparisonPresetId) => void;
  onResetFilters: () => void;
}

const DIMENSION_TABS: Array<{
  id: ComparisonDimension;
  label: string;
  icon: typeof CalendarRange;
}> = [
  { id: 'period', label: 'Fechas (A vs B)', icon: CalendarRange },
  { id: 'month', label: 'Por Meses', icon: Calendar },
  { id: 'line', label: 'Líneas', icon: Layers },
  { id: 'shift', label: 'Turnos', icon: Clock },
  { id: 'operator', label: 'Operadores', icon: Users },
  { id: 'product', label: 'Productos', icon: Package },
];

const SHIFT_OPTIONS: Array<{ id: ShiftType; label: string }> = [
  { id: 'diurno', label: 'Día' },
  { id: 'nocturno', label: 'Noche' },
  { id: 'vespertino', label: 'Tarde' },
];

const PRESETS: Array<{ id: ComparisonPresetId; label: string }> = [
  { id: 'last7', label: '7 días' },
  { id: 'last14', label: '14 días' },
  { id: 'last30', label: '30 días' },
  { id: 'last3m', label: '3 meses' },
  { id: 'last4m', label: '4 meses' },
  { id: 'last5m', label: '5 meses' },
  { id: 'last6m', label: '6 meses' },
  { id: 'all', label: 'Todo' },
];

export function ComparisonFilterBar({
  filters,
  entityOptions,
  monthOptions,
  lineOptions,
  operatorOptions,
  productOptions,
  onChange,
  onApplyPreset,
  onResetFilters,
}: ComparisonFilterBarProps) {
  const [showCrossFilters, setShowCrossFilters] = useState(false);
  const currentYear = new Date().getFullYear();
  const [pickerYear, setPickerYear] = useState<number>(
    monthOptions[0]?.year ?? currentYear,
  );
  const [pickerMonth, setPickerMonth] = useState<number>(
    monthOptions[0]?.month ?? new Date().getMonth() + 1,
  );

  const toggleEntity = (key: string) => {
    const exists = filters.selectedEntities.includes(key);
    let next: string[];
    if (exists) {
      next = filters.selectedEntities.filter((k) => k !== key);
    } else if (filters.selectedEntities.length < MAX_COMPARISON_ENTITIES) {
      next = [...filters.selectedEntities, key];
    } else {
      return;
    }
    onChange({ ...filters, selectedEntities: next });
  };

  const handleAddCustomMonth = () => {
    const key = `${pickerYear}-${String(pickerMonth).padStart(2, '0')}`;
    if (filters.selectedEntities.includes(key)) return;
    if (filters.selectedEntities.length >= MAX_COMPARISON_ENTITIES) return;
    onChange({
      ...filters,
      selectedEntities: [...filters.selectedEntities, key],
    });
  };

  const toggleShift = (shift: ShiftType) => {
    const exists = filters.shifts.includes(shift);
    const next = exists
      ? filters.shifts.filter((s) => s !== shift)
      : [...filters.shifts, shift];
    onChange({ ...filters, shifts: next });
  };

  const crossFilterCount =
    filters.lineFilter.length +
    filters.operatorFilter.length +
    filters.productFilter.length;

  const yearOptions = Array.from(
    new Set([
      currentYear - 2,
      currentYear - 1,
      currentYear,
      currentYear + 1,
      ...monthOptions.map((m) => m.year),
    ]),
  ).sort((a, b) => b - a);

  const allDisplayedMonths = Array.from(
    new Set([
      ...monthOptions.map((m) => m.key),
      ...(filters.dimension === 'month' ? filters.selectedEntities : []),
    ]),
  ).sort((a, b) => b.localeCompare(a));

  return (
    <section
      aria-label="Filtros de comparación"
      className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5"
    >
      {/* Fila superior: selector de dimensión y controles de granularidad */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Dimensión de comparación"
        >
          {DIMENSION_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = filters.dimension === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() =>
                  onChange({
                    ...filters,
                    dimension: tab.id,
                    selectedEntities: [],
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filtro rápido de turno siempre visible */}
          <div
            className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 text-xs"
            role="group"
            aria-label="Filtrar por turno"
          >
            <button
              type="button"
              aria-pressed={filters.shifts.length === 0}
              onClick={() => onChange({ ...filters, shifts: [] })}
              className={`rounded-md px-2 py-1 font-medium transition ${
                filters.shifts.length === 0
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Todos
            </button>
            {SHIFT_OPTIONS.map((shift) => {
              const active = filters.shifts.includes(shift.id);
              return (
                <button
                  key={shift.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleShift(shift.id)}
                  className={`rounded-md px-2 py-1 font-medium transition ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {shift.label}
                </button>
              );
            })}
          </div>

          <div
            className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 text-xs"
            role="group"
            aria-label="Granularidad temporal"
          >
            {(
              [
                ['day', 'Día'],
                ['week', 'Semana'],
                ['month', 'Mes'],
              ] as Array<[TrendGranularity, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChange({ ...filters, granularity: id })}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  filters.granularity === id
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCrossFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              showCrossFilters || crossFilterCount > 0
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            Filtros cruzados
            {crossFilterCount > 0 && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px]">
                {crossFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onResetFilters}
            title="Restablecer filtros"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpiar
          </button>
        </div>
      </div>

      {/* Controles específicos del modo Por Meses */}
      {filters.dimension === 'month' && (
        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                Selecciona los meses a comparar (ej. Enero, Febrero, Marzo · máx.{' '}
                <strong className="text-white">{MAX_COMPARISON_ENTITIES}</strong>):
              </p>
              <p className="text-[10px] text-[var(--text-muted)]">
                Si no seleccionas ninguno, se comparan automáticamente los últimos meses con datos.
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Agregar otro mes
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Seleccionar mes"
                    value={pickerMonth}
                    onChange={(e) => setPickerMonth(Number(e.target.value))}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {FULL_MONTHS_ES.map((mName, idx) => (
                      <option key={mName} value={idx + 1}>
                        {mName}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Seleccionar año"
                    value={pickerYear}
                    onChange={(e) => setPickerYear(Number(e.target.value))}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {yearOptions.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddCustomMonth}
                    disabled={filters.selectedEntities.length >= MAX_COMPARISON_ENTITIES}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] transition hover:bg-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Meses disponibles">
            {allDisplayedMonths.length === 0 ? (
              <span className="text-xs text-[var(--text-muted)]">
                No hay meses con reportes aún. Usa el selector superior para agregar meses.
              </span>
            ) : (
              allDisplayedMonths.map((mKey) => {
                const opt = monthOptions.find((m) => m.key === mKey);
                const [yrStr, moStr] = mKey.split('-');
                const label =
                  opt?.label ?? `${FULL_MONTHS_ES[Number(moStr) - 1] ?? moStr} ${yrStr}`;
                const selectedIdx = filters.selectedEntities.indexOf(mKey);
                const isSelected = selectedIdx >= 0;
                const dotColor = isSelected
                  ? COMPARISON_PALETTE[selectedIdx % COMPARISON_PALETTE.length]
                  : undefined;
                const limitReached =
                  !isSelected && filters.selectedEntities.length >= MAX_COMPARISON_ENTITIES;

                return (
                  <button
                    key={mKey}
                    type="button"
                    disabled={limitReached}
                    aria-pressed={isSelected}
                    onClick={() => toggleEntity(mKey)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      isSelected
                        ? 'border-[var(--border-strong)] bg-[var(--surface-muted)] text-white shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {dotColor && (
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                    )}
                    <span>{label}</span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {opt?.count ?? 0}
                    </span>
                  </button>
                );
              })
            )}
            {filters.selectedEntities.length > 0 && (
              <button
                type="button"
                onClick={() => onChange({ ...filters, selectedEntities: [] })}
                className="ml-2 text-[11px] text-[var(--accent)] hover:text-[var(--accent)]"
              >
                Limpiar selección
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fila de rangos de fechas y presets (para los demás modos) */}
      {filters.dimension !== 'month' && (
        <div className="flex flex-wrap items-end gap-3 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="space-y-1">
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                {filters.dimension === 'period' ? 'Período A · Desde' : 'Desde'}
              </label>
              <input
                type="date"
                aria-label="Fecha inicial período A"
                value={filters.rangeA.from}
                onChange={(e) =>
                  onChange({
                    ...filters,
                    rangeA: { ...filters.rangeA, from: e.target.value },
                  })
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                {filters.dimension === 'period' ? 'Período A · Hasta' : 'Hasta'}
              </label>
              <input
                type="date"
                aria-label="Fecha final período A"
                value={filters.rangeA.to}
                onChange={(e) =>
                  onChange({
                    ...filters,
                    rangeA: { ...filters.rangeA, to: e.target.value },
                  })
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          {filters.dimension === 'period' && (
            <div className="flex flex-wrap items-center gap-2 border-l border-[var(--border-subtle)] pl-3">
              <div className="space-y-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                  Período B · Desde
                </label>
                <input
                  type="date"
                  aria-label="Fecha inicial período B"
                  value={filters.rangeB?.from ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...filters,
                      rangeB: {
                        from: e.target.value,
                        to: filters.rangeB?.to ?? e.target.value,
                      },
                    })
                  }
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                  Período B · Hasta
                </label>
                <input
                  type="date"
                  aria-label="Fecha final período B"
                  value={filters.rangeB?.to ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...filters,
                      rangeB: {
                        from: filters.rangeB?.from ?? e.target.value,
                        to: e.target.value,
                      },
                    })
                  }
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Presets:
            </span>
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.id)}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Selector de entidades (hasta 5) para Líneas / Operadores / Productos */}
      {filters.dimension !== 'period' && filters.dimension !== 'month' && (
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--text-muted)]">
              Selecciona hasta <strong className="text-[var(--text-primary)]">{MAX_COMPARISON_ENTITIES}</strong>{' '}
              elementos para comparar (vacío = top {MAX_COMPARISON_ENTITIES} con mayor tiempo de parada):
            </span>
            {filters.selectedEntities.length > 0 && (
              <button
                type="button"
                onClick={() => onChange({ ...filters, selectedEntities: [] })}
                className="text-[11px] text-[var(--accent)] hover:text-[var(--accent)]"
              >
                Usar top automático
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Entidades a comparar">
            {entityOptions.length === 0 ? (
              <span className="text-xs text-[var(--text-muted)]">Sin opciones disponibles.</span>
            ) : (
              entityOptions.map((opt) => {
                const selectedIdx = filters.selectedEntities.indexOf(opt.key);
                const isSelected = selectedIdx >= 0;
                const dotColor = isSelected
                  ? COMPARISON_PALETTE[selectedIdx % COMPARISON_PALETTE.length]
                  : undefined;
                const limitReached =
                  !isSelected && filters.selectedEntities.length >= MAX_COMPARISON_ENTITIES;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={limitReached}
                    aria-pressed={isSelected}
                    onClick={() => toggleEntity(opt.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      isSelected
                        ? 'border-[var(--border-strong)] bg-[var(--surface-muted)] text-white shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {dotColor && (
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                    )}
                    <span>{opt.label}</span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">{opt.count}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Filtros cruzados desplegables */}
      {showCrossFilters && (
        <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Filtrar línea
            </label>
            <select
              aria-label="Filtro cruzado de línea"
              value={filters.lineFilter[0] ?? 'all'}
              onChange={(e) =>
                onChange({
                  ...filters,
                  lineFilter: e.target.value === 'all' ? [] : [e.target.value],
                })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="all">Todas las líneas</option>
              {lineOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Filtrar operador
            </label>
            <select
              aria-label="Filtro cruzado de operador"
              value={filters.operatorFilter[0] ?? 'all'}
              onChange={(e) =>
                onChange({
                  ...filters,
                  operatorFilter: e.target.value === 'all' ? [] : [e.target.value],
                })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="all">Todos los operadores</option>
              {operatorOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Filtrar producto
            </label>
            <select
              aria-label="Filtro cruzado de producto"
              value={filters.productFilter[0] ?? 'all'}
              onChange={(e) =>
                onChange({
                  ...filters,
                  productFilter: e.target.value === 'all' ? [] : [e.target.value],
                })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="all">Todos los productos</option>
              {productOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </section>
  );
}
