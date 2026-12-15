// =====================================================================
// ORYON Studio — Edge Function "send-notifications"
// Executada a cada minuto pelo pg_cron (ver supabase/cron.sql).
// Verifica os lembretes de postagem (Stories, Reels, posts) de cada
// usuário no fuso dele e envia push real:
//   • Web Push (VAPID) → PWA no iPhone/Android/computador
//   • APNs            → app nativo iOS (Capacitor), se configurado
// Também atende { test: true } vindo do app (usuário autenticado).
// =====================================================================
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { importPKCS8, SignJWT } from 'npm:jose@5.9.6';
import { isDueNow, localNow, zonedToUtcIso, type ReminderRule } from '../_shared/schedule.ts';

// Configuração: variáveis de ambiente da função OU segredos do Supabase Vault
// (lidos pela função oryon_secret, que só o service_role pode executar).
const cfg: Record<string, string> = {};
const env = (k: string) => cfg[k] || Deno.env.get(k) || '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const WINDOW_MIN = 15; // tolerância para atrasos do cron
const CONFIG_KEYS = ['CRON_SECRET', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT',
  'APNS_KEY_ID', 'APNS_TEAM_ID', 'APNS_PRIVATE_KEY', 'APNS_BUNDLE_ID', 'APNS_PRODUCTION'];
let configLoaded = false;
async function loadConfig(db: SupabaseClient) {
  if (configLoaded) return;
  for (const k of CONFIG_KEYS) {
    if (Deno.env.get(k)) { cfg[k] = Deno.env.get(k)!; continue; }
    const { data } = await db.rpc('oryon_secret', { p_name: k });
    if (typeof data === 'string' && data) cfg[k] = data;
  }
  if (env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY')) {
    webpush.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:contato@oryon.studio', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
  }
  configLoaded = true;
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Sub = { id: string; platform: 'web' | 'ios'; endpoint: string | null; p256dh: string | null; auth: string | null; device_token: string | null };
type Payload = { title: string; body: string; url: string; notificationId?: string; tag?: string };

// ---------------- APNs (app nativo) ----------------
let apnsJwt: { token: string; at: number } | null = null;
async function apnsToken() {
  if (apnsJwt && Date.now() - apnsJwt.at < 50 * 60 * 1000) return apnsJwt.token;
  const key = await importPKCS8(env('APNS_PRIVATE_KEY').replace(/\\n/g, '\n'), 'ES256');
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: env('APNS_KEY_ID') })
    .setIssuer(env('APNS_TEAM_ID')).setIssuedAt().sign(key);
  apnsJwt = { token, at: Date.now() };
  return token;
}
async function sendApns(token: string, p: Payload): Promise<'ok' | 'gone' | 'error'> {
  if (!env('APNS_KEY_ID') || !env('APNS_PRIVATE_KEY')) return 'error';
  const host = env('APNS_PRODUCTION') === 'true' ? 'api.push.apple.com' : 'api.sandbox.push.apple.com';
  const res = await fetch(`https://${host}/3/device/${token}`, {
    method: 'POST',
    headers: { authorization: `bearer ${await apnsToken()}`, 'apns-topic': env('APNS_BUNDLE_ID') || 'studio.oryon.app', 'apns-push-type': 'alert', 'apns-priority': '10' },
    body: JSON.stringify({ aps: { alert: { title: p.title, body: p.body }, sound: 'default', 'thread-id': p.tag ?? 'oryon' }, url: p.url, notificationId: p.notificationId }),
  });
  if (res.ok) return 'ok';
  const reason = await res.text();
  return res.status === 410 || /BadDeviceToken|Unregistered/.test(reason) ? 'gone' : 'error';
}

// ---------------- Envio para todos os dispositivos do usuário ----------------
async function deliver(db: SupabaseClient, userId: string, p: Payload) {
  const { data: subs } = await db.from('push_subscriptions').select('*').eq('user_id', userId);
  let sent = 0;
  for (const s of (subs ?? []) as Sub[]) {
    try {
      if (s.platform === 'web' && s.endpoint) {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh!, auth: s.auth! } }, JSON.stringify(p), { TTL: 6 * 3600, urgency: 'high' });
        sent++;
      } else if (s.platform === 'ios' && s.device_token) {
        const r = await sendApns(s.device_token, p);
        if (r === 'gone') await db.from('push_subscriptions').delete().eq('id', s.id);
        if (r === 'ok') sent++;
      }
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('id', s.id); // inscrição expirada
      else console.error('push error', code, (e as Error).message);
    }
  }
  if (sent) await db.from('push_subscriptions').update({ last_used_at: new Date().toISOString() }).eq('user_id', userId);
  return sent;
}

/** Registra a ocorrência (sem duplicar) e envia. */
async function notifyOnce(db: SupabaseClient, row: {
  user_id: string; source: 'lembrete' | 'gravacao' | 'pagamento' | 'sistema'; ref_id: string | null; client_id: string | null;
  title: string; body: string; url: string; scheduled_for: string;
}) {
  const { data, error } = await db.from('notifications')
    .upsert({ ...row, status: 'pendente' }, { onConflict: 'source,ref_id,scheduled_for', ignoreDuplicates: true }).select('id');
  if (error) { console.error(error.message); return 0; }
  if (!data?.length) return 0; // já enviada antes
  const id = data[0].id as string;
  const url = `/notificacao/${id}`;
  await db.from('notifications').update({ url }).eq('id', id);
  const n = await deliver(db, row.user_id, { title: row.title, body: row.body, url, notificationId: id, tag: `${row.source}-${row.ref_id}` });
  await db.from('notifications').update({ sent_at: new Date().toISOString(), status: 'enviada' }).eq('id', id);
  return n;
}


async function runScheduler(db: SupabaseClient) {
  const stats = { lembretes: 0, adiadas: 0 };
  const { data: profiles } = await db.from('profiles').select('*');

  for (const p of profiles ?? []) {
    const tz = p.timezone || 'America/Sao_Paulo';
    const now = localNow(tz);
    const { data: clients } = await db.from('clients').select('id,name').eq('user_id', p.id);
    const cname = (id: string | null) => clients?.find((c) => c.id === id)?.name ?? null;

    // 1) Lembretes recorrentes
    const { data: reminders } = await db.from('reminders').select('*').eq('user_id', p.id).eq('active', true);
    // Postagens já marcadas como feitas hoje não geram notificação
    const { data: checks } = await db.from('post_checks').select('reminder_id').eq('user_id', p.id).eq('check_date', now.date);
    const done = new Set((checks ?? []).map((c) => c.reminder_id));
    for (const r of reminders ?? []) {
      if (done.has(r.id) || !isDueNow(r as ReminderRule, now, WINDOW_MIN)) continue;
      const name = cname(r.client_id);
      stats.lembretes += await notifyOnce(db, {
        user_id: p.id, source: 'lembrete', ref_id: r.id, client_id: r.client_id,
        title: name ?? 'ORYON Studio', body: r.title + (r.body ? ` ${r.body}` : ''),
        url: '/', scheduled_for: zonedToUtcIso(now.date, r.remind_time.slice(0, 5), tz),
      });
    }

    // Gravações e pagamentos não geram notificação: o app só lembra de postar.
  }

  // 4) Notificações adiadas ("Adiar") que chegaram na hora
  const { data: snoozed } = await db.from('notifications').select('*').eq('status', 'adiada').lte('snoozed_until', new Date().toISOString());
  for (const n of snoozed ?? []) {
    await db.from('notifications').update({ status: 'enviada', snoozed_until: null, read_at: null }).eq('id', n.id);
    stats.adiadas += await deliver(db, n.user_id, { title: n.title, body: n.body ?? '', url: n.url ?? `/notificacao/${n.id}`, notificationId: n.id, tag: `${n.source}-${n.ref_id}` });
  }
  return stats;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  await loadConfig(db);
  const CRON_SECRET = env('CRON_SECRET');
  const body = await req.json().catch(() => ({}));
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');

  // Teste disparado pelo app (usuário logado)
  if (body?.test) {
    const { data: { user } } = await db.auth.getUser(bearer);
    if (!user) return json({ error: 'Não autenticado' }, 401);
    const n = await notifyOnce(db, {
      user_id: user.id, source: 'sistema', ref_id: crypto.randomUUID(), client_id: null, title: 'ORYON Studio',
      body: 'Notificações funcionando! Você vai receber aqui os lembretes de postagem. ✅', url: '/', scheduled_for: new Date().toISOString(),
    });
    return json({ message: n ? `Teste enviado para ${n} dispositivo(s)` : 'Nenhum dispositivo inscrito — ative as notificações primeiro.' });
  }

  // Execução agendada (pg_cron)
  if (!CRON_SECRET || (bearer !== CRON_SECRET && bearer !== SERVICE_KEY)) return json({ error: 'unauthorized' }, 401);
  try {
    const stats = await runScheduler(db);
    return json({ ok: true, at: new Date().toISOString(), ...stats });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: (e as Error).message }, 500);
  }
});
