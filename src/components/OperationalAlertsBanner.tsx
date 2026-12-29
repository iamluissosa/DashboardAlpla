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
      className="app-card overflow-hidden rounded-2xl border-l-[3px] border-l-[var(--status-warn)] p-4"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[var(--status-warn-soft)] text-[var(--status-warn)]">
            <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.9} />
          </span>
          <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            {alerts.length} {alerts.length === 1 ? 'alerta operativa activa' : 'alertas operativas activas'}
          </h2>
          {criticalCount > 0 && (
            <span className="rounded-md border border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-danger)]">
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
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {alerts.slice(0, 6).map((alert) => {
            const isCritical = alert.severity === 'critica';
            return (
              <button
                key={alert.id}
                type="button"
                onClick={() => onNavigateModule(alert.targetModule)}
                className={`group flex items-start justify-between gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  isCritical
                    ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] hover:brightness-105'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <AlertOctagon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isCritical ? 'text-[var(--status-danger)]' : 'text-[var(--status-warn)]'
                      }`}
                    />
                    <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {alert.title}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">{alert.detail}</p>
                </div>
                <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)]" />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
