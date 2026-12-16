-- ============================================================================
-- Migración: Políticas RLS de escritura para Líneas de Producción y Productos
-- Fecha: 2026-12-16
-- Requiere permiso 'edit' (o 'is_admin = true') en public.app_users.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'current_user_has_permission'
  ) THEN
    -- production_lines
    DROP POLICY IF EXISTS "Users with edit can insert production_lines" ON public.production_lines;
    CREATE POLICY "Users with edit can insert production_lines"
      ON public.production_lines FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can update production_lines" ON public.production_lines;
    CREATE POLICY "Users with edit can update production_lines"
      ON public.production_lines FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can delete production_lines" ON public.production_lines;
    CREATE POLICY "Users with edit can delete production_lines"
      ON public.production_lines FOR DELETE TO authenticated
      USING (public.current_user_has_permission('edit'));

    -- products
    DROP POLICY IF EXISTS "Users with edit can insert products" ON public.products;
    CREATE POLICY "Users with edit can insert products"
      ON public.products FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can update products" ON public.products;
    CREATE POLICY "Users with edit can update products"
      ON public.products FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can delete products" ON public.products;
    CREATE POLICY "Users with edit can delete products"
      ON public.products FOR DELETE TO authenticated
      USING (public.current_user_has_permission('edit'));

    -- line_products
    DROP POLICY IF EXISTS "Users with edit can insert line_products" ON public.line_products;
    CREATE POLICY "Users with edit can insert line_products"
      ON public.line_products FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can update line_products" ON public.line_products;
    CREATE POLICY "Users with edit can update line_products"
      ON public.line_products FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can delete line_products" ON public.line_products;
    CREATE POLICY "Users with edit can delete line_products"
      ON public.line_products FOR DELETE TO authenticated
      USING (public.current_user_has_permission('edit'));
  END IF;
END $$;
