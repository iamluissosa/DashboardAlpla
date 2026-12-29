import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Clock,
  Pencil,
  Plus,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import {
  createOperator,
  OPERATOR_ROLE_LABELS,
  updateOperator,
} from '../services/operatorsService';
import type { OperatorProfile, OperatorRole } from '../types/alpla';

interface OperatorsTableProps {
  operators: OperatorProfile[];
  canEdit?: boolean;
  onOperatorsUpdated?: (operators: OperatorProfile[]) => void;
}

type RoleFilter = 'all' | 'operadores' | 'soporte';

interface OperatorFormState {
  id: string | null;
  fullName: string;
  role: OperatorRole;
  workGroup: string;
  shiftSchedule: string;
  rotationPattern: string;
  isActive: boolean;
}

const EMPTY_FORM: OperatorFormState = {
  id: null,
  fullName: '',
  role: 'operador',
  workGroup: 'Grupo A',
  shiftSchedule: 'Mañana: 6:00 am a 6:00 pm · Noche: 6:00 pm a 6:00 am',
  rotationPattern: '4to grupo (2 días de día, 2 días de noche, 4 días de descanso)',
  isActive: true,
};

function getRoleBadgeStyle(role: OperatorProfile['role']): string {
  switch (role) {
    case 'operador':
      return 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]';
    case 'electronico':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'electromecanico_supervisor':
    case 'supervisor':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    default:
      return 'bg-[var(--surface-hover)] text-[var(--text-secondary)] border-[var(--border-subtle)]';
  }
}

export function OperatorsTable({
  operators,
  canEdit = false,
  onOperatorsUpdated,
}: OperatorsTableProps) {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<OperatorFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredOperators = operators.filter((op) => {
    if (roleFilter === 'operadores') return op.role === 'operador';
    if (roleFilter === 'soporte') return op.role !== 'operador';
    return true;
  });

  const handleOpenCreate = () => {
    setErrorMsg(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const handleOpenEdit = (op: OperatorProfile) => {
    setErrorMsg(null);
    setForm({
      id: op.id,
      fullName: op.fullName,
      role: op.role,
      workGroup: op.workGroup ?? '',
      shiftSchedule: op.shiftSchedule,
      rotationPattern: op.rotationPattern,
      isActive: op.isActive,
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName,
        role: form.role,
        workGroup: form.workGroup || undefined,
        shiftSchedule: form.shiftSchedule,
        rotationPattern: form.rotationPattern,
        isActive: form.isActive,
      };
      const updated = form.id
        ? await updateOperator(form.id, payload)
        : await createOperator(payload);
      onOperatorsUpdated?.(updated);
      setFormOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar el registro.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              Operadores, Electrónico y Supervisor
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Operadores en 4to grupo (2 días de día · 2 días de noche · 4 días de descanso) y soporte Lunes a Viernes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar Personal
            </button>
          )}
          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 text-xs">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'operadores', label: 'Operadores' },
                { id: 'soporte', label: 'Electrónico / Supervisor' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  roleFilter === tab.id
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

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {formOpen && canEdit && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-xl border border-[var(--accent-border)] bg-[var(--surface-subtle)] p-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
              {form.id ? 'Editar Personal' : 'Nuevo Integrante de Planta'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Cancelar
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Nombre Completo *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Rol</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as OperatorRole })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
              >
                {Object.entries(OPERATOR_ROLE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Grupo de Trabajo</label>
              <input
                type="text"
                placeholder="Ej: Grupo A"
                value={form.workGroup}
                onChange={(e) => setForm({ ...form, workGroup: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Horario</label>
              <input
                type="text"
                value={form.shiftSchedule}
                onChange={(e) => setForm({ ...form, shiftSchedule: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Esquema / Rotación</label>
              <input
                type="text"
                value={form.rotationPattern}
                onChange={(e) => setForm({ ...form, rotationPattern: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="rounded border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--accent)]"
              />
              Activo en planta
            </label>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {saving ? 'Guardando...' : form.id ? 'Guardar Cambios' : 'Registrar Personal'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filteredOperators.map((op) => (
          <article
            key={op.id}
            className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${getRoleBadgeStyle(
                      op.role,
                    )}`}
                  >
                    {op.role === 'electronico' ? (
                      <Wrench className="h-3 w-3" />
                    ) : (
                      <ShieldCheck className="h-3 w-3" />
                    )}
                    {op.roleLabel}
                  </span>
                  {op.workGroup && (
                    <span className="rounded bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]">
                      {op.workGroup}
                    </span>
                  )}
                  {!op.isActive && (
                    <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[10px] text-rose-300">
                      Inactivo
                    </span>
                  )}
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(op)}
                    title="Editar personal"
                    className="rounded border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                )}
              </div>

              <h3 className="mt-2.5 text-sm font-semibold text-white">{op.fullName}</h3>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{op.rotationPattern}</p>
            </div>

            <div className="mt-3 flex items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <span>{op.shiftSchedule}</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
