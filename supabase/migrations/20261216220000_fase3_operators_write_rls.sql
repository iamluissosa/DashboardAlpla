-- ============================================================================
-- Migración Fase 3: Políticas RLS de escritura para Catálogo de Personal
-- Fecha: 2026-12-16
-- Segura e idempotente: NO elimina datos existentes.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'current_user_has_permission'
  ) THEN
    DROP POLICY IF EXISTS "Users with edit can insert operators" ON public.operators;
    CREATE POLICY "Users with edit can insert operators"
      ON public.operators FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can update operators" ON public.operators;
    CREATE POLICY "Users with edit can update operators"
      ON public.operators FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with delete can delete operators" ON public.operators;
    CREATE POLICY "Users with delete can delete operators"
      ON public.operators FOR DELETE TO authenticated
      USING (public.current_user_has_permission('delete'));
  END IF;
END $$;
