-- ============================================================================
-- Políticas temporales para operar SIN login (rol `anon` en entorno interno/dev)
-- Copia TODO este contenido y ejecútalo en: Supabase -> SQL Editor -> Run
-- IMPORTANTE: Cuando actives Supabase Auth en producción, elimina estas políticas.
-- ============================================================================

DROP POLICY IF EXISTS "Anon dev read production_lines" ON public.production_lines;
CREATE POLICY "Anon dev read production_lines" ON public.production_lines
  FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Anon dev read products" ON public.products;
CREATE POLICY "Anon dev read products" ON public.products
  FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Anon dev read line_products" ON public.line_products;
CREATE POLICY "Anon dev read line_products" ON public.line_products
  FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Anon dev read operators" ON public.operators;
CREATE POLICY "Anon dev read operators" ON public.operators
  FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Anon dev all daily_reports" ON public.daily_reports;
CREATE POLICY "Anon dev all daily_reports" ON public.daily_reports
  FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anon dev all production_stops" ON public.production_stops;
CREATE POLICY "Anon dev all production_stops" ON public.production_stops
  FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anon dev all maintenance_activities" ON public.maintenance_activities;
CREATE POLICY "Anon dev all maintenance_activities" ON public.maintenance_activities
  FOR ALL TO anon USING (true) WITH CHECK (true);

-- Verificación: debe mostrar las políticas creadas para el rol `anon`
SELECT tablename, policyname, roles, cmd
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;
