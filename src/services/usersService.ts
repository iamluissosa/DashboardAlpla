import type { User as AuthUser } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AppUser, CreateUserInput, UpdateUserInput } from '../types/users';
import { normalizePermissions, validateCreateUserInput } from '../utils/userPermissions';

const DEMO_USERS_KEY = 'alpla_demo_users_v1';
const DEMO_ACTIVE_USER_KEY = 'alpla_demo_active_user_v1';

interface AppUserRow {
  id: string;
  email: string;
  full_name: string;
  can_view: boolean;
  can_upload: boolean;
  can_edit: boolean;
  can_delete: boolean;
  is_admin: boolean;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

const DEFAULT_DEMO_USERS: AppUser[] = [
  {
    id: 'demo-admin-1',
    email: 'admin@alpla.local',
    fullName: 'Administrador Demo',
    canView: true,
    canUpload: true,
    canEdit: true,
    canDelete: true,
    isAdmin: true,
    isActive: true,
    createdAt: '2026-11-24T08:00:00.000Z',
  },
  {
    id: 'demo-editor-2',
    email: 'supervisor@alpla.local',
    fullName: 'Supervisor Operativo',
    canView: true,
    canUpload: true,
    canEdit: true,
    canDelete: false,
    isAdmin: false,
    isActive: true,
    createdAt: '2026-11-24T08:05:00.000Z',
  },
  {
    id: 'demo-viewer-3',
    email: 'consulta@alpla.local',
    fullName: 'Consulta Solo Lectura',
    canView: true,
    canUpload: false,
    canEdit: false,
    canDelete: false,
    isAdmin: false,
    isActive: true,
    createdAt: '2026-11-24T08:10:00.000Z',
  },
];

function mapRowToAppUser(row: AppUserRow): AppUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    canView: row.can_view,
    canUpload: row.can_upload,
    canEdit: row.can_edit,
    canDelete: row.can_delete,
    isAdmin: row.is_admin,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function readDemoUsers(): AppUser[] {
  try {
    const raw = localStorage.getItem(DEMO_USERS_KEY);
    if (!raw) {
      localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(DEFAULT_DEMO_USERS));
      return DEFAULT_DEMO_USERS;
    }
    const parsed = JSON.parse(raw) as AppUser[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_DEMO_USERS;
  } catch {
    return DEFAULT_DEMO_USERS;
  }
}

function writeDemoUsers(users: AppUser[]): void {
  try {
    localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(users));
  } catch {
    // Ignorar errores de almacenamiento local
  }
}

export function getActiveDemoUser(): AppUser {
  const users = readDemoUsers();
  try {
    const activeId = localStorage.getItem(DEMO_ACTIVE_USER_KEY);
    const found = users.find((u) => u.id === activeId);
    return found ?? users[0];
  } catch {
    return users[0];
  }
}

export function setActiveDemoUserId(userId: string): AppUser {
  const users = readDemoUsers();
  const target = users.find((u) => u.id === userId) ?? users[0];
  try {
    localStorage.setItem(DEMO_ACTIVE_USER_KEY, target.id);
  } catch {
    // Ignorar errores de almacenamiento local
  }
  return target;
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    Boolean(error.message?.toLowerCase().includes('app_users'))
  );
}

export interface CurrentUserResult {
  profile: AppUser;
  needsSqlSetup: boolean;
}

/**
 * Obtiene el perfil y permisos del usuario autenticado actual.
 * Si la tabla `app_users` aún no existe en Supabase, devuelve un perfil temporal
 * con `needsSqlSetup: true` para no bloquear el dashboard antes de ejecutar el SQL.
 */
export async function fetchCurrentUserProfile(
  authUser: AuthUser | null,
): Promise<CurrentUserResult> {
  if (!isSupabaseConfigured || !supabase || !authUser) {
    return {
      profile: getActiveDemoUser(),
      needsSqlSetup: false,
    };
  }

  const { data, error } = await supabase
    .from('app_users')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return {
        profile: {
          id: authUser.id,
          email: authUser.email ?? '',
          fullName:
            (authUser.user_metadata?.full_name as string | undefined) ??
            authUser.email?.split('@')[0] ??
            'Administrador',
          canView: true,
          canUpload: true,
          canEdit: true,
          canDelete: true,
          isAdmin: true,
          isActive: true,
          createdAt: authUser.created_at ?? new Date().toISOString(),
        },
        needsSqlSetup: true,
      };
    }
    throw new Error(`No se pudo verificar el perfil de usuario: ${error.message}`);
  }

  if (!data) {
    // Usuario autenticado en Auth sin registro en app_users todavía
    return {
      profile: {
        id: authUser.id,
        email: authUser.email ?? '',
        fullName:
          (authUser.user_metadata?.full_name as string | undefined) ??
          authUser.email?.split('@')[0] ??
          'Usuario',
        canView: true,
        canUpload: false,
        canEdit: false,
        canDelete: false,
        isAdmin: false,
        isActive: true,
        createdAt: authUser.created_at ?? new Date().toISOString(),
      },
      needsSqlSetup: false,
    };
  }

  return {
    profile: mapRowToAppUser(data as AppUserRow),
    needsSqlSetup: false,
  };
}

export async function fetchAppUsers(): Promise<{ users: AppUser[]; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { users: readDemoUsers() };
  }

  const { data, error } = await supabase
    .from('app_users')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    return {
      users: [],
      error: isMissingTableError(error)
        ? 'Ejecuta el script supabase/user_management.sql en Supabase para habilitar la tabla app_users.'
        : error.message,
    };
  }

  return {
    users: ((data ?? []) as AppUserRow[]).map(mapRowToAppUser),
  };
}

async function extractEdgeFunctionError(
  error: unknown,
  fallbackMessage: string,
): Promise<string> {
  if (error && typeof error === 'object') {
    const errObj = error as { message?: string; context?: Response };
    if (errObj.context instanceof Response) {
      try {
        const cloned = errObj.context.clone();
        const json = (await cloned.json()) as { error?: string };
        if (json?.error) return json.error;
      } catch {
        // Ignorar si no es JSON
      }
      if (errObj.context.status === 404) {
        return 'La Edge Function "admin-users" no está desplegada en Supabase. Despliégala con: supabase functions deploy admin-users';
      }
    }
    if (errObj.message?.includes('Failed to send a request')) {
      return 'No se pudo conectar con la Edge Function "admin-users". Verifica que esté desplegada en Supabase.';
    }
    if (errObj.message) return errObj.message;
  }
  return fallbackMessage;
}

export async function createAppUser(input: CreateUserInput): Promise<AppUser> {
  const validationError = validateCreateUserInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const normalized = normalizePermissions(input);
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();

  if (!isSupabaseConfigured || !supabase) {
    const existing = readDemoUsers();
    if (existing.some((u) => u.email.toLowerCase() === email)) {
      throw new Error('Ya existe un usuario registrado con ese correo electrónico.');
    }
    const newUser: AppUser = {
      id: `demo-user-${Date.now()}`,
      email,
      fullName,
      ...normalized,
      isActive: input.isActive ?? true,
      createdAt: new Date().toISOString(),
    };
    writeDemoUsers([...existing, newUser]);
    return newUser;
  }

  const { data, error } = await supabase.functions.invoke<{ user?: AppUserRow; error?: string }>(
    'admin-users',
    {
      body: {
        action: 'create',
        email,
        password: input.password,
        fullName,
        ...normalized,
        isActive: input.isActive ?? true,
      },
    },
  );

  if (error) {
    throw new Error(await extractEdgeFunctionError(error, 'No se pudo crear el usuario.'));
  }
  if (data?.error || !data?.user) {
    throw new Error(data?.error ?? 'No se recibió el perfil del usuario creado.');
  }

  return mapRowToAppUser(data.user);
}

export async function updateAppUser(input: UpdateUserInput): Promise<AppUser> {
  if (!isSupabaseConfigured || !supabase) {
    const existing = readDemoUsers();
    const target = existing.find((u) => u.id === input.userId);
    if (!target) {
      throw new Error('Usuario no encontrado.');
    }

    const nextPerms = normalizePermissions({
      canView: input.canView ?? target.canView,
      canUpload: input.canUpload ?? target.canUpload,
      canEdit: input.canEdit ?? target.canEdit,
      canDelete: input.canDelete ?? target.canDelete,
      isAdmin: input.isAdmin ?? target.isAdmin,
    });

    const updated: AppUser = {
      ...target,
      fullName: input.fullName?.trim() || target.fullName,
      ...nextPerms,
      isActive: input.isActive ?? target.isActive,
      updatedAt: new Date().toISOString(),
    };

    writeDemoUsers(existing.map((u) => (u.id === updated.id ? updated : u)));
    return updated;
  }

  // Si incluye cambio de contraseña, usar la Edge Function admin-users
  if (input.password && input.password.trim().length > 0) {
    const { data, error } = await supabase.functions.invoke<{ user?: AppUserRow; error?: string }>(
      'admin-users',
      {
        body: {
          action: 'update',
          ...input,
          password: input.password.trim(),
        },
      },
    );

    if (error) {
      throw new Error(await extractEdgeFunctionError(error, 'No se pudo actualizar el usuario.'));
    }
    if (data?.error || !data?.user) {
      throw new Error(data?.error ?? 'No se pudo actualizar el usuario.');
    }
    return mapRowToAppUser(data.user);
  }

  // Actualización de permisos/estado directamente en app_users (protegido por RLS)
  const { data: currentRow, error: fetchErr } = await supabase
    .from('app_users')
    .select('*')
    .eq('id', input.userId)
    .single();

  if (fetchErr || !currentRow) {
    throw new Error(fetchErr?.message ?? 'Usuario no encontrado.');
  }

  const current = mapRowToAppUser(currentRow as AppUserRow);
  const nextPerms = normalizePermissions({
    canView: input.canView ?? current.canView,
    canUpload: input.canUpload ?? current.canUpload,
    canEdit: input.canEdit ?? current.canEdit,
    canDelete: input.canDelete ?? current.canDelete,
    isAdmin: input.isAdmin ?? current.isAdmin,
  });

  const { data: updatedRow, error: updateErr } = await supabase
    .from('app_users')
    .update({
      full_name: input.fullName?.trim() || current.fullName,
      can_view: nextPerms.canView,
      can_upload: nextPerms.canUpload,
      can_edit: nextPerms.canEdit,
      can_delete: nextPerms.canDelete,
      is_admin: nextPerms.isAdmin,
      is_active: input.isActive ?? current.isActive,
    })
    .eq('id', input.userId)
    .select('*')
    .single();

  if (updateErr || !updatedRow) {
    throw new Error(updateErr?.message ?? 'No se pudieron guardar los permisos.');
  }

  return mapRowToAppUser(updatedRow as AppUserRow);
}

export async function deleteAppUser(userId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const existing = readDemoUsers();
    const filtered = existing.filter((u) => u.id !== userId);
    writeDemoUsers(filtered);
    return;
  }

  const { data, error } = await supabase.functions.invoke<{ deleted?: boolean; error?: string }>(
    'admin-users',
    {
      body: {
        action: 'delete',
        userId,
      },
    },
  );

  if (!error && !data?.error) {
    return;
  }

  // Fallback: eliminar perfil de app_users revoca el acceso inmediatamente vía RLS
  const { error: dbDeleteError } = await supabase.from('app_users').delete().eq('id', userId);
  if (dbDeleteError) {
    throw new Error(await extractEdgeFunctionError(error, dbDeleteError.message));
  }
}
