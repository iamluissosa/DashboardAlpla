-- ============================================================================
-- Migración Fase 0: Endurecimiento RLS, Trazabilidad de Auditoría e Índices
-- Fecha: 2026-12-16
-- Segura e idempotente: NO elimina datos existentes.
-- ============================================================================

-- 1. Columnas de trazabilidad (created_by, updated_by, updated_at)
ALTER TABLE public.daily_reports
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.production_stops
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.maintenance_activities
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.line_motors
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- 2. Trigger reutilizable para actualizar updated_at y updated_by en modificaciones
CREATE OR REPLACE FUNCTION public.touch_audit_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  IF auth.uid() IS NOT NULL THEN
    NEW.updated_by = auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_daily_reports_audit ON public.daily_reports;
CREATE TRIGGER trg_daily_reports_audit
  BEFORE UPDATE ON public.daily_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_audit_fields();

DROP TRIGGER IF EXISTS trg_production_stops_audit ON public.production_stops;
CREATE TRIGGER trg_production_stops_audit
  BEFORE UPDATE ON public.production_stops
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_audit_fields();

DROP TRIGGER IF EXISTS trg_maintenance_activities_audit ON public.maintenance_activities;
CREATE TRIGGER trg_maintenance_activities_audit
  BEFORE UPDATE ON public.maintenance_activities
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_audit_fields();

DROP TRIGGER IF EXISTS trg_line_motors_audit ON public.line_motors;
CREATE TRIGGER trg_line_motors_audit
  BEFORE UPDATE ON public.line_motors
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_audit_fields();

-- 3. Índices compuestos para consultas filtradas y paginación en servidor
CREATE INDEX IF NOT EXISTS idx_daily_reports_date_created
  ON public.daily_reports (report_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_daily_reports_shift_date
  ON public.daily_reports (shift, report_date DESC);

-- 4. Limpieza preventiva de políticas permisivas heredadas (si existieran)
DROP POLICY IF EXISTS "Authenticated all daily_reports" ON public.daily_reports;
DROP POLICY IF EXISTS "Authenticated all production_stops" ON public.production_stops;
DROP POLICY IF EXISTS "Authenticated all maintenance_activities" ON public.maintenance_activities;
DROP POLICY IF EXISTS "Anon dev read daily_reports" ON public.daily_reports;
DROP POLICY IF EXISTS "Anon dev read production_stops" ON public.production_stops;
DROP POLICY IF EXISTS "Anon dev read maintenance_activities" ON public.maintenance_activities;
DROP POLICY IF EXISTS "Anon dev read operators" ON public.operators;
DROP POLICY IF EXISTS "Anon dev read production_lines" ON public.production_lines;
DROP POLICY IF EXISTS "Anon dev read products" ON public.products;
DROP POLICY IF EXISTS "Anon dev read line_products" ON public.line_products;
