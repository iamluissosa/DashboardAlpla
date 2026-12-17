import { AlertOctagon, AlertTriangle, ArrowRight } from 'lucide-react';
import type { DailyReport, MotorMetric } from '../types/alpla';
import type { AppModuleId } from '../utils/navigation';
import { buildOperationalAlerts } from '../utils/operationalAlerts';

interface OperationalAlertsBannerProps {
  reports: DailyReport[];
  motorMetrics: MotorMetric[];
  onNavigateModule: (moduleId: AppModuleId) => void;
}

export function OperationalAlertsBanner({
  reports,
  motorMetrics,
  onNavigateModule,
}: OperationalAlertsBannerProps) {
  const alerts = buildOperationalAlerts(reports, motorMetrics);
  if (alerts.length === 0) return null;

  const criticalCount = alerts.filter((a) => a.severity === 'critica').length;

  return (
    <section className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-200">
            Alertas Operativas Activas ({alerts.length})
          </h2>
          {criticalCount > 0 && (
            <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
              {criticalCount} crítica{criticalCount > 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {alerts.slice(0, 6).map((alert) => (
          <button
            key={alert.id}
            type="button"
            onClick={() => onNavigateModule(alert.targetModule)}
            className={`group flex items-start justify-between gap-2 rounded-lg border p-2.5 text-left transition ${
              alert.severity === 'critica'
                ? 'border-rose-500/30 bg-rose-950/30 hover:border-rose-400/50'
                : 'border-amber-500/25 bg-slate-900/70 hover:border-amber-400/50'
            }`}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <AlertOctagon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    alert.severity === 'critica' ? 'text-rose-400' : 'text-amber-400'
                  }`}
                />
                <span className="truncate text-xs font-semibold text-white">
                  {alert.title}
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-400">{alert.detail}</p>
            </div>
            <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500 transition group-hover:text-white" />
          </button>
        ))}
      </div>
    </section>
  );
}
