import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Download,
  Minus,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { KpiTarget, ShiftType } from '../types/alpla';
import type {
  ComparisonDimension,
  EntityEfficiencySummary,
} from '../utils/comparisonMetrics';
import { buildComparisonCsv, downloadCsvFile } from '../utils/csvExport';
import { evaluateKpiTarget, formatKpiRule, resolveKpiTarget } from '../utils/kpiTargets';

interface EfficiencyMatrixProps {
  entities: EntityEfficiencySummary[];
  title: string;
  kpiTargets?: KpiTarget[];
  dimension?: ComparisonDimension;
  activeLineCode?: string;
  activeShift?: ShiftType;
}

type SortKey =
  | 'efficiencyScore'
  | 'availabilityPct'
  | 'continuityRate'
  | 'downtimeMinutes'
  | 'mttrMinutes'
  | 'mtbfMinutes'
  | 'stopsPer100h';

export function EfficiencyMatrix({
  entities,
  title,
  kpiTargets = [],
  dimension,
  activeLineCode,
  activeShift,
}: EfficiencyMatrixProps) {
  const [sortKey, setSortKey] = useState<SortKey>('efficiencyScore');
  const [sortDesc, setSortDesc] = useState(true);
  const [showKpiBadges, setShowKpiBadges] = useState(true);
  const hasActiveKpis = kpiTargets.some((t) => t.isActive);

  const sorted = useMemo(() => {
    const copy = [...entities];
    copy.sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortDesc ? -diff : diff;
    });
    return copy;
  }, [entities, sortKey, sortDesc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc((v) => !v);
    } else {
      setSortKey(key);
      setSortDesc(key !== 'downtimeMinutes' && key !== 'mttrMinutes' && key !== 'stopsPer100h');
    }
  };

  const handleExport = () => {
    const csv = buildComparisonCsv(sorted);
    downloadCsvFile(`comparativa-alpla-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Índice compuesto: 50% Disponibilidad + 30% Continuidad + 20% Contención MTTR
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasActiveKpis && (
            <button
              type="button"
              aria-pressed={showKpiBadges}
              onClick={() => setShowKpiBadges((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                showKpiBadges
                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              Comparar KPI
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            disabled={sorted.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </button>
        </div>
      </div>

      {sorted.length === 0 ? (
        <p className="py-10 text-center text-sm text-[var(--text-muted)]">
          Sin datos suficientes para calcular la matriz de eficiencia.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2.5 pr-3 font-semibold">Entidad</th>
                <th className="px-2 py-2.5 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('efficiencyScore')}
                    className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                  >
                    Eficiencia <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-2 py-2.5 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('availabilityPct')}
                    className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                  >
                    Disponib. <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-2 py-2.5 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('continuityRate')}
                    className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                  >
                    Continuidad <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-2 py-2.5 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('downtimeMinutes')}
                    className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                  >
                    Parada <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-2 py-2.5 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('mttrMinutes')}
                    className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                  >
                    MTTR <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-2 py-2.5 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('mtbfMinutes')}
                    className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                  >
                    MTBF <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-2 py-2.5 font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSort('stopsPer100h')}
                    className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                  >
                    Fallas/100h <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-2 py-2.5 font-semibold">Tendencia</th>
                <th className="py-2.5 pl-2 font-semibold">Causa principal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {sorted.map((ent) => {
                const scoreColor =
                  ent.efficiencyScore >= 85
                    ? 'bg-emerald-400'
                    : ent.efficiencyScore >= 65
                      ? 'bg-amber-400'
                      : 'bg-rose-400';

                const TrendIcon =
                  ent.trendDirection === 'improving'
                    ? TrendingDown
                    : ent.trendDirection === 'worsening'
                      ? TrendingUp
                      : Minus;
                const trendBadge =
                  ent.trendDirection === 'improving'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : ent.trendDirection === 'worsening'
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)]';
                const trendText =
                  ent.trendDirection === 'improving'
                    ? 'Mejorando'
                    : ent.trendDirection === 'worsening'
                      ? 'Empeorando'
                      : 'Estable';

                const entityLineCode =
                  dimension === 'line' ? ent.key : activeLineCode;
                const entityShift =
                  dimension === 'shift' ? (ent.key as ShiftType) : activeShift;
                const availTarget = resolveKpiTarget(kpiTargets, 'availabilityPct', {
                  lineCode: entityLineCode,
                  shift: entityShift,
                });
                const contTarget = resolveKpiTarget(kpiTargets, 'continuityRate', {
                  lineCode: entityLineCode,
                  shift: entityShift,
                });
                const downTarget = resolveKpiTarget(kpiTargets, 'downtimeMinutes', {
                  lineCode: entityLineCode,
                  shift: entityShift,
                });
                const mttrTarget = resolveKpiTarget(kpiTargets, 'mttrMinutes', {
                  lineCode: entityLineCode,
                  shift: entityShift,
                });

                const renderKpiDot = (ok: boolean, label: string) => (
                  <span
                    title={`${ok ? 'Cumple' : 'Excede'} meta KPI (${label})`}
                    className={`ml-1 inline-block h-1.5 w-1.5 rounded-full align-middle ${
                      ok ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                );

                return (
                  <tr key={ent.key} className="transition hover:bg-[var(--surface-hover)]">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: ent.color }}
                        />
                        <div>
                          <div className="font-medium text-white">{ent.label}</div>
                          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                            <span>{ent.totalLineShifts} líneas-turno</span>
                            {ent.sampleSizeWarning && (
                              <span
                                title="Muestra pequeña (menos de 3 líneas-turno): interpretar con cautela"
                                className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1 py-0.5 text-amber-300"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                n&lt;3
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex items-center gap-2">
                        <span className="w-10 font-mono font-bold tabular-nums text-white">
                          {ent.efficiencyScore}
                        </span>
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                          <div
                            className={`h-full rounded-full ${scoreColor}`}
                            style={{ width: `${Math.min(100, ent.efficiencyScore)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-3 font-mono tabular-nums text-emerald-300">
                      <span>{ent.availabilityPct}%</span>
                      {showKpiBadges &&
                        availTarget &&
                        renderKpiDot(
                          evaluateKpiTarget(ent.availabilityPct, availTarget),
                          formatKpiRule(availTarget),
                        )}
                    </td>
                    <td className="px-2 py-3 font-mono tabular-nums text-[var(--text-primary)]">
                      <span>{ent.continuityRate}%</span>
                      {showKpiBadges &&
                        contTarget &&
                        renderKpiDot(
                          evaluateKpiTarget(ent.continuityRate, contTarget),
                          formatKpiRule(contTarget),
                        )}
                    </td>
                    <td className="px-2 py-3 font-mono tabular-nums text-amber-300">
                      <span>{ent.downtimeMinutes}m</span>
                      {showKpiBadges &&
                        downTarget &&
                        renderKpiDot(
                          evaluateKpiTarget(ent.downtimeMinutes, downTarget),
                          formatKpiRule(downTarget),
                        )}
                    </td>
                    <td className="px-2 py-3 font-mono tabular-nums text-[var(--accent)]">
                      <span>{ent.mttrMinutes}m</span>
                      {showKpiBadges &&
                        mttrTarget &&
                        renderKpiDot(
                          evaluateKpiTarget(ent.mttrMinutes, mttrTarget),
                          formatKpiRule(mttrTarget),
                        )}
                    </td>
                    <td className="px-2 py-3 font-mono tabular-nums text-[var(--text-secondary)]">
                      {ent.mtbfMinutes}m
                    </td>
                    <td className="px-2 py-3 font-mono tabular-nums text-[var(--text-secondary)]">
                      {ent.stopsPer100h}
                    </td>
                    <td className="px-2 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${trendBadge}`}
                      >
                        <TrendIcon className="h-3 w-3" />
                        {trendText}
                      </span>
                    </td>
                    <td className="py-3 pl-2 text-[var(--text-secondary)]">
                      {ent.topCategoryLabel ?? 'Sin fallas'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
