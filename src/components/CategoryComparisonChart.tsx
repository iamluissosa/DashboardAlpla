import type {
  CategoryComparisonRow,
  EntityEfficiencySummary,
  SpeedTierComparisonRow,
} from '../utils/comparisonMetrics';

interface CategoryComparisonChartProps {
  entities: EntityEfficiencySummary[];
  categoryRows: CategoryComparisonRow[];
  speedTierRows: SpeedTierComparisonRow[];
}

export function CategoryComparisonChart({
  entities,
  categoryRows,
  speedTierRows,
}: CategoryComparisonChartProps) {
  const maxCatMinutes = Math.max(
    ...categoryRows.flatMap((r) => entities.map((e) => r.byEntity[e.key]?.minutes ?? 0)),
    1,
  );
  const maxSpeedMinutes = Math.max(
    ...speedTierRows.flatMap((r) => entities.map((e) => r.byEntity[e.key]?.minutes ?? 0)),
    1,
  );

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Pareto comparativo por categoría de parada */}
      <article className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 lg:col-span-7">
        <h3 className="text-base font-semibold text-white">
          Comparativa por Categoría de Falla
        </h3>
        <p className="text-xs text-[var(--text-muted)]">
          Minutos de parada acumulados y participación (%) por cada entidad
        </p>

        {categoryRows.length === 0 ? (
          <p className="py-10 text-center text-sm text-[var(--text-muted)]">
            No se registraron paradas con causa en esta selección.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {categoryRows.map((row) => (
              <div key={row.category} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{row.label}</span>
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {row.totalMinutes} min · {row.totalEvents} ev.
                  </span>
                </div>
                <div className="space-y-1">
                  {entities.map((ent) => {
                    const cell = row.byEntity[ent.key];
                    const mins = cell?.minutes ?? 0;
                    const share = cell?.sharePct ?? 0;
                    const widthPct = maxCatMinutes > 0 ? (mins / maxCatMinutes) * 100 : 0;
                    return (
                      <div key={ent.key} className="flex items-center gap-2 text-[11px]">
                        <span className="w-24 truncate text-[var(--text-muted)]" title={ent.label}>
                          {ent.label}
                        </span>
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.max(mins > 0 ? 2 : 0, widthPct)}%`,
                              backgroundColor: ent.color,
                            }}
                          />
                        </div>
                        <span className="w-20 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                          {mins}m ({share}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </article>

      {/* Comparativa por velocidad del motor en falla */}
      <article className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 lg:col-span-5">
        <h3 className="text-base font-semibold text-white">
          Fallas por Velocidad de Operación
        </h3>
        <p className="text-xs text-[var(--text-muted)]">
          Distribución de paradas según régimen del motor (Alta / Media / Baja)
        </p>

        {speedTierRows.length === 0 ? (
          <p className="py-10 text-center text-sm text-[var(--text-muted)]">
            Sin paradas registradas en este período.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {speedTierRows.map((row) => (
              <div key={row.speedTier} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{row.label}</span>
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {row.totalMinutes} min · {row.totalEvents} ev.
                  </span>
                </div>
                <div className="space-y-1">
                  {entities.map((ent) => {
                    const cell = row.byEntity[ent.key];
                    const mins = cell?.minutes ?? 0;
                    const widthPct = maxSpeedMinutes > 0 ? (mins / maxSpeedMinutes) * 100 : 0;
                    return (
                      <div key={ent.key} className="flex items-center gap-2 text-[11px]">
                        <span className="w-20 truncate text-[var(--text-muted)]" title={ent.label}>
                          {ent.label}
                        </span>
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.max(mins > 0 ? 2 : 0, widthPct)}%`,
                              backgroundColor: ent.color,
                            }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                          {mins}m
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}
