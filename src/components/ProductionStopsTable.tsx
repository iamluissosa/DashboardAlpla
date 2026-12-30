import { useState } from 'react';
import {
  CheckCircle2,
  AlertOctagon,
  Pencil,
  ChevronDown,
  ClipboardCheck,
  Download,
  Wrench,
} from 'lucide-react';
import type {
  ConveyorRecipe,
  DailyReport,
  HandoverStatus,
  ProductCatalogItem,
  ProductionLine,
} from '../types/alpla';
import { STOP_CATEGORY_LABELS } from '../utils/chartMetrics';
import { buildProductionStopsCsv, downloadCsvFile } from '../utils/csvExport';
import {
  computeLostBottles,
  findRecipeForStop,
  resolveTargetBph,
} from '../utils/productionImpact';
import type { StopToWorkOrderDraft } from './WorkOrdersPanel';

interface ProductionStopsTableProps {
  reports: DailyReport[];
  lines?: ProductionLine[];
  products?: ProductCatalogItem[];
  recipes?: ConveyorRecipe[];
  onEditReport?: (reportId: string, stopId?: string) => void;
  onUpdateHandover?: (
    reportId: string,
    status: HandoverStatus,
    notes?: string,
  ) => Promise<void>;
  onCreateWorkOrder?: (draft: StopToWorkOrderDraft) => void;
}

const SHIFT_LABELS: Record<DailyReport['shift'], string> = {
  diurno: 'Mañana',
  vespertino: 'Tarde',
  nocturno: 'Noche',
};

export function ProductionStopsTable({
  reports,
  lines = [],
  products = [],
  recipes = [],
  onEditReport,
  onUpdateHandover,
  onCreateWorkOrder,
}: ProductionStopsTableProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'stops' | 'clean'>('all');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [handoverBusyId, setHandoverBusyId] = useState<string | null>(null);

  const productionReports = reports.filter((r) => r.reportType === 'produccion');

  const rows = productionReports
    .flatMap((rep) =>
      rep.stops.map((stop) => ({
        ...stop,
        reportDate: rep.reportDate,
        shift: rep.shift,
        operatorName: rep.operatorName,
        handoverStatus: rep.handoverStatus ?? 'abierto',
      })),
    )
    .filter((row) => {
      if (statusFilter === 'stops') return row.hasStop;
      if (statusFilter === 'clean') return !row.hasStop;
      return true;
    });

  // Recetas cargadas cuyas líneas no tuvieron paradas registradas en los reportes mostrados
  const linesWithStopsOrReports = new Set(rows.map((r) => r.lineCode));
  const recipesWithoutStops =
    statusFilter === 'stops'
      ? []
      : recipes.filter(
          (rec) =>
            rec.status === 'activa' && !linesWithStopsOrReports.has(rec.lineCode),
        );

  return (
    <section className="app-card rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          aria-expanded={!isCollapsed}
          aria-controls="production-stops-content"
          className="group flex flex-1 min-w-0 items-center gap-3 rounded-lg text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 cursor-pointer"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] transition-colors group-hover:border-[var(--border-strong)] group-hover:text-[var(--text-primary)]">
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                isCollapsed ? '-rotate-90' : 'rotate-0'
              }`}
            />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-white group-hover:text-[var(--accent)] transition-colors">
                Bitácora de Paradas de Producción
              </h2>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                {rows.length} {rows.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Detalle por turno, operador, línea de envasado y motores afectados
            </p>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => {
              const csv = buildProductionStopsCsv(reports);
              downloadCsvFile(`alpla-paradas-${new Date().toISOString().slice(0, 10)}.csv`, csv);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
            Exportar CSV
          </button>
          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 text-xs">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'stops', label: 'Con parada' },
              { id: 'clean', label: 'Sin reporte' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatusFilter(tab.id);
                if (isCollapsed) setIsCollapsed(false);
              }}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                statusFilter === tab.id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
          </div>
        </div>
      </div>

      {!isCollapsed && (
        <div id="production-stops-content" className="mt-4 space-y-4">
        {productionReports.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-[var(--text-secondary)]">
              <ClipboardCheck className="h-4 w-4 text-[var(--accent)]" />
              <span className="font-medium">Entrega de Turno (Shift Handover):</span>
              <span className="text-[var(--text-muted)]">
                {productionReports.filter((r) => r.handoverStatus === 'recibido').length}/
                {productionReports.length} turnos recibidos
              </span>
            </div>
            {onUpdateHandover && productionReports[0] && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[var(--text-muted)]">
                  Último turno ({productionReports[0].reportDate} · {SHIFT_LABELS[productionReports[0].shift]}):
                </span>
                <button
                  type="button"
                  disabled={handoverBusyId === productionReports[0].id}
                  onClick={async () => {
                    const rep = productionReports[0];
                    const nextStatus: HandoverStatus =
                      rep.handoverStatus === 'recibido'
                        ? 'entregado'
                        : rep.handoverStatus === 'entregado'
                          ? 'recibido'
                          : 'entregado';
                    setHandoverBusyId(rep.id);
                    try {
                      await onUpdateHandover(rep.id, nextStatus);
                    } finally {
                      setHandoverBusyId(null);
                    }
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    productionReports[0].handoverStatus === 'recibido'
                      ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                      : productionReports[0].handoverStatus === 'entregado'
                        ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border border-amber-500/30 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  }`}
                >
                  {productionReports[0].handoverStatus === 'recibido'
                    ? 'Recibido ✓'
                    : productionReports[0].handoverStatus === 'entregado'
                      ? 'Marcar Recibido'
                      : 'Entregar Turno'}
                </button>
              </div>
            )}
          </div>
        )}
        <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
              <th className="py-3 pr-4 font-medium">Fecha</th>
              <th className="py-3 pr-4 font-medium">Turno</th>
              <th className="py-3 pr-4 font-medium">Operador</th>
              <th className="py-3 pr-4 font-medium">Línea / Producto</th>
              <th className="py-3 pr-4 font-medium">Estado / Motores</th>
              <th className="py-3 pr-4 text-right font-medium">Tiempo / Pérdida</th>
              {(onEditReport || onCreateWorkOrder) && (
                <th className="py-3 text-right font-medium">Acción</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {rows.length === 0 && recipesWithoutStops.length === 0 ? (
              <tr>
                <td
                  colSpan={onEditReport || onCreateWorkOrder ? 7 : 6}
                  className="py-8 text-center text-[var(--text-muted)]"
                >
                  No hay registros para el filtro seleccionado.
                </td>
              </tr>
            ) : (
              <>
              {rows.map((row) => {
                const matchedRecipe = findRecipeForStop({
                  lineCode: row.lineCode,
                  lineId: row.lineId,
                  productName: row.productName,
                  productId: row.productId,
                  reportDate: row.reportDate,
                  shift: row.shift,
                  recipes,
                });
                const resolvedBph = resolveTargetBph({
                  lineId: row.lineId,
                  lineCode: row.lineCode,
                  productId: row.productId,
                  productName: row.productName,
                  reportDate: row.reportDate,
                  shift: row.shift,
                  lines,
                  products,
                  recipes,
                });
                const lostBottles = row.hasStop
                  ? computeLostBottles(row.downtimeMinutes, resolvedBph.bph)
                  : 0;
                return (
                <tr key={row.id} className="hover:bg-[var(--surface-hover)] transition-colors">
                  <td className="py-3 pr-4 font-mono text-xs text-[var(--text-secondary)]">
                    {row.reportDate}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        row.shift === 'diurno'
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'bg-indigo-500/15 text-indigo-300'
                      }`}
                    >
                      {SHIFT_LABELS[row.shift]}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-[var(--text-primary)]">{row.operatorName}</td>
                  <td className="py-3 pr-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-white">{row.lineName}</span>
                      {matchedRecipe && (
                        <span
                          className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]"
                          title={`Receta: ${matchedRecipe.referenceName || matchedRecipe.effectivePeriod}`}
                        >
                          Receta
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">{row.productName}</div>
                  </td>
                  <td className="py-3 pr-4">
                    {row.hasStop ? (
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AlertOctagon className="h-3.5 w-3.5 text-amber-400" />
                          {row.motors.map((m) => (
                            <span
                              key={m}
                              className="font-mono rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-xs text-amber-300"
                            >
                              M{String(m).padStart(2, '0')}
                            </span>
                          ))}
                          {row.stopCategory && (
                            <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                              {STOP_CATEGORY_LABELS[row.stopCategory]}
                            </span>
                          )}
                          {row.speedTierAtStop && (
                            <span className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] text-[var(--accent)]">
                              Vel. {row.speedTierAtStop}
                            </span>
                          )}
                        </div>
                        {row.rootCause && (
                          <p className="text-[11px] text-[var(--text-muted)]">{row.rootCause}</p>
                        )}
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Sin reporte (operativa)
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums">
                    {row.hasStop ? (
                      <div>
                        <span className="font-semibold text-amber-300">
                          {row.downtimeMinutes} min
                        </span>
                        {resolvedBph.bph ? (
                          <span className="block text-[10px] text-rose-300">
                            −{lostBottles.toLocaleString()} bot.
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-[var(--text-muted)]">0 min</span>
                    )}
                  </td>
                  {(onEditReport || onCreateWorkOrder) && (
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {onCreateWorkOrder && row.hasStop && (
                          <button
                            type="button"
                            onClick={() =>
                              onCreateWorkOrder({
                                sourceStopId: row.id,
                                lineCode: row.lineCode,
                                motorNumber: row.motors[0],
                                title: `Atender parada en ${row.lineName}${
                                  row.motors.length > 0
                                    ? ` (Motor ${row.motors.map((m) => `M${String(m).padStart(2, '0')}`).join(', ')})`
                                    : ''
                                }`,
                                description:
                                  row.rootCause ||
                                  `Parada de ${row.downtimeMinutes} min reportada el ${row.reportDate} por ${row.operatorName}.`,
                              })
                            }
                            title="Generar Orden de Trabajo desde esta parada"
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/20"
                          >
                            <Wrench className="h-3 w-3" />
                            Crear OT
                          </button>
                        )}
                        {onEditReport && (
                          <button
                            type="button"
                            onClick={() => onEditReport(row.reportId, row.id)}
                            title="Modificar este reporte"
                            aria-label={`Modificar reporte del ${row.reportDate} en ${row.lineName}`}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                          >
                            <Pencil className="h-3 w-3" />
                            Editar
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
                );
              })}
              {recipesWithoutStops.map((rec) => (
                <tr
                  key={`rec-${rec.id}`}
                  className="bg-emerald-500/[0.03] hover:bg-[var(--surface-hover)] transition-colors"
                >
                  <td className="py-3 pr-4 font-mono text-xs text-[var(--text-secondary)]">
                    {rec.recipeDate}
                  </td>
                  <td className="py-3 pr-4">
                    <span className="inline-flex rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
                      {rec.shift ? SHIFT_LABELS[rec.shift] : 'General'}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-xs text-[var(--text-muted)]">—</td>
                  <td className="py-3 pr-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-white">{rec.lineName}</span>
                      <span className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                        Receta activa
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {rec.productName}
                      {rec.referenceName ? ` · ${rec.referenceName}` : ''}
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Receta cargada · Sin paradas
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-xs text-[var(--text-muted)]">
                    0 min
                  </td>
                  {(onEditReport || onCreateWorkOrder) && (
                    <td className="py-3 text-right text-[11px] text-[var(--text-muted)]">—</td>
                  )}
                </tr>
              ))}
              </>
            )}
          </tbody>
        </table>
        </div>
      </div>
      )}
    </section>
  );
}
