import { useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Database, Factory, LogOut, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { ConfirmClearReportsModal, type DeleteScope } from './components/ConfirmClearReportsModal';
import { DowntimeCharts } from './components/DowntimeCharts';
import { EditReportModal } from './components/EditReportModal';
import { KpiCards } from './components/KpiCards';
import { LoginScreen } from './components/LoginScreen';
import { MaintenanceLog } from './components/MaintenanceLog';
import { OperatorsTable } from './components/OperatorsTable';
import { ProductionStopsTable } from './components/ProductionStopsTable';
import { ReportImporterModal } from './components/ReportImporterModal';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  deleteReportsByIds,
  fetchOperators,
  fetchReports,
  resetLocalDemoData,
  saveParsedDrafts,
  updateDailyReport,
} from './services/reportsService';
import type { DailyReport, MotorMetric, OperatorProfile, ParsedReportDraft } from './types/alpla';
import {
  buildDateFilterOptions,
  matchesDateFilter,
  type DateFilterMode,
} from './utils/dateFilters';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(isSupabaseConfigured);
  const [demoAuthorized, setDemoAuthorized] = useState<boolean>(false);
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [operators, setOperators] = useState<OperatorProfile[]>([]);
  const [source, setSource] = useState<'supabase' | 'local'>('local');
  const [selectedLine, setSelectedLine] = useState<string>('all');
  const [dateMode, setDateMode] = useState<DateFilterMode>('all');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');
  const [importerOpen, setImporterOpen] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<{
    reportId: string;
    itemId?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [bannerError, setBannerError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthChecking(false);
      return;
    }

    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session ?? null);
      setAuthChecking(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setReports([]);
        setOperators([]);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const isAuthorized = isSupabaseConfigured ? Boolean(session) : demoAuthorized;

  useEffect(() => {
    if (!isAuthorized) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      const [reportsRes, operatorsRes] = await Promise.all([
        fetchReports(),
        fetchOperators(),
      ]);
      if (cancelled) return;
      setReports(reportsRes.reports);
      setOperators(operatorsRes.operators);
      setSource(reportsRes.source);
      if (reportsRes.error) setBannerError(reportsRes.error);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthorized]);

  const rawDates = useMemo(
    () => Array.from(new Set(reports.map((r) => r.reportDate))),
    [reports],
  );

  const dateOptions = useMemo(() => {
    if (dateMode === 'all') return [];
    return buildDateFilterOptions(rawDates, dateMode);
  }, [rawDates, dateMode]);

  const effectivePeriod = useMemo(() => {
    if (dateMode === 'all') return 'all';
    if (dateOptions.some((o) => o.value === selectedPeriod)) return selectedPeriod;
    return dateOptions[0]?.value ?? 'all';
  }, [dateMode, dateOptions, selectedPeriod]);

  const filteredReports = useMemo(() => {
    return reports
      .filter((r) => matchesDateFilter(r.reportDate, dateMode, effectivePeriod))
      .map((r) => ({
        ...r,
        stops:
          selectedLine === 'all'
            ? r.stops
            : r.stops.filter((s) => s.lineCode === selectedLine),
        activities:
          selectedLine === 'all'
            ? r.activities
            : r.activities.filter((a) => a.lineCode === selectedLine),
      }));
  }, [reports, dateMode, effectivePeriod, selectedLine]);

  const motorMetrics = useMemo<MotorMetric[]>(() => {
    const map = new Map<string, MotorMetric>();
    for (const rep of filteredReports) {
      for (const stop of rep.stops) {
        if (!stop.hasStop) continue;
        for (const motor of stop.motors) {
          const key = `${stop.lineCode}-${motor}`;
          const prev = map.get(key) ?? {
            lineCode: stop.lineCode,
            lineName: stop.lineName,
            motorNumber: motor,
            stopCount: 0,
            totalMinutes: 0,
          };
          prev.stopCount += 1;
          prev.totalMinutes += stop.downtimeMinutes;
          map.set(key, prev);
        }
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.stopCount - a.stopCount || b.totalMinutes - a.totalMinutes,
    );
  }, [filteredReports]);

  const handleSaveDrafts = async (drafts: ParsedReportDraft[]) => {
    const updated = await saveParsedDrafts(drafts);
    setReports(updated);
  };

  const handleResetDemo = () => {
    const seeded = resetLocalDemoData();
    setReports(seeded);
    setDateMode('all');
    setSelectedPeriod('all');
    setSelectedLine('all');
  };

  const handleDeleteReports = async (reportIds: string[]) => {
    const updated = await deleteReportsByIds(reportIds);
    setReports(updated);
    if (updated.length === 0) {
      setDateMode('all');
      setSelectedPeriod('all');
      setSelectedLine('all');
    }
    setBannerError(null);
  };

  const handleUpdateReport = async (updatedReport: DailyReport) => {
    const updated = await updateDailyReport(updatedReport);
    setReports(updated);
    setBannerError(null);
  };

  const editingReport = useMemo(() => {
    if (!editingTarget) return null;
    return reports.find((r) => r.id === editingTarget.reportId) ?? null;
  }, [reports, editingTarget]);

  const initialDeleteScope: DeleteScope =
    dateMode === 'day' || dateMode === 'month' || dateMode === 'year' ? dateMode : 'day';

  const handleDateModeChange = (nextMode: DateFilterMode) => {
    setDateMode(nextMode);
    if (nextMode === 'all') {
      setSelectedPeriod('all');
      return;
    }
    const nextOptions = buildDateFilterOptions(rawDates, nextMode);
    setSelectedPeriod(nextOptions[0]?.value ?? 'all');
  };

  const handleSignOut = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    } else {
      setDemoAuthorized(false);
    }
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        Verificando sesión...
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <LoginScreen
        onDemoAccess={!isSupabaseConfigured ? () => setDemoAuthorized(true) : undefined}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/30">
              <Factory className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg font-bold tracking-tight text-white">
                  Alpla · Control Operativo
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    source === 'supabase'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  <Database className="h-3 w-3" />
                  {source === 'supabase' ? 'Supabase Live' : 'Modo Demo Local'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Monitoreo diario de líneas de envasado, paradas de motores y mantenimiento
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Tipo de filtro por fecha"
              value={dateMode}
              onChange={(e) => handleDateModeChange(e.target.value as DateFilterMode)}
              className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value="all">Todas las fechas</option>
              <option value="day">Por día</option>
              <option value="week">Por semana</option>
              <option value="month">Por mes</option>
              <option value="year">Por año</option>
            </select>

            {dateMode !== 'all' && (
              <select
                aria-label="Seleccionar período"
                value={effectivePeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                disabled={dateOptions.length === 0}
                className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none disabled:opacity-50"
              >
                {dateOptions.length === 0 ? (
                  <option value="all">Sin fechas</option>
                ) : (
                  dateOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))
                )}
              </select>
            )}

            <select
              aria-label="Filtrar por línea"
              value={selectedLine}
              onChange={(e) => setSelectedLine(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value="all">Todas las líneas</option>
              <option value="07">Línea 07 · Agua Nevada 355 ML</option>
              <option value="08">Línea 08 · Coca-Cola 2 Lts</option>
              <option value="17">Línea 17 · Coca-Cola 1 Lts</option>
              <option value="fresh">Línea Fresh · 500 ML</option>
            </select>

            {source === 'local' && (
              <button
                type="button"
                onClick={handleResetDemo}
                title="Restaurar datos base del 24/11/26"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restaurar
              </button>
            )}

            <button
              type="button"
              onClick={() => setClearModalOpen(true)}
              disabled={loading || reports.length === 0}
              title="Eliminar reportes por día, mes, año o todos"
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar Data
            </button>

            <button
              type="button"
              onClick={() => setImporterOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-sky-400"
            >
              <Plus className="h-4 w-4" />
              Importar Reporte
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              title={session?.user?.email ? `Cerrar sesión (${session.user.email})` : 'Cerrar sesión'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {bannerError && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            {bannerError}
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-400">
            Cargando información operativa de Alpla...
          </div>
        ) : (
          <>
            <KpiCards reports={filteredReports} topMotor={motorMetrics[0] ?? null} />
            <DowntimeCharts
              reports={filteredReports}
              motorMetrics={motorMetrics}
              operators={operators}
            />
            <ProductionStopsTable
              reports={filteredReports}
              onEditReport={(reportId, itemId) => setEditingTarget({ reportId, itemId })}
            />
            <MaintenanceLog
              reports={filteredReports}
              onEditReport={(reportId, itemId) => setEditingTarget({ reportId, itemId })}
            />
            <OperatorsTable operators={operators} />
          </>
        )}
      </main>

      <ReportImporterModal
        open={importerOpen}
        onClose={() => setImporterOpen(false)}
        onSave={handleSaveDrafts}
      />

      <ConfirmClearReportsModal
        open={clearModalOpen}
        reports={reports}
        source={source}
        initialScope={initialDeleteScope}
        initialPeriod={effectivePeriod !== 'all' ? effectivePeriod : undefined}
        onClose={() => setClearModalOpen(false)}
        onConfirmDelete={handleDeleteReports}
      />

      <EditReportModal
        report={editingReport}
        focusItemId={editingTarget?.itemId}
        onClose={() => setEditingTarget(null)}
        onSave={handleUpdateReport}
      />
    </div>
  );
}

export default App;
