// Função "push": envia as notificações da fila (Web Push e, opcionalmente, APNs).
// Sem dependências: pode ser colada direto no editor de Edge Functions do Supabase.
// Desligue "Verify JWT" nesta função — ela faz a própria verificação.
declare const Deno: any;

const enc = new TextEncoder();
export const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as any))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = (s: string) => Uint8Array.from(atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const concat = (...a: Uint8Array[]) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}

/** Criptografia do conteúdo (RFC 8291, aes128gcm) */
export async function encrypt(payload: string, p256dh: string, authSecret: string): Promise<Uint8Array> {
  const uaPub = unb64u(p256dh);
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const as: any = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey } as any, as.privateKey, 256));
  const ikm = await hkdf(unb64u(authSecret), shared, concat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(payload), new Uint8Array([2]))));
  return concat(salt, new Uint8Array([0, 0, 16, 0, asPub.length]), asPub, body);
}

export async function jwtES256(header: object, claims: object, key: CryptoKey) {
  const data = `${b64u(enc.encode(JSON.stringify(header)))}.${b64u(enc.encode(JSON.stringify(claims)))}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(data));
  return `${data}.${b64u(sig)}`;
}

/** Autenticação VAPID (RFC 8292) */
export async function vapidHeader(endpoint: string, pub: string, priv: string, subject: string) {
  const raw = unb64u(pub);
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: b64u(raw.slice(1, 33)), y: b64u(raw.slice(33, 65)), d: priv }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const token = await jwtES256({ typ: 'JWT', alg: 'ES256' }, { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }, key);
  return `vapid t=${token}, k=${pub}`;
}

const env = (k: string) => Deno.env.get(k) as string | undefined;
const jsonKey = (k: string) => { try { return JSON.parse(env(k) || '{}').default as string | undefined; } catch { return undefined; } };

async function rest(path: string, init: RequestInit = {}) {
  const key = jsonKey('SUPABASE_SECRET_KEYS') || env('SUPABASE_SERVICE_ROLE_KEY')!;
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/${path}`, { ...init, headers });
  const text = await res.text();
  if (!res.ok) throw new Error(`Banco: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

let apnsCache: { token: string; at: number } | null = null;
async function sendApns(device: string, msg: any) {
  if (!env('APNS_KEY')) throw new Error('APNs não configurado');
  if (!apnsCache || Date.now() - apnsCache.at > 40 * 60000) {
    const pem = env('APNS_KEY')!.replace(/-----[^-]+-----|\s/g, '');
    const key = await crypto.subtle.importKey('pkcs8', unb64u(pem), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    apnsCache = { at: Date.now(), token: await jwtES256({ alg: 'ES256', kid: env('APNS_KEY_ID') }, { iss: env('APNS_TEAM_ID'), iat: Math.floor(Date.now() / 1000) }, key) };
  }
  const host = env('APNS_SANDBOX') === 'true' ? 'api.sandbox.push.apple.com' : 'api.push.apple.com';
  return fetch(`https://${host}/3/device/${encodeURIComponent(device)}`, {
    method: 'POST',
    headers: { authorization: `bearer ${apnsCache.token}`, 'apns-topic': env('APNS_TOPIC')!, 'apns-push-type': 'alert', 'apns-priority': '10' },
    body: JSON.stringify({ aps: { alert: { title: msg.title, body: msg.body }, sound: 'default' }, url: msg.url }),
  });
}

async function sendTo(sub: any, msg: any): Promise<string> {
  let res: Response;
  if (sub.platform === 'apns') res = await sendApns(sub.endpoint, msg);
  else {
    if (!sub.endpoint.startsWith('https://')) throw new Error('Endereço de push inválido');
    res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await vapidHeader(sub.endpoint, env('VAPID_PUBLIC_KEY')!, env('VAPID_PRIVATE_KEY')!, env('VAPID_SUBJECT') || 'mailto:contato@example.com'),
        'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '43200', Urgency: 'high',
      },
      body: await encrypt(JSON.stringify(msg), sub.p256dh, sub.auth),
    });
  }
  if (res.ok) return '';
  if (res.status === 404 || res.status === 410) { await rest(`push_subscriptions?id=eq.${sub.id}`, { method: 'DELETE' }); return 'Aparelho expirado, removido'; }
  return `Serviço de push respondeu ${res.status}: ${(await res.text()).slice(0, 200)}`;
}

async function deliver(userId: string, msg: any) {
  const subs = await rest(`push_subscriptions?user_id=eq.${userId}&select=*`);
  const errors: string[] = [];
  let sent = 0;
  for (const s of subs) {
    try { const e = await sendTo(s, msg); e ? errors.push(e) : sent++; } catch (e) { errors.push(String((e as Error).message)); }
  }
  return { total: subs.length, sent, errors };
}

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-cron-secret', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Use POST' }, 405);
  try {
    const secret = env('CRON_SECRET');
    if (secret && req.headers.get('x-cron-secret') === secret) {
      const queue = await rest('rpc/claim_notifications', { method: 'POST', body: JSON.stringify({ p_limit: 50 }) });
      let ok = 0;
      for (const n of queue) {
        const r = await deliver(n.user_id, { id: n.id, title: n.title, body: n.body, url: n.url, task: !!n.occurrence_id });
        const patch = r.sent ? { sent_at: new Date().toISOString(), error: null }
          : r.total === 0 ? { sent_at: new Date().toISOString(), error: 'Nenhum aparelho registrado' }
          : { error: r.errors.join(' | ').slice(0, 500) };
        await rest(`notifications?id=eq.${n.id}`, { method: 'PATCH', body: JSON.stringify(patch) });
        if (r.sent) ok++;
      }
      return reply({ processed: queue.length, delivered: ok });
    }

    // teste disparado pelo próprio usuário nas Configurações
    const auth = req.headers.get('Authorization') || '';
    const apikey = req.headers.get('apikey') || jsonKey('SUPABASE_PUBLISHABLE_KEYS') || env('SUPABASE_ANON_KEY') || '';
    const who = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { Authorization: auth, apikey } });
    if (!who.ok) return reply({ error: 'Não autorizado' }, 401);
    const user = await who.json();
    const r = await deliver(user.id, { id: 'teste', title: 'Pauta', body: 'Notificações funcionando neste aparelho.', url: '/#/config' });
    return reply(r);
  } catch (e) {
    console.error(e);
    return reply({ error: String((e as Error).message) }, 500);
  }
}

if (typeof Deno !== 'undefined') Deno.serve(handler);
