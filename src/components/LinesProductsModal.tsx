import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Factory,
  Layers,
  Package,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  createProduct,
  createProductionLine,
  deleteProduct,
  deleteProductionLine,
  fetchAllCatalogsForAdmin,
  updateProduct,
  updateProductionLine,
} from '../services/catalogsService';
import { fetchCatalogs } from '../services/reportsService';
import type { ProductCatalogItem, ProductionLine } from '../types/alpla';

interface LinesProductsModalProps {
  open: boolean;
  source: 'supabase' | 'local';
  canDelete?: boolean;
  onClose: () => void;
  onCatalogsUpdated: (lines: ProductionLine[], products: ProductCatalogItem[]) => void;
}

type CatalogTab = 'lines' | 'products';

interface LineFormState {
  id: string | null;
  code: string;
  name: string;
  isActive: boolean;
  defaultBph: string;
}

interface ProductFormState {
  id: string | null;
  name: string;
  isActive: boolean;
  lineIds: string[];
  defaultLineIds: string[];
  targetBphByLineId: Record<string, string>;
}

const EMPTY_LINE_FORM: LineFormState = {
  id: null,
  code: '',
  name: '',
  isActive: true,
  defaultBph: '',
};

const EMPTY_PRODUCT_FORM: ProductFormState = {
  id: null,
  name: '',
  isActive: true,
  lineIds: [],
  defaultLineIds: [],
  targetBphByLineId: {},
};

export function LinesProductsModal({
  open,
  source,
  canDelete = false,
  onClose,
  onCatalogsUpdated,
}: LinesProductsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [activeTab, setActiveTab] = useState<CatalogTab>('lines');
  const [lines, setLines] = useState<ProductionLine[]>([]);
  const [products, setProducts] = useState<ProductCatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [lineFormOpen, setLineFormOpen] = useState(false);
  const [lineForm, setLineForm] = useState<LineFormState>(EMPTY_LINE_FORM);

  const [productFormOpen, setProductFormOpen] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    type: 'line' | 'product';
    id: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const loadCatalogs = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchAllCatalogsForAdmin();
    setLines(res.lines);
    setProducts(res.products);
    if (res.error) setErrorMsg(res.error);
    setLoading(false);
  };

  useEffect(() => {
    if (!open) return;
    setSearchQuery('');
    setSuccessMsg(null);
    setErrorMsg(null);
    setLineFormOpen(false);
    setProductFormOpen(false);
    setConfirmDeleteTarget(null);
    void loadCatalogs();
  }, [open]);

  const syncDashboardCatalogs = async () => {
    const activeCatalogs = await fetchCatalogs();
    onCatalogsUpdated(activeCatalogs.lines, activeCatalogs.products);
  };

  const lineById = useMemo(() => {
    const map = new Map<string, ProductionLine>();
    for (const line of lines) {
      map.set(line.id, line);
    }
    return map;
  }, [lines]);

  const filteredLines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return lines;
    return lines.filter(
      (l) => l.code.toLowerCase().includes(q) || l.name.toLowerCase().includes(q),
    );
  }, [lines, searchQuery]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => {
      if (p.name.toLowerCase().includes(q)) return true;
      return p.lineIds.some((lid) => {
        const line = lineById.get(lid);
        return (
          line?.name.toLowerCase().includes(q) || line?.code.toLowerCase().includes(q)
        );
      });
    });
  }, [products, searchQuery, lineById]);

  const openCreateLine = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLineForm(EMPTY_LINE_FORM);
    setLineFormOpen(true);
  };

  const openEditLine = (line: ProductionLine) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLineForm({
      id: line.id,
      code: line.code,
      name: line.name,
      isActive: line.isActive,
      defaultBph: line.defaultBph !== undefined ? String(line.defaultBph) : '',
    });
    setLineFormOpen(true);
  };

  const handleSaveLine = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedBph = lineForm.defaultBph.trim()
      ? Number(lineForm.defaultBph.trim())
      : undefined;

    try {
      if (lineForm.id) {
        const updated = await updateProductionLine(lineForm.id, {
          code: lineForm.code,
          name: lineForm.name,
          isActive: lineForm.isActive,
          defaultBph: parsedBph !== undefined && Number.isFinite(parsedBph) ? parsedBph : undefined,
        });
        setSuccessMsg(`Línea "${updated.name}" actualizada correctamente.`);
      } else {
        const created = await createProductionLine({
          code: lineForm.code,
          name: lineForm.name,
          isActive: true,
          defaultBph: parsedBph !== undefined && Number.isFinite(parsedBph) ? parsedBph : undefined,
        });
        setSuccessMsg(`Línea "${created.name}" creada correctamente.`);
      }
      setLineFormOpen(false);
      await Promise.all([loadCatalogs(), syncDashboardCatalogs()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la línea.');
    } finally {
      setSubmitting(false);
    }
  };

  const openCreateProduct = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setProductForm(EMPTY_PRODUCT_FORM);
    setProductFormOpen(true);
  };

  const openEditProduct = (product: ProductCatalogItem) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const bphStrings: Record<string, string> = {};
    if (product.targetBphByLineId) {
      for (const [lineId, val] of Object.entries(product.targetBphByLineId)) {
        bphStrings[lineId] = String(val);
      }
    }
    setProductForm({
      id: product.id,
      name: product.name,
      isActive: product.isActive,
      lineIds: [...product.lineIds],
      defaultLineIds: [...product.defaultLineIds],
      targetBphByLineId: bphStrings,
    });
    setProductFormOpen(true);
  };

  const toggleProductLine = (lineId: string) => {
    setProductForm((prev) => {
      const exists = prev.lineIds.includes(lineId);
      if (exists) {
        return {
          ...prev,
          lineIds: prev.lineIds.filter((id) => id !== lineId),
          defaultLineIds: prev.defaultLineIds.filter((id) => id !== lineId),
        };
      }
      return {
        ...prev,
        lineIds: [...prev.lineIds, lineId],
      };
    });
  };

  const toggleDefaultLine = (lineId: string) => {
    setProductForm((prev) => {
      const isDefault = prev.defaultLineIds.includes(lineId);
      const nextLineIds = prev.lineIds.includes(lineId)
        ? prev.lineIds
        : [...prev.lineIds, lineId];
      return {
        ...prev,
        lineIds: nextLineIds,
        defaultLineIds: isDefault
          ? prev.defaultLineIds.filter((id) => id !== lineId)
          : [...prev.defaultLineIds, lineId],
      };
    });
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedBphByLine: Record<string, number> = {};
    for (const lineId of productForm.lineIds) {
      const raw = productForm.targetBphByLineId[lineId]?.trim();
      if (!raw) continue;
      const num = Number(raw);
      if (Number.isFinite(num) && num >= 0) {
        parsedBphByLine[lineId] = num;
      }
    }

    try {
      if (productForm.id) {
        const updated = await updateProduct(productForm.id, {
          name: productForm.name,
          isActive: productForm.isActive,
          lineIds: productForm.lineIds,
          defaultLineIds: productForm.defaultLineIds,
          targetBphByLineId: parsedBphByLine,
        });
        setSuccessMsg(`Producto "${updated.name}" actualizado correctamente.`);
      } else {
        const created = await createProduct({
          name: productForm.name,
          isActive: true,
          lineIds: productForm.lineIds,
          defaultLineIds: productForm.defaultLineIds,
          targetBphByLineId: parsedBphByLine,
        });
        setSuccessMsg(`Producto "${created.name}" creado correctamente.`);
      }
      setProductFormOpen(false);
      await Promise.all([loadCatalogs(), syncDashboardCatalogs()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el producto.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTarget || !canDelete) return;
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      if (confirmDeleteTarget.type === 'line') {
        await deleteProductionLine(confirmDeleteTarget.id);
        if (lineForm.id === confirmDeleteTarget.id) {
          setLineFormOpen(false);
        }
        setSuccessMsg(`Línea "${confirmDeleteTarget.label}" eliminada correctamente.`);
      } else {
        await deleteProduct(confirmDeleteTarget.id);
        if (productForm.id === confirmDeleteTarget.id) {
          setProductFormOpen(false);
        }
        setSuccessMsg(`Producto "${confirmDeleteTarget.label}" eliminado correctamente.`);
      }
      setConfirmDeleteTarget(null);
      await Promise.all([loadCatalogs(), syncDashboardCatalogs()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar el registro. Verifica si tiene reportes asociados.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-full max-w-4xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-[var(--surface-subtle)]"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-300">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              Actualización de Líneas y Productos
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Administra el catálogo de líneas de producción, productos y sus asignaciones{' '}
              <span className="text-[var(--text-muted)]">
                ({source === 'supabase' ? 'Supabase' : 'Modo Demo Local'})
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar modal de líneas y productos"
          className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)] px-6 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('lines');
                setLineFormOpen(false);
                setProductFormOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'lines'
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                  : 'border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Factory className="h-3.5 w-3.5" />
              Líneas ({lines.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('products');
                setLineFormOpen(false);
                setProductFormOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'products'
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                  : 'border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              Productos ({products.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'lines'
                    ? 'Buscar por código o nombre...'
                    : 'Buscar producto o línea...'
                }
                className="w-56 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-amber-500 focus:outline-none"
              />
            </div>

            {activeTab === 'lines' ? (
              <button
                type="button"
                onClick={openCreateLine}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-amber-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Nueva Línea
              </button>
            ) : (
              <button
                type="button"
                onClick={openCreateProduct}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-amber-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Nuevo Producto
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="max-h-[70vh] space-y-4 overflow-y-auto px-6 py-5">
        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {canDelete && confirmDeleteTarget && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-100">
            <div className="flex items-center gap-2">
              <Trash2 className="h-4 w-4 shrink-0 text-rose-400" />
              <span>
                ¿Eliminar{' '}
                {confirmDeleteTarget.type === 'line' ? 'la línea' : 'el producto'}{' '}
                <strong className="font-semibold text-white">
                  {confirmDeleteTarget.label}
                </strong>
                ? Esta acción no se puede deshacer.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmDeleteTarget(null)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
              >
                {submitting ? 'Eliminando...' : 'Confirmar eliminación'}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'lines' && lineFormOpen && (
          <form
            onSubmit={handleSaveLine}
            className="space-y-4 rounded-xl border border-amber-500/30 bg-[var(--surface-card)] p-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                {lineForm.id ? 'Editar línea de producción' : 'Nueva línea de producción'}
              </h3>
              <button
                type="button"
                onClick={() => setLineFormOpen(false)}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Cancelar
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Código de línea
                </label>
                <input
                  type="text"
                  required
                  value={lineForm.code}
                  onChange={(e) => setLineForm((prev) => ({ ...prev, code: e.target.value }))}
                  placeholder="Ej. 07, 18, fresh"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Nombre descriptivo
                </label>
                <input
                  type="text"
                  required
                  value={lineForm.name}
                  onChange={(e) => setLineForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Ej. Línea 07"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Prod. por hora (BPH default)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={lineForm.defaultBph}
                  onChange={(e) =>
                    setLineForm((prev) => ({ ...prev, defaultBph: e.target.value }))
                  }
                  placeholder="Ej. 12000"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-mono text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            {lineForm.id && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={lineForm.isActive}
                  onChange={(e) =>
                    setLineForm((prev) => ({ ...prev, isActive: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-amber-500 focus:ring-amber-500"
                />
                Línea activa (visible en filtros y captura de reportes)
              </label>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                {canDelete && lineForm.id && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      setConfirmDeleteTarget({
                        type: 'line',
                        id: lineForm.id!,
                        label: lineForm.name || lineForm.code,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar Línea
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setLineFormOpen(false)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-amber-400 disabled:opacity-50"
                >
                  {submitting ? 'Guardando...' : 'Guardar Línea'}
                </button>
              </div>
            </div>
          </form>
        )}

        {activeTab === 'products' && productFormOpen && (
          <form
            onSubmit={handleSaveProduct}
            className="space-y-4 rounded-xl border border-amber-500/30 bg-[var(--surface-card)] p-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                {productForm.id ? 'Editar producto' : 'Nuevo producto'}
              </h3>
              <button
                type="button"
                onClick={() => setProductFormOpen(false)}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Cancelar
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Nombre del producto
              </label>
              <input
                type="text"
                required
                value={productForm.name}
                onChange={(e) => setProductForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Ej. Agua Nevada 355 ML"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
                Líneas asociadas y producto por defecto
              </p>
              {lines.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No hay líneas registradas para asociar.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {lines.map((line) => {
                    const checked = productForm.lineIds.includes(line.id);
                    const isDefault = productForm.defaultLineIds.includes(line.id);
                    return (
                      <div
                        key={line.id}
                        className={`flex flex-col gap-2 rounded-lg border px-3 py-2 text-xs ${
                          checked
                            ? 'border-amber-500/40 bg-amber-500/10 text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <label className="flex cursor-pointer items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleProductLine(line.id)}
                              className="h-4 w-4 rounded border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-amber-500"
                            />
                            <span>
                              {line.name}{' '}
                              <span className="text-[11px] text-[var(--text-muted)]">({line.code})</span>
                            </span>
                          </label>

                          <button
                            type="button"
                            onClick={() => toggleDefaultLine(line.id)}
                            title="Marcar como producto por defecto de esta línea"
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] transition ${
                              isDefault
                                ? 'bg-amber-500/25 text-amber-200 border border-amber-500/40'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Star className="h-3 w-3" />
                            Default
                          </button>
                        </div>

                        {checked && (
                          <div className="flex items-center gap-2 pl-6">
                            <span className="text-[11px] text-[var(--text-muted)]">
                              BPH específico:
                            </span>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={productForm.targetBphByLineId[line.id] ?? ''}
                              onChange={(e) =>
                                setProductForm((prev) => ({
                                  ...prev,
                                  targetBphByLineId: {
                                    ...prev.targetBphByLineId,
                                    [line.id]: e.target.value,
                                  },
                                }))
                              }
                              placeholder={
                                line.defaultBph ? `Default: ${line.defaultBph}` : 'Ej. 12000'
                              }
                              className="w-32 rounded border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-1 font-mono text-[11px] text-white focus:border-amber-500 focus:outline-none"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {productForm.id && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={productForm.isActive}
                  onChange={(e) =>
                    setProductForm((prev) => ({ ...prev, isActive: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-amber-500"
                />
                Producto activo (visible en captura de reportes)
              </label>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                {canDelete && productForm.id && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      setConfirmDeleteTarget({
                        type: 'product',
                        id: productForm.id!,
                        label: productForm.name,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar Producto
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setProductFormOpen(false)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-amber-400 disabled:opacity-50"
                >
                  {submitting ? 'Guardando...' : 'Guardar Producto'}
                </button>
              </div>
            </div>
          </form>
        )}

        {loading ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            Cargando catálogo...
          </div>
        ) : activeTab === 'lines' ? (
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2.5">Código</th>
                  <th className="px-4 py-2.5">Nombre</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredLines.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[var(--text-muted)]">
                      No se encontraron líneas de producción.
                    </td>
                  </tr>
                ) : (
                  filteredLines.map((line) => (
                    <tr key={line.id} className="hover:bg-[var(--surface-hover)]">
                      <td className="px-4 py-2.5 font-mono text-amber-300">{line.code}</td>
                      <td className="px-4 py-2.5 font-medium text-white">{line.name}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            line.isActive
                              ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                              : 'border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                          }`}
                        >
                          {line.isActive ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditLine(line)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] hover:border-amber-500/40 hover:text-amber-200"
                          >
                            <Pencil className="h-3 w-3" />
                            Editar
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteTarget({
                                  type: 'line',
                                  id: line.id,
                                  label: line.name,
                                })
                              }
                              title={`Eliminar ${line.name}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-300 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3 w-3" />
                              Eliminar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2.5">Producto</th>
                  <th className="px-4 py-2.5">Líneas asociadas</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[var(--text-muted)]">
                      No se encontraron productos.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((product) => (
                    <tr key={product.id} className="hover:bg-[var(--surface-hover)]">
                      <td className="px-4 py-2.5 font-medium text-white">{product.name}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {product.lineIds.length === 0 ? (
                            <span className="text-[11px] text-[var(--text-muted)]">Sin líneas</span>
                          ) : (
                            product.lineIds.map((lid) => {
                              const line = lineById.get(lid);
                              const isDefault = product.defaultLineIds.includes(lid);
                              return (
                                <span
                                  key={lid}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] ${
                                    isDefault
                                      ? 'border border-amber-500/40 bg-amber-500/15 text-amber-200'
                                      : 'border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {line ? line.name : lid}
                                  {isDefault && <Star className="h-2.5 w-2.5" />}
                                </span>
                              );
                            })
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            product.isActive
                              ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                              : 'border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                          }`}
                        >
                          {product.isActive ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditProduct(product)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] hover:border-amber-500/40 hover:text-amber-200"
                          >
                            <Pencil className="h-3 w-3" />
                            Editar
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteTarget({
                                  type: 'product',
                                  id: product.id,
                                  label: product.name,
                                })
                              }
                              title={`Eliminar ${product.name}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-300 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3 w-3" />
                              Eliminar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </dialog>
  );
}
