-- ============================================================================
-- Migración Fase 5: Índices Analíticos para Comparativas y Eficiencia
-- Fecha: 2026-12-28
-- Segura e idempotente: NO elimina datos existentes ni altera políticas RLS.
-- ============================================================================

-- 1. Optimizar comparativas por operador y rango de fechas (producción)
CREATE INDEX IF NOT EXISTS idx_daily_reports_operator_date
  ON public.daily_reports (operator_name, report_date DESC)
  WHERE report_type = 'produccion';

-- 2. Optimizar filtros cruzados por fecha, turno y tipo de reporte
CREATE INDEX IF NOT EXISTS idx_daily_reports_date_shift_type
  ON public.daily_reports (report_date DESC, shift, report_type);

-- 3. Optimizar comparativas cruzadas de línea, producto y paradas
CREATE INDEX IF NOT EXISTS idx_production_stops_line_product_has_stop
  ON public.production_stops (line_code, product_name, has_stop, downtime_minutes);
