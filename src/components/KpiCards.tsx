import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gauge,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { DailyReport, MotorMetric } from '../types/alpla';
import { computeIndustrialKpis } from '../utils/chartMetrics';

interface KpiCardsProps {
  reports: DailyReport[];
  topMotor: MotorMetric | null;
}

export function KpiCards({ reports, topMotor }: KpiCardsProps) {
  const allStops = reports.flatMap((r) => r.stops);
  const totalDowntime = allStops.reduce((acc, s) => acc + s.downtimeMinutes, 0);
  const stopEvents = allStops.filter((s) => s.hasStop).length;
  const cleanLineShifts = allStops.filter((s) => !s.hasStop).length;

  const allActivities = reports.flatMap((r) => r.activities);
  const externalDamages = allActivities.filter((a) => a.isExternalDamage).length;

  const kpis = computeIndustrialKpis(reports);
  const availabilityHealthy = kpis.availabilityPct >= 95;

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <article className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Disponibilidad
            </span>
            <span
              className={`rounded-lg p-2 ${
                availabilityHealthy
                  ? 'bg-emerald-500/10 text-emerald-400'
                  : 'bg-amber-500/10 text-amber-400'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-white">
              {kpis.availabilityPct}%
            </span>
            <span className="text-xs text-slate-400">meta ≥95%</span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full ${
                availabilityHealthy ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
              style={{ width: `${Math.min(100, kpis.availabilityPct)}%` }}
            />
          </div>
        </article>

        <article className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Parada · MTTR / MTBF
            </span>
            <span className="rounded-lg bg-amber-500/10 p-2 text-amber-400">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-white">
              {totalDowntime}
            </span>
            <span className="text-sm text-slate-400">min ({stopEvents} fallas)</span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            MTTR:{' '}
            <span className="font-mono font-medium text-slate-200">{kpis.mttrMinutes}m</span> ·
            MTBF:{' '}
            <span className="font-mono font-medium text-slate-200">{kpis.mtbfMinutes}m</span>
          </p>
        </article>

        <article className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Turnos Sin Reporte
            </span>
            <span className="rounded-lg bg-emerald-500/10 p-2 text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-white">
              {cleanLineShifts}
            </span>
            <span className="text-sm text-slate-400">/ {allStops.length} líneas-turno</span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Operación continua sin paradas reportadas
          </p>
        </article>

        <article className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Motor Más Reincidente
            </span>
            <span className="rounded-lg bg-rose-500/10 p-2 text-rose-400">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-white">
              {topMotor ? `M-${String(topMotor.motorNumber).padStart(2, '0')}` : '—'}
            </span>
            {topMotor && (
              <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium text-sky-300">
                {topMotor.lineName}
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-400">
            {topMotor
              ? `${topMotor.stopCount} paradas (${topMotor.totalMinutes} min acumulados)`
              : 'Sin paradas de motor registradas'}
          </p>
        </article>

        <article className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Mantenimiento e Incidentes
            </span>
            <span className="rounded-lg bg-sky-500/10 p-2 text-sky-400">
              <Wrench className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-white">
              {allActivities.length}
            </span>
            <span className="text-sm text-slate-400">actividades</span>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
            {externalDamages > 0 ? (
              <>
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                <span className="text-amber-300">
                  {externalDamages} daño externo registrado
                </span>
              </>
            ) : (
              'Sin daños externos registrados'
            )}
          </p>
        </article>
      </div>

      {kpis.paretoByCategory.length > 0 && (
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4 lg:grid-cols-2">
          <div>
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Pareto de Paradas por Causa Raíz
            </h3>
            <div className="space-y-2">
              {kpis.paretoByCategory.slice(0, 4).map((item) => (
                <div key={item.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">{item.label}</span>
                    <span className="font-mono text-slate-400">
                      {item.totalMinutes} min ({item.sharePct}%) · {item.stopEvents} ev.
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-sky-400"
                      style={{ width: `${item.sharePct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Gauge className="h-3.5 w-3.5 text-emerald-400" />
              Incidencia por Velocidad del Motor
            </h3>
            <div className="flex flex-wrap gap-2">
              {kpis.stopsBySpeedTier.map((sp) => (
                <div
                  key={sp.speedTier}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                >
                  <span className="block text-[11px] text-slate-400">Velocidad {sp.label}</span>
                  <span className="font-mono font-semibold text-white">
                    {sp.stopEvents} ev. · {sp.totalMinutes} min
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
