import { useState } from 'react';
import { CheckCircle2, AlertOctagon, Pencil, ChevronDown } from 'lucide-react';
import type { DailyReport } from '../types/alpla';

interface ProductionStopsTableProps {
  reports: DailyReport[];
  onEditReport?: (reportId: string, stopId?: string) => void;
}

const SHIFT_LABELS: Record<DailyReport['shift'], string> = {
  diurno: 'Mañana',
  vespertino: 'Tarde',
  nocturno: 'Noche',
};

export function ProductionStopsTable({ reports, onEditReport }: ProductionStopsTableProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'stops' | 'clean'>('all');
  const [isCollapsed, setIsCollapsed] = useState(false);

  const rows = reports
    .filter((r) => r.reportType === 'produccion')
    .flatMap((rep) =>
      rep.stops.map((stop) => ({
        ...stop,
        reportDate: rep.reportDate,
        shift: rep.shift,
        operatorName: rep.operatorName,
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

      {!isCollapsed && (
        <div id="production-stops-content" className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
              <th className="py-3 pr-4 font-medium">Fecha</th>
              <th className="py-3 pr-4 font-medium">Turno</th>
              <th className="py-3 pr-4 font-medium">Operador</th>
              <th className="py-3 pr-4 font-medium">Línea / Producto</th>
              <th className="py-3 pr-4 font-medium">Estado / Motores</th>
              <th className="py-3 pr-4 text-right font-medium">Tiempo</th>
              {onEditReport && <th className="py-3 text-right font-medium">Acción</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={onEditReport ? 7 : 6} className="py-8 text-center text-slate-400">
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
                  {onEditReport && (
                    <td className="py-3 text-right">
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
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      )}
    </section>
  );
}
