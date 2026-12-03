import type {
  AppUser,
  CreateUserInput,
  PermissionKey,
  UserPermissionPreset,
  UserPermissions,
} from '../types/users';

export const PRESET_PERMISSIONS: Record<
  Exclude<UserPermissionPreset, 'custom'>,
  { label: string; description: string; permissions: UserPermissions }
> = {
  viewer: {
    label: 'Solo visualizar',
    description: 'Puede consultar métricas, gráficas y bitácoras sin realizar cambios.',
    permissions: {
      canView: true,
      canUpload: false,
      canEdit: false,
      canDelete: false,
      isAdmin: false,
    },
  },
  uploader: {
    label: 'Cargar y visualizar',
    description: 'Puede visualizar el dashboard e importar nuevos reportes.',
    permissions: {
      canView: true,
      canUpload: true,
      canEdit: false,
      canDelete: false,
      isAdmin: false,
    },
  },
  editor: {
    label: 'Cargar y modificar',
    description: 'Puede visualizar, importar reportes y editar registros existentes.',
    permissions: {
      canView: true,
      canUpload: true,
      canEdit: true,
      canDelete: false,
      isAdmin: false,
    },
  },
  full_operator: {
    label: 'Control operativo completo',
    description: 'Puede visualizar, cargar, modificar y eliminar reportes, sin gestionar usuarios.',
    permissions: {
      canView: true,
      canUpload: true,
      canEdit: true,
      canDelete: true,
      isAdmin: false,
    },
  },
  admin: {
    label: 'Administrador',
    description: 'Acceso total al dashboard y administración de usuarios y permisos.',
    permissions: {
      canView: true,
      canUpload: true,
      canEdit: true,
      canDelete: true,
      isAdmin: true,
    },
  },
};

/**
 * Normaliza permisos asegurando que:
 * - Si `isAdmin` es true, todos los permisos operativos son true.
 * - Si se otorga cargar, modificar o eliminar, también se habilita visualizar.
 */
export function normalizePermissions(perms: UserPermissions): UserPermissions {
  if (perms.isAdmin) {
    return {
      canView: true,
      canUpload: true,
      canEdit: true,
      canDelete: true,
      isAdmin: true,
    };
  }

  const hasWriteAccess = perms.canUpload || perms.canEdit || perms.canDelete;
  return {
    canView: perms.canView || hasWriteAccess,
    canUpload: perms.canUpload,
    canEdit: perms.canEdit,
    canDelete: perms.canDelete,
    isAdmin: false,
  };
}

/**
 * Determina el preset equivalente a una combinación de permisos, o 'custom'.
 */
export function detectPermissionPreset(perms: UserPermissions): UserPermissionPreset {
  const normalized = normalizePermissions(perms);
  const entries = Object.entries(PRESET_PERMISSIONS) as Array<
    [Exclude<UserPermissionPreset, 'custom'>, (typeof PRESET_PERMISSIONS)['viewer']]
  >;

  for (const [key, config] of entries) {
    const p = config.permissions;
    if (
      p.canView === normalized.canView &&
      p.canUpload === normalized.canUpload &&
      p.canEdit === normalized.canEdit &&
      p.canDelete === normalized.canDelete &&
      p.isAdmin === normalized.isAdmin
    ) {
      return key;
    }
  }
  return 'custom';
}

/**
 * Evalúa si un usuario activo posee un permiso específico.
 */
export function hasUserPermission(
  user: Pick<AppUser, PermissionKey | 'isActive'> | null | undefined,
  permission: PermissionKey,
): boolean {
  if (!user || !user.isActive) return false;
  if (user.isAdmin) return true;
  if (permission === 'canView') {
    return user.canView || user.canUpload || user.canEdit || user.canDelete;
  }
  return Boolean(user[permission]);
}

/**
 * Valida los datos de creación de un nuevo usuario antes de enviarlos.
 */
export function validateCreateUserInput(input: CreateUserInput): string | null {
  const fullName = input.fullName.trim();
  const email = input.email.trim();

  if (!fullName) {
    return 'El nombre completo del usuario es obligatorio.';
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Ingresa un correo electrónico válido.';
  }
  if (!input.password || input.password.length < 6) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (!input.canView && !input.canUpload && !input.canEdit && !input.canDelete && !input.isAdmin) {
    return 'Debes asignar al menos un permiso (por ejemplo, Visualizar).';
  }
  return null;
}

/**
 * Devuelve una etiqueta legible del nivel de acceso del usuario.
 */
export function getAccessSummaryLabel(user: UserPermissions): string {
  const preset = detectPermissionPreset(user);
  if (preset !== 'custom') {
    return PRESET_PERMISSIONS[preset].label;
  }
  const active: string[] = [];
  if (user.canView) active.push('Ver');
  if (user.canUpload) active.push('Cargar');
  if (user.canEdit) active.push('Modificar');
  if (user.canDelete) active.push('Eliminar');
  return active.length > 0 ? active.join(' · ') : 'Sin permisos';
}
