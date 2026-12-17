-- ============================================================================
-- Migración Fase 2: Órdenes de Trabajo (CMMS) y Planes Preventivos
-- Fecha: 2026-12-16
-- Segura e idempotente: NO elimina datos existentes.
-- ============================================================================

-- 1. Tabla de Órdenes de Trabajo (Work Orders)
CREATE TABLE IF NOT EXISTS public.work_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code TEXT NOT NULL UNIQUE,
  line_id UUID REFERENCES public.production_lines(id) ON DELETE SET NULL,
  line_code TEXT NOT NULL,
  motor_id UUID REFERENCES public.line_motors(id) ON DELETE SET NULL,
  motor_number INTEGER,
  source_stop_id UUID REFERENCES public.production_stops(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  order_type TEXT NOT NULL DEFAULT 'correctivo' CHECK (
    order_type IN ('preventivo', 'correctivo', 'predictivo', 'mejora', 'dano_externo')
  ),
  priority TEXT NOT NULL DEFAULT 'media' CHECK (
    priority IN ('critica', 'alta', 'media', 'baja')
  ),
  status TEXT NOT NULL DEFAULT 'abierta' CHECK (
    status IN ('abierta', 'en_proceso', 'espera_refaccion', 'resuelta', 'verificada')
  ),
  assigned_to TEXT,
  due_date DATE,
  estimated_minutes INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes >= 0),
  actual_minutes INTEGER CHECK (actual_minutes IS NULL OR actual_minutes >= 0),
  is_external_damage BOOLEAN NOT NULL DEFAULT false,
  responsible_party TEXT,
  resolution_notes TEXT,
  closed_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Tabla de Planes de Mantenimiento Preventivo Programado
CREATE TABLE IF NOT EXISTS public.preventive_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  line_id UUID REFERENCES public.production_lines(id) ON DELETE SET NULL,
  line_code TEXT NOT NULL,
  motor_id UUID REFERENCES public.line_motors(id) ON DELETE SET NULL,
  motor_number INTEGER,
  title TEXT NOT NULL,
  frequency_days INTEGER NOT NULL DEFAULT 30 CHECK (frequency_days > 0),
  next_due_date DATE NOT NULL,
  last_completed_date DATE,
  assigned_to TEXT,
  checklist TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Índices de rendimiento
CREATE INDEX IF NOT EXISTS idx_work_orders_status_priority
  ON public.work_orders (status, priority);

CREATE INDEX IF NOT EXISTS idx_work_orders_line_code
  ON public.work_orders (line_code);

CREATE INDEX IF NOT EXISTS idx_work_orders_motor_id
  ON public.work_orders (motor_id);

CREATE INDEX IF NOT EXISTS idx_preventive_plans_due
  ON public.preventive_plans (next_due_date)
  WHERE is_active = true;

-- 4. Triggers de auditoría (reutiliza touch_audit_fields de Fase 0)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'touch_audit_fields'
  ) THEN
    DROP TRIGGER IF EXISTS trg_work_orders_audit ON public.work_orders;
    CREATE TRIGGER trg_work_orders_audit
      BEFORE UPDATE ON public.work_orders
      FOR EACH ROW
      EXECUTE FUNCTION public.touch_audit_fields();

    DROP TRIGGER IF EXISTS trg_preventive_plans_audit ON public.preventive_plans;
    CREATE TRIGGER trg_preventive_plans_audit
      BEFORE UPDATE ON public.preventive_plans
      FOR EACH ROW
      EXECUTE FUNCTION public.touch_audit_fields();
  END IF;
END $$;

-- 5. Seguridad RLS
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preventive_plans ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'current_user_has_permission'
  ) THEN
    -- work_orders
    DROP POLICY IF EXISTS "Users with view can read work_orders" ON public.work_orders;
    CREATE POLICY "Users with view can read work_orders"
      ON public.work_orders FOR SELECT TO authenticated
      USING (public.current_user_has_permission('view'));

    DROP POLICY IF EXISTS "Users with upload or edit can insert work_orders" ON public.work_orders;
    CREATE POLICY "Users with upload or edit can insert work_orders"
      ON public.work_orders FOR INSERT TO authenticated
      WITH CHECK (
        public.current_user_has_permission('upload')
        OR public.current_user_has_permission('edit')
      );

    DROP POLICY IF EXISTS "Users with edit can update work_orders" ON public.work_orders;
    CREATE POLICY "Users with edit can update work_orders"
      ON public.work_orders FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with delete can delete work_orders" ON public.work_orders;
    CREATE POLICY "Users with delete can delete work_orders"
      ON public.work_orders FOR DELETE TO authenticated
      USING (public.current_user_has_permission('delete'));

    -- preventive_plans
    DROP POLICY IF EXISTS "Users with view can read preventive_plans" ON public.preventive_plans;
    CREATE POLICY "Users with view can read preventive_plans"
      ON public.preventive_plans FOR SELECT TO authenticated
      USING (public.current_user_has_permission('view'));

    DROP POLICY IF EXISTS "Users with edit can insert preventive_plans" ON public.preventive_plans;
    CREATE POLICY "Users with edit can insert preventive_plans"
      ON public.preventive_plans FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can update preventive_plans" ON public.preventive_plans;
    CREATE POLICY "Users with edit can update preventive_plans"
      ON public.preventive_plans FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with delete can delete preventive_plans" ON public.preventive_plans;
    CREATE POLICY "Users with delete can delete preventive_plans"
      ON public.preventive_plans FOR DELETE TO authenticated
      USING (public.current_user_has_permission('delete'));
  ELSE
    DROP POLICY IF EXISTS "Authenticated all work_orders" ON public.work_orders;
    CREATE POLICY "Authenticated all work_orders"
      ON public.work_orders FOR ALL TO authenticated USING (true) WITH CHECK (true);

    DROP POLICY IF EXISTS "Authenticated all preventive_plans" ON public.preventive_plans;
    CREATE POLICY "Authenticated all preventive_plans"
      ON public.preventive_plans FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;
