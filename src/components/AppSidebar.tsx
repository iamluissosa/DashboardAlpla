import { useState } from 'react';
import {
  Activity,
  Cpu,
  Factory,
  GitCompareArrows,
  Layers,
  LayoutDashboard,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Smartphone,
  Sun,
  Target,
  Users,
  Wrench,
} from 'lucide-react';
import type { AppModuleId, NavModuleItem } from '../utils/navigation';
import type { ThemeMode } from '../utils/theme';

interface AppSidebarProps {
  modules: NavModuleItem[];
  activeModule: AppModuleId;
  onSelectModule: (moduleId: AppModuleId) => void;
  canEdit: boolean;
  isAdmin: boolean;
  onOpenCatalogs: () => void;
  onOpenUsers: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  source: 'supabase' | 'local';
}

const MODULE_ICONS: Record<AppModuleId, typeof LayoutDashboard> = {
  resumen: LayoutDashboard,
  comparativas: GitCompareArrows,
  kpis: Target,
  operacion: Activity,
  captura: Smartphone,
  mantenimiento: Wrench,
  motores: Cpu,
  personal: Users,
  auditoria: Shield,
};

export function AppSidebar({
  modules,
  activeModule,
  onSelectModule,
  canEdit,
  isAdmin,
  onOpenCatalogs,
  onOpenUsers,
  theme,
  onToggleTheme,
  source,
}: AppSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <>
      {/* Navegación móvil superior */}
      <nav
        aria-label="Navegación de módulos móvil"
        className="app-header sticky top-0 z-20 flex items-center gap-1 overflow-x-auto px-3 py-2 lg:hidden"
      >
        {modules.map((item) => {
          const Icon = MODULE_ICONS[item.id];
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectModule(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
              {item.shortLabel}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="app-control ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
        >
          {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </nav>

      {/* Sidebar lateral en escritorio */}
      <aside
        aria-label="Navegación principal"
        className={`app-sidebar sticky top-0 hidden h-dvh shrink-0 flex-col justify-between border-r transition-[width] duration-200 lg:flex ${
          collapsed ? 'w-[68px] px-2.5 py-4' : 'w-60 px-3 py-4'
        }`}
      >
        <div className="space-y-6">
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1.5'}`}>
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                <Factory className="h-4 w-4" strokeWidth={1.9} />
              </div>
              {!collapsed && (
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-[13px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                    Alpla Planta
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    Control Operativo
                  </p>
                </div>
              )}
            </div>
            {!collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                title="Contraer menú"
                aria-label="Contraer menú lateral"
                className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              title="Expandir menú"
              aria-label="Expandir menú lateral"
              className="mx-auto flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
          )}

          <div className="space-y-0.5">
            {!collapsed && (
              <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                Módulos
              </p>
            )}
            {modules.map((item) => {
              const Icon = MODULE_ICONS[item.id];
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={collapsed ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectModule(item.id)}
                  className={`group relative flex w-full items-center rounded-lg text-left text-[13px] font-medium transition-colors ${
                    collapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2'
                  } ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 bottom-1.5 left-0 w-[2.5px] rounded-r-full bg-[var(--accent)]"
                    />
                  )}
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isActive
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                    }`}
                    strokeWidth={1.75}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>

          {(canEdit || isAdmin) && (
            <div className="space-y-0.5 border-t border-[var(--border-subtle)] pt-4">
              {!collapsed && (
                <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                  Configuración
                </p>
              )}
              {canEdit && (
                <button
                  type="button"
                  title={collapsed ? 'Líneas y Productos' : undefined}
                  onClick={onOpenCatalogs}
                  className={`flex w-full items-center rounded-lg text-left text-[13px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] ${
                    collapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2'
                  }`}
                >
                  <Layers className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  {!collapsed && <span className="truncate">Líneas y Productos</span>}
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  title={collapsed ? 'Administrar Usuarios' : undefined}
                  onClick={onOpenUsers}
                  className={`flex w-full items-center rounded-lg text-left text-[13px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] ${
                    collapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2'
                  }`}
                >
                  <Users className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  {!collapsed && <span className="truncate">Usuarios</span>}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-3">
          {!collapsed ? (
            <div className="flex items-center justify-between rounded-lg bg-[var(--surface-muted)] px-2.5 py-2 text-[11px]">
              <span className="flex items-center gap-2 font-medium text-[var(--text-secondary)]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    source === 'supabase' ? 'bg-[var(--status-ok)]' : 'bg-[var(--status-warn)]'
                  }`}
                />
                {source === 'supabase' ? 'Conectado en vivo' : 'Modo demo local'}
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">v1.0</span>
            </div>
          ) : (
            <div
              title={source === 'supabase' ? 'Conectado en vivo' : 'Modo demo local'}
              className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--surface-muted)]"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  source === 'supabase' ? 'bg-[var(--status-ok)]' : 'bg-[var(--status-warn)]'
                }`}
              />
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
