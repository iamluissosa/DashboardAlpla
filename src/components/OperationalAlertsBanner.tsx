import { useState } from 'react';
import { AlertOctagon, AlertTriangle, ArrowRight, ChevronDown } from 'lucide-react';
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
  const [expanded, setExpanded] = useState(true);
  const alerts = buildOperationalAlerts(reports, motorMetrics);
  if (alerts.length === 0) return null;

  const criticalCount = alerts.filter((a) => a.severity === 'critica').length;

  return (
    <section
      aria-label="Alertas operativas activas"
      className="app-card overflow-hidden rounded-2xl border-l-4 border-l-amber-500 p-4"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
            <AlertTriangle className="h-4 w-4" />
          </span>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {alerts.length} {alerts.length === 1 ? 'alerta operativa activa' : 'alertas operativas activas'}
          </h2>
          {criticalCount > 0 && (
            <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-300">
              {criticalCount} crítica{criticalCount > 1 ? 's' : ''}
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 text-[var(--text-muted)] transition-transform duration-200 ${
            expanded ? 'rotate-0' : '-rotate-90'
          }`}
        />
      </button>

      {expanded && (
        <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {alerts.slice(0, 6).map((alert) => {
            const isCritical = alert.severity === 'critica';
            return (
              <button
                key={alert.id}
                type="button"
                onClick={() => onNavigateModule(alert.targetModule)}
                className={`group flex items-start justify-between gap-2.5 rounded-xl border p-3 text-left transition ${
                  isCritical
                    ? 'border-rose-500/25 bg-rose-500/8 hover:border-rose-500/45'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-muted)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <AlertOctagon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isCritical ? 'text-rose-500' : 'text-amber-500'
                      }`}
                    />
                    <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {alert.title}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">{alert.detail}</p>
                </div>
                <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)]" />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
