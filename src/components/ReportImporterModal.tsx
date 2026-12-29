import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardList, FileText, Sparkles, X } from 'lucide-react';
import type {
  OperatorProfile,
  ParsedReportDraft,
  ProductCatalogItem,
  ProductionLine,
} from '../types/alpla';
import { parseDailyReportsText } from '../utils/reportParser';
import { StructuredReportForm } from './StructuredReportForm';

type ImportMode = 'free-text' | 'structured';

interface ReportImporterModalProps {
  open: boolean;
  operators: OperatorProfile[];
  lines: ProductionLine[];
  products: ProductCatalogItem[];
  onClose: () => void;
  onSave: (drafts: ParsedReportDraft[]) => Promise<void>;
}

const EXAMPLE_TEXT = `Buenos días producción 25/11/26

línea 08 Coca-Cola 2 lts
parada motores 4,10
tiempo 08 minutos

línea 07 agua nevada 355 ML
sin reporte

operador César Linares`;

export function ReportImporterModal({
  open,
  operators,
  lines,
  products,
  onClose,
  onSave,
}: ReportImporterModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<ImportMode>('free-text');
  const [rawText, setRawText] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const drafts = useMemo(() => parseDailyReportsText(rawText), [rawText]);

  const handleConfirmSave = async () => {
    if (drafts.length === 0) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave(drafts);
      setRawText('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar el reporte');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStructured = async (structuredDrafts: ParsedReportDraft[]) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave(structuredDrafts);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      className="m-auto w-full max-w-4xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-[var(--surface-subtle)]"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-[var(--accent-soft)] p-2 text-[var(--accent)]">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-base font-semibold text-white">
              Cargar Reporte Operativo Diario
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Elige entre importar texto libre o cargar paradas y mantenimientos de forma guiada
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar modal"
          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Selector de modo */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-6 py-3">
        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('free-text');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              mode === 'free-text'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Texto Libre (WhatsApp / Correo)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('structured');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              mode === 'structured'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Formulario Guiado (Paradas y Mantenimiento)
          </button>
        </div>
      </div>

      {mode === 'structured' ? (
        <div className="p-6">
          <StructuredReportForm
            operators={operators}
            linesCatalog={lines}
            productsCatalog={products}
            saving={saving}
            onCancel={onClose}
            onSubmit={handleSaveStructured}
          />
        </div>
      ) : (
        <>
          <div className="space-y-4 p-6">
        <div className="flex items-center justify-between">
          <label htmlFor="raw-report-input" className="text-xs font-medium text-[var(--text-secondary)]">
            Contenido del reporte
          </label>
          <button
            type="button"
            onClick={() => setRawText(EXAMPLE_TEXT)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:text-[var(--accent)]"
          >
            <FileText className="h-3.5 w-3.5" />
            Cargar plantilla de ejemplo
          </button>
        </div>

        <textarea
          id="raw-report-input"
          rows={7}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Pega aquí tu reporte diario (ej: Buenos días producción 24/11/26...)"
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 font-mono text-xs text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none"
        />

        {/* Vista previa en vivo del parser */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Vista Previa Estructurada ({drafts.length}{' '}
            {drafts.length === 1 ? 'bloque detectado' : 'bloques detectados'})
          </div>

          {drafts.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Escribe o pega un reporte arriba para detectar automáticamente fechas, turnos,
              líneas, motores y tiempos de parada.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5 max-h-52 overflow-y-auto">
              {drafts.map((d, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-white">
                      {d.reportType === 'produccion' ? 'Producción' : 'Mantenimiento'} · Turno{' '}
                      {d.shift}
                    </span>
                    <span className="font-mono text-[var(--text-muted)]">
                      {d.reportDate} · {d.operatorName}
                    </span>
                  </div>

                  {d.stops.length > 0 && (
                    <ul className="mt-2 space-y-1 text-[var(--text-secondary)]">
                      {d.stops.map((s, j) => (
                        <li key={j}>
                          • <strong>{s.lineName}</strong> ({s.productName}):{' '}
                          {s.hasStop
                            ? s.motors.length > 0
                              ? `Parada motores [${s.motors.join(', ')}] — ${s.downtimeMinutes} min`
                              : `Parada reportada — ${s.downtimeMinutes} min`
                            : 'Sin reporte'}
                        </li>
                      ))}
                    </ul>
                  )}

                  {d.activities.length > 0 && (
                    <ul className="mt-2 space-y-1 text-[var(--text-secondary)]">
                      {d.activities.map((a, j) => (
                        <li key={j}>
                          • [{a.category}] {a.description}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {errorMsg && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
            {errorMsg}
          </p>
        )}
      </div>

          <div className="flex items-center justify-end gap-3 border-t border-[var(--border-subtle)] px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={drafts.length === 0 || saving}
              onClick={handleConfirmSave}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? 'Guardando...' : `Guardar ${drafts.length || ''} reporte(s)`}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
