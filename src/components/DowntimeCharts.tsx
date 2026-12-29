import { useState } from 'react';
import type { DailyReport, MotorMetric, OperatorProfile } from '../types/alpla';
import {
  buildDailyTrendMetrics,
  buildLineShiftMetrics,
  buildMaintenanceCategoryMetrics,
  buildOperationalSummary,
} from '../utils/chartMetrics';
import { GroupProductBarCharts } from './GroupProductBarCharts';
import { OperatorPerformanceCharts } from './OperatorPerformanceCharts';

interface DowntimeChartsProps {
  reports: DailyReport[];
  motorMetrics: MotorMetric[];
  operators: OperatorProfile[];
}

interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  slices: DonutSlice[];
  centerValue: string;
  centerLabel: string;
  ariaLabel: string;
}

function DonutChart({ slices, centerValue, centerLabel, ariaLabel }: DonutChartProps) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const total = slices.reduce((acc, s) => acc + s.value, 0);

  let accumulatedOffset = 0;

  return (
    <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 120 120"
        className="h-full w-full -rotate-90"
        role="img"
        aria-label={ariaLabel}
      >
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="var(--chart-track)"
          strokeWidth="12"
        />
        {total > 0 &&
          slices.map((slice) => {
            if (slice.value <= 0) return null;
            const segmentLength = (slice.value / total) * circumference;
            const dashArray = `${segmentLength} ${circumference - segmentLength}`;
            const dashOffset = -accumulatedOffset;
            accumulatedOffset += segmentLength;

            return (
              <circle
                key={slice.label}
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth="12"
                strokeDasharray={dashArray}
                strokeDashoffset={dashOffset}
                strokeLinecap="butt"
              />
            );
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
          {centerValue}
        </span>
        <span className="text-[11px] text-[var(--text-muted)]">
          {centerLabel}
        </span>
      </div>
    </div>
  );
}

export function DowntimeCharts({ reports, motorMetrics, operators }: DowntimeChartsProps) {
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const dailyTrend = buildDailyTrendMetrics(reports);
  const lineSummaries = buildLineShiftMetrics(reports);
  const operational = buildOperationalSummary(reports);
  const maintenanceCategories = buildMaintenanceCategoryMetrics(reports);

  const maxLineMinutes = Math.max(...lineSummaries.map((l) => l.totalMin), 1);
  const maxTrendMinutes = Math.max(...dailyTrend.map((d) => d.totalMinutes), 1);
  const maxMotorMinutes = Math.max(...motorMetrics.map((m) => m.totalMinutes), 1);

  const activeTrendPoint =
    dailyTrend.find((d) => d.date === hoveredDate) ?? dailyTrend[dailyTrend.length - 1] ?? null;

  // Coordenadas para gráfico SVG de tendencia
  const chartWidth = 560;
  const chartHeight = 190;
  const padLeft = 38;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 30;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = chartHeight - padTop - padBottom;

  const yTicks = [0, 0.5, 1].map((ratio) => ({
    value: Math.round(maxTrendMinutes * ratio),
    y: padTop + plotHeight * (1 - ratio),
  }));

  return (
    <div className="space-y-4">
      {/* Fila 1: Tendencia temporal + Continuidad y Turnos */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <article className="app-card rounded-2xl p-5 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Tendencia de Paradas por Fecha
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Evolución diaria de minutos improductivos y eventos registrados
              </p>
            </div>
            {activeTrendPoint && (
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-right">
                <div className="font-mono text-xs text-[var(--text-muted)]">{activeTrendPoint.date}</div>
                <div className="font-mono text-sm font-semibold tabular-nums text-[var(--accent)]">
                  {activeTrendPoint.totalMinutes} min · {activeTrendPoint.stopEvents}{' '}
                  {activeTrendPoint.stopEvents === 1 ? 'evento' : 'eventos'}
                </div>
              </div>
            )}
          </div>

          {dailyTrend.length === 0 ? (
            <p className="py-14 text-center text-sm text-[var(--text-muted)]">
              No hay datos de producción en el período seleccionado.
            </p>
          ) : (
            <div className="mt-4">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="h-48 w-full overflow-visible"
                role="img"
                aria-label="Gráfico de tendencia de minutos de parada por fecha"
              >
                {/* Líneas guía horizontales */}
                {yTicks.map((tick) => (
                  <g key={tick.value}>
                    <line
                      x1={padLeft}
                      y1={tick.y}
                      x2={chartWidth - padRight}
                      y2={tick.y}
                      stroke="currentColor"
                      strokeDasharray="3 3"
                      className="text-[var(--surface-muted)]"
                    />
                    <text
                      x={padLeft - 6}
                      y={tick.y + 4}
                      textAnchor="end"
                      className="fill-slate-500 font-mono text-[10px]"
                    >
                      {tick.value}m
                    </text>
                  </g>
                ))}

                {/* Barras y puntos */}
                {dailyTrend.map((point, index) => {
                  const slotWidth = plotWidth / dailyTrend.length;
                  const barWidth = Math.min(34, Math.max(12, slotWidth * 0.48));
                  const cx = padLeft + slotWidth * index + slotWidth / 2;
                  const barHeight = (point.totalMinutes / maxTrendMinutes) * plotHeight;
                  const y = padTop + plotHeight - barHeight;
                  const isActive = activeTrendPoint?.date === point.date;

                  return (
                    <g
                      key={point.date}
                      tabIndex={0}
                      onMouseEnter={() => setHoveredDate(point.date)}
                      onFocus={() => setHoveredDate(point.date)}
                      className="cursor-pointer outline-none"
                    >
                      <rect
                        x={cx - barWidth / 2}
                        y={y}
                        width={barWidth}
                        height={Math.max(barHeight, 2)}
                        rx={4}
                        className={
                          isActive
                            ? 'fill-sky-400 transition-colors'
                            : 'fill-sky-500/45 hover:fill-sky-400 transition-colors'
                        }
                      />
                      <circle
                        cx={cx}
                        cy={y}
                        r={isActive ? 4 : 2.5}
                        className={isActive ? 'fill-amber-300' : 'fill-sky-300'}
                      />
                      <text
                        x={cx}
                        y={chartHeight - 8}
                        textAnchor="middle"
                        className={`font-mono text-[10px] ${
                          isActive ? 'fill-slate-200 font-semibold' : 'fill-slate-500'
                        }`}
                      >
                        {point.shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </article>

        <article className="app-card rounded-2xl p-5 lg:col-span-4">
          <h2 className="text-base font-semibold text-white">Continuidad y Turnos</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Disponibilidad operativa y distribución de paradas por turno
          </p>

          <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
            <DonutChart
              slices={[
                {
                  label: 'Sin parada',
                  value: operational.cleanLineShifts,
                  color: '#34d399',
                },
                {
                  label: 'Con parada',
                  value: operational.stopLineShifts,
                  color: '#fb7185',
                },
              ]}
              centerValue={`${operational.continuityRate}%`}
              centerLabel="Continuidad"
              ariaLabel="Porcentaje de turnos sin paradas"
            />

            <div className="w-full flex-1 space-y-2.5 text-xs">
              <div className="flex items-center justify-between text-[var(--text-secondary)]">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  Sin parada
                </span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {operational.cleanLineShifts}
                </span>
              </div>
              <div className="flex items-center justify-between text-[var(--text-secondary)]">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  Con parada
                </span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {operational.stopLineShifts}
                </span>
              </div>

              <div className="my-2 border-t border-[var(--border-subtle)] pt-2">
                <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Minutos por turno
                </div>
                {operational.shiftShares.map((s) => (
                  <div key={s.shift} className="mt-1.5 space-y-1">
                    <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>{s.label}</span>
                      <span className="font-mono tabular-nums">
                        {s.minutes}m ({s.percentage}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                      <div
                        style={{ width: `${s.percentage}%`, backgroundColor: s.color }}
                        className="h-full rounded-full transition-all"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* Fila 2: Paradas por Línea y Turno + Top Motores */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <article className="app-card rounded-2xl p-5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Minutos de Parada por Línea y Turno
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Comparativa de impacto operativo entre turnos
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)]" />
                Mañana
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
                Tarde
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-indigo-400" />
                Noche
              </span>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {lineSummaries.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--text-muted)]">
                Sin registros de líneas para mostrar.
              </p>
            ) : (
              lineSummaries.map((line) => {
                const amPct = (line.diurnoMin / maxLineMinutes) * 100;
                const pmTardePct = (line.vespertinoMin / maxLineMinutes) * 100;
                const pmPct = (line.nocturnoMin / maxLineMinutes) * 100;

                return (
                  <div key={line.lineCode} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--text-primary)]">{line.lineName}</span>
                        <span className="text-xs text-[var(--text-muted)]">{line.productName}</span>
                      </div>
                      <span className="font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                        {line.totalMin} min · {line.stopCount}{' '}
                        {line.stopCount === 1 ? 'parada' : 'paradas'}
                      </span>
                    </div>

                    <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                      {line.totalMin === 0 ? (
                        <div className="h-full w-full bg-emerald-500/20" />
                      ) : (
                        <>
                          <div
                            style={{ width: `${amPct}%` }}
                            className="h-full bg-[var(--accent)] transition-all"
                            title={`Mañana: ${line.diurnoMin} min`}
                          />
                          <div
                            style={{ width: `${pmTardePct}%` }}
                            className="h-full bg-amber-400 transition-all"
                            title={`Tarde: ${line.vespertinoMin} min`}
                          />
                          <div
                            style={{ width: `${pmPct}%` }}
                            className="h-full bg-indigo-400 transition-all"
                            title={`Noche: ${line.nocturnoMin} min`}
                          />
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                      <span>Mañana: {line.diurnoMin} min</span>
                      {line.vespertinoMin > 0 && <span>Tarde: {line.vespertinoMin} min</span>}
                      <span>Noche: {line.nocturnoMin} min</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </article>

        <article className="app-card rounded-2xl p-5 lg:col-span-6">
          <h2 className="text-base font-semibold text-white">Motores con Mayor Incidencia</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Tiempo acumulado y frecuencia de paradas por motor
          </p>

          <div className="mt-4 space-y-3 max-h-72 overflow-y-auto pr-1">
            {motorMetrics.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--text-muted)]">
                No hay motores con paradas registradas en este filtro.
              </p>
            ) : (
              motorMetrics.map((m) => {
                const widthPct = Math.max(8, Math.round((m.totalMinutes / maxMotorMinutes) * 100));
                return (
                  <div
                    key={`${m.lineCode}-${m.motorNumber}`}
                    className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="rounded border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300">
                          Motor {String(m.motorNumber).padStart(2, '0')}
                        </span>
                        <span className="text-xs font-medium text-[var(--text-secondary)]">{m.lineName}</span>
                      </div>
                      <div className="flex items-center gap-2.5 text-xs tabular-nums">
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            m.stopCount > 1
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {m.stopCount} {m.stopCount === 1 ? 'parada' : 'paradas'}
                        </span>
                        <span className="font-mono font-semibold text-[var(--text-primary)]">
                          {m.totalMinutes}m
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className={`h-full rounded-full transition-all ${
                          m.stopCount > 1 ? 'bg-rose-400' : 'bg-amber-400'
                        }`}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </article>
      </section>

      {/* Fila 3: KPI de Paradas por Grupo y por Producto */}
      <GroupProductBarCharts reports={reports} operators={operators} />

      {/* Fila 4: Distribución de Mantenimiento por Categoría */}
        <section className="app-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              Balance de Mantenimiento por Categoría
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Proporción entre trabajos preventivos, limpiezas, ajustes y daños externos
            </p>
          </div>
        </div>

        {maintenanceCategories.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--text-muted)]">
            No hay actividades de mantenimiento registradas en este filtro.
          </p>
        ) : (
          <div className="mt-4 flex flex-col items-center gap-6 md:flex-row">
            <DonutChart
              slices={maintenanceCategories.map((c) => ({
                label: c.label,
                value: c.count,
                color: c.color,
              }))}
              centerValue={String(
                maintenanceCategories.reduce((acc, c) => acc + c.count, 0),
              )}
              centerLabel="Tareas"
              ariaLabel="Distribución de actividades de mantenimiento por categoría"
            />

            <div className="grid w-full flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {maintenanceCategories.map((cat) => (
                <div
                  key={cat.category}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.label}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--text-muted)]">
                      {cat.count} ({cat.percentage}%)
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      style={{ width: `${cat.percentage}%`, backgroundColor: cat.color }}
                      className="h-full rounded-full transition-all"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Fila 4: Desempeño por Operador y Motores Afectados */}
      <OperatorPerformanceCharts reports={reports} />
    </div>
  );
}
