-- ============================================================================
-- Migración: Configuración de Turnos y Duración para Cálculo de Eficiencia
-- Fecha: 2026-12-30
-- Propósito:
--   Almacenar la duración programada (en minutos) y horario de cada turno
--   (diurno, vespertino, nocturno) para usarla en el cálculo de eficiencia
--   y disponibilidad de línea.
-- Segura e idempotente: NO elimina datos existentes.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.shift_configs (
  shift TEXT PRIMARY KEY CHECK (shift IN ('diurno', 'vespertino', 'nocturno')),
  label TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 1440),
  start_time TEXT,
  end_time TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Trigger de actualización automática de updated_at
CREATE OR REPLACE FUNCTION public.set_shift_configs_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_shift_configs_updated_at ON public.shift_configs;
CREATE TRIGGER trg_shift_configs_updated_at
  BEFORE UPDATE ON public.shift_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_shift_configs_updated_at();

-- Datos semilla idempotentes (Mañana 12h, Noche 12h, Vespertino/Mnt 8h inactivo)
INSERT INTO public.shift_configs (shift, label, duration_minutes, start_time, end_time, is_active)
VALUES
  ('diurno', 'Turno Mañana (Diurno)', 720, '06:00', '18:00', true),
  ('nocturno', 'Turno Noche (Nocturno)', 720, '18:00', '06:00', true),
  ('vespertino', 'Turno Vespertino / Mantenimiento', 480, '14:00', '22:00', false)
ON CONFLICT (shift) DO NOTHING;

-- Seguridad RLS
ALTER TABLE public.shift_configs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'current_user_has_permission'
  ) THEN
    DROP POLICY IF EXISTS "Users with view can read shift_configs" ON public.shift_configs;
    CREATE POLICY "Users with view can read shift_configs"
      ON public.shift_configs FOR SELECT TO authenticated
      USING (public.current_user_has_permission('view'));

    DROP POLICY IF EXISTS "Users with edit can insert shift_configs" ON public.shift_configs;
    CREATE POLICY "Users with edit can insert shift_configs"
      ON public.shift_configs FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can update shift_configs" ON public.shift_configs;
    CREATE POLICY "Users with edit can update shift_configs"
      ON public.shift_configs FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can delete shift_configs" ON public.shift_configs;
    CREATE POLICY "Users with edit can delete shift_configs"
      ON public.shift_configs FOR DELETE TO authenticated
      USING (public.current_user_has_permission('edit'));
  ELSE
    DROP POLICY IF EXISTS "Authenticated read shift_configs" ON public.shift_configs;
    CREATE POLICY "Authenticated read shift_configs"
      ON public.shift_configs FOR SELECT TO authenticated USING (true);

    DROP POLICY IF EXISTS "Authenticated all shift_configs" ON public.shift_configs;
    CREATE POLICY "Authenticated all shift_configs"
      ON public.shift_configs FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;
