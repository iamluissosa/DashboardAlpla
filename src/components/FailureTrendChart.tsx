import { useState } from 'react';
import {
  Activity,
  AreaChart,
  BarChart3,
  Layers,
  Minus,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { KpiTarget, ShiftType } from '../types/alpla';
import type {
  ComparisonChartType,
  ComparisonMetricKey,
  EntityEfficiencySummary,
  MultiSeriesTrendPoint,
} from '../utils/comparisonMetrics';
import {
  evaluateKpiTarget,
  formatKpiRule,
  resolveKpiTarget,
} from '../utils/kpiTargets';

interface FailureTrendChartProps {
  entities: EntityEfficiencySummary[];
  points: MultiSeriesTrendPoint[];
  kpiTargets?: KpiTarget[];
  activeLineCode?: string;
  activeShift?: ShiftType;
}

const METRIC_META: Record<
  ComparisonMetricKey,
  { label: string; unit: string; isPercent: boolean; description: string }
> = {
  downtimeMinutes: {
    label: 'Minutos de parada',
    unit: 'min',
    isPercent: false,
    description: 'Total de minutos detenidos por período',
  },
  stopEvents: {
    label: 'Paradas (eventos)',
    unit: 'ev.',
    isPercent: false,
    description: 'Cantidad de eventos de parada registrados',
  },
  availabilityPct: {
    label: 'Disponibilidad %',
    unit: '%',
    isPercent: true,
    description: 'Porcentaje de tiempo operativo respecto al programado',
  },
  continuityRate: {
    label: 'Continuidad %',
    unit: '%',
    isPercent: true,
    description: 'Porcentaje de líneas-turno sin ninguna parada',
  },
  mttrMinutes: {
    label: 'MTTR (min)',
    unit: 'min',
    isPercent: false,
    description: 'Tiempo medio de reparación por parada',
  },
  minutesPerLineShift: {
    label: 'Min / Línea-turno',
    unit: 'min',
    isPercent: false,
    description: 'Promedio de minutos perdidos por línea-turno',
  },
};

const CHART_TYPE_OPTIONS: Array<{
  id: ComparisonChartType;
  label: string;
  icon: typeof Activity;
}> = [
  { id: 'line', label: 'Líneas', icon: Activity },
  { id: 'area', label: 'Área', icon: AreaChart },
  { id: 'bar', label: 'Barras', icon: BarChart3 },
  { id: 'stacked', label: 'Apiladas', icon: Layers },
];

export function FailureTrendChart({
  entities,
  points,
  kpiTargets = [],
  activeLineCode,
  activeShift,
}: FailureTrendChartProps) {
  const [metric, setMetric] = useState<ComparisonMetricKey>('downtimeMinutes');
  const [chartType, setChartType] = useState<ComparisonChartType>('line');
  const [showMovingAvg, setShowMovingAvg] = useState(false);
  const [showDataLabels, setShowDataLabels] = useState(true);
  const [showAverageLine, setShowAverageLine] = useState(true);
  const [showKpiLine, setShowKpiLine] = useState(true);
  const [selectedKpiId, setSelectedKpiId] = useState<string>('auto');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const meta = METRIC_META[metric];
  const metricKpiOptions = kpiTargets.filter(
    (t) => t.isActive && t.metricKey === metric,
  );
  const autoKpiTarget = resolveKpiTarget(kpiTargets, metric, {
    lineCode: activeLineCode,
    shift: activeShift,
  });
  const activeKpiTarget =
    selectedKpiId !== 'auto'
      ? metricKpiOptions.find((t) => t.id === selectedKpiId) ?? autoKpiTarget
      : autoKpiTarget;
  const chartWidth = 760;
  const chartHeight = 300;
  const padLeft = 52;
  const padRight = 24;
  const padTop = 28;
  const padBottom = 42;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = chartHeight - padTop - padBottom;

  const getValue = (point: MultiSeriesTrendPoint, entityKey: string): number => {
    const cell = point.values[entityKey];
    if (!cell) return 0;
    if (metric === 'downtimeMinutes' && showMovingAvg) return cell.movingAvgMinutes;
    return cell[metric];
  };

  // Valor máximo según tipo de gráfico (apilado vs normal)
  let maxVal = meta.isPercent && chartType !== 'stacked' ? 100 : 1;
  if (chartType === 'stacked') {
    for (const pt of points) {
      const sum = entities.reduce((acc, ent) => acc + getValue(pt, ent.key), 0);
      maxVal = Math.max(maxVal, sum);
    }
  } else if (!meta.isPercent) {
    for (const pt of points) {
      for (const ent of entities) {
        maxVal = Math.max(maxVal, getValue(pt, ent.key));
      }
    }
  }
  if (!meta.isPercent) {
    if (showKpiLine && activeKpiTarget) {
      maxVal = Math.max(maxVal, activeKpiTarget.targetValue);
    }
    maxVal = Math.ceil(maxVal * 1.12) || 1;
  }

  // Conteo de cumplimiento KPI sobre los puntos visibles
  let kpiPassCount = 0;
  let kpiTotalCount = 0;
  if (showKpiLine && activeKpiTarget && chartType !== 'stacked') {
    for (const pt of points) {
      for (const ent of entities) {
        kpiTotalCount += 1;
        if (evaluateKpiTarget(getValue(pt, ent.key), activeKpiTarget)) {
          kpiPassCount += 1;
        }
      }
    }
  }

  // Promedio global para la línea de referencia
  const allVals: number[] = [];
  for (const pt of points) {
    if (chartType === 'stacked') {
      allVals.push(entities.reduce((acc, ent) => acc + getValue(pt, ent.key), 0));
    } else {
      for (const ent of entities) {
        allVals.push(getValue(pt, ent.key));
      }
    }
  }
  const globalAvg =
    allVals.length > 0 ? allVals.reduce((acc, v) => acc + v, 0) / allVals.length : 0;

  const isDiscreteBar = chartType === 'bar' || chartType === 'stacked';
  const getX = (idx: number) => {
    if (isDiscreteBar) {
      const slotW = plotWidth / Math.max(1, points.length);
      return padLeft + slotW * idx + slotW / 2;
    }
    return points.length <= 1
      ? padLeft + plotWidth / 2
      : padLeft + (idx / (points.length - 1)) * plotWidth;
  };

  const getY = (val: number) => {
    const ratio = maxVal > 0 ? val / maxVal : 0;
    return padTop + plotHeight * (1 - Math.max(0, Math.min(1, ratio)));
  };

  const formatTick = (val: number) =>
    meta.isPercent ? `${Math.round(val)}%` : String(Math.round(val));

  const formatCompactValue = (val: number) =>
    meta.isPercent ? `${val}%` : Number.isInteger(val) ? String(val) : val.toFixed(1);

  const yTicks = [1, 0.75, 0.5, 0.25, 0].map((ratio) => ({
    label: formatTick(maxVal * ratio),
    y: padTop + plotHeight * (1 - ratio),
  }));

  const activeIdx =
    hoveredIdx !== null && points[hoveredIdx]
      ? hoveredIdx
      : Math.max(0, points.length - 1);
  const activePoint = points[activeIdx] ?? null;

  const labelStep = Math.max(1, Math.ceil(points.length / 10));
  const shouldRenderPointLabels = showDataLabels && points.length <= 14;
  const slotWidth = plotWidth / Math.max(1, points.length);

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5">
      {/* Cabecera y controles de tipo de gráfico y dato */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            Gráfico Comparativo y Tendencias de Fallas
          </h2>
          <p className="text-xs text-[var(--text-muted)]">{meta.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector de dato a comparar */}
          <select
            aria-label="Tipo de dato a comparar"
            value={metric}
            onChange={(e) => setMetric(e.target.value as ComparisonMetricKey)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--accent)] focus:border-[var(--accent)] focus:outline-none"
          >
            {(Object.keys(METRIC_META) as ComparisonMetricKey[]).map((key) => (
              <option key={key} value={key}>
                Dato: {METRIC_META[key].label}
              </option>
            ))}
          </select>

          {/* Selector de tipo de gráfico */}
          <div
            className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 text-xs"
            role="group"
            aria-label="Tipo de gráfico"
          >
            {CHART_TYPE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = chartType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setChartType(opt.id)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Opciones visuales secundarias */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={showDataLabels}
          onClick={() => setShowDataLabels((v) => !v)}
          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
            showDataLabels
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          Etiquetas de valor
        </button>

        <button
          type="button"
          aria-pressed={showAverageLine}
          onClick={() => setShowAverageLine((v) => !v)}
          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
            showAverageLine
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
              : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          Línea de promedio ({formatCompactValue(Number(globalAvg.toFixed(1)))}{meta.unit === '%' ? '%' : ` ${meta.unit}`})
        </button>

        {metric === 'downtimeMinutes' && (
          <button
            type="button"
            aria-pressed={showMovingAvg}
            onClick={() => setShowMovingAvg((v) => !v)}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
              showMovingAvg
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            Media móvil (3)
          </button>
        )}

        {activeKpiTarget && (
          <>
            <button
              type="button"
              aria-pressed={showKpiLine}
              onClick={() => setShowKpiLine((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                showKpiLine
                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Target className="h-3 w-3" />
              Meta KPI ({formatKpiRule(activeKpiTarget)})
            </button>

            {showKpiLine && metricKpiOptions.length > 1 && (
              <select
                aria-label="Seleccionar objetivo KPI a graficar"
                value={selectedKpiId}
                onChange={(e) => setSelectedKpiId(e.target.value)}
                className="rounded-md border border-cyan-500/30 bg-[var(--surface-subtle)] px-2 py-1 text-[11px] text-cyan-200 focus:border-cyan-400 focus:outline-none"
              >
                <option value="auto">KPI automático (más específico)</option>
                {metricKpiOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            {showKpiLine && kpiTotalCount > 0 && (
              <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-1 font-mono text-[10px] text-[var(--text-secondary)]">
                Cumplimiento:{' '}
                <strong
                  className={
                    kpiPassCount === kpiTotalCount ? 'text-emerald-300' : 'text-amber-300'
                  }
                >
                  {kpiPassCount}/{kpiTotalCount} ({Math.round((kpiPassCount / kpiTotalCount) * 100)}%)
                </strong>
              </span>
            )}
          </>
        )}
      </div>

      {/* Tarjetas resumen por serie (Total / Promedio / Máximo / Tendencia) */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {entities.map((ent) => {
          const vals = points.map((pt) => getValue(pt, ent.key));
          const sum = vals.reduce((acc, v) => acc + v, 0);
          const avg = vals.length > 0 ? sum / vals.length : 0;
          const peak = vals.length > 0 ? Math.max(...vals) : 0;

          const TrendIcon =
            ent.trendDirection === 'improving'
              ? TrendingDown
              : ent.trendDirection === 'worsening'
                ? TrendingUp
                : Minus;
          const trendColor =
            ent.trendDirection === 'improving'
              ? 'text-emerald-300'
              : ent.trendDirection === 'worsening'
                ? 'text-rose-300'
                : 'text-[var(--text-muted)]';

          return (
            <div
              key={ent.key}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px]"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: ent.color }}
                  />
                  <span className="truncate font-semibold text-white" title={ent.label}>
                    {ent.label}
                  </span>
                </div>
                <span className={`inline-flex shrink-0 items-center gap-0.5 font-mono text-[10px] ${trendColor}`}>
                  <TrendIcon className="h-3 w-3" />
                  {ent.trendSlopeMinutes > 0 ? '+' : ''}
                  {ent.trendSlopeMinutes}m
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                <div>
                  <span className="block text-[9px] uppercase text-[var(--text-muted)]">
                    {meta.isPercent ? 'Prom' : 'Total'}
                  </span>
                  <span className="text-[var(--text-primary)]">
                    {formatCompactValue(Number((meta.isPercent ? avg : sum).toFixed(1)))}
                    {meta.unit === '%' ? '%' : ''}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] uppercase text-[var(--text-muted)]">Prom</span>
                  <span className="text-[var(--text-primary)]">
                    {formatCompactValue(Number(avg.toFixed(1)))}
                    {meta.unit === '%' ? '%' : ''}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] uppercase text-[var(--text-muted)]">Máx</span>
                  <span className="text-[var(--text-primary)]">
                    {formatCompactValue(Number(peak.toFixed(1)))}
                    {meta.unit === '%' ? '%' : ''}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {points.length === 0 ? (
        <p className="py-16 text-center text-sm text-[var(--text-muted)]">
          No hay registros de producción en el rango y filtros seleccionados.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="w-full overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="h-72 w-full min-w-[520px]"
              role="img"
              aria-label={`Gráfico ${chartType} comparando ${meta.label}`}
            >
              <defs>
                {entities.map((ent) => (
                  <linearGradient
                    key={`grad-${ent.key}`}
                    id={`cmp-grad-${ent.key.replace(/[^a-zA-Z0-9_-]/g, '_')}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor={ent.color} stopOpacity="0.32" />
                    <stop offset="100%" stopColor={ent.color} stopOpacity="0.02" />
                  </linearGradient>
                ))}
              </defs>

              {/* Grid horizontal y ticks Y */}
              {yTicks.map((tick) => (
                <g key={tick.label}>
                  <line
                    x1={padLeft}
                    x2={chartWidth - padRight}
                    y1={tick.y}
                    y2={tick.y}
                    stroke="#1e293b"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padLeft - 8}
                    y={tick.y + 4}
                    textAnchor="end"
                    className="fill-slate-500 font-mono text-[10px]"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              {/* Línea guía vertical del punto activo */}
              {activePoint && (
                <line
                  x1={getX(activeIdx)}
                  x2={getX(activeIdx)}
                  y1={padTop}
                  y2={padTop + plotHeight}
                  stroke="#334155"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
              )}

              {/* Línea de promedio global */}
              {showAverageLine && globalAvg > 0 && (
                <g>
                  <line
                    x1={padLeft}
                    x2={chartWidth - padRight}
                    y1={getY(globalAvg)}
                    y2={getY(globalAvg)}
                    stroke="#fbbf24"
                    strokeOpacity="0.65"
                    strokeWidth="1.2"
                    strokeDasharray="6 4"
                  />
                  <text
                    x={chartWidth - padRight - 4}
                    y={Math.max(padTop + 10, getY(globalAvg) - 5)}
                    textAnchor="end"
                    className="fill-amber-300 font-mono text-[9px]"
                  >
                    Prom: {formatCompactValue(Number(globalAvg.toFixed(1)))}
                    {meta.unit === '%' ? '%' : ` ${meta.unit}`}
                  </text>
                </g>
              )}

              {/* Línea de referencia del KPI objetivo */}
              {showKpiLine && activeKpiTarget && chartType !== 'stacked' && (
                <g>
                  <line
                    x1={padLeft}
                    x2={chartWidth - padRight}
                    y1={getY(activeKpiTarget.targetValue)}
                    y2={getY(activeKpiTarget.targetValue)}
                    stroke="#22d3ee"
                    strokeOpacity="0.88"
                    strokeWidth="1.6"
                    strokeDasharray="5 3"
                  />
                  <text
                    x={padLeft + 6}
                    y={Math.max(padTop + 10, getY(activeKpiTarget.targetValue) - 5)}
                    textAnchor="start"
                    className="fill-cyan-300 font-mono text-[9px] font-semibold"
                  >
                    KPI: {formatKpiRule(activeKpiTarget)}
                  </text>
                </g>
              )}

              {/* Renderizado según tipo de gráfico */}
              {(chartType === 'line' || chartType === 'area') &&
                entities.map((ent) => {
                  const gradId = `cmp-grad-${ent.key.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
                  const linePath = points
                    .map((pt, idx) => {
                      const x = getX(idx);
                      const y = getY(getValue(pt, ent.key));
                      return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
                    })
                    .join(' ');
                  const areaPath =
                    points.length > 0
                      ? `${linePath} L ${getX(points.length - 1)} ${padTop + plotHeight} L ${getX(0)} ${padTop + plotHeight} Z`
                      : '';

                  return (
                    <g key={ent.key}>
                      {chartType === 'area' && areaPath && (
                        <path d={areaPath} fill={`url(#${gradId})`} />
                      )}
                      <path
                        d={linePath}
                        fill="none"
                        stroke={ent.color}
                        strokeWidth="2.4"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      {points.map((pt, idx) => {
                        const val = getValue(pt, ent.key);
                        const x = getX(idx);
                        const y = getY(val);
                        const isHovered = activeIdx === idx;
                        return (
                          <g key={`${ent.key}-${pt.bucketKey}`}>
                            <circle
                              cx={x}
                              cy={y}
                              r={isHovered ? 5 : 3}
                              fill={ent.color}
                              stroke="#020617"
                              strokeWidth="1.2"
                              className="transition-all"
                            />
                            {shouldRenderPointLabels && val > 0 && (
                              <text
                                x={x}
                                y={Math.max(padTop + 9, y - 8)}
                                textAnchor="middle"
                                className="font-mono text-[9px] font-medium"
                                fill={ent.color}
                              >
                                {formatCompactValue(val)}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </g>
                  );
                })}

              {chartType === 'bar' &&
                points.map((pt, idx) => {
                  const groupW = Math.min(slotWidth * 0.78, 86);
                  const barW = Math.max(4, groupW / Math.max(1, entities.length) - 2);
                  const startX = getX(idx) - (barW * entities.length + (entities.length - 1) * 2) / 2;

                  return (
                    <g key={`bar-group-${pt.bucketKey}`}>
                      {entities.map((ent, eIdx) => {
                        const val = getValue(pt, ent.key);
                        const x = startX + eIdx * (barW + 2);
                        const y = getY(val);
                        const h = Math.max(0, padTop + plotHeight - y);
                        return (
                          <g key={`${ent.key}-${pt.bucketKey}`}>
                            <rect
                              x={x}
                              y={y}
                              width={barW}
                              height={h}
                              rx="2.5"
                              fill={ent.color}
                              fillOpacity={activeIdx === idx ? 1 : 0.82}
                            />
                            {shouldRenderPointLabels && val > 0 && (
                              <text
                                x={x + barW / 2}
                                y={Math.max(padTop + 8, y - 4)}
                                textAnchor="middle"
                                className="font-mono text-[8.5px]"
                                fill={ent.color}
                              >
                                {formatCompactValue(val)}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </g>
                  );
                })}

              {chartType === 'stacked' &&
                points.map((pt, idx) => {
                  const barW = Math.min(slotWidth * 0.62, 54);
                  const x = getX(idx) - barW / 2;
                  let currentBottom = padTop + plotHeight;
                  const total = entities.reduce((acc, ent) => acc + getValue(pt, ent.key), 0);

                  return (
                    <g key={`stack-group-${pt.bucketKey}`}>
                      {entities.map((ent) => {
                        const val = getValue(pt, ent.key);
                        if (val <= 0) return null;
                        const segHeight = (val / maxVal) * plotHeight;
                        const y = currentBottom - segHeight;
                        currentBottom = y;
                        return (
                          <rect
                            key={`${ent.key}-${pt.bucketKey}`}
                            x={x}
                            y={y}
                            width={barW}
                            height={Math.max(1, segHeight)}
                            fill={ent.color}
                            fillOpacity={activeIdx === idx ? 1 : 0.85}
                            stroke="#020617"
                            strokeWidth="0.8"
                          />
                        );
                      })}
                      {shouldRenderPointLabels && total > 0 && (
                        <text
                          x={getX(idx)}
                          y={Math.max(padTop + 8, currentBottom - 5)}
                          textAnchor="middle"
                          className="fill-slate-200 font-mono text-[9px] font-semibold"
                        >
                          {formatCompactValue(Number(total.toFixed(1)))}
                        </text>
                      )}
                    </g>
                  );
                })}

              {/* Eje X y zonas interactivas de hover */}
              {points.map((pt, idx) => {
                const x = getX(idx);
                const hoverW = isDiscreteBar
                  ? slotWidth
                  : points.length > 1
                    ? plotWidth / (points.length - 1)
                    : plotWidth;
                return (
                  <g key={`axis-${pt.bucketKey}`}>
                    {idx % labelStep === 0 && (
                      <text
                        x={x}
                        y={chartHeight - 14}
                        textAnchor="middle"
                        className={`text-[10px] ${
                          activeIdx === idx ? 'fill-white font-semibold' : 'fill-slate-400'
                        }`}
                      >
                        {pt.label}
                      </text>
                    )}
                    <rect
                      x={x - hoverW / 2}
                      y={padTop}
                      width={Math.max(14, hoverW)}
                      height={plotHeight}
                      fill="transparent"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Panel de detalle enriquecido para el punto seleccionado */}
          {activePoint && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-white">
                  Detalle del período: <span className="text-[var(--accent)]">{activePoint.label}</span>
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">
                  Pasa el cursor sobre el gráfico para explorar cada punto
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {entities.map((ent) => {
                  const cell = activePoint.values[ent.key];
                  if (!cell) return null;
                  return (
                    <div
                      key={ent.key}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2 font-medium text-white">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: ent.color }}
                          />
                          <span className="truncate">{ent.label}</span>
                        </div>
                        {showKpiLine && activeKpiTarget && chartType !== 'stacked' && (() => {
                          const ok = evaluateKpiTarget(getValue(activePoint, ent.key), activeKpiTarget);
                          return (
                            <span
                              className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${
                                ok
                                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                                  : 'border-rose-500/30 bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {ok ? 'Cumple KPI' : 'Excede KPI'}
                            </span>
                          );
                        })()}
                      </div>
                      <div className="mt-1.5 grid grid-cols-3 gap-x-2 gap-y-1 font-mono text-[10px] tabular-nums">
                        <span className="text-[var(--text-muted)]">
                          Parada: <strong className="text-amber-300">{cell.downtimeMinutes}m</strong>
                        </span>
                        <span className="text-[var(--text-muted)]">
                          Ev.: <strong className="text-white">{cell.stopEvents}</strong>
                        </span>
                        <span className="text-[var(--text-muted)]">
                          Disp.: <strong className="text-emerald-300">{cell.availabilityPct}%</strong>
                        </span>
                        <span className="text-[var(--text-muted)]">
                          Cont.: <strong className="text-[var(--accent)]">{cell.continuityRate}%</strong>
                        </span>
                        <span className="text-[var(--text-muted)]">
                          MTTR: <strong className="text-[var(--text-primary)]">{cell.mttrMinutes}m</strong>
                        </span>
                        <span className="text-[var(--text-muted)]">
                          Turnos: <strong className="text-[var(--text-primary)]">{cell.totalLineShifts}</strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
