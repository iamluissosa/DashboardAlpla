-- ============================================================================
-- Migración idempotente: Actualiza la tabla public.operators con grupos, roles,
-- horarios y rotación de 4to grupo para operadores, electrónico y supervisor.
-- Ejecuta este script en: Supabase -> SQL Editor -> Run
-- ============================================================================

ALTER TABLE public.operators
  ADD COLUMN IF NOT EXISTS role_label TEXT NOT NULL DEFAULT 'Operador',
  ADD COLUMN IF NOT EXISTS work_group TEXT,
  ADD COLUMN IF NOT EXISTS shift_schedule TEXT NOT NULL DEFAULT 'Mañana: 6:00 am a 6:00 pm · Noche: 6:00 pm a 6:00 am',
  ADD COLUMN IF NOT EXISTS rotation_pattern TEXT NOT NULL DEFAULT '4to grupo (2 días de día, 2 días de noche, 4 días de descanso)';

ALTER TABLE public.operators
  DROP CONSTRAINT IF EXISTS operators_role_check;

ALTER TABLE public.operators
  ADD CONSTRAINT operators_role_check
  CHECK (role IN ('operador', 'electronico', 'electromecanico_supervisor', 'tecnico', 'supervisor'));

-- Desactivar el registro genérico previo si existe, sin romper reportes históricos
UPDATE public.operators
SET is_active = false
WHERE full_name = 'Equipo Mantenimiento';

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

-- Verificación de registros actualizados
SELECT full_name, work_group, role, role_label, shift_schedule, rotation_pattern, is_active
FROM public.operators
ORDER BY work_group NULLS LAST, full_name;
