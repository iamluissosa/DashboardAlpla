-- ============================================================================
-- Migración: Recetas de Transportador por Línea/Producto/Fecha/Turno y BPH
-- Fecha: 2026-12-30
-- Propósito:
--   1. Agregar tasa de producción nominal (botellas/hora) tanto por línea
--      (default_bph) como por combinación línea + producto (target_bph).
--   2. Almacenar recetas de transportador replicables (formato físico L08)
--      consultables por fecha y turno, incluso en líneas sin paradas.
-- Segura e idempotente: NO elimina datos existentes.
-- ============================================================================

-- 1. Tasa de producción nominal (Botellas por Hora)
ALTER TABLE public.production_lines
  ADD COLUMN IF NOT EXISTS default_bph NUMERIC(10,2)
    CHECK (default_bph IS NULL OR default_bph >= 0);

ALTER TABLE public.line_products
  ADD COLUMN IF NOT EXISTS target_bph NUMERIC(10,2)
    CHECK (target_bph IS NULL OR target_bph >= 0);

-- 2. Cabecera de recetas de transportador
CREATE TABLE IF NOT EXISTS public.conveyor_recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  line_id UUID NOT NULL REFERENCES public.production_lines(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  reference_name TEXT,                           -- ej: 'Receta Dicerna'
  recipe_date DATE NOT NULL DEFAULT CURRENT_DATE, -- fecha de registro/vigencia para consulta histórica
  shift TEXT CHECK (shift IS NULL OR shift IN ('diurno', 'vespertino', 'nocturno')),
  effective_period TEXT NOT NULL,                -- ej: '02/10/26' o '2026-10'
  status TEXT NOT NULL DEFAULT 'activa'
    CHECK (status IN ('borrador', 'activa', 'archivada')),
  motor_count INTEGER NOT NULL DEFAULT 32
    CHECK (motor_count BETWEEN 1 AND 100),
  target_bph NUMERIC(10,2)
    CHECK (target_bph IS NULL OR target_bph >= 0),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Solo una receta activa vigente por combinación Línea + Producto
CREATE UNIQUE INDEX IF NOT EXISTS uq_conveyor_recipes_active_line_product
  ON public.conveyor_recipes (line_id, product_id)
  WHERE status = 'activa';

-- Índices para consulta rápida por fecha, turno, línea y producto
CREATE INDEX IF NOT EXISTS idx_conveyor_recipes_date_shift
  ON public.conveyor_recipes (recipe_date DESC, shift);

CREATE INDEX IF NOT EXISTS idx_conveyor_recipes_line_product
  ON public.conveyor_recipes (line_id, product_id, status);

-- 3. Filas de la receta por motor (replica exacta del formato físico L08)
CREATE TABLE IF NOT EXISTS public.conveyor_recipe_rows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id UUID NOT NULL REFERENCES public.conveyor_recipes(id) ON DELETE CASCADE,
  motor_number INTEGER NOT NULL CHECK (motor_number BETWEEN 1 AND 100),
  -- VALORES HMI
  hmi_vr NUMERIC(6,2) CHECK (hmi_vr IS NULL OR hmi_vr >= 0),
  hmi_v_minus NUMERIC(6,2) CHECK (hmi_v_minus IS NULL OR hmi_v_minus >= 0),
  hmi_v_plus NUMERIC(6,2) CHECK (hmi_v_plus IS NULL OR hmi_v_plus >= 0),
  hmi_v_plus_plus NUMERIC(6,2) CHECK (hmi_v_plus_plus IS NULL OR hmi_v_plus_plus >= 0),
  -- SENSORES
  sensor_logic TEXT,
  -- TIEMPOS (unidades pendientes por definir: campos numéricos flexibles)
  time_t1 NUMERIC(8,2) CHECK (time_t1 IS NULL OR time_t1 >= 0),
  time_t2 NUMERIC(8,2) CHECK (time_t2 IS NULL OR time_t2 >= 0),
  time_t3 NUMERIC(8,2) CHECK (time_t3 IS NULL OR time_t3 >= 0),
  time_t4 NUMERIC(8,2) CHECK (time_t4 IS NULL OR time_t4 >= 0),
  UNIQUE (recipe_id, motor_number)
);

CREATE INDEX IF NOT EXISTS idx_conveyor_recipe_rows_recipe_id
  ON public.conveyor_recipe_rows (recipe_id);

-- 4. Trigger de actualización automática de updated_at
CREATE OR REPLACE FUNCTION public.set_conveyor_recipes_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_conveyor_recipes_updated_at ON public.conveyor_recipes;
CREATE TRIGGER trg_conveyor_recipes_updated_at
  BEFORE UPDATE ON public.conveyor_recipes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_conveyor_recipes_updated_at();

-- 5. Seguridad RLS
ALTER TABLE public.conveyor_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conveyor_recipe_rows ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'current_user_has_permission'
  ) THEN
    -- conveyor_recipes
    DROP POLICY IF EXISTS "Users with view can read conveyor_recipes" ON public.conveyor_recipes;
    CREATE POLICY "Users with view can read conveyor_recipes"
      ON public.conveyor_recipes FOR SELECT TO authenticated
      USING (public.current_user_has_permission('view'));

    DROP POLICY IF EXISTS "Users with edit can insert conveyor_recipes" ON public.conveyor_recipes;
    CREATE POLICY "Users with edit can insert conveyor_recipes"
      ON public.conveyor_recipes FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can update conveyor_recipes" ON public.conveyor_recipes;
    CREATE POLICY "Users with edit can update conveyor_recipes"
      ON public.conveyor_recipes FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can delete conveyor_recipes" ON public.conveyor_recipes;
    CREATE POLICY "Users with edit can delete conveyor_recipes"
      ON public.conveyor_recipes FOR DELETE TO authenticated
      USING (public.current_user_has_permission('edit'));

    -- conveyor_recipe_rows
    DROP POLICY IF EXISTS "Users with view can read conveyor_recipe_rows" ON public.conveyor_recipe_rows;
    CREATE POLICY "Users with view can read conveyor_recipe_rows"
      ON public.conveyor_recipe_rows FOR SELECT TO authenticated
      USING (public.current_user_has_permission('view'));

    DROP POLICY IF EXISTS "Users with edit can insert conveyor_recipe_rows" ON public.conveyor_recipe_rows;
    CREATE POLICY "Users with edit can insert conveyor_recipe_rows"
      ON public.conveyor_recipe_rows FOR INSERT TO authenticated
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can update conveyor_recipe_rows" ON public.conveyor_recipe_rows;
    CREATE POLICY "Users with edit can update conveyor_recipe_rows"
      ON public.conveyor_recipe_rows FOR UPDATE TO authenticated
      USING (public.current_user_has_permission('edit'))
      WITH CHECK (public.current_user_has_permission('edit'));

    DROP POLICY IF EXISTS "Users with edit can delete conveyor_recipe_rows" ON public.conveyor_recipe_rows;
    CREATE POLICY "Users with edit can delete conveyor_recipe_rows"
      ON public.conveyor_recipe_rows FOR DELETE TO authenticated
      USING (public.current_user_has_permission('edit'));
  ELSE
    DROP POLICY IF EXISTS "Authenticated read conveyor_recipes" ON public.conveyor_recipes;
    CREATE POLICY "Authenticated read conveyor_recipes"
      ON public.conveyor_recipes FOR SELECT TO authenticated USING (true);

    DROP POLICY IF EXISTS "Authenticated all conveyor_recipes" ON public.conveyor_recipes;
    CREATE POLICY "Authenticated all conveyor_recipes"
      ON public.conveyor_recipes FOR ALL TO authenticated USING (true) WITH CHECK (true);

    DROP POLICY IF EXISTS "Authenticated read conveyor_recipe_rows" ON public.conveyor_recipe_rows;
    CREATE POLICY "Authenticated read conveyor_recipe_rows"
      ON public.conveyor_recipe_rows FOR SELECT TO authenticated USING (true);

    DROP POLICY IF EXISTS "Authenticated all conveyor_recipe_rows" ON public.conveyor_recipe_rows;
    CREATE POLICY "Authenticated all conveyor_recipe_rows"
      ON public.conveyor_recipe_rows FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;
