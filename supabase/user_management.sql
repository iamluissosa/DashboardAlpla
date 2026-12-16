-- ============================================================================
-- Alpla · Módulo de Administración de Usuarios y Permisos
-- Tabla public.app_users, trigger de registro, funciones RLS y políticas
-- ============================================================================

-- 1. Tabla de perfiles y permisos de acceso al dashboard
CREATE TABLE IF NOT EXISTS public.app_users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  can_view BOOLEAN NOT NULL DEFAULT true,
  can_upload BOOLEAN NOT NULL DEFAULT false,
  can_edit BOOLEAN NOT NULL DEFAULT false,
  can_delete BOOLEAN NOT NULL DEFAULT false,
  is_admin BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_users_email ON public.app_users (email);
CREATE INDEX IF NOT EXISTS idx_app_users_active ON public.app_users (is_active);

-- 2. Trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION public.set_app_users_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_app_users_updated_at ON public.app_users;
CREATE TRIGGER trg_app_users_updated_at
  BEFORE UPDATE ON public.app_users
  FOR EACH ROW
  EXECUTE FUNCTION public.set_app_users_updated_at();

-- 3. Trigger para sincronizar automáticamente usuarios creados desde Supabase Auth
-- Si es el primer usuario registrado en app_users, se le asigna rol Administrador.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  has_existing_users BOOLEAN;
  resolved_name TEXT;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.app_users LIMIT 1) INTO has_existing_users;

  resolved_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    SPLIT_PART(COALESCE(NEW.email, 'usuario'), '@', 1)
  );

  INSERT INTO public.app_users (
    id,
    email,
    full_name,
    can_view,
    can_upload,
    can_edit,
    can_delete,
    is_admin,
    is_active
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    resolved_name,
    true,
    NOT has_existing_users,
    NOT has_existing_users,
    NOT has_existing_users,
    NOT has_existing_users,
    true
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- 4. Backfill seguro para usuarios ya existentes en auth.users
-- El primer usuario por fecha de creación queda como Administrador.
WITH ranked_auth_users AS (
  SELECT
    u.id,
    u.email,
    COALESCE(
      NULLIF(TRIM(u.raw_user_meta_data ->> 'full_name'), ''),
      SPLIT_PART(COALESCE(u.email, 'usuario'), '@', 1)
    ) AS full_name,
    ROW_NUMBER() OVER (ORDER BY u.created_at ASC) AS rn
  FROM auth.users u
)
INSERT INTO public.app_users (
  id,
  email,
  full_name,
  can_view,
  can_upload,
  can_edit,
  can_delete,
  is_admin,
  is_active
)
SELECT
  r.id,
  COALESCE(r.email, ''),
  r.full_name,
  true,
  (r.rn = 1 AND NOT EXISTS (SELECT 1 FROM public.app_users WHERE is_admin = true)),
  (r.rn = 1 AND NOT EXISTS (SELECT 1 FROM public.app_users WHERE is_admin = true)),
  (r.rn = 1 AND NOT EXISTS (SELECT 1 FROM public.app_users WHERE is_admin = true)),
  (r.rn = 1 AND NOT EXISTS (SELECT 1 FROM public.app_users WHERE is_admin = true)),
  true
FROM ranked_auth_users r
ON CONFLICT (id) DO NOTHING;

-- 5. Funciones auxiliares de autorización (SECURITY DEFINER para evitar recursión en RLS)
CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users
    WHERE id = auth.uid()
      AND is_active = true
      AND is_admin = true
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_has_permission(perm TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  u public.app_users%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  SELECT * INTO u
  FROM public.app_users
  WHERE id = auth.uid();

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF NOT u.is_active THEN
    RETURN false;
  END IF;

  IF u.is_admin THEN
    RETURN true;
  END IF;

  CASE perm
    WHEN 'view' THEN RETURN u.can_view;
    WHEN 'upload' THEN RETURN u.can_upload;
    WHEN 'edit' THEN RETURN u.can_edit;
    WHEN 'delete' THEN RETURN u.can_delete;
    ELSE RETURN false;
  END CASE;
END;
$$;

-- 6. Seguridad por Diseño: RLS en public.app_users
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own profile" ON public.app_users;
CREATE POLICY "Users can read own profile"
  ON public.app_users
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_current_user_admin());

DROP POLICY IF EXISTS "Admins can insert app_users" ON public.app_users;
CREATE POLICY "Admins can insert app_users"
  ON public.app_users
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "Admins can update app_users" ON public.app_users;
CREATE POLICY "Admins can update app_users"
  ON public.app_users
  FOR UPDATE
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "Admins can delete app_users" ON public.app_users;
CREATE POLICY "Admins can delete app_users"
  ON public.app_users
  FOR DELETE
  TO authenticated
  USING (public.is_current_user_admin() AND id <> auth.uid());

-- 7. Refuerzo de RLS en tablas operativas según permisos granulares
-- Catálogos de solo lectura para usuarios activos con permiso view
DROP POLICY IF EXISTS "Authenticated read production_lines" ON public.production_lines;
CREATE POLICY "Users with view can read production_lines"
  ON public.production_lines
  FOR SELECT
  TO authenticated
  USING (public.current_user_has_permission('view'));

DROP POLICY IF EXISTS "Authenticated read products" ON public.products;
CREATE POLICY "Users with view can read products"
  ON public.products
  FOR SELECT
  TO authenticated
  USING (public.current_user_has_permission('view'));

DROP POLICY IF EXISTS "Authenticated read line_products" ON public.line_products;
CREATE POLICY "Users with view can read line_products"
  ON public.line_products
  FOR SELECT
  TO authenticated
  USING (public.current_user_has_permission('view'));

DROP POLICY IF EXISTS "Authenticated read operators" ON public.operators;
CREATE POLICY "Users with view can read operators"
  ON public.operators
  FOR SELECT
  TO authenticated
  USING (public.current_user_has_permission('view'));

-- daily_reports
DROP POLICY IF EXISTS "Authenticated all daily_reports" ON public.daily_reports;
CREATE POLICY "Users with view can read daily_reports"
  ON public.daily_reports FOR SELECT TO authenticated
  USING (public.current_user_has_permission('view'));
CREATE POLICY "Users with upload can insert daily_reports"
  ON public.daily_reports FOR INSERT TO authenticated
  WITH CHECK (public.current_user_has_permission('upload'));
CREATE POLICY "Users with edit can update daily_reports"
  ON public.daily_reports FOR UPDATE TO authenticated
  USING (public.current_user_has_permission('edit'))
  WITH CHECK (public.current_user_has_permission('edit'));
CREATE POLICY "Users with delete can delete daily_reports"
  ON public.daily_reports FOR DELETE TO authenticated
  USING (public.current_user_has_permission('delete'));

-- production_stops
DROP POLICY IF EXISTS "Authenticated all production_stops" ON public.production_stops;
CREATE POLICY "Users with view can read production_stops"
  ON public.production_stops FOR SELECT TO authenticated
  USING (public.current_user_has_permission('view'));
CREATE POLICY "Users with upload can insert production_stops"
  ON public.production_stops FOR INSERT TO authenticated
  WITH CHECK (public.current_user_has_permission('upload'));
CREATE POLICY "Users with edit can update production_stops"
  ON public.production_stops FOR UPDATE TO authenticated
  USING (public.current_user_has_permission('edit'))
  WITH CHECK (public.current_user_has_permission('edit'));
CREATE POLICY "Users with delete can delete production_stops"
  ON public.production_stops FOR DELETE TO authenticated
  USING (public.current_user_has_permission('delete'));

-- maintenance_activities
DROP POLICY IF EXISTS "Authenticated all maintenance_activities" ON public.maintenance_activities;
CREATE POLICY "Users with view can read maintenance_activities"
  ON public.maintenance_activities FOR SELECT TO authenticated
  USING (public.current_user_has_permission('view'));
CREATE POLICY "Users with upload can insert maintenance_activities"
  ON public.maintenance_activities FOR INSERT TO authenticated
  WITH CHECK (public.current_user_has_permission('upload'));
CREATE POLICY "Users with edit can update maintenance_activities"
  ON public.maintenance_activities FOR UPDATE TO authenticated
  USING (public.current_user_has_permission('edit'))
  WITH CHECK (public.current_user_has_permission('edit'));
CREATE POLICY "Users with delete can delete maintenance_activities"
  ON public.maintenance_activities FOR DELETE TO authenticated
  USING (public.current_user_has_permission('delete'));
