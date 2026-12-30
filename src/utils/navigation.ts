import type { UserPermissions } from '../types/users';

export type AppModuleId =
  | 'resumen'
  | 'comparativas'
  | 'kpis'
  | 'operacion'
  | 'captura'
  | 'mantenimiento'
  | 'motores'
  | 'personal'
  | 'auditoria';

export interface NavModuleItem {
  id: AppModuleId;
  label: string;
  shortLabel: string;
  description: string;
  requiredPermission?: keyof UserPermissions;
}

export const APP_NAV_MODULES: NavModuleItem[] = [
  {
    id: 'resumen',
    label: 'Resumen Ejecutivo',
    shortLabel: 'Resumen',
    description: 'KPIs operativos, tendencias y métricas de planta',
    requiredPermission: 'canView',
  },
  {
    id: 'comparativas',
    label: 'Comparativas y Eficiencia',
    shortLabel: 'Comparar',
    description: 'Análisis comparativo por fechas, líneas, operadores, productos y tendencias de fallas',
    requiredPermission: 'canView',
  },
  {
    id: 'kpis',
    label: 'KPIs y Objetivos',
    shortLabel: 'KPIs',
    description: 'Metas ajustables por línea y turno (paradas, disponibilidad, MTTR y continuidad)',
    requiredPermission: 'canView',
  },
  {
    id: 'operacion',
    label: 'Operación y Paradas',
    shortLabel: 'Operación',
    description: 'Paradas por línea, motor, turno e importación de reportes',
    requiredPermission: 'canView',
  },
  {
    id: 'captura',
    label: 'Captura Móvil',
    shortLabel: 'Captura',
    description: 'Registro rápido de paradas de producción optimizado para celular',
    requiredPermission: 'canUpload',
  },
  {
    id: 'mantenimiento',
    label: 'Mantenimiento',
    shortLabel: 'Mantenimiento',
    description: 'Bitácora técnica, preventivos, correctivos y daños externos',
    requiredPermission: 'canView',
  },
  {
    id: 'motores',
    label: 'Motores y Velocidades',
    shortLabel: 'Motores',
    description: 'Ficha técnica de motores por línea, velocidades y riesgo predictivo',
    requiredPermission: 'canView',
  },
  {
    id: 'personal',
    label: 'Personal y Turnos',
    shortLabel: 'Personal',
    description: 'Operadores, grupos de trabajo y administración de usuarios',
    requiredPermission: 'canView',
  },
  {
    id: 'auditoria',
    label: 'Auditoría e Ingesta',
    shortLabel: 'Auditoría',
    description: 'Bandeja de borradores WhatsApp/Webhook y bitácora de auditoría',
    requiredPermission: 'canUpload',
  },
];

export function parseModuleFromHash(hash: string): AppModuleId {
  const normalized = hash.replace(/^#\/?/, '').trim().toLowerCase();
  const match = APP_NAV_MODULES.find((item) => item.id === normalized);
  return match ? match.id : 'resumen';
}

export function formatModuleHash(moduleId: AppModuleId): string {
  return `#/${moduleId}`;
}

export function getVisibleNavModules(
  permissions: Pick<UserPermissions, 'canView' | 'canUpload' | 'canEdit' | 'canDelete' | 'isAdmin'> | null,
): NavModuleItem[] {
  if (!permissions || !permissions.canView) return [];
  return APP_NAV_MODULES.filter((item) => {
    if (!item.requiredPermission) return true;
    return permissions.isAdmin || permissions[item.requiredPermission];
  });
}
