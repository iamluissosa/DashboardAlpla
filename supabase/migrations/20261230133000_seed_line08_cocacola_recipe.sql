-- ============================================================================
-- Migración: Precarga de Receta Real Línea 08 — Coca-Cola 2 Lts (Dicerna)
-- Fecha: 2026-12-30
-- Valores confirmados:
--   Motor 11: VR 49.4, V- 56.0
--   Motor 15: VR 42.0, V- 58.0
--   Motor 23: VR 49.7, V- 54.0
-- Segura e idempotente: no duplica la receta si ya existe.
-- ============================================================================

DO $$
DECLARE
  v_line_id UUID;
  v_product_id UUID;
  v_recipe_id UUID;
BEGIN
  -- Localizar Línea 08
  SELECT id INTO v_line_id
  FROM public.production_lines
  WHERE code = '08'
  LIMIT 1;

  IF v_line_id IS NULL THEN
    INSERT INTO public.production_lines (code, name, is_active)
    VALUES ('08', 'Línea 08', true)
    RETURNING id INTO v_line_id;
  END IF;

  -- Localizar producto Coca-Cola 2 Lts (tolerante a formato de nombre)
  SELECT id INTO v_product_id
  FROM public.products
  WHERE lower(replace(name, '-', ' ')) LIKE '%coca%cola%2%'
     OR lower(name) LIKE '%cocacola%2%'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_product_id IS NULL THEN
    INSERT INTO public.products (name, is_active)
    VALUES ('Coca-Cola 2 Lts', true)
    RETURNING id INTO v_product_id;
  END IF;

  -- Asegurar asociación Línea 08 <-> Coca-Cola 2 Lts
  INSERT INTO public.line_products (line_id, product_id, is_default)
  VALUES (v_line_id, v_product_id, true)
  ON CONFLICT (line_id, product_id) DO NOTHING;

  -- Buscar si ya existe esta receta (por fecha, línea, producto o referencia)
  SELECT id INTO v_recipe_id
  FROM public.conveyor_recipes
  WHERE line_id = v_line_id
    AND product_id = v_product_id
    AND (
      (recipe_date = '2026-10-02' AND reference_name = 'Receta Dicerna')
      OR status = 'activa'
    )
  ORDER BY CASE WHEN status = 'activa' THEN 0 ELSE 1 END
  LIMIT 1;

  IF v_recipe_id IS NULL THEN
    INSERT INTO public.conveyor_recipes (
      line_id,
      product_id,
      reference_name,
      recipe_date,
      shift,
      effective_period,
      status,
      motor_count,
      notes
    ) VALUES (
      v_line_id,
      v_product_id,
      'Receta Dicerna',
      '2026-10-02',
      'diurno',
      '02/10/26',
      'activa',
      32,
      'Transcrita de la hoja física RECETAS TRANSPORTADOR — ALPLA de Venezuela (Línea 08). Valores 11, 15 y 23 confirmados por usuario.'
    )
    RETURNING id INTO v_recipe_id;
  END IF;

  -- Upsert de las 32 filas de la receta (motores 1..30 cargados, 31..32 en blanco)
  INSERT INTO public.conveyor_recipe_rows (
    recipe_id,
    motor_number,
    hmi_vr,
    hmi_v_minus,
    hmi_v_plus,
    hmi_v_plus_plus,
    sensor_logic,
    time_t1,
    time_t2,
    time_t3,
    time_t4
  ) VALUES
    (v_recipe_id,  1, 54.0, 56.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id,  2, 52.0, 54.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id,  3, 54.0, 56.0, 58.0, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id,  4, 45.0, 54.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id,  5, 47.4, 49.7, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id,  6, 47.4, 52.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id,  7, 47.4, 49.4, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id,  8, 49.7, 54.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id,  9, 47.4, 56.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 10, 47.4, 54.0, 56.0, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 11, 49.4, 56.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 12, 56.0, 58.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 13, 54.0, 56.0, 58.0, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 14, 56.0, 58.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 15, 42.0, 58.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 16, 49.7, 54.0, 56.0, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 17, 49.7, 56.0, 58.0, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 18, 47.4, 49.7, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 19, 49.7, 54.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 20, 49.7, 58.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 21, 52.0, 58.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 22, 49.7, 58.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 23, 49.7, 54.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 24, 36.0, 39.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 25, 54.0, 60.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 26, 56.0, 60.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 27, 47.7, 49.7, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 28, 47.7, 49.7, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 29, 49.7, 54.0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 30, 47.7, 49.7, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 31, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    (v_recipe_id, 32, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)
  ON CONFLICT (recipe_id, motor_number) DO UPDATE SET
    hmi_vr = EXCLUDED.hmi_vr,
    hmi_v_minus = EXCLUDED.hmi_v_minus,
    hmi_v_plus = EXCLUDED.hmi_v_plus,
    hmi_v_plus_plus = EXCLUDED.hmi_v_plus_plus;
END $$;
