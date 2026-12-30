import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gauge,
  PackageCheck,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { DailyReport, MotorMetric, ProductionLossSummary } from '../types/alpla';
import { computeIndustrialKpis } from '../utils/chartMetrics';
import type { ShiftDurationMap } from '../utils/shiftConfig';

interface KpiCardsProps {
  reports: DailyReport[];
  topMotor: MotorMetric | null;
  productionLoss?: ProductionLossSummary;
  shiftDurationMap?: ShiftDurationMap;
}

export function KpiCards({
  reports,
  topMotor,
  productionLoss,
  shiftDurationMap,
}: KpiCardsProps) {
  const allStops = reports.flatMap((r) => r.stops);
  const totalDowntime = allStops.reduce((acc, s) => acc + s.downtimeMinutes, 0);
  const stopEvents = allStops.filter((s) => s.hasStop).length;
  const cleanLineShifts = allStops.filter((s) => !s.hasStop).length;

  const allActivities = reports.flatMap((r) => r.activities);
  const externalDamages = allActivities.filter((a) => a.isExternalDamage).length;

  const kpis = computeIndustrialKpis(reports, undefined, shiftDurationMap);
  const availabilityHealthy = kpis.availabilityPct >= 95;
  const cleanRatePct =
    allStops.length > 0 ? Math.round((cleanLineShifts / allStops.length) * 100) : 0;

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (Math.min(100, Math.max(0, kpis.availabilityPct)) / 100) * ringCircumference;

  return (
    <section className="space-y-4">
      {/* Bento Grid Asimétrico */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Tarjeta Hero: Disponibilidad Operativa */}
        <article className="app-card app-card-interactive relative flex flex-col justify-between overflow-hidden rounded-2xl p-6 lg:col-span-5 xl:col-span-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border ${
                    availabilityHealthy
                      ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-soft)] text-[var(--status-ok)]'
                      : 'border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] text-[var(--status-warn)]'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.9} />
                </span>
                <span className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                  Disponibilidad
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                Meta operativa ≥95% del período filtrado
              </p>
            </div>

            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                availabilityHealthy
                  ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-soft)] text-[var(--status-ok)]'
                  : 'border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] text-[var(--status-warn)]'
              }`}
            >
              {availabilityHealthy ? 'En meta' : 'Bajo meta'}
            </span>
          </div>

          <div className="mt-6 flex items-center justify-between gap-4">
            <div>
              <p className="font-mono text-4xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[46px]">
                {kpis.availabilityPct}
                <span className="ml-0.5 text-xl font-normal text-[var(--text-muted)]">%</span>
              </p>
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                Continuidad limpia en{' '}
                <span className="font-mono font-medium text-[var(--text-primary)]">
                  {cleanRatePct}%
                </span>{' '}
                de líneas-turno
              </p>
            </div>

            <div className="relative h-24 w-24 shrink-0">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--chart-track)"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke={availabilityHealthy ? 'var(--status-ok)' : 'var(--status-warn)'}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                  {kpis.availabilityPct >= 95 ? 'OK' : 'ATN'}
                </span>
              </div>
            </div>
          </div>
        </article>

        {/* Grid 2x2 de Indicadores Clave */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7 xl:col-span-8">
          <article className="app-card app-card-interactive flex flex-col justify-between rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Parada total · MTTR / MTBF
              </span>
              <span className="rounded-xl bg-amber-500/12 p-2 text-amber-500">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold text-[var(--text-primary)]">
                {totalDowntime}
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                min · {stopEvents} {stopEvents === 1 ? 'evento' : 'eventos'}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-lg bg-[var(--surface-muted)] px-2 py-1 text-[var(--text-secondary)]">
                MTTR{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {kpis.mttrMinutes}m
                </strong>
              </span>
              <span className="rounded-lg bg-[var(--surface-muted)] px-2 py-1 text-[var(--text-secondary)]">
                MTBF{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {kpis.mtbfMinutes}m
                </strong>
              </span>
            </div>
          </article>

          <article className="app-card app-card-interactive flex flex-col justify-between rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Turnos sin reporte
              </span>
              <span className="rounded-xl bg-emerald-500/12 p-2 text-emerald-500">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold text-[var(--text-primary)]">
                {cleanLineShifts}
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                / {allStops.length} líneas-turno
              </span>
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
              <div
                className="h-full rounded-full bg-emerald-500 transition-[width] duration-700 ease-out"
                style={{ width: `${cleanRatePct}%` }}
              />
            </div>
          </article>

          <article className="app-card app-card-interactive flex flex-col justify-between rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Motor más reincidente
              </span>
              <span className="rounded-xl bg-rose-500/12 p-2 text-rose-500">
                <Activity className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-4 flex items-baseline gap-2.5">
              <span className="font-mono text-3xl font-bold text-[var(--text-primary)]">
                {topMotor ? `M-${String(topMotor.motorNumber).padStart(2, '0')}` : '—'}
              </span>
              {topMotor && (
                <span className="rounded-lg bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--accent)]">
                  {topMotor.lineName}
                </span>
              )}
            </div>
            <p className="mt-3 text-xs text-[var(--text-muted)]">
              {topMotor
                ? `${topMotor.stopCount} paradas · ${topMotor.totalMinutes} min acumulados`
                : 'Sin paradas de motor registradas'}
            </p>
          </article>

          <article className="app-card app-card-interactive flex flex-col justify-between rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Mantenimiento e incidentes
              </span>
              <span className="rounded-xl bg-[var(--accent-soft)] p-2 text-[var(--accent)]">
                <Wrench className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold text-[var(--text-primary)]">
                {allActivities.length}
              </span>
              <span className="text-xs text-[var(--text-muted)]">actividades registradas</span>
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              {externalDamages > 0 ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  <span className="font-medium text-amber-600 dark:text-amber-300">
                    {externalDamages} daño externo registrado
                  </span>
                </>
              ) : (
                'Sin daños externos registrados'
              )}
            </p>
          </article>
        </div>
      </div>

      {/* Resumen de producción estimada y botellas dejadas de producir */}
      {productionLoss && (
        <div className="app-card rounded-2xl p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PackageCheck className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Impacto en Producción (Botellas / Hora)
              </h3>
            </div>
            {!productionLoss.hasAnyBphConfigured && (
              <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                Configura BPH en Líneas/Productos o en la Receta para activar el cálculo
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-4 py-3">
              <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                Producción teórica del período
              </span>
              <span className="mt-1 block font-mono text-xl font-bold text-[var(--text-primary)]">
                {productionLoss.hasAnyBphConfigured
                  ? productionLoss.totalTheoreticalBottles.toLocaleString()
                  : '—'}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">botellas programadas</span>
            </div>

            <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3">
              <span className="block text-[11px] font-medium text-rose-300">
                Botellas dejadas de producir
              </span>
              <span className="mt-1 block font-mono text-xl font-bold text-rose-200">
                {productionLoss.hasAnyBphConfigured
                  ? productionLoss.totalLostBottles.toLocaleString()
                  : '—'}
              </span>
              <span className="text-[11px] text-rose-300/80">
                por paradas registradas
                {productionLoss.stopsWithoutBph > 0
                  ? ` (${productionLoss.stopsWithoutBph} sin BPH)`
                  : ''}
              </span>
            </div>

            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
              <span className="block text-[11px] font-medium text-emerald-300">
                Producción neta estimada
              </span>
              <span className="mt-1 block font-mono text-xl font-bold text-emerald-200">
                {productionLoss.hasAnyBphConfigured
                  ? productionLoss.totalEstimatedProducedBottles.toLocaleString()
                  : '—'}
              </span>
              <span className="text-[11px] text-emerald-300/80">
                botellas efectivamente producidas
              </span>
            </div>
          </div>

          {productionLoss.byLine.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {productionLoss.byLine.map((line) => (
                <div
                  key={line.lineCode}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px]"
                >
                  <span className="font-semibold text-[var(--text-primary)]">{line.lineName}</span>{' '}
                  <span className="text-[var(--text-muted)]">· {line.productName}</span>
                  {line.hasRecipeForPeriod && (
                    <span className="ml-1.5 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                      Receta
                    </span>
                  )}
                  <span className="ml-2 font-mono text-[var(--text-secondary)]">
                    {line.bph
                      ? `${line.lostBottles.toLocaleString()} perd. (${line.bph.toLocaleString()} bot/h)`
                      : 'Sin BPH'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pareto de causas raíz y distribución por velocidad */}
      {kpis.paretoByCategory.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="app-card rounded-2xl p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Pareto de paradas por causa raíz
              </h3>
              <span className="text-xs text-[var(--text-muted)]">Top 4</span>
            </div>
            <div className="space-y-3">
              {kpis.paretoByCategory.slice(0, 4).map((item, idx) => (
                <div key={item.category} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {item.label}
                    </span>
                    <span className="shrink-0 font-mono text-[var(--text-muted)]">
                      {item.totalMinutes} min ({item.sharePct}%) · {item.stopEvents} ev.
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      className={`h-full rounded-full transition-[width] duration-700 ease-out ${
                        idx === 0 ? 'bg-[var(--accent)]' : 'bg-[var(--accent)]/65'
                      }`}
                      style={{ width: `${item.sharePct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="app-card rounded-2xl p-5">
            <div className="mb-4 flex items-center gap-2">
              <Gauge className="h-4 w-4 text-emerald-500" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Incidencia por velocidad del motor
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {kpis.stopsBySpeedTier.map((sp) => (
                <div
                  key={sp.speedTier}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3.5 py-3"
                >
                  <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                    Velocidad {sp.label}
                  </span>
                  <span className="mt-1 block font-mono text-sm font-bold text-[var(--text-primary)]">
                    {sp.stopEvents} ev.
                  </span>
                  <span className="block font-mono text-xs text-[var(--text-secondary)]">
                    {sp.totalMinutes} min
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
