-- ============================================================================
-- Migración Fase 4: Bitácora de Auditoría (audit_logs) e Ingesta Asistida
-- Fecha: 2026-12-16
-- Segura e idempotente: NO elimina datos existentes.
-- ============================================================================

-- 1. Tabla transversal de auditoría
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  old_data JSONB,
  new_data JSONB,
  performed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  performed_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_table_action
  ON public.audit_logs (table_name, action);

-- 2. Función de trigger de auditoría automática
CREATE OR REPLACE FUNCTION public.record_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_email TEXT;
  v_record_id TEXT;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NOT NULL THEN
    SELECT email INTO v_email FROM public.app_users WHERE id = v_user_id;
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_record_id := COALESCE((to_jsonb(OLD) ->> 'id'), '');
    INSERT INTO public.audit_logs (
      table_name, record_id, action, old_data, new_data, performed_by, performed_by_email
    )
    VALUES (
      TG_TABLE_NAME, v_record_id, 'DELETE', to_jsonb(OLD), NULL, v_user_id, v_email
    );
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    v_record_id := COALESCE((to_jsonb(NEW) ->> 'id'), '');
    INSERT INTO public.audit_logs (
      table_name, record_id, action, old_data, new_data, performed_by, performed_by_email
    )
    VALUES (
      TG_TABLE_NAME, v_record_id, 'UPDATE', to_jsonb(OLD), to_jsonb(NEW), v_user_id, v_email
    );
    RETURN NEW;
  ELSE
    v_record_id := COALESCE((to_jsonb(NEW) ->> 'id'), '');
    INSERT INTO public.audit_logs (
      table_name, record_id, action, old_data, new_data, performed_by, performed_by_email
    )
    VALUES (
      TG_TABLE_NAME, v_record_id, 'INSERT', NULL, to_jsonb(NEW), v_user_id, v_email
    );
    RETURN NEW;
  END IF;
END;
$$;

-- 3. Adjuntar triggers a las tablas operativas principales
DROP TRIGGER IF EXISTS trg_audit_daily_reports ON public.daily_reports;
CREATE TRIGGER trg_audit_daily_reports
  AFTER INSERT OR UPDATE OR DELETE ON public.daily_reports
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_production_stops ON public.production_stops;
CREATE TRIGGER trg_audit_production_stops
  AFTER INSERT OR UPDATE OR DELETE ON public.production_stops
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_maintenance_activities ON public.maintenance_activities;
CREATE TRIGGER trg_audit_maintenance_activities
  AFTER INSERT OR UPDATE OR DELETE ON public.maintenance_activities
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_line_motors ON public.line_motors;
CREATE TRIGGER trg_audit_line_motors
  AFTER INSERT OR UPDATE OR DELETE ON public.line_motors
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_work_orders ON public.work_orders;
CREATE TRIGGER trg_audit_work_orders
  AFTER INSERT OR UPDATE OR DELETE ON public.work_orders
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_preventive_plans ON public.preventive_plans;
CREATE TRIGGER trg_audit_preventive_plans
  AFTER INSERT OR UPDATE OR DELETE ON public.preventive_plans
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- 4. Bandeja de borradores entrantes (Webhook WhatsApp / Ingesta asistida)
CREATE TABLE IF NOT EXISTS public.incoming_report_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_channel TEXT NOT NULL DEFAULT 'whatsapp' CHECK (
    source_channel IN ('whatsapp', 'api', 'manual')
  ),
  sender_name TEXT,
  raw_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendiente' CHECK (
    status IN ('pendiente', 'aprobado', 'descartado')
  ),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_incoming_drafts_status_created
  ON public.incoming_report_drafts (status, created_at DESC);

-- 5. Seguridad RLS
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incoming_report_drafts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'is_current_user_admin'
  ) THEN
    DROP POLICY IF EXISTS "Admins can read audit_logs" ON public.audit_logs;
    CREATE POLICY "Admins can read audit_logs"
      ON public.audit_logs FOR SELECT TO authenticated
      USING (public.is_current_user_admin());
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'current_user_has_permission'
  ) THEN
    DROP POLICY IF EXISTS "Users with view can read incoming_report_drafts" ON public.incoming_report_drafts;
    CREATE POLICY "Users with view can read incoming_report_drafts"
      ON public.incoming_report_drafts FOR SELECT TO authenticated
      USING (public.current_user_has_permission('view'));

    DROP POLICY IF EXISTS "Users with upload can insert incoming_report_drafts" ON public.incoming_report_drafts;
    CREATE POLICY "Users with upload can insert incoming_report_drafts"
      ON public.incoming_report_drafts FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('upload'));

    DROP POLICY IF EXISTS "Users with upload or edit can update incoming_report_drafts" ON public.incoming_report_drafts;
    CREATE POLICY "Users with upload or edit can update incoming_report_drafts"
      ON public.incoming_report_drafts FOR UPDATE TO authenticated
      USING (
        public.current_user_has_permission('upload')
        OR public.current_user_has_permission('edit')
      )
      WITH CHECK (
        public.current_user_has_permission('upload')
        OR public.current_user_has_permission('edit')
      );

    DROP POLICY IF EXISTS "Users with delete can delete incoming_report_drafts" ON public.incoming_report_drafts;
    CREATE POLICY "Users with delete can delete incoming_report_drafts"
      ON public.incoming_report_drafts FOR DELETE TO authenticated
      USING (public.current_user_has_permission('delete'));
  END IF;
END $$;
