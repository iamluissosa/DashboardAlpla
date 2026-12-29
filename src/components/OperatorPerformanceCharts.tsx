import { useState } from 'react';
import { Activity, Clock, Gauge, UserCheck } from 'lucide-react';
import type { DailyReport } from '../types/alpla';
import { buildOperatorMetrics } from '../utils/chartMetrics';

interface OperatorPerformanceChartsProps {
  reports: DailyReport[];
}

function continuityBarClass(rate: number): string {
  if (rate >= 75) return 'bg-emerald-400';
  if (rate >= 40) return 'bg-amber-400';
  return 'bg-rose-400';
}

function continuityTextClass(rate: number): string {
  if (rate >= 75) return 'text-emerald-300';
  if (rate >= 40) return 'text-amber-300';
  return 'text-rose-300';
}

export function OperatorPerformanceCharts({ reports }: OperatorPerformanceChartsProps) {
  const operators = buildOperatorMetrics(reports);
  const [selectedName, setSelectedName] = useState<string | null>(null);

  if (operators.length === 0) {
    return (
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5">
        <div className="flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-base font-semibold text-white">Desempeño por Operador</h2>
        </div>
        <p className="py-8 text-center text-sm text-[var(--text-muted)]">
          No hay reportes de producción con operador registrado en este filtro.
        </p>
      </section>
    );
  }

  const activeOperator =
    operators.find((op) => op.operatorName === selectedName) ?? operators[0];

  const maxShiftMinutes = Math.max(
    ...activeOperator.shifts.map((s) => s.downtimeMinutes),
    1,
  );
  const maxMotorMinutes = Math.max(
    ...activeOperator.topMotors.map((m) => m.totalMinutes),
    1,
  );

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-5">
      {/* Encabezado y selector de operador */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-base font-semibold text-white">Desempeño por Operador</h2>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Rendimiento por turno y motores con mayor afectación durante su operación
          </p>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Seleccionar operador"
        >
          {operators.map((op) => {
            const isSelected = op.operatorName === activeOperator.operatorName;
            return (
              <button
                key={op.operatorName}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedName(op.operatorName)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  isSelected
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-sm'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <span>{op.operatorName}</span>
                <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                  {op.totalMinutes}m
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid principal: Desempeño por turno + Motores afectados */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Desempeño por turno */}
        <div className="space-y-4 lg:col-span-7">
          {/* Resumen KPI del operador */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <span>Continuidad</span>
                <Gauge className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <div
                className={`mt-1 font-mono text-2xl font-bold tabular-nums ${continuityTextClass(
                  activeOperator.continuityRate,
                )}`}
              >
                {activeOperator.continuityRate}%
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {activeOperator.cleanLineShifts}/{activeOperator.totalLineShifts} líneas-turno limpias
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <span>Tiempo en Parada</span>
                <Clock className="h-3.5 w-3.5 text-amber-400" />
              </div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                {activeOperator.totalMinutes}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">min</span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {activeOperator.stopLineShifts}{' '}
                {activeOperator.stopLineShifts === 1 ? 'evento de parada' : 'eventos de parada'}
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <span>Turnos Cubiertos</span>
                <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
              </div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                {activeOperator.totalReports}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {activeOperator.topMotors.length}{' '}
                {activeOperator.topMotors.length === 1 ? 'motor afectado' : 'motores afectados'}
              </div>
            </div>
          </div>

          {/* Desglose por turno (Mañana / Tarde / Noche) */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Desempeño por Turno · {activeOperator.operatorName}
              </h3>
              <span className="text-[11px] text-[var(--text-muted)]">
                Minutos de parada vs. continuidad operativa
              </span>
            </div>

            <div className="space-y-4">
              {activeOperator.shifts.map((shift) => {
                const hasData = shift.lineShifts > 0;
                const minWidthPct =
                  shift.downtimeMinutes > 0
                    ? Math.max(8, Math.round((shift.downtimeMinutes / maxShiftMinutes) * 100))
                    : 0;

                return (
                  <div key={shift.shift} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-sm"
                          style={{ backgroundColor: shift.color }}
                        />
                        <span className="font-semibold text-[var(--text-primary)]">{shift.label}</span>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          ({shift.reportsCount}{' '}
                          {shift.reportsCount === 1 ? 'reporte' : 'reportes'})
                        </span>
                      </div>

                      {hasData ? (
                        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                          <span className={continuityTextClass(shift.continuityRate)}>
                            {shift.continuityRate}% cont. ({shift.cleanLineShifts}/{shift.lineShifts})
                          </span>
                          <span className="font-semibold text-[var(--text-primary)]">
                            {shift.downtimeMinutes} min
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          Sin actividad en este turno
                        </span>
                      )}
                    </div>

                    {hasData && (
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {/* Barra de minutos de parada */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                            <span>Parada acumulada</span>
                            <span className="font-mono tabular-nums">
                              {shift.downtimeMinutes}m ({shift.stopLineShifts} par.)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                            <div
                              style={{
                                width: `${minWidthPct}%`,
                                backgroundColor: shift.color,
                              }}
                              className="h-full rounded-full transition-all"
                            />
                          </div>
                        </div>

                        {/* Barra de continuidad */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                            <span>Continuidad sin falla</span>
                            <span className="font-mono tabular-nums">{shift.continuityRate}%</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                            <div
                              style={{ width: `${shift.continuityRate}%` }}
                              className={`h-full rounded-full transition-all ${continuityBarClass(
                                shift.continuityRate,
                              )}`}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Comparativa rápida entre operadores cuando hay más de uno */}
          {operators.length > 1 && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
              <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Comparativa General de Operadores
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {operators.map((op) => {
                  const isCurrent = op.operatorName === activeOperator.operatorName;
                  return (
                    <button
                      key={op.operatorName}
                      type="button"
                      onClick={() => setSelectedName(op.operatorName)}
                      className={`rounded-lg border p-2.5 text-left transition ${
                        isCurrent
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--text-primary)]">{op.operatorName}</span>
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                          {op.totalMinutes}m · {op.continuityRate}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                        <div
                          style={{ width: `${op.continuityRate}%` }}
                          className={`h-full rounded-full transition-all ${continuityBarClass(
                            op.continuityRate,
                          )}`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Motores con mayor afectación para el operador */}
        <div className="flex flex-col rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 lg:col-span-5">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Motores con Mayor Afectación · {activeOperator.operatorName}
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Ranking de motores con más paradas y minutos acumulados con este operador
            </p>
          </div>

          <div className="mt-4 flex-1 space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {activeOperator.topMotors.length === 0 ? (
              <div className="flex h-full min-h-[160px] items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                Este operador no registra paradas de motor en el período seleccionado.
              </div>
            ) : (
              activeOperator.topMotors.map((m, idx) => {
                const widthPct = Math.max(
                  10,
                  Math.round((m.totalMinutes / maxMotorMinutes) * 100),
                );
                return (
                  <div
                    key={`${m.lineCode}-${m.motorNumber}`}
                    className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          #{idx + 1}
                        </span>
                        <span className="rounded border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300">
                          Motor {String(m.motorNumber).padStart(2, '0')}
                        </span>
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          {m.lineName}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs tabular-nums">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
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
        </div>
      </div>
    </section>
  );
}
