import {
  Activity,
  Cpu,
  Factory,
  GitCompareArrows,
  Layers,
  LayoutDashboard,
  Shield,
  Smartphone,
  Users,
  Wrench,
} from 'lucide-react';
import type { AppModuleId, NavModuleItem } from '../utils/navigation';

interface AppSidebarProps {
  modules: NavModuleItem[];
  activeModule: AppModuleId;
  onSelectModule: (moduleId: AppModuleId) => void;
  canEdit: boolean;
  isAdmin: boolean;
  onOpenCatalogs: () => void;
  onOpenUsers: () => void;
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
}: AppSidebarProps) {
  return (
    <>
      {/* Navegación móvil superior */}
      <nav
        aria-label="Navegación de módulos móvil"
        className="flex gap-1.5 overflow-x-auto border-b border-slate-800 bg-slate-950/95 px-4 py-2.5 lg:hidden"
      >
        {modules.map((item) => {
          const Icon = MODULE_ICONS[item.id];
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectModule(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                isActive
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.shortLabel}
            </button>
          );
        })}
      </nav>

      {/* Sidebar lateral en escritorio */}
      <aside
        aria-label="Navegación principal"
        className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-800 bg-slate-950/80 p-4 lg:flex"
      >
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/15 text-sky-400">
              <Factory className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold tracking-wide text-white uppercase">
                Alpla Planta
              </p>
              <p className="text-[11px] text-slate-400">Control Operativo</p>
            </div>
          </div>

          <div className="space-y-1">
            <p className="px-2 pb-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
              Módulos Operativos
            </p>
            {modules.map((item) => {
              const Icon = MODULE_ICONS[item.id];
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectModule(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition ${
                    isActive
                      ? 'border border-sky-500/30 bg-sky-500/15 text-sky-200 shadow-sm'
                      : 'border border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-sky-400' : 'text-slate-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {(canEdit || isAdmin) && (
            <div className="space-y-1 border-t border-slate-800/80 pt-4">
              <p className="px-2 pb-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                Configuración
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={onOpenCatalogs}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-amber-200/90 transition hover:bg-amber-500/10"
                >
                  <Layers className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>Líneas y Productos</span>
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenUsers}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-violet-200/90 transition hover:bg-violet-500/10"
                >
                  <Users className="h-4 w-4 shrink-0 text-violet-400" />
                  <span>Administrar Usuarios</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-3 text-[11px] text-slate-400">
          <p className="font-medium text-slate-200">Arquitectura Modular</p>
          <p className="mt-0.5 text-[10px] text-slate-500">
            Fase 0 · Base para KPIs OEE, Órdenes de Trabajo y Predictivo de Motores.
          </p>
        </div>
      </aside>
    </>
  );
}
