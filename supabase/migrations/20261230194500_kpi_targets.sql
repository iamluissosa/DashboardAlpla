-- ============================================================================
-- Migración: Módulo de Objetivos KPI configurables por Línea y Turno
-- Fecha: 2026-12-30
-- Propósito:
--   Almacenar metas/objetivos KPI ajustables (global, por línea, por turno o
--   combinación línea + turno) para mostrarlos y compararlos en el módulo de
--   Comparativas y Eficiencia.
-- Segura e idempotente: NO elimina datos existentes.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.kpi_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_key TEXT NOT NULL CHECK (metric_key IN (
    'downtimeMinutes',
    'stopEvents',
    'availabilityPct',
    'continuityRate',
    'mttrMinutes',
    'minutesPerLineShift'
  )),
  line_code TEXT,
  shift TEXT CHECK (shift IN ('diurno', 'vespertino', 'nocturno')),
  operator TEXT NOT NULL CHECK (operator IN ('lte', 'lt', 'gte', 'gt')),
  target_value NUMERIC NOT NULL CHECK (target_value >= 0),
  label TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Evita duplicados para la misma métrica + ámbito (línea / turno)
CREATE UNIQUE INDEX IF NOT EXISTS uq_kpi_targets_scope
  ON public.kpi_targets (metric_key, COALESCE(line_code, '*'), COALESCE(shift, '*'));

CREATE INDEX IF NOT EXISTS idx_kpi_targets_metric_active
  ON public.kpi_targets (metric_key, is_active);

-- Trigger de actualización automática de updated_at
CREATE OR REPLACE FUNCTION public.set_kpi_targets_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_kpi_targets_updated_at ON public.kpi_targets;
CREATE TRIGGER trg_kpi_targets_updated_at
  BEFORE UPDATE ON public.kpi_targets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_kpi_targets_updated_at();

-- Datos semilla idempotentes
INSERT INTO public.kpi_targets (metric_key, line_code, shift, operator, target_value, label, is_active)
VALUES
  ('downtimeMinutes', NULL, NULL, 'lt', 10, 'Parada por línea y turno (< 10 min)', true),
  ('availabilityPct', NULL, NULL, 'gte', 98, 'Disponibilidad mínima de línea (>= 98%)', true),
  ('mttrMinutes', NULL, NULL, 'lte', 15, 'MTTR máximo promedio (<= 15 min)', true),
  ('continuityRate', NULL, NULL, 'gte', 90, 'Continuidad mínima (>= 90%)', true)
ON CONFLICT (metric_key, COALESCE(line_code, '*'), COALESCE(shift, '*')) DO NOTHING;

-- Seguridad RLS
ALTER TABLE public.kpi_targets ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'current_user_has_permission'
  ) THEN
    DROP POLICY IF EXISTS "Users with view can read kpi_targets" ON public.kpi_targets;
    CREATE POLICY "Users with view can read kpi_targets"
      ON public.kpi_targets FOR SELECT TO authenticated
      USING (public.current_user_has_permission('view'));

    DROP POLICY IF EXISTS "Users with edit can insert kpi_targets" ON public.kpi_targets;
    CREATE POLICY "Users with edit can insert kpi_targets"
      ON public.kpi_targets FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can update kpi_targets" ON public.kpi_targets;
    CREATE POLICY "Users with edit can update kpi_targets"
      ON public.kpi_targets FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can delete kpi_targets" ON public.kpi_targets;
    CREATE POLICY "Users with edit can delete kpi_targets"
      ON public.kpi_targets FOR DELETE TO authenticated
      USING (public.current_user_has_permission('edit'));
  ELSE
    DROP POLICY IF EXISTS "Authenticated read kpi_targets" ON public.kpi_targets;
    CREATE POLICY "Authenticated read kpi_targets"
      ON public.kpi_targets FOR SELECT TO authenticated USING (true);

    DROP POLICY IF EXISTS "Authenticated all kpi_targets" ON public.kpi_targets;
    CREATE POLICY "Authenticated all kpi_targets"
      ON public.kpi_targets FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;
