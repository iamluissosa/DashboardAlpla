import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  History,
  Inbox,
  Plus,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  createIncomingDraft,
  fetchAuditLogs,
  fetchIncomingDrafts,
  updateIncomingDraftStatus,
} from '../services/auditService';
import type {
  AuditAction,
  AuditLogEntry,
  IncomingReportDraft,
  ParsedReportDraft,
} from '../types/alpla';
import { parseDailyReportsText } from '../utils/reportParser';

interface AuditAndIngestPanelProps {
  isAdmin: boolean;
  canUpload: boolean;
  reviewerName: string;
  onApproveDrafts: (drafts: ParsedReportDraft[]) => Promise<void>;
}

const ACTION_BADGE: Record<AuditAction, string> = {
  INSERT: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  UPDATE: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]',
  DELETE: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export function AuditAndIngestPanel({
  isAdmin,
  canUpload,
  reviewerName,
  onApproveDrafts,
}: AuditAndIngestPanelProps) {
  const [activeTab, setActiveTab] = useState<'ingest' | 'audit'>(isAdmin ? 'ingest' : 'ingest');
  const [drafts, setDrafts] = useState<IncomingReportDraft[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsSqlSetup, setNeedsSqlSetup] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [newSender, setNewSender] = useState('');
  const [newRawText, setNewRawText] = useState('');
  const [showNewDraft, setShowNewDraft] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tableFilter, setTableFilter] = useState<string>('all');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      const [draftsRes, logsRes] = await Promise.all([
        fetchIncomingDrafts(),
        isAdmin ? fetchAuditLogs(100) : Promise.resolve({ logs: [] }),
      ]);
      if (cancelled) return;
      setDrafts(draftsRes.drafts);
      setLogs(logsRes.logs);
      setNeedsSqlSetup(Boolean(draftsRes.needsSqlSetup || ('needsSqlSetup' in logsRes && logsRes.needsSqlSetup)));
      if (draftsRes.error) setErrorMsg(draftsRes.error);
      else if ('error' in logsRes && logsRes.error) setErrorMsg(logsRes.error);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const distinctTables = useMemo(
    () => Array.from(new Set(logs.map((l) => l.tableName))).sort(),
    [logs],
  );

  const filteredLogs = useMemo(() => {
    if (tableFilter === 'all') return logs;
    return logs.filter((l) => l.tableName === tableFilter);
  }, [logs, tableFilter]);

  const handleCreateDraft = async () => {
    if (!newRawText.trim()) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await createIncomingDraft(newRawText, newSender, 'whatsapp');
      setDrafts(updated);
      setNewRawText('');
      setNewSender('');
      setShowNewDraft(false);
      setSuccessMsg('Mensaje recibido en bandeja de validación.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al registrar borrador.');
    }
  };

  const handleApprove = async (item: IncomingReportDraft) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const parsed = parseDailyReportsText(item.rawText);
    if (parsed.length === 0) {
      setErrorMsg('No se pudo extraer ningún reporte válido de este texto.');
      return;
    }

    setBusyId(item.id);
    try {
      await onApproveDrafts(parsed);
      const updated = await updateIncomingDraftStatus(item.id, 'aprobado', reviewerName);
      setDrafts(updated);
      setSuccessMsg(
        `Borrador aprobado e importado (${parsed.length} reporte${parsed.length > 1 ? 's' : ''}).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al aprobar borrador.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDiscard = async (item: IncomingReportDraft) => {
    setErrorMsg(null);
    setBusyId(item.id);
    try {
      const updated = await updateIncomingDraftStatus(item.id, 'descartado', reviewerName);
      setDrafts(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al descartar borrador.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4">
      {needsSqlSetup && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          Ejecuta{' '}
          <code className="rounded bg-[var(--surface-card)] px-1.5 py-0.5 text-amber-100">
            supabase/migrations/20261216223000_fase4_audit_logs_and_ingest.sql
          </code>{' '}
          en Supabase para activar auditoría e ingesta en la nube.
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

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('ingest')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'ingest'
                  ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Inbox className="h-3.5 w-3.5" />
              Bandeja de Ingesta ({drafts.filter((d) => d.status === 'pendiente').length})
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === 'audit'
                    ? 'border border-violet-500/30 bg-violet-500/20 text-violet-300'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                Bitácora de Auditoría ({logs.length})
              </button>
            )}
          </div>

          {activeTab === 'ingest' && canUpload && (
            <button
              type="button"
              onClick={() => setShowNewDraft((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Simular Mensaje WhatsApp
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            Cargando trazabilidad e ingesta...
          </div>
        ) : activeTab === 'ingest' ? (
          <div className="mt-4 space-y-4">
            {showNewDraft && canUpload && (
              <div className="space-y-3 rounded-xl border border-[var(--accent-border)] bg-[var(--surface-subtle)] p-4">
                <input
                  type="text"
                  value={newSender}
                  onChange={(e) => setNewSender(e.target.value)}
                  placeholder="Remitente (ej: César Linares - Grupo C)"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-white"
                />
                <textarea
                  rows={5}
                  value={newRawText}
                  onChange={(e) => setNewRawText(e.target.value)}
                  placeholder="Pega aquí el mensaje recibido..."
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 font-mono text-xs text-white"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewDraft(false)}
                    className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateDraft}
                    className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-fg)]"
                  >
                    Enviar a Bandeja
                  </button>
                </div>
              </div>
            )}

            {drafts.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                No hay mensajes en la bandeja de ingesta.
              </p>
            ) : (
              <div className="space-y-3">
                {drafts.map((item) => {
                  const preview = parseDailyReportsText(item.rawText);
                  return (
                    <article
                      key={item.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] uppercase text-[var(--text-secondary)]">
                            {item.sourceChannel}
                          </span>
                          <span className="font-semibold text-white">
                            {item.senderName || 'Remitente no especificado'}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              item.status === 'aprobado'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : item.status === 'descartado'
                                  ? 'bg-[var(--surface-muted)] text-[var(--text-muted)]'
                                  : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {item.status}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {preview.length} reporte{preview.length === 1 ? '' : 's'} detectado
                            {preview.length === 1 ? '' : 's'}
                          </span>
                        </div>

                        {item.status === 'pendiente' && canUpload && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleApprove(item)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-emerald-400 disabled:opacity-50"
                            >
                              <FileCheck2 className="h-3.5 w-3.5" />
                              Aprobar e Importar
                            </button>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleDiscard(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Descartar
                            </button>
                          </div>
                        )}
                      </div>

                      <pre className="mt-2.5 max-h-36 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2.5 font-mono text-[11px] whitespace-pre-wrap text-[var(--text-secondary)]">
                        {item.rawText}
                      </pre>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <History className="h-4 w-4 text-violet-400" />
                <span>Registro inmutable de inserciones, ediciones y eliminaciones</span>
              </div>
              <select
                aria-label="Filtrar auditoría por tabla"
                value={tableFilter}
                onChange={(e) => setTableFilter(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="all">Todas las tablas</option>
                {distinctTables.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {filteredLogs.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                No hay eventos de auditoría registrados.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase text-[var(--text-muted)]">
                      <th className="py-2.5 pr-3">Fecha / Hora</th>
                      <th className="py-2.5 pr-3">Acción</th>
                      <th className="py-2.5 pr-3">Tabla</th>
                      <th className="py-2.5 pr-3">Usuario</th>
                      <th className="py-2.5">Registro ID</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[var(--surface-hover)]">
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--text-muted)]">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${ACTION_BADGE[log.action]}`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[var(--text-primary)]">{log.tableName}</td>
                        <td className="py-2.5 pr-3 text-[var(--text-secondary)]">
                          {log.performedByEmail || log.performedBy || 'Sistema'}
                        </td>
                        <td className="py-2.5 font-mono text-[11px] text-[var(--text-muted)]">
                          {log.recordId}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
