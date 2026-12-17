-- ============================================================================
-- Migración Fase 1: KPIs Industriales, Causa Raíz, Velocidad en Falla y Relevo
-- Fecha: 2026-12-16
-- Segura e idempotente: NO elimina datos existentes.
-- ============================================================================

-- 1. Duración programada del turno y estado de Entrega de Turno (Shift Handover)
ALTER TABLE public.daily_reports
  ADD COLUMN IF NOT EXISTS shift_duration_minutes INTEGER NOT NULL DEFAULT 720
    CHECK (shift_duration_minutes > 0),
  ADD COLUMN IF NOT EXISTS handover_status TEXT NOT NULL DEFAULT 'abierto'
    CHECK (handover_status IN ('abierto', 'entregado', 'recibido')),
  ADD COLUMN IF NOT EXISTS handover_notes TEXT,
  ADD COLUMN IF NOT EXISTS handover_signed_by TEXT,
  ADD COLUMN IF NOT EXISTS handover_signed_at TIMESTAMPTZ;

-- 2. Tipificación de causa raíz y velocidad del motor al momento de la parada
ALTER TABLE public.production_stops
  ADD COLUMN IF NOT EXISTS stop_category TEXT NOT NULL DEFAULT 'mecanica'
    CHECK (
      stop_category IN (
        'mecanica',
        'electrica',
        'neumatica',
        'proceso_calidad',
        'cambio_formato',
        'insumos',
        'externo',
        'otro'
      )
    ),
  ADD COLUMN IF NOT EXISTS root_cause TEXT,
  ADD COLUMN IF NOT EXISTS speed_tier_at_stop TEXT
    CHECK (speed_tier_at_stop IS NULL OR speed_tier_at_stop IN ('baja', 'media', 'alta'));

-- 3. Índices analíticos para Pareto de causas y correlación por velocidad
CREATE INDEX IF NOT EXISTS idx_production_stops_category
  ON public.production_stops (stop_category)
  WHERE has_stop = true;

CREATE INDEX IF NOT EXISTS idx_production_stops_speed_tier
  ON public.production_stops (speed_tier_at_stop)
  WHERE has_stop = true AND speed_tier_at_stop IS NOT NULL;
