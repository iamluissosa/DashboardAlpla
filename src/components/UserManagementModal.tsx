import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  createAppUser,
  deleteAppUser,
  fetchAppUsers,
  updateAppUser,
} from '../services/usersService';
import type { AppUser, UserPermissionPreset, UserPermissions } from '../types/users';
import {
  detectPermissionPreset,
  getAccessSummaryLabel,
  normalizePermissions,
  PRESET_PERMISSIONS,
} from '../utils/userPermissions';

interface UserManagementModalProps {
  open: boolean;
  source: 'supabase' | 'local';
  currentUser: AppUser;
  needsSqlSetup?: boolean;
  onClose: () => void;
  onCurrentUserUpdated?: (updated: AppUser) => void;
  onSwitchDemoUser?: (userId: string) => void;
}

interface UserFormState extends UserPermissions {
  fullName: string;
  email: string;
  password: string;
  isActive: boolean;
}

const EMPTY_FORM: UserFormState = {
  fullName: '',
  email: '',
  password: '',
  canView: true,
  canUpload: false,
  canEdit: false,
  canDelete: false,
  isAdmin: false,
  isActive: true,
};

const PERMISSION_ITEMS: Array<{
  key: keyof UserPermissions;
  label: string;
  description: string;
  badgeClass: string;
}> = [
  {
    key: 'canView',
    label: 'Visualizar',
    description: 'Consultar KPIs, gráficas, bitácoras y tabla de operadores.',
    badgeClass: 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
  },
  {
    key: 'canUpload',
    label: 'Cargar',
    description: 'Importar nuevos reportes diarios de producción y mantenimiento.',
    badgeClass: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
  },
  {
    key: 'canEdit',
    label: 'Modificar',
    description: 'Editar paradas, motores, actividades, líneas de producción y productos.',
    badgeClass: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  },
  {
    key: 'canDelete',
    label: 'Eliminar',
    description: 'Eliminar reportes por día, mes, año o limpiar la base.',
    badgeClass: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
  },
  {
    key: 'isAdmin',
    label: 'Administrador',
    description: 'Acceso total al dashboard y gestión de usuarios y permisos.',
    badgeClass: 'border-violet-500/30 bg-violet-500/15 text-violet-300',
  },
];

export function UserManagementModal({
  open,
  source,
  currentUser,
  needsSqlSetup = false,
  onClose,
  onCurrentUserUpdated,
  onSwitchDemoUser,
}: UserManagementModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list');
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchAppUsers();
    setUsers(res.users);
    if (res.error) setErrorMsg(res.error);
    setLoading(false);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
      setMode('list');
      setEditingUserId(null);
      setConfirmDeleteId(null);
      setErrorMsg(null);
      setSuccessMsg(null);
      void loadUsers();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        getAccessSummaryLabel(u).toLowerCase().includes(q),
    );
  }, [users, searchQuery]);

  const selectedPreset = useMemo<UserPermissionPreset>(
    () => detectPermissionPreset(form),
    [form],
  );

  const handlePresetChange = (preset: Exclude<UserPermissionPreset, 'custom'>) => {
    const next = PRESET_PERMISSIONS[preset].permissions;
    setForm((prev) => ({ ...prev, ...next }));
  };

  const handleTogglePermission = (key: keyof UserPermissions) => {
    setForm((prev) => {
      const toggled: UserPermissions = {
        canView: prev.canView,
        canUpload: prev.canUpload,
        canEdit: prev.canEdit,
        canDelete: prev.canDelete,
        isAdmin: prev.isAdmin,
        [key]: !prev[key],
      };

      // Si desmarca canView cuando hay permisos de escritura, quitarlos también
      if (key === 'canView' && prev.canView) {
        return {
          ...prev,
          canView: false,
          canUpload: false,
          canEdit: false,
          canDelete: false,
          isAdmin: false,
        };
      }

      return {
        ...prev,
        ...normalizePermissions(toggled),
      };
    });
  };

  const openCreateForm = () => {
    setForm(EMPTY_FORM);
    setShowPassword(false);
    setEditingUserId(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    setMode('create');
  };

  const openEditForm = (user: AppUser) => {
    setForm({
      fullName: user.fullName,
      email: user.email,
      password: '',
      canView: user.canView,
      canUpload: user.canUpload,
      canEdit: user.canEdit,
      canDelete: user.canDelete,
      isAdmin: user.isAdmin,
      isActive: user.isActive,
    });
    setShowPassword(false);
    setEditingUserId(user.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    setMode('edit');
  };

  const handleSubmitForm = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const normalized = normalizePermissions(form);

      if (mode === 'create') {
        const created = await createAppUser({
          fullName: form.fullName,
          email: form.email,
          password: form.password,
          ...normalized,
          isActive: form.isActive,
        });
        setUsers((prev) => [...prev, created]);
        setSuccessMsg(`Usuario ${created.fullName} creado correctamente.`);
        setMode('list');
      } else if (mode === 'edit' && editingUserId) {
        const updated = await updateAppUser({
          userId: editingUserId,
          fullName: form.fullName,
          password: form.password.trim() ? form.password : undefined,
          ...normalized,
          isActive: form.isActive,
        });
        setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
        if (updated.id === currentUser.id && onCurrentUserUpdated) {
          onCurrentUserUpdated(updated);
        }
        setSuccessMsg(`Permisos de ${updated.fullName} actualizados.`);
        setMode('list');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar el usuario.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (user: AppUser) => {
    if (user.id === currentUser.id) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await updateAppUser({
        userId: user.id,
        isActive: !user.isActive,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setSuccessMsg(
        `${updated.fullName} ahora está ${updated.isActive ? 'activo' : 'suspendido'}.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo cambiar el estado.');
    }
  };

  const handleDeleteUser = async (user: AppUser) => {
    if (user.id === currentUser.id) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteAppUser(user.id);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      setConfirmDeleteId(null);
      setSuccessMsg(`Usuario ${user.fullName} eliminado.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar el usuario.');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-full max-w-4xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-[var(--surface-subtle)] backdrop:backdrop-blur-sm"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-500/30 bg-violet-500/15 text-violet-400">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Administración de Usuarios y Permisos
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Gestiona quién accede al dashboard y sus permisos de visualizar, cargar, modificar o eliminar
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar modal de usuarios"
          className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="max-h-[75vh] overflow-y-auto p-6 space-y-4">
        {needsSqlSetup && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold">Configuración pendiente en Supabase</p>
              <p className="mt-0.5 text-amber-200/80">
                Ejecuta el archivo <code className="rounded bg-[var(--surface-subtle)] px-1">supabase/user_management.sql</code> en el SQL Editor de Supabase y despliega la Edge Function <code className="rounded bg-[var(--surface-subtle)] px-1">admin-users</code> para habilitar la creación de usuarios en la nube.
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {mode === 'list' ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por nombre, correo o permiso..."
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] py-2 pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={openCreateForm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)]"
              >
                <UserPlus className="h-4 w-4" />
                Nuevo Usuario
              </button>
            </div>

            {loading ? (
              <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                Cargando usuarios registrados...
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] py-10 text-center text-xs text-[var(--text-muted)]">
                No se encontraron usuarios con ese criterio.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const isConfirmingDelete = confirmDeleteId === u.id;

                  return (
                    <div
                      key={u.id}
                      className={`rounded-xl border p-4 transition ${
                        u.isActive
                          ? 'border-[var(--border-subtle)] bg-[var(--surface-subtle)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] opacity-70'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-white">
                              {u.fullName}
                            </span>
                            {isSelf && (
                              <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                                Sesión actual
                              </span>
                            )}
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                                u.isActive
                                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                                  : 'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                              }`}
                            >
                              {u.isActive ? 'Activo' : 'Suspendido'}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">{u.email}</p>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {PERMISSION_ITEMS.map((perm) =>
                              u[perm.key] ? (
                                <span
                                  key={perm.key}
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${perm.badgeClass}`}
                                >
                                  {perm.key === 'isAdmin' && <ShieldCheck className="h-3 w-3" />}
                                  {perm.label}
                                </span>
                              ) : null,
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {source === 'local' && onSwitchDemoUser && !isSelf && u.isActive && (
                            <button
                              type="button"
                              onClick={() => onSwitchDemoUser(u.id)}
                              title="Cambiar sesión demo a este usuario para probar sus permisos"
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] transition hover:bg-[var(--accent-soft)]"
                            >
                              Probar acceso
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => openEditForm(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Permisos
                          </button>

                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => void handleToggleActive(u)}
                              title={u.isActive ? 'Suspender acceso' : 'Reactivar acceso'}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)]"
                            >
                              {u.isActive ? (
                                <>
                                  <UserX className="h-3.5 w-3.5 text-amber-400" />
                                  Suspender
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                                  Activar
                                </>
                              )}
                            </button>
                          )}

                          {!isSelf &&
                            (isConfirmingDelete ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteUser(u)}
                                  className="rounded-lg bg-rose-500 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-400"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-lg border border-[var(--border-subtle)] px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(u.id)}
                                title="Eliminar usuario"
                                className="inline-flex items-center rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 transition hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <form onSubmit={handleSubmitForm} className="space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                {mode === 'create' ? (
                  <Plus className="h-4 w-4 text-[var(--accent)]" />
                ) : (
                  <Shield className="h-4 w-4 text-violet-400" />
                )}
                <h3 className="text-sm font-semibold text-white">
                  {mode === 'create' ? 'Crear nuevo usuario' : 'Editar usuario y permisos'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('list');
                  setErrorMsg(null);
                }}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Volver a la lista
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="user-fullname" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Nombre completo
                </label>
                <input
                  id="user-fullname"
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                  placeholder="Ej. Carlos Mendoza"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="user-email" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Correo electrónico
                </label>
                <input
                  id="user-email"
                  type="email"
                  required
                  disabled={mode === 'edit'}
                  value={form.email}
                  onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="usuario@corpjp.com"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            {(mode === 'create' || source === 'supabase') && (
              <div>
                <label htmlFor="user-password" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  {mode === 'create'
                    ? 'Contraseña inicial (mínimo 6 caracteres)'
                    : 'Nueva contraseña (opcional, dejar vacío para mantener la actual)'}
                </label>
                <div className="relative max-w-md">
                  <input
                    id="user-password"
                    type={showPassword ? 'text' : 'password'}
                    required={mode === 'create'}
                    minLength={mode === 'create' ? 6 : undefined}
                    value={form.password}
                    onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] py-2 pr-10 pl-3 text-sm text-[var(--text-primary)] placeholder-slate-500 focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Perfil rápido de permisos
                </span>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    Object.entries(PRESET_PERMISSIONS) as Array<
                      [
                        Exclude<UserPermissionPreset, 'custom'>,
                        (typeof PRESET_PERMISSIONS)['viewer'],
                      ]
                    >
                  ).map(([presetKey, cfg]) => {
                    const active = selectedPreset === presetKey;
                    return (
                      <button
                        key={presetKey}
                        type="button"
                        onClick={() => handlePresetChange(presetKey)}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-white">{cfg.label}</div>
                        <div className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                          {cfg.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Permisos granulares
                </span>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PERMISSION_ITEMS.map((perm) => {
                    const checked = form[perm.key];
                    const disabledSelfAdmin =
                      mode === 'edit' && editingUserId === currentUser.id && perm.key === 'isAdmin';

                    return (
                      <label
                        key={perm.key}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                          checked
                            ? 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] opacity-80'
                        } ${disabledSelfAdmin ? 'cursor-not-allowed opacity-60' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabledSelfAdmin}
                          onChange={() => handleTogglePermission(perm.key)}
                          className="mt-0.5 h-4 w-4 rounded border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--accent)] focus:ring-sky-500"
                        />
                        <div>
                          <div className="text-xs font-semibold text-white">{perm.label}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{perm.description}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {!(mode === 'edit' && editingUserId === currentUser.id) && (
              <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                  className="h-4 w-4 rounded border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-emerald-500 focus:ring-emerald-500"
                />
                Usuario activo (permitir acceso al dashboard)
              </label>
            )}

            <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] pt-4">
              <button
                type="button"
                onClick={() => {
                  setMode('list');
                  setErrorMsg(null);
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? 'Guardando...'
                  : mode === 'create'
                    ? 'Crear Usuario'
                    : 'Guardar Cambios'}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
