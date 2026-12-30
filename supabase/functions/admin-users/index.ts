// Edge Function de Supabase para administración segura de usuarios (Auth + app_users).
// Requiere las variables de entorno automáticas de Supabase:
// SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const allowedOrigin = Deno.env.get('ALLOWED_ORIGIN') ?? '*';

const corsHeaders = {
  'Access-Control-Allow-Origin': allowedOrigin,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface AdminActionBody {
  action: 'create' | 'update' | 'delete';
  userId?: string;
  email?: string;
  password?: string;
  fullName?: string;
  canView?: boolean;
  canUpload?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  isAdmin?: boolean;
  isActive?: boolean;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método no permitido.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Faltan variables de entorno de Supabase.' }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return jsonResponse({ error: 'No autenticado.' }, 401);
  }

  // Verificar identidad del solicitante usando su JWT
  const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user: callerUser },
    error: callerAuthError,
  } = await callerClient.auth.getUser();

  if (callerAuthError || !callerUser) {
    return jsonResponse({ error: 'Sesión inválida o expirada.' }, 401);
  }

  // Cliente privilegiado para validar rol admin y operar sobre auth.users
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: callerProfile, error: profileError } = await adminClient
    .from('app_users')
    .select('id, is_admin, is_active')
    .eq('id', callerUser.id)
    .maybeSingle();

  if (profileError || !callerProfile || !callerProfile.is_active || !callerProfile.is_admin) {
    return jsonResponse({ error: 'No tienes permisos de administrador.' }, 403);
  }

  let body: AdminActionBody;
  try {
    body = (await req.json()) as AdminActionBody;
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  if (body.action === 'create') {
    const email = (body.email ?? '').trim().toLowerCase();
    const password = body.password ?? '';
    const fullName = (body.fullName ?? '').trim();

    if (!email || !email.includes('@')) {
      return jsonResponse({ error: 'Correo electrónico inválido.' }, 400);
    }
    if (password.length < 6) {
      return jsonResponse({ error: 'La contraseña debe tener al menos 6 caracteres.' }, 400);
    }
    if (!fullName) {
      return jsonResponse({ error: 'El nombre completo es obligatorio.' }, 400);
    }

    const { data: createdAuth, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createError || !createdAuth.user) {
      return jsonResponse(
        { error: createError?.message ?? 'No se pudo crear el usuario en Auth.' },
        400,
      );
    }

    const isAdmin = Boolean(body.isAdmin);
    const { data: profileRow, error: upsertError } = await adminClient
      .from('app_users')
      .upsert(
        {
          id: createdAuth.user.id,
          email,
          full_name: fullName,
          can_view: isAdmin ? true : Boolean(body.canView ?? true),
          can_upload: isAdmin ? true : Boolean(body.canUpload),
          can_edit: isAdmin ? true : Boolean(body.canEdit),
          can_delete: isAdmin ? true : Boolean(body.canDelete),
          is_admin: isAdmin,
          is_active: body.isActive ?? true,
        },
        { onConflict: 'id' },
      )
      .select('*')
      .single();

    if (upsertError) {
      // Revertir creación en Auth si falla el perfil
      await adminClient.auth.admin.deleteUser(createdAuth.user.id);
      return jsonResponse({ error: upsertError.message }, 400);
    }

    return jsonResponse({ user: profileRow }, 201);
  }

  if (body.action === 'update') {
    if (!body.userId) {
      return jsonResponse({ error: 'userId es obligatorio.' }, 400);
    }

    if (body.password && body.password.length > 0) {
      if (body.password.length < 6) {
        return jsonResponse({ error: 'La contraseña debe tener al menos 6 caracteres.' }, 400);
      }
      const { error: pwError } = await adminClient.auth.admin.updateUserById(body.userId, {
        password: body.password,
      });
      if (pwError) {
        return jsonResponse({ error: pwError.message }, 400);
      }
    }

    // Evitar que el administrador actual se quite su propio rol admin o se desactive
    if (body.userId === callerUser.id && (body.isAdmin === false || body.isActive === false)) {
      return jsonResponse(
        { error: 'No puedes quitarte el rol de administrador ni desactivar tu propia cuenta.' },
        400,
      );
    }

    const updates: Record<string, unknown> = {};
    if (typeof body.fullName === 'string' && body.fullName.trim()) {
      updates.full_name = body.fullName.trim();
    }
    if (typeof body.isAdmin === 'boolean') {
      updates.is_admin = body.isAdmin;
    }
    if (typeof body.isActive === 'boolean') {
      updates.is_active = body.isActive;
    }

    const nextIsAdmin = body.isAdmin === true;
    if (typeof body.canView === 'boolean' || nextIsAdmin) {
      updates.can_view = nextIsAdmin ? true : body.canView;
    }
    if (typeof body.canUpload === 'boolean' || nextIsAdmin) {
      updates.can_upload = nextIsAdmin ? true : body.canUpload;
    }
    if (typeof body.canEdit === 'boolean' || nextIsAdmin) {
      updates.can_edit = nextIsAdmin ? true : body.canEdit;
    }
    if (typeof body.canDelete === 'boolean' || nextIsAdmin) {
      updates.can_delete = nextIsAdmin ? true : body.canDelete;
    }

    const { data: updatedRow, error: updateError } = await adminClient
      .from('app_users')
      .update(updates)
      .eq('id', body.userId)
      .select('*')
      .single();

    if (updateError) {
      return jsonResponse({ error: updateError.message }, 400);
    }

    return jsonResponse({ user: updatedRow }, 200);
  }

  if (body.action === 'delete') {
    if (!body.userId) {
      return jsonResponse({ error: 'userId es obligatorio.' }, 400);
    }
    if (body.userId === callerUser.id) {
      return jsonResponse({ error: 'No puedes eliminar tu propia cuenta.' }, 400);
    }

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(body.userId);
    if (deleteError) {
      return jsonResponse({ error: deleteError.message }, 400);
    }

    return jsonResponse({ deleted: true, userId: body.userId }, 200);
  }

  return jsonResponse({ error: 'Acción no reconocida.' }, 400);
});
