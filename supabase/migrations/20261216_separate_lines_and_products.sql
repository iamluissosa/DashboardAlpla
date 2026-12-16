-- ============================================================================
-- Migración: Separación de Líneas de Producción y Catálogo de Productos
-- Fecha: 2026-12-16
-- Segura e idempotente: NO elimina datos existentes.
-- ============================================================================

-- 1. Crear tabla catálogo de productos
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Crear tabla relación N:M entre líneas y productos
CREATE TABLE IF NOT EXISTS public.line_products (
  line_id UUID NOT NULL REFERENCES public.production_lines(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (line_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_line_products_product_id
  ON public.line_products (product_id);

-- 3. Poblar `products` sin duplicar ni borrar datos existentes
-- 3a. Desde `production_lines.default_product` (si la columna aún existe)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'production_lines'
      AND column_name = 'default_product'
  ) THEN
    INSERT INTO public.products (name)
    SELECT DISTINCT trim(default_product)
    FROM public.production_lines
    WHERE default_product IS NOT NULL AND trim(default_product) <> ''
    ON CONFLICT (name) DO NOTHING;

    INSERT INTO public.line_products (line_id, product_id, is_default)
    SELECT pl.id, p.id, true
    FROM public.production_lines pl
    JOIN public.products p ON p.name = trim(pl.default_product)
    WHERE pl.default_product IS NOT NULL AND trim(pl.default_product) <> ''
    ON CONFLICT (line_id, product_id) DO UPDATE SET is_default = true;

    -- Permitir insertar nuevas líneas sin exigir `default_product`
    ALTER TABLE public.production_lines ALTER COLUMN default_product DROP NOT NULL;
  END IF;
END $$;

-- 3b. Desde `production_stops.product_name` (productos históricos ya cargados)
INSERT INTO public.products (name)
SELECT DISTINCT trim(product_name)
FROM public.production_stops
WHERE product_name IS NOT NULL AND trim(product_name) <> ''
ON CONFLICT (name) DO NOTHING;

-- 3c. Asociar en `line_products` combinaciones reales usadas en `production_stops`
INSERT INTO public.line_products (line_id, product_id, is_default)
SELECT DISTINCT pl.id, p.id, false
FROM public.production_stops ps
JOIN public.production_lines pl ON pl.code = ps.line_code
JOIN public.products p ON p.name = trim(ps.product_name)
WHERE ps.product_name IS NOT NULL AND trim(ps.product_name) <> ''
ON CONFLICT (line_id, product_id) DO NOTHING;

-- 4. Agregar columna `product_id` a `production_stops` y enlazar registros existentes
ALTER TABLE public.production_stops
  ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES public.products(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_production_stops_product_id
  ON public.production_stops (product_id);

-- Backfill no destructivo en `production_stops` (solo filas con NULL)
UPDATE public.production_stops ps
SET product_id = p.id
FROM public.products p
WHERE ps.product_id IS NULL
  AND trim(ps.product_name) = p.name;

UPDATE public.production_stops ps
SET line_id = pl.id
FROM public.production_lines pl
WHERE ps.line_id IS NULL
  AND ps.line_code = pl.code;

-- 5. Seguridad RLS para las nuevas tablas
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.line_products ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'current_user_has_permission'
  ) THEN
    DROP POLICY IF EXISTS "Users with view can read products" ON public.products;
    CREATE POLICY "Users with view can read products"
      ON public.products FOR SELECT TO authenticated
      USING (public.current_user_has_permission('view'));

    DROP POLICY IF EXISTS "Users with view can read line_products" ON public.line_products;
    CREATE POLICY "Users with view can read line_products"
      ON public.line_products FOR SELECT TO authenticated
      USING (public.current_user_has_permission('view'));
  ELSE
    DROP POLICY IF EXISTS "Authenticated read products" ON public.products;
    CREATE POLICY "Authenticated read products"
      ON public.products FOR SELECT TO authenticated USING (true);

    DROP POLICY IF EXISTS "Authenticated read line_products" ON public.line_products;
    CREATE POLICY "Authenticated read line_products"
      ON public.line_products FOR SELECT TO authenticated USING (true);
  END IF;
END $$;
