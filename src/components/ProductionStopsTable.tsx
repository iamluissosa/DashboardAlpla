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
import type { DailyReport, HandoverStatus } from '../types/alpla';
import { STOP_CATEGORY_LABELS } from '../utils/chartMetrics';
import { buildProductionStopsCsv, downloadCsvFile } from '../utils/csvExport';
import type { StopToWorkOrderDraft } from './WorkOrdersPanel';

interface ProductionStopsTableProps {
  reports: DailyReport[];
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

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          aria-expanded={!isCollapsed}
          aria-controls="production-stops-content"
          className="group flex flex-1 min-w-0 items-center gap-3 rounded-lg text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 cursor-pointer"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-400 transition-colors group-hover:border-slate-700 group-hover:text-slate-200">
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                isCollapsed ? '-rotate-90' : 'rotate-0'
              }`}
            />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-white group-hover:text-sky-200 transition-colors">
                Bitácora de Paradas de Producción
              </h2>
              <span className="rounded-full border border-slate-800 bg-slate-950 px-2 py-0.5 text-[11px] font-medium text-slate-400">
                {rows.length} {rows.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            Exportar CSV
          </button>
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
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
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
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
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              <ClipboardCheck className="h-4 w-4 text-sky-400" />
              <span className="font-medium">Entrega de Turno (Shift Handover):</span>
              <span className="text-slate-400">
                {productionReports.filter((r) => r.handoverStatus === 'recibido').length}/
                {productionReports.length} turnos recibidos
              </span>
            </div>
            {onUpdateHandover && productionReports[0] && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">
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
                        ? 'border border-sky-500/30 bg-sky-500/15 text-sky-300'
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
            <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
              <th className="py-3 pr-4 font-medium">Fecha</th>
              <th className="py-3 pr-4 font-medium">Turno</th>
              <th className="py-3 pr-4 font-medium">Operador</th>
              <th className="py-3 pr-4 font-medium">Línea / Producto</th>
              <th className="py-3 pr-4 font-medium">Estado / Motores</th>
              <th className="py-3 pr-4 text-right font-medium">Tiempo</th>
              {(onEditReport || onCreateWorkOrder) && (
                <th className="py-3 text-right font-medium">Acción</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={onEditReport || onCreateWorkOrder ? 7 : 6}
                  className="py-8 text-center text-slate-400"
                >
                  No hay registros para el filtro seleccionado.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-3 pr-4 font-mono text-xs text-slate-300">
                    {row.reportDate}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        row.shift === 'diurno'
                          ? 'bg-sky-500/15 text-sky-300'
                          : 'bg-indigo-500/15 text-indigo-300'
                      }`}
                    >
                      {SHIFT_LABELS[row.shift]}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-slate-200">{row.operatorName}</td>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-white">{row.lineName}</div>
                    <div className="text-xs text-slate-400">{row.productName}</div>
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
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                              {STOP_CATEGORY_LABELS[row.stopCategory]}
                            </span>
                          )}
                          {row.speedTierAtStop && (
                            <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] text-sky-300">
                              Vel. {row.speedTierAtStop}
                            </span>
                          )}
                        </div>
                        {row.rootCause && (
                          <p className="text-[11px] text-slate-400">{row.rootCause}</p>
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
                      <span className="font-semibold text-amber-300">
                        {row.downtimeMinutes} min
                      </span>
                    ) : (
                      <span className="text-slate-500">0 min</span>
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
                            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-sky-500/50 hover:bg-sky-500/15 hover:text-sky-300"
                          >
                            <Pencil className="h-3 w-3" />
                            Editar
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </div>
      )}
    </section>
  );
}
