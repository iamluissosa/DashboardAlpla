import { useEffect, useState } from 'react';
import { Clock, RotateCcw, Save, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ShiftConfig } from '../types/alpla';
import { saveShiftConfigs } from '../services/shiftConfigsService';
import {
  DEFAULT_SHIFT_CONFIGS,
  formatMinutesAsHours,
  validateShiftConfig,
} from '../utils/shiftConfig';

interface ShiftConfigPanelProps {
  configs: ShiftConfig[];
  canEdit: boolean;
  needsSqlSetup?: boolean;
  loadError?: string | null;
  onConfigsUpdated: (nextConfigs: ShiftConfig[]) => void;
}

const SHIFT_BADGE_LABELS: Record<ShiftConfig['shift'], string> = {
  diurno: 'Mañana',
  nocturno: 'Noche',
  vespertino: 'Vespertino',
};

export function ShiftConfigPanel({
  configs,
  canEdit,
  needsSqlSetup,
  loadError,
  onConfigsUpdated,
}: ShiftConfigPanelProps) {
  const [drafts, setDrafts] = useState<ShiftConfig[]>(configs);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setDrafts(configs);
  }, [configs]);

  const handleFieldChange = <K extends keyof ShiftConfig>(
    shift: ShiftConfig['shift'],
    field: K,
    value: ShiftConfig[K],
  ) => {
    setSuccess(null);
    setError(null);
    setDrafts((prev) =>
      prev.map((item) => (item.shift === shift ? { ...item, [field]: value } : item)),
    );
  };

  const handleHoursChange = (shift: ShiftConfig['shift'], rawHours: string) => {
    const parsed = Number(rawHours);
    if (!Number.isFinite(parsed)) {
      handleFieldChange(shift, 'durationMinutes', 0);
      return;
    }
    handleFieldChange(shift, 'durationMinutes', Math.round(parsed * 60));
  };

  const handleResetDefaults = () => {
    setDrafts(DEFAULT_SHIFT_CONFIGS);
    setSuccess(null);
    setError(null);
  };

  const handleSave = async () => {
    for (const item of drafts) {
      const validationError = validateShiftConfig(item);
      if (validationError) {
        setError(`${SHIFT_BADGE_LABELS[item.shift]}: ${validationError}`);
        return;
      }
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    const result = await saveShiftConfigs(drafts);
    setSaving(false);

    if (result.error) {
      setError(`No se pudo guardar la configuración: ${result.error}`);
      return;
    }

    onConfigsUpdated(result.configs);
    setSuccess('Configuración de turnos guardada. La eficiencia de línea ya usa estos valores.');
  };

  const totalActiveMinutes = drafts
    .filter((d) => d.isActive)
    .reduce((acc, d) => acc + (d.durationMinutes > 0 ? d.durationMinutes : 0), 0);

  return (
    <section className="app-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
            <Clock className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Configuración de Turnos y Duración
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Define cuántas horas dura cada turno para calcular disponibilidad, MTBF y eficiencia
              de línea (turnos activos: {formatMinutesAsHours(totalActiveMinutes)} / día).
            </p>
          </div>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={saving}
              className="app-control inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Valores 12h / 12h
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Guardando...' : 'Guardar turnos'}
            </button>
          </div>
        )}
      </div>

      {(needsSqlSetup || loadError) && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {needsSqlSetup
              ? 'Usando valores locales temporalmente. Ejecuta la migración de shift_configs en Supabase para persistirlos en la nube.'
              : loadError}
          </span>
        </div>
      )}

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {drafts.map((cfg) => {
          const hoursValue = cfg.durationMinutes > 0 ? Number((cfg.durationMinutes / 60).toFixed(2)) : '';
          return (
            <div
              key={cfg.shift}
              className={`rounded-xl border p-4 transition-colors ${
                cfg.isActive
                  ? 'border-[var(--border-subtle)] bg-[var(--surface-subtle)]'
                  : 'border-[var(--border-subtle)] bg-transparent opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                  {SHIFT_BADGE_LABELS[cfg.shift]}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--text-muted)]">
                  <input
                    type="checkbox"
                    checked={cfg.isActive}
                    disabled={!canEdit || saving}
                    onChange={(e) => handleFieldChange(cfg.shift, 'isActive', e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--accent)]"
                  />
                  Activo
                </label>
              </div>

              <div className="mt-3 space-y-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                    Nombre del turno
                  </label>
                  <input
                    type="text"
                    value={cfg.label}
                    disabled={!canEdit || saving}
                    onChange={(e) => handleFieldChange(cfg.shift, 'label', e.target.value)}
                    className="app-control w-full rounded-lg px-2.5 py-1.5 text-xs disabled:opacity-60"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-[var(--text-muted)]">
                      Duración (horas)
                    </label>
                    <span className="text-[11px] font-medium text-[var(--accent)]">
                      {cfg.durationMinutes > 0 ? `${cfg.durationMinutes} min` : '—'}
                    </span>
                  </div>
                  <input
                    type="number"
                    min={0.5}
                    max={24}
                    step={0.5}
                    value={hoursValue}
                    disabled={!canEdit || saving}
                    onChange={(e) => handleHoursChange(cfg.shift, e.target.value)}
                    className="app-control w-full rounded-lg px-2.5 py-1.5 text-xs disabled:opacity-60"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                      Hora inicio
                    </label>
                    <input
                      type="time"
                      value={cfg.startTime ?? ''}
                      disabled={!canEdit || saving}
                      onChange={(e) => handleFieldChange(cfg.shift, 'startTime', e.target.value)}
                      className="app-control w-full rounded-lg px-2 py-1.5 text-xs disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                      Hora fin
                    </label>
                    <input
                      type="time"
                      value={cfg.endTime ?? ''}
                      disabled={!canEdit || saving}
                      onChange={(e) => handleFieldChange(cfg.shift, 'endTime', e.target.value)}
                      className="app-control w-full rounded-lg px-2 py-1.5 text-xs disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
