import { useState } from 'react';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type {
  EntityEfficiencySummary,
  MultiSeriesTrendPoint,
} from '../utils/comparisonMetrics';

interface FailureTrendChartProps {
  entities: EntityEfficiencySummary[];
  points: MultiSeriesTrendPoint[];
}

type TrendMetricMode = 'downtimeMinutes' | 'stopEvents' | 'availabilityPct';

const METRIC_LABELS: Record<TrendMetricMode, string> = {
  downtimeMinutes: 'Minutos',
  stopEvents: 'Paradas',
  availabilityPct: 'Disponib. %',
};

export function FailureTrendChart({ entities, points }: FailureTrendChartProps) {
  const [metric, setMetric] = useState<TrendMetricMode>('downtimeMinutes');
  const [showMovingAvg, setShowMovingAvg] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartWidth = 680;
  const chartHeight = 250;
  const padLeft = 46;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = chartHeight - padTop - padBottom;

  const getValue = (point: MultiSeriesTrendPoint, entityKey: string): number => {
    const cell = point.values[entityKey];
    if (!cell) return 0;
    if (metric === 'downtimeMinutes' && showMovingAvg) return cell.movingAvgMinutes;
    return cell[metric];
  };

  let maxVal = metric === 'availabilityPct' ? 100 : 1;
  if (metric !== 'availabilityPct') {
    for (const pt of points) {
      for (const ent of entities) {
        maxVal = Math.max(maxVal, getValue(pt, ent.key));
      }
    }
  }

  const getX = (idx: number) =>
    points.length <= 1
      ? padLeft + plotWidth / 2
      : padLeft + (idx / (points.length - 1)) * plotWidth;

  const getY = (val: number) => {
    const ratio = maxVal > 0 ? val / maxVal : 0;
    return padTop + plotHeight * (1 - Math.max(0, Math.min(1, ratio)));
  };

  const yTicks = [1, 0.5, 0].map((ratio) => ({
    label:
      metric === 'availabilityPct'
        ? `${Math.round(ratio * 100)}%`
        : String(Math.round(maxVal * ratio)),
    y: padTop + plotHeight * (1 - ratio),
  }));

  const activePoint =
    hoveredIdx !== null && points[hoveredIdx]
      ? points[hoveredIdx]
      : points[points.length - 1] ?? null;

  const labelStep = Math.max(1, Math.ceil(points.length / 8));

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Tendencias Comparativas de Fallas
          </h2>
          <p className="text-xs text-slate-400">
            Evolución multi-serie por período con indicador de pendiente lineal
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {metric === 'downtimeMinutes' && (
            <button
              type="button"
              aria-pressed={showMovingAvg}
              onClick={() => setShowMovingAvg((v) => !v)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                showMovingAvg
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              Media móvil (3)
            </button>
          )}

          <div
            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs"
            role="group"
            aria-label="Métrica del gráfico de tendencia"
          >
            {(['downtimeMinutes', 'stopEvents', 'availabilityPct'] as TrendMetricMode[]).map(
              (m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMetric(m)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    metric === m
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {METRIC_LABELS[m]}
                </button>
              ),
            )}
          </div>
        </div>
      </div>

      {/* Leyenda y tendencia por entidad */}
      <div className="mt-3 flex flex-wrap gap-2">
        {entities.map((ent) => {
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
                : 'text-slate-400';

          return (
            <div
              key={ent.key}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: ent.color }}
              />
              <span className="max-w-[160px] truncate text-slate-200">{ent.label}</span>
              <span className={`inline-flex items-center gap-0.5 font-mono text-[10px] ${trendColor}`}>
                <TrendIcon className="h-3 w-3" />
                {ent.trendSlopeMinutes > 0 ? '+' : ''}
                {ent.trendSlopeMinutes}m
              </span>
            </div>
          );
        })}
      </div>

      {points.length === 0 ? (
        <p className="py-14 text-center text-sm text-slate-400">
          No hay registros de producción en el rango y filtros seleccionados.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="h-60 w-full min-w-[420px]"
              role="img"
              aria-label="Gráfico comparativo de tendencias de fallas"
            >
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

              {/* Líneas por entidad */}
              {entities.map((ent) => {
                const path = points
                  .map((pt, idx) => {
                    const x = getX(idx);
                    const y = getY(getValue(pt, ent.key));
                    return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
                  })
                  .join(' ');
                return (
                  <g key={ent.key}>
                    <path
                      d={path}
                      fill="none"
                      stroke={ent.color}
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    {points.map((pt, idx) => (
                      <circle
                        key={`${ent.key}-${pt.bucketKey}`}
                        cx={getX(idx)}
                        cy={getY(getValue(pt, ent.key))}
                        r={hoveredIdx === idx ? 4.5 : 2.6}
                        fill={ent.color}
                        className="transition-all"
                      />
                    ))}
                  </g>
                );
              })}

              {/* Eje X y zonas interactivas de hover */}
              {points.map((pt, idx) => {
                const x = getX(idx);
                const colWidth =
                  points.length > 1 ? plotWidth / (points.length - 1) : plotWidth;
                return (
                  <g key={`axis-${pt.bucketKey}`}>
                    {idx % labelStep === 0 && (
                      <text
                        x={x}
                        y={chartHeight - 10}
                        textAnchor="middle"
                        className="fill-slate-400 text-[10px]"
                      >
                        {pt.label}
                      </text>
                    )}
                    <rect
                      x={x - colWidth / 2}
                      y={padTop}
                      width={Math.max(12, colWidth)}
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

          {activePoint && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs">
              <span className="font-semibold text-white">{activePoint.label}</span>
              <div className="flex flex-wrap gap-3">
                {entities.map((ent) => {
                  const val = getValue(activePoint, ent.key);
                  const suffix =
                    metric === 'availabilityPct'
                      ? '%'
                      : metric === 'downtimeMinutes'
                        ? ' min'
                        : ' paradas';
                  return (
                    <span key={ent.key} className="inline-flex items-center gap-1.5 text-slate-300">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: ent.color }}
                      />
                      <span className="max-w-[120px] truncate">{ent.label}:</span>
                      <strong className="font-mono tabular-nums text-white">
                        {val}
                        {suffix}
                      </strong>
                    </span>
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
