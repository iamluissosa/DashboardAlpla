-- ============================================================================
-- Migración: Catálogo Técnico de Motores por Línea y Perfiles de Velocidad
-- Fecha: 2026-12-16
-- Propósito: Asociar motores a líneas de producción con ficha técnica de placa
--            y velocidades (2 o 3 marchas) para mantenimiento predictivo.
-- Segura e idempotente: NO elimina datos existentes.
-- ============================================================================

-- 1. Tabla maestra de motores asociados a líneas de producción
CREATE TABLE IF NOT EXISTS public.line_motors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  line_id UUID NOT NULL REFERENCES public.production_lines(id) ON DELETE CASCADE,
  motor_number INTEGER NOT NULL CHECK (motor_number >= 1 AND motor_number <= 100),
  name TEXT NOT NULL,
  position_label TEXT,
  manufacturer TEXT,
  model TEXT,
  serial_number TEXT,
  motor_type TEXT NOT NULL DEFAULT 'inducion_ac' CHECK (
    motor_type IN ('inducion_ac', 'servomotor', 'motorreductor', 'dc', 'otro')
  ),
  power_kw NUMERIC(8,2) CHECK (power_kw IS NULL OR power_kw >= 0),
  power_hp NUMERIC(8,2) CHECK (power_hp IS NULL OR power_hp >= 0),
  voltage_v INTEGER CHECK (voltage_v IS NULL OR voltage_v >= 0),
  rated_current_a NUMERIC(7,2) CHECK (rated_current_a IS NULL OR rated_current_a >= 0),
  nominal_rpm INTEGER CHECK (nominal_rpm IS NULL OR nominal_rpm >= 0),
  frequency_hz INTEGER CHECK (frequency_hz IS NULL OR frequency_hz >= 0),
  frame_size TEXT,
  insulation_class TEXT,
  ip_rating TEXT,
  drive_type TEXT NOT NULL DEFAULT 'vfd' CHECK (
    drive_type IN ('directo', 'arrancador_suave', 'vfd', 'servodrive')
  ),
  criticality TEXT NOT NULL DEFAULT 'media' CHECK (
    criticality IN ('alta', 'media', 'baja')
  ),
  installation_date DATE,
  last_maintenance_date DATE,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (line_id, motor_number)
);

-- 2. Tabla de perfiles de velocidad por motor (2 velocidades: Baja/Alta, o 3: Baja/Media/Alta)
CREATE TABLE IF NOT EXISTS public.motor_speeds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  motor_id UUID NOT NULL REFERENCES public.line_motors(id) ON DELETE CASCADE,
  speed_tier TEXT NOT NULL CHECK (speed_tier IN ('baja', 'media', 'alta')),
  label TEXT NOT NULL,
  rpm INTEGER CHECK (rpm IS NULL OR rpm >= 0),
  frequency_hz NUMERIC(6,2) CHECK (frequency_hz IS NULL OR frequency_hz >= 0),
  expected_current_a NUMERIC(7,2) CHECK (expected_current_a IS NULL OR expected_current_a >= 0),
  line_speed_units_per_min INTEGER CHECK (
    line_speed_units_per_min IS NULL OR line_speed_units_per_min >= 0
  ),
  is_default BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (motor_id, speed_tier)
);

-- 3. Índices de rendimiento
CREATE INDEX IF NOT EXISTS idx_line_motors_line_id
  ON public.line_motors (line_id);

CREATE INDEX IF NOT EXISTS idx_line_motors_criticality
  ON public.line_motors (criticality)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_motor_speeds_motor_id
  ON public.motor_speeds (motor_id);

-- 4. Trigger de actualización automática de updated_at
CREATE OR REPLACE FUNCTION public.set_line_motors_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_line_motors_updated_at ON public.line_motors;
CREATE TRIGGER trg_line_motors_updated_at
  BEFORE UPDATE ON public.line_motors
  FOR EACH ROW
  EXECUTE FUNCTION public.set_line_motors_updated_at();

-- 5. Seguridad RLS
ALTER TABLE public.line_motors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.motor_speeds ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'current_user_has_permission'
  ) THEN
    -- line_motors
    DROP POLICY IF EXISTS "Users with view can read line_motors" ON public.line_motors;
    CREATE POLICY "Users with view can read line_motors"
      ON public.line_motors FOR SELECT TO authenticated
      USING (public.current_user_has_permission('view'));

    DROP POLICY IF EXISTS "Users with edit can insert line_motors" ON public.line_motors;
    CREATE POLICY "Users with edit can insert line_motors"
      ON public.line_motors FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can update line_motors" ON public.line_motors;
    CREATE POLICY "Users with edit can update line_motors"
      ON public.line_motors FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can delete line_motors" ON public.line_motors;
    CREATE POLICY "Users with edit can delete line_motors"
      ON public.line_motors FOR DELETE TO authenticated
      USING (public.current_user_has_permission('edit'));

    -- motor_speeds
    DROP POLICY IF EXISTS "Users with view can read motor_speeds" ON public.motor_speeds;
    CREATE POLICY "Users with view can read motor_speeds"
      ON public.motor_speeds FOR SELECT TO authenticated
      USING (public.current_user_has_permission('view'));

    DROP POLICY IF EXISTS "Users with edit can insert motor_speeds" ON public.motor_speeds;
    CREATE POLICY "Users with edit can insert motor_speeds"
      ON public.motor_speeds FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can update motor_speeds" ON public.motor_speeds;
    CREATE POLICY "Users with edit can update motor_speeds"
      ON public.motor_speeds FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can delete motor_speeds" ON public.motor_speeds;
    CREATE POLICY "Users with edit can delete motor_speeds"
      ON public.motor_speeds FOR DELETE TO authenticated
      USING (public.current_user_has_permission('edit'));
  ELSE
    DROP POLICY IF EXISTS "Authenticated read line_motors" ON public.line_motors;
    CREATE POLICY "Authenticated read line_motors"
      ON public.line_motors FOR SELECT TO authenticated USING (true);

    DROP POLICY IF EXISTS "Authenticated all line_motors" ON public.line_motors;
    CREATE POLICY "Authenticated all line_motors"
      ON public.line_motors FOR ALL TO authenticated USING (true) WITH CHECK (true);

    DROP POLICY IF EXISTS "Authenticated read motor_speeds" ON public.motor_speeds;
    CREATE POLICY "Authenticated read motor_speeds"
      ON public.motor_speeds FOR SELECT TO authenticated USING (true);

    DROP POLICY IF EXISTS "Authenticated all motor_speeds" ON public.motor_speeds;
    CREATE POLICY "Authenticated all motor_speeds"
      ON public.motor_speeds FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;
