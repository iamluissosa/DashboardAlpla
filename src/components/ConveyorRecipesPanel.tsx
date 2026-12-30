import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  createConveyorRecipe,
  deleteConveyorRecipe,
  updateConveyorRecipe,
} from '../services/recipesService';
import type {
  ConveyorRecipe,
  ConveyorRecipeRow,
  ConveyorRecipeStatus,
  ProductCatalogItem,
  ProductionLine,
  ShiftType,
} from '../types/alpla';
import {
  buildConveyorRecipeCsv,
  buildEmptyRecipeRows,
  cloneRecipeInput,
  countFilledRecipeRows,
  DEFAULT_RECIPE_MOTOR_COUNT,
  normalizeRecipeRows,
  validateConveyorRecipe,
  type SaveConveyorRecipeInput,
} from '../utils/conveyorRecipe';
import { downloadCsvFile } from '../utils/csvExport';

interface ConveyorRecipesPanelProps {
  lines: ProductionLine[];
  products: ProductCatalogItem[];
  recipes: ConveyorRecipe[];
  needsSqlSetup?: boolean;
  loadError?: string | null;
  canEdit: boolean;
  canDelete: boolean;
  onRecipesUpdated: (next: ConveyorRecipe[]) => void;
}

const SHIFT_LABELS: Record<ShiftType, string> = {
  diurno: 'Mañana',
  vespertino: 'Tarde',
  nocturno: 'Noche',
};

const STATUS_LABELS: Record<ConveyorRecipeStatus, string> = {
  activa: 'Activa',
  borrador: 'Borrador',
  archivada: 'Archivada',
};

interface RecipeFormState {
  id: string | null;
  lineId: string;
  productId: string;
  referenceName: string;
  recipeDate: string;
  shift: '' | ShiftType;
  effectivePeriod: string;
  status: ConveyorRecipeStatus;
  motorCount: number;
  targetBph: string;
  notes: string;
  rows: ConveyorRecipeRow[];
}

function parseOptionalNumber(raw: string): number | undefined {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return undefined;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : undefined;
}

function toShortPeriod(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1].slice(2)}`;
}

function createEmptyForm(lineId: string, productId: string): RecipeFormState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: null,
    lineId,
    productId,
    referenceName: '',
    recipeDate: today,
    shift: '',
    effectivePeriod: toShortPeriod(today),
    status: 'activa',
    motorCount: DEFAULT_RECIPE_MOTOR_COUNT,
    targetBph: '',
    notes: '',
    rows: buildEmptyRecipeRows(DEFAULT_RECIPE_MOTOR_COUNT),
  };
}

function recipeToFormState(recipe: ConveyorRecipe): RecipeFormState {
  return {
    id: recipe.id,
    lineId: recipe.lineId,
    productId: recipe.productId,
    referenceName: recipe.referenceName ?? '',
    recipeDate: recipe.recipeDate,
    shift: recipe.shift ?? '',
    effectivePeriod: recipe.effectivePeriod,
    status: recipe.status,
    motorCount: recipe.motorCount,
    targetBph: recipe.targetBph !== undefined ? String(recipe.targetBph) : '',
    notes: recipe.notes ?? '',
    rows: normalizeRecipeRows(recipe.rows, recipe.motorCount),
  };
}

function formatNumber(val: number | undefined): string {
  if (val === undefined) return '';
  return String(val);
}

export function ConveyorRecipesPanel({
  lines,
  products,
  recipes,
  needsSqlSetup = false,
  loadError = null,
  canEdit,
  canDelete,
  onRecipesUpdated,
}: ConveyorRecipesPanelProps) {
  const [filterLineId, setFilterLineId] = useState<string>('all');
  const [filterProductId, setFilterProductId] = useState<string>('all');
  const [filterShift, setFilterShift] = useState<string>('all');
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [readOnlyView, setReadOnlyView] = useState(false);
  const [form, setForm] = useState<RecipeFormState>(() =>
    createEmptyForm(lines[0]?.id ?? '', products[0]?.id ?? ''),
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ConveyorRecipe | null>(null);

  const filteredRecipes = useMemo(() => {
    return recipes.filter((r) => {
      if (filterLineId !== 'all' && r.lineId !== filterLineId) return false;
      if (filterProductId !== 'all' && r.productId !== filterProductId) return false;
      if (filterShift !== 'all') {
        if (filterShift === 'general' && r.shift) return false;
        if (filterShift !== 'general' && r.shift !== filterShift) return false;
      }
      if (filterDate && r.recipeDate !== filterDate) return false;
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;
      return true;
    });
  }, [recipes, filterLineId, filterProductId, filterShift, filterDate, filterStatus]);

  const productsForSelectedLine = useMemo(() => {
    if (!form.lineId) return products;
    const assigned = products.filter((p) => p.lineIds.includes(form.lineId));
    return assigned.length > 0 ? assigned : products;
  }, [products, form.lineId]);

  const handleOpenCreate = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const defaultLine = filterLineId !== 'all' ? filterLineId : lines[0]?.id ?? '';
    const lineProducts = products.filter((p) => p.lineIds.includes(defaultLine));
    const defaultProduct =
      filterProductId !== 'all'
        ? filterProductId
        : lineProducts[0]?.id ?? products[0]?.id ?? '';
    setForm(createEmptyForm(defaultLine, defaultProduct));
    setReadOnlyView(false);
    setFormOpen(true);
  };

  const handleOpenRecipe = (recipe: ConveyorRecipe, viewOnly: boolean) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setForm(recipeToFormState(recipe));
    setReadOnlyView(viewOnly);
    setFormOpen(true);
  };

  const handleDuplicate = (recipe: ConveyorRecipe) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const cloned = cloneRecipeInput(recipe, { status: 'borrador' });
    setForm({
      id: null,
      lineId: cloned.lineId,
      productId: cloned.productId,
      referenceName: cloned.referenceName ?? '',
      recipeDate: cloned.recipeDate,
      shift: cloned.shift ?? '',
      effectivePeriod: toShortPeriod(cloned.recipeDate),
      status: 'borrador',
      motorCount: cloned.motorCount,
      targetBph: cloned.targetBph !== undefined ? String(cloned.targetBph) : '',
      notes: cloned.notes ?? '',
      rows: cloned.rows,
    });
    setReadOnlyView(false);
    setFormOpen(true);
  };

  const handleExportCsv = (recipe: ConveyorRecipe) => {
    const csv = buildConveyorRecipeCsv(recipe);
    const fileName = `receta-linea-${recipe.lineCode}-${recipe.recipeDate}.csv`.replace(
      /\s+/g,
      '-',
    );
    downloadCsvFile(fileName, csv);
  };

  const handleRowNumericChange = (
    motorNumber: number,
    field: keyof Pick<
      ConveyorRecipeRow,
      | 'hmiVr'
      | 'hmiVMinus'
      | 'hmiVPlus'
      | 'hmiVPlusPlus'
      | 'timeT1'
      | 'timeT2'
      | 'timeT3'
      | 'timeT4'
    >,
    rawValue: string,
  ) => {
    const parsed = parseOptionalNumber(rawValue);
    setForm((prev) => ({
      ...prev,
      rows: prev.rows.map((row) =>
        row.motorNumber === motorNumber ? { ...row, [field]: parsed } : row,
      ),
    }));
  };

  const handleRowLogicChange = (motorNumber: number, value: string) => {
    setForm((prev) => ({
      ...prev,
      rows: prev.rows.map((row) =>
        row.motorNumber === motorNumber ? { ...row, sensorLogic: value } : row,
      ),
    }));
  };

  const handleMotorCountChange = (delta: number) => {
    setForm((prev) => {
      const nextCount = Math.min(100, Math.max(1, prev.motorCount + delta));
      return {
        ...prev,
        motorCount: nextCount,
        rows: normalizeRecipeRows(prev.rows, nextCount),
      };
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload: SaveConveyorRecipeInput = {
      lineId: form.lineId,
      productId: form.productId,
      referenceName: form.referenceName || undefined,
      recipeDate: form.recipeDate,
      shift: form.shift || undefined,
      effectivePeriod: form.effectivePeriod,
      status: form.status,
      motorCount: form.motorCount,
      targetBph: parseOptionalNumber(form.targetBph),
      notes: form.notes || undefined,
      rows: form.rows,
    };

    const validation = validateConveyorRecipe(payload);
    if (!validation.valid) {
      setErrorMsg(validation.errors[0]);
      return;
    }

    setSubmitting(true);
    try {
      const updated = form.id
        ? await updateConveyorRecipe(form.id, payload, lines, products)
        : await createConveyorRecipe(payload, lines, products);
      onRecipesUpdated(updated);
      setFormOpen(false);
      setSuccessMsg(
        form.id
          ? 'Receta de transportador actualizada correctamente.'
          : 'Receta de transportador guardada correctamente.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la receta.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const updated = await deleteConveyorRecipe(confirmDelete.id, lines, products);
      onRecipesUpdated(updated);
      setConfirmDelete(null);
      setSuccessMsg('Receta eliminada correctamente.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar la receta.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedLineObj = lines.find((l) => l.id === form.lineId);
  const selectedProductObj = products.find((p) => p.id === form.productId);

  return (
    <div className="space-y-4">
      {needsSqlSetup && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          Ejecuta la migración{' '}
          <code className="rounded bg-[var(--surface-card)] px-1.5 py-0.5 text-amber-100">
            supabase/migrations/20261230130000_conveyor_recipes_and_bph.sql
          </code>{' '}
          en el SQL Editor de Supabase para habilitar las recetas y el cálculo de botellas/hora.
        </div>
      )}

      {(errorMsg || loadError) && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg ?? loadError}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {!formOpen ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar recetas por línea"
                value={filterLineId}
                onChange={(e) => setFilterLineId(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="all">Todas las líneas</option>
                {lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar recetas por producto"
                value={filterProductId}
                onChange={(e) => setFilterProductId(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="all">Todos los productos</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <input
                type="date"
                aria-label="Filtrar recetas por fecha"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />

              <select
                aria-label="Filtrar recetas por turno"
                value={filterShift}
                onChange={(e) => setFilterShift(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="all">Todos los turnos</option>
                <option value="diurno">Mañana</option>
                <option value="vespertino">Tarde</option>
                <option value="nocturno">Noche</option>
                <option value="general">General</option>
              </select>

              <select
                aria-label="Filtrar recetas por estado"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="all">Todos los estados</option>
                <option value="activa">Activas</option>
                <option value="borrador">Borradores</option>
                <option value="archivada">Archivadas</option>
              </select>

              {filterDate && (
                <button
                  type="button"
                  onClick={() => setFilterDate('')}
                  className="text-xs text-[var(--accent)] hover:underline"
                >
                  Limpiar fecha
                </button>
              )}
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={handleOpenCreate}
                disabled={lines.length === 0 || products.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                Nueva Receta
              </button>
            )}
          </div>

          {filteredRecipes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-card)] py-12 text-center">
              <FileSpreadsheet className="mx-auto mb-2 h-8 w-8 text-[var(--text-muted)]" />
              <p className="text-sm font-medium text-[var(--text-secondary)]">
                No hay recetas registradas con los filtros actuales
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Crea una receta con el formato de transportador (32 motores, VR/V-/V+/V++, Lógica,
                T1–T4) y replícala entre líneas y presentaciones.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredRecipes.map((recipe) => {
                const filledCount = countFilledRecipeRows(recipe.rows);
                return (
                  <article
                    key={recipe.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 transition hover:border-[var(--border-strong)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                            {recipe.lineName}
                          </span>
                          <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]">
                            {recipe.productName}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                              recipe.status === 'activa'
                                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                                : recipe.status === 'borrador'
                                  ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                                  : 'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                            }`}
                          >
                            {STATUS_LABELS[recipe.status]}
                          </span>
                        </div>
                        <h3 className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                          {recipe.referenceName || 'Receta de Transportador'}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          Fecha: <span className="font-mono">{recipe.recipeDate}</span> · Turno:{' '}
                          <span className="font-medium text-[var(--text-secondary)]">
                            {recipe.shift ? SHIFT_LABELS[recipe.shift] : 'General'}
                          </span>{' '}
                          · Mes/Año: <span className="font-mono">{recipe.effectivePeriod}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenRecipe(recipe, !canEdit)}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                          title={canEdit ? 'Editar receta' : 'Ver receta'}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleDuplicate(recipe)}
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                            title="Duplicar a otra línea o producto"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleExportCsv(recipe)}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                          title="Exportar CSV"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(recipe)}
                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                            title="Eliminar receta"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                      <span>
                        Motores cargados:{' '}
                        <strong className="font-mono text-[var(--text-primary)]">
                          {filledCount} / {recipe.motorCount}
                        </strong>
                      </span>
                      <span>
                        Meta BPH:{' '}
                        <strong className="font-mono text-[var(--text-primary)]">
                          {recipe.targetBph
                            ? `${recipe.targetBph.toLocaleString()} bot/h`
                            : 'Usa catálogo línea/producto'}
                        </strong>
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3 print:hidden">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {form.id
                  ? readOnlyView
                    ? 'Consulta de Receta de Transportador'
                    : 'Editar Receta de Transportador'
                  : 'Nueva Receta de Transportador'}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Formato estándar ALPLA de Venezuela replicable en todas las líneas y presentaciones.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir hoja
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setErrorMsg(null);
                }}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                ← Volver al listado
              </button>
            </div>
          </div>

          {/* Cabecera estilo hoja física ALPLA */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                ALPLA de Venezuela · Recetas Transportador
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                {selectedLineObj?.name ?? 'Línea'} · {selectedProductObj?.name ?? 'Producto'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Línea *
                </label>
                <select
                  required
                  disabled={readOnlyView}
                  value={form.lineId}
                  onChange={(e) => setForm({ ...form, lineId: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                >
                  {lines.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Producto / Presentación *
                </label>
                <select
                  required
                  disabled={readOnlyView}
                  value={form.productId}
                  onChange={(e) => setForm({ ...form, productId: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                >
                  {productsForSelectedLine.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Fecha *
                </label>
                <input
                  type="date"
                  required
                  disabled={readOnlyView}
                  value={form.recipeDate}
                  onChange={(e) => setForm({ ...form, recipeDate: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Turno
                </label>
                <select
                  disabled={readOnlyView}
                  value={form.shift}
                  onChange={(e) =>
                    setForm({ ...form, shift: e.target.value as '' | ShiftType })
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                >
                  <option value="">General (todos)</option>
                  <option value="diurno">Mañana</option>
                  <option value="vespertino">Tarde</option>
                  <option value="nocturno">Noche</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Mes/Año *
                </label>
                <input
                  type="text"
                  required
                  disabled={readOnlyView}
                  placeholder="Ej: 02/10/26"
                  value={form.effectivePeriod}
                  onChange={(e) => setForm({ ...form, effectivePeriod: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Nombre / Referencia
                </label>
                <input
                  type="text"
                  disabled={readOnlyView}
                  placeholder="Ej: Receta Dicerna"
                  value={form.referenceName}
                  onChange={(e) => setForm({ ...form, referenceName: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Producción objetivo (Bot/hora)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  disabled={readOnlyView}
                  placeholder="Opcional (override BPH)"
                  value={form.targetBph}
                  onChange={(e) => setForm({ ...form, targetBph: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Estado
                </label>
                <select
                  disabled={readOnlyView}
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as ConveyorRecipeStatus })
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                >
                  <option value="activa">Activa</option>
                  <option value="borrador">Borrador</option>
                  <option value="archivada">Archivada</option>
                </select>
              </div>
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                Observaciones
              </label>
              <input
                type="text"
                disabled={readOnlyView}
                placeholder="Notas sobre la receta o ajustes de planta..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          {/* Tabla matricial idéntica al formato físico RECETAS TRANSPORTADOR */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5 print:hidden">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                RECETAS TRANSPORTADOR ({form.motorCount} motores)
              </span>
              {!readOnlyView && (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleMotorCountChange(-1)}
                    disabled={form.motorCount <= 1}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                  >
                    − Motor
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMotorCountChange(1)}
                    disabled={form.motorCount >= 100}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                  >
                    + Motor
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--surface-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                    <th
                      rowSpan={2}
                      className="w-16 border-r border-b border-[var(--border-subtle)] px-2 py-2 text-center font-semibold"
                    >
                      MOTOR
                    </th>
                    <th
                      colSpan={4}
                      className="border-r border-b border-[var(--border-subtle)] px-2 py-1.5 text-center font-semibold text-[var(--accent)]"
                    >
                      VALORES HMI
                    </th>
                    <th
                      rowSpan={2}
                      className="w-32 border-r border-b border-[var(--border-subtle)] px-2 py-2 text-center font-semibold"
                    >
                      SENSORES
                      <span className="block text-[10px] font-normal text-[var(--text-muted)]">
                        LOGICA
                      </span>
                    </th>
                    <th
                      colSpan={4}
                      className="border-b border-[var(--border-subtle)] px-2 py-1.5 text-center font-semibold"
                    >
                      TIEMPOS
                    </th>
                  </tr>
                  <tr className="bg-[var(--surface-subtle)] text-[11px] text-[var(--text-muted)]">
                    <th className="border-r border-b border-[var(--border-subtle)] px-2 py-1 text-center font-semibold">
                      VR
                    </th>
                    <th className="border-r border-b border-[var(--border-subtle)] px-2 py-1 text-center font-semibold">
                      V-
                    </th>
                    <th className="border-r border-b border-[var(--border-subtle)] px-2 py-1 text-center font-semibold">
                      V+
                    </th>
                    <th className="border-r border-b border-[var(--border-subtle)] px-2 py-1 text-center font-semibold">
                      V++
                    </th>
                    <th className="border-r border-b border-[var(--border-subtle)] px-2 py-1 text-center font-semibold">
                      T1
                    </th>
                    <th className="border-r border-b border-[var(--border-subtle)] px-2 py-1 text-center font-semibold">
                      T2
                    </th>
                    <th className="border-r border-b border-[var(--border-subtle)] px-2 py-1 text-center font-semibold">
                      T3
                    </th>
                    <th className="border-b border-[var(--border-subtle)] px-2 py-1 text-center font-semibold">
                      T4
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {form.rows.map((row) => (
                    <tr
                      key={row.motorNumber}
                      className="transition hover:bg-[var(--surface-hover)]/40"
                    >
                      <td className="border-r border-[var(--border-subtle)] px-2 py-1 text-center font-mono font-semibold text-[var(--text-primary)]">
                        {row.motorNumber}.
                      </td>
                      {(
                        [
                          'hmiVr',
                          'hmiVMinus',
                          'hmiVPlus',
                          'hmiVPlusPlus',
                        ] as const
                      ).map((field) => (
                        <td
                          key={field}
                          className="border-r border-[var(--border-subtle)] p-0.5"
                        >
                          <input
                            type="number"
                            step="any"
                            min={0}
                            disabled={readOnlyView}
                            value={formatNumber(row[field])}
                            onChange={(e) =>
                              handleRowNumericChange(row.motorNumber, field, e.target.value)
                            }
                            aria-label={`Motor ${row.motorNumber} ${field}`}
                            className="w-full rounded bg-transparent px-1.5 py-1 text-center font-mono text-[11px] text-[var(--text-primary)] focus:bg-[var(--surface-subtle)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] disabled:opacity-75"
                          />
                        </td>
                      ))}
                      <td className="border-r border-[var(--border-subtle)] p-0.5">
                        <input
                          type="text"
                          disabled={readOnlyView}
                          value={row.sensorLogic ?? ''}
                          onChange={(e) =>
                            handleRowLogicChange(row.motorNumber, e.target.value)
                          }
                          aria-label={`Motor ${row.motorNumber} lógica de sensor`}
                          className="w-full rounded bg-transparent px-1.5 py-1 text-center text-[11px] text-[var(--text-primary)] focus:bg-[var(--surface-subtle)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] disabled:opacity-75"
                        />
                      </td>
                      {(['timeT1', 'timeT2', 'timeT3', 'timeT4'] as const).map(
                        (field, idx) => (
                          <td
                            key={field}
                            className={
                              idx < 3
                                ? 'border-r border-[var(--border-subtle)] p-0.5'
                                : 'p-0.5'
                            }
                          >
                            <input
                              type="number"
                              step="any"
                              min={0}
                              disabled={readOnlyView}
                              value={formatNumber(row[field])}
                              onChange={(e) =>
                                handleRowNumericChange(
                                  row.motorNumber,
                                  field,
                                  e.target.value,
                                )
                              }
                              aria-label={`Motor ${row.motorNumber} ${field}`}
                              className="w-full rounded bg-transparent px-1.5 py-1 text-center font-mono text-[11px] text-[var(--text-primary)] focus:bg-[var(--surface-subtle)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] disabled:opacity-75"
                            />
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t border-[var(--border-subtle)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
              Nota: Los campos SENSORES (LOGICA) y TIEMPOS (T1–T4) se mantienen abiertos y en blanco
              hasta definir unidades definitivas de planta.
            </p>
          </div>

          {!readOnlyView && (
            <div className="flex justify-end gap-2 pt-2 print:hidden">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-4 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                {submitting
                  ? 'Guardando...'
                  : form.id
                    ? 'Guardar Cambios'
                    : 'Guardar Receta'}
              </button>
            </div>
          )}
        </form>
      )}

      {confirmDelete && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4">
          <p className="text-xs text-rose-200">
            ¿Eliminar la receta <strong>{confirmDelete.referenceName || 'de transportador'}</strong>{' '}
            de <strong>{confirmDelete.lineName}</strong> ({confirmDelete.productName},{' '}
            {confirmDelete.recipeDate})?
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(null)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={submitting}
              className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400"
            >
              Sí, eliminar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
