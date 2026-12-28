import { useState } from 'react';
import { CalendarRange, Filter, Layers, Package, RotateCcw, Users } from 'lucide-react';
import type { ShiftType } from '../types/alpla';
import {
  COMPARISON_PALETTE,
  MAX_COMPARISON_ENTITIES,
  type ComparisonDimension,
  type ComparisonFilterState,
  type ComparisonOption,
  type TrendGranularity,
} from '../utils/comparisonMetrics';

interface ComparisonFilterBarProps {
  filters: ComparisonFilterState;
  entityOptions: ComparisonOption[];
  lineOptions: ComparisonOption[];
  operatorOptions: ComparisonOption[];
  productOptions: ComparisonOption[];
  onChange: (next: ComparisonFilterState) => void;
  onApplyPreset: (preset: 'last7' | 'last14' | 'last30' | 'all') => void;
  onResetFilters: () => void;
}

const DIMENSION_TABS: Array<{
  id: ComparisonDimension;
  label: string;
  icon: typeof CalendarRange;
}> = [
  { id: 'period', label: 'Fechas (A vs B)', icon: CalendarRange },
  { id: 'line', label: 'Líneas', icon: Layers },
  { id: 'operator', label: 'Operadores', icon: Users },
  { id: 'product', label: 'Productos', icon: Package },
];

const SHIFT_OPTIONS: Array<{ id: ShiftType; label: string }> = [
  { id: 'diurno', label: 'Mañana' },
  { id: 'vespertino', label: 'Tarde' },
  { id: 'nocturno', label: 'Noche' },
];

export function ComparisonFilterBar({
  filters,
  entityOptions,
  lineOptions,
  operatorOptions,
  productOptions,
  onChange,
  onApplyPreset,
  onResetFilters,
}: ComparisonFilterBarProps) {
  const [showCrossFilters, setShowCrossFilters] = useState(false);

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
    filters.productFilter.length +
    filters.shifts.length;

  return (
    <section
      aria-label="Filtros de comparación"
      className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5"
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
                    ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                    : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs"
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
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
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
                : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800'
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
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpiar
          </button>
        </div>
      </div>

      {/* Fila de rangos de fechas y presets */}
      <div className="flex flex-wrap items-end gap-3 border-t border-slate-800/80 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="space-y-1">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-sky-300">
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
              className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-sky-300">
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
              className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>

        {filters.dimension === 'period' && (
          <div className="flex flex-wrap items-center gap-2 border-l border-slate-800 pl-3">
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
                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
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
                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] uppercase tracking-wider text-slate-500">
            Presets:
          </span>
          {(
            [
              ['last7', '7 días'],
              ['last14', '14 días'],
              ['last30', '30 días'],
              ['all', 'Todo el histórico'],
            ] as const
          ).map(([presetId, label]) => (
            <button
              key={presetId}
              type="button"
              onClick={() => onApplyPreset(presetId)}
              className="rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Selector de entidades (hasta 5) cuando no es modo Período */}
      {filters.dimension !== 'period' && (
        <div className="space-y-2 border-t border-slate-800/80 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              Selecciona hasta <strong className="text-slate-200">{MAX_COMPARISON_ENTITIES}</strong>{' '}
              elementos para comparar (vacío = top {MAX_COMPARISON_ENTITIES} con mayor tiempo de parada):
            </span>
            {filters.selectedEntities.length > 0 && (
              <button
                type="button"
                onClick={() => onChange({ ...filters, selectedEntities: [] })}
                className="text-[11px] text-sky-400 hover:text-sky-300"
              >
                Usar top automático
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Entidades a comparar">
            {entityOptions.length === 0 ? (
              <span className="text-xs text-slate-500">Sin opciones disponibles.</span>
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
                        ? 'border-slate-600 bg-slate-800 text-white shadow-sm'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {dotColor && (
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                    )}
                    <span>{opt.label}</span>
                    <span className="font-mono text-[10px] text-slate-500">{opt.count}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Filtros cruzados desplegables */}
      {showCrossFilters && (
        <div className="grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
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
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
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
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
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
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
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
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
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
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value="all">Todos los productos</option>
              {productOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Turnos
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SHIFT_OPTIONS.map((shift) => {
                const active = filters.shifts.includes(shift.id);
                return (
                  <button
                    key={shift.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleShift(shift.id)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {shift.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
