import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import { fetchLineMotors } from '../services/motorsService';
import {
  completePreventivePlan,
  createPreventivePlan,
  createWorkOrder,
  deleteWorkOrder,
  fetchCmmsData,
  updateWorkOrderStatus,
} from '../services/workOrdersService';
import type {
  LineMotor,
  OperatorProfile,
  PreventivePlan,
  ProductionLine,
  WorkOrder,
  WorkOrderPriority,
  WorkOrderStatus,
  WorkOrderType,
} from '../types/alpla';
import {
  computePreventiveDueStatus,
  computeWorkOrderSummary,
  validateWorkOrderInput,
  WORK_ORDER_PRIORITY_LABELS,
  WORK_ORDER_STATUS_LABELS,
  WORK_ORDER_TYPE_LABELS,
  type SaveWorkOrderInput,
} from '../utils/workOrders';

export interface StopToWorkOrderDraft {
  sourceStopId: string;
  lineCode: string;
  motorNumber?: number;
  title: string;
  description?: string;
}

interface WorkOrdersPanelProps {
  lines: ProductionLine[];
  operators: OperatorProfile[];
  canEdit: boolean;
  canDelete: boolean;
  draftFromStop?: StopToWorkOrderDraft | null;
  onClearDraftFromStop?: () => void;
}

export function WorkOrdersPanel({
  lines,
  operators,
  canEdit,
  canDelete,
  draftFromStop,
  onClearDraftFromStop,
}: WorkOrdersPanelProps) {
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [preventives, setPreventives] = useState<PreventivePlan[]>([]);
  const [motors, setMotors] = useState<LineMotor[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsSqlSetup, setNeedsSqlSetup] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'orders' | 'preventives'>('orders');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | WorkOrderStatus>('all');
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [showPrevForm, setShowPrevForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [orderForm, setOrderForm] = useState<SaveWorkOrderInput>({
    lineCode: lines[0]?.code ?? '08',
    title: '',
    description: '',
    orderType: 'correctivo',
    priority: 'media',
    status: 'abierta',
    assignedTo: '',
    dueDate: new Date().toISOString().slice(0, 10),
    isExternalDamage: false,
    responsibleParty: '',
  });

  const [prevForm, setPrevForm] = useState({
    lineCode: lines[0]?.code ?? '08',
    motorId: '',
    title: '',
    frequencyDays: '30',
    nextDueDate: new Date().toISOString().slice(0, 10),
    assignedTo: '',
    checklist: '',
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      const [cmmsRes, motorsRes] = await Promise.all([
        fetchCmmsData(),
        fetchLineMotors(lines),
      ]);
      if (cancelled) return;
      setWorkOrders(cmmsRes.workOrders);
      setPreventives(cmmsRes.preventivePlans);
      setMotors(motorsRes.motors);
      setNeedsSqlSetup(Boolean(cmmsRes.needsSqlSetup));
      if (cmmsRes.error) setErrorMsg(cmmsRes.error);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [lines]);

  useEffect(() => {
    if (!draftFromStop) return;
    const matchedLine = lines.find((l) => l.code === draftFromStop.lineCode);
    const matchedMotor = motors.find(
      (m) =>
        m.lineCode === draftFromStop.lineCode &&
        m.motorNumber === draftFromStop.motorNumber,
    );
    setOrderForm({
      lineId: matchedLine?.id,
      lineCode: draftFromStop.lineCode,
      motorId: matchedMotor?.id,
      motorNumber: draftFromStop.motorNumber,
      sourceStopId: draftFromStop.sourceStopId,
      title: draftFromStop.title,
      description: draftFromStop.description ?? '',
      orderType: 'correctivo',
      priority: 'alta',
      status: 'abierta',
      assignedTo: '',
      dueDate: new Date().toISOString().slice(0, 10),
      isExternalDamage: false,
      responsibleParty: '',
    });
    setActiveTab('orders');
    setShowOrderForm(true);
  }, [draftFromStop, lines, motors]);

  const summary = useMemo(() => computeWorkOrderSummary(workOrders), [workOrders]);

  const filteredOrders = useMemo(() => {
    return workOrders.filter((wo) => {
      if (statusFilter === 'all') return true;
      if (statusFilter === 'open') {
        return wo.status !== 'resuelta' && wo.status !== 'verificada';
      }
      return wo.status === statusFilter;
    });
  }, [workOrders, statusFilter]);

  const motorsForOrderLine = useMemo(
    () => motors.filter((m) => m.lineCode === orderForm.lineCode),
    [motors, orderForm.lineCode],
  );

  const motorsForPrevLine = useMemo(
    () => motors.filter((m) => m.lineCode === prevForm.lineCode),
    [motors, prevForm.lineCode],
  );

  const handleCreateOrder = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const lineObj = lines.find((l) => l.code === orderForm.lineCode);
    const motorObj = motors.find((m) => m.id === orderForm.motorId);
    const payload: SaveWorkOrderInput = {
      ...orderForm,
      lineId: lineObj?.id,
      motorNumber: motorObj?.motorNumber ?? orderForm.motorNumber,
    };

    const validation = validateWorkOrderInput(payload);
    if (!validation.valid) {
      setErrorMsg(validation.errors[0]);
      return;
    }

    setSubmitting(true);
    try {
      const updated = await createWorkOrder(payload, workOrders);
      setWorkOrders(updated);
      setShowOrderForm(false);
      onClearDraftFromStop?.();
      setSuccessMsg('Orden de trabajo registrada correctamente.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al crear orden de trabajo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (orderId: string, nextStatus: WorkOrderStatus) => {
    setErrorMsg(null);
    try {
      const updated = await updateWorkOrderStatus(orderId, nextStatus);
      setWorkOrders(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al actualizar estado.');
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    setErrorMsg(null);
    try {
      const updated = await deleteWorkOrder(orderId);
      setWorkOrders(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al eliminar orden.');
    }
  };

  const handleCreatePreventive = async (e: FormEvent) => {
    e.preventDefault();
    if (!prevForm.title.trim()) {
      setErrorMsg('El título del plan preventivo es obligatorio.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const lineObj = lines.find((l) => l.code === prevForm.lineCode);
      const motorObj = motors.find((m) => m.id === prevForm.motorId);
      const updated = await createPreventivePlan({
        lineId: lineObj?.id,
        lineCode: prevForm.lineCode,
        motorId: motorObj?.id,
        motorNumber: motorObj?.motorNumber,
        title: prevForm.title,
        frequencyDays: Number(prevForm.frequencyDays) || 30,
        nextDueDate: prevForm.nextDueDate,
        assignedTo: prevForm.assignedTo || undefined,
        checklist: prevForm.checklist || undefined,
      });
      setPreventives(updated);
      setShowPrevForm(false);
      setPrevForm({
        lineCode: lines[0]?.code ?? '08',
        motorId: '',
        title: '',
        frequencyDays: '30',
        nextDueDate: new Date().toISOString().slice(0, 10),
        assignedTo: '',
        checklist: '',
      });
      setSuccessMsg('Plan preventivo programado correctamente.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al crear plan preventivo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompletePreventive = async (plan: PreventivePlan) => {
    setErrorMsg(null);
    try {
      const updated = await completePreventivePlan(plan);
      setPreventives(updated);
      setSuccessMsg(`Preventivo "${plan.title}" ejecutado y reprogramado.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al registrar ejecución.');
    }
  };

  return (
    <section className="space-y-4">
      {needsSqlSetup && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          Ejecuta{' '}
          <code className="rounded bg-[var(--surface-card)] px-1.5 py-0.5 text-amber-100">
            supabase/migrations/20261216213000_fase2_work_orders_and_preventives.sql
          </code>{' '}
          en Supabase para persistir Órdenes de Trabajo y Preventivos en la nube.
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* KPIs rápidos CMMS */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
          <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">OT Abiertas</span>
          <p className="mt-1 font-mono text-2xl font-bold text-white">
            {summary.openCount + summary.inProgressCount + summary.waitingPartsCount}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
          <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Críticas</span>
          <p className="mt-1 font-mono text-2xl font-bold text-rose-400">
            {summary.criticalOpenCount}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
          <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Vencidas</span>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-400">
            {summary.overdueCount}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
          <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Cerradas</span>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-400">
            {summary.closedCount}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'orders'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              Órdenes de Trabajo ({workOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preventives')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'preventives'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Planes Preventivos ({preventives.length})
            </button>
          </div>

          {canEdit && activeTab === 'orders' && (
            <button
              type="button"
              onClick={() => setShowOrderForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Nueva Orden de Trabajo
            </button>
          )}
          {canEdit && activeTab === 'preventives' && (
            <button
              type="button"
              onClick={() => setShowPrevForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuevo Plan Preventivo
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            Cargando gestión de mantenimiento...
          </div>
        ) : activeTab === 'orders' ? (
          <div className="mt-4 space-y-4">
            {showOrderForm && (
              <form
                onSubmit={handleCreateOrder}
                className="space-y-3 rounded-xl border border-[var(--accent-border)] bg-[var(--surface-subtle)] p-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                    Registrar Orden de Trabajo
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setShowOrderForm(false);
                      onClearDraftFromStop?.();
                    }}
                    className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Cancelar
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Título *</label>
                    <input
                      type="text"
                      required
                      value={orderForm.title}
                      onChange={(e) => setOrderForm({ ...orderForm, title: e.target.value })}
                      placeholder="Ej: Revisión de sobrecarga en Motor 04"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Línea *</label>
                    <select
                      value={orderForm.lineCode}
                      onChange={(e) =>
                        setOrderForm({
                          ...orderForm,
                          lineCode: e.target.value,
                          motorId: undefined,
                          motorNumber: undefined,
                        })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    >
                      {lines.map((l) => (
                        <option key={l.id} value={l.code}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Motor asociado</label>
                    <select
                      value={orderForm.motorId ?? ''}
                      onChange={(e) =>
                        setOrderForm({ ...orderForm, motorId: e.target.value || undefined })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    >
                      <option value="">General / Sin motor específico</option>
                      {motorsForOrderLine.map((m) => (
                        <option key={m.id} value={m.id}>
                          M-{String(m.motorNumber).padStart(2, '0')} · {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Tipo</label>
                    <select
                      value={orderForm.orderType}
                      onChange={(e) => {
                        const nextType = e.target.value as WorkOrderType;
                        setOrderForm({
                          ...orderForm,
                          orderType: nextType,
                          isExternalDamage: nextType === 'dano_externo',
                        });
                      }}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    >
                      {Object.entries(WORK_ORDER_TYPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Prioridad</label>
                    <select
                      value={orderForm.priority}
                      onChange={(e) =>
                        setOrderForm({ ...orderForm, priority: e.target.value as WorkOrderPriority })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    >
                      {Object.entries(WORK_ORDER_PRIORITY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Técnico asignado</label>
                    <select
                      value={orderForm.assignedTo ?? ''}
                      onChange={(e) => setOrderForm({ ...orderForm, assignedTo: e.target.value })}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    >
                      <option value="">Sin asignar</option>
                      {operators.map((op) => (
                        <option key={op.id} value={op.fullName}>
                          {op.fullName} ({op.roleLabel})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Fecha compromiso</label>
                    <input
                      type="date"
                      value={orderForm.dueDate ?? ''}
                      onChange={(e) => setOrderForm({ ...orderForm, dueDate: e.target.value })}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  {orderForm.isExternalDamage && (
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs text-amber-300">
                        Responsable del daño externo *
                      </label>
                      <input
                        type="text"
                        required
                        value={orderForm.responsibleParty ?? ''}
                        onChange={(e) =>
                          setOrderForm({ ...orderForm, responsibleParty: e.target.value })
                        }
                        placeholder="Ej: FEMSA (montacargas)"
                        className="w-full rounded-lg border border-amber-500/40 bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                      />
                    </div>
                  )}
                  <div className="sm:col-span-2 lg:col-span-4">
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Descripción técnica</label>
                    <input
                      type="text"
                      value={orderForm.description ?? ''}
                      onChange={(e) => setOrderForm({ ...orderForm, description: e.target.value })}
                      placeholder="Detalle de falla, refacciones o pasos sugeridos..."
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
                  >
                    {submitting ? 'Guardando...' : 'Crear Orden de Trabajo'}
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap gap-1.5 text-xs">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'open', label: 'Activas' },
                  { id: 'abierta', label: 'Abiertas' },
                  { id: 'en_proceso', label: 'En Proceso' },
                  { id: 'espera_refaccion', label: 'Espera Refacción' },
                  { id: 'resuelta', label: 'Resueltas' },
                  { id: 'verificada', label: 'Verificadas' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition ${
                    statusFilter === f.id
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredOrders.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                No hay órdenes de trabajo para este filtro.
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredOrders.map((wo) => (
                  <article
                    key={wo.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[var(--accent)]">
                          {wo.orderCode}
                        </span>
                        <span className="rounded bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] text-[var(--text-primary)]">
                          {wo.lineName}
                        </span>
                        {wo.motorNumber && (
                          <span className="font-mono rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-300">
                            M-{String(wo.motorNumber).padStart(2, '0')}
                          </span>
                        )}
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            wo.priority === 'critica'
                              ? 'bg-rose-500/20 text-rose-300'
                              : wo.priority === 'alta'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {WORK_ORDER_PRIORITY_LABELS[wo.priority]}
                        </span>
                        <span className="rounded bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                          {WORK_ORDER_TYPE_LABELS[wo.orderType]}
                        </span>
                        {wo.isExternalDamage && wo.responsibleParty && (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-0.5 text-[11px] text-rose-300">
                            <AlertTriangle className="h-3 w-3" />
                            {wo.responsibleParty}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-medium text-white">{wo.title}</h4>
                      <p className="text-xs text-[var(--text-muted)]">
                        {wo.assignedTo ? `Asignado: ${wo.assignedTo}` : 'Sin asignar'}
                        {wo.dueDate ? ` · Compromiso: ${wo.dueDate}` : ''}
                        {wo.description ? ` · ${wo.description}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {canEdit ? (
                        <select
                          aria-label={`Estado de ${wo.orderCode}`}
                          value={wo.status}
                          onChange={(e) =>
                            handleStatusChange(wo.id, e.target.value as WorkOrderStatus)
                          }
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        >
                          {Object.entries(WORK_ORDER_STATUS_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-xs text-[var(--text-secondary)]">
                          {WORK_ORDER_STATUS_LABELS[wo.status]}
                        </span>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(wo.id)}
                          title="Eliminar orden"
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {showPrevForm && (
              <form
                onSubmit={handleCreatePreventive}
                className="space-y-3 rounded-xl border border-emerald-500/30 bg-[var(--surface-subtle)] p-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    Nuevo Plan Preventivo
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowPrevForm(false)}
                    className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Cancelar
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Actividad *</label>
                    <input
                      type="text"
                      required
                      value={prevForm.title}
                      onChange={(e) => setPrevForm({ ...prevForm, title: e.target.value })}
                      placeholder="Ej: Medición de amperaje y limpieza de ventilador"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Línea</label>
                    <select
                      value={prevForm.lineCode}
                      onChange={(e) =>
                        setPrevForm({ ...prevForm, lineCode: e.target.value, motorId: '' })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    >
                      {lines.map((l) => (
                        <option key={l.id} value={l.code}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Motor</label>
                    <select
                      value={prevForm.motorId}
                      onChange={(e) => setPrevForm({ ...prevForm, motorId: e.target.value })}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    >
                      <option value="">Toda la línea</option>
                      {motorsForPrevLine.map((m) => (
                        <option key={m.id} value={m.id}>
                          M-{String(m.motorNumber).padStart(2, '0')} · {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Frecuencia (días)</label>
                    <input
                      type="number"
                      min={1}
                      value={prevForm.frequencyDays}
                      onChange={(e) => setPrevForm({ ...prevForm, frequencyDays: e.target.value })}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Próxima fecha</label>
                    <input
                      type="date"
                      value={prevForm.nextDueDate}
                      onChange={(e) => setPrevForm({ ...prevForm, nextDueDate: e.target.value })}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">Checklist</label>
                    <input
                      type="text"
                      value={prevForm.checklist}
                      onChange={(e) => setPrevForm({ ...prevForm, checklist: e.target.value })}
                      placeholder="Pasos de verificación..."
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-emerald-400"
                  >
                    Guardar Plan
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5">
              {preventives.map((plan) => {
                const dueStatus = computePreventiveDueStatus(plan);
                return (
                  <article
                    key={plan.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] text-[var(--text-primary)]">
                          {plan.lineName}
                        </span>
                        {plan.motorNumber && (
                          <span className="font-mono rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] text-[var(--accent)]">
                            M-{String(plan.motorNumber).padStart(2, '0')}
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            dueStatus === 'vencido'
                              ? 'bg-rose-500/15 text-rose-300'
                              : dueStatus === 'proximo'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {dueStatus === 'vencido'
                            ? 'Vencido'
                            : dueStatus === 'proximo'
                              ? 'Próximo (≤7d)'
                              : 'Al día'}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          Cada {plan.frequencyDays} días · Próx: {plan.nextDueDate}
                        </span>
                      </div>
                      <h4 className="text-sm font-medium text-white">{plan.title}</h4>
                      {plan.checklist && (
                        <p className="text-xs text-[var(--text-muted)]">{plan.checklist}</p>
                      )}
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleCompletePreventive(plan)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        Registrar Ejecución
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
