import { ArrowDownRight, ArrowUpRight, Gauge, Minus, Timer, Wrench, Zap } from 'lucide-react';
import type {
  ComparisonKpiDelta,
  EntityEfficiencySummary,
} from '../utils/comparisonMetrics';

interface ComparisonKpiStripProps {
  entities: EntityEfficiencySummary[];
  deltaAB: ComparisonKpiDelta | null;
}

function DeltaBadge({
  value,
  suffix,
  lowerIsBetter = false,
}: {
  value: number;
  suffix: string;
  lowerIsBetter?: boolean;
}) {
  if (Math.abs(value) < 0.05) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
        <Minus className="h-3 w-3" />
        0{suffix}
      </span>
    );
  }
  const isPositive = value > 0;
  const isGood = lowerIsBetter ? !isPositive : isPositive;
  const tone = isGood
    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
    : 'bg-rose-500/15 text-rose-300 border border-rose-500/30';

  return (
    <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] ${tone}`}>
      {isPositive ? (
        <ArrowUpRight className="h-3 w-3" />
      ) : (
        <ArrowDownRight className="h-3 w-3" />
      )}
      {isPositive ? '+' : ''}
      {value}
      {suffix}
    </span>
  );
}

export function ComparisonKpiStrip({ entities, deltaAB }: ComparisonKpiStripProps) {
  const primary = entities[0];
  const baseline = entities[1];

  if (!primary) return null;

  const cards = [
    {
      label: 'Disponibilidad Operativa',
      value: `${primary.availabilityPct}%`,
      sub: baseline
        ? `vs ${baseline.availabilityPct}% (${baseline.label.slice(0, 18)})`
        : `${primary.operatingMinutes} min operativos`,
      delta: deltaAB ? (
        <DeltaBadge value={deltaAB.availabilityDeltaPct} suffix=" pp" />
      ) : null,
      icon: Gauge,
      accent: 'text-emerald-400',
    },
    {
      label: 'Tiempo en Parada',
      value: `${primary.downtimeMinutes} min`,
      sub: baseline
        ? `vs ${baseline.downtimeMinutes} min · ${primary.stopEvents} eventos`
        : `${primary.stopEvents} eventos registrados`,
      delta: deltaAB ? (
        <DeltaBadge value={deltaAB.downtimeDeltaMin} suffix="m" lowerIsBetter />
      ) : null,
      icon: Timer,
      accent: 'text-amber-400',
    },
    {
      label: 'MTTR (Prom. Reparación)',
      value: `${primary.mttrMinutes} min`,
      sub: baseline ? `vs ${baseline.mttrMinutes} min` : 'Menor es mejor',
      delta: deltaAB ? (
        <DeltaBadge value={deltaAB.mttrDeltaMin} suffix="m" lowerIsBetter />
      ) : null,
      icon: Wrench,
      accent: 'text-[var(--accent)]',
    },
    {
      label: 'Índice de Eficiencia',
      value: `${primary.efficiencyScore}`,
      sub: baseline
        ? `vs ${baseline.efficiencyScore} · MTBF ${primary.mtbfMinutes}m`
        : `MTBF ${primary.mtbfMinutes}m`,
      delta: deltaAB ? (
        <DeltaBadge value={deltaAB.efficiencyScoreDelta} suffix=" pts" />
      ) : null,
      icon: Zap,
      accent: 'text-violet-400',
    },
  ];

  return (
    <section
      aria-label="Resumen comparativo de KPIs"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <article
            key={card.label}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {card.label}
              </span>
              <Icon className={`h-4 w-4 ${card.accent}`} />
            </div>
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-mono text-2xl font-bold tabular-nums text-white">
                {card.value}
              </span>
              {card.delta}
            </div>
            <p className="mt-1 truncate text-[11px] text-[var(--text-muted)]">{card.sub}</p>
          </article>
        );
      })}
    </section>
  );
}
