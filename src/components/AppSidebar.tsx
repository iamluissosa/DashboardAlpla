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
        className="app-header sticky top-0 z-20 flex items-center gap-1.5 overflow-x-auto px-4 py-2.5 lg:hidden"
      >
        {modules.map((item) => {
          const Icon = MODULE_ICONS[item.id];
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectModule(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                isActive
                  ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.shortLabel}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="app-control ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
        >
          {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </nav>

      {/* Sidebar lateral en escritorio */}
      <aside
        aria-label="Navegación principal"
        className={`app-sidebar sticky top-0 hidden h-dvh shrink-0 flex-col justify-between border-r transition-[width] duration-200 lg:flex ${
          collapsed ? 'w-[76px] p-3' : 'w-64 p-4'
        }`}
      >
        <div className="space-y-6">
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1'}`}>
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-sm">
                <Factory className="h-4.5 w-4.5" />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold tracking-tight text-[var(--text-primary)]">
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
                className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              title="Expandir menú"
              aria-label="Expandir menú lateral"
              className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          <div className="space-y-1">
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
                  className={`group relative flex w-full items-center rounded-xl text-left text-[13px] font-medium transition ${
                    collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2.5'
                  } ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-[var(--accent)]"
                    />
                  )}
                  <Icon
                    className={`h-4 w-4 shrink-0 transition ${
                      isActive
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>

          {(canEdit || isAdmin) && (
            <div className="space-y-1 border-t border-[var(--border-subtle)] pt-4">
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
                  className={`flex w-full items-center rounded-xl text-left text-[13px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] ${
                    collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2'
                  }`}
                >
                  <Layers className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">Líneas y Productos</span>}
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  title={collapsed ? 'Administrar Usuarios' : undefined}
                  onClick={onOpenUsers}
                  className={`flex w-full items-center rounded-xl text-left text-[13px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] ${
                    collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2'
                  }`}
                >
                  <Users className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">Usuarios</span>}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className={`app-control flex w-full items-center rounded-xl text-xs font-medium ${
              collapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2'
            }`}
          >
            {!collapsed && (
              <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                {theme === 'dark' ? (
                  <>
                    <Moon className="h-3.5 w-3.5 text-[var(--accent)]" />
                    Modo oscuro
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-500" />
                    Modo claro
                  </>
                )}
              </span>
            )}
            {collapsed ? (
              theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[var(--accent)]" />
              ) : (
                <Moon className="h-4 w-4 text-[var(--accent)]" />
              )
            ) : (
              <span className="text-[11px] font-medium text-[var(--accent)]">Cambiar</span>
            )}
          </button>

          {!collapsed && (
            <div className="flex items-center justify-between rounded-xl bg-[var(--surface-muted)] px-3 py-2.5 text-[11px]">
              <span className="flex items-center gap-2 font-medium text-[var(--text-secondary)]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    source === 'supabase' ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {source === 'supabase' ? 'Conectado en vivo' : 'Modo demo local'}
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">v1.0</span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
