import { useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Database, LogOut, Moon, Plus, RotateCcw, ShieldAlert, Sun, Trash2 } from 'lucide-react';
import { AppSidebar } from './components/AppSidebar';
import { AuditAndIngestPanel } from './components/AuditAndIngestPanel';
import { ComparisonModule } from './components/ComparisonModule';
import { ConfirmClearReportsModal, type DeleteScope } from './components/ConfirmClearReportsModal';
import { DowntimeCharts } from './components/DowntimeCharts';
import { EditReportModal } from './components/EditReportModal';
import { KpiCards } from './components/KpiCards';
import { KpiConfigPanel } from './components/KpiConfigPanel';
import { LinesProductsModal } from './components/LinesProductsModal';
import { LoginScreen } from './components/LoginScreen';
import { MaintenanceLog } from './components/MaintenanceLog';
import { MobileStopCapture } from './components/MobileStopCapture';
import { MotorsCatalogModal } from './components/MotorsCatalogModal';
import { OperationalAlertsBanner } from './components/OperationalAlertsBanner';
import { OperatorsTable } from './components/OperatorsTable';
import { ProductionStopsTable } from './components/ProductionStopsTable';
import { ReportImporterModal } from './components/ReportImporterModal';
import { ShiftConfigPanel } from './components/ShiftConfigPanel';
import { UserManagementModal } from './components/UserManagementModal';
import {
  WorkOrdersPanel,
  type StopToWorkOrderDraft,
} from './components/WorkOrdersPanel';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { fetchConveyorRecipes } from './services/recipesService';
import { fetchKpiTargets } from './services/kpiTargetsService';
import { fetchShiftConfigs } from './services/shiftConfigsService';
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
  ConveyorRecipe,
  DailyReport,
  HandoverStatus,
  KpiTarget,
  MotorMetric,
  OperatorProfile,
  ParsedReportDraft,
  ProductCatalogItem,
  ProductionLine,
  ShiftConfig,
} from './types/alpla';
import { computeProductionLossSummary } from './utils/productionImpact';
import { DEFAULT_KPI_TARGETS } from './utils/kpiTargets';
import { buildShiftDurationMap, DEFAULT_SHIFT_CONFIGS } from './utils/shiftConfig';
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
import {
  applyTheme,
  getInitialTheme,
  toggleTheme,
  type ThemeMode,
} from './utils/theme';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(isSupabaseConfigured);
  const [demoAuthorized, setDemoAuthorized] = useState<boolean>(false);
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [operators, setOperators] = useState<OperatorProfile[]>([]);
  const [lines, setLines] = useState<ProductionLine[]>([]);
  const [products, setProducts] = useState<ProductCatalogItem[]>([]);
  const [recipes, setRecipes] = useState<ConveyorRecipe[]>([]);
  const [recipesNeedsSqlSetup, setRecipesNeedsSqlSetup] = useState(false);
  const [recipesLoadError, setRecipesLoadError] = useState<string | null>(null);
  const [shiftConfigs, setShiftConfigs] = useState<ShiftConfig[]>(DEFAULT_SHIFT_CONFIGS);
  const [shiftConfigsNeedsSqlSetup, setShiftConfigsNeedsSqlSetup] = useState(false);
  const [shiftConfigsLoadError, setShiftConfigsLoadError] = useState<string | null>(null);
  const [kpiTargets, setKpiTargets] = useState<KpiTarget[]>(DEFAULT_KPI_TARGETS);
  const [kpiTargetsNeedsSqlSetup, setKpiTargetsNeedsSqlSetup] = useState(false);
  const [kpiTargetsLoadError, setKpiTargetsLoadError] = useState<string | null>(null);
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
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => toggleTheme(prev));
  };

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
      const [reportsRes, operatorsRes, catalogsRes, userRes, shiftConfigsRes, kpiTargetsRes] = await Promise.all([
        fetchReports(),
        fetchOperators(),
        fetchCatalogs(),
        fetchCurrentUserProfile(session?.user ?? null),
        fetchShiftConfigs(),
        fetchKpiTargets(),
      ]);
      if (cancelled) return;
      setReports(reportsRes.reports);
      setOperators(operatorsRes.operators);
      setLines(catalogsRes.lines);
      setProducts(catalogsRes.products);
      setSource(reportsRes.source);
      setCurrentUser(userRes.profile);
      setNeedsSqlSetup(userRes.needsSqlSetup);
      setShiftConfigs(shiftConfigsRes.configs);
      setShiftConfigsNeedsSqlSetup(Boolean(shiftConfigsRes.needsSqlSetup));
      setShiftConfigsLoadError(shiftConfigsRes.error ?? null);
      setKpiTargets(kpiTargetsRes.targets);
      setKpiTargetsNeedsSqlSetup(Boolean(kpiTargetsRes.needsSqlSetup));
      setKpiTargetsLoadError(kpiTargetsRes.error ?? null);
      if (reportsRes.error) setBannerError(reportsRes.error);
      const recipesRes = await fetchConveyorRecipes(catalogsRes.lines, catalogsRes.products);
      if (!cancelled) {
        setRecipes(recipesRes.recipes);
        setRecipesNeedsSqlSetup(Boolean(recipesRes.needsSqlSetup));
        setRecipesLoadError(recipesRes.error ?? null);
      }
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

  const shiftDurationMap = useMemo(
    () => buildShiftDurationMap(shiftConfigs),
    [shiftConfigs],
  );

  const productionLoss = useMemo(
    () =>
      computeProductionLossSummary({
        reports: filteredReports,
        lines,
        products,
        recipes,
        shiftDurationMap,
      }),
    [filteredReports, lines, products, recipes, shiftDurationMap],
  );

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
      <div className="flex min-h-dvh items-center justify-center text-sm text-[var(--text-muted)]">
        <div className="flex items-center gap-3">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--accent)]" />
          Verificando sesión...
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <LoginScreen
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onDemoAccess={!isSupabaseConfigured ? () => setDemoAuthorized(true) : undefined}
      />
    );
  }

  if (!loading && currentUser && (!currentUser.isActive || !canView)) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
        <div className="app-card w-full max-w-md rounded-3xl border border-rose-500/30 p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/15 text-rose-500">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">Acceso restringido</h1>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            {!currentUser.isActive
              ? 'Tu cuenta ha sido suspendida por un administrador.'
              : 'Tu usuario no tiene permisos de visualización asignados.'}
          </p>
          <div className="mt-6 flex flex-col gap-2">
            {source === 'local' && (
              <button
                type="button"
                onClick={() => handleSwitchDemoUser('demo-admin-1')}
                className="app-btn-primary rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                Volver a Administrador Demo
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="app-control rounded-xl px-4 py-2.5 text-xs font-medium"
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
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <AppSidebar
        modules={visibleModules}
        activeModule={activeModule}
        onSelectModule={handleSelectModule}
        canEdit={canEdit}
        isAdmin={isAdmin}
        onOpenCatalogs={() => setCatalogModalOpen(true)}
        onOpenUsers={() => setUsersModalOpen(true)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        source={source}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="app-header sticky top-0 z-20">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="truncate text-[17px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] sm:text-lg">
                  {activeModuleMeta?.label ?? 'Alpla Planta'}
                </h1>
                <span
                  className={`hidden items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium sm:inline-flex ${
                    source === 'supabase'
                      ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-soft)] text-[var(--status-ok)]'
                      : 'border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] text-[var(--status-warn)]'
                  }`}
                >
                  <Database className="h-3 w-3" />
                  {source === 'supabase' ? 'En vivo' : 'Demo local'}
                </span>
              </div>
              <p className="hidden truncate text-xs text-[var(--text-muted)] sm:block">
                {activeModuleMeta?.description ??
                  'Monitoreo diario de líneas de envasado, paradas de motores y mantenimiento'}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {canUpload && (
                <button
                  type="button"
                  onClick={() => setImporterOpen(true)}
                  className="app-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Importar</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleTheme}
                title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                className="app-control hidden h-8 w-8 items-center justify-center rounded-lg lg:inline-flex"
              >
                {theme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                )}
              </button>

              {currentUser && (
                <div
                  title={`${currentUser.fullName} (${currentUser.email})`}
                  className="hidden items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-1 text-xs md:inline-flex"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[10px] font-semibold text-[var(--accent)]">
                    {currentUser.fullName.charAt(0).toUpperCase()}
                  </span>
                  <div className="leading-none">
                    <span className="block font-medium text-[var(--text-primary)]">
                      {currentUser.fullName}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-[var(--text-muted)]">
                      {getAccessSummaryLabel(currentUser)}
                    </span>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleSignOut}
                title={session?.user?.email ? `Cerrar sesión (${session.user.email})` : 'Cerrar sesión'}
                className="app-control inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[var(--text-secondary)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Salir</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-5 sm:px-6 lg:px-8">
          {/* Barra contextual de filtros (no ocupa header sticky al hacer scroll) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Tipo de filtro por fecha"
                value={dateMode}
                onChange={(e) => handleDateModeChange(e.target.value as DateFilterMode)}
                className="app-control rounded-lg px-2.5 py-1.5 text-xs font-medium"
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
                  className="app-control rounded-lg px-2.5 py-1.5 text-xs font-medium disabled:opacity-50"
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
                className="app-control rounded-lg px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="all">Todas las líneas</option>
                {lines.map((line) => (
                  <option key={line.id} value={line.code}>
                    {line.name}
                  </option>
                ))}
              </select>

              {(dateMode !== 'all' || selectedLine !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setDateMode('all');
                    setSelectedPeriod('all');
                    setSelectedLine('all');
                  }}
                  className="rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)]"
                >
                  Limpiar filtros
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {source === 'local' && !isAdmin && (
                <button
                  type="button"
                  onClick={() => handleSwitchDemoUser('demo-admin-1')}
                  title="Volver al perfil Administrador Demo"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] transition hover:brightness-110"
                >
                  Modo Admin Demo
                </button>
              )}

              {source === 'local' && canUpload && (
                <button
                  type="button"
                  onClick={handleResetDemo}
                  title="Restaurar datos base del 24/11/26"
                  className="app-control inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--status-danger)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar datos
                </button>
              )}
            </div>
          </div>

          {bannerError && (
            <div className="rounded-xl border border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] px-4 py-3 text-xs font-medium text-[var(--status-warn)]">
              {bannerError}
            </div>
          )}

          {loading ? (
            <div className="space-y-5" aria-busy="true" aria-label="Cargando dashboard">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="app-skeleton h-48 rounded-2xl lg:col-span-4" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
                  <div className="app-skeleton h-[90px] rounded-2xl" />
                  <div className="app-skeleton h-[90px] rounded-2xl" />
                  <div className="app-skeleton h-[90px] rounded-2xl" />
                  <div className="app-skeleton h-[90px] rounded-2xl" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="app-skeleton h-64 rounded-2xl" />
                <div className="app-skeleton h-64 rounded-2xl" />
              </div>
            </div>
          ) : (
            <div key={activeModule} className="app-enter space-y-5">
              {activeModule === 'resumen' && (
                <>
                  <OperationalAlertsBanner
                    reports={filteredReports}
                    motorMetrics={motorMetrics}
                    onNavigateModule={handleSelectModule}
                  />
                  <KpiCards
                    reports={filteredReports}
                    topMotor={motorMetrics[0] ?? null}
                    productionLoss={productionLoss}
                    shiftDurationMap={shiftDurationMap}
                  />
                  <DowntimeCharts
                    reports={filteredReports}
                    motorMetrics={motorMetrics}
                    operators={operators}
                  />
                </>
              )}

              {activeModule === 'comparativas' && (
                <ComparisonModule
                  reports={reports}
                  shiftDurationMap={shiftDurationMap}
                  kpiTargets={kpiTargets}
                />
              )}

              {activeModule === 'kpis' && (
                <KpiConfigPanel
                  targets={kpiTargets}
                  lines={lines}
                  canEdit={canEdit}
                  canDelete={canDelete}
                  needsSqlSetup={kpiTargetsNeedsSqlSetup}
                  loadError={kpiTargetsLoadError}
                  onTargetsUpdated={(nextTargets) => {
                    setKpiTargets(nextTargets);
                    setKpiTargetsNeedsSqlSetup(false);
                    setKpiTargetsLoadError(null);
                  }}
                />
              )}

              {activeModule === 'operacion' && (
                <ProductionStopsTable
                  reports={filteredReports}
                  lines={lines}
                  products={products}
                  recipes={recipes}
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
                  products={products}
                  recipes={recipes}
                  recipesNeedsSqlSetup={recipesNeedsSqlSetup}
                  recipesLoadError={recipesLoadError}
                  motorMetrics={motorMetrics}
                  canEdit={canEdit}
                  canDelete={canDelete}
                  onRecipesUpdated={(nextRecipes) => setRecipes(nextRecipes)}
                  onClose={() => handleSelectModule('resumen')}
                />
              )}

              {activeModule === 'personal' && (
                <div className="space-y-5">
                  <ShiftConfigPanel
                    configs={shiftConfigs}
                    canEdit={canEdit}
                    needsSqlSetup={shiftConfigsNeedsSqlSetup}
                    loadError={shiftConfigsLoadError}
                    onConfigsUpdated={(nextConfigs) => {
                      setShiftConfigs(nextConfigs);
                      setShiftConfigsNeedsSqlSetup(false);
                      setShiftConfigsLoadError(null);
                    }}
                  />
                  <OperatorsTable
                    operators={operators}
                    canEdit={canEdit}
                    onOperatorsUpdated={(nextOperators) => setOperators(nextOperators)}
                  />
                </div>
              )}

              {activeModule === 'auditoria' && (
                <AuditAndIngestPanel
                  isAdmin={isAdmin}
                  canUpload={canUpload}
                  reviewerName={currentUser?.fullName ?? 'Supervisor'}
                  onApproveDrafts={handleSaveDrafts}
                />
              )}
            </div>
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
