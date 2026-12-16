-- ============================================================================
-- Políticas de Producción: desactiva el acceso anónimo (`anon`)
-- Ejecuta este script en: Supabase -> SQL Editor -> Run
-- Deja activas únicamente las políticas `authenticated` de `schema.sql`.
-- ============================================================================

DROP POLICY IF EXISTS "Anon dev read production_lines" ON public.production_lines;
DROP POLICY IF EXISTS "Anon dev read products" ON public.products;
DROP POLICY IF EXISTS "Anon dev read line_products" ON public.line_products;
DROP POLICY IF EXISTS "Anon dev read operators" ON public.operators;
DROP POLICY IF EXISTS "Anon dev all daily_reports" ON public.daily_reports;
DROP POLICY IF EXISTS "Anon dev all production_stops" ON public.production_stops;
DROP POLICY IF EXISTS "Anon dev all maintenance_activities" ON public.maintenance_activities;

-- Verificación: solo deben aparecer políticas para el rol `authenticated`
SELECT tablename, policyname, roles, cmd
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;
