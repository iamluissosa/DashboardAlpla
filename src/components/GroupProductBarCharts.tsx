import { useState, type ReactNode } from 'react';
import { Package, Users } from 'lucide-react';
import type { DailyReport, OperatorProfile } from '../types/alpla';
import {
  buildGroupDowntimeMetrics,
  buildProductDowntimeMetrics,
} from '../utils/chartMetrics';

interface GroupProductBarChartsProps {
  reports: DailyReport[];
  operators: OperatorProfile[];
}

type BarMetricMode = 'minutes' | 'stops';

interface BarDatum {
  key: string;
  label: string;
  subLabel: string;
  minutes: number;
  stops: number;
  continuityRate: number;
  lineShifts: number;
  tooltipDetail: string;
}

const GROUP_PALETTE = ['#38bdf8', '#818cf8', '#34d399', '#fbbf24', '#fb7185'] as const;
const PRODUCT_PALETTE = ['#fb923c', '#38bdf8', '#a78bfa', '#34d399', '#fbbf24'] as const;

function MetricModeToggle({
  mode,
  onChange,
  label,
}: {
  mode: BarMetricMode;
  onChange: (next: BarMetricMode) => void;
  label: string;
}) {
  return (
    <div
      className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 text-xs"
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        onClick={() => onChange('minutes')}
        className={`rounded-md px-2.5 py-1 font-medium transition ${
          mode === 'minutes'
            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
        }`}
      >
        Minutos
      </button>
      <button
        type="button"
        onClick={() => onChange('stops')}
        className={`rounded-md px-2.5 py-1 font-medium transition ${
          mode === 'stops'
            ? 'bg-amber-500/20 text-amber-300'
            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
        }`}
      >
        Paradas
      </button>
    </div>
  );
}

/**
 * Gráfico de barras verticales pensado para series compactas (grupos de trabajo).
 */
function VerticalBarChartCard({
  title,
  subtitle,
  icon,
  emptyMessage,
  data,
  accentPalette,
  ariaLabel,
}: {
  title: string;
  subtitle: string;
  icon: ReactNode;
  emptyMessage: string;
  data: BarDatum[];
  accentPalette: readonly string[];
  ariaLabel: string;
}) {
  const [metricMode, setMetricMode] = useState<BarMetricMode>('minutes');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const getValue = (item: BarDatum) => (metricMode === 'minutes' ? item.minutes : item.stops);
  const maxValue = Math.max(...data.map(getValue), 1);
  const totalMinutes = data.reduce((acc, item) => acc + item.minutes, 0);
  const totalStops = data.reduce((acc, item) => acc + item.stops, 0);

  const activeItem = data.find((item) => item.key === hoveredKey) ?? data[0] ?? null;
  const yTicks = [1, 0.5, 0].map((ratio) => Math.round(maxValue * ratio));

  return (
    <article className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 lg:col-span-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--accent)]">
            {icon}
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">{title}</h2>
            <p className="text-xs text-[var(--text-muted)]">{subtitle}</p>
          </div>
        </div>

        <MetricModeToggle
          mode={metricMode}
          onChange={setMetricMode}
          label={`Métrica para ${title}`}
        />
      </div>

      {data.length === 0 ? (
        <p className="py-12 text-center text-sm text-[var(--text-muted)]">{emptyMessage}</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
            <div className="flex items-center gap-3 text-[var(--text-secondary)]">
              <span>
                Total:{' '}
                <strong className="font-mono tabular-nums text-white">{totalMinutes} min</strong>
              </span>
              <span className="text-[var(--text-muted)]">·</span>
              <span>
                <strong className="font-mono tabular-nums text-white">{totalStops}</strong>{' '}
                {totalStops === 1 ? 'parada' : 'paradas'}
              </span>
            </div>
            {activeItem && (
              <div className="font-mono text-[11px] text-[var(--text-muted)]">
                <span className="font-sans font-medium text-[var(--text-primary)]">{activeItem.label}:</span>{' '}
                {activeItem.tooltipDetail} · {activeItem.continuityRate}% continuidad
              </div>
            )}
          </div>

          <div className="mt-5 flex gap-3" role="img" aria-label={ariaLabel}>
            {/* Eje Y alineado con el área de barras (h-40) */}
            <div className="mt-5 flex h-40 shrink-0 flex-col justify-between text-right font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
              {yTicks.map((tick, idx) => (
                <span key={`${tick}-${idx}`}>
                  {tick}
                  {metricMode === 'minutes' ? 'm' : ''}
                </span>
              ))}
            </div>

            <div className="relative flex-1 overflow-x-auto pb-1">
              <div
                className="relative min-w-full"
                style={{ minWidth: `${Math.max(data.length * 76, 260)}px` }}
              >
                {/* Líneas guía horizontales */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-5 flex h-40 flex-col justify-between"
                >
                  {yTicks.map((_, idx) => (
                    <div
                      key={idx}
                      className={`w-full border-b ${
                        idx === yTicks.length - 1
                          ? 'border-[var(--border-subtle)]'
                          : 'border-dashed border-[var(--border-subtle)]'
                      }`}
                    />
                  ))}
                </div>

                {/* Columnas de barras */}
                <div
                  className="relative z-10 grid gap-3"
                  style={{
                    gridTemplateColumns: `repeat(${data.length}, minmax(60px, 1fr))`,
                  }}
                >
                  {data.map((item, idx) => {
                    const value = getValue(item);
                    const heightPct =
                      value === 0 ? 0 : Math.max(6, Math.round((value / maxValue) * 100));
                    const barColor = accentPalette[idx % accentPalette.length];
                    const isHovered = hoveredKey === item.key;

                    return (
                      <div
                        key={item.key}
                        onMouseEnter={() => setHoveredKey(item.key)}
                        onMouseLeave={() => setHoveredKey(null)}
                        className="group flex flex-col items-center"
                      >
                        {/* Valor encima */}
                        <span
                          className={`mb-1 h-4 font-mono text-xs font-semibold tabular-nums leading-4 transition ${
                            value === 0
                              ? 'text-[var(--text-muted)]'
                              : isHovered
                                ? 'text-white'
                                : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {value}
                          {metricMode === 'minutes' ? 'm' : ''}
                        </span>

                        {/* Área dedicada de barra (h-40 = 160px) */}
                        <div className="flex h-40 w-full items-end justify-center px-1">
                          <div
                            style={{
                              height: value === 0 ? '3px' : `${heightPct}%`,
                              backgroundColor: value === 0 ? '#334155' : barColor,
                              opacity: hoveredKey && !isHovered ? 0.65 : 1,
                            }}
                            className="w-full max-w-12 rounded-t-md transition-all duration-200"
                            title={`${item.label}: ${item.minutes} min · ${item.stops} ${
                              item.stops === 1 ? 'parada' : 'paradas'
                            }`}
                          />
                        </div>

                        {/* Etiquetas inferiores */}
                        <div className="mt-2.5 w-full text-center">
                          <div
                            className="truncate text-xs font-semibold text-[var(--text-primary)]"
                            title={item.label}
                          >
                            {item.label}
                          </div>
                          <div className="truncate font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                            {metricMode === 'minutes'
                              ? `${item.stops} ${item.stops === 1 ? 'parada' : 'paradas'}`
                              : `${item.minutes} min`}
                          </div>
                          <div
                            className="truncate text-[10px] text-[var(--text-muted)]"
                            title={item.subLabel}
                          >
                            {item.subLabel}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </article>
  );
}

/**
 * Gráfico de barras horizontales ideal para catálogos con muchos productos y nombres largos.
 */
function HorizontalBarChartCard({
  title,
  subtitle,
  icon,
  emptyMessage,
  data,
  accentPalette,
  ariaLabel,
}: {
  title: string;
  subtitle: string;
  icon: ReactNode;
  emptyMessage: string;
  data: BarDatum[];
  accentPalette: readonly string[];
  ariaLabel: string;
}) {
  const [metricMode, setMetricMode] = useState<BarMetricMode>('minutes');
  const [onlyWithStops, setOnlyWithStops] = useState<boolean>(true);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const itemsWithStops = data.filter((item) => item.stops > 0 || item.minutes > 0);
  const visibleData =
    onlyWithStops && itemsWithStops.length > 0 ? itemsWithStops : data;

  const getValue = (item: BarDatum) => (metricMode === 'minutes' ? item.minutes : item.stops);
  const maxValue = Math.max(...visibleData.map(getValue), 1);
  const totalMinutes = data.reduce((acc, item) => acc + item.minutes, 0);
  const totalStops = data.reduce((acc, item) => acc + item.stops, 0);

  const activeItem =
    visibleData.find((item) => item.key === hoveredKey) ?? visibleData[0] ?? null;

  return (
    <article className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 lg:col-span-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--accent)]">
            {icon}
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">{title}</h2>
            <p className="text-xs text-[var(--text-muted)]">{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {itemsWithStops.length > 0 && itemsWithStops.length < data.length && (
            <button
              type="button"
              onClick={() => setOnlyWithStops((prev) => !prev)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              title="Alternar entre productos con paradas y catálogo completo"
            >
              {onlyWithStops
                ? `Con paradas (${itemsWithStops.length})`
                : `Todos (${data.length})`}
            </button>
          )}

          <MetricModeToggle
            mode={metricMode}
            onChange={setMetricMode}
            label={`Métrica para ${title}`}
          />
        </div>
      </div>

      {visibleData.length === 0 ? (
        <p className="py-12 text-center text-sm text-[var(--text-muted)]">{emptyMessage}</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
            <div className="flex items-center gap-3 text-[var(--text-secondary)]">
              <span>
                Total:{' '}
                <strong className="font-mono tabular-nums text-white">{totalMinutes} min</strong>
              </span>
              <span className="text-[var(--text-muted)]">·</span>
              <span>
                <strong className="font-mono tabular-nums text-white">{totalStops}</strong>{' '}
                {totalStops === 1 ? 'parada' : 'paradas'}
              </span>
            </div>
            {activeItem && (
              <div className="font-mono text-[11px] text-[var(--text-muted)]">
                <span className="font-sans font-medium text-[var(--text-primary)]">{activeItem.label}:</span>{' '}
                {activeItem.tooltipDetail} · {activeItem.continuityRate}% continuidad
              </div>
            )}
          </div>

          {/* Escala superior */}
          <div className="mt-4 flex items-center justify-between pl-[38%] pr-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
            <span>0{metricMode === 'minutes' ? 'm' : ''}</span>
            <span>
              {Math.round(maxValue / 2)}
              {metricMode === 'minutes' ? 'm' : ''}
            </span>
            <span>
              {maxValue}
              {metricMode === 'minutes' ? 'm' : ''}
            </span>
          </div>

          {/* Lista de barras horizontales */}
          <div
            className="mt-1.5 max-h-64 space-y-2.5 overflow-y-auto pr-1"
            role="img"
            aria-label={ariaLabel}
          >
            {visibleData.map((item, idx) => {
              const value = getValue(item);
              const widthPct =
                value === 0 ? 0 : Math.max(3, Math.round((value / maxValue) * 100));
              const barColor = accentPalette[idx % accentPalette.length];
              const isHovered = hoveredKey === item.key;

              return (
                <div
                  key={item.key}
                  onMouseEnter={() => setHoveredKey(item.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  className="grid grid-cols-12 items-center gap-2 rounded-lg border border-transparent px-1.5 py-1 transition hover:border-[var(--border-subtle)] hover:bg-[var(--surface-subtle)]"
                >
                  {/* Nombre del producto y línea */}
                  <div className="col-span-5 min-w-0">
                    <div
                      className="truncate text-xs font-semibold text-[var(--text-primary)]"
                      title={item.label}
                    >
                      {item.label}
                    </div>
                    <div
                      className="truncate text-[10px] text-[var(--text-muted)]"
                      title={item.subLabel}
                    >
                      {item.subLabel}
                    </div>
                  </div>

                  {/* Barra horizontal */}
                  <div className="col-span-5">
                    <div className="h-3.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                      <div
                        style={{
                          width: value === 0 ? '0%' : `${widthPct}%`,
                          backgroundColor: barColor,
                          opacity: hoveredKey && !isHovered ? 0.7 : 1,
                        }}
                        className="h-full rounded-full transition-all duration-200"
                        title={`${item.label}: ${item.minutes} min · ${item.stops} ${
                          item.stops === 1 ? 'parada' : 'paradas'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Valor numérico */}
                  <div className="col-span-2 text-right font-mono tabular-nums">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {metricMode === 'minutes' ? `${item.minutes}m` : item.stops}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {metricMode === 'minutes'
                        ? `${item.stops}p`
                        : `${item.minutes}m`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </article>
  );
}

export function GroupProductBarCharts({ reports, operators }: GroupProductBarChartsProps) {
  const groupMetrics = buildGroupDowntimeMetrics(reports, operators);
  const productMetrics = buildProductDowntimeMetrics(reports);

  const groupBars: BarDatum[] = groupMetrics.map((g) => ({
    key: g.groupName,
    label: g.groupName,
    subLabel: g.operatorNames.length > 0 ? g.operatorNames.join(', ') : 'Sin operador',
    minutes: g.totalMinutes,
    stops: g.stopCount,
    continuityRate: g.continuityRate,
    lineShifts: g.totalLineShifts,
    tooltipDetail: `${g.totalMinutes} min · ${g.stopCount} ${
      g.stopCount === 1 ? 'parada' : 'paradas'
    }`,
  }));

  const productBars: BarDatum[] = productMetrics.map((p) => ({
    key: p.productName,
    label: p.productName,
    subLabel: p.lineNames.length > 0 ? p.lineNames.join(', ') : 'Sin línea',
    minutes: p.totalMinutes,
    stops: p.stopCount,
    continuityRate: p.continuityRate,
    lineShifts: p.totalLineShifts,
    tooltipDetail: `${p.totalMinutes} min · ${p.stopCount} ${
      p.stopCount === 1 ? 'parada' : 'paradas'
    }`,
  }));

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <VerticalBarChartCard
        title="KPI de Paradas por Grupo"
        subtitle="Comparativa de tiempo improductivo y eventos por grupo de trabajo"
        icon={<Users className="h-4 w-4" />}
        emptyMessage="No hay reportes de producción ni grupos registrados en este filtro."
        data={groupBars}
        accentPalette={GROUP_PALETTE}
        ariaLabel="Gráfico de barras de paradas por grupo"
      />

      <HorizontalBarChartCard
        title="KPI de Paradas por Producto"
        subtitle="Impacto de paradas según formato y línea envasada"
        icon={<Package className="h-4 w-4" />}
        emptyMessage="No hay registros de productos en el período seleccionado."
        data={productBars}
        accentPalette={PRODUCT_PALETTE}
        ariaLabel="Gráfico de barras horizontales de paradas por producto"
      />
    </section>
  );
}
