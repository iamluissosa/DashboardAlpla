import { useMemo, useState } from 'react';
import { GitCompareArrows } from 'lucide-react';
import type { DailyReport, KpiTarget } from '../types/alpla';
import {
  buildComparisonDataset,
  buildPresetRanges,
  extractComparisonOptions,
  extractMonthOptions,
  getAvailableDateBounds,
  type ComparisonFilterState,
  type ComparisonPresetId,
} from '../utils/comparisonMetrics';
import type { ShiftDurationMap } from '../utils/shiftConfig';
import { CategoryComparisonChart } from './CategoryComparisonChart';
import { ComparisonFilterBar } from './ComparisonFilterBar';
import { ComparisonKpiStrip } from './ComparisonKpiStrip';
import { EfficiencyMatrix } from './EfficiencyMatrix';
import { FailureTrendChart } from './FailureTrendChart';

interface ComparisonModuleProps {
  reports: DailyReport[];
  shiftDurationMap?: ShiftDurationMap;
  kpiTargets?: KpiTarget[];
}

export function ComparisonModule({
  reports,
  shiftDurationMap,
  kpiTargets = [],
}: ComparisonModuleProps) {
  const bounds = useMemo(() => getAvailableDateBounds(reports), [reports]);

  const [filters, setFilters] = useState<ComparisonFilterState>(() => {
    const initial = buildPresetRanges(reports, 'all');
    return {
      dimension: 'line',
      granularity: 'day',
      rangeA: bounds,
      rangeB: initial.rangeB,
      selectedEntities: [],
      lineFilter: [],
      operatorFilter: [],
      productFilter: [],
      shifts: [],
    };
  });

  const lineOptions = useMemo(
    () => extractComparisonOptions(reports, 'line'),
    [reports],
  );
  const shiftOptions = useMemo(
    () => extractComparisonOptions(reports, 'shift'),
    [reports],
  );
  const operatorOptions = useMemo(
    () => extractComparisonOptions(reports, 'operator'),
    [reports],
  );
  const productOptions = useMemo(
    () => extractComparisonOptions(reports, 'product'),
    [reports],
  );
  const monthOptions = useMemo(() => extractMonthOptions(reports), [reports]);

  const entityOptions =
    filters.dimension === 'line'
      ? lineOptions
      : filters.dimension === 'shift'
        ? shiftOptions
        : filters.dimension === 'operator'
          ? operatorOptions
          : filters.dimension === 'product'
            ? productOptions
            : [];

  const dataset = useMemo(
    () => buildComparisonDataset(reports, filters, undefined, shiftDurationMap),
    [reports, filters, shiftDurationMap],
  );

  const handleApplyPreset = (preset: ComparisonPresetId) => {
    if (filters.dimension === 'period') {
      const { rangeA, rangeB } = buildPresetRanges(reports, preset);
      setFilters((prev) => ({ ...prev, rangeA, rangeB }));
      return;
    }

    if (preset === 'all') {
      setFilters((prev) => ({ ...prev, rangeA: bounds }));
      return;
    }

    const { rangeA } = buildPresetRanges(reports, preset);
    setFilters((prev) => ({ ...prev, rangeA }));
  };

  const handleResetFilters = () => {
    const initial = buildPresetRanges(reports, 'all');
    setFilters({
      dimension: filters.dimension,
      granularity: 'day',
      rangeA: filters.dimension === 'period' ? initial.rangeA : bounds,
      rangeB: initial.rangeB,
      selectedEntities: [],
      lineFilter: [],
      operatorFilter: [],
      productFilter: [],
      shifts: [],
    });
  };

  const matrixTitle =
    filters.dimension === 'period'
      ? 'Comparativa de Eficiencia entre Períodos'
      : filters.dimension === 'month'
        ? 'Comparativa de Eficiencia por Mes'
        : filters.dimension === 'line'
          ? 'Análisis de Eficiencia por Línea'
          : filters.dimension === 'shift'
            ? 'Análisis de Eficiencia por Turno (Día vs Noche)'
            : filters.dimension === 'operator'
              ? 'Análisis de Eficiencia por Operador'
              : 'Análisis de Eficiencia por Producto';

  if (reports.filter((r) => r.reportType === 'produccion').length === 0) {
    return (
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-6 py-16 text-center">
        <GitCompareArrows className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
        <h2 className="mt-3 text-base font-semibold text-white">
          Sin reportes de producción para comparar
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Importa o registra reportes diarios de producción para habilitar las comparativas y
          tendencias de fallas.
        </p>
      </section>
    );
  }

  const activeLineCode =
    filters.lineFilter.length === 1
      ? filters.lineFilter[0]
      : filters.dimension === 'line' && filters.selectedEntities.length === 1
        ? filters.selectedEntities[0]
        : undefined;
  const activeShift = filters.shifts.length === 1 ? filters.shifts[0] : undefined;

  return (
    <div className="space-y-5">
      <ComparisonFilterBar
        filters={filters}
        entityOptions={entityOptions}
        monthOptions={monthOptions}
        lineOptions={lineOptions}
        operatorOptions={operatorOptions}
        productOptions={productOptions}
        onChange={setFilters}
        onApplyPreset={handleApplyPreset}
        onResetFilters={handleResetFilters}
      />

      <ComparisonKpiStrip entities={dataset.entities} deltaAB={dataset.deltaAB} />

      <FailureTrendChart
        entities={dataset.entities}
        points={dataset.trendPoints}
        kpiTargets={kpiTargets}
        activeLineCode={activeLineCode}
        activeShift={activeShift}
      />

      <EfficiencyMatrix
        entities={dataset.entities}
        title={matrixTitle}
        kpiTargets={kpiTargets}
        dimension={filters.dimension}
        activeLineCode={activeLineCode}
        activeShift={activeShift}
      />

      <CategoryComparisonChart
        entities={dataset.entities}
        categoryRows={dataset.categoryRows}
        speedTierRows={dataset.speedTierRows}
      />
    </div>
  );
}
