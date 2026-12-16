-- ============================================================================
-- Alpla · Esquema de Base de Datos en Supabase (PostgreSQL)
-- Control de Reportes Diarios de Producción, Paradas de Motores y Mantenimiento
-- ============================================================================

-- Extensión para UUIDs
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Catálogo de Líneas de Producción
CREATE TABLE IF NOT EXISTS public.production_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,               -- ej: '07', '08', '17', 'fresh'
  name TEXT NOT NULL,                      -- ej: 'Línea 07', 'Línea Fresh'
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1b. Catálogo de Productos
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,               -- ej: 'Agua Nevada 355 ML', 'Coca-Cola 2 Lts'
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1c. Relación N:M entre Líneas y Productos
CREATE TABLE IF NOT EXISTS public.line_products (
  line_id UUID NOT NULL REFERENCES public.production_lines(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (line_id, product_id)
);

-- 2. Catálogo de Operadores, Electrónicos y Supervisores
CREATE TABLE IF NOT EXISTS public.operators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'operador' CHECK (
    role IN ('operador', 'electronico', 'electromecanico_supervisor', 'tecnico', 'supervisor')
  ),
  role_label TEXT NOT NULL DEFAULT 'Operador',
  work_group TEXT,                         -- ej: 'Grupo A', 'Grupo B', 'Grupo C', 'Grupo D'
  shift_schedule TEXT NOT NULL DEFAULT '6:00 am - 6:00 pm / 6:00 pm - 6:00 am',
  rotation_pattern TEXT NOT NULL DEFAULT '4to grupo (2 días de día, 2 días de noche, 4 días de descanso)',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Cabecera de Reportes Diarios (Producción o Mantenimiento)
CREATE TABLE IF NOT EXISTS public.daily_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_date DATE NOT NULL,
  shift TEXT NOT NULL CHECK (shift IN ('diurno', 'vespertino', 'nocturno')),
  report_type TEXT NOT NULL CHECK (report_type IN ('produccion', 'mantenimiento')),
  operator_id UUID REFERENCES public.operators(id) ON DELETE SET NULL,
  operator_name TEXT NOT NULL,
  raw_text TEXT,                           -- Texto original copiado del reporte (trazabilidad)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Detalle de Paradas de Producción por Línea
CREATE TABLE IF NOT EXISTS public.production_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.daily_reports(id) ON DELETE CASCADE,
  line_id UUID REFERENCES public.production_lines(id) ON DELETE SET NULL,
  line_code TEXT NOT NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  has_stop BOOLEAN NOT NULL DEFAULT false, -- false = 'sin reporte' (operación normal)
  motors INTEGER[] NOT NULL DEFAULT '{}',  -- ej: '{4, 10, 11}'
  downtime_minutes INTEGER NOT NULL DEFAULT 0 CHECK (downtime_minutes >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Actividades de Mantenimiento
CREATE TABLE IF NOT EXISTS public.maintenance_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.daily_reports(id) ON DELETE CASCADE,
  line_id UUID REFERENCES public.production_lines(id) ON DELETE SET NULL,
  line_code TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN ('preventivo', 'correctivo', 'limpieza', 'inspeccion', 'ajuste', 'dano_externo')
  ),
  description TEXT NOT NULL,
  motors_affected INTEGER[] NOT NULL DEFAULT '{}',
  all_motors BOOLEAN NOT NULL DEFAULT false,
  is_external_damage BOOLEAN NOT NULL DEFAULT false,
  responsible_party TEXT,                  -- ej: 'FEMSA (montacargas)'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- Índices de Rendimiento (evitar full table scans y optimizar filtros)
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_daily_reports_date_type
  ON public.daily_reports (report_date DESC, report_type);

CREATE INDEX IF NOT EXISTS idx_production_stops_report
  ON public.production_stops (report_id);

CREATE INDEX IF NOT EXISTS idx_production_stops_line
  ON public.production_stops (line_code);

CREATE INDEX IF NOT EXISTS idx_production_stops_product_id
  ON public.production_stops (product_id);

CREATE INDEX IF NOT EXISTS idx_line_products_product_id
  ON public.line_products (product_id);

CREATE INDEX IF NOT EXISTS idx_production_stops_motors_gin
  ON public.production_stops USING GIN (motors);

CREATE INDEX IF NOT EXISTS idx_maintenance_report
  ON public.maintenance_activities (report_id);

CREATE INDEX IF NOT EXISTS idx_maintenance_line_cat
  ON public.maintenance_activities (line_code, category);

-- ============================================================================
-- Vista analítica para métricas rápidas por motor
-- ============================================================================
CREATE OR REPLACE VIEW public.v_motor_stop_summary AS
SELECT
  ps.line_code,
  m.motor_number,
  COUNT(*) AS stop_events,
  SUM(ps.downtime_minutes) AS total_downtime_minutes
FROM public.production_stops ps
CROSS JOIN LATERAL unnest(ps.motors) AS m(motor_number)
WHERE ps.has_stop = true
GROUP BY ps.line_code, m.motor_number
ORDER BY stop_events DESC, total_downtime_minutes DESC;

-- ============================================================================
-- Seguridad por Diseño: Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.production_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.line_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_activities ENABLE ROW LEVEL SECURITY;

-- Políticas para usuarios autenticados (recomendado en producción con Supabase Auth)
CREATE POLICY "Authenticated read production_lines" ON public.production_lines
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read products" ON public.products
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read line_products" ON public.line_products
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read operators" ON public.operators
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated all daily_reports" ON public.daily_reports
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated all production_stops" ON public.production_stops
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated all maintenance_activities" ON public.maintenance_activities
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- NOTA: Si deseas probar inicialmente sin login (solo entorno interno/dev),
-- habilita temporalmente el rol `anon` y retíralo al activar Supabase Auth.
-- CREATE POLICY "Anon dev read daily_reports" ON public.daily_reports FOR SELECT TO anon USING (true);

-- ============================================================================
-- Datos Semilla (Reportes reales del 24/11/26)
-- ============================================================================
INSERT INTO public.production_lines (code, name) VALUES
  ('08', 'Línea 08'),
  ('17', 'Línea 17'),
  ('07', 'Línea 07'),
  ('fresh', 'Línea Fresh')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.products (name) VALUES
  ('Coca-Cola 2 Lts'),
  ('Coca-Cola 1 Lts'),
  ('Agua Nevada 355 ML'),
  ('Fresh 500 ML')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.line_products (line_id, product_id, is_default)
SELECT pl.id, p.id, true
FROM (VALUES
  ('08', 'Coca-Cola 2 Lts'),
  ('17', 'Coca-Cola 1 Lts'),
  ('07', 'Agua Nevada 355 ML'),
  ('fresh', 'Fresh 500 ML')
) AS pairs(line_code, product_name)
JOIN public.production_lines pl ON pl.code = pairs.line_code
JOIN public.products p ON p.name = pairs.product_name
ON CONFLICT (line_id, product_id) DO NOTHING;

INSERT INTO public.operators (
  full_name,
  role,
  role_label,
  work_group,
  shift_schedule,
  rotation_pattern,
  is_active
) VALUES
  (
    'Miguel Fuenmayor',
    'operador',
    'Operador',
    'Grupo A',
    'Mañana: 6:00 am a 6:00 pm · Noche: 6:00 pm a 6:00 am',
    '4to grupo (2 días de día, 2 días de noche, 4 días de descanso)',
    true
  ),
  (
    'Luis Alfredi',
    'operador',
    'Operador',
    'Grupo B',
    'Mañana: 6:00 am a 6:00 pm · Noche: 6:00 pm a 6:00 am',
    '4to grupo (2 días de día, 2 días de noche, 4 días de descanso)',
    true
  ),
  (
    'César Linares',
    'operador',
    'Operador',
    'Grupo C',
    'Mañana: 6:00 am a 6:00 pm · Noche: 6:00 pm a 6:00 am',
    '4to grupo (2 días de día, 2 días de noche, 4 días de descanso)',
    true
  ),
  (
    'Jesús Chirinos',
    'operador',
    'Operador',
    'Grupo D',
    'Mañana: 6:00 am a 6:00 pm · Noche: 6:00 pm a 6:00 am',
    '4to grupo (2 días de día, 2 días de noche, 4 días de descanso)',
    true
  ),
  (
    'Pablo Moreno',
    'electronico',
    'Electrónico',
    NULL,
    '7:00 am a 4:00 pm',
    'Lunes a viernes',
    true
  ),
  (
    'Guillermo Jiménez',
    'electromecanico_supervisor',
    'Electromecánico Supervisor',
    NULL,
    '7:00 am a 4:00 pm',
    'Lunes a viernes',
    true
  )
ON CONFLICT (full_name) DO UPDATE SET
  role = EXCLUDED.role,
  role_label = EXCLUDED.role_label,
  work_group = EXCLUDED.work_group,
  shift_schedule = EXCLUDED.shift_schedule,
  rotation_pattern = EXCLUDED.rotation_pattern,
  is_active = EXCLUDED.is_active;

-- Reporte Mañana 24/11/26
WITH rep_am AS (
  INSERT INTO public.daily_reports (report_date, shift, report_type, operator_name, raw_text)
  VALUES (
    '2026-11-24',
    'diurno',
    'produccion',
    'César Linares',
    'Buenos días producción 24/11/26 - Línea 08 parada motores 4,10,11 (10 min), Línea 17 sin reporte, Línea 07 parada motores 17,19 (6 min).'
  )
  RETURNING id
)
INSERT INTO public.production_stops (report_id, line_code, product_name, has_stop, motors, downtime_minutes)
SELECT id, '08', 'Coca-Cola 2 Lts', true, ARRAY[4,10,11]::integer[], 10 FROM rep_am
UNION ALL
SELECT id, '17', 'Coca-Cola 1 Lts', false, '{}'::integer[], 0 FROM rep_am
UNION ALL
SELECT id, '07', 'Agua Nevada 355 ML', true, ARRAY[17,19]::integer[], 6 FROM rep_am;

-- Reporte Noche 24/11/26
WITH rep_pm AS (
  INSERT INTO public.daily_reports (report_date, shift, report_type, operator_name, raw_text)
  VALUES (
    '2026-11-24',
    'nocturno',
    'produccion',
    'Luis Alfredi',
    'En la noche - Línea 08 parada motores 06,9 (5 min), Línea 17 sin reporte, Línea Fresh sin reporte, Línea 07 parada motores 19,20 (5 min).'
  )
  RETURNING id
)
INSERT INTO public.production_stops (report_id, line_code, product_name, has_stop, motors, downtime_minutes)
SELECT id, '08', 'Coca-Cola 2 Lts', true, ARRAY[6,9]::integer[], 5 FROM rep_pm
UNION ALL
SELECT id, '17', 'Coca-Cola 1 Lts', false, '{}'::integer[], 0 FROM rep_pm
UNION ALL
SELECT id, 'fresh', 'Fresh 500 ML', false, '{}'::integer[], 0 FROM rep_pm
UNION ALL
SELECT id, '07', 'Agua Nevada 355 ML', true, ARRAY[19,20]::integer[], 5 FROM rep_pm;

-- Reporte Mantenimiento Línea 07
WITH rep_mnt AS (
  INSERT INTO public.daily_reports (report_date, shift, report_type, operator_name, raw_text)
  VALUES (
    '2026-11-24',
    'vespertino',
    'mantenimiento',
    'Equipo Mantenimiento',
    'Buenas tardes mantenimiento de hoy línea 07'
  )
  RETURNING id
)
INSERT INTO public.maintenance_activities
  (report_id, line_code, category, description, motors_affected, all_motors, is_external_damage, responsible_party)
SELECT id, '07', 'preventivo', 'Cambio de guatas a todos los motores', '{}'::integer[], true, false, NULL::text FROM rep_mnt
UNION ALL
SELECT id, '07', 'dano_externo', 'Cambio de paral y guía de cuerpo en el tramo del motor 16 (dañado por montacargas de FEMSA con paletas de refresco)', ARRAY[16]::integer[], false, true, 'FEMSA (Montacargas)' FROM rep_mnt
UNION ALL
SELECT id, '07', 'limpieza', 'Limpieza al transportador en el tramo de los motores 01, 02, 03', ARRAY[1,2,3]::integer[], false, false, NULL::text FROM rep_mnt
UNION ALL
SELECT id, '07', 'inspeccion', 'Chequeo del funcionamiento de los sensores y limpieza de espejos', '{}'::integer[], false, false, NULL::text FROM rep_mnt
UNION ALL
SELECT id, '07', 'ajuste', 'Chequeo de velocidades de los motores y ajuste de las mismas', '{}'::integer[], true, false, NULL::text FROM rep_mnt
UNION ALL
SELECT id, '07', 'inspeccion', 'Chequeo del consumo eléctrico de los motores', '{}'::integer[], true, false, NULL::text FROM rep_mnt;
