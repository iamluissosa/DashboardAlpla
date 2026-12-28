import { useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Database, LogOut, Plus, RotateCcw, ShieldAlert, Trash2 } from 'lucide-react';
import { AppSidebar } from './components/AppSidebar';
import { AuditAndIngestPanel } from './components/AuditAndIngestPanel';
import { ComparisonModule } from './components/ComparisonModule';
import { ConfirmClearReportsModal, type DeleteScope } from './components/ConfirmClearReportsModal';
import { DowntimeCharts } from './components/DowntimeCharts';
import { EditReportModal } from './components/EditReportModal';
import { KpiCards } from './components/KpiCards';
import { LinesProductsModal } from './components/LinesProductsModal';
import { LoginScreen } from './components/LoginScreen';
import { MaintenanceLog } from './components/MaintenanceLog';
import { MobileStopCapture } from './components/MobileStopCapture';
import { MotorsCatalogModal } from './components/MotorsCatalogModal';
import { OperationalAlertsBanner } from './components/OperationalAlertsBanner';
import { OperatorsTable } from './components/OperatorsTable';
import { ProductionStopsTable } from './components/ProductionStopsTable';
import { ReportImporterModal } from './components/ReportImporterModal';
import { UserManagementModal } from './components/UserManagementModal';
import {
  WorkOrdersPanel,
  type StopToWorkOrderDraft,
} from './components/WorkOrdersPanel';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  deleteReportsByIds,
  fetchCatalogs,
  fetchOperators,
  fetchReports,
  resetLocalDemoData,
  saveParsedDrafts,
  updateDailyReport,
  updateReportHandover,
} from './services/reportsService';
import { fetchCurrentUserProfile, setActiveDemoUserId } from './services/usersService';
import type {
  DailyReport,
  HandoverStatus,
  MotorMetric,
  OperatorProfile,
  ParsedReportDraft,
  ProductCatalogItem,
  ProductionLine,
} from './types/alpla';
import type { AppUser } from './types/users';
import {
  buildDateFilterOptions,
  matchesDateFilter,
  type DateFilterMode,
} from './utils/dateFilters';
import {
  formatModuleHash,
  getVisibleNavModules,
  parseModuleFromHash,
  type AppModuleId,
} from './utils/navigation';
import { getAccessSummaryLabel, hasUserPermission } from './utils/userPermissions';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(isSupabaseConfigured);
  const [demoAuthorized, setDemoAuthorized] = useState<boolean>(false);
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [operators, setOperators] = useState<OperatorProfile[]>([]);
  const [lines, setLines] = useState<ProductionLine[]>([]);
  const [products, setProducts] = useState<ProductCatalogItem[]>([]);
  const [source, setSource] = useState<'supabase' | 'local'>('local');
  const [selectedLine, setSelectedLine] = useState<string>('all');
  const [dateMode, setDateMode] = useState<DateFilterMode>('all');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');
  const [importerOpen, setImporterOpen] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [usersModalOpen, setUsersModalOpen] = useState(false);
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [activeModule, setActiveModule] = useState<AppModuleId>(() =>
    typeof window !== 'undefined' ? parseModuleFromHash(window.location.hash) : 'resumen',
  );
  const [draftWorkOrder, setDraftWorkOrder] = useState<StopToWorkOrderDraft | null>(null);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [needsSqlSetup, setNeedsSqlSetup] = useState(false);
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
        setCurrentUser(null);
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
      const [reportsRes, operatorsRes, catalogsRes, userRes] = await Promise.all([
        fetchReports(),
        fetchOperators(),
        fetchCatalogs(),
        fetchCurrentUserProfile(session?.user ?? null),
      ]);
      if (cancelled) return;
      setReports(reportsRes.reports);
      setOperators(operatorsRes.operators);
      setLines(catalogsRes.lines);
      setProducts(catalogsRes.products);
      setSource(reportsRes.source);
      setCurrentUser(userRes.profile);
      setNeedsSqlSetup(userRes.needsSqlSetup);
      if (reportsRes.error) setBannerError(reportsRes.error);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthorized, session?.user?.id]);

  const canView = hasUserPermission(currentUser, 'canView');
  const canUpload = hasUserPermission(currentUser, 'canUpload');
  const canEdit = hasUserPermission(currentUser, 'canEdit');
  const canDelete = hasUserPermission(currentUser, 'canDelete');
  const isAdmin = hasUserPermission(currentUser, 'isAdmin');
  const visibleModules = useMemo(
    () => getVisibleNavModules(currentUser),
    [currentUser],
  );

  useEffect(() => {
    const onHashChange = () => {
      setActiveModule(parseModuleFromHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSelectModule = (nextModule: AppModuleId) => {
    setActiveModule(nextModule);
    const nextHash = formatModuleHash(nextModule);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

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

  const handleUpdateHandover = async (
    reportId: string,
    status: HandoverStatus,
    notes?: string,
  ) => {
    const updated = await updateReportHandover(
      reportId,
      status,
      currentUser?.fullName ?? 'Supervisor',
      notes,
    );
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
      setCurrentUser(null);
    }
  };

  const handleSwitchDemoUser = (userId: string) => {
    const nextUser = setActiveDemoUserId(userId);
    setCurrentUser(nextUser);
    setUsersModalOpen(false);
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

  if (!loading && currentUser && (!currentUser.isActive || !canView)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 text-center text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-slate-900/90 p-8 shadow-2xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/15 text-rose-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-white">Acceso restringido</h1>
          <p className="mt-2 text-xs text-slate-400">
            {!currentUser.isActive
              ? 'Tu cuenta ha sido suspendida por un administrador.'
              : 'Tu usuario no tiene permisos de visualización asignados.'}
          </p>
          <div className="mt-6 flex flex-col gap-2">
            {source === 'local' && (
              <button
                type="button"
                onClick={() => handleSwitchDemoUser('demo-admin-1')}
                className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                Volver a Administrador Demo
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeModuleMeta =
    visibleModules.find((m) => m.id === activeModule) ?? visibleModules[0];

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100 lg:flex-row">
      <AppSidebar
        modules={visibleModules}
        activeModule={activeModule}
        onSelectModule={handleSelectModule}
        canEdit={canEdit}
        isAdmin={isAdmin}
        onOpenCatalogs={() => setCatalogModalOpen(true)}
        onOpenUsers={() => setUsersModalOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                  {activeModuleMeta?.label ?? 'Alpla · Control Operativo'}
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
                {activeModuleMeta?.description ??
                  'Monitoreo diario de líneas de envasado, paradas de motores y mantenimiento'}
              </p>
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
              {lines.map((line) => (
                <option key={line.id} value={line.code}>
                  {line.name}
                </option>
              ))}
            </select>

            {source === 'local' && canUpload && (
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

            {canDelete && (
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
            )}

            {canUpload && (
              <button
                type="button"
                onClick={() => setImporterOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-sky-400"
              >
                <Plus className="h-4 w-4" />
                Importar Reporte
              </button>
            )}

            {source === 'local' && !isAdmin && (
              <button
                type="button"
                onClick={() => handleSwitchDemoUser('demo-admin-1')}
                title="Volver al perfil Administrador Demo"
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20"
              >
                Modo Admin Demo
              </button>
            )}

            {currentUser && (
              <span
                title={`${currentUser.fullName} (${currentUser.email})`}
                className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-[11px] text-slate-300 sm:inline-flex"
              >
                <span className="font-medium text-white">{currentUser.fullName}</span>
                <span className="text-slate-500">·</span>
                <span className="text-sky-300">{getAccessSummaryLabel(currentUser)}</span>
              </span>
            )}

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

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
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
              {activeModule === 'resumen' && (
                <>
                  <OperationalAlertsBanner
                    reports={filteredReports}
                    motorMetrics={motorMetrics}
                    onNavigateModule={handleSelectModule}
                  />
                  <KpiCards reports={filteredReports} topMotor={motorMetrics[0] ?? null} />
                  <DowntimeCharts
                    reports={filteredReports}
                    motorMetrics={motorMetrics}
                    operators={operators}
                  />
                </>
              )}

              {activeModule === 'comparativas' && (
                <ComparisonModule reports={reports} />
              )}

              {activeModule === 'operacion' && (
                <ProductionStopsTable
                  reports={filteredReports}
                  onEditReport={
                    canEdit
                      ? (reportId, itemId) => setEditingTarget({ reportId, itemId })
                      : undefined
                  }
                  onUpdateHandover={canEdit ? handleUpdateHandover : undefined}
                  onCreateWorkOrder={
                    canEdit || canUpload
                      ? (draft) => {
                          setDraftWorkOrder(draft);
                          handleSelectModule('mantenimiento');
                        }
                      : undefined
                  }
                />
              )}

              {activeModule === 'captura' && canUpload && (
                <MobileStopCapture
                  operators={operators}
                  linesCatalog={lines}
                  productsCatalog={products}
                  currentUserName={currentUser?.fullName}
                  onSaveDrafts={handleSaveDrafts}
                  onNavigateToLog={() => handleSelectModule('operacion')}
                />
              )}

              {activeModule === 'mantenimiento' && (
                <>
                  <WorkOrdersPanel
                    lines={lines}
                    operators={operators}
                    canEdit={canEdit}
                    canDelete={canDelete}
                    draftFromStop={draftWorkOrder}
                    onClearDraftFromStop={() => setDraftWorkOrder(null)}
                  />
                  <MaintenanceLog
                    reports={filteredReports}
                    onEditReport={
                      canEdit
                        ? (reportId, itemId) => setEditingTarget({ reportId, itemId })
                        : undefined
                    }
                  />
                </>
              )}

              {activeModule === 'motores' && (
                <MotorsCatalogModal
                  open
                  inline
                  source={source}
                  lines={lines}
                  motorMetrics={motorMetrics}
                  canEdit={canEdit}
                  canDelete={canDelete}
                  onClose={() => handleSelectModule('resumen')}
                />
              )}

              {activeModule === 'personal' && (
                <OperatorsTable
                  operators={operators}
                  canEdit={canEdit}
                  onOperatorsUpdated={(nextOperators) => setOperators(nextOperators)}
                />
              )}

              {activeModule === 'auditoria' && (
                <AuditAndIngestPanel
                  isAdmin={isAdmin}
                  canUpload={canUpload}
                  reviewerName={currentUser?.fullName ?? 'Supervisor'}
                  onApproveDrafts={handleSaveDrafts}
                />
              )}
            </>
          )}
        </main>
      </div>

      {canUpload && (
        <ReportImporterModal
          open={importerOpen}
          operators={operators}
          lines={lines}
          products={products}
          onClose={() => setImporterOpen(false)}
          onSave={handleSaveDrafts}
        />
      )}

      {canDelete && (
        <ConfirmClearReportsModal
          open={clearModalOpen}
          reports={reports}
          source={source}
          initialScope={initialDeleteScope}
          initialPeriod={effectivePeriod !== 'all' ? effectivePeriod : undefined}
          onClose={() => setClearModalOpen(false)}
          onConfirmDelete={handleDeleteReports}
        />
      )}

      {canEdit && (
        <LinesProductsModal
          open={catalogModalOpen}
          source={source}
          canDelete={canDelete}
          onClose={() => setCatalogModalOpen(false)}
          onCatalogsUpdated={(nextLines, nextProducts) => {
            setLines(nextLines);
            setProducts(nextProducts);
          }}
        />
      )}

      {canEdit && (
        <EditReportModal
          report={editingReport}
          focusItemId={editingTarget?.itemId}
          onClose={() => setEditingTarget(null)}
          onSave={handleUpdateReport}
        />
      )}

      {isAdmin && currentUser && (
        <UserManagementModal
          open={usersModalOpen}
          source={source}
          currentUser={currentUser}
          needsSqlSetup={needsSqlSetup}
          onClose={() => setUsersModalOpen(false)}
          onCurrentUserUpdated={(updated) => setCurrentUser(updated)}
          onSwitchDemoUser={source === 'local' ? handleSwitchDemoUser : undefined}
        />
      )}
    </div>
  );
}

export default App;
