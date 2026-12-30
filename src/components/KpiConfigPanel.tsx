import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Plus,
  Save,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  KpiMetricKey,
  KpiOperator,
  KpiTarget,
  ProductionLine,
  ShiftType,
} from '../types/alpla';
import { deleteKpiTarget, saveKpiTarget } from '../services/kpiTargetsService';
import {
  KPI_METRIC_META,
  KPI_OPERATOR_LABELS,
  formatKpiRule,
  getKpiScopeLabel,
} from '../utils/kpiTargets';

interface KpiConfigPanelProps {
  targets: KpiTarget[];
  lines: ProductionLine[];
  canEdit: boolean;
  canDelete: boolean;
  needsSqlSetup?: boolean;
  loadError?: string | null;
  onTargetsUpdated: (nextTargets: KpiTarget[]) => void;
}

interface FormState {
  id?: string;
  metricKey: KpiMetricKey;
  lineCode: string;
  shift: string;
  operator: KpiOperator;
  targetValue: string;
  label: string;
  isActive: boolean;
}

const EMPTY_FORM: FormState = {
  metricKey: 'downtimeMinutes',
  lineCode: '',
  shift: '',
  operator: 'lt',
  targetValue: '10',
  label: '',
  isActive: true,
};

const METRIC_KEYS = Object.keys(KPI_METRIC_META) as KpiMetricKey[];
const SHIFT_OPTIONS: Array<{ value: ShiftType; label: string }> = [
  { value: 'diurno', label: 'Turno Mañana (Diurno)' },
  { value: 'nocturno', label: 'Turno Noche (Nocturno)' },
  { value: 'vespertino', label: 'Turno Vespertino' },
];

export function KpiConfigPanel({
  targets,
  lines,
  canEdit,
  canDelete,
  needsSqlSetup,
  loadError,
  onTargetsUpdated,
}: KpiConfigPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [metricFilter, setMetricFilter] = useState<'all' | KpiMetricKey>('all');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const lineNameByCode = useMemo(() => {
    const map: Record<string, string> = {};
    for (const line of lines) {
      map[line.code] = line.name;
    }
    return map;
  }, [lines]);

  const filteredTargets = useMemo(() => {
    if (metricFilter === 'all') return targets;
    return targets.filter((t) => t.metricKey === metricFilter);
  }, [targets, metricFilter]);

  const activeCount = useMemo(
    () => targets.filter((t) => t.isActive).length,
    [targets],
  );

  const buildAutoLabel = (metricKey: KpiMetricKey, operator: KpiOperator, val: string) => {
    const meta = KPI_METRIC_META[metricKey];
    const symbol = operator === 'lt' ? '<' : operator === 'lte' ? '≤' : operator === 'gt' ? '>' : '≥';
    const unit = meta.unit === '%' ? '%' : ` ${meta.unit}`;
    return `${meta.shortLabel} (${symbol} ${val || '0'}${unit})`;
  };

  const openNewForm = () => {
    setError(null);
    setSuccess(null);
    setForm({
      ...EMPTY_FORM,
      label: buildAutoLabel('downtimeMinutes', 'lt', '10'),
    });
    setFormOpen(true);
  };

  const openEditForm = (target: KpiTarget) => {
    setError(null);
    setSuccess(null);
    setForm({
      id: target.id,
      metricKey: target.metricKey,
      lineCode: target.lineCode ?? '',
      shift: target.shift ?? '',
      operator: target.operator,
      targetValue: String(target.targetValue),
      label: target.label,
      isActive: target.isActive,
    });
    setFormOpen(true);
  };

  const handleMetricChange = (nextMetric: KpiMetricKey) => {
    const meta = KPI_METRIC_META[nextMetric];
    setForm((prev) => ({
      ...prev,
      metricKey: nextMetric,
      operator: prev.id ? prev.operator : meta.defaultOperator,
      targetValue: prev.id ? prev.targetValue : String(meta.defaultValue),
      label: prev.id
        ? prev.label
        : buildAutoLabel(nextMetric, meta.defaultOperator, String(meta.defaultValue)),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const parsedValue = Number(form.targetValue);
    if (!Number.isFinite(parsedValue)) {
      setError('Ingresa un valor numérico válido para el objetivo.');
      return;
    }

    setSaving(true);
    const result = await saveKpiTarget(
      {
        id: form.id,
        metricKey: form.metricKey,
        lineCode: form.lineCode || undefined,
        shift: (form.shift || undefined) as ShiftType | undefined,
        operator: form.operator,
        targetValue: parsedValue,
        label: form.label.trim() || buildAutoLabel(form.metricKey, form.operator, form.targetValue),
        isActive: form.isActive,
      },
      targets,
    );
    setSaving(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    onTargetsUpdated(result.targets);
    setFormOpen(false);
    setSuccess(
      form.id
        ? 'Objetivo KPI actualizado. Ya está disponible en Comparativas y Eficiencia.'
        : 'Nuevo objetivo KPI creado. Ya está disponible en Comparativas y Eficiencia.',
    );
  };

  const handleToggleActive = async (target: KpiTarget) => {
    setError(null);
    setSuccess(null);
    const result = await saveKpiTarget(
      {
        id: target.id,
        metricKey: target.metricKey,
        lineCode: target.lineCode,
        shift: target.shift,
        operator: target.operator,
        targetValue: target.targetValue,
        label: target.label,
        isActive: !target.isActive,
      },
      targets,
    );
    if (result.error) {
      setError(result.error);
      return;
    }
    onTargetsUpdated(result.targets);
  };

  const handleDelete = async (target: KpiTarget) => {
    setError(null);
    setSuccess(null);
    setDeletingId(target.id);
    const result = await deleteKpiTarget(target.id, targets);
    setDeletingId(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    onTargetsUpdated(result.targets);
    setSuccess('Objetivo KPI eliminado.');
  };

  return (
    <div className="space-y-5">
      {/* Encabezado del módulo */}
      <section className="app-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <Target className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Objetivos KPI de Planta
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Define y ajusta metas por línea, por turno o globales. Estas metas se grafican
                como línea de referencia en <strong className="text-[var(--text-secondary)]">Comparativas y Eficiencia</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)]">
              Activos: <strong className="font-mono text-[var(--accent)]">{activeCount}</strong> / {targets.length}
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={openNewForm}
                className="app-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                Nuevo KPI
              </button>
            )}
          </div>
        </div>

        {(needsSqlSetup || loadError) && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {needsSqlSetup
                ? 'Usando valores locales temporalmente. Ejecuta la migración de kpi_targets en Supabase para persistirlos en la nube.'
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

        {/* Filtro rápido por métrica */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMetricFilter('all')}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              metricFilter === 'all'
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            Todas ({targets.length})
          </button>
          {METRIC_KEYS.map((key) => {
            const count = targets.filter((t) => t.metricKey === key).length;
            if (count === 0 && metricFilter !== key) return null;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setMetricFilter(key)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  metricFilter === key
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {KPI_METRIC_META[key].shortLabel} ({count})
              </button>
            );
          })}
        </div>

        {/* Formulario inline de creación / edición */}
        {formOpen && canEdit && (
          <form
            onSubmit={handleSave}
            className="mt-4 rounded-xl border border-[var(--accent-border)] bg-[var(--surface-subtle)] p-4"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {form.id ? 'Editar objetivo KPI' : 'Crear nuevo objetivo KPI'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                aria-label="Cerrar formulario"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Métrica
                </label>
                <select
                  value={form.metricKey}
                  onChange={(e) => handleMetricChange(e.target.value as KpiMetricKey)}
                  className="app-control w-full rounded-lg px-2.5 py-1.5 text-xs"
                >
                  {METRIC_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {KPI_METRIC_META[key].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Regla de cumplimiento
                </label>
                <select
                  value={form.operator}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, operator: e.target.value as KpiOperator }))
                  }
                  className="app-control w-full rounded-lg px-2.5 py-1.5 text-xs"
                >
                  {(Object.keys(KPI_OPERATOR_LABELS) as KpiOperator[]).map((op) => (
                    <option key={op} value={op}>
                      {KPI_OPERATOR_LABELS[op]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Valor objetivo ({KPI_METRIC_META[form.metricKey].unit})
                </label>
                <input
                  type="number"
                  min={0}
                  max={KPI_METRIC_META[form.metricKey].isPercent ? 100 : undefined}
                  step="any"
                  required
                  value={form.targetValue}
                  onChange={(e) => setForm((prev) => ({ ...prev, targetValue: e.target.value }))}
                  className="app-control w-full rounded-lg px-2.5 py-1.5 font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Línea (opcional)
                </label>
                <select
                  value={form.lineCode}
                  onChange={(e) => setForm((prev) => ({ ...prev, lineCode: e.target.value }))}
                  className="app-control w-full rounded-lg px-2.5 py-1.5 text-xs"
                >
                  <option value="">Todas las líneas (global)</option>
                  {lines.map((line) => (
                    <option key={line.id} value={line.code}>
                      {line.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Turno (opcional)
                </label>
                <select
                  value={form.shift}
                  onChange={(e) => setForm((prev) => ({ ...prev, shift: e.target.value }))}
                  className="app-control w-full rounded-lg px-2.5 py-1.5 text-xs"
                >
                  <option value="">Todos los turnos (global)</option>
                  {SHIFT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Nombre / Etiqueta del KPI
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Parada L08 turno noche < 8 min"
                  value={form.label}
                  onChange={(e) => setForm((prev) => ({ ...prev, label: e.target.value }))}
                  className="app-control w-full rounded-lg px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
                KPI activo para mostrar en gráficos y comparativas
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="app-control rounded-lg px-3 py-1.5 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="app-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Guardando...' : 'Guardar KPI'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Tabla de objetivos KPI */}
        {filteredTargets.length === 0 ? (
          <p className="py-12 text-center text-sm text-[var(--text-muted)]">
            No hay objetivos KPI configurados para este filtro.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 pr-3 font-semibold">KPI</th>
                  <th className="px-2 py-2.5 font-semibold">Métrica</th>
                  <th className="px-2 py-2.5 font-semibold">Ámbito</th>
                  <th className="px-2 py-2.5 font-semibold">Objetivo</th>
                  <th className="px-2 py-2.5 font-semibold">Estado</th>
                  {(canEdit || canDelete) && (
                    <th className="py-2.5 pl-2 text-right font-semibold">Acciones</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredTargets.map((target) => {
                  const meta = KPI_METRIC_META[target.metricKey];
                  return (
                    <tr
                      key={target.id}
                      className={`transition hover:bg-[var(--surface-hover)] ${
                        target.isActive ? '' : 'opacity-60'
                      }`}
                    >
                      <td className="py-3 pr-3">
                        <div className="font-medium text-[var(--text-primary)]">{target.label}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {meta.description}
                        </div>
                      </td>
                      <td className="px-2 py-3 text-[var(--text-secondary)]">
                        {meta.label}
                      </td>
                      <td className="px-2 py-3">
                        <span className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
                          {getKpiScopeLabel(target, lineNameByCode)}
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        <span className="inline-flex rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)]">
                          {formatKpiRule(target)}
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(target)}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                              target.isActive
                                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                                : 'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                            }`}
                          >
                            {target.isActive ? 'Activo' : 'Inactivo'}
                          </button>
                        ) : (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                              target.isActive
                                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                                : 'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                            }`}
                          >
                            {target.isActive ? 'Activo' : 'Inactivo'}
                          </span>
                        )}
                      </td>
                      {(canEdit || canDelete) && (
                        <td className="py-3 pl-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEditForm(target)}
                                title="Editar KPI"
                                className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1.5 text-[var(--text-secondary)] transition hover:text-[var(--accent)]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                disabled={deletingId === target.id}
                                onClick={() => void handleDelete(target)}
                                title="Eliminar KPI"
                                className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1.5 text-[var(--text-secondary)] transition hover:text-rose-400 disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Nota de precedencia */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-xs text-[var(--text-muted)]">
        <strong className="text-[var(--text-secondary)]">Prioridad de aplicación:</strong>{' '}
        Cuando existen varias metas para una misma métrica, el sistema aplica la más específica:{' '}
        <span className="font-medium text-[var(--text-primary)]">
          Línea + Turno → Solo Línea → Solo Turno → Global
        </span>.
      </section>
    </div>
  );
}
