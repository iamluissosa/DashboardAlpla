// Edge Function de Supabase para ingesta asistida de reportes vía Webhook (WhatsApp / API).
// Valida el secreto `x-ingest-secret` (INGEST_WEBHOOK_SECRET) o JWT de usuario con permiso upload,
// y guarda el texto crudo en `public.incoming_report_drafts` en estado 'pendiente'.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const allowedOrigin = Deno.env.get('ALLOWED_ORIGIN') ?? '*';

const corsHeaders = {
  'Access-Control-Allow-Origin': allowedOrigin,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-ingest-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i += 1) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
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
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const webhookSecret = Deno.env.get('INGEST_WEBHOOK_SECRET');

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Faltan variables de entorno de Supabase.' }, 500);
  }

  const providedSecret = req.headers.get('x-ingest-secret');
  const hasValidSecret = Boolean(
    webhookSecret && providedSecret && timingSafeEqual(providedSecret, webhookSecret),
  );

  if (!hasValidSecret) {
    return jsonResponse({ error: 'No autorizado. Se requiere x-ingest-secret válido.' }, 401);
  }

  let body: { rawText?: string; senderName?: string; sourceChannel?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const rawText = (body.rawText ?? '').trim();
  if (!rawText) {
    return jsonResponse({ error: 'El campo rawText es obligatorio.' }, 400);
  }

  const channel =
    body.sourceChannel === 'api' || body.sourceChannel === 'manual'
      ? body.sourceChannel
      : 'whatsapp';

  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const { data, error } = await adminClient
    .from('incoming_report_drafts')
    .insert({
      source_channel: channel,
      sender_name: body.senderName?.trim() || null,
      raw_text: rawText,
      status: 'pendiente',
    })
    .select('id, status, created_at')
    .single();

  if (error || !data) {
    return jsonResponse({ error: error?.message ?? 'No se pudo registrar el borrador.' }, 500);
  }

  return jsonResponse({ ok: true, draft: data }, 201);
});
