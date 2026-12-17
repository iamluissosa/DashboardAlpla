import { useState } from 'react';
import { AlertTriangle, Download, Pencil, Wrench } from 'lucide-react';
import type { DailyReport, MaintenanceCategory } from '../types/alpla';
import { buildMaintenanceActivitiesCsv, downloadCsvFile } from '../utils/csvExport';

interface MaintenanceLogProps {
  reports: DailyReport[];
  onEditReport?: (reportId: string, activityId?: string) => void;
}

const CATEGORY_META: Record<
  MaintenanceCategory,
  { label: string; badgeClass: string }
> = {
  preventivo: {
    label: 'Preventivo',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  dano_externo: {
    label: 'Daño Externo',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  limpieza: {
    label: 'Limpieza',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  inspeccion: {
    label: 'Inspección',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  },
  ajuste: {
    label: 'Ajuste',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  correctivo: {
    label: 'Correctivo',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  },
};

export function MaintenanceLog({ reports, onEditReport }: MaintenanceLogProps) {
  const [catFilter, setCatFilter] = useState<'all' | MaintenanceCategory>('all');

  const items = reports
    .filter((r) => r.reportType === 'mantenimiento')
    .flatMap((rep) =>
      rep.activities.map((act) => ({
        ...act,
        reportDate: rep.reportDate,
        operatorName: rep.operatorName,
      })),
    )
    .filter((item) => (catFilter === 'all' ? true : item.category === catFilter));

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-sky-500/10 p-2 text-sky-400">
            <Wrench className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-white">
              Bitácora de Mantenimiento e Intervenciones
            </h2>
            <p className="text-xs text-slate-400">
              Trabajos preventivos, limpieza de tramos, ajustes y daños reportados
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => {
              const csv = buildMaintenanceActivitiesCsv(reports);
              downloadCsvFile(
                `alpla-mantenimiento-${new Date().toISOString().slice(0, 10)}.csv`,
                csv,
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            Exportar CSV
          </button>
          <select
            aria-label="Filtrar categoría de mantenimiento"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'all' | MaintenanceCategory)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
          >
            <option value="all">Todas las categorías</option>
            {Object.entries(CATEGORY_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.length === 0 ? (
          <p className="col-span-full py-8 text-center text-sm text-slate-400">
            No hay actividades de mantenimiento para este filtro.
          </p>
        ) : (
          items.map((item) => {
            const meta = CATEGORY_META[item.category];
            return (
              <article
                key={item.id}
                className={`rounded-lg border p-4 transition ${
                  item.isExternalDamage
                    ? 'border-rose-500/40 bg-rose-950/20'
                    : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-semibold text-white">
                      {item.lineName}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-400">{item.reportDate}</span>
                    {onEditReport && (
                      <button
                        type="button"
                        onClick={() => onEditReport(item.reportId, item.id)}
                        title="Modificar este reporte de mantenimiento"
                        aria-label={`Modificar actividad del ${item.reportDate} en ${item.lineName}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-slate-300 transition hover:border-sky-500/50 hover:bg-sky-500/15 hover:text-sky-300"
                      >
                        <Pencil className="h-3 w-3" />
                        Editar
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                  {item.description}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  {item.allMotors && (
                    <span className="rounded bg-slate-800/80 px-2 py-0.5 text-slate-300">
                      Todos los motores
                    </span>
                  )}
                  {item.motorsAffected.map((m) => (
                    <span
                      key={m}
                      className="font-mono rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-300"
                    >
                      Tramo M{String(m).padStart(2, '0')}
                    </span>
                  ))}
                  {item.responsibleParty && (
                    <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-0.5 font-medium text-rose-300">
                      <AlertTriangle className="h-3 w-3" />
                      Responsable: {item.responsibleParty}
                    </span>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
