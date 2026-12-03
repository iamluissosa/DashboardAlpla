import { Activity, AlertTriangle, CheckCircle2, Clock, Wrench } from 'lucide-react';
import type { DailyReport, MotorMetric } from '../types/alpla';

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

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <article className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Tiempo Total de Parada
          </span>
          <span className="rounded-lg bg-amber-500/10 p-2 text-amber-400">
            <Clock className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-mono text-3xl font-semibold tabular-nums text-white">
            {totalDowntime}
          </span>
          <span className="text-sm text-slate-400">min</span>
        </div>
        <p className="mt-2 text-xs text-slate-400">
          Distribuidos en <span className="font-medium text-slate-200">{stopEvents}</span> eventos
          con falla de motor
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
    </section>
  );
}
