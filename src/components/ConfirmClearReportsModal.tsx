import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { DailyReport } from '../types/alpla';
import {
  buildDateFilterOptions,
  formatPeriodLabel,
  matchesDateFilter,
} from '../utils/dateFilters';

export type DeleteScope = 'day' | 'month' | 'year' | 'all';

interface ConfirmClearReportsModalProps {
  open: boolean;
  reports: DailyReport[];
  source: 'supabase' | 'local';
  initialScope?: DeleteScope;
  initialPeriod?: string;
  onClose: () => void;
  onConfirmDelete: (reportIds: string[]) => Promise<void>;
}

const SCOPE_OPTIONS: Array<{ id: DeleteScope; label: string }> = [
  { id: 'day', label: 'Por día' },
  { id: 'month', label: 'Por mes' },
  { id: 'year', label: 'Por año' },
  { id: 'all', label: 'Todos' },
];

const SHIFT_LABELS: Record<DailyReport['shift'], string> = {
  diurno: 'Mañana',
  vespertino: 'Tarde',
  nocturno: 'Noche',
};

export function ConfirmClearReportsModal({
  open,
  reports,
  source,
  initialScope = 'day',
  initialPeriod,
  onClose,
  onConfirmDelete,
}: ConfirmClearReportsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [scope, setScope] = useState<DeleteScope>(initialScope);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('');
  const [step, setStep] = useState<'select' | 'confirm'>('select');
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const rawDates = useMemo(
    () => Array.from(new Set(reports.map((r) => r.reportDate))),
    [reports],
  );

  const periodOptions = useMemo(() => {
    if (scope === 'all') return [];
    const options = buildDateFilterOptions(rawDates, scope);
    return options.map((opt) => {
      const count = reports.filter((r) =>
        matchesDateFilter(r.reportDate, scope, opt.value),
      ).length;
      return {
        ...opt,
        count,
      };
    });
  }, [rawDates, reports, scope]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setErrorMsg(null);
      setStep('select');
      const nextScope = initialScope;
      setScope(nextScope);
      if (nextScope === 'all') {
        setSelectedPeriod('all');
      } else {
        const opts = buildDateFilterOptions(rawDates, nextScope);
        const matchesInitial =
          initialPeriod && opts.some((o) => o.value === initialPeriod);
        setSelectedPeriod(matchesInitial ? initialPeriod : (opts[0]?.value ?? ''));
      }
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, initialScope, initialPeriod, rawDates]);

  const handleScopeChange = (nextScope: DeleteScope) => {
    setScope(nextScope);
    setErrorMsg(null);
    if (nextScope === 'all') {
      setSelectedPeriod('all');
      return;
    }
    const opts = buildDateFilterOptions(rawDates, nextScope);
    setSelectedPeriod(opts[0]?.value ?? '');
  };

  const matchedReports = useMemo(() => {
    if (scope === 'all') return reports;
    if (!selectedPeriod) return [];
    return reports.filter((r) => matchesDateFilter(r.reportDate, scope, selectedPeriod));
  }, [reports, scope, selectedPeriod]);

  const summary = useMemo(() => {
    const totalStops = matchedReports.reduce((acc, r) => acc + r.stops.length, 0);
    const totalActivities = matchedReports.reduce((acc, r) => acc + r.activities.length, 0);
    return { totalStops, totalActivities };
  }, [matchedReports]);

  const periodDisplayLabel = useMemo(() => {
    if (scope === 'all') return 'Todos los reportes registrados';
    if (!selectedPeriod) return 'Sin fecha seleccionada';
    const sample = matchedReports[0]?.reportDate ?? selectedPeriod;
    return formatPeriodLabel(selectedPeriod, scope, sample);
  }, [scope, selectedPeriod, matchedReports]);

  const handleConfirm = async () => {
    if (matchedReports.length === 0) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await onConfirmDelete(matchedReports.map((r) => r.id));
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Ocurrió un error al eliminar los reportes.',
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="clear-reports-title"
      className="m-auto w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-[var(--surface-subtle)]"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span
            className={`rounded-lg p-2 ${
              step === 'confirm'
                ? 'bg-rose-500/20 text-rose-400'
                : 'bg-amber-500/15 text-amber-400'
            }`}
          >
            {step === 'confirm' ? (
              <ShieldAlert className="h-4 w-4" />
            ) : (
              <Calendar className="h-4 w-4" />
            )}
          </span>
          <div>
            <h3 id="clear-reports-title" className="text-sm font-semibold text-white">
              {step === 'confirm'
                ? 'Confirmación visual de eliminación'
                : 'Eliminar data por fecha'}
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              {step === 'confirm'
                ? 'Paso 2 de 2 · Verifica los registros antes de confirmar'
                : 'Paso 1 de 2 · Selecciona el día, mes, año o toda la data'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={deleting}
          aria-label="Cerrar modal"
          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {step === 'select' ? (
        <>
          <div className="space-y-4 p-5 text-xs text-[var(--text-secondary)]">
            <div>
              <span className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Alcance de eliminación
              </span>
              <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1">
                {SCOPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleScopeChange(opt.id)}
                    className={`rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                      scope === opt.id
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {scope !== 'all' && (
              <div className="space-y-2.5">
                <label
                  htmlFor="delete-period-select"
                  className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
                >
                  {scope === 'day'
                    ? 'Selecciona un día específico'
                    : scope === 'month'
                      ? 'Selecciona un mes específico'
                      : 'Selecciona un año específico'}
                </label>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    id="delete-period-select"
                    value={
                      periodOptions.some((o) => o.value === selectedPeriod)
                        ? selectedPeriod
                        : ''
                    }
                    onChange={(e) => setSelectedPeriod(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-rose-500 focus:outline-none"
                  >
                    {periodOptions.length === 0 ? (
                      <option value="">Sin fechas registradas</option>
                    ) : (
                      <>
                        {!periodOptions.some((o) => o.value === selectedPeriod) && (
                          <option value="">Elegir de la lista...</option>
                        )}
                        {periodOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label} ({opt.count}{' '}
                            {opt.count === 1 ? 'reporte' : 'reportes'})
                          </option>
                        ))}
                      </>
                    )}
                  </select>

                  {scope === 'day' && (
                    <input
                      type="date"
                      aria-label="O elige una fecha en el calendario"
                      value={/^\d{4}-\d{2}-\d{2}$/.test(selectedPeriod) ? selectedPeriod : ''}
                      onChange={(e) => setSelectedPeriod(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-rose-500 focus:outline-none"
                    />
                  )}

                  {scope === 'month' && (
                    <input
                      type="month"
                      aria-label="O elige un mes específico"
                      value={/^\d{4}-\d{2}$/.test(selectedPeriod) ? selectedPeriod : ''}
                      onChange={(e) => setSelectedPeriod(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-rose-500 focus:outline-none"
                    />
                  )}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Vista previa de registros encontrados
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    matchedReports.length > 0
                      ? 'bg-rose-500/15 text-rose-300'
                      : 'bg-[var(--surface-muted)] text-[var(--text-muted)]'
                  }`}
                >
                  {matchedReports.length}{' '}
                  {matchedReports.length === 1 ? 'reporte' : 'reportes'}
                </span>
              </div>

              {matchedReports.length === 0 ? (
                <p className="mt-2.5 text-xs text-[var(--text-muted)]">
                  No hay reportes registrados para{' '}
                  <strong className="text-[var(--text-primary)]">{periodDisplayLabel}</strong>.
                </p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1.5">
                      <div className="text-sm font-bold text-white">
                        {matchedReports.length}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">Reportes</div>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1.5">
                      <div className="text-sm font-bold text-amber-300">
                        {summary.totalStops}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">Paradas</div>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1.5">
                      <div className="text-sm font-bold text-[var(--accent)]">
                        {summary.totalActivities}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">Mant.</div>
                    </div>
                  </div>

                  <ul className="max-h-32 space-y-1 overflow-y-auto pr-1 text-[11px]">
                    {matchedReports.map((rep) => (
                      <li
                        key={rep.id}
                        className="flex items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span className="font-mono text-[var(--text-secondary)]">{rep.reportDate}</span>
                          <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                            {rep.reportType === 'produccion' ? 'Producción' : 'Mantenimiento'}
                          </span>
                          <span className="truncate text-[var(--text-primary)]">{rep.operatorName}</span>
                        </div>
                        <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                          {SHIFT_LABELS[rep.shift]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => setStep('confirm')}
              disabled={matchedReports.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Continuar a confirmación
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-4 p-5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <div className="rounded-xl border-2 border-rose-500/40 bg-rose-950/30 p-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 rounded-full bg-rose-500/20 p-2 text-rose-400">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-rose-300">
                    Acción destructiva irreversible
                  </div>
                  <p className="text-sm font-semibold text-white">{periodDisplayLabel}</p>
                  <p className="text-xs text-rose-100/90">
                    Se eliminarán permanentemente{' '}
                    <strong className="text-white">
                      {matchedReports.length}{' '}
                      {matchedReports.length === 1 ? 'reporte' : 'reportes'}
                    </strong>
                    , junto con{' '}
                    <strong className="text-white">{summary.totalStops}</strong> paradas de
                    producción y{' '}
                    <strong className="text-white">{summary.totalActivities}</strong> actividades
                    de mantenimiento.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5 text-[11px] text-[var(--text-secondary)]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                {source === 'supabase'
                  ? 'Origen activo: Base de datos Supabase (los registros se borrarán del servidor).'
                  : 'Origen activo: Almacenamiento local del navegador.'}
              </span>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-200">
                {errorMsg}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2.5 border-t border-[var(--border-subtle)] px-5 py-3.5">
            <button
              type="button"
              onClick={() => setStep('select')}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Cambiar fecha
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-500 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting
                ? 'Eliminando...'
                : `Sí, eliminar (${matchedReports.length})`}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
