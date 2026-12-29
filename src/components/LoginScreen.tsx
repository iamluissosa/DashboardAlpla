import { useState, type FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Factory,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  Wrench,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ThemeMode } from '../utils/theme';

interface LoginScreenProps {
  onDemoAccess?: () => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

function formatAuthError(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos.';
  }
  if (normalized.includes('email not confirmed')) {
    return 'Tu correo aún no ha sido confirmado. Revisa tu bandeja o confírmalo en Supabase.';
  }
  if (normalized.includes('too many requests')) {
    return 'Demasiados intentos fallidos. Espera unos minutos e inténtalo de nuevo.';
  }
  return message;
}

export function LoginScreen({
  onDemoAccess,
  theme = 'dark',
  onToggleTheme,
}: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase no está configurado en las variables de entorno.');
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Ingresa tu correo electrónico y contraseña.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (authError) {
        setError(formatAuthError(authError.message));
      }
    } catch {
      setError('No se pudo conectar con el servicio de autenticación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col justify-between overflow-x-clip px-4 py-8 sm:px-6 lg:grid lg:grid-cols-[1.15fr_0.85fr] lg:items-stretch lg:p-0">
      {onToggleTheme && (
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="app-control fixed top-4 right-4 z-30 inline-flex h-9 w-9 items-center justify-center rounded-xl"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-[var(--accent)]" />
          ) : (
            <Moon className="h-4 w-4 text-[var(--accent)]" />
          )}
        </button>
      )}

      {/* Panel Izquierdo: Identidad Operativa Precision Carbon */}
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--surface-sidebar)] p-12 lg:flex xl:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.45]"
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--border-subtle) 1px, transparent 1px), linear-gradient(to bottom, var(--border-subtle) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            maskImage: 'radial-gradient(ellipse 80% 70% at 30% 45%, #000 30%, transparent 100%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 80% 70% at 30% 45%, #000 30%, transparent 100%)',
          }}
        />

        <div className="relative flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
            <Factory className="h-4.5 w-4.5" strokeWidth={1.9} />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Alpla Planta
            </p>
            <p className="text-xs text-[var(--text-muted)]">Portal CorpJP</p>
          </div>
        </div>

        <div className="relative max-w-xl space-y-6">
          <h1 className="text-4xl leading-[1.08] font-semibold tracking-[-0.03em] text-[var(--text-primary)] xl:text-[46px]">
            Control preciso de líneas, paradas y motores.
          </h1>
          <p className="max-w-lg text-[15px] leading-relaxed text-[var(--text-secondary)]">
            Supervisa la disponibilidad de cada turno, detecta fallas reincidentes y
            coordina órdenes de mantenimiento desde una sola consola operativa.
          </p>

          <div className="grid grid-cols-3 gap-3 pt-4">
            <div className="app-card rounded-xl p-4">
              <ShieldCheck className="mb-2.5 h-4 w-4 text-[var(--status-ok)]" strokeWidth={1.75} />
              <p className="text-[13px] font-semibold text-[var(--text-primary)]">Disponibilidad</p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Seguimiento por turno</p>
            </div>
            <div className="app-card rounded-xl p-4">
              <Activity className="mb-2.5 h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
              <p className="text-[13px] font-semibold text-[var(--text-primary)]">MTTR / MTBF</p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Análisis causa raíz</p>
            </div>
            <div className="app-card rounded-xl p-4">
              <Wrench className="mb-2.5 h-4 w-4 text-[var(--status-warn)]" strokeWidth={1.75} />
              <p className="text-[13px] font-semibold text-[var(--text-primary)]">Órdenes OT</p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Control de mantenimiento</p>
            </div>
          </div>
        </div>

        <p className="relative text-xs text-[var(--text-muted)]">
          Acceso restringido a personal autorizado de operaciones y mantenimiento.
        </p>
      </section>

      {/* Panel Derecho: Formulario de Acceso */}
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center py-8 lg:px-8">
        <div className="app-card w-full rounded-3xl p-8 sm:p-9">
          <div className="mb-8 flex flex-col items-start">
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] lg:hidden">
              <Factory className="h-5 w-5" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Iniciar sesión
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              Ingresa tus credenciales para acceder al panel operativo.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-500 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="login-email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@corpjp.com"
                  disabled={submitting}
                  className="app-control w-full rounded-xl py-2.5 pr-3 pl-10 text-sm placeholder:text-[var(--text-muted)] disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={submitting}
                  className="app-control w-full rounded-xl py-2.5 pr-10 pl-10 text-sm placeholder:text-[var(--text-muted)] disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="app-btn-primary mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>{submitting ? 'Iniciando sesión...' : 'Entrar al dashboard'}</span>
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          {!isSupabaseConfigured && onDemoAccess && (
            <div className="mt-6 border-t border-[var(--border-subtle)] pt-5 text-center">
              <p className="mb-2.5 text-xs text-[var(--text-muted)]">
                Entorno sin conexión a Supabase.
              </p>
              <button
                type="button"
                onClick={onDemoAccess}
                className="app-control w-full rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                Entrar en Modo Demo Local
              </button>
            </div>
          )}
        </div>

        <p className="mt-6 text-xs text-[var(--text-muted)] lg:hidden">
          Acceso restringido · Portal CorpJP
        </p>
      </main>
    </div>
  );
}
